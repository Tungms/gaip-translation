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
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { defineTool } from "@deepseek-ai/dsh-tools";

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
const API_ROUTES = {
	RULE_DOCS: "/api/gaip-translation/rule-docs",
	RULE_DOCS_DETAIL: "/api/gaip-translation/rule-docs-detail",
	RULE_DOCS_UPLOAD: "/api/gaip-translation/rule-docs-upload",
	RULE_DOCS_TOGGLE: "/api/gaip-translation/rule-docs-toggle",
	RULE_DOCS_DELETE: "/api/gaip-translation/rule-docs-delete",
	EXPORT_DOCX: "/api/gaip-translation/export-docx",
	DOWNLOAD: "/api/gaip-translation/download"
};
const RuleDocRoleSchema = z.enum(["rule", "reference"]);
const RuleDocFormatSchema = z.enum([
	"docx",
	"md",
	"txt",
	"gdocs"
]);
const RuleDocSectionKindSchema = z.enum([
	"core",
	"glossary",
	"sensitive",
	"prompt",
	"general"
]);
const RuleDocSectionSchema = z.object({
	id: z.string().trim().min(1),
	heading: z.string().trim().min(1),
	level: z.number().int().min(0).max(6),
	markdown: z.string(),
	chars: z.number().int().min(0),
	tablesCount: z.number().int().min(0),
	tableRowsCount: z.number().int().min(0),
	kind: RuleDocSectionKindSchema
});
const IndexedGlossaryRowSchema = z.object({
	source: z.string().trim().min(1),
	target: z.string(),
	avoid: z.string().optional(),
	note: z.string().optional(),
	sectionHeading: z.string().trim().min(1),
	keepOriginal: z.boolean()
});
const RuleDocumentSchema = z.object({
	id: z.string().trim().min(1),
	title: z.string().trim().min(1),
	fileName: z.string().trim().min(1),
	sourceLang: z.string().trim().min(1).max(16),
	targetLang: z.string().trim().min(1).max(16),
	role: RuleDocRoleSchema,
	format: RuleDocFormatSchema,
	sourceUrl: z.string().trim().min(1).optional(),
	enabled: z.boolean(),
	rawMarkdown: z.string(),
	sections: z.array(RuleDocSectionSchema),
	indexedTerms: z.array(IndexedGlossaryRowSchema),
	detectedModes: z.array(z.string().trim().min(1)),
	totalChars: z.number().int().min(0),
	sectionsCount: z.number().int().min(0),
	tablesCount: z.number().int().min(0),
	tableRowsCount: z.number().int().min(0),
	updatedBy: z.string().trim().min(1),
	updatedAt: z.string().trim().min(1)
});
const RuleDocSectionPreviewSchema = z.object({
	id: z.string().trim().min(1),
	heading: z.string().trim().min(1),
	level: z.number().int().min(0).max(6),
	chars: z.number().int().min(0),
	tablesCount: z.number().int().min(0),
	tableRowsCount: z.number().int().min(0),
	kind: RuleDocSectionKindSchema
});
const RuleDocSummarySchema = z.object({
	id: z.string().trim().min(1),
	title: z.string().trim().min(1),
	fileName: z.string().trim().min(1),
	sourceLang: z.string().trim().min(1).max(16),
	targetLang: z.string().trim().min(1).max(16),
	role: RuleDocRoleSchema,
	format: RuleDocFormatSchema,
	sourceUrl: z.string().trim().min(1).optional(),
	enabled: z.boolean(),
	detectedModes: z.array(z.string().trim().min(1)),
	totalChars: z.number().int().min(0),
	sectionsCount: z.number().int().min(0),
	tablesCount: z.number().int().min(0),
	tableRowsCount: z.number().int().min(0),
	termsCount: z.number().int().min(0),
	sectionsPreview: z.array(RuleDocSectionPreviewSchema),
	updatedBy: z.string().trim().min(1),
	updatedAt: z.string().trim().min(1)
});
const AppliedRuleDocRefSchema = z.object({
	id: z.string().trim().min(1),
	title: z.string().trim().min(1),
	fileName: z.string().trim().min(1),
	role: RuleDocRoleSchema,
	sourceLang: z.string().trim().min(1).max(16),
	targetLang: z.string().trim().min(1).max(16),
	detectedModes: z.array(z.string().trim().min(1))
});
const RuleDocUploadRequestSchema = z.object({
	fileName: z.string().trim().min(1).optional(),
	title: z.string().trim().min(1).optional(),
	sourceLang: z.string().trim().min(1).max(16).optional(),
	targetLang: z.string().trim().min(1).max(16).optional(),
	role: RuleDocRoleSchema.optional(),
	replaceId: z.string().trim().min(1).optional(),
	contentBase64: z.string().min(1).optional(),
	contentText: z.string().optional(),
	googleDocsUrl: z.string().trim().min(1).optional()
});
/** Build the direct browser download URL for a temporary `.docx` artifact. */
function buildDownloadUrl(downloadId) {
	return `${API_ROUTES.DOWNLOAD}?id=${encodeURIComponent(downloadId)}`;
}
/** Project a full RuleDocument into its lightweight RuleDocSummary representation. */
function toRuleDocSummary(doc) {
	const sectionsPreview = doc.sections.map((section) => ({
		id: section.id,
		heading: section.heading,
		level: section.level,
		chars: section.chars,
		tablesCount: section.tablesCount,
		tableRowsCount: section.tableRowsCount,
		kind: section.kind
	}));
	return {
		id: doc.id,
		title: doc.title,
		fileName: doc.fileName,
		sourceLang: doc.sourceLang,
		targetLang: doc.targetLang,
		role: doc.role,
		format: doc.format,
		...doc.sourceUrl !== void 0 ? { sourceUrl: doc.sourceUrl } : {},
		enabled: doc.enabled,
		detectedModes: [...doc.detectedModes],
		totalChars: doc.totalChars,
		sectionsCount: doc.sectionsCount,
		tablesCount: doc.tablesCount,
		tableRowsCount: doc.tableRowsCount,
		termsCount: doc.indexedTerms.length,
		sectionsPreview,
		updatedBy: doc.updatedBy,
		updatedAt: doc.updatedAt
	};
}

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
function formatRuleDocBrief(doc) {
	const pair = `${doc.sourceLang}→${doc.targetLang}`;
	const modesPart = doc.detectedModes.length > 0 ? ` [chế độ: ${doc.detectedModes.join(", ")}]` : "";
	const roleLabel = doc.role === "reference" ? "tham chiếu" : "quy tắc";
	return `${doc.title} (${pair}, ${roleLabel}${modesPart})`;
}
function summarizeEnabledRuleDocs(docs) {
	const enabled = docs.filter((d) => d.enabled);
	if (enabled.length === 0) return "chưa có tài liệu quy tắc nào đang bật";
	return enabled.map(formatRuleDocBrief).join("; ");
}
function buildDynamicSkillDescription(docs) {
	return `Dịch thuật theo Kho tài liệu quy tắc trên GenAI Platform (tài liệu đang bật: ${summarizeEnabledRuleDocs(docs)}). Hỗ trợ văn bản copy-paste, đường dẫn web, Google Docs công khai và tệp .docx đính kèm giữ nguyên định dạng & hình ảnh.`;
}
function buildDynamicSkillContent(docs) {
	const enabled = docs.filter((d) => d.enabled);
	return [
		"# Quy trình Dịch thuật theo Quy tắc trên GenAI Platform (`/dich`)",
		"",
		"## Tài liệu quy tắc đang bật trong Kho quy tắc dịch",
		...enabled.length > 0 ? enabled.map((doc) => {
			const modesText = doc.detectedModes.length > 0 ? ` | Chế độ nhận diện: ${doc.detectedModes.map((m) => `\`${m}\``).join(", ")}` : "";
			const roleText = doc.role === "reference" ? "Tài liệu tham chiếu" : "Tài liệu quy tắc";
			return `- **${doc.title}** (\`${doc.fileName}\`) — ${roleText} \`${doc.sourceLang} → ${doc.targetLang}\` (${doc.sectionsCount} mục, ${doc.tablesCount} bảng, ${doc.indexedTerms.length} thuật ngữ${modesText}).`;
		}) : ["- Hiện chưa có tài liệu quy tắc nào đang bật trong Kho quy tắc dịch (vẫn có thể dịch chuẩn chung)."],
		"",
		"## Quy trình bắt buộc theo loại đầu vào",
		`1. **Văn bản copy-paste / Markdown**: Gọi \`${TOOL_NAMES.TRANSLATE_TEXT}\` (truyền \`text\`, \`targetLang\`, và tùy chọn \`sourceLang\`, \`mode\` như \`NEWS\`/\`TRAVEL\`). Nếu người dùng muốn tải file Word ngay, đặt \`exportDocx: true\`.`,
		`2. **Đường dẫn web công khai (http/https)**: Gọi \`${TOOL_NAMES.TRANSLATE_URL}\` (tự xử lý bài báo HTML, trang SPA và tự chuyển Google Docs công khai sang dịch \`.docx\` giữ nguyên định dạng).`,
		`3. **Google Docs công khai (Anyone with the link)**: Gọi \`${TOOL_NAMES.TRANSLATE_DOCX}\` với \`googleDocsUrl\` (hoặc \`${TOOL_NAMES.TRANSLATE_URL}\`) để dịch in-place \`.docx\` giữ nguyên bảng biểu, hình ảnh, header/footer và kiểu chữ.`,
		`4. **Tệp \`.docx\` đính kèm trong cuộc chat**: Gọi \`${TOOL_NAMES.TRANSLATE_DOCX}\` với \`filePath\` (đường dẫn tệp trên Host) để dịch trực tiếp OOXML và trả nút tải xuống \`.docx\`.`,
		`5. **Xuất \`.docx\` từ văn bản đã dịch**: Gọi \`${TOOL_NAMES.EXPORT_DOCX}\` khi người dùng yêu cầu đóng gói bản dịch thành tệp Word.`,
		`6. **Tra cứu quy tắc trước khi dịch thủ công**: Gọi \`${TOOL_NAMES.GET_RULES}\` để đọc danh sách tài liệu quy tắc đang bật, chế độ viết và hướng dẫn đã lắp ghép.`,
		"",
		"## Lưu ý trình bày kết quả",
		"- Luôn báo rõ cặp ngôn ngữ, chế độ dịch (nếu có), tên các tài liệu quy tắc đã áp dụng, cảnh báo hậu kiểm và danh sách `NOTES TO VERIFY` (nếu có).",
		"- Khi kết quả dịch có `downloadUrl` và `downloadFileName`, **BẮT BUỘC** đặt ngay 1 liên kết tải tệp rõ ràng `[Tải xuống <downloadFileName>](<downloadUrl>)` ở đầu câu trả lời và nhắc người dùng có thể bấm nút **Tải xuống `.docx`** nổi ngay bên dưới tin nhắn. **TUYỆT ĐỐI KHÔNG** chỉ in mã UUID `downloadId` trần."
	].join("\n");
}
function buildPreStepReminderText(docs) {
	const summary = summarizeEnabledRuleDocs(docs);
	return [
		REMINDER_TAG_PREFIX,
		"Người dùng vừa yêu cầu dịch thuật. Bắt buộc sử dụng bộ công cụ dịch của plugin `@sungroup/gaip-translation` để tuân thủ Kho tài liệu quy tắc, Glossary và hậu kiểm:",
		`- Copy-paste văn bản: \`${TOOL_NAMES.TRANSLATE_TEXT}\``,
		`- Đường dẫn web hoặc Google Docs công khai: \`${TOOL_NAMES.TRANSLATE_URL}\``,
		`- Tệp \`.docx\` đính kèm hoặc Google Docs: \`${TOOL_NAMES.TRANSLATE_DOCX}\``,
		`- Tra cứu quy tắc: \`${TOOL_NAMES.GET_RULES}\` | Xuất Word: \`${TOOL_NAMES.EXPORT_DOCX}\``,
		"- Khi kết quả dịch có `downloadUrl` và `downloadFileName`, BẮT BUỘC đặt ngay liên kết `[Tải xuống <downloadFileName>](<downloadUrl>)` ở đầu câu trả lời (KHÔNG chỉ in mã UUID `downloadId` trần).",
		`Tài liệu quy tắc đang bật: ${summary}.`,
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
		const buildCandidate = (docs) => ({
			name: TRANSLATION_SKILL_NAME,
			description: buildDynamicSkillDescription(docs),
			whenToUse: "Sử dụng khi người dùng yêu cầu dịch văn bản, link web, Google Docs công khai hoặc tệp .docx đính kèm theo tài liệu quy tắc dịch của tổ chức, hoặc gõ lệnh /dich.",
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
				return [buildCandidate(await ruleStore.listDocs({ enabledOnly: true }))];
			},
			async get(candidate) {
				if (candidate.name !== TRANSLATION_SKILL_NAME) return void 0;
				const docs = await ruleStore.listDocs({ enabledOnly: true });
				const fresh = buildCandidate(docs);
				return {
					name: fresh.name,
					description: fresh.description,
					whenToUse: fresh.whenToUse,
					invocation: fresh.invocation,
					source: fresh.source,
					provider: fresh.provider,
					content: buildDynamicSkillContent(docs)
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
		const docs = await ruleStore.listDocs({ enabledOnly: true });
		payload.signal?.throwIfAborted();
		const reminder = createUserMessage({
			content: [{
				type: "text",
				text: buildPreStepReminderText(docs)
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
* Deterministic post-translation compliance check against `AssembledRuleContext`.
* Checks forbidden terms (`avoidTerms`) and matched glossary / `keepOriginal` preservation.
*/
function postCheckTranslation(sourceText, translatedText, rules) {
	const issues = [];
	const matchedGlossaryTerms = [];
	const seenAvoid = /* @__PURE__ */ new Set();
	const seenMatched = /* @__PURE__ */ new Set();
	let appliedGlossaryCount = 0;
	for (const entry of rules.avoidTerms) {
		const term = entry.term.trim();
		if (!term) continue;
		const dedupeKey = term.toLowerCase();
		if (seenAvoid.has(dedupeKey)) continue;
		seenAvoid.add(dedupeKey);
		const count = countMatches(translatedText, term, false);
		if (count > 0) {
			const suggestion = entry.replacement?.trim();
			const sectionNote = entry.sectionHeading ? ` [mục: ${entry.sectionHeading}]` : "";
			issues.push({
				kind: "do_not_use",
				term,
				...suggestion ? { replacement: suggestion } : {},
				count,
				detail: suggestion ? `Phát hiện từ cần tránh "${term}" (${count} lần) — gợi ý thay bằng "${suggestion}"${sectionNote}.` : `Phát hiện từ cần tránh "${term}" (${count} lần) trong bản dịch${sectionNote}.`
			});
		}
	}
	for (const entry of rules.matchedTerms) {
		const source = entry.source.trim();
		const target = entry.target.trim();
		if (!source) continue;
		const sourceCount = countMatches(sourceText, source, false);
		const targetInSourceCount = sourceCount === 0 && entry.keepOriginal && target ? countMatches(sourceText, target, false) : 0;
		const matchedInSourceCount = sourceCount > 0 ? sourceCount : targetInSourceCount;
		if (matchedInSourceCount === 0) continue;
		const dedupeKey = source.toLowerCase();
		if (seenMatched.has(dedupeKey)) continue;
		seenMatched.add(dedupeKey);
		matchedGlossaryTerms.push(source);
		if (entry.keepOriginal) {
			const expected = target || source;
			const keptExpectedCount = countMatches(translatedText, expected, false);
			const keptSourceCount = expected.toLowerCase() !== source.toLowerCase() ? countMatches(translatedText, source, false) : keptExpectedCount;
			if (keptExpectedCount === 0 && keptSourceCount === 0) {
				const sectionNote = entry.sectionHeading ? ` [mục: ${entry.sectionHeading}]` : "";
				issues.push({
					kind: "keep_original_missing",
					term: expected,
					replacement: expected,
					count: matchedInSourceCount,
					detail: `Thuật ngữ giữ nguyên "${expected}" xuất hiện trong văn bản gốc (${matchedInSourceCount} lần) nhưng không còn trong bản dịch${sectionNote}.`
				});
			} else appliedGlossaryCount += 1;
		} else if (!target || countMatches(translatedText, target, false) > 0) appliedGlossaryCount += 1;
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
* Build a deterministic, rule-aware translation system prompt from `AssembledRuleContext`.
*/
function buildTranslationSystemPrompt(rules, mode) {
	const sections = [];
	const introLines = [
		`You are a professional enterprise translator for Sun Group.`,
		`Translate the user's input accurately and naturally from ${rules.sourceLang} into ${rules.targetLangName} (${rules.targetLang}).`,
		`Preserve original meaning, factual accuracy, numbers, dates, URLs, emails, and proper formatting.`
	];
	const requestedMode = rules.requestedMode?.trim();
	if (requestedMode) introLines.push(`ACTIVE MODE: ${requestedMode}`, `Strictly follow all tone, structure, and editorial rules defined for ACTIVE MODE: ${requestedMode}.`);
	sections.push(introLines.join("\n"));
	if (rules.hasRuleDocs && rules.systemInstructions.trim()) sections.push([
		"## Highest-Priority Translation Rules & Glossary",
		"The following rule documents and matched terminology are authoritative and take highest priority over any default translation habits:",
		"",
		rules.systemInstructions
	].join("\n"));
	if (mode === "docx_batch") {
		const batchLines = ["## Output Format (DOCX Batch Mode — STRICT)", "- You will receive a JSON payload containing optional `contextBefore` (read-only previous paragraphs for continuity; DO NOT translate or include them in output) and `paragraphs` (an array of strings to translate)."];
		if (rules.expectsNotesToVerify) batchLines.push("- Return ONLY a valid JSON object with the exact shape `{ \"translations\": [\"...\", ...], \"notesToVerify\": [\"...\"] }`.", "- `translations` MUST be a JSON array of strings with the EXACT same length and order as `paragraphs`.", "- `notesToVerify` MUST be a JSON array of concise verification notes (facts, proper nouns not in Glossary, uncertified records/statistics, or place names needing verification per the rule documents); return `[]` if there is nothing to verify.", "- NEVER put `NOTES TO VERIFY` or any editorial notes inside any element of `translations` (the `.docx` paragraph text must remain 100% clean).");
		else batchLines.push("- Return ONLY a valid JSON array of strings (`string[]`) with the EXACT same length and order as `paragraphs`.");
		batchLines.push("- Do NOT wrap the JSON in markdown fences or add any explanation before or after the JSON.", "- INLINE STYLE TAGS: Some paragraphs contain XML-like inline style spans `<g id=\"1\">...</g><g id=\"2\">...</g>`.", "  * Translate the full sentence naturally so grammar flows well in the target language.", "  * Preserve EVERY `<g id=\"k\">...</g>` tag with its exact numeric `id` attribute around the corresponding translated text span.", "  * Do NOT invent new `<g>` tags, do NOT drop existing `<g>` ids, and do NOT nest `<g>` tags inside each other.");
		sections.push(batchLines.join("\n"));
	} else {
		const textLines = [
			"## Output Format (Text Mode)",
			"- Return ONLY the translated text.",
			"- Preserve headings, paragraphs, bullet/numbered lists, and Markdown tables if present in the source.",
			"- Do NOT add commentary, greetings, or explanations."
		];
		if (rules.expectsNotesToVerify) textLines.push("- NOTES TO VERIFY: After the clean translated text, ONLY IF there are facts or proper nouns not in the Glossary, statistics/records missing certifying organizations, or place names requiring verification per the rule documents, append a final block in this EXACT format:", "  ---NOTES TO VERIFY---", "  - <ghi chú 1>", "  - <ghi chú 2>", "- If there are no points to verify, do NOT print the `---NOTES TO VERIFY---` block at all.");
		sections.push(textLines.join("\n"));
	}
	return sections.join("\n\n");
}
function unwrapOuterCodeFence(text) {
	const trimmed = text.trim();
	const fenceMatch = trimmed.match(/^```(?:[a-zA-Z0-9_-]+)?\r?\n([\s\S]*?)\r?\n```$/);
	if (fenceMatch) return fenceMatch[1].trim();
	return trimmed;
}
function cleanNotesBlock(rawNotes) {
	const lines = unwrapOuterCodeFence(rawNotes).replace(/\r\n/g, "\n").split("\n");
	const notes = [];
	const seen = /* @__PURE__ */ new Set();
	for (const rawLine of lines) {
		const trimmed = rawLine.trim();
		if (!trimmed) continue;
		if (/^```/.test(trimmed)) continue;
		if (/^[-*_]{3,}$/.test(trimmed)) continue;
		const cleaned = trimmed.replace(/^(?:[-*•–—]+|\d+[.)])(?:\s+|$)/, "").trim();
		if (!cleaned) continue;
		if (seen.has(cleaned)) continue;
		seen.add(cleaned);
		notes.push(cleaned);
	}
	return notes;
}
const NOTES_HEADER_RE = /(?:^|\n)[ \t]*(?:---+[ \t]*NOTES[ \t]+TO[ \t]+VERIFY[ \t]*---+|\*{0,2}#{0,6}[ \t]*NOTES[ \t]+TO[ \t]+VERIFY[ \t]*:?[ \t]*\*{0,2}[ \t]*:?)[ \t]*(?:\n|$)/gi;
const INLINE_NOTES_HEADER_RE = /(?:^|\n)[ \t]*(?:\*{0,2}#{0,6}[ \t]*NOTES[ \t]+TO[ \t]+VERIFY[ \t]*:[ \t]*\*{0,2}|\*{0,2}#{0,6}[ \t]*NOTES[ \t]+TO[ \t]+VERIFY\*{0,2}[ \t]*:)[ \t]+(.+)$/i;
/**
* Extract an optional trailing `---NOTES TO VERIFY---` (or `NOTES TO VERIFY:`) block
* from raw LLM text output, stripping stray markdown fences and normalizing/deduplicating notes.
*/
function extractNotesToVerify(rawOutput) {
	const normalized = unwrapOuterCodeFence(rawOutput.replace(/\r\n/g, "\n"));
	if (!normalized) return {
		cleanText: "",
		notesToVerify: []
	};
	NOTES_HEADER_RE.lastIndex = 0;
	let lastMatch = null;
	let match = NOTES_HEADER_RE.exec(normalized);
	while (match !== null) {
		lastMatch = match;
		match = NOTES_HEADER_RE.exec(normalized);
	}
	if (lastMatch) {
		const before = normalized.slice(0, lastMatch.index);
		const after = normalized.slice(lastMatch.index + lastMatch[0].length);
		return {
			cleanText: unwrapOuterCodeFence(before.replace(/(?:\n[ \t]*[-*_]{3,}[ \t]*)+$/g, "").trim()),
			notesToVerify: cleanNotesBlock(after)
		};
	}
	const inlineMatch = normalized.match(INLINE_NOTES_HEADER_RE);
	if (inlineMatch && inlineMatch.index !== void 0) return {
		cleanText: unwrapOuterCodeFence(normalized.slice(0, inlineMatch.index).replace(/(?:\n[ \t]*[-*_]{3,}[ \t]*)+$/g, "").trim()),
		notesToVerify: cleanNotesBlock(inlineMatch[1])
	};
	return {
		cleanText: normalized,
		notesToVerify: []
	};
}
/**
* Translate plain text or Markdown using the given `LlmTextRunner`, extract any
* `NOTES TO VERIFY` items, and run deterministic post-translation compliance checks.
*/
async function translatePlainText(llm, text, rules, signal) {
	if (signal?.aborted) throw createAbortError();
	if (!text.trim()) return {
		translatedText: text,
		notesToVerify: [],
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
	const { cleanText, notesToVerify } = extractNotesToVerify(raw);
	return {
		translatedText: cleanText,
		notesToVerify,
		postCheck: postCheckTranslation(text, cleanText, rules)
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
function normalizeNotesList(rawNotes) {
	if (!Array.isArray(rawNotes)) return [];
	const cleaned = [];
	const seen = /* @__PURE__ */ new Set();
	for (const item of rawNotes) {
		if (typeof item !== "string") continue;
		const text = item.trim().replace(/^(?:[-*•–—]+|\d+[.)])\s+/, "").trim();
		if (!text || seen.has(text)) continue;
		seen.add(text);
		cleaned.push(text);
	}
	return cleaned;
}
function sanitizeBatchTranslations(rawTranslations, initialNotes) {
	const translations = [];
	const notesToVerify = [];
	const seenNotes = /* @__PURE__ */ new Set();
	const pushNote = (note) => {
		const trimmed = note.trim();
		if (!trimmed || seenNotes.has(trimmed)) return;
		seenNotes.add(trimmed);
		notesToVerify.push(trimmed);
	};
	for (const item of rawTranslations) {
		const extracted = extractNotesToVerify(item);
		translations.push(extracted.cleanText);
		for (const note of extracted.notesToVerify) pushNote(note);
	}
	for (const note of initialNotes) pushNote(note);
	return {
		translations,
		notesToVerify
	};
}
function parseBatchResponse(raw, expectedLength) {
	let cleaned = raw.trim();
	const fenceMatch = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
	if (fenceMatch) cleaned = fenceMatch[1].trim();
	const tryParse = (candidate) => {
		try {
			const parsed = JSON.parse(candidate);
			if (Array.isArray(parsed) && parsed.length === expectedLength && parsed.every((item) => typeof item === "string")) return sanitizeBatchTranslations(parsed, []);
			if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
				const obj = parsed;
				if (Array.isArray(obj.translations) && obj.translations.length === expectedLength && obj.translations.every((item) => typeof item === "string")) return sanitizeBatchTranslations(obj.translations, normalizeNotesList(obj.notesToVerify));
			}
		} catch {}
		return null;
	};
	const direct = tryParse(cleaned);
	if (direct) return direct;
	const firstBrace = cleaned.indexOf("{");
	const lastBrace = cleaned.lastIndexOf("}");
	const firstBracket = cleaned.indexOf("[");
	const lastBracket = cleaned.lastIndexOf("]");
	const candidates = [];
	const braceSlice = firstBrace !== -1 && lastBrace > firstBrace ? cleaned.slice(firstBrace, lastBrace + 1) : null;
	const bracketSlice = firstBracket !== -1 && lastBracket > firstBracket ? cleaned.slice(firstBracket, lastBracket + 1) : null;
	if (braceSlice && bracketSlice) if (firstBrace < firstBracket) candidates.push(braceSlice, bracketSlice);
	else candidates.push(bracketSlice, braceSlice);
	else if (braceSlice) candidates.push(braceSlice);
	else if (bracketSlice) candidates.push(bracketSlice);
	for (const candidate of candidates) {
		const parsed = tryParse(candidate);
		if (parsed) return parsed;
	}
	return null;
}
async function translateBatch(batch, systemPrompt, singleSystemPrompt, expectsNotesToVerify, llm, signal) {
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
	const parsedFirst = parseBatchResponse(rawFirst, batch.items.length);
	if (parsedFirst) return parsedFirst;
	const formatReminder = expectsNotesToVerify ? `Output ONLY a valid JSON object { "translations": string[${batch.items.length}], "notesToVerify": string[] } with no extra text.` : `Output ONLY a valid JSON array of length ${batch.items.length} with no extra text.`;
	const retryPrompt = [
		payload,
		"",
		`IMPORTANT: Your previous response did not parse as valid JSON with exactly ${batch.items.length} translated strings. ${formatReminder}`
	].join("\n");
	const rawRetry = await llm.generateText({
		system: systemPrompt,
		prompt: retryPrompt,
		temperature: .1,
		signal
	});
	if (signal?.aborted) throw createAbortError();
	const parsedRetry = parseBatchResponse(rawRetry, batch.items.length);
	if (parsedRetry) return parsedRetry;
	const translations = [];
	const notesToVerify = [];
	const seenNotes = /* @__PURE__ */ new Set();
	for (const item of batch.items) {
		if (signal?.aborted) throw createAbortError();
		const singlePrompt = item.hasInlineTags ? `Translate the following paragraph and preserve every <g id="k">...</g> inline style tag verbatim around the matching translated span:\n\n${item.promptText}` : item.promptText;
		const extracted = extractNotesToVerify(await llm.generateText({
			system: singleSystemPrompt,
			prompt: singlePrompt,
			temperature: .2,
			signal
		}));
		translations.push(extracted.cleanText);
		for (const note of extracted.notesToVerify) if (!seenNotes.has(note)) {
			seenNotes.add(note);
			notesToVerify.push(note);
		}
	}
	return {
		translations,
		notesToVerify
	};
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
			notesToVerify: [],
			postCheck: emptyCheck
		};
	}
	const batches = buildBatches(allParagraphs, Math.max(1, batchSize), Math.max(200, maxBatchChars));
	const batchSystemPrompt = buildTranslationSystemPrompt(rules, "docx_batch");
	const singleSystemPrompt = buildTranslationSystemPrompt(rules, "text");
	const translatedRawByIndex = new Array(allParagraphs.length);
	const notesByBatchIndex = new Array(batches.length);
	const workerCount = Math.min(Math.max(1, concurrency), batches.length);
	let nextBatchIdx = 0;
	const runWorker = async () => {
		while (nextBatchIdx < batches.length) {
			if (signal?.aborted) throw createAbortError();
			const currentIdx = nextBatchIdx;
			nextBatchIdx += 1;
			const batch = batches[currentIdx];
			const batchResult = await translateBatch(batch, batchSystemPrompt, singleSystemPrompt, rules.expectsNotesToVerify, llm, signal);
			for (let i = 0; i < batch.items.length; i += 1) translatedRawByIndex[batch.startIndex + i] = batchResult.translations[i];
			notesByBatchIndex[currentIdx] = batchResult.notesToVerify;
		}
	};
	await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
	if (signal?.aborted) throw createAbortError();
	const aggregatedNotes = [];
	const seenNotes = /* @__PURE__ */ new Set();
	for (const batchNotes of notesByBatchIndex) {
		if (!batchNotes) continue;
		for (const note of batchNotes) if (!seenNotes.has(note)) {
			seenNotes.add(note);
			aggregatedNotes.push(note);
		}
	}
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
		notesToVerify: aggregatedNotes,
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
function isMarkdownTableSeparator$1(line) {
	const trimmed = line.trim();
	if (!trimmed.includes("|")) return false;
	const cells = trimmed.replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
	return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}
function splitMarkdownTableRow$1(line) {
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
		if (trimmed.includes("|") && i + 1 < lines.length && isMarkdownTableSeparator$1(lines[i + 1])) {
			const rows = [splitMarkdownTableRow$1(trimmed)];
			i += 2;
			while (i < lines.length && lines[i].trim().includes("|")) {
				rows.push(splitMarkdownTableRow$1(lines[i]));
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
			if (!next || /^#{1,4}\s+/.test(next) || /^[-*+]\s+/.test(next) || /^\d+\.\s+/.test(next) || next.includes("|") && i + 1 < lines.length && isMarkdownTableSeparator$1(lines[i + 1])) break;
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
const MAX_DOCX_STEM_LENGTH = 64;
/**
* Truncate a sanitized filename stem to at most `maxLen` characters at a word
* boundary (`_` or `-`) so Vietnamese/English words are never chopped mid-word.
* Only falls back to a hard slice if a single word itself exceeds `maxLen`.
*/
function truncateStemAtWordBoundary(stem, maxLen) {
	if (stem.length <= maxLen) return stem;
	const head = stem.slice(0, maxLen);
	const nextChar = stem[maxLen];
	if (nextChar === "_" || nextChar === "-") return head.replace(/[._-]+$/g, "");
	const lastSep = Math.max(head.lastIndexOf("_"), head.lastIndexOf("-"));
	if (lastSep > 0) return head.slice(0, lastSep).replace(/[._-]+$/g, "");
	return head.replace(/[._-]+$/g, "");
}
/**
* Generate a safe `.docx` download filename suffixed with `_<langCode>.docx`.
* Truncates long stems at word boundaries (max ~64 chars) without cutting words in half.
*/
function suggestDocxFileName(baseName, targetLang) {
	const safeLang = targetLang.trim().toLowerCase().replace(/[^a-z0-9-]/g, "") || "translated";
	const stem = truncateStemAtWordBoundary((baseName ?? "").trim().replace(/^.*[\\/]/, "").replace(/\.docx?$/i, "").replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").replace(/\s+/g, "_").replace(/_+/g, "_").replace(/^[._-]+|[._-]+$/g, ""), MAX_DOCX_STEM_LENGTH) || "translation";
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
//#region src/ingest/ssrf.ts
const DEFAULT_MAX_BYTES = 15 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS$1 = 3e4;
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
	const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS$1;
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
//#region src/rules/lang.ts
/**
* Language code normalization, display names, and language-pair detection
* from rule document filenames, titles, and text samples.
*/
const DISPLAY_NAMES = {
	auto: "Tự động",
	vi: "Tiếng Việt",
	en: "Tiếng Anh",
	zh: "Tiếng Trung",
	ko: "Tiếng Hàn",
	ja: "Tiếng Nhật",
	ru: "Tiếng Nga",
	fr: "Tiếng Pháp",
	de: "Tiếng Đức",
	es: "Tiếng Tây Ban Nha",
	th: "Tiếng Thái"
};
/**
* Removes Vietnamese diacritics and normalizes whitespace/case for fuzzy matching.
*/
function foldAscii(input) {
	return input.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().trim();
}
const SINGLE_LANG_ALIASES = [
	{
		code: "auto",
		patterns: [
			"auto",
			"tu dong",
			"any",
			"detect",
			"tat ca",
			"all"
		]
	},
	{
		code: "vi",
		patterns: [
			"vi",
			"vn",
			"vie",
			"viet",
			"vietnamese",
			"tieng viet"
		]
	},
	{
		code: "en",
		patterns: [
			"en",
			"eng",
			"anh",
			"english",
			"tieng anh",
			"british english",
			"american english"
		]
	},
	{
		code: "zh",
		patterns: [
			"zh",
			"cn",
			"zho",
			"chi",
			"trung",
			"hoa",
			"chinese",
			"mandarin",
			"tieng trung",
			"tieng hoa",
			"trung quoc"
		]
	},
	{
		code: "ko",
		patterns: [
			"ko",
			"kr",
			"kor",
			"han",
			"korean",
			"tieng han",
			"han quoc"
		]
	},
	{
		code: "ja",
		patterns: [
			"ja",
			"jp",
			"jpn",
			"nhat",
			"japanese",
			"tieng nhat",
			"nhat ban"
		]
	},
	{
		code: "ru",
		patterns: [
			"ru",
			"rus",
			"nga",
			"russian",
			"tieng nga"
		]
	},
	{
		code: "fr",
		patterns: [
			"fr",
			"fra",
			"fre",
			"phap",
			"french",
			"tieng phap"
		]
	},
	{
		code: "de",
		patterns: [
			"de",
			"deu",
			"ger",
			"duc",
			"german",
			"tieng duc"
		]
	},
	{
		code: "es",
		patterns: [
			"es",
			"spa",
			"tay ban nha",
			"spanish",
			"tieng tay ban nha"
		]
	},
	{
		code: "th",
		patterns: [
			"th",
			"tha",
			"thai",
			"tieng thai",
			"thai lan"
		]
	}
];
const PAIR_TOKEN_TO_CODE = {
	vi: "vi",
	vn: "vi",
	viet: "vi",
	vietnamese: "vi",
	en: "en",
	eng: "en",
	anh: "en",
	english: "en",
	zh: "zh",
	cn: "zh",
	trung: "zh",
	hoa: "zh",
	chinese: "zh",
	ko: "ko",
	kr: "ko",
	han: "ko",
	korean: "ko",
	ja: "ja",
	jp: "ja",
	nhat: "ja",
	japanese: "ja",
	ru: "ru",
	nga: "ru",
	russian: "ru",
	fr: "fr",
	phap: "fr",
	french: "fr",
	de: "de",
	duc: "de",
	german: "de",
	es: "es",
	spanish: "es",
	th: "th",
	thai: "th"
};
/**
* Normalizes a language code, locale tag (e.g., `vi-VN`, `en-US`, `zh-CN`),
* Vietnamese/English language name (e.g., `"tiếng anh"`, `"trung"`, `"hàn"`),
* or pair shorthand (e.g., `"viet-anh"` -> `"en"` as target) into a canonical code.
*/
function normalizeLangCode(input) {
	const raw = input.trim();
	if (!raw) return "auto";
	const folded = foldAscii(raw);
	const localeMatch = folded.match(/^([a-z]{2,3})[-_]([a-z]{2,4})$/);
	if (localeMatch) {
		const first = localeMatch[1];
		const second = localeMatch[2];
		if (first === "vi" && second === "vn" || first === "en" && [
			"us",
			"gb",
			"uk",
			"au",
			"ca",
			"nz"
		].includes(second) || first === "zh" && [
			"cn",
			"tw",
			"hk",
			"sg",
			"hans",
			"hant"
		].includes(second) || first === "ko" && second === "kr" || first === "ja" && second === "jp" || first === "ru" && second === "ru" || first === "fr" && [
			"fr",
			"ca",
			"be",
			"ch"
		].includes(second) || first === "de" && [
			"de",
			"at",
			"ch"
		].includes(second) || first === "es" && [
			"es",
			"mx",
			"ar",
			"us"
		].includes(second) || first === "th" && second === "th") return first;
		const srcCode = PAIR_TOKEN_TO_CODE[first];
		const tgtCode = PAIR_TOKEN_TO_CODE[second];
		if (srcCode && tgtCode && srcCode !== tgtCode) return tgtCode;
	}
	const pairMatch = folded.match(/^([a-z]+)\s*(?:-|–|—|->|=>|to|sang)\s*([a-z]+)$/);
	if (pairMatch) {
		const srcCode = PAIR_TOKEN_TO_CODE[pairMatch[1]];
		const tgtCode = PAIR_TOKEN_TO_CODE[pairMatch[2]];
		if (srcCode && tgtCode && srcCode !== tgtCode) return tgtCode;
	}
	for (const entry of SINGLE_LANG_ALIASES) if (entry.patterns.includes(folded)) return entry.code;
	const stripped = folded.replace(/^tieng\s+/, "");
	for (const entry of SINGLE_LANG_ALIASES) if (entry.patterns.includes(stripped)) return entry.code;
	const isoMatch = folded.match(/^[a-z]{2,8}$/);
	if (isoMatch) return isoMatch[0];
	return folded.slice(0, 16) || "auto";
}
/**
* Returns the Vietnamese display name for a canonical language code.
*/
function getLangDisplayName(code) {
	const normalized = normalizeLangCode(code);
	return DISPLAY_NAMES[normalized] ?? normalized.toUpperCase();
}
const PAIR_TOKEN_PATTERN = Object.keys(PAIR_TOKEN_TO_CODE).sort((a, b) => b.length - a.length).join("|");
const EXPLICIT_PAIR_REGEX = new RegExp(`(?:^|[^a-z])(${PAIR_TOKEN_PATTERN})\\s*(?:-|–|—|->|=>|→|/|\\bto\\b|\\bsang\\b)\\s*(${PAIR_TOKEN_PATTERN})(?:$|[^a-z])`, "i");
const TIENG_PAIR_REGEX = new RegExp(`tieng\\s+(${PAIR_TOKEN_PATTERN})\\s*(?:-|–|—|->|=>|→|sang|to)\\s*(?:tieng\\s+)?(${PAIR_TOKEN_PATTERN})`, "i");
function extractPairFromCandidate(text) {
	const folded = foldAscii(text);
	if (!folded) return null;
	const tiengMatch = folded.match(TIENG_PAIR_REGEX);
	if (tiengMatch) {
		const src = PAIR_TOKEN_TO_CODE[tiengMatch[1]];
		const tgt = PAIR_TOKEN_TO_CODE[tiengMatch[2]];
		if (src && tgt && src !== tgt) return {
			sourceLang: src,
			targetLang: tgt
		};
	}
	const pairMatch = folded.match(EXPLICIT_PAIR_REGEX);
	if (pairMatch) {
		const src = PAIR_TOKEN_TO_CODE[pairMatch[1]];
		const tgt = PAIR_TOKEN_TO_CODE[pairMatch[2]];
		if (src && tgt && src !== tgt) return {
			sourceLang: src,
			targetLang: tgt
		};
	}
	return null;
}
/**
* Detects a `(sourceLang, targetLang)` pair from filename, document title,
* and an optional text sample. Defaults to `{ sourceLang: 'vi', targetLang: 'en' }`.
*/
function detectLanguagePairFromText(fileName, title, sampleText) {
	const candidates = [
		title ?? "",
		fileName,
		(sampleText ?? "").slice(0, 1e3)
	];
	for (const candidate of candidates) {
		const pair = extractPairFromCandidate(candidate);
		if (pair) return pair;
	}
	return {
		sourceLang: "vi",
		targetLang: "en"
	};
}

//#endregion
//#region src/rules/doc-parser.ts
var RuleDocParseError = class extends Error {
	code;
	constructor(code, message) {
		super(`${code}: ${message}`);
		this.name = "RuleDocParseError";
		this.code = code;
	}
};
const OLE2_MAGIC = [
	208,
	207,
	17,
	224
];
const ZIP_MAGIC_0 = 80;
const ZIP_MAGIC_1 = 75;
const KNOWN_MODES = new Set([
	"NEWS",
	"TRAVEL",
	"PR",
	"MARKETING",
	"LEGAL",
	"EXECUTIVE",
	"EDITORIAL",
	"SOCIAL",
	"TECHNICAL",
	"FORMAL",
	"CASUAL"
]);
const xmlParser = new XMLParser({
	preserveOrder: true,
	ignoreAttributes: false,
	attributeNamePrefix: "@_",
	trimValues: false,
	parseTagValue: false
});
function foldLower(text) {
	return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().trim();
}
function slugifyHeading(heading, index) {
	const base = foldLower(heading).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
	return base ? `sec-${index + 1}-${base}` : `sec-${index + 1}`;
}
function deriveTitleFromFileName(fileName) {
	const base = fileName.replace(/^.*[\\/]/, "");
	return base.replace(/\.(docx|md|markdown|txt)$/i, "").trim() || base || "Untitled Rule Document";
}
function inferFormatFromFileName(fileName) {
	const lower = fileName.toLowerCase();
	if (lower.endsWith(".docx")) return "docx";
	if (lower.endsWith(".md") || lower.endsWith(".markdown")) return "md";
	return "txt";
}
function hasOle2Magic(buffer) {
	if (buffer.length < 4) return false;
	return buffer[0] === OLE2_MAGIC[0] && buffer[1] === OLE2_MAGIC[1] && buffer[2] === OLE2_MAGIC[2] && buffer[3] === OLE2_MAGIC[3];
}
function hasZipMagic(buffer) {
	if (buffer.length < 4) return false;
	return buffer[0] === ZIP_MAGIC_0 && buffer[1] === ZIP_MAGIC_1;
}
function extractNodeText(nodes) {
	if (!Array.isArray(nodes)) return "";
	let out = "";
	for (const item of nodes) {
		if (!item || typeof item !== "object") continue;
		const node = item;
		if (node["#text"] !== void 0) {
			out += String(node["#text"]);
			continue;
		}
		if (node["w:tab"] !== void 0) {
			out += " ";
			continue;
		}
		if (node["w:br"] !== void 0 || node["w:cr"] !== void 0) {
			out += "\n";
			continue;
		}
		for (const key of Object.keys(node)) {
			if (key === ":@") continue;
			const val = node[key];
			if (Array.isArray(val)) out += extractNodeText(val);
		}
	}
	return out;
}
function getParagraphStyle(pChildren) {
	for (const child of pChildren) {
		const pPr = child["w:pPr"];
		if (!Array.isArray(pPr)) continue;
		for (const prop of pPr) if (prop["w:pStyle"] !== void 0) return prop[":@"]?.["@_w:val"] ?? "";
	}
	return "";
}
function hasParagraphNumPr(pChildren) {
	for (const child of pChildren) {
		const pPr = child["w:pPr"];
		if (!Array.isArray(pPr)) continue;
		for (const prop of pPr) if (prop["w:numPr"] !== void 0) return true;
	}
	return false;
}
function detectHeadingLevelFromStyle(style) {
	if (!style) return 0;
	const normalized = style.trim().toLowerCase();
	if (normalized === "title") return 1;
	const match = normalized.match(/^heading\s*([1-6])$/);
	if (match) return Number(match[1]);
	if (/^toc\s*heading$/.test(normalized)) return 2;
	return 0;
}
function detectNumberedHeadingLevel(text) {
	const trimmed = text.trim();
	if (!trimmed || trimmed.length > 110 || trimmed.includes("\n")) return 0;
	if (/[.!?;,]$/.test(trimmed)) return 0;
	if (/^\d{1,2}\.\s+\S+/.test(trimmed)) return 2;
	if (/^\d{1,2}\.\d{1,2}\s+\S+/.test(trimmed)) return 3;
	return 0;
}
function extractTableCellText(tcChildren) {
	const paragraphTexts = [];
	for (const child of tcChildren) if (Array.isArray(child["w:p"])) {
		const text = extractNodeText(child["w:p"]).replace(/\r\n?/g, "\n").split("\n").map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean).join("; ");
		if (text) paragraphTexts.push(text);
	}
	return paragraphTexts.join("; ").trim();
}
function extractDocxTable(tblChildren) {
	const rows = [];
	for (const child of tblChildren) {
		const tr = child["w:tr"];
		if (!Array.isArray(tr)) continue;
		const cells = [];
		for (const trChild of tr) {
			const tc = trChild["w:tc"];
			if (!Array.isArray(tc)) continue;
			cells.push(extractTableCellText(tc));
		}
		if (cells.length > 0 && cells.some((c) => c.length > 0)) rows.push(cells);
	}
	return rows;
}
function escapeMarkdownCell(cell) {
	return cell.replace(/\|/g, "\\|").replace(/\r?\n/g, "; ").replace(/\s+/g, " ").trim();
}
function formatMarkdownTable(rows) {
	if (rows.length === 0) return "";
	const colCount = rows.reduce((max, row) => Math.max(max, row.length), 0);
	if (colCount === 0) return "";
	const padRow = (row) => {
		const padded = row.map(escapeMarkdownCell);
		while (padded.length < colCount) padded.push("");
		return padded;
	};
	const header = padRow(rows[0]);
	const separator = Array.from({ length: colCount }, () => "---");
	const lines = [`| ${header.join(" | ")} |`, `| ${separator.join(" | ")} |`];
	for (let i = 1; i < rows.length; i++) lines.push(`| ${padRow(rows[i]).join(" | ")} |`);
	return lines.join("\n");
}
function extractBlocksFromDocxXml(xml) {
	const parsed = xmlParser.parse(xml);
	if (!Array.isArray(parsed)) throw new RuleDocParseError("INVALID_DOCX", "Failed to parse word/document.xml.");
	const bodyChildren = ((parsed.find((n) => Array.isArray(n["w:document"]))?.["w:document"])?.find((n) => Array.isArray(n["w:body"])))?.["w:body"];
	if (!Array.isArray(bodyChildren)) throw new RuleDocParseError("INVALID_DOCX", "Missing <w:body> element in word/document.xml.");
	let hasExplicitHeadings = false;
	for (const child of bodyChildren) if (Array.isArray(child["w:p"])) {
		if (detectHeadingLevelFromStyle(getParagraphStyle(child["w:p"])) > 0) {
			hasExplicitHeadings = true;
			break;
		}
	}
	const blocks = [];
	for (const child of bodyChildren) if (Array.isArray(child["w:p"])) {
		const pNodes = child["w:p"];
		const style = getParagraphStyle(pNodes);
		const trimmed = extractNodeText(pNodes).replace(/\r\n?/g, "\n").trim();
		if (!trimmed) continue;
		let headingLevel = detectHeadingLevelFromStyle(style);
		if (headingLevel === 0 && !hasExplicitHeadings) headingLevel = detectNumberedHeadingLevel(trimmed);
		if (headingLevel > 0) blocks.push({
			kind: "heading",
			level: Math.min(4, Math.max(1, headingLevel)),
			text: trimmed.replace(/\s+/g, " ")
		});
		else if ((hasParagraphNumPr(pNodes) || /list/i.test(style) || /^[-*•]\s+/.test(trimmed)) && !/^[-*]\s+/.test(trimmed) && !/^\d+[.)]\s+/.test(trimmed)) blocks.push({
			kind: "paragraph",
			text: `- ${trimmed.replace(/^•\s*/, "")}`
		});
		else blocks.push({
			kind: "paragraph",
			text: trimmed
		});
	} else if (Array.isArray(child["w:tbl"])) {
		const rows = extractDocxTable(child["w:tbl"]);
		if (rows.length > 0) blocks.push({
			kind: "table",
			rows
		});
	}
	return blocks;
}
function splitMarkdownTableRow(line) {
	const inner = line.trim().replace(/^\|/, "").replace(/\|$/, "");
	const cells = [];
	let current = "";
	for (let i = 0; i < inner.length; i++) if (inner[i] === "\\" && inner[i + 1] === "|") {
		current += "|";
		i++;
	} else if (inner[i] === "|") {
		cells.push(current.trim());
		current = "";
	} else current += inner[i];
	cells.push(current.trim());
	return cells;
}
function isMarkdownTableSeparator(line) {
	const trimmed = line.trim();
	if (!trimmed.includes("|") || !trimmed.includes("-")) return false;
	const cells = splitMarkdownTableRow(trimmed);
	return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c.replace(/\s+/g, "")));
}
function extractBlocksFromMarkdown(text) {
	const lines = text.replace(/\r\n?/g, "\n").split("\n");
	const blocks = [];
	let paragraphBuf = [];
	const flushParagraph = () => {
		const joined = paragraphBuf.join("\n").trim();
		if (joined) blocks.push({
			kind: "paragraph",
			text: joined
		});
		paragraphBuf = [];
	};
	let i = 0;
	while (i < lines.length) {
		const line = lines[i];
		const trimmed = line.trim();
		const headingMatch = trimmed.match(/^(#{1,6})\s+(.+?)\s*#*$/);
		if (headingMatch) {
			flushParagraph();
			blocks.push({
				kind: "heading",
				level: headingMatch[1].length,
				text: headingMatch[2].trim()
			});
			i++;
			continue;
		}
		if (trimmed.includes("|") && i + 1 < lines.length && isMarkdownTableSeparator(lines[i + 1])) {
			flushParagraph();
			const rows = [splitMarkdownTableRow(trimmed)];
			i += 2;
			while (i < lines.length) {
				const rowLine = lines[i].trim();
				if (!rowLine || !rowLine.includes("|")) break;
				rows.push(splitMarkdownTableRow(rowLine));
				i++;
			}
			if (rows.length > 0) blocks.push({
				kind: "table",
				rows
			});
			continue;
		}
		if (!trimmed) {
			flushParagraph();
			i++;
			continue;
		}
		paragraphBuf.push(line);
		i++;
	}
	flushParagraph();
	return blocks;
}
function classifySectionKind(heading, tablesCount, tableRowsCount) {
	const h = foldLower(heading);
	if (/\bprompt\b/.test(h) || h.includes("system prompt") || h.includes("muc 11") || /^11\./.test(h)) return "prompt";
	if (h.includes("glossary") || h.includes("thuat ngu") || h.includes("ten thuong hieu") || h.includes("bang tu")) return "glossary";
	if (!(tablesCount >= 3 && tableRowsCount >= 30) && (h.includes("nhay cam") || h.includes("chu quyen") || h.includes("chinh tri") || h.includes("ton giao") || h.includes("sensitive") || h.includes("sovereignty"))) return "sensitive";
	if (tablesCount >= 2 && tableRowsCount >= 12) return "glossary";
	if (h.includes("cach dung") || h.includes("chuan") || h.includes("che do") || h.includes("quy uoc") || h.includes("chinh ta") || h.includes("dinh dang") || h.includes("van phong") || h.includes("dia gioi") || h.includes("loi thuong gap") || h.includes("checklist") || h.includes("style") || h.includes("format") || h.includes("rule")) return "core";
	return "general";
}
function detectModesFromBlocks(blocks, rawMarkdown) {
	const found = /* @__PURE__ */ new Set();
	const addIfKnown = (token) => {
		const upper = token.trim().toUpperCase();
		if (KNOWN_MODES.has(upper)) found.add(upper);
	};
	for (const block of blocks) if (block.kind === "heading") {
		const modeHeading = block.text.match(/(?:chế\s+độ|mode)\s*[:=]?\s*([A-Z][A-Z0-9_-]{1,14})\b/i);
		if (modeHeading && modeHeading[1] === modeHeading[1].toUpperCase()) addIfKnown(modeHeading[1]);
		for (const word of block.text.match(/\b[A-Z]{2,15}\b/g) ?? []) addIfKnown(word);
	} else if (block.kind === "table" && block.rows.length > 0) {
		const headerRow = block.rows[0];
		for (const cell of headerRow) {
			const parenMatch = cell.trim().match(/^([A-Z]{2,15})\s*\([^)]+\)$/);
			if (parenMatch) addIfKnown(parenMatch[1]);
			const writeMatch = cell.trim().match(/(?:cách viết|mode)\s+([A-Z]{2,15})\b/i);
			if (writeMatch && writeMatch[1] === writeMatch[1].toUpperCase()) addIfKnown(writeMatch[1]);
		}
	}
	for (const match of rawMarkdown.matchAll(/\bMODE\s*[:=]\s*([A-Z][A-Z0-9_|/\s,-]{1,60})/g)) {
		const tokens = match[1].match(/\b[A-Z]{2,15}\b/g) ?? [];
		for (const token of tokens) addIfKnown(token);
	}
	return Array.from(found);
}
function indexTableRows(rows, sectionHeading) {
	if (rows.length < 2) return [];
	const header = rows[0].map((c) => foldLower(c));
	const colCount = header.length;
	const c0 = header[0] ?? "";
	const c1 = header[1] ?? "";
	const c2 = header[2] ?? "";
	const c3 = header[3] ?? "";
	if (!c0 || c0 === "#" || c0 === "stt" || c1 === "khuon cau" || c1.includes("quy chuan") && c2.includes("vi du") || c1.includes("glossary hien tai") && c2.includes("profile")) return [];
	const results = [];
	const pushRow = (source, target, opts) => {
		const cleanSource = source.trim();
		const cleanTarget = target.trim();
		if (!cleanSource) return;
		const cleanAvoid = opts?.avoid?.trim() || void 0;
		const cleanNote = opts?.note?.trim() || void 0;
		const keepOriginal = opts?.keepOriginal ?? (cleanTarget.length > 0 && cleanSource.toLowerCase() === cleanTarget.toLowerCase());
		results.push({
			source: cleanSource,
			target: cleanTarget,
			...cleanAvoid ? { avoid: cleanAvoid } : {},
			...cleanNote ? { note: cleanNote } : {},
			sectionHeading,
			keepOriginal
		});
	};
	if (colCount >= 4 && (c2.includes("news") || c3.includes("travel") || c0.includes("diem den"))) {
		for (let i = 1; i < rows.length; i++) {
			const r = rows[i];
			const src = (r[0] ?? "").trim();
			const province = (r[1] ?? "").trim();
			const news = (r[2] ?? "").trim();
			const travel = (r[3] ?? "").trim();
			if (!src || !news && !travel) continue;
			pushRow(src, news && travel ? `NEWS: ${news} / TRAVEL: ${travel}` : news || travel, {
				note: province || void 0,
				keepOriginal: false
			});
		}
		return results;
	}
	if (colCount >= 3 && (c1.includes("bat buoc") || c1.includes("nen dung")) && (c2.includes("khong dung") || c2.includes("tranh"))) {
		for (let i = 1; i < rows.length; i++) {
			const r = rows[i];
			pushRow(r[0] ?? "", r[1] ?? "", { avoid: r[2] });
		}
		return results;
	}
	if (colCount >= 3 && (c1.includes("khong dung") || c1.includes("tranh") || c1.includes("dich sat")) && (c2.includes("nen") || c2.includes("thay bang") || c2.includes("ban dia hoa"))) {
		for (let i = 1; i < rows.length; i++) {
			const r = rows[i];
			pushRow(r[0] ?? "", r[2] ?? "", {
				avoid: r[1],
				keepOriginal: false
			});
		}
		return results;
	}
	if (colCount === 2 && (c0.includes("khong dung") || c0.includes("tranh")) && (c1.includes("thay bang") || c1.includes("nen dung"))) {
		for (let i = 1; i < rows.length; i++) {
			const r = rows[i];
			const bad = (r[0] ?? "").trim();
			const good = (r[1] ?? "").trim();
			if (!bad) continue;
			pushRow(bad, good, {
				avoid: bad,
				keepOriginal: false
			});
		}
		return results;
	}
	if ((c0.includes("ten tieng anh chinh thuc") || c0.includes("ten chinh thuc")) && (c1.includes("loai hinh") || c1.includes("ghi chu") || c1.includes("mo ta"))) {
		for (let i = 1; i < rows.length; i++) {
			const r = rows[i];
			const name$1 = (r[0] ?? "").trim();
			if (!name$1) continue;
			pushRow(name$1, name$1, {
				note: [r[1], r[2]].map((v) => (v ?? "").trim()).filter(Boolean).join(" — ") || void 0,
				keepOriginal: true
			});
		}
		return results;
	}
	if (colCount >= 3 && (c0.includes("tieng viet") || c0.includes("ban goc") || c0.includes("source") || c0.includes("thuat ngu"))) {
		for (let i = 1; i < rows.length; i++) {
			const r = rows[i];
			const note = (r[2] ?? "").trim();
			pushRow(r[0] ?? "", r[1] ?? "", { note: note || void 0 });
		}
		return results;
	}
	if (colCount === 2) {
		for (let i = 1; i < rows.length; i++) {
			const r = rows[i];
			pushRow(r[0] ?? "", r[1] ?? "");
		}
		return results;
	}
	return results;
}
function deduplicateTerms(terms) {
	const seen = /* @__PURE__ */ new Set();
	const unique = [];
	for (const row of terms) {
		const key = `${row.source.toLowerCase()}|${row.target.toLowerCase()}|${(row.avoid ?? "").toLowerCase()}`;
		if (seen.has(key)) continue;
		seen.add(key);
		unique.push(row);
	}
	return unique;
}
function renderBlockToMarkdown(block) {
	switch (block.kind) {
		case "heading": return `${"#".repeat(Math.min(6, Math.max(1, block.level)))} ${block.text}`;
		case "paragraph": return block.text;
		case "table": return formatMarkdownTable(block.rows);
	}
}
function buildRuleDocumentFromBlocks(blocks, rawMarkdownOverride, meta, defaultFormat) {
	const rawMarkdown = rawMarkdownOverride !== null ? rawMarkdownOverride : blocks.map(renderBlockToMarkdown).filter(Boolean).join("\n\n");
	const hasH2 = blocks.some((b) => b.kind === "heading" && b.level === 2);
	const hasH1 = blocks.some((b) => b.kind === "heading" && b.level === 1);
	const splitLevel = hasH2 ? 2 : hasH1 ? 1 : 0;
	const firstH1 = blocks.find((b) => b.kind === "heading" && b.level === 1);
	const resolvedTitle = meta.title?.trim() || (firstH1 && firstH1.kind === "heading" ? firstH1.text : "") || deriveTitleFromFileName(meta.fileName);
	const detectedPair = detectLanguagePairFromText(meta.fileName, resolvedTitle, rawMarkdown.slice(0, 1200));
	const sourceLang = meta.sourceLang ? normalizeLangCode(meta.sourceLang) : detectedPair.sourceLang;
	const targetLang = meta.targetLang ? normalizeLangCode(meta.targetLang) : detectedPair.targetLang;
	const buckets = [];
	let current = null;
	if (splitLevel === 0) {
		current = {
			heading: resolvedTitle,
			level: 0,
			blocks: [],
			tables: []
		};
		buckets.push(current);
	}
	for (const block of blocks) {
		if (splitLevel > 0 && block.kind === "heading" && block.level === splitLevel) {
			current = {
				heading: block.text,
				level: block.level,
				blocks: [block],
				tables: []
			};
			buckets.push(current);
			continue;
		}
		if (!current) {
			if (block.kind === "heading" && block.level === 1 && splitLevel === 2) continue;
			current = {
				heading: resolvedTitle,
				level: 1,
				blocks: [],
				tables: []
			};
			buckets.push(current);
		}
		current.blocks.push(block);
		if (block.kind === "table") current.tables.push({ rows: block.rows });
	}
	if (buckets.length === 0) buckets.push({
		heading: resolvedTitle,
		level: 0,
		blocks: [],
		tables: []
	});
	const sections = [];
	const allIndexedTerms = [];
	let totalTablesCount = 0;
	let totalTableRowsCount = 0;
	for (let idx = 0; idx < buckets.length; idx++) {
		const bucket = buckets[idx];
		const sectionMarkdown = bucket.blocks.map(renderBlockToMarkdown).filter(Boolean).join("\n\n");
		const tablesCount = bucket.tables.length;
		const tableRowsCount = bucket.tables.reduce((sum, t) => sum + Math.max(0, t.rows.length - 1), 0);
		totalTablesCount += tablesCount;
		totalTableRowsCount += tableRowsCount;
		const kind = classifySectionKind(bucket.heading, tablesCount, tableRowsCount);
		sections.push({
			id: slugifyHeading(bucket.heading, idx),
			heading: bucket.heading,
			level: bucket.level,
			markdown: sectionMarkdown,
			chars: sectionMarkdown.length,
			tablesCount,
			tableRowsCount,
			kind
		});
		for (const table of bucket.tables) {
			const indexed = indexTableRows(table.rows, bucket.heading);
			allIndexedTerms.push(...indexed);
		}
	}
	const indexedTerms = deduplicateTerms(allIndexedTerms);
	const detectedModes = detectModesFromBlocks(blocks, rawMarkdown);
	const doc = {
		id: meta.id?.trim() || `doc-${randomUUID()}`,
		title: resolvedTitle,
		fileName: meta.fileName.trim() || "rule-document.md",
		sourceLang,
		targetLang,
		role: meta.role ?? "rule",
		format: meta.format ?? defaultFormat,
		...meta.sourceUrl?.trim() ? { sourceUrl: meta.sourceUrl.trim() } : {},
		enabled: meta.enabled ?? true,
		rawMarkdown,
		sections,
		indexedTerms,
		detectedModes,
		totalChars: rawMarkdown.length,
		sectionsCount: sections.length,
		tablesCount: totalTablesCount,
		tableRowsCount: totalTableRowsCount,
		updatedBy: meta.actorEmail.trim() || "system",
		updatedAt: (/* @__PURE__ */ new Date()).toISOString()
	};
	return RuleDocumentSchema.parse(doc);
}
/**
* Parses a `.docx` rule document buffer using pure Node.js (`fflate` + `fast-xml-parser`),
* preserving headings, paragraphs, lists, and all tables as Markdown, classifying sections,
* detecting writing modes, and indexing glossary terms.
*/
function parseDocxRuleDocument(buffer, meta) {
	if (hasOle2Magic(buffer)) throw new RuleDocParseError("LEGACY_DOC_UNSUPPORTED", "Legacy binary .doc (OLE2) files are not supported. Please convert to .docx.");
	if (!hasZipMagic(buffer)) throw new RuleDocParseError("INVALID_DOCX", "Input buffer is not a valid ZIP/DOCX archive.");
	let files;
	try {
		files = unzipSync(buffer);
	} catch (err) {
		throw new RuleDocParseError("INVALID_DOCX", `Failed to decompress DOCX archive: ${err instanceof Error ? err.message : String(err)}`);
	}
	const documentXmlBytes = files["word/document.xml"];
	if (!documentXmlBytes || documentXmlBytes.length === 0) throw new RuleDocParseError("INVALID_DOCX", "Archive is missing word/document.xml.");
	return buildRuleDocumentFromBlocks(extractBlocksFromDocxXml(new TextDecoder("utf-8").decode(documentXmlBytes)), null, meta, "docx");
}
/**
* Parses a `.md` or `.txt` rule document, preserving the original text as `rawMarkdown`,
* splitting sections by Markdown headings, extracting tables, detecting writing modes,
* and indexing glossary terms.
*/
function parseTextRuleDocument(text, meta) {
	const normalizedText = text.replace(/\r\n?/g, "\n");
	const blocks = extractBlocksFromMarkdown(normalizedText);
	const inferredFormat = inferFormatFromFileName(meta.fileName);
	return buildRuleDocumentFromBlocks(blocks, normalizedText, meta, inferredFormat === "docx" ? "md" : inferredFormat);
}

//#endregion
//#region src/rules/assembler.ts
const DEFAULT_MAX_CONTEXT_CHARS = 45e3;
/**
* Extracts searchable candidate phrases from a glossary term, including
* the base phrase without parenthetical annotations and the parenthetical text itself.
* Example: `"Thị trấn Hoàng Hôn (Sunset Town)"` -> `["thị trấn hoàng hôn (sunset town)", "thị trấn hoàng hôn", "sunset town"]`.
*/
function extractSearchCandidates(term) {
	const trimmed = term.trim();
	if (!trimmed) return [];
	const candidates = /* @__PURE__ */ new Set();
	const lower = trimmed.toLowerCase();
	if (lower.length >= 2) candidates.add(lower);
	const withoutParens = lower.replace(/\s*\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
	if (withoutParens.length >= 2) candidates.add(withoutParens);
	for (const match of lower.matchAll(/\(([^)]+)\)/g)) {
		const inner = match[1].trim();
		if (inner.length >= 3) candidates.add(inner);
	}
	if (withoutParens.includes(" / ")) for (const part of withoutParens.split(" / ")) {
		const clean = part.trim();
		if (clean.length >= 2) candidates.add(clean);
	}
	return Array.from(candidates);
}
function isWordChar(ch) {
	if (!ch) return false;
	return /[\p{L}\p{N}]/u.test(ch);
}
/**
* Checks whether a candidate phrase occurs in `haystackLower` with clean word boundaries
* so short phrases do not spuriously match substrings inside unrelated words.
*/
function matchesPhraseInText(haystackLower, phraseLower) {
	let idx = haystackLower.indexOf(phraseLower);
	while (idx !== -1) {
		const before = idx > 0 ? haystackLower[idx - 1] : void 0;
		const after = idx + phraseLower.length < haystackLower.length ? haystackLower[idx + phraseLower.length] : void 0;
		if (!isWordChar(before) && !isWordChar(after)) return true;
		idx = haystackLower.indexOf(phraseLower, idx + 1);
	}
	return false;
}
function findMatchedTerms(docs, sourceText) {
	const text = sourceText?.trim();
	if (!text) return [];
	const haystackLower = text.toLowerCase();
	const matched = [];
	const seen = /* @__PURE__ */ new Set();
	for (const doc of docs) for (const row of doc.indexedTerms) {
		const key = `${row.source.toLowerCase()}|${row.target.toLowerCase()}`;
		if (seen.has(key)) continue;
		const candidates = extractSearchCandidates(row.source);
		if (row.keepOriginal && row.target && row.target !== row.source) candidates.push(...extractSearchCandidates(row.target));
		if (candidates.some((c) => matchesPhraseInText(haystackLower, c))) {
			seen.add(key);
			matched.push(row);
		}
	}
	return matched;
}
function collectAvoidTerms(docs) {
	const avoidTerms = [];
	const seen = /* @__PURE__ */ new Set();
	for (const doc of docs) for (const row of doc.indexedTerms) {
		const avoid = row.avoid?.trim();
		if (!avoid) continue;
		const key = avoid.toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);
		avoidTerms.push({
			term: avoid,
			...row.target.trim() ? { replacement: row.target.trim() } : {},
			sectionHeading: row.sectionHeading
		});
	}
	return avoidTerms;
}
function formatPriorityGlossaryMarkdown(matchedTerms) {
	if (matchedTerms.length === 0) return "";
	const lines = [
		"## BẢNG THUẬT NGỮ ƯU TIÊN (KHỚP TRỰC TIẾP VỚI VĂN BẢN CẦN DỊCH)",
		"| Nguồn | Bắt buộc dùng | Tránh dùng | Ghi chú |",
		"| --- | --- | --- | --- |"
	];
	for (const term of matchedTerms) {
		const esc = (v) => (v ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, "; ").trim();
		lines.push(`| ${esc(term.source)} | ${esc(term.target)} | ${esc(term.avoid)} | ${esc(term.note)} |`);
	}
	return lines.join("\n");
}
function formatDocHeader(doc) {
	return `=== ${doc.role === "rule" ? "TÀI LIỆU QUY TẮC" : "TÀI LIỆU THAM CHIẾU"}: ${doc.title} (${doc.fileName}) ===`;
}
function toAppliedRef(doc) {
	return {
		id: doc.id,
		title: doc.title,
		fileName: doc.fileName,
		role: doc.role,
		sourceLang: doc.sourceLang,
		targetLang: doc.targetLang,
		detectedModes: [...doc.detectedModes]
	};
}
/**
* Assembles the active rule documents for a translation request into a structured
* `AssembledRuleContext`. Preserves full verbatim Markdown when within `maxChars`;
* otherwise guarantees 100% verbatim retention of `prompt`, `core`, `sensitive`,
* and `general` sections from `rule` documents plus all `matchedTerms` matching
* `sourceText`, then fills remaining budget with additional glossary and reference content.
*/
function assembleRuleContext(docs, opts) {
	const targetLang = normalizeLangCode(opts.targetLang);
	const sourceLang = opts.sourceLang ? normalizeLangCode(opts.sourceLang) : "auto";
	const targetLangName = getLangDisplayName(targetLang);
	const requestedMode = opts.mode?.trim() ? opts.mode.trim().toUpperCase() : void 0;
	const maxChars = Math.max(1e3, opts.maxChars ?? DEFAULT_MAX_CONTEXT_CHARS);
	const sorted = [...docs.filter((doc) => {
		if (!doc.enabled) return false;
		if (normalizeLangCode(doc.targetLang) !== targetLang) return false;
		const docSource = normalizeLangCode(doc.sourceLang);
		if (sourceLang !== "auto" && docSource !== "auto" && docSource !== sourceLang) return false;
		return true;
	})].sort((a, b) => {
		if (a.role === b.role) return 0;
		return a.role === "rule" ? -1 : 1;
	});
	if (sorted.length === 0) return {
		sourceLang,
		targetLang,
		targetLangName,
		...requestedMode ? { requestedMode } : {},
		hasRuleDocs: false,
		appliedDocs: [],
		systemInstructions: "",
		matchedTerms: [],
		avoidTerms: [],
		expectsNotesToVerify: false
	};
	const ruleDocs = sorted.filter((d) => d.role === "rule");
	const refDocs = sorted.filter((d) => d.role === "reference");
	const matchedTerms = findMatchedTerms(sorted, opts.sourceText);
	const avoidTerms = collectAvoidTerms(sorted);
	const expectsNotesToVerify = ruleDocs.some((doc) => /NOTES\s+TO\s+VERIFY/i.test(doc.rawMarkdown));
	const totalRawChars = sorted.reduce((sum, doc) => sum + doc.totalChars, 0);
	const modeHeader = requestedMode ? `[CHẾ ĐỘ DỊCH ĐƯỢC CHỌN: ${requestedMode}]\n\n` : "";
	let systemInstructions = "";
	if (totalRawChars <= maxChars) systemInstructions = `${modeHeader}${sorted.map((doc) => {
		const refNote = doc.role === "reference" ? "\n[Lưu ý: Đây là tài liệu tham chiếu giọng văn/phong cách, mức độ ưu tiên thấp hơn Tài liệu Quy tắc.]\n" : "\n";
		return `${formatDocHeader(doc)}${refNote}${doc.rawMarkdown}`;
	}).join("\n\n")}`.trim();
	else {
		const essentialParts = [];
		const glossarySections = [];
		if (modeHeader) essentialParts.push(modeHeader.trim());
		for (const doc of ruleDocs) {
			const essentialSections = doc.sections.filter((s) => s.kind !== "glossary");
			const docGlossarySections = doc.sections.filter((s) => s.kind === "glossary");
			for (const gs of docGlossarySections) glossarySections.push({
				doc,
				section: gs
			});
			if (essentialSections.length > 0) {
				const body = essentialSections.map((s) => s.markdown).join("\n\n");
				essentialParts.push(`${formatDocHeader(doc)}\n${body}`);
			}
		}
		if (matchedTerms.length > 0) essentialParts.push(formatPriorityGlossaryMarkdown(matchedTerms));
		let assembled = essentialParts.join("\n\n");
		for (const { section } of glossarySections) {
			const remaining = maxChars - assembled.length - 2;
			if (remaining <= 100) break;
			if (section.markdown.length <= remaining) assembled += `\n\n${section.markdown}`;
			else {
				const slice = section.markdown.slice(0, remaining - 40);
				const lastNewline = slice.lastIndexOf("\n");
				const cleanSlice = lastNewline > 80 ? slice.slice(0, lastNewline) : slice;
				assembled += `\n\n${cleanSlice}\n\n[... phần còn lại của bảng thuật ngữ đã được rút gọn theo ngân sách ngữ cảnh ...]`;
				break;
			}
		}
		for (const doc of refDocs) {
			const remaining = maxChars - assembled.length - 2;
			if (remaining <= 200) break;
			const header = `${formatDocHeader(doc)}\n[Lưu ý: Tài liệu tham chiếu giọng văn, ưu tiên thấp hơn Tài liệu Quy tắc.]\n`;
			const availForBody = remaining - header.length;
			if (availForBody <= 80) break;
			if (doc.rawMarkdown.length <= availForBody) assembled += `\n\n${header}${doc.rawMarkdown}`;
			else {
				const slice = doc.rawMarkdown.slice(0, availForBody - 40);
				const lastNewline = slice.lastIndexOf("\n");
				const cleanSlice = lastNewline > 60 ? slice.slice(0, lastNewline) : slice;
				assembled += `\n\n${header}${cleanSlice}\n\n[... trích đoạn tài liệu tham chiếu ...]`;
				break;
			}
		}
		systemInstructions = assembled.trim();
	}
	return {
		sourceLang,
		targetLang,
		targetLangName,
		...requestedMode ? { requestedMode } : {},
		hasRuleDocs: true,
		appliedDocs: sorted.map(toAppliedRef),
		systemInstructions,
		matchedTerms,
		avoidTerms,
		expectsNotesToVerify
	};
}

//#endregion
//#region src/api/routes.ts
const TRANSLATION_ROUTE_PATHS = [
	API_ROUTES.RULE_DOCS,
	API_ROUTES.RULE_DOCS_DETAIL,
	API_ROUTES.RULE_DOCS_UPLOAD,
	API_ROUTES.RULE_DOCS_TOGGLE,
	API_ROUTES.RULE_DOCS_DELETE,
	API_ROUTES.EXPORT_DOCX,
	API_ROUTES.DOWNLOAD
];
const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const toggleRuleDocSchema = z.object({
	id: z.string().trim().min(1, "Thiếu mã tài liệu cần bật/tắt."),
	enabled: z.boolean()
});
const deleteRuleDocSchema = z.object({ id: z.string().trim().min(1, "Thiếu mã tài liệu cần xóa.") });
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
function isLegacyDocFileName(fileName) {
	if (!fileName) return false;
	return /\.doc$/i.test(fileName.trim());
}
function isTextFileName(fileName) {
	if (!fileName) return false;
	return /\.(md|markdown|txt)$/i.test(fileName.trim());
}
function inferTextFormat(fileName) {
	if (fileName && /\.txt$/i.test(fileName.trim())) return "txt";
	return "md";
}
function mapUploadErrorToResponse(err) {
	if (err instanceof RuleDocParseError) {
		if (err.code === "LEGACY_DOC_UNSUPPORTED") return jsonResponse({
			ok: false,
			errorCode: err.code,
			error: "Định dạng .doc cũ không được hỗ trợ nạp vào Kho quy tắc.",
			recoveryHint: "Hãy mở tệp bằng Microsoft Word hoặc Google Docs, lưu lại dưới dạng .docx (Word Document) rồi tải lên lại."
		}, 422);
		return jsonResponse({
			ok: false,
			errorCode: err.code,
			error: "Tệp .docx không hợp lệ hoặc bị hỏng cấu trúc ZIP/OOXML.",
			recoveryHint: "Hãy kiểm tra tệp có mở bình thường trong Microsoft Word hay không, sau đó lưu lại thành tệp .docx chuẩn rồi thử lại."
		}, 422);
	}
	if (err instanceof IngestError) {
		const isClientInput = err.code === "URL_NOT_ALLOWED" || err.code === "GDOCS_INVALID_URL" || err.code === "DOCUMENT_TOO_LARGE";
		return jsonResponse({
			ok: false,
			errorCode: err.code,
			error: err.message,
			...err.recoveryHint ? { recoveryHint: err.recoveryHint } : {}
		}, isClientInput ? 400 : 422);
	}
	if (err instanceof Error && err.message.startsWith("FIRESTORE_DOC_TOO_LARGE:")) return jsonResponse({
		ok: false,
		errorCode: "DOCUMENT_TOO_LARGE",
		error: "Tài liệu quy tắc sau khi trích xuất vượt quá giới hạn lưu trữ.",
		recoveryHint: "Hãy chia nhỏ tài liệu quy tắc thành nhiều tệp gọn hơn rồi tải lên."
	}, 422);
	return jsonResponse({
		ok: false,
		errorCode: "RULE_DOC_UPLOAD_FAILED",
		error: err instanceof Error ? err.message : String(err),
		recoveryHint: "Vui lòng kiểm tra lại định dạng tệp (.docx, .md, .txt) hoặc liên kết Google Docs công khai rồi thử lại."
	}, 422);
}
/**
* Creates the 7 exact-path HTTP route definitions for `@sungroup/gaip-translation` v0.2.0.
*/
function createTranslationRoutes(deps) {
	const { ruleStore, tempStore, fetchImpl, lookup: lookup$1 } = deps;
	return [
		{
			path: API_ROUTES.RULE_DOCS,
			methods: ["GET"],
			requestBody: "buffered",
			async fetch(request) {
				if (request.method !== "GET") return jsonResponse({
					ok: false,
					error: "Method not allowed"
				}, 405);
				const actorEmail = extractActorEmail(request.headers);
				try {
					const docs = await ruleStore.listSummaries();
					return jsonResponse({
						ok: true,
						backend: ruleStore.getBackendKind(),
						actorEmail,
						docs
					});
				} catch (err) {
					return jsonResponse({
						ok: false,
						errorCode: "RULE_DOCS_READ_FAILED",
						error: err instanceof Error ? err.message : String(err)
					}, 500);
				}
			}
		},
		{
			path: API_ROUTES.RULE_DOCS_DETAIL,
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
					errorCode: "MISSING_DOC_ID",
					error: "Thiếu tham số id tài liệu quy tắc."
				}, 400);
				try {
					const doc = await ruleStore.getDoc(id);
					if (!doc) return jsonResponse({
						ok: false,
						errorCode: "RULE_DOC_NOT_FOUND",
						error: "Không tìm thấy tài liệu quy tắc với mã yêu cầu."
					}, 404);
					return jsonResponse({
						ok: true,
						doc
					});
				} catch (err) {
					return jsonResponse({
						ok: false,
						errorCode: "RULE_DOC_DETAIL_FAILED",
						error: err instanceof Error ? err.message : String(err)
					}, 500);
				}
			}
		},
		{
			path: API_ROUTES.RULE_DOCS_UPLOAD,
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
				const validated = RuleDocUploadRequestSchema.safeParse(parsedBody.data);
				if (!validated.success) return jsonResponse({
					ok: false,
					errorCode: "VALIDATION_ERROR",
					error: `Dữ liệu tải lên tài liệu quy tắc không hợp lệ: ${formatZodError(validated.error)}`,
					recoveryHint: "Hãy chọn tệp .docx, .md, .txt hoặc dán đường dẫn Google Docs công khai hợp lệ."
				}, 400);
				const data = validated.data;
				const hasGoogleDocs = Boolean(data.googleDocsUrl);
				const hasBase64 = Boolean(data.contentBase64);
				const hasText = typeof data.contentText === "string";
				if (!hasGoogleDocs && !hasBase64 && !hasText) return jsonResponse({
					ok: false,
					errorCode: "MISSING_INPUT",
					error: "Thiếu nội dung tài liệu: cần gửi tệp (.docx, .md, .txt) hoặc đường dẫn Google Docs.",
					recoveryHint: "Kéo thả tệp vào khung tải lên hoặc dán đường dẫn Google Docs đang bật \"Anyone with the link\"."
				}, 400);
				try {
					const existingDoc = data.replaceId ? await ruleStore.getDoc(data.replaceId) : null;
					const preservedId = existingDoc?.id;
					const preservedEnabled = existingDoc?.enabled;
					const resolvedSourceLang = data.sourceLang ?? existingDoc?.sourceLang;
					const resolvedTargetLang = data.targetLang ?? existingDoc?.targetLang;
					const resolvedRole = data.role ?? existingDoc?.role;
					let parsedDoc;
					if (data.googleDocsUrl) {
						const fetched = await fetchPublicGoogleDocAsDocx(data.googleDocsUrl, {
							signal: request.signal,
							fetchImpl,
							lookup: lookup$1
						});
						parsedDoc = parseDocxRuleDocument(fetched.buffer, {
							fileName: data.fileName ?? fetched.fileName,
							title: data.title,
							sourceLang: resolvedSourceLang,
							targetLang: resolvedTargetLang,
							role: resolvedRole,
							format: "gdocs",
							sourceUrl: data.googleDocsUrl,
							id: preservedId,
							enabled: preservedEnabled,
							actorEmail
						});
					} else if (data.contentBase64) {
						if (isLegacyDocFileName(data.fileName)) return jsonResponse({
							ok: false,
							errorCode: "LEGACY_DOC_UNSUPPORTED",
							error: "Định dạng .doc cũ không được hỗ trợ nạp vào Kho quy tắc.",
							recoveryHint: "Hãy mở tệp bằng Microsoft Word hoặc Google Docs, lưu lại dưới dạng .docx (Word Document) rồi tải lên lại."
						}, 422);
						const decoded = Buffer.from(data.contentBase64, "base64");
						if (decoded.byteLength === 0) return jsonResponse({
							ok: false,
							errorCode: "EMPTY_CONTENT",
							error: "Tệp tải lên rỗng hoặc dữ liệu Base64 không hợp lệ.",
							recoveryHint: "Hãy kiểm tra lại tệp nguồn và tải lên lại."
						}, 400);
						if (decoded.byteLength > DEFAULT_MAX_BYTES) return jsonResponse({
							ok: false,
							errorCode: "DOCUMENT_TOO_LARGE",
							error: `Tệp vượt quá giới hạn dung lượng 15 MB (${(decoded.byteLength / (1024 * 1024)).toFixed(1)} MB).`,
							recoveryHint: "Hãy nén hình ảnh hoặc tách tài liệu thành phần nhỏ hơn 15 MB trước khi nạp."
						}, 400);
						if (isTextFileName(data.fileName)) {
							const text = decoded.toString("utf8");
							if (!text.trim()) return jsonResponse({
								ok: false,
								errorCode: "EMPTY_CONTENT",
								error: "Nội dung tệp văn bản không được để trống.",
								recoveryHint: "Hãy chọn tệp .md hoặc .txt có chứa nội dung quy tắc."
							}, 400);
							parsedDoc = parseTextRuleDocument(text, {
								fileName: data.fileName ?? "rule-document.md",
								title: data.title,
								sourceLang: resolvedSourceLang,
								targetLang: resolvedTargetLang,
								role: resolvedRole,
								format: inferTextFormat(data.fileName),
								id: preservedId,
								enabled: preservedEnabled,
								actorEmail
							});
						} else parsedDoc = parseDocxRuleDocument(new Uint8Array(decoded), {
							fileName: data.fileName ?? "rule-document.docx",
							title: data.title,
							sourceLang: resolvedSourceLang,
							targetLang: resolvedTargetLang,
							role: resolvedRole,
							format: "docx",
							id: preservedId,
							enabled: preservedEnabled,
							actorEmail
						});
					} else {
						const text = data.contentText ?? "";
						const textBytes = Buffer.byteLength(text, "utf8");
						if (!text.trim()) return jsonResponse({
							ok: false,
							errorCode: "EMPTY_CONTENT",
							error: "Nội dung tài liệu quy tắc không được để trống.",
							recoveryHint: "Hãy chọn tệp .md hoặc .txt có nội dung quy tắc rồi thử lại."
						}, 400);
						if (textBytes > DEFAULT_MAX_BYTES) return jsonResponse({
							ok: false,
							errorCode: "DOCUMENT_TOO_LARGE",
							error: "Nội dung tài liệu vượt quá giới hạn dung lượng 15 MB.",
							recoveryHint: "Hãy tách tài liệu thành các phần nhỏ hơn 15 MB trước khi nạp."
						}, 400);
						const format = inferTextFormat(data.fileName);
						parsedDoc = parseTextRuleDocument(text, {
							fileName: data.fileName ?? (format === "txt" ? "rule-document.txt" : "rule-document.md"),
							title: data.title,
							sourceLang: resolvedSourceLang,
							targetLang: resolvedTargetLang,
							role: resolvedRole,
							format,
							id: preservedId,
							enabled: preservedEnabled,
							actorEmail
						});
					}
					const saved = await ruleStore.upsertDoc(parsedDoc);
					const docs = await ruleStore.listSummaries();
					return jsonResponse({
						ok: true,
						doc: toRuleDocSummary(saved),
						docs
					});
				} catch (err) {
					return mapUploadErrorToResponse(err);
				}
			}
		},
		{
			path: API_ROUTES.RULE_DOCS_TOGGLE,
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
				const validated = toggleRuleDocSchema.safeParse(parsedBody.data);
				if (!validated.success) return jsonResponse({
					ok: false,
					errorCode: "VALIDATION_ERROR",
					error: `Yêu cầu bật/tắt không hợp lệ: ${formatZodError(validated.error)}`
				}, 400);
				try {
					if (!await ruleStore.setEnabled(validated.data.id, validated.data.enabled, actorEmail)) return jsonResponse({
						ok: false,
						errorCode: "RULE_DOC_NOT_FOUND",
						error: "Không tìm thấy tài liệu quy tắc cần thay đổi trạng thái."
					}, 404);
					return jsonResponse({
						ok: true,
						docs: await ruleStore.listSummaries()
					});
				} catch (err) {
					return jsonResponse({
						ok: false,
						errorCode: "RULE_DOC_TOGGLE_FAILED",
						error: err instanceof Error ? err.message : String(err)
					}, 500);
				}
			}
		},
		{
			path: API_ROUTES.RULE_DOCS_DELETE,
			methods: ["POST"],
			requestBody: "buffered",
			async fetch(request) {
				if (request.method !== "POST") return jsonResponse({
					ok: false,
					error: "Method not allowed"
				}, 405);
				const parsedBody = await readJsonBody(request);
				if (!parsedBody.ok) return parsedBody.response;
				const validated = deleteRuleDocSchema.safeParse(parsedBody.data);
				if (!validated.success) return jsonResponse({
					ok: false,
					errorCode: "VALIDATION_ERROR",
					error: `Yêu cầu xóa không hợp lệ: ${formatZodError(validated.error)}`
				}, 400);
				try {
					await ruleStore.deleteDoc(validated.data.id);
					return jsonResponse({
						ok: true,
						docs: await ruleStore.listSummaries()
					});
				} catch (err) {
					return jsonResponse({
						ok: false,
						errorCode: "RULE_DOC_DELETE_FAILED",
						error: err instanceof Error ? err.message : String(err)
					}, 500);
				}
			}
		},
		{
			path: API_ROUTES.EXPORT_DOCX,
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
						downloadUrl: buildDownloadUrl(meta.id),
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
			path: API_ROUTES.DOWNLOAD,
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
const DEFAULT_TIMEOUT_MS = 2500;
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
		this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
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
//#region src/storage/doc-store.ts
const FIRESTORE_RULE_DOCS_COLLECTION = "gaip_translation_rule_docs";
const FIRESTORE_MAX_DOC_BYTES = 850 * 1024;
const RULE_DOCS_DOMAIN_SPEC = {
	name: FIRESTORE_RULE_DOCS_COLLECTION,
	version: 1,
	tables: { rule_docs: { valueSchema: RuleDocumentSchema } }
};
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
function toFirestoreFields(record) {
	const fields = {};
	for (const [k, v] of Object.entries(record)) if (v !== void 0) fields[k] = toFirestoreValue(v);
	return fields;
}
function fromFirestoreDocument(doc) {
	const result = {};
	for (const [k, v] of Object.entries(doc.fields ?? {})) result[k] = fromFirestoreValue(v);
	return result;
}
var LocalRuleDocBackend = class {
	storageDomain;
	filePath;
	domainHandle = null;
	fileDocs = /* @__PURE__ */ new Map();
	opened = false;
	constructor(opts) {
		this.storageDomain = opts.storageDomain;
		const homeBase = opts.dshHome ?? process.env.DSH_HOME ?? path.join(os.homedir(), ".dsh");
		this.filePath = opts.filePath ?? path.join(homeBase, "storages", STORAGE_DOMAIN, "rule-docs.json");
	}
	async init() {
		if (this.opened) return;
		if (this.storageDomain) {
			this.domainHandle = await this.storageDomain.open(RULE_DOCS_DOMAIN_SPEC);
			this.opened = true;
			return;
		}
		this.fileDocs.clear();
		try {
			const raw = await readFile(this.filePath, "utf8");
			const parsed = JSON.parse(raw);
			if (parsed.docs && typeof parsed.docs === "object") for (const [id, val] of Object.entries(parsed.docs)) {
				const valid = RuleDocumentSchema.safeParse(val);
				if (valid.success) this.fileDocs.set(id, valid.data);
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
	async flushFile() {
		await mkdir(path.dirname(this.filePath), { recursive: true });
		const payload = {
			version: 2,
			docs: Object.fromEntries(this.fileDocs.entries())
		};
		const tmpPath = `${this.filePath}.tmp.${process.pid}.${Date.now()}`;
		await writeFile(tmpPath, JSON.stringify(payload, null, 2), "utf8");
		await rename(tmpPath, this.filePath);
	}
	async listAll() {
		if (this.domainHandle) {
			const table = this.domainHandle.table("rule_docs");
			const result = [];
			for (const [, val] of table.entries()) {
				const parsed = RuleDocumentSchema.safeParse(val);
				if (parsed.success) result.push(parsed.data);
			}
			return result;
		}
		return Array.from(this.fileDocs.values());
	}
	async get(id) {
		if (this.domainHandle) {
			const raw = this.domainHandle.table("rule_docs").get(id);
			if (!raw) return null;
			const parsed = RuleDocumentSchema.safeParse(raw);
			return parsed.success ? parsed.data : null;
		}
		return this.fileDocs.get(id) ?? null;
	}
	async put(doc) {
		if (this.domainHandle) {
			await this.domainHandle.table("rule_docs").put(doc.id, doc);
			return;
		}
		this.fileDocs.set(doc.id, doc);
		await this.flushFile();
	}
	async delete(id) {
		if (this.domainHandle) return this.domainHandle.table("rule_docs").delete(id);
		const existed = this.fileDocs.delete(id);
		if (existed) await this.flushFile();
		return existed;
	}
};
var FirestoreRuleDocBackend = class {
	baseUrl;
	tokenProvider;
	fetchImpl;
	timeoutMs;
	constructor(opts) {
		const database = opts.database?.trim() || "(default)";
		this.baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(opts.projectId)}/databases/${encodeURIComponent(database)}/documents`;
		this.tokenProvider = opts.tokenProvider;
		this.fetchImpl = opts.fetchImpl ?? globalThis.fetch;
		this.timeoutMs = opts.timeoutMs ?? 1e4;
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
	async probe() {
		const url = `${this.baseUrl}/${FIRESTORE_RULE_DOCS_COLLECTION}?pageSize=1`;
		await this.request(url, { method: "GET" });
	}
	async listAll() {
		const rawDocs = [];
		let pageToken;
		do {
			const params = new URLSearchParams({ pageSize: "200" });
			if (pageToken) params.set("pageToken", pageToken);
			const url = `${this.baseUrl}/${FIRESTORE_RULE_DOCS_COLLECTION}?${params.toString()}`;
			const res = await this.request(url, { method: "GET" });
			if (res.documents) rawDocs.push(...res.documents);
			pageToken = res.nextPageToken;
		} while (pageToken);
		const result = [];
		for (const raw of rawDocs) {
			const parsed = RuleDocumentSchema.safeParse(fromFirestoreDocument(raw));
			if (parsed.success) result.push(parsed.data);
		}
		return result;
	}
	async get(id) {
		const url = `${this.baseUrl}/${FIRESTORE_RULE_DOCS_COLLECTION}/${encodeURIComponent(id)}`;
		try {
			const doc = await this.request(url, { method: "GET" });
			const parsed = RuleDocumentSchema.safeParse(fromFirestoreDocument(doc));
			return parsed.success ? parsed.data : null;
		} catch (err) {
			if (err instanceof FirestoreHttpError && err.status === 404) return null;
			throw err;
		}
	}
	async put(doc) {
		const body = JSON.stringify({ fields: toFirestoreFields(doc) });
		const byteLength = Buffer.byteLength(body, "utf8");
		if (byteLength > FIRESTORE_MAX_DOC_BYTES) throw new Error(`FIRESTORE_DOC_TOO_LARGE: Document "${doc.id}" is ${byteLength} bytes (limit ${FIRESTORE_MAX_DOC_BYTES} bytes).`);
		const url = `${this.baseUrl}/${FIRESTORE_RULE_DOCS_COLLECTION}/${encodeURIComponent(doc.id)}`;
		await this.request(url, {
			method: "PATCH",
			body
		});
	}
	async delete(id) {
		if (!await this.get(id)) return false;
		const url = `${this.baseUrl}/${FIRESTORE_RULE_DOCS_COLLECTION}/${encodeURIComponent(id)}`;
		await this.request(url, { method: "DELETE" });
		return true;
	}
};
function shouldFallbackFromFirestore(err) {
	if (err instanceof FirestoreHttpError) return err.status === 403 || err.status === 404 || err.status >= 500;
	if (err instanceof Error && err.message.startsWith("FIRESTORE_DOC_TOO_LARGE:")) return true;
	return true;
}
function applyDocFilter(docs, filter) {
	const targetLang = filter?.targetLang ? normalizeLangCode(filter.targetLang) : void 0;
	const sourceLang = filter?.sourceLang ? normalizeLangCode(filter.sourceLang) : void 0;
	return docs.filter((doc) => {
		if (filter?.enabledOnly && !doc.enabled) return false;
		if (targetLang && normalizeLangCode(doc.targetLang) !== targetLang) return false;
		if (sourceLang && sourceLang !== "auto" && normalizeLangCode(doc.sourceLang) !== "auto" && normalizeLangCode(doc.sourceLang) !== sourceLang) return false;
		return true;
	}).sort((a, b) => {
		if (a.role !== b.role) return a.role === "rule" ? -1 : 1;
		return b.updatedAt.localeCompare(a.updatedAt);
	});
}
/**
* Document-first rule store (`RuleDocStore`) with Firestore REST v1 primary
* backend (`gaip_translation_rule_docs`) and automatic fallback to local
* persistence (`ctx.storage.domain` or atomic JSON file under `$DSH_HOME/storages/`).
*
* Always starts empty with no seeded mock data.
*/
var HybridRuleDocStore = class {
	storageMode;
	gcpProjectId;
	firestoreDatabase;
	tokenProvider;
	fetchImpl;
	firestoreTimeoutMs;
	localBackend;
	firestoreBackend = null;
	backendKind = "local";
	initialized = false;
	listeners = /* @__PURE__ */ new Set();
	constructor(options = {}) {
		const cfg = options.config ?? {};
		this.storageMode = cfg.storageMode ?? "auto";
		this.gcpProjectId = cfg.gcpProjectId?.trim() || process.env.GCP_PROJECT_ID?.trim() || process.env.GOOGLE_CLOUD_PROJECT?.trim() || void 0;
		this.firestoreDatabase = cfg.firestoreDatabase?.trim() || process.env.FIRESTORE_DATABASE?.trim() || "(default)";
		this.tokenProvider = options.tokenProvider ?? new AccessTokenProvider({ fetchImpl: options.fetchImpl });
		this.fetchImpl = options.fetchImpl;
		this.firestoreTimeoutMs = options.firestoreTimeoutMs;
		this.localBackend = new LocalRuleDocBackend({
			storageDomain: options.storageDomain,
			filePath: options.filePath,
			dshHome: options.dshHome
		});
	}
	async init() {
		if (this.initialized) return;
		if (this.storageMode !== "local" && this.gcpProjectId) {
			const candidate = new FirestoreRuleDocBackend({
				projectId: this.gcpProjectId,
				database: this.firestoreDatabase,
				tokenProvider: this.tokenProvider,
				fetchImpl: this.fetchImpl,
				timeoutMs: this.firestoreTimeoutMs
			});
			try {
				await candidate.probe();
				this.firestoreBackend = candidate;
				this.backendKind = "firestore";
				this.initialized = true;
				return;
			} catch (err) {
				if (this.storageMode === "firestore" && !shouldFallbackFromFirestore(err)) throw err;
			}
		}
		await this.localBackend.init();
		this.firestoreBackend = null;
		this.backendKind = "local";
		this.initialized = true;
	}
	async close() {
		if (!this.initialized) return;
		this.initialized = false;
		this.firestoreBackend = null;
		return this.localBackend.close();
	}
	getBackendKind() {
		return this.backendKind;
	}
	async ensureInitialized() {
		if (!this.initialized) await this.init();
	}
	async fallbackToLocal() {
		this.firestoreBackend = null;
		this.backendKind = "local";
		await this.localBackend.init();
	}
	emitChange() {
		for (const listener of this.listeners) try {
			listener();
		} catch {}
	}
	async listDocs(filter) {
		await this.ensureInitialized();
		let docs;
		if (this.firestoreBackend) try {
			docs = await this.firestoreBackend.listAll();
		} catch (err) {
			if (!shouldFallbackFromFirestore(err)) throw err;
			await this.fallbackToLocal();
			docs = await this.localBackend.listAll();
		}
		else docs = await this.localBackend.listAll();
		return applyDocFilter(docs, filter);
	}
	async listSummaries(filter) {
		return (await this.listDocs(filter)).map(toRuleDocSummary);
	}
	async getDoc(id) {
		await this.ensureInitialized();
		if (this.firestoreBackend) try {
			return await this.firestoreBackend.get(id);
		} catch (err) {
			if (!shouldFallbackFromFirestore(err)) throw err;
			await this.fallbackToLocal();
		}
		return this.localBackend.get(id);
	}
	async upsertDoc(doc) {
		await this.ensureInitialized();
		const validated = RuleDocumentSchema.parse(doc);
		if (this.firestoreBackend) try {
			await this.firestoreBackend.put(validated);
			this.emitChange();
			return validated;
		} catch (err) {
			if (!shouldFallbackFromFirestore(err)) throw err;
			await this.fallbackToLocal();
		}
		await this.localBackend.put(validated);
		this.emitChange();
		return validated;
	}
	async setEnabled(id, enabled, actorEmail) {
		await this.ensureInitialized();
		const existing = await this.getDoc(id);
		if (!existing) return null;
		const updated = RuleDocumentSchema.parse({
			...existing,
			enabled,
			updatedBy: actorEmail.trim() || existing.updatedBy,
			updatedAt: (/* @__PURE__ */ new Date()).toISOString()
		});
		return this.upsertDoc(updated);
	}
	async deleteDoc(id) {
		await this.ensureInitialized();
		let deleted;
		if (this.firestoreBackend) try {
			deleted = await this.firestoreBackend.delete(id);
		} catch (err) {
			if (!shouldFallbackFromFirestore(err)) throw err;
			await this.fallbackToLocal();
			deleted = await this.localBackend.delete(id);
		}
		else deleted = await this.localBackend.delete(id);
		if (deleted) this.emitChange();
		return deleted;
	}
	onChange(listener) {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	}
};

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
/**
* Render tool output for the model: always keep pure JSON as the first text part,
* and append a short presentation directive when a downloadable `.docx` artifact was created.
*/
function renderTranslationToolOutput(value) {
	const parts = [{
		type: "text",
		text: JSON.stringify(value)
	}];
	if (value.ok === true && typeof value.downloadUrl === "string" && value.downloadUrl.length > 0) {
		const fileName = typeof value.downloadFileName === "string" && value.downloadFileName.length > 0 ? value.downloadFileName : "translation.docx";
		parts.push({
			type: "text",
			text: `HƯỚNG DẪN TRÌNH BÀY: Tệp Word đã sẵn sàng tải xuống. BẮT BUỘC đặt ngay liên kết [Tải xuống ${fileName}](${value.downloadUrl}) ở đầu câu trả lời và nhắc người dùng có thể bấm nút Tải xuống .docx ngay bên dưới tin nhắn. KHÔNG in mã UUID downloadId trần.`
		});
	}
	return parts;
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
function buildNoRuleDocsNotice(targetLang) {
	return `Chưa có tài liệu quy tắc đang bật phù hợp cho ngôn ngữ đích "${targetLang}" trong Kho quy tắc dịch; hệ thống áp dụng chế độ dịch chuẩn chung.`;
}
/**
* Best-effort plain text extraction from `word/document.xml` so `assembleRuleContext`
* can match Glossary terms before `translateDocxBuffer` runs. Invalid buffers return
* `undefined` and let `translateDocxBuffer` raise its typed `DocxError`.
*/
function extractPlainTextHintFromDocx(buffer) {
	try {
		if (buffer.length < 4 || buffer[0] !== 80 || buffer[1] !== 75) return;
		const docXmlBytes = unzipSync(buffer)["word/document.xml"];
		if (!docXmlBytes) return void 0;
		return strFromU8(docXmlBytes).replace(/<\/w:p>/g, "\n").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&apos;|&#39;/g, "'").replace(/\s+/g, " ").trim() || void 0;
	} catch {
		return;
	}
}
async function runGoogleDocsDocxFlow(deps, opts) {
	try {
		const fetched = await fetchPublicGoogleDocAsDocx(opts.googleDocsUrl, {
			signal: opts.signal,
			fetchImpl: deps.fetchImpl,
			lookup: deps.lookup
		});
		const enabledDocs = await deps.ruleStore.listDocs({ enabledOnly: true });
		const sourceTextHint = extractPlainTextHintFromDocx(fetched.buffer);
		const rules = assembleRuleContext(enabledDocs, {
			targetLang: opts.targetLang,
			sourceLang: opts.sourceLang,
			mode: opts.mode,
			sourceText: sourceTextHint
		});
		const translated = await translateDocxBuffer(fetched.buffer, rules, deps.llm, { signal: opts.signal });
		const suggestedName = suggestDocxFileName(fetched.fileName, rules.targetLang);
		const saved = await deps.tempStore.save(translated.outputBuffer, suggestedName);
		return {
			ok: true,
			sourceType: "gdocs",
			sourceLang: rules.sourceLang,
			targetLang: rules.targetLang,
			targetLangName: rules.targetLangName,
			...rules.requestedMode ? { mode: rules.requestedMode } : {},
			hasRuleSet: rules.hasRuleDocs,
			appliedRuleDocs: rules.appliedDocs,
			translatedText: translated.translatedPreview,
			...translated.notesToVerify.length > 0 ? { notesToVerify: translated.notesToVerify } : {},
			sourceName: fetched.fileName,
			downloadId: saved.id,
			downloadFileName: saved.fileName,
			downloadUrl: buildDownloadUrl(saved.id),
			paragraphCount: translated.paragraphCount,
			postCheck: translated.postCheck,
			...!rules.hasRuleDocs ? { notice: buildNoRuleDocsNotice(rules.targetLang) } : {}
		};
	} catch (err) {
		return toErrorPayload(err);
	}
}
/**
* Builds the 5 global Host tool definitions for `@sungroup/gaip-translation` v0.2.0.
*/
function createTranslationTools(deps) {
	const { ruleStore, tempStore, llm } = deps;
	return [
		defineTool({
			name: TOOL_NAMES.GET_RULES,
			environment: "independent",
			isConcurrencySafe: () => true,
			description: "Tra cứu các tài liệu quy tắc dịch đang bật trong Kho quy tắc dịch của GenAI Platform cho cặp ngôn ngữ chỉ định, kèm các chế độ viết đã nhận diện (vd NEWS, TRAVEL) và hướng dẫn hệ thống đã lắp ghép.",
			parameters: {
				targetLang: {
					type: "string",
					required: true,
					description: "Mã hoặc tên ngôn ngữ đích (vd: \"en\", \"vi\", \"Tiếng Anh\", \"zh\", \"ko\", \"ja\")."
				},
				sourceLang: {
					type: "string",
					description: "Mã hoặc tên ngôn ngữ nguồn (tùy chọn, vd: \"vi\", \"en\", \"auto\")."
				},
				mode: {
					type: "string",
					description: "Chế độ biên tập/dịch muốn áp dụng nếu tài liệu quy tắc hỗ trợ (vd: \"NEWS\", \"TRAVEL\", \"PR\")."
				},
				sourceText: {
					type: "string",
					description: "Đoạn văn bản nguồn (tùy chọn) để khớp ưu tiên các thuật ngữ Glossary liên quan."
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
				const enabledDocs = await ruleStore.listDocs({ enabledOnly: true });
				const rules = assembleRuleContext(enabledDocs, {
					targetLang: args.targetLang,
					sourceLang: args.sourceLang,
					mode: args.mode,
					sourceText: args.sourceText
				});
				const detectedModesSet = /* @__PURE__ */ new Set();
				for (const doc of rules.appliedDocs) for (const m of doc.detectedModes) detectedModesSet.add(m);
				return toJsonRecord({
					ok: true,
					sourceLang: rules.sourceLang,
					targetLang: rules.targetLang,
					targetLangName: rules.targetLangName,
					...rules.requestedMode ? { mode: rules.requestedMode } : {},
					hasRuleDocs: rules.hasRuleDocs,
					appliedRuleDocs: rules.appliedDocs,
					detectedModes: Array.from(detectedModesSet),
					matchedTermsCount: rules.matchedTerms.length,
					expectsNotesToVerify: rules.expectsNotesToVerify,
					systemInstructions: rules.systemInstructions,
					availableRuleDocs: enabledDocs.map(toRuleDocSummary)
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
			description: "Dịch văn bản copy-paste hoặc Markdown theo đúng các tài liệu quy tắc đang bật trong Kho quy tắc dịch (Glossary, giọng văn, chế độ NEWS/TRAVEL, NOTES TO VERIFY) và chạy hậu kiểm tự động. Hỗ trợ tùy chọn xuất luôn tệp .docx tải xuống.",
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
				sourceLang: {
					type: "string",
					description: "Mã hoặc tên ngôn ngữ nguồn (tùy chọn, vd: \"vi\", \"en\", \"auto\")."
				},
				mode: {
					type: "string",
					description: "Chế độ dịch/biên tập (tùy chọn, vd: \"NEWS\", \"TRAVEL\", \"PR\")."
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
				render: (_args, value) => renderTranslationToolOutput(value),
				presentationMeta: (_args, value) => value
			},
			async execute(args, exec) {
				return toJsonRecord(await (async () => {
					try {
						const rules = assembleRuleContext(await ruleStore.listDocs({ enabledOnly: true }), {
							targetLang: args.targetLang,
							sourceLang: args.sourceLang,
							mode: args.mode,
							sourceText: args.text
						});
						const { translatedText, notesToVerify, postCheck } = await translatePlainText(llm, args.text, rules, exec.signal);
						let downloadId;
						let downloadFileName;
						let downloadUrl;
						if (args.exportDocx) {
							const docxBuffer = await buildDocxFromMarkdown({
								title: args.title,
								contentMarkdown: translatedText,
								targetLang: rules.targetLang
							});
							const suggested = suggestDocxFileName(args.title, rules.targetLang);
							const saved = await tempStore.save(docxBuffer, suggested);
							downloadId = saved.id;
							downloadFileName = saved.fileName;
							downloadUrl = buildDownloadUrl(saved.id);
						}
						return {
							ok: true,
							sourceType: "text",
							sourceLang: rules.sourceLang,
							targetLang: rules.targetLang,
							targetLangName: rules.targetLangName,
							...rules.requestedMode ? { mode: rules.requestedMode } : {},
							hasRuleSet: rules.hasRuleDocs,
							appliedRuleDocs: rules.appliedDocs,
							translatedText,
							translatedMarkdown: translatedText,
							...notesToVerify.length > 0 ? { notesToVerify } : {},
							...args.title ? { title: args.title } : {},
							...downloadId ? { downloadId } : {},
							...downloadFileName ? { downloadFileName } : {},
							...downloadUrl ? { downloadUrl } : {},
							postCheck,
							...!rules.hasRuleDocs ? { notice: buildNoRuleDocsNotice(rules.targetLang) } : {}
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
			description: "Đọc và dịch nội dung từ đường dẫn web công khai (tự động hỗ trợ trang SPA) hoặc đường dẫn Google Docs công khai theo tài liệu quy tắc đang bật. Nếu là Google Docs, tự động tải .docx và dịch giữ nguyên định dạng OOXML.",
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
				sourceLang: {
					type: "string",
					description: "Mã hoặc tên ngôn ngữ nguồn (tùy chọn, vd: \"vi\", \"en\", \"auto\")."
				},
				mode: {
					type: "string",
					description: "Chế độ dịch/biên tập (tùy chọn, vd: \"NEWS\", \"TRAVEL\")."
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
				render: (_args, value) => renderTranslationToolOutput(value),
				presentationMeta: (_args, value) => value
			},
			async execute(args, exec) {
				if (isGoogleDocsUrl(args.url)) return toJsonRecord(await runGoogleDocsDocxFlow(deps, {
					googleDocsUrl: args.url,
					targetLang: args.targetLang,
					sourceLang: args.sourceLang,
					mode: args.mode,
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
						const rules = assembleRuleContext(await ruleStore.listDocs({ enabledOnly: true }), {
							targetLang: args.targetLang,
							sourceLang: args.sourceLang,
							mode: args.mode,
							sourceText: ingested.markdown
						});
						const { translatedText, notesToVerify, postCheck } = await translatePlainText(llm, ingested.markdown, rules, exec.signal);
						let downloadId;
						let downloadFileName;
						let downloadUrl;
						if (args.exportDocx) {
							const docxBuffer = await buildDocxFromMarkdown({
								title: ingested.title,
								contentMarkdown: translatedText,
								targetLang: rules.targetLang
							});
							const suggested = suggestDocxFileName(ingested.title, rules.targetLang);
							const saved = await tempStore.save(docxBuffer, suggested);
							downloadId = saved.id;
							downloadFileName = saved.fileName;
							downloadUrl = buildDownloadUrl(saved.id);
						}
						return {
							ok: true,
							sourceType: "url",
							sourceLang: rules.sourceLang,
							targetLang: rules.targetLang,
							targetLangName: rules.targetLangName,
							...rules.requestedMode ? { mode: rules.requestedMode } : {},
							hasRuleSet: rules.hasRuleDocs,
							appliedRuleDocs: rules.appliedDocs,
							translatedText,
							translatedMarkdown: translatedText,
							...notesToVerify.length > 0 ? { notesToVerify } : {},
							title: ingested.title,
							sourceName: ingested.url,
							...downloadId ? { downloadId } : {},
							...downloadFileName ? { downloadFileName } : {},
							...downloadUrl ? { downloadUrl } : {},
							postCheck,
							...!rules.hasRuleDocs ? { notice: buildNoRuleDocsNotice(rules.targetLang) } : {}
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
			description: "Dịch trực tiếp tệp Microsoft Word (.docx) đính kèm trên Host hoặc tài liệu Google Docs công khai theo tài liệu quy tắc đang bật, giữ nguyên bảng biểu, header/footer, hình ảnh (<w:drawing>) và định dạng chữ, sau đó trả mã tải xuống tệp .docx đã dịch kèm NOTES TO VERIFY (nếu có).",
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
				sourceLang: {
					type: "string",
					description: "Mã hoặc tên ngôn ngữ nguồn (tùy chọn, vd: \"vi\", \"en\", \"auto\")."
				},
				mode: {
					type: "string",
					description: "Chế độ dịch/biên tập (tùy chọn, vd: \"NEWS\", \"TRAVEL\")."
				}
			},
			output: {
				schema: {
					type: "object",
					additionalProperties: true,
					properties: {}
				},
				render: (_args, value) => renderTranslationToolOutput(value),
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
					sourceLang: args.sourceLang,
					mode: args.mode,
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
						const enabledDocs = await ruleStore.listDocs({ enabledOnly: true });
						const sourceTextHint = extractPlainTextHintFromDocx(buffer);
						const rules = assembleRuleContext(enabledDocs, {
							targetLang: args.targetLang,
							sourceLang: args.sourceLang,
							mode: args.mode,
							sourceText: sourceTextHint
						});
						const translated = await translateDocxBuffer(buffer, rules, llm, { signal: exec.signal });
						const baseName = path.basename(resolvedPath);
						const suggestedName = suggestDocxFileName(baseName, rules.targetLang);
						const saved = await tempStore.save(translated.outputBuffer, suggestedName);
						return {
							ok: true,
							sourceType: "docx",
							sourceLang: rules.sourceLang,
							targetLang: rules.targetLang,
							targetLangName: rules.targetLangName,
							...rules.requestedMode ? { mode: rules.requestedMode } : {},
							hasRuleSet: rules.hasRuleDocs,
							appliedRuleDocs: rules.appliedDocs,
							translatedText: translated.translatedPreview,
							...translated.notesToVerify.length > 0 ? { notesToVerify: translated.notesToVerify } : {},
							sourceName: baseName,
							downloadId: saved.id,
							downloadFileName: saved.fileName,
							downloadUrl: buildDownloadUrl(saved.id),
							paragraphCount: translated.paragraphCount,
							postCheck: translated.postCheck,
							...!rules.hasRuleDocs ? { notice: buildNoRuleDocsNotice(rules.targetLang) } : {}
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
				render: (_args, value) => renderTranslationToolOutput(value),
				presentationMeta: (_args, value) => value
			},
			async execute(args) {
				return toJsonRecord(await (async () => {
					try {
						const rules = assembleRuleContext(await ruleStore.listDocs({ enabledOnly: true }), { targetLang: args.targetLang });
						const buffer = await buildDocxFromMarkdown({
							title: args.title,
							contentMarkdown: args.contentMarkdown,
							targetLang: rules.targetLang
						});
						const suggested = suggestDocxFileName(args.fileName ?? args.title, rules.targetLang);
						const saved = await tempStore.save(buffer, suggested);
						return {
							ok: true,
							sourceType: "docx",
							sourceLang: rules.sourceLang,
							targetLang: rules.targetLang,
							targetLangName: rules.targetLangName,
							hasRuleSet: rules.hasRuleDocs,
							appliedRuleDocs: rules.appliedDocs,
							translatedText: args.contentMarkdown,
							translatedMarkdown: args.contentMarkdown,
							...args.title ? { title: args.title } : {},
							downloadId: saved.id,
							downloadFileName: saved.fileName,
							downloadUrl: buildDownloadUrl(saved.id),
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
* Host entrypoint for `@sungroup/gaip-translation` v0.2.0.
* Initializes the document-first HybridRuleDocStore (Firestore REST v1 with local `ctx.storage.domain` fallback),
* temporary `.docx` store with TTL cleanup, 7 exact-path HTTP routes, 5 global Host tools,
* dynamic `dich` skill provider, and lightweight `agent/pre-step` auto-activation hook.
*/
async function apply(ctx, config = {}) {
	const hostCtx = ctx;
	const ruleStore = new HybridRuleDocStore({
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
			tempStore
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
export { API_PREFIX, API_ROUTES, AppliedRuleDocRefSchema, Config, IndexedGlossaryRowSchema, PANEL_ID, PLUGIN_ID, RuleDocFormatSchema, RuleDocRoleSchema, RuleDocSectionKindSchema, RuleDocSectionPreviewSchema, RuleDocSectionSchema, RuleDocSummarySchema, RuleDocUploadRequestSchema, RuleDocumentSchema, STORAGE_DOMAIN, TOOL_NAMES, TRANSLATION_PROVIDER_NAME, TRANSLATION_ROUTE_PATHS, TRANSLATION_SKILL_NAME, apply, buildDownloadUrl, contentDispositionSafe, createTranslationRoutes, createTranslationTools, detectTranslationIntent, extractActorEmail, inject, name, registerTranslationPreStepHook, registerTranslationRoutes, registerTranslationSkillProvider, registerTranslationTools, toRuleDocSummary };