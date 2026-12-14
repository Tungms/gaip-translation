import path from "node:path";
import { defaultDshHome } from "@deepseek-ai/dsh-home-paths";
import Schema from "@deepseek-ai/schemastery";
import { createUserMessage } from "@deepseek-ai/dsh-llm";
import { z } from "zod";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { XMLBuilder, XMLParser, XMLValidator } from "fast-xml-parser";
import { BorderStyle, Document, HeadingLevel, LevelFormat, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import crypto, { randomUUID } from "node:crypto";
import fs, { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import os from "node:os";
import { defineTool } from "@deepseek-ai/dsh-tools";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";

//#region src/types.ts
const PLUGIN_ID = "@sungroup/gaip-translation";
const PANEL_ID = "gaip-translation";
const STORAGE_DOMAIN = "gaip_translation_rules";
const API_PREFIX = "/api/gaip-translation";
const TOOL_NAMES = {
	GET_RULES: "translation_get_rules",
	TRANSLATE_TEXT: "translation_translate_text",
	TRANSLATE_URL: "translation_translate_url",
	TRANSLATE_DOCX: "translation_translate_docx",
	EXPORT_DOCX: "translation_export_docx"
};
const GlossaryEntrySchema = z.object({
	id: z.string().trim().min(1),
	source: z.string().trim().min(1),
	target: z.string(),
	keepOriginal: z.boolean(),
	caseSensitive: z.boolean(),
	note: z.string().optional()
});
const DoNotUseEntrySchema = z.object({
	id: z.string().trim().min(1),
	term: z.string().trim().min(1),
	replacement: z.string().optional(),
	note: z.string().optional()
});
const TranslationExampleSchema = z.object({
	id: z.string().trim().min(1),
	source: z.string().trim().min(1),
	target: z.string().trim().min(1),
	note: z.string().optional()
});
const ContextProfileSchema = z.object({
	id: z.string().trim().min(1),
	name: z.string().trim().min(1),
	triggerKeywords: z.array(z.string().trim().min(1)),
	extraStyleGuidelines: z.array(z.string()),
	extraFormattingRules: z.array(z.string()),
	glossaryOverrides: z.array(GlossaryEntrySchema),
	doNotUseOverrides: z.array(DoNotUseEntrySchema),
	examples: z.array(TranslationExampleSchema),
	updatedBy: z.string().trim().min(1),
	updatedAt: z.string().trim().min(1)
});
const LanguageRuleSetSchema = z.object({
	langCode: z.string().trim().min(2).max(16),
	displayName: z.string().trim().min(1),
	enabled: z.boolean(),
	styleGuidelines: z.array(z.string()),
	formattingRules: z.array(z.string()),
	doNotUse: z.array(DoNotUseEntrySchema),
	glossary: z.array(GlossaryEntrySchema),
	examples: z.array(TranslationExampleSchema),
	contexts: z.array(ContextProfileSchema),
	updatedBy: z.string().trim().min(1),
	updatedAt: z.string().trim().min(1)
});
const RuleAuditActionSchema = z.enum([
	"create",
	"update",
	"delete",
	"import"
]);
const RuleAuditEntrySchema = z.object({
	id: z.string().trim().min(1),
	timestamp: z.string().trim().min(1),
	actorEmail: z.string().trim().min(1),
	langCode: z.string().trim().min(1),
	contextId: z.string().trim().min(1).optional(),
	action: RuleAuditActionSchema,
	summary: z.string().trim().min(1)
});

//#endregion
//#region src/activation/index.ts
const TRANSLATION_SKILL_NAME = "dich";
const TRANSLATION_PROVIDER_NAME = "gaip-translation";
const TRANSLATION_SKILL_RANK = 500;
const REMINDER_TAG_PREFIX = "<system-reminder data-source=\"gaip-translation\">";
const SLASH_DICH_RE = /(?:^|\s)\/dich(?=$|[\s:,.;!?])/iu;
const VI_TRANSLATION_INTENT_RE = /(?<![\p{L}\p{N}_])dịch(?:\s+(?:cho\s+(?:tôi|mình|em|anh|chị|bạn)|giúp|giùm|hộ|ngay|thử|đoạn|bài|câu|phần|cái\s+này|văn\s+bản|tài\s+liệu|file|tệp|link|đường\s+dẫn|trang|email|thư|thông\s+cáo|nội\s+dung|hợp\s+đồng|báo\s+cáo|sang|qua|ra\s+tiếng|tiếng|từ\s+tiếng)|\s*:)/iu;
const EN_TRANSLATION_INTENT_RE = /(?<![\p{L}\p{N}_])(?:translate|translation\s+(?:of|into|to))(?![\p{L}\p{N}_])/iu;
const EXPLICIT_VI_REQUEST_RE = /(?<![\p{L}\p{N}_])(?:hãy\s+dịch|nhờ\s+dịch|cần\s+dịch|muốn\s+dịch|biên\s+dịch|phiên\s+dịch)(?![\p{L}\p{N}_])/iu;
/**
* Detects natural Vietnamese/English translation requests while avoiding false positives
* on unrelated Vietnamese compounds such as "dịch vụ", "giao dịch", "chiến dịch", "dịch bệnh".
*/
function detectTranslationIntent(text) {
	const normalized = text.normalize("NFC").trim();
	if (!normalized) return false;
	return SLASH_DICH_RE.test(normalized) || VI_TRANSLATION_INTENT_RE.test(normalized) || EN_TRANSLATION_INTENT_RE.test(normalized) || EXPLICIT_VI_REQUEST_RE.test(normalized);
}
function extractMessageText(message) {
	if (typeof message.content === "string") return message.content;
	if (!Array.isArray(message.content)) return "";
	return message.content.map((part) => part && typeof part.text === "string" ? part.text : "").filter(Boolean).join("\n");
}
function isUserAuthoredMessage(message) {
	if (!message.source) return true;
	return message.source.kind === "user";
}
function hasReminderAlready(messages) {
	return messages.some((msg) => {
		if (msg.source?.kind === "gaip-translation-reminder") return true;
		return extractMessageText(msg).includes(REMINDER_TAG_PREFIX);
	});
}
const TRANSLATION_TOOL_SET = new Set(Object.values(TOOL_NAMES));
function hasTranslationToolCallInCurrentTurn(payload) {
	const events = payload.agent?.session?.events;
	if (!Array.isArray(events) || events.length === 0) return false;
	const currentTurn = payload.turn;
	for (let i = events.length - 1; i >= 0; i -= 1) {
		const ev = events[i];
		if (currentTurn !== void 0 && typeof ev.turn === "number" && ev.turn < currentTurn) break;
		const toolName = ev.name ?? ev.tool ?? ev.payload?.name ?? ev.payload?.toolName;
		if (toolName && TRANSLATION_TOOL_SET.has(toolName)) return true;
	}
	return false;
}
function summarizeEnabledLanguages(languages) {
	const enabled = languages.filter((l) => l.enabled);
	if (enabled.length === 0) return "chưa có ngôn ngữ nào đang bật";
	return enabled.map((l) => {
		const ctxPart = l.contexts.length > 0 ? ` [ngữ cảnh: ${l.contexts.map((c) => c.id).join(", ")}]` : "";
		return `${l.langCode} (${l.displayName})${ctxPart}`;
	}).join("; ");
}
function buildDynamicSkillDescription(languages) {
	return `Dịch thuật theo Kho quy tắc 2 tầng trên GenAI Platform (ngôn ngữ đang bật: ${summarizeEnabledLanguages(languages)}). Hỗ trợ văn bản copy-paste, đường dẫn web, Google Docs công khai và tệp .docx đính kèm giữ nguyên định dạng.`;
}
function buildDynamicSkillContent(languages) {
	const enabled = languages.filter((l) => l.enabled);
	return [
		"# Quy trình Dịch thuật theo Quy tắc trên GenAI Platform (`/dich`)",
		"",
		"## Ngôn ngữ đích & Hồ sơ ngữ cảnh đang bật",
		...enabled.length > 0 ? enabled.map((l) => {
			const ctxList = l.contexts.length > 0 ? l.contexts.map((c) => `\`${c.id}\` (${c.name}${c.triggerKeywords.length > 0 ? ` — từ khóa: ${c.triggerKeywords.join(", ")}` : ""})`).join("; ") : "không có hồ sơ ngữ cảnh phụ";
			return `- **${l.langCode}** (${l.displayName}): ${l.glossary.length} thuật ngữ Glossary, ${l.doNotUse.length} từ cấm. Ngữ cảnh Tầng 2: ${ctxList}.`;
		}) : ["- Hiện chưa có ngôn ngữ nào đang bật trong Kho quy tắc dịch (vẫn có thể dịch chuẩn chung)."],
		"",
		"## Quy trình bắt buộc theo loại đầu vào",
		`1. **Văn bản copy-paste / Markdown**: Gọi \`${TOOL_NAMES.TRANSLATE_TEXT}\` (truyền \`text\`, \`targetLang\`, \`contextId\` hoặc \`promptText\`). Nếu người dùng muốn tải file Word ngay, đặt \`exportDocx: true\`.`,
		`2. **Đường dẫn web công khai (http/https)**: Gọi \`${TOOL_NAMES.TRANSLATE_URL}\` (tự xử lý bài báo HTML, trang SPA và tự chuyển Google Docs công khai sang dịch \`.docx\` giữ nguyên định dạng).`,
		`3. **Google Docs công khai (Anyone with the link)**: Gọi \`${TOOL_NAMES.TRANSLATE_DOCX}\` với \`googleDocsUrl\` (hoặc \`${TOOL_NAMES.TRANSLATE_URL}\`) để dịch in-place \`.docx\` giữ nguyên bảng biểu, header/footer và kiểu chữ.`,
		`4. **Tệp \`.docx\` đính kèm trong cuộc chat**: Gọi \`${TOOL_NAMES.TRANSLATE_DOCX}\` với \`filePath\` (đường dẫn tệp trên Host) để dịch trực tiếp OOXML và trả nút tải xuống \`.docx\`.`,
		`5. **Xuất \`.docx\` từ văn bản đã dịch**: Gọi \`${TOOL_NAMES.EXPORT_DOCX}\` khi người dùng yêu cầu đóng gói bản dịch thành tệp Word.`,
		`6. **Tra cứu quy tắc trước khi dịch thủ công**: Gọi \`${TOOL_NAMES.GET_RULES}\` để đọc hướng dẫn văn phong, Glossary và từ cấm 2 tầng.`,
		"",
		"## Lưu ý trình bày kết quả",
		"- Luôn báo rõ ngôn ngữ đích, hồ sơ ngữ cảnh đã áp dụng (nếu có) và cảnh báo hậu kiểm (từ cấm / thuật ngữ giữ nguyên) nếu phát hiện.",
		"- Với đầu vào `.docx` hoặc Google Docs, thẻ kết quả sẽ hiển thị nút **Tải xuống `.docx`** ngay trong cuộc chat."
	].join("\n");
}
function buildPreStepReminderText(languages) {
	const summary = summarizeEnabledLanguages(languages);
	return [
		REMINDER_TAG_PREFIX,
		"Người dùng vừa yêu cầu dịch thuật. Bắt buộc sử dụng bộ công cụ dịch của plugin `@sungroup/gaip-translation` để tuân thủ Kho quy tắc 2 tầng và hậu kiểm:",
		`- Copy-paste văn bản: \`${TOOL_NAMES.TRANSLATE_TEXT}\``,
		`- Đường dẫn web hoặc Google Docs công khai: \`${TOOL_NAMES.TRANSLATE_URL}\``,
		`- Tệp \`.docx\` đính kèm hoặc Google Docs: \`${TOOL_NAMES.TRANSLATE_DOCX}\``,
		`- Tra cứu quy tắc: \`${TOOL_NAMES.GET_RULES}\` | Xuất Word: \`${TOOL_NAMES.EXPORT_DOCX}\``,
		`Ngôn ngữ đang bật trong Kho quy tắc: ${summary}.`,
		"</system-reminder>"
	].join("\n");
}
/**
* Registers the dynamic `dich` skill provider on `ctx.skills` and automatically
* invalidates the skill catalog whenever `ruleStore` changes.
*/
function registerTranslationSkillProvider(ctx, ruleStore) {
	let unsubscribeRuleChange = null;
	const disposeProvider = ctx.skills.registerProvider((control) => {
		unsubscribeRuleChange = ruleStore.onChange(() => {
			control.invalidate();
		});
		const onAbort = () => {
			if (unsubscribeRuleChange) {
				unsubscribeRuleChange();
				unsubscribeRuleChange = null;
			}
		};
		control.signal.addEventListener("abort", onAbort, { once: true });
		const buildCandidate = (languages) => ({
			name: TRANSLATION_SKILL_NAME,
			description: buildDynamicSkillDescription(languages),
			whenToUse: "Sử dụng khi người dùng yêu cầu dịch văn bản, link web, Google Docs công khai hoặc tệp .docx đính kèm theo quy tắc dịch của tổ chức, hoặc gõ lệnh /dich.",
			invocation: {
				modelInvocable: true,
				userInvocable: true
			},
			source: "bundled",
			provider: TRANSLATION_PROVIDER_NAME,
			rank: TRANSLATION_SKILL_RANK,
			locator: TRANSLATION_SKILL_NAME
		});
		return {
			name: TRANSLATION_PROVIDER_NAME,
			async list() {
				return [buildCandidate(await ruleStore.listLanguages())];
			},
			async get(candidate) {
				if (candidate.name !== TRANSLATION_SKILL_NAME) return void 0;
				const languages = await ruleStore.listLanguages();
				const fresh = buildCandidate(languages);
				return {
					name: fresh.name,
					description: fresh.description,
					whenToUse: fresh.whenToUse,
					invocation: fresh.invocation,
					source: fresh.source,
					provider: fresh.provider,
					content: buildDynamicSkillContent(languages)
				};
			}
		};
	});
	return () => {
		if (unsubscribeRuleChange) {
			unsubscribeRuleChange();
			unsubscribeRuleChange = null;
		}
		disposeProvider();
	};
}
/**
* Registers the lightweight `agent/pre-step` waterfall hook that injects a short
* `<system-reminder>` ONLY when the latest user message expresses translation intent
* and no `translation_*` tool has run in the current turn yet.
* Works across all presets (`minimal`, `standard`, `ptc`, `genai`).
*/
function registerTranslationPreStepHook(ctx, ruleStore) {
	return ctx.on("agent/pre-step", async (payload, next) => {
		const decision = await next();
		if (decision.kind === "reject") return decision;
		if (hasReminderAlready(decision.messages)) return decision;
		if (hasTranslationToolCallInCurrentTurn(payload)) return decision;
		const userMessages = payload.messages.filter(isUserAuthoredMessage);
		const latestUser = userMessages[userMessages.length - 1];
		if (!latestUser) return decision;
		if (!detectTranslationIntent(extractMessageText(latestUser))) return decision;
		payload.signal?.throwIfAborted();
		const languages = await ruleStore.listLanguages();
		payload.signal?.throwIfAborted();
		const reminder = createUserMessage({
			content: [{
				type: "text",
				text: buildPreStepReminderText(languages)
			}],
			source: {
				kind: "gaip-translation-reminder",
				form: "instructions"
			}
		});
		return {
			...decision,
			messages: [...decision.messages, reminder]
		};
	});
}

//#endregion
//#region src/engine/llm.ts
/**
* Create a standard `AbortError` compatible with DOM/Node abort checks.
*/
function createAbortError(message = "Translation aborted by user.") {
	const err = new Error(message);
	err.name = "AbortError";
	return err;
}
/**
* Check whether an error represents an abort/cancellation.
*/
function isAbortError(err) {
	if (!err || typeof err !== "object") return false;
	const e = err;
	return e.name === "AbortError" || e.code === "ABORT_ERR";
}
function lookupService(ctx, name$1) {
	const value = (typeof ctx.get === "function" ? ctx.get(name$1) : void 0) ?? ctx[name$1];
	return value && typeof value === "object" ? value : void 0;
}
/**
* Create an `LlmTextRunner` backed by the Host's `ctx.llm.stream` and
* `ctx.agentDefaultModel.currentSelection()` services using lazy duck-typed lookup.
*/
function createHostLlmRunner(ctx) {
	return { async generateText(opts) {
		if (opts.signal?.aborted) throw createAbortError();
		const llm = lookupService(ctx, "llm");
		if (!llm || typeof llm.stream !== "function") throw new Error("LLM service (ctx.llm.stream) is not available in the current host context.");
		const defaultModel = lookupService(ctx, "agentDefaultModel");
		const selection = defaultModel && typeof defaultModel.currentSelection === "function" ? defaultModel.currentSelection() : void 0;
		if (!selection?.provider || !selection?.model) throw new Error("Default model selection (ctx.agentDefaultModel.currentSelection) is not configured.");
		const stream = llm.stream({
			provider: selection.provider,
			model: selection.model,
			...selection.reasoningEffort ? { reasoningEffort: selection.reasoningEffort } : {},
			system: opts.system,
			messages: [{
				role: "user",
				content: [{
					type: "text",
					text: opts.prompt
				}]
			}],
			...opts.temperature !== void 0 ? { temperature: opts.temperature } : {},
			...opts.maxTokens !== void 0 ? { maxTokens: opts.maxTokens } : {},
			...opts.signal ? { signal: opts.signal } : {}
		});
		let output = "";
		for await (const chunk of stream) {
			if (opts.signal?.aborted) throw createAbortError();
			if (chunk.type === "text-delta" && typeof chunk.text === "string") output += chunk.text;
			else if (chunk.type === "finish") {
				const kind = chunk.reason?.kind;
				if (kind === "aborted") throw createAbortError(chunk.reason?.failure?.message || "LLM stream was aborted.");
				if (kind === "error") {
					const msg = chunk.reason?.failure?.message || "LLM stream failed.";
					const code = chunk.reason?.failure?.code;
					throw new Error(code ? `[${code}] ${msg}` : msg);
				}
			}
		}
		if (opts.signal?.aborted) throw createAbortError();
		return output;
	} };
}

//#endregion
//#region src/engine/post-check.ts
const WORD_CHAR_RE = /[\p{L}\p{N}_]/u;
const CJK_CHAR_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
function escapeRegExp(value) {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
/**
* Build a Unicode-aware global RegExp for matching a term in Latin/Vietnamese
* (with word-boundary lookarounds) or CJK scripts (direct substring match).
*/
function buildTermRegExp(term, caseSensitive) {
	const trimmed = term.trim();
	const escaped = escapeRegExp(trimmed);
	const chars = Array.from(trimmed);
	const firstChar = chars[0] ?? "";
	const lastChar = chars[chars.length - 1] ?? "";
	const needLeadingBoundary = WORD_CHAR_RE.test(firstChar) && !CJK_CHAR_RE.test(firstChar);
	const needTrailingBoundary = WORD_CHAR_RE.test(lastChar) && !CJK_CHAR_RE.test(lastChar);
	const prefix = needLeadingBoundary ? "(?<![\\p{L}\\p{N}_])" : "";
	const suffix = needTrailingBoundary ? "(?![\\p{L}\\p{N}_])" : "";
	const flags = caseSensitive ? "gu" : "giu";
	return new RegExp(`${prefix}${escaped}${suffix}`, flags);
}
function countMatches(text, term, caseSensitive) {
	const trimmed = term.trim();
	if (!trimmed || !text) return 0;
	const re = buildTermRegExp(trimmed, caseSensitive);
	let count = 0;
	while (re.exec(text) !== null) count += 1;
	return count;
}
/**
* Deterministic post-translation compliance check against effective rules.
* Checks forbidden terms (`doNotUse`) and Glossary / `keepOriginal` preservation.
*/
function postCheckTranslation(sourceText, translatedText, rules) {
	const issues = [];
	const matchedGlossaryTerms = [];
	const seenMatched = /* @__PURE__ */ new Set();
	let appliedGlossaryCount = 0;
	for (const entry of rules.doNotUse) {
		const term = entry.term.trim();
		if (!term) continue;
		const count = countMatches(translatedText, term, false);
		if (count > 0) {
			const suggestion = entry.replacement?.trim();
			issues.push({
				kind: "do_not_use",
				term,
				...suggestion ? { replacement: suggestion } : {},
				count,
				detail: suggestion ? `Phát hiện từ cấm "${term}" (${count} lần) — gợi ý thay bằng "${suggestion}".` : `Phát hiện từ cấm "${term}" (${count} lần) trong bản dịch.`
			});
		}
	}
	for (const entry of rules.glossary) {
		const source = entry.source.trim();
		if (!source) continue;
		const sourceCount = countMatches(sourceText, source, entry.caseSensitive);
		if (sourceCount === 0) continue;
		const dedupeKey = entry.caseSensitive ? source : source.toLowerCase();
		if (!seenMatched.has(dedupeKey)) {
			seenMatched.add(dedupeKey);
			matchedGlossaryTerms.push(source);
		}
		if (entry.keepOriginal) if (countMatches(translatedText, source, entry.caseSensitive) === 0) issues.push({
			kind: "keep_original_missing",
			term: source,
			replacement: source,
			count: sourceCount,
			detail: `Thuật ngữ giữ nguyên "${source}" xuất hiện trong văn bản gốc (${sourceCount} lần) nhưng không còn trong bản dịch.`
		});
		else appliedGlossaryCount += 1;
		else {
			const target = entry.target.trim();
			if (!target || countMatches(translatedText, target, entry.caseSensitive) > 0) appliedGlossaryCount += 1;
		}
	}
	return {
		passed: issues.length === 0,
		appliedGlossaryCount,
		matchedGlossaryTerms,
		issues
	};
}

//#endregion
//#region src/engine/prompt.ts
/**
* Build a deterministic, rule-aware translation system prompt from two-tier `EffectiveRules`.
*/
function buildTranslationSystemPrompt(rules, mode) {
	const sections = [];
	const contextSuffix = rules.contextName ? ` (Context profile: ${rules.contextName})` : "";
	sections.push([
		`You are a professional enterprise translator for Sun Group.`,
		`Translate the user's input accurately and naturally into ${rules.displayName} (${rules.langCode})${contextSuffix}.`,
		`Preserve original meaning, factual accuracy, numbers, dates, URLs, emails, and proper formatting.`
	].join("\n"));
	if (rules.styleGuidelines.length > 0) sections.push(["## Style & Tone Guidelines", ...rules.styleGuidelines.map((line) => `- ${line}`)].join("\n"));
	if (rules.formattingRules.length > 0) sections.push(["## Formatting Rules", ...rules.formattingRules.map((line) => `- ${line}`)].join("\n"));
	if (rules.glossary.length > 0) {
		const glossaryLines = rules.glossary.map((entry) => {
			const cs = entry.caseSensitive ? " [case-sensitive]" : "";
			const note = entry.note ? ` — Note: ${entry.note}` : "";
			if (entry.keepOriginal) return `- "${entry.source}" => KEEP ORIGINAL VERBATIM (GIỮ NGUYÊN KHÔNG DỊCH)${cs}${note}`;
			return `- "${entry.source}" => "${entry.target}"${cs}${note}`;
		});
		sections.push([
			"## Mandatory Glossary",
			"Strictly follow every term mapping below. Terms marked KEEP ORIGINAL VERBATIM must remain untranslated exactly as written:",
			...glossaryLines
		].join("\n"));
	}
	if (rules.doNotUse.length > 0) {
		const forbiddenLines = rules.doNotUse.map((entry) => {
			const replacement = entry.replacement ? ` (use "${entry.replacement}" instead)` : "";
			const note = entry.note ? ` — ${entry.note}` : "";
			return `- NEVER use "${entry.term}"${replacement}${note}`;
		});
		sections.push([
			"## Forbidden Terms (Do Not Use)",
			"Do NOT include any of the following terms in your translation:",
			...forbiddenLines
		].join("\n"));
	}
	if (rules.examples.length > 0) {
		const exampleLines = rules.examples.map((ex, idx) => {
			const note = ex.note ? ` (${ex.note})` : "";
			return `${idx + 1}.${note}\n   Source: ${ex.source}\n   Target: ${ex.target}`;
		});
		sections.push(["## Reference Examples", ...exampleLines].join("\n"));
	}
	if (mode === "docx_batch") sections.push([
		"## Output Format (DOCX Batch Mode — STRICT)",
		"- You will receive a JSON payload containing optional `contextBefore` (read-only previous paragraphs for continuity; DO NOT translate or include them in output) and `paragraphs` (an array of strings to translate).",
		"- Return ONLY a valid JSON array of strings (`string[]`) with the EXACT same length and order as `paragraphs`.",
		"- Do NOT wrap the JSON in markdown fences or add any explanation before or after the JSON array.",
		"- INLINE STYLE TAGS: Some paragraphs contain XML-like inline style spans `<g id=\"1\">...</g><g id=\"2\">...</g>`.",
		"  * Translate the full sentence naturally so grammar flows well in the target language.",
		"  * Preserve EVERY `<g id=\"k\">...</g>` tag with its exact numeric `id` attribute around the corresponding translated text span.",
		"  * Do NOT invent new `<g>` tags, do NOT drop existing `<g>` ids, and do NOT nest `<g>` tags inside each other."
	].join("\n"));
	else sections.push([
		"## Output Format (Text Mode)",
		"- Return ONLY the translated text.",
		"- Preserve headings, paragraphs, bullet/numbered lists, and Markdown tables if present in the source.",
		"- Do NOT add commentary, greetings, or explanations."
	].join("\n"));
	return sections.join("\n\n");
}
/**
* Translate plain text or Markdown using the given `LlmTextRunner` and run
* deterministic post-translation compliance checks.
*/
async function translatePlainText(llm, text, rules, signal) {
	if (signal?.aborted) throw createAbortError();
	if (!text.trim()) return {
		translatedText: text,
		postCheck: postCheckTranslation(text, text, rules)
	};
	const system = buildTranslationSystemPrompt(rules, "text");
	const raw = await llm.generateText({
		system,
		prompt: text,
		temperature: .2,
		signal
	});
	if (signal?.aborted) throw createAbortError();
	const translatedText = raw.trim();
	return {
		translatedText,
		postCheck: postCheckTranslation(text, translatedText, rules)
	};
}

//#endregion
//#region src/docx/ooxml.ts
/**
* Typed error for DOCX archive or OOXML validation failures.
*/
var DocxError = class extends Error {
	code;
	recoveryHint;
	constructor(code, message, recoveryHint) {
		super(message);
		this.name = "DocxError";
		this.code = code;
		this.recoveryHint = recoveryHint;
	}
};
const XML_PARSER_OPTIONS = {
	preserveOrder: true,
	ignoreAttributes: false,
	attributeNamePrefix: "@_",
	trimValues: false,
	parseTagValue: false,
	processEntities: false,
	commentPropName: "#comment"
};
const XML_BUILDER_OPTIONS = {
	preserveOrder: true,
	ignoreAttributes: false,
	attributeNamePrefix: "@_",
	processEntities: false,
	format: false,
	suppressEmptyNode: false,
	commentPropName: "#comment"
};
const NON_TEXT_RUN_CHILDREN = new Set([
	"w:drawing",
	"w:pict",
	"w:fldChar",
	"w:instrText",
	"w:delInstrText",
	"w:delText",
	"w:object",
	"w:tab",
	"w:br",
	"w:cr",
	"w:sym",
	"w:footnoteReference",
	"w:endnoteReference",
	"w:commentReference",
	"w:pgNum"
]);
const PREVIEW_MAX_CHARS = 2e3;
const DEFAULT_BATCH_SIZE = 25;
const DEFAULT_MAX_BATCH_CHARS = 6e3;
const DEFAULT_CONCURRENCY = 2;
const CONTEXT_BEFORE_COUNT = 3;
function isOle2Magic(buf) {
	return buf.length >= 4 && buf[0] === 208 && buf[1] === 207 && buf[2] === 17 && buf[3] === 224;
}
function isZipMagic(buf) {
	return buf.length >= 4 && buf[0] === 80 && buf[1] === 75 && buf[2] === 3 && buf[3] === 4;
}
function unescapeXmlText(text) {
	return text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&#39;/g, "'").replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCodePoint(Number.parseInt(hex, 16))).replace(/&#([0-9]+);/g, (_m, dec) => String.fromCodePoint(Number.parseInt(dec, 10))).replace(/&amp;/g, "&");
}
function escapeXmlText(text) {
	return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function getTagName(node) {
	for (const key of Object.keys(node)) if (key !== ":@") return key;
}
function getChildren(node, tag) {
	const val = node[tag];
	return Array.isArray(val) ? val : [];
}
function isTranslatablePart(partName) {
	if (partName === "word/document.xml") return true;
	if (partName === "word/footnotes.xml") return true;
	if (partName === "word/endnotes.xml") return true;
	if (/^word\/header\d*\.xml$/i.test(partName)) return true;
	if (/^word\/footer\d*\.xml$/i.test(partName)) return true;
	return false;
}
function sortPartNames(names) {
	const rank = (name$1) => {
		if (name$1 === "word/document.xml") return 0;
		if (/^word\/header/i.test(name$1)) return 1;
		if (/^word\/footer/i.test(name$1)) return 2;
		if (name$1 === "word/footnotes.xml") return 3;
		if (name$1 === "word/endnotes.xml") return 4;
		return 5;
	};
	return [...names].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}
function getRunFldCharType(runNode) {
	for (const child of getChildren(runNode, "w:r")) if ("w:fldChar" in child) return child[":@"]?.["@_w:fldCharType"];
}
function extractRunText(runNode) {
	let out = "";
	for (const child of getChildren(runNode, "w:r")) if ("w:t" in child) {
		for (const tChild of getChildren(child, "w:t")) if (typeof tChild["#text"] === "string") out += unescapeXmlText(tChild["#text"]);
	}
	return out;
}
function isPureTextRun(runNode) {
	const children = getChildren(runNode, "w:r");
	let hasText = false;
	for (const child of children) {
		const tag = getTagName(child);
		if (!tag) continue;
		if (tag === "w:t") hasText = true;
		else if (NON_TEXT_RUN_CHILDREN.has(tag)) return false;
	}
	return hasText;
}
function getRunStyleSignature(runNode) {
	const rPr = getChildren(runNode, "w:r").find((child) => "w:rPr" in child);
	if (!rPr) return "default";
	return JSON.stringify(rPr);
}
function setRunText(runNode, text) {
	const children = getChildren(runNode, "w:r");
	const escaped = escapeXmlText(text);
	let firstTextUpdated = false;
	for (const child of children) if ("w:t" in child) if (!firstTextUpdated) {
		child["w:t"] = escaped.length > 0 ? [{ "#text": escaped }] : [];
		if (!child[":@"]) child[":@"] = {};
		child[":@"]["@_xml:space"] = "preserve";
		firstTextUpdated = true;
	} else child["w:t"] = [];
	if (!firstTextUpdated) children.push({
		"w:t": escaped.length > 0 ? [{ "#text": escaped }] : [],
		":@": { "@_xml:space": "preserve" }
	});
}
function clearRunText(runNode) {
	const children = getChildren(runNode, "w:r");
	for (const child of children) if ("w:t" in child) child["w:t"] = [];
}
function collectParagraphFromNode(pNode, out) {
	const pChildren = getChildren(pNode, "w:p");
	const groups = [];
	let lastGroupKey = null;
	let fieldDepth = 0;
	let containerSeq = 0;
	const visitRunList = (nodes, containerKey) => {
		for (const child of nodes) {
			const tag = getTagName(child);
			if (!tag) continue;
			if (tag === "w:r") {
				const fldType = getRunFldCharType(child);
				if (fldType === "begin") {
					fieldDepth += 1;
					lastGroupKey = null;
				} else if (fldType === "end") {
					fieldDepth = Math.max(0, fieldDepth - 1);
					lastGroupKey = null;
				}
				if (fieldDepth === 0 && isPureTextRun(child)) {
					const text = extractRunText(child);
					const sig = `${containerKey}::${getRunStyleSignature(child)}`;
					if (lastGroupKey === sig && groups.length > 0) {
						const current = groups[groups.length - 1];
						current.runs.push(child);
						current.text += text;
					} else {
						groups.push({
							id: groups.length + 1,
							runs: [child],
							text
						});
						lastGroupKey = sig;
					}
				} else {
					lastGroupKey = null;
					collectNestedParagraphs(getChildren(child, "w:r"), out);
				}
			} else if (tag === "w:hyperlink" || tag === "w:ins" || tag === "w:smartTag") {
				containerSeq += 1;
				lastGroupKey = null;
				visitRunList(getChildren(child, tag), `${tag}:${containerSeq}`);
				lastGroupKey = null;
			} else if (tag === "w:pPr" || tag === "w:bookmarkStart" || tag === "w:bookmarkEnd") {} else {
				lastGroupKey = null;
				collectNestedParagraphs(getChildren(child, tag), out);
			}
		}
	};
	visitRunList(pChildren, "root");
	const sourcePlainText = groups.map((g) => g.text).join("");
	if (!sourcePlainText.trim()) return;
	const hasInlineTags = groups.length > 1;
	const promptText = hasInlineTags ? groups.map((g) => `<g id="${g.id}">${g.text}</g>`).join("") : sourcePlainText;
	out.push({
		groups,
		sourcePlainText,
		promptText,
		hasInlineTags
	});
}
function collectNestedParagraphs(nodes, out) {
	for (const node of nodes) {
		const tag = getTagName(node);
		if (!tag || tag === "#text" || tag === "#comment" || tag.startsWith("?")) continue;
		if (tag === "w:p") collectParagraphFromNode(node, out);
		else collectNestedParagraphs(getChildren(node, tag), out);
	}
}
function stripInlineTags(text) {
	return text.replace(/<\/?g(?:\s+[^>]*)?>/gi, "");
}
function applyTranslationToParagraph(para, translatedRaw) {
	if (!para.hasInlineTags) {
		const clean = stripInlineTags(translatedRaw);
		const group = para.groups[0];
		setRunText(group.runs[0], clean);
		for (let i = 1; i < group.runs.length; i += 1) clearRunText(group.runs[i]);
		return clean;
	}
	const tagRe = /<g\s+id=["'](\d+)["']\s*>([\s\S]*?)<\/g>/gi;
	const matchedById = /* @__PURE__ */ new Map();
	let matchCount = 0;
	let match = tagRe.exec(translatedRaw);
	while (match !== null) {
		const id = Number.parseInt(match[1], 10);
		const content = match[2];
		if (matchedById.has(id)) {
			matchedById.clear();
			break;
		}
		matchedById.set(id, content);
		matchCount += 1;
		match = tagRe.exec(translatedRaw);
	}
	const expectedCount = para.groups.length;
	const allExpectedPresent = matchCount === expectedCount && para.groups.every((g) => matchedById.has(g.id));
	const remainder = translatedRaw.replace(tagRe, "");
	const hasStrayTag = /<\/?g\b/i.test(remainder);
	if (allExpectedPresent && !hasStrayTag) {
		const plainParts = [];
		for (const group of para.groups) {
			const spanText = stripInlineTags(matchedById.get(group.id) ?? "");
			setRunText(group.runs[0], spanText);
			for (let i = 1; i < group.runs.length; i += 1) clearRunText(group.runs[i]);
			plainParts.push(spanText);
		}
		return plainParts.join("");
	}
	const fallbackText = stripInlineTags(translatedRaw);
	let dominantIdx = 0;
	let maxLen = -1;
	for (let i = 0; i < para.groups.length; i += 1) {
		const len = para.groups[i].text.trim().length;
		if (len > maxLen) {
			maxLen = len;
			dominantIdx = i;
		}
	}
	for (let i = 0; i < para.groups.length; i += 1) {
		const group = para.groups[i];
		if (i === dominantIdx) {
			setRunText(group.runs[0], fallbackText);
			for (let r = 1; r < group.runs.length; r += 1) clearRunText(group.runs[r]);
		} else for (const run of group.runs) clearRunText(run);
	}
	return fallbackText;
}
function buildBatches(paragraphs, batchSize, maxBatchChars) {
	const batches = [];
	let idx = 0;
	while (idx < paragraphs.length) {
		const startIndex = idx;
		const items = [];
		let charCount = 0;
		while (idx < paragraphs.length && items.length < batchSize) {
			const next = paragraphs[idx];
			const nextLen = next.promptText.length;
			if (items.length > 0 && charCount + nextLen > maxBatchChars) break;
			items.push(next);
			charCount += nextLen;
			idx += 1;
		}
		const contextStart = Math.max(0, startIndex - CONTEXT_BEFORE_COUNT);
		const contextBefore = paragraphs.slice(contextStart, startIndex).map((p) => p.sourcePlainText);
		batches.push({
			startIndex,
			items,
			contextBefore
		});
	}
	return batches;
}
function parseJsonStringArray(raw, expectedLength) {
	let cleaned = raw.trim();
	const fenceMatch = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
	if (fenceMatch) cleaned = fenceMatch[1].trim();
	const tryParse = (candidate) => {
		try {
			const parsed = JSON.parse(candidate);
			if (Array.isArray(parsed) && parsed.length === expectedLength && parsed.every((item) => typeof item === "string")) return parsed;
		} catch {}
		return null;
	};
	const direct = tryParse(cleaned);
	if (direct) return direct;
	const firstBracket = cleaned.indexOf("[");
	const lastBracket = cleaned.lastIndexOf("]");
	if (firstBracket !== -1 && lastBracket > firstBracket) return tryParse(cleaned.slice(firstBracket, lastBracket + 1));
	return null;
}
async function translateBatch(batch, systemPrompt, singleSystemPrompt, llm, signal) {
	if (signal?.aborted) throw createAbortError();
	const payload = JSON.stringify({
		contextBefore: batch.contextBefore,
		paragraphs: batch.items.map((item) => item.promptText)
	}, null, 2);
	const rawFirst = await llm.generateText({
		system: systemPrompt,
		prompt: payload,
		temperature: .2,
		signal
	});
	if (signal?.aborted) throw createAbortError();
	const parsedFirst = parseJsonStringArray(rawFirst, batch.items.length);
	if (parsedFirst) return parsedFirst;
	const retryPrompt = [
		payload,
		"",
		`IMPORTANT: Your previous response did not parse as a JSON array of exactly ${batch.items.length} strings. Output ONLY a valid JSON array of length ${batch.items.length} with no extra text.`
	].join("\n");
	const rawRetry = await llm.generateText({
		system: systemPrompt,
		prompt: retryPrompt,
		temperature: .1,
		signal
	});
	if (signal?.aborted) throw createAbortError();
	const parsedRetry = parseJsonStringArray(rawRetry, batch.items.length);
	if (parsedRetry) return parsedRetry;
	const results = [];
	for (const item of batch.items) {
		if (signal?.aborted) throw createAbortError();
		const singlePrompt = item.hasInlineTags ? `Translate the following paragraph and preserve every <g id="k">...</g> inline style tag verbatim around the matching translated span:\n\n${item.promptText}` : item.promptText;
		const single = await llm.generateText({
			system: singleSystemPrompt,
			prompt: singlePrompt,
			temperature: .2,
			signal
		});
		results.push(single.trim());
	}
	return results;
}
function truncatePreview(text) {
	if (text.length <= PREVIEW_MAX_CHARS) return text;
	return `${text.slice(0, PREVIEW_MAX_CHARS)}…`;
}
/**
* Translate a `.docx` binary buffer in-place using pure Node.js OOXML processing
* (`fflate` + `fast-xml-parser` with `preserveOrder: true`).
* Preserves images, tables, styles, headers, footers, footnotes, endnotes, and inline formatting.
*/
async function translateDocxBuffer(inputBuffer, rules, llm, options = {}) {
	const { signal, batchSize = DEFAULT_BATCH_SIZE, maxBatchChars = DEFAULT_MAX_BATCH_CHARS, concurrency = DEFAULT_CONCURRENCY } = options;
	if (signal?.aborted) throw createAbortError();
	if (isOle2Magic(inputBuffer)) throw new DocxError("LEGACY_DOC_UNSUPPORTED", "Tệp đầu vào là định dạng .doc nhị phân cũ (OLE2) không được hỗ trợ.", "Vui lòng mở tệp trong Microsoft Word hoặc Google Docs và lưu lại dưới định dạng .docx rồi thử lại.");
	if (!isZipMagic(inputBuffer)) throw new DocxError("INVALID_DOCX", "Tệp đầu vào không phải là tệp .docx (ZIP/OOXML) hợp lệ.", "Vui lòng kiểm tra lại tệp hoặc lưu lại dưới định dạng .docx.");
	let files;
	try {
		files = unzipSync(inputBuffer);
	} catch (err) {
		throw new DocxError("INVALID_DOCX", `Không thể giải nén cấu trúc ZIP của tệp .docx: ${err instanceof Error ? err.message : String(err)}`, "Tệp có thể đã bị hỏng. Vui lòng mở lại bằng Word và lưu mới dưới dạng .docx.");
	}
	if (!files["word/document.xml"]) throw new DocxError("INVALID_DOCX", "Tệp .docx thiếu phần tử bắt buộc word/document.xml.", "Vui lòng đảm bảo tệp là tài liệu Microsoft Word (.docx) hợp lệ.");
	const parser = new XMLParser(XML_PARSER_OPTIONS);
	const builder = new XMLBuilder(XML_BUILDER_OPTIONS);
	const targetPartNames = sortPartNames(Object.keys(files).filter((name$1) => isTranslatablePart(name$1)));
	const parsedParts = /* @__PURE__ */ new Map();
	const allParagraphs = [];
	for (const partName of targetPartNames) {
		const xmlStr = strFromU8(files[partName]);
		const validation = XMLValidator.validate(xmlStr);
		if (validation !== true) throw new DocxError("INVALID_DOCX", `XML trong ${partName} bị hỏng (${validation.err.msg} tại dòng ${validation.err.line}).`, "Vui lòng mở lại tệp bằng Word và lưu lại dưới định dạng .docx.");
		const parsed = parser.parse(xmlStr);
		parsedParts.set(partName, parsed);
		collectNestedParagraphs(parsed, allParagraphs);
	}
	if (allParagraphs.length === 0) {
		const emptyCheck = postCheckTranslation("", "", rules);
		return {
			outputBuffer: new Uint8Array(inputBuffer),
			sourcePreview: "",
			translatedPreview: "",
			paragraphCount: 0,
			postCheck: emptyCheck
		};
	}
	const batches = buildBatches(allParagraphs, Math.max(1, batchSize), Math.max(200, maxBatchChars));
	const batchSystemPrompt = buildTranslationSystemPrompt(rules, "docx_batch");
	const singleSystemPrompt = buildTranslationSystemPrompt(rules, "text");
	const translatedRawByIndex = new Array(allParagraphs.length);
	const workerCount = Math.min(Math.max(1, concurrency), batches.length);
	let nextBatchIdx = 0;
	const runWorker = async () => {
		while (nextBatchIdx < batches.length) {
			if (signal?.aborted) throw createAbortError();
			const currentIdx = nextBatchIdx;
			nextBatchIdx += 1;
			const batch = batches[currentIdx];
			const translatedItems = await translateBatch(batch, batchSystemPrompt, singleSystemPrompt, llm, signal);
			for (let i = 0; i < batch.items.length; i += 1) translatedRawByIndex[batch.startIndex + i] = translatedItems[i];
		}
	};
	await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
	if (signal?.aborted) throw createAbortError();
	const sourcePlainParts = [];
	const translatedPlainParts = [];
	for (let i = 0; i < allParagraphs.length; i += 1) {
		const para = allParagraphs[i];
		sourcePlainParts.push(para.sourcePlainText);
		const appliedPlain = applyTranslationToParagraph(para, translatedRawByIndex[i] ?? "");
		translatedPlainParts.push(appliedPlain);
	}
	const outputFiles = { ...files };
	for (const [partName, nodes] of parsedParts.entries()) outputFiles[partName] = strToU8(builder.build(nodes));
	const outputBuffer = zipSync(outputFiles);
	const fullSourceText = sourcePlainParts.join("\n");
	const fullTranslatedText = translatedPlainParts.join("\n");
	const postCheck = postCheckTranslation(fullSourceText, fullTranslatedText, rules);
	return {
		outputBuffer,
		sourcePreview: truncatePreview(fullSourceText),
		translatedPreview: truncatePreview(fullTranslatedText),
		paragraphCount: allParagraphs.length,
		postCheck
	};
}

//#endregion
//#region src/docx/builder.ts
const HEADING_LEVELS = {
	1: HeadingLevel.HEADING_1,
	2: HeadingLevel.HEADING_2,
	3: HeadingLevel.HEADING_3,
	4: HeadingLevel.HEADING_4
};
/**
* Parse simple inline Markdown (`***bold italic***`, `**bold**`, `*italic*`, `` `code` ``)
* into `docx` `TextRun[]`.
*/
function parseInlineRuns(text, extraStyle) {
	const runs = [];
	const tokenRe = /(\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g;
	let lastIndex = 0;
	let match = tokenRe.exec(text);
	while (match !== null) {
		if (match.index > lastIndex) runs.push(new TextRun({
			text: text.slice(lastIndex, match.index),
			...extraStyle?.bold ? { bold: true } : {}
		}));
		const token = match[0];
		if (token.startsWith("***") && token.endsWith("***")) runs.push(new TextRun({
			text: token.slice(3, -3),
			bold: true,
			italics: true
		}));
		else if (token.startsWith("**") && token.endsWith("**")) runs.push(new TextRun({
			text: token.slice(2, -2),
			bold: true
		}));
		else if (token.startsWith("*") && token.endsWith("*")) runs.push(new TextRun({
			text: token.slice(1, -1),
			italics: true,
			...extraStyle?.bold ? { bold: true } : {}
		}));
		else if (token.startsWith("`") && token.endsWith("`")) runs.push(new TextRun({
			text: token.slice(1, -1),
			font: "Courier New",
			...extraStyle?.bold ? { bold: true } : {}
		}));
		lastIndex = match.index + token.length;
		match = tokenRe.exec(text);
	}
	if (lastIndex < text.length) runs.push(new TextRun({
		text: text.slice(lastIndex),
		...extraStyle?.bold ? { bold: true } : {}
	}));
	if (runs.length === 0) runs.push(new TextRun({ text: "" }));
	return runs;
}
function isMarkdownTableSeparator(line) {
	const trimmed = line.trim();
	if (!trimmed.includes("|")) return false;
	const cells = trimmed.replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
	return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}
function splitMarkdownTableRow(line) {
	return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
}
/**
* Parse Markdown text into structured `DocumentBlock[]` supporting headings (`#`–`####`),
* bullet lists (`-`/`*`), numbered lists (`1.`), pipe tables, and paragraphs.
*/
function parseMarkdownToBlocks(markdown) {
	const lines = markdown.replace(/\r\n/g, "\n").split("\n");
	const blocks = [];
	let i = 0;
	while (i < lines.length) {
		const trimmed = lines[i].trim();
		if (!trimmed) {
			i += 1;
			continue;
		}
		const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
		if (headingMatch) {
			blocks.push({
				type: "heading",
				level: headingMatch[1].length,
				text: headingMatch[2].trim()
			});
			i += 1;
			continue;
		}
		if (trimmed.includes("|") && i + 1 < lines.length && isMarkdownTableSeparator(lines[i + 1])) {
			const rows = [splitMarkdownTableRow(trimmed)];
			i += 2;
			while (i < lines.length && lines[i].trim().includes("|")) {
				rows.push(splitMarkdownTableRow(lines[i]));
				i += 1;
			}
			blocks.push({
				type: "table",
				rows
			});
			continue;
		}
		if (/^[-*+]\s+/.test(trimmed)) {
			const items = [];
			while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
				items.push(lines[i].trim().replace(/^[-*+]\s+/, ""));
				i += 1;
			}
			blocks.push({
				type: "list",
				ordered: false,
				items
			});
			continue;
		}
		if (/^\d+\.\s+/.test(trimmed)) {
			const items = [];
			while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
				items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
				i += 1;
			}
			blocks.push({
				type: "list",
				ordered: true,
				items
			});
			continue;
		}
		const paraLines = [trimmed];
		i += 1;
		while (i < lines.length) {
			const next = lines[i].trim();
			if (!next || /^#{1,4}\s+/.test(next) || /^[-*+]\s+/.test(next) || /^\d+\.\s+/.test(next) || next.includes("|") && i + 1 < lines.length && isMarkdownTableSeparator(lines[i + 1])) break;
			paraLines.push(next);
			i += 1;
		}
		blocks.push({
			type: "paragraph",
			text: paraLines.join(" ")
		});
	}
	return blocks;
}
function buildTableNode(rows) {
	const maxCols = Math.max(1, ...rows.map((r) => r.length));
	const colWidthPct = Math.floor(100 / maxCols);
	const tableRows = rows.map((row, rowIdx) => {
		const padded = Array.from({ length: maxCols }, (_v, idx) => row[idx] ?? "");
		const isHeader = rowIdx === 0;
		return new TableRow({
			tableHeader: isHeader,
			children: padded.map((cellText) => new TableCell({
				width: {
					size: colWidthPct,
					type: WidthType.PERCENTAGE
				},
				margins: {
					top: 80,
					bottom: 80,
					left: 120,
					right: 120
				},
				children: [new Paragraph({ children: parseInlineRuns(cellText, { bold: isHeader }) })]
			}))
		});
	});
	const border = {
		style: BorderStyle.SINGLE,
		size: 4,
		color: "D0D5DD"
	};
	return new Table({
		width: {
			size: 100,
			type: WidthType.PERCENTAGE
		},
		borders: {
			top: border,
			bottom: border,
			left: border,
			right: border,
			insideHorizontal: border,
			insideVertical: border
		},
		rows: tableRows
	});
}
/**
* Build a clean `.docx` binary buffer on demand from Markdown text or structured `DocumentBlock[]`.
*/
async function buildDocxFromMarkdown(opts) {
	const blocks = opts.blocks && opts.blocks.length > 0 ? opts.blocks : parseMarkdownToBlocks(opts.contentMarkdown);
	const children = [];
	const trimmedTitle = opts.title?.trim();
	const firstIsTitle = blocks.length > 0 && blocks[0].type === "title";
	if (trimmedTitle && !firstIsTitle) children.push(new Paragraph({
		heading: HeadingLevel.TITLE,
		spacing: { after: 200 },
		children: parseInlineRuns(trimmedTitle)
	}));
	for (const block of blocks) if (block.type === "title" && block.text) children.push(new Paragraph({
		heading: HeadingLevel.TITLE,
		spacing: { after: 200 },
		children: parseInlineRuns(block.text)
	}));
	else if (block.type === "heading" && block.text) {
		const clampedLevel = Math.min(4, Math.max(1, block.level ?? 1));
		children.push(new Paragraph({
			heading: HEADING_LEVELS[clampedLevel],
			spacing: {
				before: 200,
				after: 100
			},
			children: parseInlineRuns(block.text)
		}));
	} else if (block.type === "paragraph" && block.text !== void 0) children.push(new Paragraph({
		spacing: { after: 120 },
		children: parseInlineRuns(block.text)
	}));
	else if (block.type === "list" && block.items && block.items.length > 0) for (const item of block.items) if (block.ordered) children.push(new Paragraph({
		numbering: {
			reference: "gaip-ordered-list",
			level: 0
		},
		spacing: { after: 60 },
		children: parseInlineRuns(item)
	}));
	else children.push(new Paragraph({
		bullet: { level: 0 },
		spacing: { after: 60 },
		children: parseInlineRuns(item)
	}));
	else if (block.type === "table" && block.rows && block.rows.length > 0) {
		children.push(buildTableNode(block.rows));
		children.push(new Paragraph({
			spacing: { after: 100 },
			children: []
		}));
	}
	if (children.length === 0) children.push(new Paragraph({ children: [new TextRun({ text: "" })] }));
	const doc = new Document({
		numbering: { config: [{
			reference: "gaip-ordered-list",
			levels: [{
				level: 0,
				format: LevelFormat.DECIMAL,
				text: "%1.",
				start: 1
			}]
		}] },
		sections: [{ children }]
	});
	const buffer = await Packer.toBuffer(doc);
	return new Uint8Array(buffer);
}
/**
* Generate a safe `.docx` download filename suffixed with `_<langCode>.docx`.
*/
function suggestDocxFileName(baseName, targetLang) {
	const safeLang = targetLang.trim().toLowerCase().replace(/[^a-z0-9-]/g, "") || "translated";
	const stem = (baseName ?? "").trim().replace(/^.*[\\/]/, "").replace(/\.docx?$/i, "").replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").replace(/\s+/g, "_").replace(/_+/g, "_").replace(/^[._-]+|[._-]+$/g, "").slice(0, 80) || "translation";
	const suffix = `_${safeLang}`;
	if (stem.toLowerCase().endsWith(suffix)) return `${stem}.docx`;
	return `${stem}${suffix}.docx`;
}

//#endregion
//#region src/docx/temp-store.ts
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEFAULT_TTL_MS = 1440 * 60 * 1e3;
const DEFAULT_MAX_TOTAL_BYTES = 200 * 1024 * 1024;
const DEFAULT_CLEANUP_INTERVAL_MS = 1800 * 1e3;
function sanitizeStoredFileName(fileName) {
	const base = fileName.trim().replace(/^.*[\\/]/, "").replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").replace(/^\.+/, "").slice(0, 120);
	if (!base) return "translation.docx";
	return base.toLowerCase().endsWith(".docx") ? base : `${base}.docx`;
}
function isValidMetadata(value) {
	if (!value || typeof value !== "object") return false;
	const v = value;
	return typeof v.id === "string" && UUID_RE.test(v.id) && typeof v.fileName === "string" && typeof v.filePath === "string" && typeof v.createdAt === "number" && typeof v.expiresAt === "number" && typeof v.sizeBytes === "number";
}
/**
* File-backed temporary `.docx` store with strict UUID validation (anti-path-traversal),
* TTL expiration, total-size cap eviction, and `.unref()` periodic cleanup timer.
*/
var FileTempDocxStore = class {
	baseDir;
	ttlMs;
	maxTotalBytes;
	cleanupIntervalMs;
	now;
	constructor(options = {}) {
		const defaultRoot = process.env.DSH_HOME || os.tmpdir();
		this.baseDir = path.resolve(options.baseDir ?? path.join(defaultRoot, "storages", "gaip_translation", "tmp"));
		this.ttlMs = Math.max(1, options.ttlMs ?? DEFAULT_TTL_MS);
		this.maxTotalBytes = Math.max(1, options.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES);
		this.cleanupIntervalMs = Math.max(1e3, options.cleanupIntervalMs ?? DEFAULT_CLEANUP_INTERVAL_MS);
		this.now = options.now ?? (() => Date.now());
	}
	resolveSafePath(id, ext) {
		if (!UUID_RE.test(id)) return null;
		const resolved = path.resolve(this.baseDir, `${id}${ext}`);
		const prefix = this.baseDir.endsWith(path.sep) ? this.baseDir : `${this.baseDir}${path.sep}`;
		if (!resolved.startsWith(prefix)) return null;
		return resolved;
	}
	async removeEntryFiles(id) {
		const docxPath = this.resolveSafePath(id, ".docx");
		const metaPath = this.resolveSafePath(id, ".meta.json");
		if (docxPath) await fs.unlink(docxPath).catch(() => {});
		if (metaPath) await fs.unlink(metaPath).catch(() => {});
	}
	async readAllEntries() {
		let fileNames;
		try {
			fileNames = await fs.readdir(this.baseDir);
		} catch {
			return [];
		}
		const entries = [];
		for (const name$1 of fileNames) {
			if (!name$1.endsWith(".meta.json")) continue;
			const id = name$1.slice(0, -10);
			const metaPath = this.resolveSafePath(id, ".meta.json");
			if (!metaPath) continue;
			try {
				const raw = await fs.readFile(metaPath, "utf8");
				const parsed = JSON.parse(raw);
				if (isValidMetadata(parsed) && parsed.id === id) entries.push(parsed);
				else await this.removeEntryFiles(id);
			} catch {
				await this.removeEntryFiles(id);
			}
		}
		return entries;
	}
	async enforceSizeCap(protectedId) {
		const entries = await this.readAllEntries();
		const currentNow = this.now();
		const active = [];
		for (const entry of entries) if (entry.expiresAt <= currentNow && entry.id !== protectedId) await this.removeEntryFiles(entry.id);
		else active.push(entry);
		let totalBytes = active.reduce((sum, item) => sum + item.sizeBytes, 0);
		if (totalBytes <= this.maxTotalBytes) return;
		active.sort((a, b) => a.createdAt - b.createdAt);
		for (const entry of active) {
			if (totalBytes <= this.maxTotalBytes) break;
			if (entry.id === protectedId) continue;
			await this.removeEntryFiles(entry.id);
			totalBytes -= entry.sizeBytes;
		}
	}
	async save(buffer, fileName) {
		await fs.mkdir(this.baseDir, { recursive: true });
		const id = crypto.randomUUID();
		const docxPath = this.resolveSafePath(id, ".docx");
		const metaPath = this.resolveSafePath(id, ".meta.json");
		if (!docxPath || !metaPath) throw new Error("Failed to resolve safe storage path for temporary DOCX.");
		const createdAt = this.now();
		const meta = {
			id,
			fileName: sanitizeStoredFileName(fileName),
			filePath: docxPath,
			createdAt,
			expiresAt: createdAt + this.ttlMs,
			sizeBytes: buffer.byteLength
		};
		await fs.writeFile(docxPath, buffer);
		await fs.writeFile(metaPath, JSON.stringify(meta), "utf8");
		await this.enforceSizeCap(id);
		return meta;
	}
	async get(id) {
		const docxPath = this.resolveSafePath(id, ".docx");
		const metaPath = this.resolveSafePath(id, ".meta.json");
		if (!docxPath || !metaPath) return null;
		let meta;
		try {
			const raw = await fs.readFile(metaPath, "utf8");
			const parsed = JSON.parse(raw);
			if (!isValidMetadata(parsed) || parsed.id !== id) return null;
			meta = parsed;
		} catch {
			return null;
		}
		if (meta.expiresAt <= this.now()) {
			await this.removeEntryFiles(id);
			return null;
		}
		try {
			const buf = await fs.readFile(docxPath);
			return {
				meta,
				buffer: new Uint8Array(buf)
			};
		} catch {
			return null;
		}
	}
	async cleanupExpired() {
		let fileNames;
		try {
			fileNames = await fs.readdir(this.baseDir);
		} catch {
			return 0;
		}
		const currentNow = this.now();
		let removed = 0;
		const validMetaIds = /* @__PURE__ */ new Set();
		const removedIds = /* @__PURE__ */ new Set();
		for (const name$1 of fileNames) {
			if (!name$1.endsWith(".meta.json")) continue;
			const id = name$1.slice(0, -10);
			const metaPath = this.resolveSafePath(id, ".meta.json");
			if (!metaPath) continue;
			try {
				const raw = await fs.readFile(metaPath, "utf8");
				const parsed = JSON.parse(raw);
				if (!isValidMetadata(parsed) || parsed.id !== id || parsed.expiresAt <= currentNow) {
					await this.removeEntryFiles(id);
					removedIds.add(id);
					removed += 1;
				} else validMetaIds.add(id);
			} catch {
				await this.removeEntryFiles(id);
				removedIds.add(id);
				removed += 1;
			}
		}
		for (const name$1 of fileNames) {
			if (!name$1.endsWith(".docx")) continue;
			const id = name$1.slice(0, -5);
			if (!UUID_RE.test(id) || validMetaIds.has(id) || removedIds.has(id)) continue;
			const docxPath = this.resolveSafePath(id, ".docx");
			if (docxPath) {
				await fs.unlink(docxPath).catch(() => {});
				removed += 1;
			}
		}
		return removed;
	}
	startCleanupTimer() {
		const timer = setInterval(() => {
			this.cleanupExpired().catch(() => {});
		}, this.cleanupIntervalMs);
		timer.unref();
		return () => {
			clearInterval(timer);
		};
	}
};

//#endregion
//#region src/rules/defaults.ts
/**
* Generates starter two-tier translation rule sets for Sun Group / Marcom (`en` and `vi`).
* Every generated rule set, glossary term, and context profile is regular editable data.
*
* @param nowIso - Optional ISO-8601 timestamp for `updatedAt` fields (defaults to current time).
* @returns Starter list of `LanguageRuleSet` objects.
*/
function createDefaultLanguageRuleSets(nowIso = (/* @__PURE__ */ new Date()).toISOString()) {
	const actor = "system-default";
	return [{
		langCode: "en",
		displayName: "Tiếng Anh (English)",
		enabled: true,
		styleGuidelines: [
			"Write natural, refined, internationally idiomatic English rather than literal word-for-word translation from Vietnamese.",
			"Use clear active voice and concise sentences aligned with Sun Group premium hospitality and destination brand positioning.",
			"Keep Sun Group ecosystem brand names unchanged and avoid duplicating words such as \"Group\"."
		],
		formattingRules: [
			"Format dates in English style (e.g., March 15, 2026).",
			"Use comma (,) for thousands and period (.) for decimals (e.g., VND 1,500,000 or 12.5%).",
			"Place currency codes consistently before amounts (e.g., VND 500,000; USD 1,200)."
		],
		doNotUse: [
			{
				id: "en-dnu-1",
				term: "Sun Group Group",
				replacement: "Sun Group",
				note: "Tránh lặp từ Group khi dịch \"Tập đoàn Sun Group\"."
			},
			{
				id: "en-dnu-2",
				term: "cheap",
				replacement: "accessible",
				note: "Không phù hợp định vị thương hiệu cao cấp."
			},
			{
				id: "en-dnu-3",
				term: "very good",
				replacement: "exceptional",
				note: "Tránh tính từ quá chung chung trong văn bản thương hiệu."
			}
		],
		glossary: [
			{
				id: "en-gl-1",
				source: "Sun Group",
				target: "Sun Group",
				keepOriginal: true,
				caseSensitive: true,
				note: "Thương hiệu Tập đoàn — giữ nguyên không dịch."
			},
			{
				id: "en-gl-2",
				source: "Sun World",
				target: "Sun World",
				keepOriginal: true,
				caseSensitive: true,
				note: "Thương hiệu vui chơi giải trí — giữ nguyên không dịch."
			},
			{
				id: "en-gl-3",
				source: "Sun Property",
				target: "Sun Property",
				keepOriginal: true,
				caseSensitive: true,
				note: "Thương hiệu bất động sản cao cấp — giữ nguyên không dịch."
			},
			{
				id: "en-gl-4",
				source: "Sun Hospitality Group",
				target: "Sun Hospitality Group",
				keepOriginal: true,
				caseSensitive: true,
				note: "Thương hiệu du lịch nghỉ dưỡng — giữ nguyên không dịch."
			},
			{
				id: "en-gl-5",
				source: "Tập đoàn Sun Group",
				target: "Sun Group",
				keepOriginal: false,
				caseSensitive: false,
				note: "Dùng ngắn gọn \"Sun Group\" trong tiếng Anh."
			},
			{
				id: "en-gl-6",
				source: "Khu du lịch",
				target: "tourist complex",
				keepOriginal: false,
				caseSensitive: false,
				note: "Thuật ngữ mặc định cho tổ hợp du lịch quy mô lớn."
			}
		],
		examples: [{
			id: "en-ex-1",
			source: "Tập đoàn Sun Group kiến tạo những công trình biểu tượng tại Việt Nam.",
			target: "Sun Group creates iconic landmarks across Vietnam.",
			note: "Mẫu chuyển ngữ tự nhiên, giữ nguyên tên thương hiệu."
		}],
		contexts: [
			{
				id: "pr",
				name: "Báo chí / PR",
				triggerKeywords: [
					"báo chí",
					"pr",
					"thông cáo",
					"press release",
					"bài báo",
					"truyền thông"
				],
				extraStyleGuidelines: ["Adopt an objective, third-person journalistic tone suitable for international press releases.", "Lead with key facts, milestones, and verifiable figures; avoid overly promotional exclamation marks."],
				extraFormattingRules: ["Use AP-style attribution for executive quotes and include full titles on first mention."],
				glossaryOverrides: [{
					id: "en-pr-gl-1",
					source: "Khu du lịch",
					target: "tourism destination",
					keepOriginal: false,
					caseSensitive: false,
					note: "Ưu tiên dùng trong thông cáo báo chí quốc tế."
				}],
				doNotUseOverrides: [{
					id: "en-pr-dnu-1",
					term: "world-class best",
					replacement: "internationally acclaimed",
					note: "Tránh siêu cấp từ thiếu căn cứ trong bài PR."
				}],
				examples: [{
					id: "en-pr-ex-1",
					source: "Sự kiện đánh dấu bước phát triển mới của Sun World tại Phú Quốc.",
					target: "The event marks a new milestone for Sun World in Phu Quoc.",
					note: "Văn phong thông cáo báo chí chuẩn mực."
				}],
				updatedBy: actor,
				updatedAt: nowIso
			},
			{
				id: "marketing",
				name: "Marketing / Brochure",
				triggerKeywords: [
					"marketing",
					"brochure",
					"quảng cáo",
					"campaign",
					"social",
					"landing page",
					"bài đăng"
				],
				extraStyleGuidelines: ["Use evocative, sensory-rich luxury hospitality language that inspires travel and discovery.", "Keep headlines punchy and benefit-driven while staying faithful to factual claims."],
				extraFormattingRules: ["Preserve short scannable bullet points and call-to-action phrasing."],
				glossaryOverrides: [{
					id: "en-mkt-gl-1",
					source: "Khu du lịch",
					target: "premier destination",
					keepOriginal: false,
					caseSensitive: false,
					note: "Giàu cảm xúc hơn cho ấn phẩm quảng bá."
				}],
				doNotUseOverrides: [],
				examples: [{
					id: "en-mkt-ex-1",
					source: "Trải nghiệm nghỉ dưỡng đẳng cấp giữa thiên nhiên nguyên sơ.",
					target: "Indulge in elevated resort living amidst untouched nature.",
					note: "Văn phong brochure nghỉ dưỡng cao cấp."
				}],
				updatedBy: actor,
				updatedAt: nowIso
			},
			{
				id: "legal",
				name: "Pháp lý / Hợp đồng",
				triggerKeywords: [
					"pháp lý",
					"hợp đồng",
					"legal",
					"contract",
					"điều khoản",
					"thỏa thuận",
					"quy chế"
				],
				extraStyleGuidelines: ["Prioritize precision, unambiguity, and strict consistency of defined terms across clauses.", "Use \"shall\" for binding obligations and avoid stylistic synonyms for defined legal entities."],
				extraFormattingRules: ["Preserve clause numbering, cross-references, and capitalized Defined Terms exactly."],
				glossaryOverrides: [{
					id: "en-leg-gl-1",
					source: "Bên A",
					target: "Party A",
					keepOriginal: false,
					caseSensitive: false,
					note: "Thuật ngữ chuẩn trong hợp đồng."
				}, {
					id: "en-leg-gl-2",
					source: "Điều khoản",
					target: "Clause",
					keepOriginal: false,
					caseSensitive: false,
					note: "Giữ nhất quán xuyên suốt văn bản pháp lý."
				}],
				doNotUseOverrides: [],
				examples: [],
				updatedBy: actor,
				updatedAt: nowIso
			},
			{
				id: "executive",
				name: "Phát biểu Lãnh đạo",
				triggerKeywords: [
					"phát biểu",
					"lãnh đạo",
					"speech",
					"keynote",
					"chủ tịch",
					"tổng giám đốc",
					"diễn văn"
				],
				extraStyleGuidelines: ["Craft dignified, visionary, and naturally spoken English with balanced rhythm for live delivery.", "Maintain warm formality, gracious acknowledgements, and confident strategic framing."],
				extraFormattingRules: ["Keep paragraphs concise with natural breathing pauses suitable for teleprompter or podium reading."],
				glossaryOverrides: [],
				doNotUseOverrides: [],
				examples: [],
				updatedBy: actor,
				updatedAt: nowIso
			}
		],
		updatedBy: actor,
		updatedAt: nowIso
	}, {
		langCode: "vi",
		displayName: "Tiếng Việt",
		enabled: true,
		styleGuidelines: ["Diễn đạt bằng tiếng Việt tự nhiên, trang trọng và súc tích; tránh lối dịch từng từ theo cấu trúc câu tiếng Anh.", "Giữ nguyên các tên thương hiệu thuộc hệ sinh thái Sun Group và thống nhất đại từ xưng hô theo ngữ cảnh."],
		formattingRules: ["Định dạng ngày tháng theo chuẩn dd/MM/yyyy (ví dụ: 15/03/2026).", "Dùng dấu chấm (.) phân tách hàng nghìn và dấu phẩy (,) cho phần thập phân (ví dụ: 1.500.000 VNĐ; 12,5%)."],
		doNotUse: [{
			id: "vi-dnu-1",
			term: "một cách rất",
			replacement: "rất",
			note: "Tránh lối dịch máy từ trạng từ \"-ly\" trong tiếng Anh."
		}],
		glossary: [
			{
				id: "vi-gl-1",
				source: "Sun Group",
				target: "Sun Group",
				keepOriginal: true,
				caseSensitive: true,
				note: "Thương hiệu Tập đoàn — giữ nguyên không dịch."
			},
			{
				id: "vi-gl-2",
				source: "Sun World",
				target: "Sun World",
				keepOriginal: true,
				caseSensitive: true,
				note: "Thương hiệu vui chơi giải trí — giữ nguyên không dịch."
			},
			{
				id: "vi-gl-3",
				source: "Sun Property",
				target: "Sun Property",
				keepOriginal: true,
				caseSensitive: true,
				note: "Thương hiệu bất động sản cao cấp — giữ nguyên không dịch."
			}
		],
		examples: [{
			id: "vi-ex-1",
			source: "Sun Group continues to elevate Vietnam on the global tourism map.",
			target: "Sun Group tiếp tục nâng tầm vị thế Việt Nam trên bản đồ du lịch thế giới.",
			note: "Chuyển ngữ mượt mà, giữ đúng tinh thần thương hiệu."
		}],
		contexts: [],
		updatedBy: actor,
		updatedAt: nowIso
	}];
}

//#endregion
//#region src/rules/resolver.ts
const DEFAULT_MAX_GLOSSARY_ENTRIES = 200;
const LANG_ALIAS_MAP = {
	en: "en",
	eng: "en",
	english: "en",
	"tiếng anh": "en",
	"tieng anh": "en",
	anh: "en",
	"anh ngữ": "en",
	"anh ngu": "en",
	vi: "vi",
	vie: "vi",
	vn: "vi",
	vietnamese: "vi",
	"tiếng việt": "vi",
	"tieng viet": "vi",
	việt: "vi",
	viet: "vi",
	"việt ngữ": "vi",
	"viet ngu": "vi",
	zh: "zh",
	zho: "zh",
	chi: "zh",
	cn: "zh",
	chinese: "zh",
	mandarin: "zh",
	"tiếng trung": "zh",
	"tieng trung": "zh",
	trung: "zh",
	"trung quốc": "zh",
	"trung quoc": "zh",
	"tiếng hoa": "zh",
	"tieng hoa": "zh",
	"hoa ngữ": "zh",
	ko: "ko",
	kor: "ko",
	kr: "ko",
	korean: "ko",
	"tiếng hàn": "ko",
	"tieng han": "ko",
	hàn: "ko",
	"hàn quốc": "ko",
	"han quoc": "ko",
	ja: "ja",
	jpn: "ja",
	jp: "ja",
	japanese: "ja",
	"tiếng nhật": "ja",
	"tieng nhat": "ja",
	nhật: "ja",
	"nhật bản": "ja",
	"nhat ban": "ja",
	ru: "ru",
	rus: "ru",
	russian: "ru",
	"tiếng nga": "ru",
	"tieng nga": "ru",
	nga: "ru",
	fr: "fr",
	fra: "fr",
	fre: "fr",
	french: "fr",
	"tiếng pháp": "fr",
	"tieng phap": "fr",
	pháp: "fr",
	phap: "fr"
};
/**
* Normalizes a human language name, regional BCP-47 tag, or ISO code into a canonical lowercase ISO code.
*
* @param input - Raw language identifier (e.g., `"Tiếng Anh"`, `"en-US"`, `"zh-CN"`).
* @returns Normalized lowercase language code (e.g., `"en"`, `"zh"`).
*/
function normalizeLangCode(input) {
	const cleaned = input.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
	if (!cleaned) return "";
	const direct = LANG_ALIAS_MAP[cleaned];
	if (direct) return direct;
	const subtagMatch = /^([a-z]{2,3})[-_][a-z0-9]{2,}$/.exec(cleaned);
	if (subtagMatch) {
		const primary = subtagMatch[1];
		return LANG_ALIAS_MAP[primary] ?? primary;
	}
	return cleaned;
}
function matchContextProfile(contexts, contextId, promptText) {
	if (contexts.length === 0) return void 0;
	const wanted = contextId?.trim().toLowerCase();
	if (wanted) {
		const byId = contexts.find((c) => c.id.trim().toLowerCase() === wanted);
		if (byId) return byId;
		const byName = contexts.find((c) => c.name.trim().toLowerCase() === wanted);
		if (byName) return byName;
	}
	const prompt = promptText?.normalize("NFC").toLowerCase().trim();
	if (!prompt) return void 0;
	let best;
	let bestScore = 0;
	for (const ctx of contexts) {
		let score = 0;
		for (const kw of ctx.triggerKeywords) {
			const normalizedKw = kw.normalize("NFC").trim().toLowerCase();
			if (normalizedKw && prompt.includes(normalizedKw)) score = Math.max(score, normalizedKw.length);
		}
		if (score > bestScore) {
			bestScore = score;
			best = ctx;
		}
	}
	return best;
}
function glossaryEntriesMatch(a, b) {
	const srcA = a.source.trim();
	const srcB = b.source.trim();
	if (a.caseSensitive && b.caseSensitive) return srcA === srcB;
	return srcA.toLowerCase() === srcB.toLowerCase();
}
function mergeGlossary(base, overrides) {
	const merged = base.map((entry) => ({ ...entry }));
	for (const override of overrides) {
		const idx = merged.findIndex((existing) => glossaryEntriesMatch(existing, override));
		if (idx >= 0) merged[idx] = { ...override };
		else merged.push({ ...override });
	}
	return merged;
}
function mergeDoNotUse(base, overrides) {
	const merged = base.map((entry) => ({ ...entry }));
	for (const override of overrides) {
		const targetTerm = override.term.trim().toLowerCase();
		const idx = merged.findIndex((existing) => existing.term.trim().toLowerCase() === targetTerm);
		if (idx >= 0) merged[idx] = { ...override };
		else merged.push({ ...override });
	}
	return merged;
}
function filterGlossaryForSource(entries, sourceText, maxEntries) {
	if (entries.length <= maxEntries) return entries;
	if (sourceText === void 0) return entries;
	const sourceLower = sourceText.toLowerCase();
	const matched = [];
	for (const entry of entries) {
		const needle = entry.source.trim();
		if (!needle) continue;
		if (entry.caseSensitive ? sourceText.includes(needle) : sourceLower.includes(needle.toLowerCase())) matched.push(entry);
	}
	if (matched.length <= maxEntries) return matched;
	return matched.slice().sort((a, b) => {
		if (a.keepOriginal !== b.keepOriginal) return a.keepOriginal ? -1 : 1;
		return b.source.length - a.source.length;
	}).slice(0, maxEntries);
}
/**
* Resolves the effective two-tier translation rules for a target language and optional context.
*
* - Only `enabled === true` rule sets are applied; missing or disabled languages return `hasRuleSet: false`.
* - Tier 2 context profiles (matched via `contextId` or `promptText` trigger keywords) append guidelines,
*   formatting rules, and examples, and override matching Tier 1 `glossary` / `doNotUse` entries.
* - When `sourceText` is provided and the merged glossary exceeds `maxGlossaryEntries` (default 200),
*   only glossary entries appearing in `sourceText` (respecting `caseSensitive`) are kept, capped at `maxGlossaryEntries`.
*
* @param ruleSets - All configured language rule sets.
* @param targetLang - Target language code or human name.
* @param options - Optional context selector, user prompt text, source text, and glossary cap.
* @returns Effective merged rules ready for prompt assembly and post-checking.
*/
function resolveEffectiveRules(ruleSets, targetLang, options) {
	const normalizedLang = normalizeLangCode(targetLang);
	const matchedLang = ruleSets.find((rs) => normalizeLangCode(rs.langCode) === normalizedLang);
	if (!matchedLang || !matchedLang.enabled) return {
		langCode: normalizedLang,
		displayName: matchedLang?.displayName ?? normalizedLang,
		hasRuleSet: false,
		styleGuidelines: [],
		formattingRules: [],
		doNotUse: [],
		glossary: [],
		examples: []
	};
	const matchedContext = matchContextProfile(matchedLang.contexts, options?.contextId, options?.promptText);
	const styleGuidelines = [...matchedLang.styleGuidelines, ...matchedContext?.extraStyleGuidelines ?? []];
	const formattingRules = [...matchedLang.formattingRules, ...matchedContext?.extraFormattingRules ?? []];
	const examples = [...matchedLang.examples, ...matchedContext?.examples ?? []];
	const doNotUse = mergeDoNotUse(matchedLang.doNotUse, matchedContext?.doNotUseOverrides ?? []);
	const mergedGlossary = mergeGlossary(matchedLang.glossary, matchedContext?.glossaryOverrides ?? []);
	const maxGlossary = options?.maxGlossaryEntries ?? DEFAULT_MAX_GLOSSARY_ENTRIES;
	const glossary = filterGlossaryForSource(mergedGlossary, options?.sourceText, maxGlossary);
	return {
		langCode: matchedLang.langCode,
		displayName: matchedLang.displayName,
		hasRuleSet: true,
		...matchedContext ? {
			contextId: matchedContext.id,
			contextName: matchedContext.name
		} : {},
		styleGuidelines,
		formattingRules,
		doNotUse,
		glossary,
		examples
	};
}

//#endregion
//#region src/rules/glossary-io.ts
function stripBom(text) {
	return text.startsWith("﻿") ? text.slice(1) : text;
}
/**
* Pure RFC-4180 CSV parser preserving the 1-based starting line number of every logical row.
*/
function parseRfc4180Rows(raw) {
	const text = stripBom(raw);
	const rows = [];
	const errors = [];
	let currentRow = [];
	let currentField = "";
	let inQuotes = false;
	let fieldStartLine = 1;
	let rowStartLine = 1;
	let line = 1;
	let i = 0;
	while (i < text.length) {
		const ch = text[i];
		if (inQuotes) {
			if (ch === "\"") {
				if (text[i + 1] === "\"") {
					currentField += "\"";
					i += 2;
					continue;
				}
				inQuotes = false;
				i += 1;
				continue;
			}
			if (ch === "\r") {
				if (text[i + 1] === "\n") {
					currentField += "\n";
					line += 1;
					i += 2;
					continue;
				}
				currentField += "\n";
				line += 1;
				i += 1;
				continue;
			}
			if (ch === "\n") {
				currentField += "\n";
				line += 1;
				i += 1;
				continue;
			}
			currentField += ch;
			i += 1;
			continue;
		}
		if (ch === "\"" && currentField.length === 0) {
			inQuotes = true;
			fieldStartLine = line;
			i += 1;
			continue;
		}
		if (ch === ",") {
			currentRow.push(currentField);
			currentField = "";
			i += 1;
			continue;
		}
		if (ch === "\r" || ch === "\n") {
			currentRow.push(currentField);
			rows.push({
				line: rowStartLine,
				cells: currentRow
			});
			currentRow = [];
			currentField = "";
			if (ch === "\r" && text[i + 1] === "\n") i += 2;
			else i += 1;
			line += 1;
			rowStartLine = line;
			continue;
		}
		currentField += ch;
		i += 1;
	}
	if (inQuotes) errors.push({
		line: fieldStartLine,
		message: "Chuỗi trích dẫn CSV thiếu dấu ngoặc kép đóng (\")."
	});
	if (currentRow.length > 0 || currentField.length > 0) {
		currentRow.push(currentField);
		rows.push({
			line: rowStartLine,
			cells: currentRow
		});
	}
	return {
		rows,
		errors
	};
}
function parseBooleanCell(raw, fieldName, line, errors) {
	const val = (raw ?? "").trim().toLowerCase();
	if (val === "" || val === "false" || val === "0" || val === "no" || val === "không" || val === "khong") return false;
	if (val === "true" || val === "1" || val === "yes" || val === "có" || val === "co" || val === "x") return true;
	errors.push({
		line,
		message: `Giá trị boolean không hợp lệ ở cột "${fieldName}": "${raw ?? ""}".`
	});
	return false;
}
/**
* Parses a UTF-8 RFC-4180 CSV glossary document with columns
* `source,target,keepOriginal,caseSensitive,note` (and optional `id`).
*
* @param csvText - Raw CSV text (UTF-8 BOM supported).
* @returns Parsed `GlossaryEntry[]` on success or line-indexed validation errors.
*/
function parseGlossaryCsv(csvText) {
	const { rows, errors } = parseRfc4180Rows(csvText);
	if (errors.length > 0) return {
		ok: false,
		errors
	};
	const nonEmptyRows = rows.filter((r) => r.cells.some((cell) => cell.trim().length > 0));
	if (nonEmptyRows.length === 0) return {
		ok: false,
		errors: [{
			line: 1,
			message: "Tệp CSV trống, không có dòng tiêu đề."
		}]
	};
	const headerRow = nonEmptyRows[0];
	const colIndex = /* @__PURE__ */ new Map();
	headerRow.cells.forEach((cell, idx) => {
		const normalized = cell.trim().toLowerCase().replace(/[\s_-]+/g, "");
		if (normalized) colIndex.set(normalized, idx);
	});
	const sourceIdx = colIndex.get("source");
	const targetIdx = colIndex.get("target");
	const keepOriginalIdx = colIndex.get("keeporiginal");
	const caseSensitiveIdx = colIndex.get("casesensitive");
	const noteIdx = colIndex.get("note");
	const idIdx = colIndex.get("id");
	if (sourceIdx === void 0) return {
		ok: false,
		errors: [{
			line: headerRow.line,
			message: "Thiếu cột bắt buộc \"source\" trong dòng tiêu đề CSV."
		}]
	};
	const entries = [];
	for (const row of nonEmptyRows.slice(1)) {
		const source = (row.cells[sourceIdx] ?? "").trim();
		if (!source) {
			errors.push({
				line: row.line,
				message: "Thiếu trường bắt buộc \"source\"."
			});
			continue;
		}
		const keepOriginal = parseBooleanCell(keepOriginalIdx !== void 0 ? row.cells[keepOriginalIdx] : void 0, "keepOriginal", row.line, errors);
		const caseSensitive = parseBooleanCell(caseSensitiveIdx !== void 0 ? row.cells[caseSensitiveIdx] : void 0, "caseSensitive", row.line, errors);
		let target = (targetIdx !== void 0 ? row.cells[targetIdx] ?? "" : "").trim();
		if (keepOriginal && !target) target = source;
		else if (!keepOriginal && !target) {
			errors.push({
				line: row.line,
				message: "Thiếu trường \"target\" khi keepOriginal=false."
			});
			continue;
		}
		const rawNote = (noteIdx !== void 0 ? row.cells[noteIdx] ?? "" : "").trim();
		const candidate = {
			id: (idIdx !== void 0 ? row.cells[idIdx] ?? "" : "").trim() || randomUUID(),
			source,
			target,
			keepOriginal,
			caseSensitive,
			...rawNote ? { note: rawNote } : {}
		};
		const validated = GlossaryEntrySchema.safeParse(candidate);
		if (!validated.success) {
			errors.push({
				line: row.line,
				message: validated.error.issues.map((iss) => iss.message).join("; ")
			});
			continue;
		}
		entries.push(validated.data);
	}
	if (errors.length > 0) return {
		ok: false,
		errors
	};
	return {
		ok: true,
		entries
	};
}
/**
* Parses a JSON glossary payload accepting either a bare `GlossaryEntry[]` array
* or an object `{ glossary: GlossaryEntry[] }`.
*
* @param jsonText - Raw JSON text.
* @returns Parsed `GlossaryEntry[]` on success or 1-based item-indexed validation errors.
*/
function parseGlossaryJson(jsonText) {
	const cleaned = stripBom(jsonText).trim();
	if (!cleaned) return {
		ok: false,
		errors: [{
			line: 1,
			message: "Tệp JSON trống."
		}]
	};
	let parsed;
	try {
		parsed = JSON.parse(cleaned);
	} catch (err) {
		return {
			ok: false,
			errors: [{
				line: 1,
				message: `Cú pháp JSON không hợp lệ: ${err instanceof Error ? err.message : String(err)}`
			}]
		};
	}
	let rawItems;
	if (Array.isArray(parsed)) rawItems = parsed;
	else if (parsed !== null && typeof parsed === "object" && "glossary" in parsed && Array.isArray(parsed.glossary)) rawItems = parsed.glossary;
	else return {
		ok: false,
		errors: [{
			line: 1,
			message: "JSON phải là mảng GlossaryEntry hoặc object chứa mảng \"glossary\"."
		}]
	};
	const entries = [];
	const errors = [];
	rawItems.forEach((item, index) => {
		const itemLine = index + 1;
		if (item === null || typeof item !== "object" || Array.isArray(item)) {
			errors.push({
				line: itemLine,
				message: `Phần tử #${itemLine} phải là một object.`
			});
			return;
		}
		const record = item;
		if (typeof record.source !== "string" || record.source.trim().length === 0) {
			errors.push({
				line: itemLine,
				message: `Phần tử #${itemLine}: thiếu trường bắt buộc "source".`
			});
			return;
		}
		const source = record.source.trim();
		let keepOriginal = false;
		if (record.keepOriginal !== void 0) {
			if (typeof record.keepOriginal !== "boolean") {
				errors.push({
					line: itemLine,
					message: `Phần tử #${itemLine}: trường "keepOriginal" phải là boolean.`
				});
				return;
			}
			keepOriginal = record.keepOriginal;
		}
		let caseSensitive = false;
		if (record.caseSensitive !== void 0) {
			if (typeof record.caseSensitive !== "boolean") {
				errors.push({
					line: itemLine,
					message: `Phần tử #${itemLine}: trường "caseSensitive" phải là boolean.`
				});
				return;
			}
			caseSensitive = record.caseSensitive;
		}
		let target = "";
		if (record.target !== void 0) {
			if (typeof record.target !== "string") {
				errors.push({
					line: itemLine,
					message: `Phần tử #${itemLine}: trường "target" phải là chuỗi.`
				});
				return;
			}
			target = record.target.trim();
		}
		if (keepOriginal && !target) target = source;
		else if (!keepOriginal && !target) {
			errors.push({
				line: itemLine,
				message: `Phần tử #${itemLine}: thiếu trường "target" khi keepOriginal=false.`
			});
			return;
		}
		let note;
		if (record.note !== void 0 && record.note !== null) {
			if (typeof record.note !== "string") {
				errors.push({
					line: itemLine,
					message: `Phần tử #${itemLine}: trường "note" phải là chuỗi.`
				});
				return;
			}
			const trimmedNote = record.note.trim();
			if (trimmedNote) note = trimmedNote;
		}
		const rawId = typeof record.id === "string" && record.id.trim().length > 0 ? record.id.trim() : randomUUID();
		const validated = GlossaryEntrySchema.safeParse({
			id: rawId,
			source,
			target,
			keepOriginal,
			caseSensitive,
			...note !== void 0 ? { note } : {}
		});
		if (!validated.success) {
			errors.push({
				line: itemLine,
				message: `Phần tử #${itemLine}: ${validated.error.issues.map((iss) => iss.message).join("; ")}`
			});
			return;
		}
		entries.push(validated.data);
	});
	if (errors.length > 0) return {
		ok: false,
		errors
	};
	return {
		ok: true,
		entries
	};
}
function entriesMatchBySource(a, b) {
	const srcA = a.source.trim();
	const srcB = b.source.trim();
	if (a.caseSensitive && b.caseSensitive) return srcA === srcB;
	return srcA.toLowerCase() === srcB.toLowerCase();
}
function entriesContentEqual(a, b) {
	return a.source.trim() === b.source.trim() && a.target === b.target && a.keepOriginal === b.keepOriginal && a.caseSensitive === b.caseSensitive && (a.note ?? "") === (b.note ?? "");
}
/**
* Merges or replaces an existing glossary list with incoming validated entries.
*
* - `merge`: matches by `source` respecting `caseSensitive`; updates differing matches, skips identical ones, appends new terms.
* - `replace`: replaces the glossary with the deduplicated incoming entries.
*
* @param existing - Current glossary entries.
* @param incoming - Incoming glossary entries to import.
* @param mode - `'merge'` or `'replace'`.
* @returns Next glossary array and import statistics.
*/
function mergeGlossaryEntries(existing, incoming, mode) {
	let added = 0;
	let updated = 0;
	let skipped = 0;
	if (mode === "replace") {
		const next$1 = [];
		for (const item of incoming) {
			const idx = next$1.findIndex((e) => entriesMatchBySource(e, item));
			if (idx >= 0) if (entriesContentEqual(next$1[idx], item)) skipped += 1;
			else {
				next$1[idx] = {
					...item,
					id: next$1[idx].id
				};
				updated += 1;
			}
			else {
				next$1.push({ ...item });
				added += 1;
			}
		}
		return {
			entries: next$1,
			stats: {
				added,
				updated,
				skipped,
				total: next$1.length
			}
		};
	}
	const next = existing.map((e) => ({ ...e }));
	for (const item of incoming) {
		const idx = next.findIndex((e) => entriesMatchBySource(e, item));
		if (idx >= 0) if (entriesContentEqual(next[idx], item)) skipped += 1;
		else {
			next[idx] = {
				...item,
				id: next[idx].id
			};
			updated += 1;
		}
		else {
			next.push({ ...item });
			added += 1;
		}
	}
	return {
		entries: next,
		stats: {
			added,
			updated,
			skipped,
			total: next.length
		}
	};
}

//#endregion
//#region src/api/routes.ts
const TRANSLATION_ROUTE_PATHS = [
	`${API_PREFIX}/rules`,
	`${API_PREFIX}/rules-delete`,
	`${API_PREFIX}/glossary-import`,
	`${API_PREFIX}/audit`,
	`${API_PREFIX}/test-translate`,
	`${API_PREFIX}/export-docx`,
	`${API_PREFIX}/download`
];
const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const rulesPostSchema = z.discriminatedUnion("kind", [z.object({
	kind: z.literal("language"),
	ruleSet: LanguageRuleSetSchema,
	summary: z.string().optional()
}), z.object({
	kind: z.literal("context"),
	langCode: z.string().trim().min(1),
	profile: ContextProfileSchema,
	summary: z.string().optional()
})]);
const rulesDeleteSchema = z.discriminatedUnion("kind", [z.object({
	kind: z.literal("language"),
	langCode: z.string().trim().min(1)
}), z.object({
	kind: z.literal("context"),
	langCode: z.string().trim().min(1),
	contextId: z.string().trim().min(1)
})]);
const glossaryImportSchema = z.object({
	langCode: z.string().trim().min(1),
	contextId: z.string().trim().min(1).optional(),
	format: z.enum(["csv", "json"]),
	mode: z.enum(["merge", "replace"]),
	content: z.string()
});
const testTranslateSchema = z.object({
	text: z.string().trim().min(1, "Nội dung cần dịch không được để trống."),
	targetLang: z.string().trim().min(1, "Thiếu mã ngôn ngữ đích."),
	contextId: z.string().trim().min(1).optional()
});
const exportDocxSchema = z.object({
	title: z.string().optional(),
	contentMarkdown: z.string().trim().min(1, "Nội dung xuất .docx không được để trống."),
	targetLang: z.string().trim().min(1, "Thiếu mã ngôn ngữ đích."),
	fileName: z.string().optional()
});
/**
* Extracts the authenticated actor email from IAP or OAuth2 proxy headers,
* falling back to `'local-user'` on Desktop or unauthenticated local setups.
*/
function extractActorEmail(headers) {
	const iapHeader = headers.get("x-goog-authenticated-user-email")?.trim();
	if (iapHeader) {
		const stripped = iapHeader.replace(/^accounts\.google\.com:/i, "").trim();
		if (stripped) return stripped;
	}
	const forwarded = headers.get("x-forwarded-email")?.trim();
	if (forwarded) return forwarded;
	const authRequest = headers.get("x-auth-request-email")?.trim();
	if (authRequest) return authRequest;
	return "local-user";
}
/**
* Builds a safe RFC-6266 / RFC-5987 `Content-Disposition: attachment` header
* with both an ASCII fallback filename and UTF-8 `filename*`.
*/
function contentDispositionSafe(fileName) {
	const cleaned = fileName.replace(/[\r\n\0]/g, "").replace(/^.*[\\/]/, "").trim();
	const finalName = cleaned ? cleaned.toLowerCase().endsWith(".docx") ? cleaned : `${cleaned}.docx` : "translation.docx";
	const asciiFallback = finalName.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7e]/g, "_").replace(/["\\;]/g, "_").replace(/\s+/g, "_").replace(/_+/g, "_").replace(/^_+|_+$/g, "") || "translation.docx";
	return `attachment; filename="${asciiFallback.toLowerCase().endsWith(".docx") ? asciiFallback : `${asciiFallback}.docx`}"; filename*=UTF-8''${encodeURIComponent(finalName).replace(/[!'()*]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`)}`;
}
function jsonResponse(body, status = 200) {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			"content-type": "application/json; charset=utf-8",
			"cache-control": "no-store"
		}
	});
}
async function readJsonBody(request) {
	try {
		return {
			ok: true,
			data: await request.json()
		};
	} catch {
		return {
			ok: false,
			response: jsonResponse({
				ok: false,
				errorCode: "INVALID_JSON",
				error: "Thân yêu cầu JSON không hợp lệ."
			}, 400)
		};
	}
}
function formatZodError(err) {
	return err.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ");
}
/**
* Creates the 7 exact-path HTTP route definitions for `@sungroup/gaip-translation`.
*/
function createTranslationRoutes(deps) {
	const { ruleStore, tempStore, llm } = deps;
	return [
		{
			path: `${API_PREFIX}/rules`,
			methods: ["GET", "POST"],
			requestBody: "buffered",
			async fetch(request) {
				const actorEmail = extractActorEmail(request.headers);
				if (request.method === "GET") try {
					const languages = await ruleStore.listLanguages();
					return jsonResponse({
						ok: true,
						backend: ruleStore.getBackendKind(),
						actorEmail,
						languages
					});
				} catch (err) {
					return jsonResponse({
						ok: false,
						errorCode: "RULES_READ_FAILED",
						error: err instanceof Error ? err.message : String(err)
					}, 500);
				}
				if (request.method === "POST") {
					const parsedBody = await readJsonBody(request);
					if (!parsedBody.ok) return parsedBody.response;
					const validated = rulesPostSchema.safeParse(parsedBody.data);
					if (!validated.success) return jsonResponse({
						ok: false,
						errorCode: "VALIDATION_ERROR",
						error: `Dữ liệu quy tắc không hợp lệ: ${formatZodError(validated.error)}`
					}, 400);
					try {
						if (validated.data.kind === "language") await ruleStore.upsertLanguage(validated.data.ruleSet, actorEmail, validated.data.summary);
						else await ruleStore.upsertContext(validated.data.langCode, validated.data.profile, actorEmail, validated.data.summary);
						return jsonResponse({
							ok: true,
							languages: await ruleStore.listLanguages()
						});
					} catch (err) {
						return jsonResponse({
							ok: false,
							errorCode: "RULES_WRITE_FAILED",
							error: err instanceof Error ? err.message : String(err)
						}, 400);
					}
				}
				return jsonResponse({
					ok: false,
					error: "Method not allowed"
				}, 405);
			}
		},
		{
			path: `${API_PREFIX}/rules-delete`,
			methods: ["POST"],
			requestBody: "buffered",
			async fetch(request) {
				if (request.method !== "POST") return jsonResponse({
					ok: false,
					error: "Method not allowed"
				}, 405);
				const actorEmail = extractActorEmail(request.headers);
				const parsedBody = await readJsonBody(request);
				if (!parsedBody.ok) return parsedBody.response;
				const validated = rulesDeleteSchema.safeParse(parsedBody.data);
				if (!validated.success) return jsonResponse({
					ok: false,
					errorCode: "VALIDATION_ERROR",
					error: `Yêu cầu xóa không hợp lệ: ${formatZodError(validated.error)}`
				}, 400);
				try {
					if (validated.data.kind === "language") await ruleStore.deleteLanguage(validated.data.langCode, actorEmail);
					else await ruleStore.deleteContext(validated.data.langCode, validated.data.contextId, actorEmail);
					return jsonResponse({
						ok: true,
						languages: await ruleStore.listLanguages()
					});
				} catch (err) {
					return jsonResponse({
						ok: false,
						errorCode: "RULES_DELETE_FAILED",
						error: err instanceof Error ? err.message : String(err)
					}, 500);
				}
			}
		},
		{
			path: `${API_PREFIX}/glossary-import`,
			methods: ["POST"],
			requestBody: "buffered",
			async fetch(request) {
				if (request.method !== "POST") return jsonResponse({
					ok: false,
					error: "Method not allowed"
				}, 405);
				const actorEmail = extractActorEmail(request.headers);
				const parsedBody = await readJsonBody(request);
				if (!parsedBody.ok) return parsedBody.response;
				const validated = glossaryImportSchema.safeParse(parsedBody.data);
				if (!validated.success) return jsonResponse({
					ok: false,
					errorCode: "VALIDATION_ERROR",
					error: `Tham số nhập Glossary không hợp lệ: ${formatZodError(validated.error)}`
				}, 400);
				const { langCode, contextId, format, mode, content } = validated.data;
				const parseResult = format === "csv" ? parseGlossaryCsv(content) : parseGlossaryJson(content);
				if (!parseResult.ok) return jsonResponse({
					ok: false,
					error: parseResult.errors[0]?.message ?? "Nội dung Glossary không hợp lệ.",
					errors: parseResult.errors
				}, 400);
				try {
					return jsonResponse({
						ok: true,
						stats: await ruleStore.importGlossary(langCode, contextId, parseResult.entries, mode, actorEmail),
						languages: await ruleStore.listLanguages()
					});
				} catch (err) {
					return jsonResponse({
						ok: false,
						error: err instanceof Error ? err.message : String(err)
					}, 400);
				}
			}
		},
		{
			path: `${API_PREFIX}/audit`,
			methods: ["GET"],
			requestBody: "buffered",
			async fetch(request) {
				if (request.method !== "GET") return jsonResponse({
					ok: false,
					error: "Method not allowed"
				}, 405);
				try {
					const url = new URL(request.url, "http://localhost");
					const rawLimit = Number(url.searchParams.get("limit") ?? "50");
					const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(200, Math.floor(rawLimit))) : 50;
					return jsonResponse({
						ok: true,
						entries: await ruleStore.listAudit(limit)
					});
				} catch (err) {
					return jsonResponse({
						ok: false,
						errorCode: "AUDIT_READ_FAILED",
						error: err instanceof Error ? err.message : String(err)
					}, 500);
				}
			}
		},
		{
			path: `${API_PREFIX}/test-translate`,
			methods: ["POST"],
			requestBody: "buffered",
			async fetch(request) {
				if (request.method !== "POST") return jsonResponse({
					ok: false,
					error: "Method not allowed"
				}, 405);
				const parsedBody = await readJsonBody(request);
				if (!parsedBody.ok) return parsedBody.response;
				const validated = testTranslateSchema.safeParse(parsedBody.data);
				if (!validated.success) return jsonResponse({
					ok: false,
					errorCode: "VALIDATION_ERROR",
					error: formatZodError(validated.error)
				}, 400);
				const { text, targetLang, contextId } = validated.data;
				try {
					const rules = resolveEffectiveRules(await ruleStore.listLanguages(), targetLang, {
						contextId,
						sourceText: text
					});
					const { translatedText, postCheck } = await translatePlainText(llm, text, rules, request.signal);
					return jsonResponse({
						ok: true,
						sourceType: "text",
						targetLang: rules.langCode,
						targetLangName: rules.displayName,
						...rules.contextId ? { contextId: rules.contextId } : {},
						...rules.contextName ? { contextName: rules.contextName } : {},
						hasRuleSet: rules.hasRuleSet,
						translatedText,
						postCheck,
						...!rules.hasRuleSet ? { notice: `Ngôn ngữ "${rules.langCode}" chưa có bộ quy tắc đang bật; bản dịch sử dụng chế độ dịch chuẩn chung.` } : {}
					});
				} catch (err) {
					const aborted = isAbortError(err);
					return jsonResponse({
						ok: false,
						errorCode: aborted ? "ABORTED" : "TRANSLATION_FAILED",
						error: aborted ? "Yêu cầu dịch thử đã bị hủy." : err instanceof Error ? err.message : String(err)
					}, aborted ? 499 : 500);
				}
			}
		},
		{
			path: `${API_PREFIX}/export-docx`,
			methods: ["POST"],
			requestBody: "buffered",
			async fetch(request) {
				if (request.method !== "POST") return jsonResponse({
					ok: false,
					error: "Method not allowed"
				}, 405);
				const parsedBody = await readJsonBody(request);
				if (!parsedBody.ok) return parsedBody.response;
				const validated = exportDocxSchema.safeParse(parsedBody.data);
				if (!validated.success) return jsonResponse({
					ok: false,
					errorCode: "VALIDATION_ERROR",
					error: formatZodError(validated.error)
				}, 400);
				const { title, contentMarkdown, targetLang, fileName } = validated.data;
				try {
					const buffer = await buildDocxFromMarkdown({
						title,
						contentMarkdown,
						targetLang
					});
					const suggested = suggestDocxFileName(fileName ?? title, targetLang);
					const meta = await tempStore.save(buffer, suggested);
					return jsonResponse({
						ok: true,
						downloadId: meta.id,
						fileName: meta.fileName,
						sizeBytes: meta.sizeBytes
					});
				} catch (err) {
					return jsonResponse({
						ok: false,
						errorCode: "DOCX_EXPORT_FAILED",
						error: err instanceof Error ? err.message : String(err)
					}, 500);
				}
			}
		},
		{
			path: `${API_PREFIX}/download`,
			methods: ["GET"],
			requestBody: "buffered",
			async fetch(request) {
				if (request.method !== "GET") return jsonResponse({
					ok: false,
					error: "Method not allowed"
				}, 405);
				const id = new URL(request.url, "http://localhost").searchParams.get("id")?.trim() ?? "";
				if (!id) return jsonResponse({
					ok: false,
					errorCode: "MISSING_DOWNLOAD_ID",
					error: "Thiếu tham số id tệp cần tải xuống."
				}, 404);
				const found = await tempStore.get(id);
				if (!found) return jsonResponse({
					ok: false,
					errorCode: "DOWNLOAD_NOT_FOUND",
					error: "Tệp .docx không tồn tại, sai mã định dạng hoặc đã hết hạn tải xuống."
				}, 404);
				return new Response(Buffer.from(found.buffer), {
					status: 200,
					headers: {
						"content-type": DOCX_MIME,
						"content-disposition": contentDispositionSafe(found.meta.fileName),
						"cache-control": "no-store"
					}
				});
			}
		}
	];
}
/**
* Registers all 7 exact-path routes on `ctx.connection.fetch` and returns a composite disposer.
*/
function registerTranslationRoutes(ctx, deps) {
	const disposers = createTranslationRoutes(deps).map((route) => ctx.connection.fetch.register(route));
	return async () => {
		for (const dispose of disposers.reverse()) await dispose();
	};
}

//#endregion
//#region src/storage/gcp-auth.ts
const DEFAULT_METADATA_TOKEN_URL = "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token";
const DEFAULT_TIMEOUT_MS$1 = 2500;
const TOKEN_REFRESH_BUFFER_SECONDS = 60;
/**
* Zero-dependency GCP access token provider for Cloud Run / GCE environments.
*
* Resolution order:
* 1. Explicit `envToken` option or `process.env.GCP_ACCESS_TOKEN`.
* 2. Cached Metadata Server token (evicted 60 seconds before expiry).
* 3. Cloud Run Metadata Server (`Metadata-Flavor: Google`, 2.5s timeout).
*/
var AccessTokenProvider = class {
	envTokenOverride;
	metadataUrl;
	timeoutMs;
	fetchImpl;
	now;
	cached = null;
	constructor(options = {}) {
		this.envTokenOverride = options.envToken;
		this.metadataUrl = options.metadataUrl ?? DEFAULT_METADATA_TOKEN_URL;
		this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS$1;
		this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
		this.now = options.now ?? (() => Date.now());
	}
	/** Clears any cached metadata access token. */
	clearCache() {
		this.cached = null;
	}
	/**
	* Returns a valid GCP OAuth2 access token, or throws if neither `GCP_ACCESS_TOKEN`
	* nor the GCP Metadata Server is available.
	*/
	async getToken() {
		const envToken = (this.envTokenOverride ?? process.env.GCP_ACCESS_TOKEN ?? "").trim();
		if (envToken) return envToken;
		const currentMs = this.now();
		if (this.cached && currentMs < this.cached.expiresAtMs) return this.cached.accessToken;
		const response = await this.fetchImpl(this.metadataUrl, {
			method: "GET",
			headers: { "Metadata-Flavor": "Google" },
			signal: AbortSignal.timeout(this.timeoutMs)
		});
		if (!response.ok) {
			const body = await response.text().catch(() => "");
			throw new Error(`GCP Metadata Server returned HTTP ${response.status}${body ? `: ${body.slice(0, 200)}` : ""}`);
		}
		const payload = await response.json();
		if (typeof payload.access_token !== "string" || !payload.access_token.trim()) throw new Error("GCP Metadata Server response missing valid access_token.");
		const expiresInSec = typeof payload.expires_in === "number" && Number.isFinite(payload.expires_in) ? payload.expires_in : 3600;
		const ttlMs = Math.max(0, expiresInSec - TOKEN_REFRESH_BUFFER_SECONDS) * 1e3;
		this.cached = {
			accessToken: payload.access_token,
			expiresAtMs: currentMs + ttlMs
		};
		return payload.access_token;
	}
};

//#endregion
//#region src/storage/firestore-store.ts
const FIRESTORE_RULES_COLLECTION = "gaip_translation_rules";
const FIRESTORE_AUDIT_COLLECTION = "gaip_translation_audit";
var FirestoreHttpError = class extends Error {
	status;
	responseBody;
	constructor(status, responseBody, message) {
		super(message ?? `Firestore REST API error (HTTP ${status}): ${responseBody.slice(0, 300)}`);
		this.name = "FirestoreHttpError";
		this.status = status;
		this.responseBody = responseBody;
	}
};
/**
* Converts a plain JSON-compatible JavaScript value into a Firestore REST v1 `Value`.
*/
function toFirestoreValue(value) {
	if (value === null || value === void 0) return { nullValue: null };
	if (typeof value === "boolean") return { booleanValue: value };
	if (typeof value === "number") {
		if (Number.isInteger(value)) return { integerValue: String(value) };
		return { doubleValue: value };
	}
	if (typeof value === "string") return { stringValue: value };
	if (Array.isArray(value)) return { arrayValue: { values: value.map((item) => toFirestoreValue(item)) } };
	if (typeof value === "object") {
		const fields = {};
		for (const [k, v] of Object.entries(value)) if (v !== void 0) fields[k] = toFirestoreValue(v);
		return { mapValue: { fields } };
	}
	return { stringValue: String(value) };
}
/**
* Converts a Firestore REST v1 `Value` back into a plain JavaScript value.
*/
function fromFirestoreValue(value) {
	if ("nullValue" in value) return null;
	if ("booleanValue" in value) return value.booleanValue;
	if ("integerValue" in value) return Number(value.integerValue);
	if ("doubleValue" in value) return value.doubleValue;
	if ("stringValue" in value) return value.stringValue;
	if ("timestampValue" in value) return value.timestampValue;
	if ("arrayValue" in value) return (value.arrayValue.values ?? []).map((item) => fromFirestoreValue(item));
	if ("mapValue" in value) {
		const result = {};
		for (const [k, v] of Object.entries(value.mapValue.fields ?? {})) result[k] = fromFirestoreValue(v);
		return result;
	}
	return null;
}
/**
* Converts a plain record into Firestore document `fields`.
*/
function toFirestoreFields(record) {
	const fields = {};
	for (const [k, v] of Object.entries(record)) if (v !== void 0) fields[k] = toFirestoreValue(v);
	return fields;
}
/**
* Converts a Firestore REST v1 document into a plain record.
*/
function fromFirestoreDocument(doc) {
	const result = {};
	for (const [k, v] of Object.entries(doc.fields ?? {})) result[k] = fromFirestoreValue(v);
	return result;
}
/**
* Firestore REST v1 persistence adapter for `gaip_translation_rules` and `gaip_translation_audit`.
*/
var FirestoreRuleBackend = class {
	baseUrl;
	tokenProvider;
	fetchImpl;
	timeoutMs;
	constructor(options) {
		const database = options.database?.trim() || "(default)";
		this.baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(options.projectId)}/databases/${encodeURIComponent(database)}/documents`;
		this.tokenProvider = options.tokenProvider;
		this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
		this.timeoutMs = options.timeoutMs ?? 1e4;
	}
	async request(url, init) {
		const token = await this.tokenProvider.getToken();
		const response = await this.fetchImpl(url, {
			method: init.method,
			headers: {
				Authorization: `Bearer ${token}`,
				...init.body ? { "Content-Type": "application/json" } : {}
			},
			...init.body ? { body: init.body } : {},
			signal: AbortSignal.timeout(this.timeoutMs)
		});
		if (!response.ok) {
			const bodyText = await response.text().catch(() => "");
			throw new FirestoreHttpError(response.status, bodyText);
		}
		const text = await response.text();
		if (!text) return {};
		return JSON.parse(text);
	}
	/**
	* Probes Firestore availability with a lightweight 1-document collection list call.
	* Throws `FirestoreHttpError` (e.g., HTTP 403 SERVICE_DISABLED or HTTP 404) when unavailable.
	*/
	async probe() {
		const url = `${this.baseUrl}/${FIRESTORE_RULES_COLLECTION}?pageSize=1`;
		await this.request(url, { method: "GET" });
	}
	async listCollectionDocs(collection) {
		const docs = [];
		let pageToken;
		do {
			const params = new URLSearchParams({ pageSize: "500" });
			if (pageToken) params.set("pageToken", pageToken);
			const url = `${this.baseUrl}/${collection}?${params.toString()}`;
			const res = await this.request(url, { method: "GET" });
			if (res.documents) docs.push(...res.documents);
			pageToken = res.nextPageToken;
		} while (pageToken);
		return docs;
	}
	async listLanguages() {
		const docs = await this.listCollectionDocs(FIRESTORE_RULES_COLLECTION);
		const result = [];
		for (const doc of docs) {
			const parsed = LanguageRuleSetSchema.safeParse(fromFirestoreDocument(doc));
			if (parsed.success) result.push(parsed.data);
		}
		return result.sort((a, b) => a.langCode.localeCompare(b.langCode));
	}
	async getLanguage(langCode) {
		const url = `${this.baseUrl}/${FIRESTORE_RULES_COLLECTION}/${encodeURIComponent(langCode)}`;
		try {
			const doc = await this.request(url, { method: "GET" });
			const parsed = LanguageRuleSetSchema.safeParse(fromFirestoreDocument(doc));
			return parsed.success ? parsed.data : null;
		} catch (err) {
			if (err instanceof FirestoreHttpError && err.status === 404) return null;
			throw err;
		}
	}
	async putLanguage(ruleSet) {
		const url = `${this.baseUrl}/${FIRESTORE_RULES_COLLECTION}/${encodeURIComponent(ruleSet.langCode)}`;
		await this.request(url, {
			method: "PATCH",
			body: JSON.stringify({ fields: toFirestoreFields(ruleSet) })
		});
	}
	async deleteLanguage(langCode) {
		if (!await this.getLanguage(langCode)) return false;
		const url = `${this.baseUrl}/${FIRESTORE_RULES_COLLECTION}/${encodeURIComponent(langCode)}`;
		await this.request(url, { method: "DELETE" });
		return true;
	}
	async listAudit(limit) {
		const docs = await this.listCollectionDocs(FIRESTORE_AUDIT_COLLECTION);
		const entries = [];
		for (const doc of docs) {
			const parsed = RuleAuditEntrySchema.safeParse(fromFirestoreDocument(doc));
			if (parsed.success) entries.push(parsed.data);
		}
		entries.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
		return limit !== void 0 ? entries.slice(0, Math.max(0, limit)) : entries;
	}
	async putAudit(entry, maxEntries) {
		const url = `${this.baseUrl}/${FIRESTORE_AUDIT_COLLECTION}/${encodeURIComponent(entry.id)}`;
		await this.request(url, {
			method: "PATCH",
			body: JSON.stringify({ fields: toFirestoreFields(entry) })
		});
		if (maxEntries > 0) {
			const all = await this.listAudit();
			if (all.length > maxEntries) {
				const overflow = all.slice(maxEntries);
				for (const old of overflow) {
					const delUrl = `${this.baseUrl}/${FIRESTORE_AUDIT_COLLECTION}/${encodeURIComponent(old.id)}`;
					await this.request(delUrl, { method: "DELETE" });
				}
			}
		}
	}
	async close() {}
};

//#endregion
//#region src/storage/local-store.ts
const TRANSLATION_DOMAIN_SPEC = {
	name: STORAGE_DOMAIN,
	version: 1,
	tables: {
		rules: { valueSchema: LanguageRuleSetSchema },
		audit: { valueSchema: RuleAuditEntrySchema }
	}
};
/**
* Local persistence adapter backed by `ctx.storage.domain` (`gaip_translation_rules`),
* with a clean JSON file fallback under `$DSH_HOME/storages/gaip_translation_rules/state.json`
* when `ctx.storage.domain` is unavailable (e.g., standalone unit tests).
*
* `close()` always awaits and returns the Promise from `domain.close()` to prevent
* `DomainError [already-open]` during Cordis plugin hot-reload.
*/
var LocalRuleBackend = class {
	storageDomain;
	filePath;
	domainHandle = null;
	fileRules = /* @__PURE__ */ new Map();
	fileAudit = [];
	opened = false;
	constructor(options = {}) {
		this.storageDomain = options.storageDomain;
		const homeBase = options.dshHome ?? process.env.DSH_HOME ?? path.join(os.homedir(), ".dsh");
		this.filePath = options.filePath ?? path.join(homeBase, "storages", STORAGE_DOMAIN, "state.json");
	}
	async init() {
		if (this.opened) return;
		if (this.storageDomain) {
			this.domainHandle = await this.storageDomain.open(TRANSLATION_DOMAIN_SPEC);
			this.opened = true;
			return;
		}
		this.fileRules.clear();
		this.fileAudit = [];
		try {
			const raw = await readFile(this.filePath, "utf8");
			const parsed = JSON.parse(raw);
			if (parsed.rules && typeof parsed.rules === "object") for (const [key, val] of Object.entries(parsed.rules)) {
				const valid = LanguageRuleSetSchema.safeParse(val);
				if (valid.success) this.fileRules.set(key, valid.data);
			}
			if (Array.isArray(parsed.audit)) for (const item of parsed.audit) {
				const valid = RuleAuditEntrySchema.safeParse(item);
				if (valid.success) this.fileAudit.push(valid.data);
			}
		} catch (err) {
			if (err?.code !== "ENOENT") {}
		}
		this.opened = true;
	}
	async close() {
		if (!this.opened) return;
		this.opened = false;
		const handle = this.domainHandle;
		this.domainHandle = null;
		if (handle) return handle.close();
	}
	async flushFileState() {
		await mkdir(path.dirname(this.filePath), { recursive: true });
		const payload = {
			version: 1,
			rules: Object.fromEntries(this.fileRules.entries()),
			audit: this.fileAudit
		};
		const tmpPath = `${this.filePath}.tmp.${process.pid}.${Date.now()}`;
		await writeFile(tmpPath, JSON.stringify(payload, null, 2), "utf8");
		await rename(tmpPath, this.filePath);
	}
	async listLanguages() {
		if (this.domainHandle) {
			const table = this.domainHandle.table("rules");
			return Array.from(table.entries(), ([, v]) => v).sort((a, b) => a.langCode.localeCompare(b.langCode));
		}
		return Array.from(this.fileRules.values()).sort((a, b) => a.langCode.localeCompare(b.langCode));
	}
	async getLanguage(langCode) {
		if (this.domainHandle) return this.domainHandle.table("rules").get(langCode) ?? null;
		return this.fileRules.get(langCode) ?? null;
	}
	async putLanguage(ruleSet) {
		if (this.domainHandle) {
			await this.domainHandle.table("rules").put(ruleSet.langCode, ruleSet);
			return;
		}
		this.fileRules.set(ruleSet.langCode, ruleSet);
		await this.flushFileState();
	}
	async deleteLanguage(langCode) {
		if (this.domainHandle) return this.domainHandle.table("rules").delete(langCode);
		const existed = this.fileRules.delete(langCode);
		if (existed) await this.flushFileState();
		return existed;
	}
	async listAudit(limit) {
		let entries;
		if (this.domainHandle) {
			const table = this.domainHandle.table("audit");
			entries = Array.from(table.entries(), ([, v]) => v);
		} else entries = this.fileAudit.slice();
		entries.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
		return limit !== void 0 ? entries.slice(0, Math.max(0, limit)) : entries;
	}
	async putAudit(entry, maxEntries) {
		if (this.domainHandle) {
			const table = this.domainHandle.table("audit");
			await table.put(entry.id, entry);
			if (maxEntries > 0 && table.size > maxEntries) {
				const overflowKeys = Array.from(table.entries(), ([, v]) => v).sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(maxEntries).map((e) => e.id);
				if (overflowKeys.length > 0) await table.deleteMany(overflowKeys);
			}
			return;
		}
		this.fileAudit.unshift(entry);
		this.fileAudit.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
		if (maxEntries > 0 && this.fileAudit.length > maxEntries) this.fileAudit = this.fileAudit.slice(0, maxEntries);
		await this.flushFileState();
	}
};

//#endregion
//#region src/storage/rule-store.ts
const DEFAULT_MAX_AUDIT_ENTRIES = 500;
const DEFAULT_ACTOR = "local-user";
/**
* Dual-backend `RuleStore` implementation:
* - Prefers Firestore REST v1 on Cloud Run when a GCP project and ADC token are available and Firestore responds.
* - Transparently falls back to local storage (`ctx.storage.domain` or JSON file) whenever
*   Metadata Server is unavailable or Firestore returns HTTP 403/404 (`SERVICE_DISABLED` / uninitialized DB).
* - Validates all writes with Zod, maintains an email audit log, and fires `onChange` listeners.
*/
var HybridRuleStore = class {
	config;
	localBackend;
	tokenProvider;
	fetchImpl;
	seedDefaults;
	maxAuditEntries;
	logger;
	backend = null;
	backendKind = "local";
	initialized = false;
	listeners = /* @__PURE__ */ new Set();
	constructor(options = {}) {
		this.config = options.config ?? {};
		this.localBackend = new LocalRuleBackend({
			storageDomain: options.storageDomain,
			filePath: options.localFilePath,
			dshHome: options.dshHome
		});
		this.tokenProvider = options.tokenProvider ?? new AccessTokenProvider({ fetchImpl: options.fetchImpl });
		this.fetchImpl = options.fetchImpl;
		this.seedDefaults = options.seedDefaults ?? true;
		this.maxAuditEntries = options.maxAuditEntries ?? DEFAULT_MAX_AUDIT_ENTRIES;
		this.logger = options.logger ?? console;
	}
	async init() {
		if (this.initialized) return;
		const mode = this.config.storageMode ?? "auto";
		const projectId = this.config.gcpProjectId?.trim() || process.env.GOOGLE_CLOUD_PROJECT?.trim() || process.env.GCLOUD_PROJECT?.trim() || "";
		if (mode !== "local" && projectId) {
			const firestoreBackend = new FirestoreRuleBackend({
				projectId,
				database: this.config.firestoreDatabase,
				tokenProvider: this.tokenProvider,
				fetchImpl: this.fetchImpl
			});
			try {
				await this.tokenProvider.getToken();
				await firestoreBackend.probe();
				this.backend = firestoreBackend;
				this.backendKind = "firestore";
			} catch (err) {
				const reason = err instanceof FirestoreHttpError ? `HTTP ${err.status}` : err instanceof Error ? err.message : String(err);
				this.logger.warn(`[gaip-translation] Firestore unavailable (${reason}); falling back to local storage.`);
				await this.localBackend.init();
				this.backend = this.localBackend;
				this.backendKind = "local";
			}
		} else {
			await this.localBackend.init();
			this.backend = this.localBackend;
			this.backendKind = "local";
		}
		this.initialized = true;
		if (this.seedDefaults) {
			if ((await this.requireBackend().listLanguages()).length === 0) {
				const defaults = createDefaultLanguageRuleSets();
				for (const rs of defaults) await this.requireBackend().putLanguage(rs);
			}
		}
	}
	async close() {
		if (!this.initialized) return;
		this.initialized = false;
		const active = this.backend;
		this.backend = null;
		if (active) return active.close();
	}
	getBackendKind() {
		return this.backendKind;
	}
	async listLanguages() {
		return this.requireBackend().listLanguages();
	}
	async getLanguage(langCode) {
		const normalized = normalizeLangCode(langCode);
		if (!normalized) return null;
		return this.requireBackend().getLanguage(normalized);
	}
	async upsertLanguage(ruleSet, actorEmail, summary) {
		const backend = this.requireBackend();
		const actor = actorEmail.trim() || DEFAULT_ACTOR;
		const now = (/* @__PURE__ */ new Date()).toISOString();
		const normalizedCode = normalizeLangCode(ruleSet.langCode);
		const validated = LanguageRuleSetSchema.parse({
			...ruleSet,
			langCode: normalizedCode,
			updatedBy: actor,
			updatedAt: now
		});
		const existing = await backend.getLanguage(validated.langCode);
		const action = existing ? "update" : "create";
		await backend.putLanguage(validated);
		await this.recordAudit({
			actorEmail: actor,
			langCode: validated.langCode,
			action,
			summary: summary?.trim() || (existing ? `Cập nhật bộ quy tắc ngôn ngữ "${validated.langCode}" (${validated.displayName})` : `Tạo bộ quy tắc ngôn ngữ "${validated.langCode}" (${validated.displayName})`),
			timestamp: now
		});
		this.emitChange();
		return validated;
	}
	async deleteLanguage(langCode, actorEmail) {
		const backend = this.requireBackend();
		const normalized = normalizeLangCode(langCode);
		if (!normalized) return false;
		const deleted = await backend.deleteLanguage(normalized);
		if (deleted) {
			await this.recordAudit({
				actorEmail: actorEmail.trim() || DEFAULT_ACTOR,
				langCode: normalized,
				action: "delete",
				summary: `Xóa bộ quy tắc ngôn ngữ "${normalized}"`
			});
			this.emitChange();
		}
		return deleted;
	}
	async upsertContext(langCode, profile, actorEmail, summary) {
		const backend = this.requireBackend();
		const normalized = normalizeLangCode(langCode);
		const existingLang = await backend.getLanguage(normalized);
		if (!existingLang) throw new Error(`Không tìm thấy bộ quy tắc ngôn ngữ "${langCode}".`);
		const actor = actorEmail.trim() || DEFAULT_ACTOR;
		const now = (/* @__PURE__ */ new Date()).toISOString();
		const validatedProfile = ContextProfileSchema.parse({
			...profile,
			updatedBy: actor,
			updatedAt: now
		});
		const existingIdx = existingLang.contexts.findIndex((c) => c.id.toLowerCase() === validatedProfile.id.toLowerCase());
		const nextContexts = existingLang.contexts.slice();
		const action = existingIdx >= 0 ? "update" : "create";
		if (existingIdx >= 0) nextContexts[existingIdx] = validatedProfile;
		else nextContexts.push(validatedProfile);
		const updatedLang = LanguageRuleSetSchema.parse({
			...existingLang,
			contexts: nextContexts,
			updatedBy: actor,
			updatedAt: now
		});
		await backend.putLanguage(updatedLang);
		await this.recordAudit({
			actorEmail: actor,
			langCode: updatedLang.langCode,
			contextId: validatedProfile.id,
			action,
			summary: summary?.trim() || (existingIdx >= 0 ? `Cập nhật ngữ cảnh "${validatedProfile.name}" (${validatedProfile.id}) của ngôn ngữ "${updatedLang.langCode}"` : `Thêm ngữ cảnh "${validatedProfile.name}" (${validatedProfile.id}) cho ngôn ngữ "${updatedLang.langCode}"`),
			timestamp: now
		});
		this.emitChange();
		return updatedLang;
	}
	async deleteContext(langCode, contextId, actorEmail) {
		const backend = this.requireBackend();
		const normalized = normalizeLangCode(langCode);
		const existingLang = await backend.getLanguage(normalized);
		if (!existingLang) return null;
		const wantedId = contextId.trim().toLowerCase();
		const target = existingLang.contexts.find((c) => c.id.toLowerCase() === wantedId);
		if (!target) return null;
		const actor = actorEmail.trim() || DEFAULT_ACTOR;
		const now = (/* @__PURE__ */ new Date()).toISOString();
		const updatedLang = LanguageRuleSetSchema.parse({
			...existingLang,
			contexts: existingLang.contexts.filter((c) => c.id.toLowerCase() !== wantedId),
			updatedBy: actor,
			updatedAt: now
		});
		await backend.putLanguage(updatedLang);
		await this.recordAudit({
			actorEmail: actor,
			langCode: updatedLang.langCode,
			contextId: target.id,
			action: "delete",
			summary: `Xóa ngữ cảnh "${target.name}" (${target.id}) khỏi ngôn ngữ "${updatedLang.langCode}"`,
			timestamp: now
		});
		this.emitChange();
		return updatedLang;
	}
	async importGlossary(langCode, contextId, entries, mode, actorEmail) {
		const backend = this.requireBackend();
		const normalized = normalizeLangCode(langCode);
		const existingLang = await backend.getLanguage(normalized);
		if (!existingLang) throw new Error(`Không tìm thấy bộ quy tắc ngôn ngữ "${langCode}".`);
		const validatedIncoming = entries.map((e) => GlossaryEntrySchema.parse(e));
		const actor = actorEmail.trim() || DEFAULT_ACTOR;
		const now = (/* @__PURE__ */ new Date()).toISOString();
		let stats;
		let updatedLang;
		let resolvedContextId;
		if (contextId?.trim()) {
			const wantedId = contextId.trim().toLowerCase();
			const ctxIdx = existingLang.contexts.findIndex((c) => c.id.toLowerCase() === wantedId);
			if (ctxIdx < 0) throw new Error(`Không tìm thấy ngữ cảnh "${contextId}" trong ngôn ngữ "${existingLang.langCode}".`);
			const targetCtx = existingLang.contexts[ctxIdx];
			resolvedContextId = targetCtx.id;
			const merged = mergeGlossaryEntries(targetCtx.glossaryOverrides, validatedIncoming, mode);
			stats = merged.stats;
			const nextContexts = existingLang.contexts.slice();
			nextContexts[ctxIdx] = ContextProfileSchema.parse({
				...targetCtx,
				glossaryOverrides: merged.entries,
				updatedBy: actor,
				updatedAt: now
			});
			updatedLang = LanguageRuleSetSchema.parse({
				...existingLang,
				contexts: nextContexts,
				updatedBy: actor,
				updatedAt: now
			});
		} else {
			const merged = mergeGlossaryEntries(existingLang.glossary, validatedIncoming, mode);
			stats = merged.stats;
			updatedLang = LanguageRuleSetSchema.parse({
				...existingLang,
				glossary: merged.entries,
				updatedBy: actor,
				updatedAt: now
			});
		}
		await backend.putLanguage(updatedLang);
		await this.recordAudit({
			actorEmail: actor,
			langCode: updatedLang.langCode,
			contextId: resolvedContextId,
			action: "import",
			summary: `Nhập Glossary (${mode}): +${stats.added} mới, ${stats.updated} cập nhật, ${stats.skipped} bỏ qua (tổng ${stats.total})`,
			timestamp: now
		});
		this.emitChange();
		return stats;
	}
	async listAudit(limit = 100) {
		return this.requireBackend().listAudit(limit);
	}
	onChange(listener) {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	}
	requireBackend() {
		if (!this.initialized || !this.backend) throw new Error("HybridRuleStore chưa được khởi tạo. Hãy gọi init() trước.");
		return this.backend;
	}
	async recordAudit(input) {
		const entry = RuleAuditEntrySchema.parse({
			id: randomUUID(),
			timestamp: input.timestamp ?? (/* @__PURE__ */ new Date()).toISOString(),
			actorEmail: input.actorEmail,
			langCode: input.langCode,
			...input.contextId ? { contextId: input.contextId } : {},
			action: input.action,
			summary: input.summary
		});
		await this.requireBackend().putAudit(entry, this.maxAuditEntries);
	}
	emitChange() {
		for (const listener of this.listeners) try {
			listener();
		} catch (err) {
			this.logger.warn(`[gaip-translation] onChange listener failed: ${err instanceof Error ? err.message : String(err)}`);
		}
	}
};

//#endregion
//#region src/ingest/ssrf.ts
const DEFAULT_MAX_BYTES = 15 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 3e4;
const DEFAULT_MAX_REDIRECTS = 5;
/**
* Structured error thrown by URL ingestion and SSRF guard helpers.
*/
var IngestError = class extends Error {
	code;
	recoveryHint;
	constructor(code, message, recoveryHint) {
		super(message);
		this.name = "IngestError";
		this.code = code;
		this.recoveryHint = recoveryHint;
	}
};
const DEFAULT_USER_AGENT = "Mozilla/5.0 (compatible; GAIP-Translation/1.0; +https://sungroup.com.vn)";
const REDIRECT_STATUSES = new Set([
	301,
	302,
	303,
	307,
	308
]);
function defaultLookup(hostname, options) {
	return lookup(hostname, options);
}
function stripIpBracketsAndZone(raw) {
	let host = raw.trim().toLowerCase();
	if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
	const zoneIdx = host.indexOf("%");
	if (zoneIdx !== -1) host = host.slice(0, zoneIdx);
	return host;
}
function isBlockedIpv4Octets(a, b, c, _d) {
	if (a === 0) return true;
	if (a === 10) return true;
	if (a === 100 && b >= 64 && b <= 127) return true;
	if (a === 127) return true;
	if (a === 169 && b === 254) return true;
	if (a === 172 && b >= 16 && b <= 31) return true;
	if (a === 192 && b === 0 && c === 0) return true;
	if (a === 192 && b === 0 && c === 2) return true;
	if (a === 192 && b === 168) return true;
	if (a === 198 && (b === 18 || b === 19)) return true;
	if (a === 198 && b === 51 && c === 100) return true;
	if (a === 203 && b === 0 && c === 113) return true;
	if (a >= 224) return true;
	return false;
}
function parseIpv4Octets(ip) {
	const parts = ip.split(".");
	if (parts.length !== 4) return null;
	const nums = [];
	for (const part of parts) {
		if (!/^\d{1,3}$/.test(part)) return null;
		const val = Number(part);
		if (val < 0 || val > 255) return null;
		nums.push(val);
	}
	return [
		nums[0],
		nums[1],
		nums[2],
		nums[3]
	];
}
function expandIpv6Groups(ip) {
	let working = ip.toLowerCase();
	const lastColon = working.lastIndexOf(":");
	if (lastColon !== -1 && working.slice(lastColon + 1).includes(".")) {
		const octets = parseIpv4Octets(working.slice(lastColon + 1));
		if (!octets) return null;
		const hi = (octets[0] << 8 | octets[1]).toString(16);
		const lo = (octets[2] << 8 | octets[3]).toString(16);
		working = `${working.slice(0, lastColon)}:${hi}:${lo}`;
	}
	const halves = working.split("::");
	if (halves.length > 2) return null;
	const left = halves[0] ? halves[0].split(":") : [];
	const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
	const missing = 8 - (left.length + right.length);
	if (halves.length === 1 && missing !== 0) return null;
	if (halves.length === 2 && missing < 1) return null;
	const full = [
		...left,
		...Array(Math.max(0, missing)).fill("0"),
		...right
	];
	if (full.length !== 8) return null;
	const groups = [];
	for (const g of full) {
		if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
		groups.push(Number.parseInt(g, 16));
	}
	return groups;
}
/**
* Checks whether an IPv4 or IPv6 address belongs to a blocked loopback, private,
* link-local, metadata, CGNAT, multicast, or reserved range.
*/
function isBlockedIp(rawIp) {
	const ip = stripIpBracketsAndZone(rawIp);
	const family = isIP(ip);
	if (family === 4) {
		const octets = parseIpv4Octets(ip);
		if (!octets) return true;
		return isBlockedIpv4Octets(octets[0], octets[1], octets[2], octets[3]);
	}
	if (family === 6) {
		const g = expandIpv6Groups(ip);
		if (!g) return true;
		const g0 = g[0];
		const g1 = g[1];
		const g2 = g[2];
		const g3 = g[3];
		const g4 = g[4];
		const g5 = g[5];
		const g6 = g[6];
		const g7 = g[7];
		const firstSixZero = g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0;
		if (firstSixZero && g6 === 0 && (g7 === 0 || g7 === 1)) return true;
		if (firstSixZero) return isBlockedIpv4Octets(g6 >> 8, g6 & 255, g7 >> 8, g7 & 255);
		if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 65535) return isBlockedIpv4Octets(g6 >> 8, g6 & 255, g7 >> 8, g7 & 255);
		if (g0 === 100 && g1 === 65435 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) return isBlockedIpv4Octets(g6 >> 8, g6 & 255, g7 >> 8, g7 & 255);
		if ((g0 & 65024) === 64512) return true;
		if ((g0 & 65472) === 65152) return true;
		if ((g0 & 65472) === 65216) return true;
		if ((g0 & 65280) === 65280) return true;
		if (g0 === 8193 && g1 === 3512) return true;
		if (g0 === 256 && g1 === 0 && g2 === 0 && g3 === 0) return true;
		return false;
	}
	return true;
}
function isBlockedHostname(hostname) {
	const normalized = hostname.toLowerCase().replace(/\.+$/, "");
	if (!normalized) return true;
	if (normalized === "localhost") return true;
	if (normalized === "metadata.google.internal") return true;
	if (normalized === "metadata") return true;
	if (normalized.endsWith(".localhost")) return true;
	if (normalized.endsWith(".local")) return true;
	if (normalized.endsWith(".internal")) return true;
	return false;
}
/**
* Validates that a URL uses http/https and resolves exclusively to public IP addresses.
* Throws `IngestError('URL_NOT_ALLOWED', ...)` when blocked.
*/
async function assertSafePublicUrl(rawUrl, deps) {
	let parsed;
	try {
		parsed = new URL(rawUrl);
	} catch {
		throw new IngestError("URL_NOT_ALLOWED", `Đường dẫn không hợp lệ: ${rawUrl}`, "Vui lòng kiểm tra lại định dạng URL (bắt đầu bằng http:// hoặc https://).");
	}
	if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new IngestError("URL_NOT_ALLOWED", `Giao thức không được phép (${parsed.protocol}). Chỉ hỗ trợ http:// và https://.`, "Hãy cung cấp đường dẫn web công khai bắt đầu bằng http:// hoặc https://.");
	const bareHost = stripIpBracketsAndZone(parsed.hostname);
	if (!bareHost || isBlockedHostname(bareHost)) throw new IngestError("URL_NOT_ALLOWED", `Địa chỉ máy chủ không được phép truy cập: ${parsed.hostname}`, "Hệ thống không cho phép truy cập địa chỉ nội bộ, localhost hoặc metadata máy chủ.");
	if (isIP(bareHost) !== 0) {
		if (isBlockedIp(bareHost)) throw new IngestError("URL_NOT_ALLOWED", `Địa chỉ IP nội bộ hoặc bị hạn chế không được phép truy cập: ${bareHost}`, "Hệ thống chỉ hỗ trợ tải nội dung từ địa chỉ mạng công khai.");
		return parsed;
	}
	const lookupFn = deps?.lookup ?? defaultLookup;
	let records;
	try {
		records = await lookupFn(bareHost, { all: true });
	} catch (err) {
		throw new IngestError("FETCH_FAILED", `Không thể phân giải tên miền ${bareHost}: ${err instanceof Error ? err.message : String(err)}`, "Kiểm tra lại đường dẫn hoặc sao chép trực tiếp văn bản vào khung chat.");
	}
	if (!Array.isArray(records) || records.length === 0) throw new IngestError("URL_NOT_ALLOWED", `Không tìm thấy địa chỉ IP hợp lệ cho tên miền: ${bareHost}`);
	for (const record of records) if (isBlockedIp(record.address)) throw new IngestError("URL_NOT_ALLOWED", `Tên miền ${bareHost} trỏ tới địa chỉ IP nội bộ/hạn chế (${record.address}) nên bị chặn.`, "Hệ thống chỉ hỗ trợ tải nội dung từ địa chỉ mạng công khai.");
	return parsed;
}
function concatChunks(chunks, totalLength) {
	if (chunks.length === 1) return chunks[0];
	const out = new Uint8Array(totalLength);
	let offset = 0;
	for (const chunk of chunks) {
		out.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return out;
}
function formatMb(bytes) {
	const mb = bytes / (1024 * 1024);
	return Number.isInteger(mb) ? `${mb} MB` : `${mb.toFixed(1)} MB`;
}
/**
* Performs a safe HTTP GET with per-hop SSRF validation on redirects, hard timeout,
* and streaming size limit enforcement.
*/
async function safeFetchBuffer(rawUrl, options) {
	const maxBytes = options?.maxBytes ?? DEFAULT_MAX_BYTES;
	const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
	const maxRedirects = options?.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
	const fetchFn = options?.fetchImpl ?? fetch;
	const lookupFn = options?.lookup;
	const controller = new AbortController();
	let timedOut = false;
	const onExternalAbort = () => {
		controller.abort(options?.signal?.reason);
	};
	if (options?.signal) if (options.signal.aborted) controller.abort(options.signal.reason);
	else options.signal.addEventListener("abort", onExternalAbort, { once: true });
	const timer = setTimeout(() => {
		timedOut = true;
		controller.abort(/* @__PURE__ */ new Error(`Timeout after ${timeoutMs}ms`));
	}, timeoutMs);
	try {
		let currentUrl = rawUrl;
		let redirects = 0;
		for (;;) {
			const safeUrl = await assertSafePublicUrl(currentUrl, { lookup: lookupFn });
			let response;
			try {
				response = await fetchFn(safeUrl.toString(), {
					method: "GET",
					redirect: "manual",
					signal: controller.signal,
					headers: {
						"user-agent": DEFAULT_USER_AGENT,
						...options?.headers
					}
				});
			} catch (err) {
				if (err instanceof IngestError) throw err;
				if (timedOut) throw new IngestError("FETCH_TIMEOUT", `Quá thời gian chờ (${Math.round(timeoutMs / 1e3)}s) khi tải đường dẫn.`, "Trang web phản hồi quá chậm. Vui lòng thử lại hoặc sao chép trực tiếp văn bản vào khung chat.");
				const detail = err instanceof Error ? err.message : String(err);
				throw new IngestError("FETCH_FAILED", `Không thể tải đường dẫn ${safeUrl.toString()}: ${detail}`, "Vui lòng kiểm tra đường dẫn hoặc sao chép trực tiếp văn bản vào khung chat.");
			}
			if (REDIRECT_STATUSES.has(response.status)) {
				const location = response.headers.get("location");
				if (response.body) await response.body.cancel().catch((_cancelErr) => {});
				if (location) {
					if (redirects >= maxRedirects) throw new IngestError("TOO_MANY_REDIRECTS", `Đường dẫn chuyển hướng quá số lần cho phép (${maxRedirects}).`, "Kiểm tra lại đường dẫn gốc hoặc sao chép trực tiếp nội dung vào khung chat.");
					currentUrl = new URL(location, safeUrl).toString();
					redirects += 1;
					continue;
				}
			}
			const contentLengthHeader = response.headers.get("content-length");
			if (contentLengthHeader) {
				const declaredBytes = Number.parseInt(contentLengthHeader, 10);
				if (Number.isFinite(declaredBytes) && declaredBytes > maxBytes) {
					if (response.body) await response.body.cancel().catch((_cancelErr) => {});
					throw new IngestError("DOCUMENT_TOO_LARGE", `Dung lượng tài liệu (${formatMb(declaredBytes)}) vượt quá giới hạn tối đa ${formatMb(maxBytes)}.`, `Hãy chia nhỏ tài liệu hoặc giữ kích thước dưới ${formatMb(maxBytes)}.`);
				}
			}
			let buffer;
			if (response.body && typeof response.body.getReader === "function") {
				const reader = response.body.getReader();
				const chunks = [];
				let totalBytes = 0;
				try {
					for (;;) {
						const { done, value } = await reader.read();
						if (done) break;
						if (!value || value.byteLength === 0) continue;
						totalBytes += value.byteLength;
						if (totalBytes > maxBytes) {
							await reader.cancel().catch((_cancelErr) => {});
							throw new IngestError("DOCUMENT_TOO_LARGE", `Dung lượng tài liệu vượt quá giới hạn tối đa ${formatMb(maxBytes)}.`, `Hãy chia nhỏ tài liệu hoặc giữ kích thước dưới ${formatMb(maxBytes)}.`);
						}
						chunks.push(value);
					}
				} catch (err) {
					if (err instanceof IngestError) throw err;
					if (timedOut) throw new IngestError("FETCH_TIMEOUT", `Quá thời gian chờ (${Math.round(timeoutMs / 1e3)}s) khi đọc dữ liệu phản hồi.`, "Vui lòng thử lại hoặc sao chép trực tiếp văn bản vào khung chat.");
					throw new IngestError("FETCH_FAILED", `Lỗi khi đọc dữ liệu phản hồi: ${err instanceof Error ? err.message : String(err)}`);
				}
				buffer = concatChunks(chunks, totalBytes);
			} else {
				const ab = await response.arrayBuffer();
				if (ab.byteLength > maxBytes) throw new IngestError("DOCUMENT_TOO_LARGE", `Dung lượng tài liệu vượt quá giới hạn tối đa ${formatMb(maxBytes)}.`, `Hãy chia nhỏ tài liệu hoặc giữ kích thước dưới ${formatMb(maxBytes)}.`);
				buffer = new Uint8Array(ab);
			}
			return {
				finalUrl: safeUrl.toString(),
				status: response.status,
				contentType: response.headers.get("content-type") ?? "",
				headers: response.headers,
				buffer
			};
		}
	} finally {
		clearTimeout(timer);
		if (options?.signal) options.signal.removeEventListener("abort", onExternalAbort);
	}
}

//#endregion
//#region src/ingest/google-docs.ts
const GDOCS_PATH_RE = /^\/document\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)(?:\/|$)/;
const GDOCS_RECOVERY_HINT = "Hãy bật tạm quyền chia sẻ \"Anyone with the link (Viewer)\" trên Google Docs, hoặc vào Google Docs chọn File → Download → Microsoft Word (.docx) rồi kéo thả tệp .docx trực tiếp vào khung chat.";
/**
* Parses standard Google Docs document URLs into document ID and DOCX export URL.
* Returns `null` if the URL is not a recognized Google Docs document link.
*/
function parseGoogleDocsUrl(url) {
	let parsed;
	try {
		parsed = new URL(url.trim());
	} catch {
		return null;
	}
	if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
	if (parsed.hostname.toLowerCase() !== "docs.google.com") return null;
	const match = GDOCS_PATH_RE.exec(parsed.pathname);
	if (!match?.[1]) return null;
	const docId = match[1];
	if (docId === "e") return null;
	return {
		docId,
		exportDocxUrl: `https://docs.google.com/document/d/${docId}/export?format=docx`
	};
}
/**
* Returns `true` when `url` is a recognized Google Docs document link.
*/
function isGoogleDocsUrl(url) {
	return parseGoogleDocsUrl(url) !== null;
}
function hasZipMagicBytes(buffer) {
	return buffer.byteLength >= 4 && buffer[0] === 80 && buffer[1] === 75 && buffer[2] === 3 && buffer[3] === 4;
}
function isAccountsGoogleUrl(rawUrl) {
	try {
		const host = new URL(rawUrl).hostname.toLowerCase();
		return host === "accounts.google.com" || host.endsWith(".accounts.google.com");
	} catch {
		return false;
	}
}
function sanitizeFileName(raw, fallback) {
	const cleaned = raw.replace(/[\r\n\0]/g, "").replace(/[/\\]+/g, "_").trim();
	if (!cleaned) return fallback;
	return cleaned.toLowerCase().endsWith(".docx") ? cleaned : `${cleaned}.docx`;
}
/**
* Extracts a suggested `.docx` filename from a `Content-Disposition` header,
* preferring RFC 5987 `filename*=` UTF-8 encoding over plain `filename=`.
*/
function extractFileNameFromContentDisposition(headerValue, fallback) {
	if (!headerValue) return fallback;
	const extMatch = /filename\*\s*=\s*"?(?:utf-?8)''([^";]+)"?/i.exec(headerValue);
	if (extMatch?.[1]) {
		const raw = extMatch[1].trim();
		try {
			return sanitizeFileName(decodeURIComponent(raw), fallback);
		} catch {
			return sanitizeFileName(raw, fallback);
		}
	}
	const quotedMatch = /filename\s*=\s*"([^"]+)"/i.exec(headerValue);
	if (quotedMatch?.[1]) return sanitizeFileName(quotedMatch[1], fallback);
	const plainMatch = /filename\s*=\s*([^;\s]+)/i.exec(headerValue);
	if (plainMatch?.[1]) return sanitizeFileName(plainMatch[1], fallback);
	return fallback;
}
/**
* Downloads a publicly shared Google Docs document as a validated `.docx` binary buffer.
* Throws `IngestError('GDOCS_PRIVATE_OR_UNAVAILABLE', ...)` with actionable Vietnamese
* recovery instructions when the document is private, deleted, or returns an HTML login page.
*/
async function fetchPublicGoogleDocAsDocx(url, options) {
	const parsed = parseGoogleDocsUrl(url);
	if (!parsed) throw new IngestError("GDOCS_INVALID_URL", `Đường dẫn không phải liên kết Google Docs hợp lệ: ${url}`, "Hãy cung cấp liên kết dạng https://docs.google.com/document/d/<DOC_ID>/edit.");
	const res = await safeFetchBuffer(parsed.exportDocxUrl, {
		signal: options?.signal,
		maxBytes: options?.maxBytes,
		timeoutMs: options?.timeoutMs,
		fetchImpl: options?.fetchImpl,
		lookup: options?.lookup
	});
	const ctLower = res.contentType.toLowerCase();
	if (res.status === 401 || res.status === 403 || res.status === 404 || res.status < 200 || res.status >= 300 || isAccountsGoogleUrl(res.finalUrl) || ctLower.includes("text/html") || !hasZipMagicBytes(res.buffer)) throw new IngestError("GDOCS_PRIVATE_OR_UNAVAILABLE", `Không thể tải Google Docs (mã tài liệu ${parsed.docId}) vì tài liệu đang bị giới hạn quyền truy cập hoặc không tồn tại. ${GDOCS_RECOVERY_HINT}`, GDOCS_RECOVERY_HINT);
	const fallbackName = `google-doc-${parsed.docId.slice(0, 8)}.docx`;
	const fileName = extractFileNameFromContentDisposition(res.headers.get("content-disposition"), fallbackName);
	return {
		docId: parsed.docId,
		fileName,
		buffer: res.buffer
	};
}

//#endregion
//#region src/ingest/web.ts
const DEFAULT_CHROMIUM_PATH = "/usr/bin/chromium";
const DEFAULT_CHROMIUM_TIMEOUT_MS = 2e4;
const WEB_COPY_PASTE_HINT = "Trang web yêu cầu đăng nhập hoặc đang chặn truy cập tự động. Vui lòng mở trang trên trình duyệt, sao chép trực tiếp văn bản cần dịch và dán vào khung chat.";
const WEB_EMPTY_HINT = "Không trích xuất được nội dung văn bản từ đường dẫn này. Vui lòng sao chép trực tiếp văn bản cần dịch và dán vào khung chat.";
let chromiumQueueTail = Promise.resolve();
/**
* Serializes execution so at most one headless Chromium render runs at a time
* within the current Node.js process.
*/
function runWithChromiumMutex(task) {
	const prev = chromiumQueueTail;
	let release;
	chromiumQueueTail = new Promise((resolve) => {
		release = resolve;
	});
	return prev.catch((_prevErr) => {}).then(async () => {
		try {
			return await task();
		} finally {
			release();
		}
	});
}
const NAMED_ENTITIES = {
	amp: "&",
	lt: "<",
	gt: ">",
	quot: "\"",
	apos: "'",
	nbsp: " ",
	ndash: "–",
	mdash: "—",
	lsquo: "‘",
	rsquo: "’",
	ldquo: "“",
	rdquo: "”",
	hellip: "…",
	copy: "©",
	reg: "®",
	trade: "™",
	bull: "•",
	middot: "·",
	euro: "€",
	pound: "£",
	yen: "¥",
	times: "×",
	divide: "÷"
};
/**
* Decodes common named HTML entities as well as decimal (`&#...;`) and hex (`&#x...;`) entities.
*/
function decodeHtmlEntities(input) {
	return input.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (full, body) => {
		if (body.startsWith("#x") || body.startsWith("#X")) {
			const cp = Number.parseInt(body.slice(2), 16);
			if (Number.isFinite(cp) && cp >= 0 && cp <= 1114111) try {
				return String.fromCodePoint(cp);
			} catch {
				return full;
			}
			return full;
		}
		if (body.startsWith("#")) {
			const cp = Number.parseInt(body.slice(1), 10);
			if (Number.isFinite(cp) && cp >= 0 && cp <= 1114111) try {
				return String.fromCodePoint(cp);
			} catch {
				return full;
			}
			return full;
		}
		return NAMED_ENTITIES[body.toLowerCase()] ?? full;
	});
}
function normalizeWhitespace(text) {
	return decodeHtmlEntities(text).replace(/\s+/g, " ").trim();
}
function stripAllTags(html) {
	return normalizeWhitespace(html.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " "));
}
const VOID_TAGS = new Set([
	"area",
	"base",
	"br",
	"col",
	"embed",
	"hr",
	"img",
	"input",
	"link",
	"meta",
	"param",
	"source",
	"track",
	"wbr"
]);
const NOISE_BANNER_ATTR_RE = /(?:class|id)\s*=\s*(?:"[^"]*\b(?:cookie[-_]?(?:banner|consent|notice|popup|bar|modal)|gdpr[-_]?(?:banner|consent|notice)?|advertisement|ad[-_]?(?:banner|slot|container|wrapper|box)|promo[-_]?banner|newsletter[-_]?(?:popup|modal))\b[^"]*"|'[^']*\b(?:cookie[-_]?(?:banner|consent|notice|popup|bar|modal)|gdpr[-_]?(?:banner|consent|notice)?|advertisement|ad[-_]?(?:banner|slot|container|wrapper|box)|promo[-_]?banner|newsletter[-_]?(?:popup|modal))\b[^']*')/i;
const NOISE_ROLE_ATTR_RE = /role\s*=\s*(?:"(?:banner|navigation|contentinfo)"|'(?:banner|navigation|contentinfo)')/i;
/**
* Removes balanced element subtrees matching a given tag predicate.
*/
function stripBalancedElements(html, shouldStrip) {
	const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>/g;
	let result = "";
	let lastIndex = 0;
	let skipTag = null;
	let skipDepth = 0;
	let match;
	while ((match = tagRe.exec(html)) !== null) {
		const full = match[0];
		const tagName = match[1].toLowerCase();
		const attrs = match[2] ?? "";
		const isClosing = full.startsWith("</");
		const isSelfClosing = full.endsWith("/>") || VOID_TAGS.has(tagName);
		if (skipTag !== null) {
			if (tagName === skipTag) {
				if (isClosing) {
					skipDepth -= 1;
					if (skipDepth <= 0) {
						skipTag = null;
						skipDepth = 0;
						lastIndex = tagRe.lastIndex;
					}
				} else if (!isSelfClosing) skipDepth += 1;
			}
			continue;
		}
		if (!isClosing && shouldStrip(tagName, attrs)) {
			result += html.slice(lastIndex, match.index);
			if (isSelfClosing) lastIndex = tagRe.lastIndex;
			else {
				skipTag = tagName;
				skipDepth = 1;
			}
		}
	}
	if (skipTag === null) result += html.slice(lastIndex);
	return result;
}
/**
* Extracts the inner HTML of the first balanced occurrence of `targetTag`.
*/
function extractFirstBalancedTagInner(html, targetTag) {
	const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>/g;
	let startInner = -1;
	let depth = 0;
	let match;
	while ((match = tagRe.exec(html)) !== null) {
		const full = match[0];
		const tagName = match[1].toLowerCase();
		if (tagName !== targetTag) continue;
		const isClosing = full.startsWith("</");
		const isSelfClosing = full.endsWith("/>") || VOID_TAGS.has(tagName);
		if (startInner === -1) {
			if (!isClosing && !isSelfClosing) {
				startInner = tagRe.lastIndex;
				depth = 1;
			}
		} else if (isClosing) {
			depth -= 1;
			if (depth === 0) return html.slice(startInner, match.index);
		} else if (!isSelfClosing) depth += 1;
	}
	return null;
}
function extractTitle(rawHtml, fallbackUrl) {
	const metaTagRe = /<meta\b[^>]*>/gi;
	let metaMatch;
	while ((metaMatch = metaTagRe.exec(rawHtml)) !== null) {
		const tag = metaMatch[0];
		if (!/(?:property|name)\s*=\s*(?:"og:title"|'og:title')/i.test(tag)) continue;
		const contentMatch = /content\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
		const content = contentMatch?.[1] ?? contentMatch?.[2];
		if (content) {
			const cleaned = normalizeWhitespace(content);
			if (cleaned) return cleaned;
		}
	}
	const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(rawHtml);
	if (titleMatch?.[1]) {
		const cleaned = stripAllTags(titleMatch[1]);
		if (cleaned) return cleaned;
	}
	const h1Inner = extractFirstBalancedTagInner(rawHtml, "h1");
	if (h1Inner) {
		const cleaned = stripAllTags(h1Inner);
		if (cleaned) return cleaned;
	}
	try {
		return new URL(fallbackUrl).hostname;
	} catch {
		return fallbackUrl;
	}
}
function removeNoise(rawHtml) {
	let cleaned = rawHtml.replace(/<!--[\s\S]*?-->/g, " ").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ").replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, " ").replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, " ").replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, " ").replace(/<template\b[^>]*>[\s\S]*?<\/template>/gi, " ").replace(/<canvas\b[^>]*>[\s\S]*?<\/canvas>/gi, " ");
	const structuralNoiseTags = new Set([
		"nav",
		"header",
		"footer",
		"aside"
	]);
	const bannerCandidateTags = new Set([
		"div",
		"section",
		"form",
		"dialog"
	]);
	cleaned = stripBalancedElements(cleaned, (tagName, attrs) => {
		if (structuralNoiseTags.has(tagName)) return true;
		if (bannerCandidateTags.has(tagName)) {
			if (NOISE_BANNER_ATTR_RE.test(attrs) || NOISE_ROLE_ATTR_RE.test(attrs)) return true;
		}
		return false;
	});
	return cleaned;
}
function selectPrimaryRegion(cleanedHtml) {
	const bodyHtml = extractFirstBalancedTagInner(cleanedHtml, "body") ?? cleanedHtml;
	const bodyTextLen = stripAllTags(bodyHtml).length;
	const articleHtml = extractFirstBalancedTagInner(bodyHtml, "article");
	if (articleHtml) {
		const len = stripAllTags(articleHtml).length;
		if (len >= 120 || len >= 30 && len >= bodyTextLen * .4) return articleHtml;
	}
	const mainHtml = extractFirstBalancedTagInner(bodyHtml, "main");
	if (mainHtml) {
		const len = stripAllTags(mainHtml).length;
		if (len >= 120 || len >= 30 && len >= bodyTextLen * .4) return mainHtml;
	}
	return bodyHtml;
}
function parseListItems(listInnerHtml) {
	const items = [];
	const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>/g;
	let liStart = -1;
	let liDepth = 0;
	let match;
	while ((match = tagRe.exec(listInnerHtml)) !== null) {
		const full = match[0];
		const tagName = match[1].toLowerCase();
		const isClosing = full.startsWith("</");
		const isSelfClosing = full.endsWith("/>") || VOID_TAGS.has(tagName);
		if (tagName === "li") {
			if (!isClosing && !isSelfClosing) if (liStart === -1) {
				liStart = tagRe.lastIndex;
				liDepth = 1;
			} else liDepth += 1;
			else if (isClosing && liStart !== -1) {
				liDepth -= 1;
				if (liDepth === 0) {
					const text = stripAllTags(listInnerHtml.slice(liStart, match.index));
					if (text) items.push(text);
					liStart = -1;
				}
			}
		}
	}
	if (liStart !== -1) {
		const text = stripAllTags(listInnerHtml.slice(liStart));
		if (text) items.push(text);
	}
	return items;
}
function parseTableRows(tableInnerHtml) {
	const rows = [];
	const trRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
	let trMatch;
	while ((trMatch = trRe.exec(tableInnerHtml)) !== null) {
		const rowHtml = trMatch[1] ?? "";
		const cells = [];
		const cellRe = /<(?:th|td)\b[^>]*>([\s\S]*?)<\/(?:th|td)>/gi;
		let cellMatch;
		while ((cellMatch = cellRe.exec(rowHtml)) !== null) cells.push(stripAllTags(cellMatch[1] ?? ""));
		if (cells.some((c) => c.length > 0)) rows.push(cells);
	}
	return rows;
}
const BLOCK_TAGS = new Set([
	"h1",
	"h2",
	"h3",
	"h4",
	"h5",
	"h6",
	"p",
	"blockquote",
	"ul",
	"ol",
	"table"
]);
function extractBlocksFromRegion(regionHtml) {
	const blocks = [];
	const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>/g;
	let activeTag = null;
	let activeStart = -1;
	let activeDepth = 0;
	let match;
	while ((match = tagRe.exec(regionHtml)) !== null) {
		const full = match[0];
		const tagName = match[1].toLowerCase();
		const isClosing = full.startsWith("</");
		const isSelfClosing = full.endsWith("/>") || VOID_TAGS.has(tagName);
		if (activeTag !== null) {
			if (tagName === activeTag) {
				if (isClosing) {
					activeDepth -= 1;
					if (activeDepth <= 0) {
						const inner = regionHtml.slice(activeStart, match.index);
						emitBlock(blocks, activeTag, inner);
						activeTag = null;
						activeStart = -1;
						activeDepth = 0;
					}
				} else if (!isSelfClosing) activeDepth += 1;
			}
			continue;
		}
		if (!isClosing && !isSelfClosing && BLOCK_TAGS.has(tagName)) {
			activeTag = tagName;
			activeStart = tagRe.lastIndex;
			activeDepth = 1;
		}
	}
	if (blocks.length === 0) {
		const fallbackText = stripAllTags(regionHtml);
		if (fallbackText) blocks.push({
			type: "paragraph",
			text: fallbackText
		});
	}
	return blocks;
}
function emitBlock(blocks, tagName, innerHtml) {
	if (/^h[1-6]$/.test(tagName)) {
		const text = stripAllTags(innerHtml);
		if (text) blocks.push({
			type: "heading",
			level: Number.parseInt(tagName.slice(1), 10),
			text
		});
		return;
	}
	if (tagName === "p" || tagName === "blockquote") {
		const text = stripAllTags(innerHtml);
		if (text) blocks.push({
			type: "paragraph",
			text
		});
		return;
	}
	if (tagName === "ul" || tagName === "ol") {
		const items = parseListItems(innerHtml);
		if (items.length > 0) blocks.push({
			type: "list",
			ordered: tagName === "ol",
			items
		});
		return;
	}
	if (tagName === "table") {
		const rows = parseTableRows(innerHtml);
		if (rows.length > 0) blocks.push({
			type: "table",
			rows
		});
	}
}
function escapeMarkdownPipe(cell) {
	return cell.replace(/\|/g, "\\|");
}
/**
* Renders an ordered list of `DocumentBlock`s to clean Markdown with 1-to-1 correspondence.
*/
function blocksToMarkdown(blocks) {
	const parts = [];
	for (const block of blocks) switch (block.type) {
		case "title":
			if (block.text) parts.push(`# ${block.text}`);
			break;
		case "heading":
			if (block.text) {
				const level = Math.min(6, Math.max(1, block.level ?? 2));
				parts.push(`${"#".repeat(level)} ${block.text}`);
			}
			break;
		case "paragraph":
			if (block.text) parts.push(block.text);
			break;
		case "list": {
			const items = block.items ?? [];
			if (items.length > 0) {
				const lines = block.ordered ? items.map((item, idx) => `${idx + 1}. ${item}`) : items.map((item) => `- ${item}`);
				parts.push(lines.join("\n"));
			}
			break;
		}
		case "table": {
			const rows = block.rows ?? [];
			if (rows.length > 0) {
				const colCount = Math.max(...rows.map((r) => r.length));
				const padRow = (r) => {
					const out = r.slice(0, colCount);
					while (out.length < colCount) out.push("");
					return `| ${out.map(escapeMarkdownPipe).join(" | ")} |`;
				};
				const header = padRow(rows[0]);
				const sep = `| ${Array(colCount).fill("---").join(" | ")} |`;
				const body = rows.slice(1).map(padRow);
				parts.push([
					header,
					sep,
					...body
				].join("\n"));
			}
			break;
		}
	}
	return parts.join("\n\n");
}
/**
* Extracts title, structured `DocumentBlock[]`, and 1-to-1 Markdown from an HTML page
* using a zero-dependency pure-JS parser.
*/
function extractStructuredWebDocument(html, url) {
	const title = extractTitle(html, url);
	const blocks = extractBlocksFromRegion(selectPrimaryRegion(removeNoise(html)));
	return {
		url,
		title,
		blocks,
		markdown: blocksToMarkdown(blocks),
		usedChromiumFallback: false
	};
}
const SPA_MARKER_PATTERNS = [
	/id\s*=\s*["']root["']/i,
	/id\s*=\s*["']app["']/i,
	/id\s*=\s*["']__next["']/i,
	/id\s*=\s*["']__nuxt["']/i,
	/__NEXT_DATA__/,
	/__NUXT__/,
	/data-reactroot/i,
	/ng-version\s*=/i
];
/**
* Detects whether a fetched HTML response appears to be an empty client-rendered SPA shell.
*/
function looksLikeSpaShell(html, extractedTextLen) {
	if (extractedTextLen >= 200) return false;
	for (const pattern of SPA_MARKER_PATTERNS) if (pattern.test(html)) return true;
	const moduleScripts = html.match(/<script\b[^>]*type\s*=\s*["']module["'][^>]*>/gi);
	if (moduleScripts && moduleScripts.length >= 2) return true;
	return false;
}
const CHALLENGE_PATTERNS = [
	/<title[^>]*>\s*Just a moment\.{0,3}\s*<\/title>/i,
	/cf-browser-verification/i,
	/_cf_chl_opt/i,
	/Attention Required!\s*\|\s*Cloudflare/i,
	/cdn-cgi\/challenge-platform/i,
	/Checking your browser before accessing/i,
	/<title[^>]*>[^<]*Access Denied[^<]*<\/title>/i
];
function detectBlockedOrLoginPage(html, status) {
	if (status === 401 || status === 403 || status === 429) return true;
	for (const pattern of CHALLENGE_PATTERNS) if (pattern.test(html)) return true;
	if (/<input\b[^>]*type\s*=\s*["']password["'][^>]*>/i.test(html)) {
		if (stripAllTags(removeNoise(html)).length < 400) return true;
	}
	return false;
}
/**
* Renders a URL using headless Chromium (`--dump-dom`), serialized via the
* process-wide 1-process mutex with a hard timeout and guaranteed child cleanup.
*/
async function renderWithHeadlessChromium(url, options) {
	const chromiumPath = options?.chromiumPath || process.env.CHROMIUM_PATH || DEFAULT_CHROMIUM_PATH;
	const timeoutMs = options?.timeoutMs ?? DEFAULT_CHROMIUM_TIMEOUT_MS;
	const maxOutputBytes = options?.maxOutputBytes ?? DEFAULT_MAX_BYTES;
	if (!existsSync(chromiumPath)) throw new IngestError("CHROMIUM_FAILED", `Không tìm thấy trình duyệt Chromium tại ${chromiumPath}.`, WEB_EMPTY_HINT);
	return runWithChromiumMutex(async () => {
		if (options?.signal?.aborted) throw new IngestError("CHROMIUM_FAILED", "Tác vụ kết xuất Chromium đã bị hủy.");
		const child = spawn(chromiumPath, [
			"--headless=new",
			"--no-sandbox",
			"--disable-gpu",
			"--disable-dev-shm-usage",
			"--dump-dom",
			url
		], { stdio: [
			"ignore",
			"pipe",
			"pipe"
		] });
		let timedOut = false;
		let aborted = false;
		let oversized = false;
		const stdoutChunks = [];
		let stdoutBytes = 0;
		const stderrChunks = [];
		const killChild = () => {
			if (child.exitCode !== null || child.signalCode !== null) return;
			try {
				child.kill("SIGTERM");
			} catch {}
			setTimeout(() => {
				if (child.exitCode === null && child.signalCode === null) try {
					child.kill("SIGKILL");
				} catch {}
			}, 2e3).unref();
		};
		const onAbort = () => {
			aborted = true;
			killChild();
		};
		if (options?.signal) options.signal.addEventListener("abort", onAbort, { once: true });
		const timer = setTimeout(() => {
			timedOut = true;
			killChild();
		}, timeoutMs);
		try {
			const exitCode = await new Promise((resolve, reject) => {
				child.stdout.on("data", (chunk) => {
					stdoutBytes += chunk.byteLength;
					if (stdoutBytes > maxOutputBytes) {
						oversized = true;
						killChild();
						return;
					}
					stdoutChunks.push(chunk);
				});
				child.stderr.on("data", (chunk) => {
					if (stderrChunks.length < 16) stderrChunks.push(chunk);
				});
				child.on("error", (err) => reject(err));
				child.on("close", (code) => resolve(code));
			});
			if (oversized) throw new IngestError("DOCUMENT_TOO_LARGE", "Nội dung DOM kết xuất từ Chromium vượt quá giới hạn dung lượng cho phép.");
			if (timedOut) throw new IngestError("FETCH_TIMEOUT", `Quá thời gian chờ (${Math.round(timeoutMs / 1e3)}s) khi kết xuất trang bằng Chromium.`, WEB_EMPTY_HINT);
			if (aborted) throw new IngestError("CHROMIUM_FAILED", "Tác vụ kết xuất Chromium đã bị hủy.");
			const dom = Buffer.concat(stdoutChunks).toString("utf8");
			if (exitCode !== 0 && dom.trim().length === 0) throw new IngestError("CHROMIUM_FAILED", `Chromium kết thúc với mã lỗi ${exitCode}: ${Buffer.concat(stderrChunks).toString("utf8").trim() || "không có đầu ra DOM"}`, WEB_EMPTY_HINT);
			return dom;
		} finally {
			clearTimeout(timer);
			if (options?.signal) options.signal.removeEventListener("abort", onAbort);
			killChild();
		}
	});
}
/**
* Fetches a public web URL with SSRF protection, detects login walls / bot challenges,
* extracts structured blocks + Markdown, and falls back to headless Chromium for SPA shells.
*/
async function ingestWebUrl(url, options) {
	const res = await safeFetchBuffer(url, {
		signal: options?.signal,
		maxBytes: options?.maxBytes,
		timeoutMs: options?.timeoutMs,
		fetchImpl: options?.fetchImpl,
		lookup: options?.lookup
	});
	if (res.status === 401 || res.status === 403 || res.status === 429) throw new IngestError("WEB_BLOCKED_OR_LOGIN_REQUIRED", `Trang web từ chối truy cập (HTTP ${res.status}). ${WEB_COPY_PASTE_HINT}`, WEB_COPY_PASTE_HINT);
	const html = new TextDecoder("utf-8", { fatal: false }).decode(res.buffer);
	if (detectBlockedOrLoginPage(html, res.status)) throw new IngestError("WEB_BLOCKED_OR_LOGIN_REQUIRED", `Trang web yêu cầu đăng nhập hoặc bị tường lửa chống bot chặn. ${WEB_COPY_PASTE_HINT}`, WEB_COPY_PASTE_HINT);
	if (res.status >= 400) throw new IngestError("FETCH_FAILED", `Không thể tải trang web (HTTP ${res.status}).`, WEB_COPY_PASTE_HINT);
	let doc = extractStructuredWebDocument(html, res.finalUrl);
	const extractedTextLen = doc.markdown.trim().length;
	if (looksLikeSpaShell(html, extractedTextLen)) {
		const chromiumPath = options?.chromiumPath || process.env.CHROMIUM_PATH || DEFAULT_CHROMIUM_PATH;
		let renderedHtml = null;
		if (options?.chromiumRenderer) {
			const renderer = options.chromiumRenderer;
			renderedHtml = await runWithChromiumMutex(() => renderer(res.finalUrl));
		} else if (existsSync(chromiumPath)) renderedHtml = await renderWithHeadlessChromium(res.finalUrl, {
			chromiumPath,
			signal: options?.signal
		});
		if (renderedHtml !== null) {
			if (detectBlockedOrLoginPage(renderedHtml, 200)) throw new IngestError("WEB_BLOCKED_OR_LOGIN_REQUIRED", `Trang web yêu cầu đăng nhập hoặc bị chặn sau khi kết xuất trình duyệt. ${WEB_COPY_PASTE_HINT}`, WEB_COPY_PASTE_HINT);
			doc = extractStructuredWebDocument(renderedHtml, res.finalUrl);
			doc.usedChromiumFallback = true;
		}
	}
	if (doc.markdown.trim().length < 20) throw new IngestError("WEB_EMPTY_CONTENT", `Không tìm thấy nội dung văn bản đủ dài để dịch từ đường dẫn ${res.finalUrl}. ${WEB_EMPTY_HINT}`, WEB_EMPTY_HINT);
	return doc;
}

//#endregion
//#region src/tools/index.ts
const EMPTY_POST_CHECK = {
	passed: true,
	appliedGlossaryCount: 0,
	matchedGlossaryTerms: [],
	issues: []
};
/** Converts a typed plain result object into a strict JSON record for `defineTool` output validation. */
function toJsonRecord(value) {
	return JSON.parse(JSON.stringify(value));
}
function toErrorPayload(err) {
	if (err instanceof IngestError) return {
		ok: false,
		errorCode: err.code,
		error: err.message,
		...err.recoveryHint ? { recoveryHint: err.recoveryHint } : {}
	};
	if (err instanceof DocxError) return {
		ok: false,
		errorCode: err.code,
		error: err.message,
		...err.recoveryHint ? { recoveryHint: err.recoveryHint } : {}
	};
	if (isAbortError(err)) return {
		ok: false,
		errorCode: "ABORTED",
		error: "Yêu cầu dịch đã bị hủy giữa chừng."
	};
	if (err?.code === "ENOENT") return {
		ok: false,
		errorCode: "FILE_NOT_FOUND",
		error: "Không tìm thấy tệp .docx tại đường dẫn được cung cấp.",
		recoveryHint: "Hãy kiểm tra lại đường dẫn tệp hoặc kéo thả lại tệp .docx trực tiếp vào khung chat."
	};
	return {
		ok: false,
		errorCode: "TRANSLATION_FAILED",
		error: err instanceof Error ? err.message : String(err)
	};
}
function buildNoRuleSetNotice(langCode) {
	return `Ngôn ngữ "${langCode}" chưa có bộ quy tắc đang bật trong Kho quy tắc; hệ thống áp dụng chế độ dịch chuẩn chung.`;
}
async function runGoogleDocsDocxFlow(deps, opts) {
	try {
		const fetched = await fetchPublicGoogleDocAsDocx(opts.googleDocsUrl, {
			signal: opts.signal,
			fetchImpl: deps.fetchImpl,
			lookup: deps.lookup
		});
		const rules = resolveEffectiveRules(await deps.ruleStore.listLanguages(), opts.targetLang, {
			contextId: opts.contextId,
			promptText: opts.promptText
		});
		const translated = await translateDocxBuffer(fetched.buffer, rules, deps.llm, { signal: opts.signal });
		const suggestedName = suggestDocxFileName(fetched.fileName, rules.langCode);
		const saved = await deps.tempStore.save(translated.outputBuffer, suggestedName);
		return {
			ok: true,
			sourceType: "gdocs",
			targetLang: rules.langCode,
			targetLangName: rules.displayName,
			...rules.contextId ? { contextId: rules.contextId } : {},
			...rules.contextName ? { contextName: rules.contextName } : {},
			hasRuleSet: rules.hasRuleSet,
			translatedText: translated.translatedPreview,
			sourceName: fetched.fileName,
			downloadId: saved.id,
			downloadFileName: saved.fileName,
			paragraphCount: translated.paragraphCount,
			postCheck: translated.postCheck,
			...!rules.hasRuleSet ? { notice: buildNoRuleSetNotice(rules.langCode) } : {}
		};
	} catch (err) {
		return toErrorPayload(err);
	}
}
/**
* Builds the 5 global Host tool definitions for `@sungroup/gaip-translation`.
*/
function createTranslationTools(deps) {
	const { ruleStore, tempStore, llm } = deps;
	return [
		defineTool({
			name: TOOL_NAMES.GET_RULES,
			environment: "independent",
			isConcurrencySafe: () => true,
			description: "Tra cứu bộ quy tắc dịch 2 tầng (Ngôn ngữ mặc định + Hồ sơ ngữ cảnh) đang bật trong Kho quy tắc dịch của GenAI Platform, bao gồm hướng dẫn văn phong, quy tắc định dạng, Glossary bắt buộc, danh sách từ cấm và ví dụ chuẩn.",
			parameters: {
				targetLang: {
					type: "string",
					required: true,
					description: "Mã hoặc tên ngôn ngữ đích (vd: \"en\", \"vi\", \"Tiếng Anh\", \"zh\", \"ko\", \"ja\")."
				},
				contextId: {
					type: "string",
					description: "Mã hoặc tên hồ sơ ngữ cảnh Tầng 2 nếu đã xác định (vd: \"pr\", \"legal\", \"social\")."
				},
				promptText: {
					type: "string",
					description: "Câu yêu cầu gốc của người dùng để tự khớp từ khóa kích hoạt hồ sơ ngữ cảnh."
				}
			},
			output: {
				schema: {
					type: "object",
					additionalProperties: true,
					properties: {}
				},
				render: (_args, value) => [{
					type: "text",
					text: JSON.stringify(value)
				}],
				presentationMeta: (_args, value) => value
			},
			async execute(args) {
				const languages = await ruleStore.listLanguages();
				return toJsonRecord({
					ok: true,
					rules: resolveEffectiveRules(languages, args.targetLang, {
						contextId: args.contextId,
						promptText: args.promptText
					}),
					availableLanguages: languages.filter((l) => l.enabled).map((l) => ({
						langCode: l.langCode,
						displayName: l.displayName,
						contexts: l.contexts.map((c) => ({
							id: c.id,
							name: c.name,
							triggerKeywords: c.triggerKeywords
						}))
					}))
				});
			},
			presentCall(args) {
				return {
					card: "generic",
					title: `Tra cứu quy tắc dịch (${args.targetLang})`,
					kind: "read",
					rawInput: args.targetLang
				};
			}
		}),
		defineTool({
			name: TOOL_NAMES.TRANSLATE_TEXT,
			environment: "independent",
			isConcurrencySafe: () => true,
			description: "Dịch văn bản copy-paste hoặc Markdown theo đúng Kho quy tắc 2 tầng (Glossary, văn phong, từ cấm) và chạy hậu kiểm tự động. Hỗ trợ tùy chọn xuất luôn tệp .docx tải xuống.",
			parameters: {
				text: {
					type: "string",
					required: true,
					description: "Nội dung văn bản hoặc Markdown cần dịch."
				},
				targetLang: {
					type: "string",
					required: true,
					description: "Mã hoặc tên ngôn ngữ đích (vd: \"en\", \"vi\", \"ja\")."
				},
				contextId: {
					type: "string",
					description: "Hồ sơ ngữ cảnh Tầng 2 (tùy chọn, vd: \"pr\", \"legal\")."
				},
				promptText: {
					type: "string",
					description: "Lời nhắn yêu cầu gốc của người dùng để tự động nhận diện ngữ cảnh nếu chưa truyền contextId."
				},
				exportDocx: {
					type: "boolean",
					description: "Nếu true, tạo luôn tệp .docx tải xuống từ bản dịch."
				},
				title: {
					type: "string",
					description: "Tiêu đề tài liệu khi xuất .docx (tùy chọn)."
				}
			},
			output: {
				schema: {
					type: "object",
					additionalProperties: true,
					properties: {}
				},
				render: (_args, value) => [{
					type: "text",
					text: JSON.stringify(value)
				}],
				presentationMeta: (_args, value) => value
			},
			async execute(args, exec) {
				return toJsonRecord(await (async () => {
					try {
						const rules = resolveEffectiveRules(await ruleStore.listLanguages(), args.targetLang, {
							contextId: args.contextId,
							promptText: args.promptText,
							sourceText: args.text
						});
						const { translatedText, postCheck } = await translatePlainText(llm, args.text, rules, exec.signal);
						let downloadId;
						let downloadFileName;
						if (args.exportDocx) {
							const docxBuffer = await buildDocxFromMarkdown({
								title: args.title,
								contentMarkdown: translatedText,
								targetLang: rules.langCode
							});
							const suggested = suggestDocxFileName(args.title, rules.langCode);
							const saved = await tempStore.save(docxBuffer, suggested);
							downloadId = saved.id;
							downloadFileName = saved.fileName;
						}
						return {
							ok: true,
							sourceType: "text",
							targetLang: rules.langCode,
							targetLangName: rules.displayName,
							...rules.contextId ? { contextId: rules.contextId } : {},
							...rules.contextName ? { contextName: rules.contextName } : {},
							hasRuleSet: rules.hasRuleSet,
							translatedText,
							translatedMarkdown: translatedText,
							...args.title ? { title: args.title } : {},
							...downloadId ? { downloadId } : {},
							...downloadFileName ? { downloadFileName } : {},
							postCheck,
							...!rules.hasRuleSet ? { notice: buildNoRuleSetNotice(rules.langCode) } : {}
						};
					} catch (err) {
						return toErrorPayload(err);
					}
				})());
			},
			presentCall(args) {
				return {
					card: "generic",
					title: `Dịch văn bản sang ${args.targetLang}`,
					kind: "other",
					rawInput: args.targetLang
				};
			}
		}),
		defineTool({
			name: TOOL_NAMES.TRANSLATE_URL,
			environment: "independent",
			isConcurrencySafe: () => true,
			description: "Đọc và dịch nội dung từ đường dẫn web công khai (tự động hỗ trợ trang SPA) hoặc đường dẫn Google Docs công khai. Nếu là Google Docs, tự động tải .docx và dịch giữ nguyên định dạng OOXML.",
			parameters: {
				url: {
					type: "string",
					required: true,
					description: "Đường dẫn http/https công khai (trang web hoặc Google Docs)."
				},
				targetLang: {
					type: "string",
					required: true,
					description: "Mã hoặc tên ngôn ngữ đích (vd: \"en\", \"vi\")."
				},
				contextId: {
					type: "string",
					description: "Hồ sơ ngữ cảnh Tầng 2 (tùy chọn)."
				},
				promptText: {
					type: "string",
					description: "Câu yêu cầu gốc của người dùng để tự động khớp hồ sơ ngữ cảnh."
				},
				exportDocx: {
					type: "boolean",
					description: "Nếu true (với trang web thường), xuất luôn tệp .docx tải xuống."
				}
			},
			output: {
				schema: {
					type: "object",
					additionalProperties: true,
					properties: {}
				},
				render: (_args, value) => [{
					type: "text",
					text: JSON.stringify(value)
				}],
				presentationMeta: (_args, value) => value
			},
			async execute(args, exec) {
				if (isGoogleDocsUrl(args.url)) return toJsonRecord(await runGoogleDocsDocxFlow(deps, {
					googleDocsUrl: args.url,
					targetLang: args.targetLang,
					contextId: args.contextId,
					promptText: args.promptText,
					signal: exec.signal
				}));
				return toJsonRecord(await (async () => {
					try {
						const ingested = await ingestWebUrl(args.url, {
							signal: exec.signal,
							fetchImpl: deps.fetchImpl,
							lookup: deps.lookup,
							chromiumPath: deps.chromiumPath
						});
						const rules = resolveEffectiveRules(await ruleStore.listLanguages(), args.targetLang, {
							contextId: args.contextId,
							promptText: args.promptText,
							sourceText: ingested.markdown
						});
						const { translatedText, postCheck } = await translatePlainText(llm, ingested.markdown, rules, exec.signal);
						let downloadId;
						let downloadFileName;
						if (args.exportDocx) {
							const docxBuffer = await buildDocxFromMarkdown({
								title: ingested.title,
								contentMarkdown: translatedText,
								targetLang: rules.langCode
							});
							const suggested = suggestDocxFileName(ingested.title, rules.langCode);
							const saved = await tempStore.save(docxBuffer, suggested);
							downloadId = saved.id;
							downloadFileName = saved.fileName;
						}
						return {
							ok: true,
							sourceType: "url",
							targetLang: rules.langCode,
							targetLangName: rules.displayName,
							...rules.contextId ? { contextId: rules.contextId } : {},
							...rules.contextName ? { contextName: rules.contextName } : {},
							hasRuleSet: rules.hasRuleSet,
							translatedText,
							translatedMarkdown: translatedText,
							title: ingested.title,
							sourceName: ingested.url,
							...downloadId ? { downloadId } : {},
							...downloadFileName ? { downloadFileName } : {},
							postCheck,
							...!rules.hasRuleSet ? { notice: buildNoRuleSetNotice(rules.langCode) } : {}
						};
					} catch (err) {
						return toErrorPayload(err);
					}
				})());
			},
			presentCall(args) {
				return {
					card: "generic",
					title: `Dịch nội dung từ liên kết (${args.targetLang})`,
					kind: "fetch",
					rawInput: args.url
				};
			}
		}),
		defineTool({
			name: TOOL_NAMES.TRANSLATE_DOCX,
			environment: "independent",
			isConcurrencySafe: () => true,
			description: "Dịch trực tiếp tệp Microsoft Word (.docx) đính kèm trên Host hoặc tài liệu Google Docs công khai theo Kho quy tắc 2 tầng, giữ nguyên bảng biểu, header/footer, hình ảnh và định dạng chữ (in đậm/nghiêng/màu), sau đó trả mã tải xuống tệp .docx đã dịch.",
			parameters: {
				filePath: {
					type: "string",
					description: "Đường dẫn tuyệt đối trên Host của tệp .docx đính kèm trong cuộc chat."
				},
				googleDocsUrl: {
					type: "string",
					description: "Đường dẫn Google Docs công khai (Anyone with the link) nếu dịch trực tiếp từ Google Docs."
				},
				targetLang: {
					type: "string",
					required: true,
					description: "Mã hoặc tên ngôn ngữ đích (vd: \"en\", \"vi\")."
				},
				contextId: {
					type: "string",
					description: "Hồ sơ ngữ cảnh Tầng 2 (tùy chọn)."
				},
				promptText: {
					type: "string",
					description: "Câu yêu cầu gốc của người dùng để tự động khớp hồ sơ ngữ cảnh."
				}
			},
			output: {
				schema: {
					type: "object",
					additionalProperties: true,
					properties: {}
				},
				render: (_args, value) => [{
					type: "text",
					text: JSON.stringify(value)
				}],
				presentationMeta: (_args, value) => value
			},
			async execute(args, exec) {
				const hasFilePath = Boolean(args.filePath?.trim());
				const hasGoogleDocs = Boolean(args.googleDocsUrl?.trim());
				if (!hasFilePath && !hasGoogleDocs) return toJsonRecord({
					ok: false,
					errorCode: "MISSING_INPUT",
					error: "Thiếu đầu vào: cần cung cấp filePath (.docx) hoặc googleDocsUrl.",
					recoveryHint: "Hãy đính kèm tệp .docx vào khung chat hoặc dán đường dẫn Google Docs công khai."
				});
				if (hasGoogleDocs && !hasFilePath) return toJsonRecord(await runGoogleDocsDocxFlow(deps, {
					googleDocsUrl: args.googleDocsUrl.trim(),
					targetLang: args.targetLang,
					contextId: args.contextId,
					promptText: args.promptText,
					signal: exec.signal
				}));
				const resolvedPath = args.filePath.trim();
				if (/\.doc$/i.test(resolvedPath)) return toJsonRecord({
					ok: false,
					errorCode: "LEGACY_DOC_UNSUPPORTED",
					error: "Định dạng .doc cũ không được hỗ trợ dịch trực tiếp.",
					recoveryHint: "Hãy mở tệp bằng Microsoft Word hoặc Google Docs, lưu lại dưới dạng .docx (Word Document) rồi tải lên lại."
				});
				return toJsonRecord(await (async () => {
					try {
						const stat = await fs.stat(resolvedPath);
						if (stat.size > DEFAULT_MAX_BYTES) return {
							ok: false,
							errorCode: "DOCUMENT_TOO_LARGE",
							error: `Tệp .docx vượt quá giới hạn dung lượng 15 MB (${(stat.size / (1024 * 1024)).toFixed(1)} MB).`,
							recoveryHint: "Hãy nén hình ảnh trong Word hoặc tách tài liệu thành các phần nhỏ dưới 15 MB trước khi dịch."
						};
						const rawBuf = await fs.readFile(resolvedPath);
						const buffer = new Uint8Array(rawBuf);
						const rules = resolveEffectiveRules(await ruleStore.listLanguages(), args.targetLang, {
							contextId: args.contextId,
							promptText: args.promptText
						});
						const translated = await translateDocxBuffer(buffer, rules, llm, { signal: exec.signal });
						const baseName = path.basename(resolvedPath);
						const suggestedName = suggestDocxFileName(baseName, rules.langCode);
						const saved = await tempStore.save(translated.outputBuffer, suggestedName);
						return {
							ok: true,
							sourceType: "docx",
							targetLang: rules.langCode,
							targetLangName: rules.displayName,
							...rules.contextId ? { contextId: rules.contextId } : {},
							...rules.contextName ? { contextName: rules.contextName } : {},
							hasRuleSet: rules.hasRuleSet,
							translatedText: translated.translatedPreview,
							sourceName: baseName,
							downloadId: saved.id,
							downloadFileName: saved.fileName,
							paragraphCount: translated.paragraphCount,
							postCheck: translated.postCheck,
							...!rules.hasRuleSet ? { notice: buildNoRuleSetNotice(rules.langCode) } : {}
						};
					} catch (err) {
						return toErrorPayload(err);
					}
				})());
			},
			presentCall(args) {
				return {
					card: "generic",
					title: `Dịch tài liệu .docx sang ${args.targetLang}`,
					kind: "other",
					rawInput: args.filePath ?? args.googleDocsUrl ?? ""
				};
			}
		}),
		defineTool({
			name: TOOL_NAMES.EXPORT_DOCX,
			environment: "independent",
			isConcurrencySafe: () => true,
			description: "Tạo tệp Word (.docx) mới từ nội dung Markdown hoặc văn bản đã dịch (giữ tiêu đề, danh sách, bảng) và trả mã tải xuống tệp.",
			parameters: {
				contentMarkdown: {
					type: "string",
					required: true,
					description: "Nội dung bản dịch (văn bản hoặc Markdown) cần đóng gói thành tệp .docx."
				},
				targetLang: {
					type: "string",
					required: true,
					description: "Mã ngôn ngữ đích dùng đặt hậu tố tên tệp (vd: \"en\", \"vi\")."
				},
				title: {
					type: "string",
					description: "Tiêu đề tài liệu (tùy chọn)."
				},
				fileName: {
					type: "string",
					description: "Tên tệp gợi ý (tùy chọn, sẽ tự gắn hậu tố _<lang>.docx)."
				}
			},
			output: {
				schema: {
					type: "object",
					additionalProperties: true,
					properties: {}
				},
				render: (_args, value) => [{
					type: "text",
					text: JSON.stringify(value)
				}],
				presentationMeta: (_args, value) => value
			},
			async execute(args) {
				return toJsonRecord(await (async () => {
					try {
						const rules = resolveEffectiveRules(await ruleStore.listLanguages(), args.targetLang);
						const buffer = await buildDocxFromMarkdown({
							title: args.title,
							contentMarkdown: args.contentMarkdown,
							targetLang: rules.langCode
						});
						const suggested = suggestDocxFileName(args.fileName ?? args.title, rules.langCode);
						const saved = await tempStore.save(buffer, suggested);
						return {
							ok: true,
							sourceType: "docx",
							targetLang: rules.langCode,
							targetLangName: rules.displayName,
							hasRuleSet: rules.hasRuleSet,
							translatedText: args.contentMarkdown,
							translatedMarkdown: args.contentMarkdown,
							...args.title ? { title: args.title } : {},
							downloadId: saved.id,
							downloadFileName: saved.fileName,
							postCheck: EMPTY_POST_CHECK
						};
					} catch (err) {
						return toErrorPayload(err);
					}
				})());
			},
			presentCall(args) {
				return {
					card: "generic",
					title: `Xuất tệp .docx (${args.targetLang})`,
					kind: "edit",
					rawInput: args.fileName ?? args.title ?? args.targetLang
				};
			}
		})
	];
}
/**
* Registers all 5 global Host tools on `ctx.tools` and returns a composite disposer.
*/
function registerTranslationTools(ctx, deps) {
	const disposers = createTranslationTools(deps).map((tool) => ctx.tools.register(tool));
	return () => {
		for (const dispose of disposers.reverse()) dispose();
	};
}

//#endregion
//#region src/index.ts
const name = "gaip-translation";
/**
* Cordis v4 string-array service injection (never `{ required, optional }`).
* `skills` is attached lazily via `ctx.inject(['skills'], ...)` inside `apply()`
* so the plugin never stays `PENDING` on minimal profiles without the skill service.
*/
const inject = [
	"tools",
	"connection",
	"storage",
	"llm",
	"agentDefaultModel"
];
const Config = Schema.object({
	storageMode: Schema.union([
		"auto",
		"firestore",
		"local"
	]).default("auto"),
	gcpProjectId: Schema.string().default(""),
	firestoreDatabase: Schema.string().default("(default)"),
	tempDocxTtlHours: Schema.number().min(1).max(168).default(24)
});
function resolveStorageDomain(ctx) {
	return (typeof ctx.get === "function" ? ctx.get("storageDomain") ?? ctx.get("storage")?.domain : void 0) ?? ctx.storage?.domain ?? ctx.storageDomain;
}
/**
* Host entrypoint for `@sungroup/gaip-translation`.
* Initializes the two-tier RuleStore (Firestore REST v1 with local `ctx.storage.domain` fallback),
* temporary `.docx` store with TTL cleanup, 7 exact-path HTTP routes, 5 global Host tools,
* dynamic `dich` skill provider, and lightweight `agent/pre-step` auto-activation hook.
*/
async function apply(ctx, config = {}) {
	const hostCtx = ctx;
	const ruleStore = new HybridRuleStore({
		config,
		storageDomain: resolveStorageDomain(hostCtx)
	});
	await ruleStore.init();
	const ttlHours = typeof config.tempDocxTtlHours === "number" && Number.isFinite(config.tempDocxTtlHours) ? Math.max(1, Math.min(168, config.tempDocxTtlHours)) : 24;
	const dshHomeDir = process.env.DSH_HOME?.trim() || defaultDshHome();
	const tempStore = new FileTempDocxStore({
		baseDir: path.join(dshHomeDir, "storages", "gaip_translation", "tmp"),
		ttlMs: ttlHours * 60 * 60 * 1e3
	});
	const llm = createHostLlmRunner(hostCtx);
	ctx.effect(() => {
		const stopCleanupTimer = tempStore.startCleanupTimer();
		const disposeRoutes = hostCtx.connection?.fetch && typeof hostCtx.connection.fetch.register === "function" ? registerTranslationRoutes(hostCtx, {
			ruleStore,
			tempStore,
			llm
		}) : null;
		const disposeTools = hostCtx.tools && typeof hostCtx.tools.register === "function" ? registerTranslationTools(hostCtx, {
			ruleStore,
			tempStore,
			llm
		}) : null;
		const disposePreStep = typeof hostCtx.on === "function" ? registerTranslationPreStepHook(hostCtx, ruleStore) : null;
		return async () => {
			stopCleanupTimer();
			if (disposePreStep) disposePreStep();
			if (disposeTools) disposeTools();
			if (disposeRoutes) await disposeRoutes();
			await ruleStore.close();
		};
	});
	if (typeof hostCtx.inject === "function") hostCtx.inject(["skills"], (skillCtx) => {
		const skillsAccess = skillCtx;
		if (!skillsAccess.skills || typeof skillsAccess.skills.registerProvider !== "function") return;
		skillCtx.effect(() => registerTranslationSkillProvider(skillsAccess, ruleStore));
	});
}

//#endregion
export { API_PREFIX, Config, ContextProfileSchema, DoNotUseEntrySchema, GlossaryEntrySchema, LanguageRuleSetSchema, PANEL_ID, PLUGIN_ID, RuleAuditActionSchema, RuleAuditEntrySchema, STORAGE_DOMAIN, TOOL_NAMES, TRANSLATION_PROVIDER_NAME, TRANSLATION_ROUTE_PATHS, TRANSLATION_SKILL_NAME, TranslationExampleSchema, apply, contentDispositionSafe, createTranslationRoutes, createTranslationTools, detectTranslationIntent, extractActorEmail, inject, name, registerTranslationPreStepHook, registerTranslationRoutes, registerTranslationSkillProvider, registerTranslationTools };