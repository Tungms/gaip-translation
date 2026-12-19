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
	EXPORT_DOCX: "translation_export_docx",
	IMPORT_RULE: "translation_import_rule",
	MANAGE_RULES: "translation_manage_rules"
};
const API_ROUTES = {
	RULE_DOCS: "/api/gaip-translation/rule-docs",
	RULE_DOCS_DETAIL: "/api/gaip-translation/rule-docs-detail",
	RULE_DOCS_UPLOAD: "/api/gaip-translation/rule-docs-upload",
	RULE_DOCS_UPDATE: "/api/gaip-translation/rule-docs-update",
	RULE_DOCS_TOGGLE: "/api/gaip-translation/rule-docs-toggle",
	RULE_DOCS_DELETE: "/api/gaip-translation/rule-docs-delete",
	EXPORT_DOCX: "/api/gaip-translation/export-docx",
	DOWNLOAD: "/api/gaip-translation/download",
	GRAMMARLY_STATUS: "/api/gaip-translation/grammarly-status",
	GRAMMARLY_SCORE: "/api/gaip-translation/grammarly-score"
};
const RuleDocRoleSchema = z.enum(["rule", "reference"]);
const RuleDocFormatSchema = z.enum([
	"docx",
	"md",
	"txt",
	"xlsx",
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
	targetLang: z.string().trim().min(1).max(16).optional(),
	targetsByLang: z.record(z.string(), z.string()).optional(),
	avoid: z.string().optional(),
	avoidByLang: z.record(z.string(), z.string()).optional(),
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
	enabled: z.boolean().optional(),
	replaceId: z.string().trim().min(1).optional(),
	replaceExisting: z.boolean().optional(),
	autoDetectLang: z.boolean().optional(),
	includeSkillManifest: z.boolean().optional(),
	contentBase64: z.string().min(1).optional(),
	contentText: z.string().optional(),
	googleDocsUrl: z.string().trim().min(1).optional()
});
const RuleDocUpdateRequestSchema = z.object({
	id: z.string().trim().min(1, "Thiếu mã tài liệu cần cập nhật."),
	title: z.string().trim().min(1).optional(),
	sourceLang: z.string().trim().min(1).max(16).optional(),
	targetLang: z.string().trim().min(1).max(16).optional(),
	role: RuleDocRoleSchema.optional(),
	enabled: z.boolean().optional()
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
const TRANSLATION_SYSTEM_PROMPT_SECTION = "gaip-translation:guidance";
const TRANSLATION_SKILL_RANK = 500;
const TRANSLATION_PROMPT_SECTION_ORDER = 5100;
const REMINDER_TAG_PREFIX = "<system-reminder data-source=\"gaip-translation\">";
const SLASH_DICH_RE = /(?:^|\s)\/dich(?=$|[\s:,.;!?])/iu;
const VI_TRANSLATION_INTENT_RE = /(?<![\p{L}\p{N}_])dịch(?:\s+(?:cho\s+(?:tôi|mình|em|anh|chị|bạn)|giúp|giùm|hộ|ngay|thử|đoạn|bài|câu|phần|cái\s+này|văn\s+bản|tài\s+liệu|file|tệp|link|đường\s+dẫn|trang|email|thư|thông\s+cáo|nội\s+dung|hợp\s+đồng|báo\s+cáo|sang|qua|ra\s+tiếng|tiếng|từ\s+tiếng)|\s*:)/iu;
const EN_TRANSLATION_INTENT_RE = /(?<![\p{L}\p{N}_])(?:translate|translation\s+(?:of|into|to))(?![\p{L}\p{N}_])/iu;
const EXPLICIT_VI_REQUEST_RE = /(?<![\p{L}\p{N}_])(?:hãy\s+dịch|nhờ\s+dịch|cần\s+dịch|muốn\s+dịch|biên\s+dịch|phiên\s+dịch)(?![\p{L}\p{N}_])/iu;
const RULE_STORE_DIRECT_RE = /(?<![\p{L}\p{N}_])(?:kho\s+quy\s+tắc(?:\s+dịch)?|translation\s+rule\s+store|translation_import_rule|translation_manage_rules)(?![\p{L}\p{N}_])/iu;
const VI_RULE_STORE_ACTION_RE = /(?<![\p{L}\p{N}_])(?:thêm|nạp|nhập|cập\s+nhật|tải\s+lên|bổ\s+sung|upload|import|liệt\s+kê|xem|bật|tắt|xóa|xoá|sửa|đổi|quản\s+lý).{0,60}(?:quy\s+tắc\s+dịch|tài\s+liệu\s+quy\s+tắc|bộ\s+quy\s+tắc|bảng\s+thuật\s+ngữ|glossary(?:\s+dịch)?)(?![\p{L}\p{N}_])/iu;
const EN_RULE_STORE_ACTION_RE = /(?<![\p{L}\p{N}_])(?:add|import|upload|ingest|update|list|toggle|enable|disable|delete|remove|manage).{0,50}(?:translation\s+rules?|rule\s+docs?|translation\s+glossary|glossary\s+rules?)(?![\p{L}\p{N}_])/iu;
/**
* Detects natural Vietnamese/English translation requests while avoiding false positives
* on unrelated Vietnamese compounds such as "dịch vụ", "giao dịch", "chiến dịch", "dịch bệnh".
*/
function detectTranslationIntent(text) {
	const normalized = text.normalize("NFC").trim();
	if (!normalized) return false;
	return SLASH_DICH_RE.test(normalized) || VI_TRANSLATION_INTENT_RE.test(normalized) || EN_TRANSLATION_INTENT_RE.test(normalized) || EXPLICIT_VI_REQUEST_RE.test(normalized);
}
/**
* Detects requests to import, list, toggle, update, or remove documents in
* Kho quy tắc dịch (Translation Rule Store) via chat.
*/
function detectRuleStoreIntent(text) {
	const normalized = text.normalize("NFC").trim();
	if (!normalized) return false;
	return RULE_STORE_DIRECT_RE.test(normalized) || VI_RULE_STORE_ACTION_RE.test(normalized) || EN_RULE_STORE_ACTION_RE.test(normalized);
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
	return `Dịch thuật và quản lý Kho quy tắc dịch trên GenAI Platform (tài liệu đang bật: ${summarizeEnabledRuleDocs(docs)}). Hỗ trợ dịch văn bản, link web, Google Docs công khai, tệp .docx giữ định dạng & hình ảnh, và nạp/quản lý tài liệu quy tắc (.docx/.md/.txt/.xlsx/.zip/thư mục/Google Docs) ngay qua chat.`;
}
function buildDynamicSkillContent(docs) {
	const enabled = docs.filter((d) => d.enabled);
	return [
		"# Quy trình Dịch thuật & Quản lý Kho quy tắc dịch trên GenAI Platform (`/dich`)",
		"",
		"## Tài liệu quy tắc đang bật trong Kho quy tắc dịch",
		...enabled.length > 0 ? enabled.map((doc) => {
			const modesText = doc.detectedModes.length > 0 ? ` | Chế độ nhận diện: ${doc.detectedModes.map((m) => `\`${m}\``).join(", ")}` : "";
			const roleText = doc.role === "reference" ? "Tài liệu tham chiếu" : "Tài liệu quy tắc";
			return `- **${doc.title}** (\`${doc.fileName}\`) — ${roleText} \`${doc.sourceLang} → ${doc.targetLang}\` (${doc.sectionsCount} mục, ${doc.tablesCount} bảng, ${doc.indexedTerms.length} thuật ngữ${modesText}).`;
		}) : ["- Hiện chưa có tài liệu quy tắc nào đang bật trong Kho quy tắc dịch (vẫn có thể dịch chuẩn chung hoặc nạp quy tắc ngay qua chat)."],
		"",
		"## Ngôn ngữ hỗ trợ",
		"- Hỗ trợ đầy đủ: `en`, `vi`, `zh`, `zh-hans` (Trung – Giản thể), `zh-hant` (Trung – Phồn thể), `ko`, `ja`, `ru`, `fr`, `th` (Thái), `hi` (Hindi), `ar` (Ả Rập) và `all` (Tất cả ngôn ngữ / Dùng chung).",
		"- `zh-hans` và `zh-hant` được tách biệt hoàn toàn; các tài liệu `all` tự động áp dụng cho mọi ngôn ngữ đích với độ ưu tiên thấp hơn tài liệu chuyên biệt từng ngôn ngữ.",
		"",
		"## Quy trình bắt buộc theo loại yêu cầu",
		`1. **Nạp tài liệu quy tắc / bảng thuật ngữ vào Kho quy tắc dịch qua chat**: Khi người dùng đính kèm tệp (\`.docx\`, \`.md\`, \`.txt\`, \`.xlsx\`, \`.zip\`), đưa đường dẫn thư mục, dán link Google Docs công khai hoặc dán nội dung Markdown và yêu cầu thêm/cập nhật vào Kho quy tắc dịch, **BẮT BUỘC** gọi ngay \`${TOOL_NAMES.IMPORT_RULE}\`. **KHÔNG BAO GIỜ** nói không thể nạp qua chat và **KHÔNG** chỉ lưu rời rạc ra thư mục workspace.`,
		`2. **Quản lý Kho quy tắc dịch qua chat**: Gọi \`${TOOL_NAMES.MANAGE_RULES}\` với \`action\` là \`list\`, \`toggle\`, \`update\` hoặc \`delete\` để xem, bật/tắt, đổi cặp ngôn ngữ/vai trò hoặc xóa tài liệu.`,
		`3. **Văn bản copy-paste / Markdown**: Gọi \`${TOOL_NAMES.TRANSLATE_TEXT}\` (truyền \`text\`, \`targetLang\`, và tùy chọn \`sourceLang\`, \`mode\` như \`NEWS\`/\`TRAVEL\`). Nếu người dùng muốn tải file Word ngay, đặt \`exportDocx: true\`.`,
		`4. **Đường dẫn web công khai (http/https)**: Gọi \`${TOOL_NAMES.TRANSLATE_URL}\` (tự xử lý bài báo HTML, trang SPA và tự chuyển Google Docs công khai sang dịch \`.docx\` giữ nguyên định dạng).`,
		`5. **Google Docs công khai (Anyone with the link)**: Gọi \`${TOOL_NAMES.TRANSLATE_DOCX}\` với \`googleDocsUrl\` (hoặc \`${TOOL_NAMES.TRANSLATE_URL}\`) để dịch in-place \`.docx\` giữ nguyên bảng biểu, hình ảnh, header/footer và kiểu chữ.`,
		`6. **Tệp \`.docx\` đính kèm trong cuộc chat**: Gọi \`${TOOL_NAMES.TRANSLATE_DOCX}\` với \`filePath\` (đường dẫn tệp trên Host) để dịch trực tiếp OOXML và trả nút tải xuống \`.docx\`.`,
		`7. **Xuất \`.docx\` từ văn bản đã dịch**: Gọi \`${TOOL_NAMES.EXPORT_DOCX}\` khi người dùng yêu cầu đóng gói bản dịch thành tệp Word.`,
		`8. **Tra cứu quy tắc trước khi dịch thủ công**: Gọi \`${TOOL_NAMES.GET_RULES}\` để đọc danh sách tài liệu quy tắc đang bật, chế độ viết và hướng dẫn đã lắp ghép.`,
		"",
		"## Lưu ý trình bày kết quả",
		"- Luôn báo rõ cặp ngôn ngữ, chế độ dịch (nếu có), tên các tài liệu quy tắc đã áp dụng, cảnh báo hậu kiểm và danh sách `NOTES TO VERIFY` (nếu có).",
		"- Khi kết quả dịch có `downloadUrl` và `downloadFileName`, **BẮT BUỘC** đặt ngay 1 liên kết tải tệp rõ ràng `[Tải xuống <downloadFileName>](<downloadUrl>)` ở đầu câu trả lời và nhắc người dùng có thể bấm nút **Tải xuống `.docx`** nổi ngay bên dưới tin nhắn. **TUYỆT ĐỐI KHÔNG** chỉ in mã UUID `downloadId` trần."
	].join("\n");
}
function buildPreStepReminderText(docs, opts) {
	const summary = summarizeEnabledRuleDocs(docs);
	const lines = [REMINDER_TAG_PREFIX];
	if (opts.isRuleStore) lines.push("Người dùng đang yêu cầu nạp hoặc quản lý tài liệu trong **Kho quy tắc dịch** của plugin `@sungroup/gaip-translation`:", `- Nạp tệp đính kèm (\`.docx\`, \`.md\`, \`.txt\`, \`.xlsx\`, \`.zip\`), thư mục, Google Docs công khai hoặc Markdown dán trực tiếp: GỌI TRỰC TIẾP \`${TOOL_NAMES.IMPORT_RULE}\` (tự động nhận diện ngôn ngữ \`en, vi, zh, zh-hans, zh-hant, ko, ja, ru, fr, th, hi, ar, all\` và vai trò).`, `- Xem danh sách / bật-tắt / sửa ngôn ngữ-vai trò / xóa tài liệu trong kho: GỌI TRỰC TIẾP \`${TOOL_NAMES.MANAGE_RULES}\` (\`list | toggle | update | delete\`).`, "- TUYỆT ĐỐI KHÔNG bảo người dùng là không thể nạp qua chat, và KHÔNG chỉ lưu tệp quy tắc vào thư mục workspace thay vì gọi `translation_import_rule`.");
	if (opts.isTranslation) lines.push("Người dùng vừa yêu cầu dịch thuật. Bắt buộc sử dụng bộ công cụ dịch của plugin `@sungroup/gaip-translation` để tuân thủ Kho tài liệu quy tắc, Glossary và hậu kiểm:", `- Copy-paste văn bản: \`${TOOL_NAMES.TRANSLATE_TEXT}\``, `- Đường dẫn web hoặc Google Docs công khai: \`${TOOL_NAMES.TRANSLATE_URL}\``, `- Tệp \`.docx\` đính kèm hoặc Google Docs: \`${TOOL_NAMES.TRANSLATE_DOCX}\``, `- Tra cứu quy tắc: \`${TOOL_NAMES.GET_RULES}\` | Xuất Word: \`${TOOL_NAMES.EXPORT_DOCX}\``, "- Khi kết quả dịch có `downloadUrl` và `downloadFileName`, BẮT BUỘC đặt ngay liên kết `[Tải xuống <downloadFileName>](<downloadUrl>)` ở đầu câu trả lời (KHÔNG chỉ in mã UUID `downloadId` trần).");
	lines.push(`Tài liệu quy tắc đang bật: ${summary}.`, "</system-reminder>");
	return lines.join("\n");
}
const TRANSLATION_SYSTEM_PROMPT_TEXT = [
	"## Kho quy tắc dịch & Công cụ Dịch thuật (`@sungroup/gaip-translation`)",
	`- Khi người dùng đính kèm tài liệu quy tắc/bảng thuật ngữ (\`.docx\`, \`.md\`, \`.txt\`, \`.xlsx\`, \`.zip\`), truyền đường dẫn thư mục, dán link Google Docs công khai hoặc dán Markdown và yêu cầu thêm/cập nhật vào **Kho quy tắc dịch**, hãy gọi trực tiếp công cụ \`${TOOL_NAMES.IMPORT_RULE}\` (KHÔNG từ chối và KHÔNG chỉ lưu tệp rời vào workspace).`,
	`- Để liệt kê, bật/tắt, đổi cặp ngôn ngữ/vai trò hoặc xóa tài liệu trong **Kho quy tắc dịch**, gọi \`${TOOL_NAMES.MANAGE_RULES}\` (\`list\`, \`toggle\`, \`update\`, \`delete\`).`,
	`- Hỗ trợ ngôn ngữ: \`en\`, \`vi\`, \`zh\`, \`zh-hans\` (Trung Giản thể), \`zh-hant\` (Trung Phồn thể), \`ko\`, \`ja\`, \`ru\`, \`fr\`, \`th\` (Thái), \`hi\` (Hindi), \`ar\` (Ả Rập) và \`all\` (dùng chung mọi ngôn ngữ).`
].join("\n");
/**
* Registers a concise static prompt section on `ctx.systemPrompt` so the model
* always knows it can import and manage translation rules directly via chat tools.
*/
function registerTranslationSystemPrompt(ctx) {
	return ctx.systemPrompt.section({
		name: TRANSLATION_SYSTEM_PROMPT_SECTION,
		order: TRANSLATION_PROMPT_SECTION_ORDER,
		text: TRANSLATION_SYSTEM_PROMPT_TEXT,
		interpolate: false
	});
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
			whenToUse: "Sử dụng khi người dùng yêu cầu dịch văn bản, link web, Google Docs công khai hoặc tệp .docx đính kèm theo Kho quy tắc dịch, gõ lệnh /dich, hoặc yêu cầu nạp/cập nhật/quản lý tệp quy tắc (.docx, .md, .txt, .xlsx, .zip) trong Kho quy tắc dịch.",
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
* `<system-reminder>` ONLY when the latest user message expresses translation or
* rule-store management intent and no `translation_*` tool has run in the current turn yet.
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
		const text = extractMessageText(latestUser);
		const isTranslation = detectTranslationIntent(text);
		const isRuleStore = detectRuleStoreIntent(text);
		if (!isTranslation && !isRuleStore) return decision;
		payload.signal?.throwIfAborted();
		const docs = await ruleStore.listDocs({ enabledOnly: true });
		payload.signal?.throwIfAborted();
		const reminder = createUserMessage({
			content: [{
				type: "text",
				text: buildPreStepReminderText(docs, {
					isTranslation,
					isRuleStore
				})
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
//#region src/api/grammarly.ts
/** Official Grammarly Writing Score API integration. Credentials remain on the host. */
const SCORES = "https://api.grammarly.com/ecosystem/api/v2/scores";
const TOKEN = "https://auth.grammarly.com/v4/api/oauth2/token";
var GrammarlyError = class extends Error {
	constructor(code) {
		super(code);
		this.code = code;
	}
};
function object(value) {
	if (!value || typeof value !== "object" || Array.isArray(value)) throw new GrammarlyError("PROVIDER_ERROR");
	return value;
}
async function json(response) {
	if (!response.ok) throw new GrammarlyError(response.status === 401 || response.status === 403 ? "PROVIDER_ACCESS" : "PROVIDER_ERROR");
	try {
		return object(await response.json());
	} catch {
		throw new GrammarlyError("PROVIDER_ERROR");
	}
}
/** Submit one explicitly requested document and wait for its provider score. */
async function scoreWithGrammarly(credentials, document, filename, signal, fetchImpl = fetch) {
	const deadline = AbortSignal.any([signal, AbortSignal.timeout(9e4)]);
	const tokenData = await json(await fetchImpl(TOKEN, {
		method: "POST",
		redirect: "error",
		signal: deadline,
		headers: { "content-type": "application/x-www-form-urlencoded" },
		body: new URLSearchParams({
			grant_type: "client_credentials",
			client_id: credentials.clientId,
			client_secret: credentials.clientSecret,
			scope: "scores-api:read, scores-api:write"
		})
	}));
	if (typeof tokenData.access_token !== "string" || !tokenData.access_token) throw new GrammarlyError("PROVIDER_ERROR");
	const headers = {
		authorization: `Bearer ${tokenData.access_token}`,
		accept: "application/json",
		"user-agent": "GAIP translation"
	};
	const created = await json(await fetchImpl(SCORES, {
		method: "POST",
		redirect: "error",
		signal: deadline,
		headers: {
			...headers,
			"content-type": "application/json"
		},
		body: JSON.stringify({ filename })
	}));
	if (typeof created.score_request_id !== "string" || !/^[a-zA-Z0-9-]{1,100}$/.test(created.score_request_id) || typeof created.file_upload_url !== "string") throw new GrammarlyError("PROVIDER_ERROR");
	const upload = new URL(created.file_upload_url);
	if (upload.protocol !== "https:" || upload.username || upload.password || upload.port || !/^prod-writingscore-file-upload\.s3(?:-external-1|[.-][a-z0-9-]+)?\.amazonaws\.com$/.test(upload.hostname)) throw new GrammarlyError("PROVIDER_ERROR");
	if (!(await fetchImpl(upload, {
		method: "PUT",
		redirect: "error",
		signal: deadline,
		body: Buffer.from(document)
	})).ok) throw new GrammarlyError("PROVIDER_ERROR");
	for (;;) {
		const result = await json(await fetchImpl(`${SCORES}/${encodeURIComponent(created.score_request_id)}`, {
			headers,
			redirect: "error",
			signal: deadline
		}));
		if (result.status === "COMPLETED") {
			if (result.score === null) throw new GrammarlyError("NO_SCORE");
			const score = object(result.score).general_score;
			if (typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > 1) throw new GrammarlyError("PROVIDER_ERROR");
			return score;
		}
		if (result.status !== "PENDING") throw new GrammarlyError("PROVIDER_ERROR");
		await new Promise((resolve, reject) => {
			if (deadline.aborted) return reject(new GrammarlyError("TIMEOUT"));
			const timer = setTimeout(() => {
				deadline.removeEventListener("abort", abort);
				resolve();
			}, 2e3);
			function abort() {
				clearTimeout(timer);
				reject(new GrammarlyError("TIMEOUT"));
			}
			deadline.addEventListener("abort", abort, { once: true });
		});
	}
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
function escapeRegExp$1(value) {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
/**
* Build a Unicode-aware global RegExp for matching a term in Latin/Vietnamese
* (with word-boundary lookarounds) or CJK scripts (direct substring match).
*/
function buildTermRegExp(term, caseSensitive) {
	const trimmed = term.trim();
	const escaped = escapeRegExp$1(trimmed);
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
const DISPLAY_NAMES = {
	auto: "Tự động",
	all: "Tất cả ngôn ngữ (Dùng chung)",
	vi: "Tiếng Việt",
	en: "Tiếng Anh",
	zh: "Tiếng Trung",
	"zh-hans": "Tiếng Trung (Giản thể)",
	"zh-hant": "Tiếng Trung (Phồn thể)",
	ko: "Tiếng Hàn",
	ja: "Tiếng Nhật",
	ru: "Tiếng Nga",
	fr: "Tiếng Pháp",
	de: "Tiếng Đức",
	es: "Tiếng Tây Ban Nha",
	th: "Tiếng Thái",
	hi: "Tiếng Hindi",
	ar: "Tiếng Ả Rập"
};
/**
* Removes Vietnamese diacritics and normalizes whitespace/case for fuzzy matching.
*/
function foldAscii(input) {
	return input.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().trim();
}
function cleanPhrase(folded) {
	return folded.replace(/[()[\]{}–—/_|,:;]+/g, " ").replace(/\s*-\s*/g, " ").replace(/\s+/g, " ").trim();
}
const SINGLE_LANG_ALIASES = [
	{
		code: "auto",
		patterns: [
			"auto",
			"tu dong",
			"tu dong nhan dien",
			"detect",
			"auto detect"
		]
	},
	{
		code: "all",
		patterns: [
			"*",
			"all",
			"any",
			"tat ca",
			"tat ca ngon ngu",
			"tat ca ngon ngu dung chung",
			"moi ngon ngu",
			"dung chung",
			"universal",
			"global",
			"all languages",
			"all language",
			"da ngon ngu",
			"multilingual"
		]
	},
	{
		code: "zh-hans",
		patterns: [
			"zh-hans",
			"zh_hans",
			"zh hans",
			"zh-cn",
			"zh_cn",
			"zh cn",
			"zh-sg",
			"zh_sg",
			"zh sg",
			"zh-hans-cn",
			"zh-hans-sg",
			"zh-chs",
			"chs",
			"gian the",
			"trung gian the",
			"tieng trung gian the",
			"tieng trung gian the zh hans",
			"simplified",
			"simplified chinese",
			"chinese simplified",
			"trung quoc dai luc"
		]
	},
	{
		code: "zh-hant",
		patterns: [
			"zh-hant",
			"zh_hant",
			"zh hant",
			"zh-tw",
			"zh_tw",
			"zh tw",
			"zh-hk",
			"zh_hk",
			"zh hk",
			"zh-mo",
			"zh_mo",
			"zh mo",
			"zh-hant-tw",
			"zh-hant-hk",
			"zh-cht",
			"cht",
			"phon the",
			"trung phon the",
			"tieng trung phon the",
			"tieng trung phon the dai",
			"tieng trung phon the dai zh hant",
			"tieng dai",
			"dai",
			"dai loan",
			"tieng dai loan",
			"traditional",
			"traditional chinese",
			"chinese traditional",
			"taiwanese"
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
			"thai lan",
			"thailand"
		]
	},
	{
		code: "hi",
		patterns: [
			"hi",
			"hin",
			"hindi",
			"tieng hindi",
			"an do",
			"tieng an do"
		]
	},
	{
		code: "ar",
		patterns: [
			"ar",
			"ara",
			"arabic",
			"a rap",
			"tieng a rap",
			"arap",
			"tieng arap",
			"msa",
			"modern standard arabic"
		]
	}
];
const PAIR_TOKEN_TO_CODE = {
	"zh-hans": "zh-hans",
	zh_hans: "zh-hans",
	"zh-cn": "zh-hans",
	"zh-sg": "zh-hans",
	"simplified chinese": "zh-hans",
	"trung gian the": "zh-hans",
	"gian the": "zh-hans",
	"zh-hant": "zh-hant",
	zh_hant: "zh-hant",
	"zh-tw": "zh-hant",
	"zh-hk": "zh-hant",
	"traditional chinese": "zh-hant",
	"trung phon the": "zh-hant",
	"phon the": "zh-hant",
	"tieng dai": "zh-hant",
	"a rap": "ar",
	"tay ban nha": "es",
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
	thai: "th",
	hi: "hi",
	hindi: "hi",
	ar: "ar",
	arabic: "ar",
	arap: "ar"
};
function escapeRegExp(str) {
	return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
/**
* Normalizes a language code, locale tag (e.g., `vi-VN`, `en-US`, `zh-CN`, `zh-TW`, `zh-Hans`, `zh-Hant`),
* Vietnamese/English language name (e.g., `"tiếng anh"`, `"tiếng thái"`, `"tiếng ả rập"`, `"giản thể"`, `"tiếng đài"`),
* universal markers (`"*"`, `"all"`, `"dùng chung"`, `"mọi ngôn ngữ"`),
* or pair shorthand (e.g., `"viet-anh"` -> `"en"`, `"vi-zh-hans"` -> `"zh-hans"`) into a canonical code.
*/
function normalizeLangCode(input) {
	const raw = input.trim();
	if (!raw) return "auto";
	if (raw === "*") return "all";
	if (/简体|簡體/.test(raw)) return "zh-hans";
	if (/繁體|繁体|正體/.test(raw)) return "zh-hant";
	const folded = foldAscii(raw);
	const cleaned = cleanPhrase(folded);
	if (/^zh[-_](?:hans(?:[-_][a-z]{2})?|cn|sg|chs)$/.test(folded)) return "zh-hans";
	if (/^zh[-_](?:hant(?:[-_][a-z]{2})?|tw|hk|mo|cht)$/.test(folded)) return "zh-hant";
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
		].includes(second) || first === "th" && second === "th" || first === "hi" && second === "in" || first === "ar" && [
			"sa",
			"ae",
			"eg",
			"qa",
			"kw",
			"bh",
			"om",
			"jo",
			"lb",
			"xa"
		].includes(second)) return first;
		const srcCode = PAIR_TOKEN_TO_CODE[first];
		const tgtCode = PAIR_TOKEN_TO_CODE[second];
		if (srcCode && tgtCode && srcCode !== tgtCode) return tgtCode;
	}
	const pairMatch = folded.match(/^([a-z]+)\s*(?:-|–|—|_|->|=>|→|\bto\b|\bsang\b)\s*([a-z]+(?:[-_][a-z]+)?)$/);
	if (pairMatch) {
		const srcCode = PAIR_TOKEN_TO_CODE[pairMatch[1]];
		const tgtCode = PAIR_TOKEN_TO_CODE[pairMatch[2]];
		if (srcCode && tgtCode && srcCode !== tgtCode) return tgtCode;
	}
	const candidates = [
		folded,
		cleaned,
		folded.replace(/^tieng\s+/, ""),
		cleaned.replace(/^tieng\s+/, "")
	];
	for (const candidate of candidates) {
		if (!candidate) continue;
		for (const entry of SINGLE_LANG_ALIASES) if (entry.patterns.includes(candidate)) return entry.code;
	}
	const bcpMatch = folded.match(/^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/);
	if (bcpMatch) return bcpMatch[0];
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
/**
* Recognizes a target language code from a glossary table column header cell
* (e.g., `"Tiếng Nga (RU)"` -> `"ru"`, `"Tiếng Trung Giản thể (ZH-Hans)"` -> `"zh-hans"`,
* `"Tiếng Đài"` -> `"zh-hant"`, `"Tiếng Ả Rập (AR)"` -> `"ar"`).
* Returns `null` for non-language columns (`STT`, `ACC quản trị`, `Ghi chú`, etc.).
*/
function detectColumnLangCode(headerCell) {
	const raw = headerCell.trim();
	if (!raw) return null;
	if (/简体|簡體/.test(raw)) return "zh-hans";
	if (/繁體|繁体|正體/.test(raw)) return "zh-hant";
	const folded = foldAscii(raw);
	const cleaned = cleanPhrase(folded);
	if (!cleaned) return null;
	if (/\bzh[-_\s]?hans\b/.test(folded) || /\bsimplified\b/.test(cleaned) || /\bgian the\b/.test(cleaned)) return "zh-hans";
	if (/\bzh[-_\s]?hant\b/.test(folded) || /\btraditional\b/.test(cleaned) || /\bphon the\b/.test(cleaned) || /\btieng dai\b/.test(cleaned) || /\bdai loan\b/.test(cleaned) || cleaned === "dai") {
		if (/\btieng trung\b/.test(cleaned) && !/\bphon the\b/.test(cleaned) && !/\bzh[-_\s]?hant\b/.test(folded)) return "zh";
		return "zh-hant";
	}
	const parenCodeMatch = folded.match(/\(([a-z]{2}(?:-[a-z]{4})?)\)/);
	if (parenCodeMatch) {
		const code = normalizeLangCode(parenCodeMatch[1]);
		if (DISPLAY_NAMES[code] && code !== "auto" && code !== "all") return code;
	}
	for (const matcher of [
		{
			code: "vi",
			re: /^(?:tieng viet|vietnamese|vi)$/
		},
		{
			code: "en",
			re: /^(?:tieng anh|english|en)(?:\s+.*)?$/
		},
		{
			code: "ru",
			re: /^(?:tieng nga|russian|ru)(?:\s+.*)?$/
		},
		{
			code: "ko",
			re: /^(?:tieng han|korean|ko)(?:\s+.*)?$/
		},
		{
			code: "ja",
			re: /^(?:tieng nhat|japanese|ja)(?:\s+.*)?$/
		},
		{
			code: "fr",
			re: /^(?:tieng phap|french|fr)(?:\s+.*)?$/
		},
		{
			code: "de",
			re: /^(?:tieng duc|german|de)(?:\s+.*)?$/
		},
		{
			code: "es",
			re: /^(?:tieng tay ban nha|spanish|es)(?:\s+.*)?$/
		},
		{
			code: "th",
			re: /^(?:tieng thai|thai|th)(?:\s+.*)?$/
		},
		{
			code: "hi",
			re: /^(?:tieng hindi|hindi|hi)(?:\s+.*)?$/
		},
		{
			code: "ar",
			re: /^(?:tieng a rap|tieng arap|arabic|ar)(?:\s+.*)?$/
		},
		{
			code: "zh",
			re: /^(?:tieng trung|tieng hoa|chinese|mandarin|zh)(?:\s+.*)?$/
		}
	]) if (matcher.re.test(cleaned)) return matcher.code;
	return null;
}
const PAIR_TOKEN_PATTERN = Object.keys(PAIR_TOKEN_TO_CODE).sort((a, b) => b.length - a.length).map(escapeRegExp).join("|");
const EXPLICIT_PAIR_REGEX = new RegExp(`(?:^|[^a-z0-9])(${PAIR_TOKEN_PATTERN})\\s*(?:-|–|—|_|->|=>|→|/|\\bto\\b|\\bsang\\b)\\s*(${PAIR_TOKEN_PATTERN})(?:$|[^a-z0-9])`, "i");
const TIENG_PAIR_REGEX = new RegExp(`tieng\\s+(${PAIR_TOKEN_PATTERN})\\s*(?:-|–|—|->|=>|→|\\bsang\\b|\\bto\\b)\\s*(?:tieng\\s+)?(${PAIR_TOKEN_PATTERN})(?:$|[^a-z0-9])`, "i");
const UNIVERSAL_FILENAME_RE = /(?:^|[-_\s.])(?:general[-_\s]?rules|universal[-_\s]?rules|common[-_\s]?rules|all[-_\s]?lang(?:uage)?s?|multilingual|da[-_\s]?ngon[-_\s]?ngu|intl[-_\s]?core|international[-_\s]?(?:glossary|rules|core|guide)|dung[-_\s]?chung|moi[-_\s]?ngon[-_\s]?ngu)(?:$|[-_\s.])/i;
const UNIVERSAL_TEXT_RE = /(?:\ball\s+languages\b|\binternational\s+languages\b|\bmultilingual\b|\bda\s+ngon\s+ngu\b|\btat\s+ca\s+ngon\s+ngu\b|\bmoi\s+ngon\s+ngu\b|\bdung\s+chung\b|\bten\s+rieng\s+quoc\s+te\b|\btrich\s+luc\s+quoc\s+te\b|\binternational\s+glossary\b)/i;
const FILENAME_SOURCE_PREFIX_RE = /^(vi|en|zh|ko|ja|ru|fr|th|hi|ar)[-_]/i;
function inferUniversalSourceLang(fileName, title, sampleText) {
	const prefixMatch = foldAscii(fileName.replace(/^.*[\\/]/, "")).match(FILENAME_SOURCE_PREFIX_RE);
	if (prefixMatch) return normalizeLangCode(prefixMatch[1]);
	const combined = foldAscii(`${title ?? ""}\n${(sampleText ?? "").slice(0, 1500)}`);
	if (/\btieng viet\b/.test(combined) || /\bviet\s*(?:->|→|-|to|sang)\b/.test(combined) || /\bquoc te\b/.test(combined) || /\bphu quoc\b/.test(combined)) return "vi";
	return "auto";
}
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
* Detects a `(sourceLang, targetLang)` pair (including universal `targetLang: 'all'`
* and separate `zh-hans` / `zh-hant`, `th`, `hi`, `ar`) from filename, document title,
* and an optional text sample. Defaults to `{ sourceLang: 'vi', targetLang: 'en' }`.
*/
function detectLanguagePairFromText(fileName, title, sampleText) {
	const baseName = fileName.replace(/^.*[\\/]/, "");
	const foldedFileName = foldAscii(baseName);
	const foldedTitle = foldAscii(title ?? "");
	const foldedSample = foldAscii((sampleText ?? "").slice(0, 1200));
	if (UNIVERSAL_FILENAME_RE.test(foldedFileName)) return {
		sourceLang: inferUniversalSourceLang(baseName, title, sampleText),
		targetLang: "all"
	};
	const filePair = extractPairFromCandidate(baseName);
	if (filePair) return filePair;
	if (foldedTitle && UNIVERSAL_TEXT_RE.test(foldedTitle)) return {
		sourceLang: inferUniversalSourceLang(baseName, title, sampleText),
		targetLang: "all"
	};
	const titlePair = extractPairFromCandidate(title ?? "");
	if (titlePair) return titlePair;
	if (foldedSample && UNIVERSAL_TEXT_RE.test(foldedSample.slice(0, 500))) return {
		sourceLang: inferUniversalSourceLang(baseName, title, sampleText),
		targetLang: "all"
	};
	const samplePair = extractPairFromCandidate((sampleText ?? "").slice(0, 1e3));
	if (samplePair) return samplePair;
	return {
		sourceLang: "vi",
		targetLang: "en"
	};
}
const REFERENCE_HINT_RE = /(?:^|[-_\s.])(?:sample|example|reference|tham[-_\s]?chieu|bai[-_\s]?mau|style[-_\s]?sample|voice[-_\s]?sample)(?:$|[-_\s.])/i;
const RULE_HINT_RE = /(?:^|[-_\s.])(?:rule|rules|guide|glossary|quy[-_\s]?tac|huong[-_\s]?dan|thuat[-_\s]?ngu|prompt|checklist)(?:$|[-_\s.])/i;
/**
* Infers whether an uploaded document acts as an authoritative `'rule'` document
* or a lower-priority `'reference'` style sample from its filename and title.
*/
function detectRuleDocRole(fileName, title) {
	const combined = `${foldAscii(fileName.replace(/^.*[\\/]/, ""))} ${foldAscii(title ?? "")}`;
	if (RULE_HINT_RE.test(combined)) return "rule";
	if (REFERENCE_HINT_RE.test(combined)) return "reference";
	return "rule";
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
const OLE2_MAGIC$1 = [
	208,
	207,
	17,
	224
];
const ZIP_MAGIC_0$2 = 80;
const ZIP_MAGIC_1$2 = 75;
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
	return base.replace(/\.(docx|xlsx|md|markdown|txt)$/i, "").trim() || base || "Untitled Rule Document";
}
function inferFormatFromFileName(fileName) {
	const lower = fileName.toLowerCase();
	if (lower.endsWith(".docx")) return "docx";
	if (lower.endsWith(".xlsx")) return "xlsx";
	if (lower.endsWith(".md") || lower.endsWith(".markdown")) return "md";
	return "txt";
}
function hasOle2Magic(buffer) {
	if (buffer.length < 4) return false;
	return buffer[0] === OLE2_MAGIC$1[0] && buffer[1] === OLE2_MAGIC$1[1] && buffer[2] === OLE2_MAGIC$1[2] && buffer[3] === OLE2_MAGIC$1[3];
}
function hasZipMagic(buffer) {
	if (buffer.length < 4) return false;
	return buffer[0] === ZIP_MAGIC_0$2 && buffer[1] === ZIP_MAGIC_1$2;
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
function classifySectionKind(heading, tablesCount, tableRowsCount, indexedTermsCount = 0) {
	const h = foldLower(heading);
	if (/\bprompt\b/.test(h) || h.includes("system prompt") || h.includes("muc 11") || /^11\./.test(h)) return "prompt";
	if (h.includes("glossary") || h.includes("thuat ngu") || h.includes("ten thuong hieu") || h.includes("bang tu") || h.includes("ten rieng") || h.includes("trich luc")) return "glossary";
	if (!(tablesCount >= 3 && tableRowsCount >= 30) && (h.includes("nhay cam") || h.includes("chu quyen") || h.includes("chinh tri") || h.includes("ton giao") || h.includes("sensitive") || h.includes("sovereignty"))) return "sensitive";
	if (tablesCount >= 2 && tableRowsCount >= 12) return "glossary";
	if (h.includes("cach dung") || h.includes("chuan") || h.includes("che do") || h.includes("quy uoc") || h.includes("chinh ta") || h.includes("dinh dang") || h.includes("van phong") || h.includes("dia gioi") || h.includes("loi thuong gap") || h.includes("checklist") || h.includes("style") || h.includes("format") || h.includes("rule") || h.includes("convention") || h.includes("accuracy") || h.includes("priority") || h.includes("self-check")) return "core";
	if (tablesCount >= 1 && tableRowsCount >= 8 && indexedTermsCount >= 6) return "glossary";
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
function isEmptyPlaceholderCell(value) {
	const trimmed = value.trim();
	if (!trimmed) return true;
	return /^(?:—|–|-+|n\/a|none|null)$/i.test(trimmed);
}
function stripOuterEmphasis(value) {
	return value.trim().replace(/^\*\*([\s\S]+)\*\*$/, "$1").replace(/^\*([\s\S]+)\*$/, "$1").replace(/^`([\s\S]+)`$/, "$1").trim();
}
function parseCellWithInlineAvoid(raw) {
	const trimmed = raw.trim();
	if (!trimmed) return { value: "" };
	const match = trimmed.match(/\s*\*?\(\s*(?:kh[oô]ng\s+d[uù]ng|tr[aá]nh\s+d[uù]ng|c[aấ]m\s+d[iị]ch\s+l[aà]|c[aấ]m\s+d[uù]ng|never(?:\s+use)?|do\s+not\s+use)\s+([^)]+?)\s*\)\*?\s*$/iu);
	if (match) {
		const cleanValue = stripOuterEmphasis(trimmed.slice(0, match.index).trim());
		const avoid = stripOuterEmphasis(match[1].trim());
		return {
			value: cleanValue,
			...avoid ? { avoid } : {}
		};
	}
	return { value: stripOuterEmphasis(trimmed) };
}
function indexTableRows(rows, sectionHeading) {
	if (rows.length < 2) return [];
	const rawHeader = rows[0];
	const header = rawHeader.map((c) => foldLower(c));
	const colCount = header.length;
	const c0 = header[0] ?? "";
	const c1 = header[1] ?? "";
	const c2 = header[2] ?? "";
	const c3 = header[3] ?? "";
	if (!c0 || c0 === "#" || c0 === "stt" || c1 === "khuon cau" || c1.includes("quy chuan") && c2.includes("vi du") || c1.includes("glossary hien tai") && c2.includes("profile")) return [];
	const results = [];
	const pushRow = (source, target, opts) => {
		const cleanSource = stripOuterEmphasis(source);
		const cleanTarget = target.trim();
		if (!cleanSource) return;
		const cleanAvoid = opts?.avoid?.trim() || void 0;
		const cleanNote = opts?.note?.trim() || void 0;
		const keepOriginal = opts?.keepOriginal ?? (cleanTarget.length > 0 && cleanSource.toLowerCase() === cleanTarget.toLowerCase());
		results.push({
			source: cleanSource,
			target: cleanTarget,
			...opts?.targetLang ? { targetLang: opts.targetLang } : {},
			...opts?.targetsByLang && Object.keys(opts.targetsByLang).length > 0 ? { targetsByLang: opts.targetsByLang } : {},
			...cleanAvoid ? { avoid: cleanAvoid } : {},
			...opts?.avoidByLang && Object.keys(opts.avoidByLang).length > 0 ? { avoidByLang: opts.avoidByLang } : {},
			...cleanNote ? { note: cleanNote } : {},
			sectionHeading,
			keepOriginal
		});
	};
	if (colCount >= 3) {
		const sourceColLang = detectColumnLangCode(rawHeader[0] ?? "");
		const detectedLangCols = [];
		for (let colIdx = 1; colIdx < colCount; colIdx++) {
			const lang = detectColumnLangCode(rawHeader[colIdx] ?? "");
			if (lang && lang !== sourceColLang) detectedLangCols.push({
				colIdx,
				lang
			});
		}
		const hasExplicitZhHant = detectedLangCols.some((c) => c.lang === "zh-hant");
		const hasExplicitZhHans = detectedLangCols.some((c) => c.lang === "zh-hans");
		const normalizedLangCols = detectedLangCols.map((col) => col.lang === "zh" && hasExplicitZhHant && !hasExplicitZhHans ? {
			...col,
			lang: "zh-hans"
		} : col);
		if (new Set(normalizedLangCols.map((c) => c.lang)).size >= 2) {
			for (let i = 1; i < rows.length; i++) {
				const r = rows[i];
				const parsedSource = parseCellWithInlineAvoid(r[0] ?? "");
				if (!parsedSource.value || isEmptyPlaceholderCell(parsedSource.value)) continue;
				const targetsByLang = {};
				const avoidByLang = {};
				for (const col of normalizedLangCols) {
					const rawCell = (r[col.colIdx] ?? "").trim();
					if (isEmptyPlaceholderCell(rawCell)) continue;
					const parsedCell = parseCellWithInlineAvoid(rawCell);
					if (parsedCell.value && !isEmptyPlaceholderCell(parsedCell.value)) {
						if (!targetsByLang[col.lang]) targetsByLang[col.lang] = parsedCell.value;
					}
					if (parsedCell.avoid && !avoidByLang[col.lang]) avoidByLang[col.lang] = parsedCell.avoid;
				}
				const targetEntries = Object.entries(targetsByLang);
				if (targetEntries.length === 0) continue;
				const summaryTarget = targetEntries.map(([lang, val]) => `${lang.toUpperCase()}: ${val}`).join(" | ");
				pushRow(parsedSource.value, summaryTarget, {
					targetsByLang,
					...Object.keys(avoidByLang).length > 0 ? { avoidByLang } : {},
					keepOriginal: false
				});
			}
			return results;
		}
	}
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
			const rawTarget = (r[1] ?? "").trim();
			if (isEmptyPlaceholderCell(rawTarget)) continue;
			const parsedSource = parseCellWithInlineAvoid(r[0] ?? "");
			const parsedTarget = parseCellWithInlineAvoid(rawTarget);
			pushRow(parsedSource.value, parsedTarget.value, { avoid: parsedTarget.avoid });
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
	const explicitSource = meta.sourceLang?.trim();
	const explicitTarget = meta.targetLang?.trim();
	const normalizedExplicitTarget = explicitTarget ? normalizeLangCode(explicitTarget) : void 0;
	const sourceLang = explicitSource ? normalizeLangCode(explicitSource) : detectedPair.sourceLang;
	const targetLang = normalizedExplicitTarget && normalizedExplicitTarget !== "auto" ? normalizedExplicitTarget : detectedPair.targetLang;
	const role = meta.role ?? detectRuleDocRole(meta.fileName, resolvedTitle);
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
		const sectionTerms = [];
		for (const table of bucket.tables) {
			const indexed = indexTableRows(table.rows, bucket.heading);
			sectionTerms.push(...indexed);
			allIndexedTerms.push(...indexed);
		}
		const kind = classifySectionKind(bucket.heading, tablesCount, tableRowsCount, sectionTerms.length);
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
	}
	const indexedTerms = deduplicateTerms(allIndexedTerms);
	const detectedModes = detectModesFromBlocks(blocks, rawMarkdown);
	const doc = {
		id: meta.id?.trim() || `doc-${randomUUID()}`,
		title: resolvedTitle,
		fileName: meta.fileName.trim() || "rule-document.md",
		sourceLang,
		targetLang,
		role,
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
	return buildRuleDocumentFromBlocks(blocks, normalizedText, meta, inferredFormat === "docx" || inferredFormat === "xlsx" ? "md" : inferredFormat);
}

//#endregion
//#region src/rules/xlsx-parser.ts
const OLE2_MAGIC = [
	208,
	207,
	17,
	224
];
const ZIP_MAGIC_0$1 = 80;
const ZIP_MAGIC_1$1 = 75;
const xlsxXmlParser = new XMLParser({
	ignoreAttributes: false,
	attributeNamePrefix: "@_",
	parseTagValue: false,
	trimValues: false
});
function asArray(value) {
	if (value === void 0 || value === null) return [];
	return Array.isArray(value) ? value : [value];
}
function extractXmlTextValue(node) {
	if (node === void 0 || node === null) return "";
	if (typeof node === "string" || typeof node === "number" || typeof node === "boolean") return String(node);
	if (typeof node === "object") {
		const rec = node;
		if (rec["#text"] !== void 0) return String(rec["#text"]);
	}
	return "";
}
function extractRichText(container) {
	if (!container || typeof container !== "object") return extractXmlTextValue(container);
	const rec = container;
	if (rec.t !== void 0) return extractXmlTextValue(rec.t);
	if (rec.r !== void 0) return asArray(rec.r).map((run) => {
		if (!run || typeof run !== "object") return "";
		return extractXmlTextValue(run.t);
	}).join("");
	return "";
}
function normalizeCellText(value) {
	return value.replace(/\r\n?/g, "\n").split("\n").map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean).join("; ").trim();
}
/**
* Decodes an Excel A1-style column reference (`"A1"`, `"AA21"`) into a zero-based column index.
*/
function decodeColIndex(cellRef, fallbackIdx) {
	if (!cellRef) return fallbackIdx;
	const match = cellRef.match(/^([A-Za-z]+)/);
	if (!match) return fallbackIdx;
	const letters = match[1].toUpperCase();
	let col = 0;
	for (let i = 0; i < letters.length; i++) col = col * 26 + (letters.charCodeAt(i) - 64);
	return col - 1;
}
function parseSharedStrings(xmlBytes) {
	if (!xmlBytes || xmlBytes.length === 0) return [];
	try {
		const xml = strFromU8(xmlBytes);
		return asArray(xlsxXmlParser.parse(xml).sst?.si).map((si) => extractRichText(si));
	} catch {
		return [];
	}
}
function normalizeWorkbookTarget(target) {
	const cleaned = target.replace(/\\/g, "/").replace(/^\/+/, "");
	if (cleaned.startsWith("xl/")) return cleaned;
	if (cleaned.startsWith("../")) return cleaned.replace(/^\.\.\//, "");
	return `xl/${cleaned}`;
}
function resolveSheetTargets(files) {
	const wbBytes = files["xl/workbook.xml"];
	if (!wbBytes || wbBytes.length === 0) throw new RuleDocParseError("INVALID_XLSX", "Archive is missing xl/workbook.xml.");
	const wbParsed = xlsxXmlParser.parse(strFromU8(wbBytes));
	const relMap = /* @__PURE__ */ new Map();
	const relsBytes = files["xl/_rels/workbook.xml.rels"];
	if (relsBytes && relsBytes.length > 0) {
		const relsParsed = xlsxXmlParser.parse(strFromU8(relsBytes));
		for (const rel of asArray(relsParsed.Relationships?.Relationship)) {
			const id = rel["@_Id"];
			const target = rel["@_Target"];
			if (id && target) relMap.set(id, normalizeWorkbookTarget(target));
		}
	}
	const resolved = [];
	const rawSheets = asArray(wbParsed.workbook?.sheets?.sheet);
	for (let i = 0; i < rawSheets.length; i++) {
		const sheet = rawSheets[i];
		const state = sheet["@_state"]?.toLowerCase();
		if (state === "hidden" || state === "veryhidden") continue;
		const name$1 = (sheet["@_name"] ?? `Sheet ${i + 1}`).trim() || `Sheet ${i + 1}`;
		const rId = sheet["@_r:id"] ?? sheet["@_id"];
		const relTarget = rId ? relMap.get(rId) : void 0;
		const fallbackPath = `xl/worksheets/sheet${i + 1}.xml`;
		const sheetPath = relTarget && files[relTarget] ? relTarget : files[fallbackPath] ? fallbackPath : void 0;
		if (sheetPath) resolved.push({
			name: name$1,
			path: sheetPath
		});
	}
	if (resolved.length === 0) {
		const sheetFiles = Object.keys(files).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k)).sort((a, b) => a.localeCompare(b, void 0, { numeric: true }));
		for (let i = 0; i < sheetFiles.length; i++) resolved.push({
			name: `Sheet ${i + 1}`,
			path: sheetFiles[i]
		});
	}
	return resolved;
}
function parseWorksheetRows(xmlBytes, sharedStrings) {
	const xml = strFromU8(xmlBytes);
	const parsed = xlsxXmlParser.parse(xml);
	const rows = [];
	for (const rawRow of asArray(parsed.worksheet?.sheetData?.row)) {
		const cells = asArray(rawRow.c);
		const rowMap = /* @__PURE__ */ new Map();
		let nextCol = 0;
		for (const cell of cells) {
			const colIdx = decodeColIndex(cell["@_r"], nextCol);
			nextCol = colIdx + 1;
			const cellType = cell["@_t"] ?? "";
			let text = "";
			if (cellType === "s") {
				const idx = Number(extractXmlTextValue(cell.v));
				if (Number.isInteger(idx) && idx >= 0 && idx < sharedStrings.length) text = sharedStrings[idx];
			} else if (cellType === "inlineStr") text = extractRichText(cell.is);
			else if (cellType === "b") {
				const rawBool = extractXmlTextValue(cell.v).trim();
				text = rawBool === "1" || rawBool.toLowerCase() === "true" ? "TRUE" : "FALSE";
			} else if (cellType === "e") text = "";
			else text = extractXmlTextValue(cell.v);
			const normalized = normalizeCellText(text);
			if (normalized) rowMap.set(colIdx, normalized);
		}
		if (rowMap.size > 0) rows.push(rowMap);
	}
	return rows;
}
function foldHeader(text) {
	return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().trim();
}
function isGenericSourceHeader(text) {
	const folded = foldHeader(text);
	return !folded || folded.includes("tieng viet") || folded === "vietnamese" || folded === "source" || folded === "term" || folded.includes("thuat ngu") || folded.includes("ban goc") || folded.includes("tu khoa");
}
function detectMultiLangHeaderRow(row) {
	const langCols = [];
	const distinctLangs = /* @__PURE__ */ new Set();
	const sortedCols = Array.from(row.keys()).sort((a, b) => a - b);
	for (const colIdx of sortedCols) {
		const code = detectColumnLangCode(row.get(colIdx) ?? "");
		if (code) {
			langCols.push(colIdx);
			distinctLangs.add(code);
		}
	}
	if (distinctLangs.size >= 2) return {
		langCols,
		firstLangCol: langCols[0]
	};
	return null;
}
function rowsToTrimmedTable(rows) {
	if (rows.length === 0) return [];
	const activeColsSet = /* @__PURE__ */ new Set();
	for (const row of rows) for (const [colIdx, val] of row.entries()) if (val.trim()) activeColsSet.add(colIdx);
	const activeCols = Array.from(activeColsSet).sort((a, b) => a - b);
	if (activeCols.length === 0) return [];
	return rows.map((row) => activeCols.map((colIdx) => row.get(colIdx) ?? ""));
}
function convertSheetToBlocks(sheet, includeSheetHeading) {
	const { name: name$1, rows } = sheet;
	if (rows.length === 0) return [];
	const multiLangHeaders = [];
	for (let i = 0; i < rows.length; i++) {
		const detected = detectMultiLangHeaderRow(rows[i]);
		if (detected) multiLangHeaders.push({
			rowIdx: i,
			...detected
		});
	}
	const blocks = [];
	if (multiLangHeaders.length >= 1) {
		const firstHeaderRowIdx = multiLangHeaders[0].rowIdx;
		const leadingRows = rows.slice(0, firstHeaderRowIdx);
		const firstMultiColIdx = leadingRows.findIndex((r) => r.size >= 2);
		if (firstMultiColIdx >= 0) {
			const introTable = rowsToTrimmedTable(leadingRows.slice(firstMultiColIdx));
			if (introTable.length >= 2 && introTable[0].length >= 2) {
				blocks.push({
					kind: "heading",
					level: 2,
					text: name$1
				});
				blocks.push({
					kind: "table",
					rows: introTable
				});
			}
		}
		for (let h = 0; h < multiLangHeaders.length; h++) {
			const current = multiLangHeaders[h];
			const endRowIdx = h + 1 < multiLangHeaders.length ? multiLangHeaders[h + 1].rowIdx : rows.length;
			const headerMap = rows[current.rowIdx];
			const dataMaps = rows.slice(current.rowIdx + 1, endRowIdx);
			let sourceCol = current.firstLangCol > 0 ? current.firstLangCol - 1 : 0;
			const headerCols = Array.from(headerMap.keys()).sort((a, b) => a - b);
			if (current.firstLangCol === 0) sourceCol = 0;
			else if (!dataMaps.some((r) => Boolean(r.get(sourceCol)?.trim()))) {
				for (let c = current.firstLangCol - 1; c >= 0; c--) if (dataMaps.some((r) => Boolean(r.get(c)?.trim()))) {
					sourceCol = c;
					break;
				}
			}
			const rawSourceHeader = headerMap.get(sourceCol) ?? "";
			const leftPrefixCell = sourceCol > 0 ? headerMap.get(sourceCol - 1) ?? "" : "";
			const isRomanOrNum = /^(?:[IVXLCDM]+|\d{1,2})\.?$/i.test(leftPrefixCell);
			let sectionHeading;
			let sourceColLabel;
			if (!isGenericSourceHeader(rawSourceHeader)) {
				sectionHeading = isRomanOrNum && leftPrefixCell ? `${leftPrefixCell.replace(/\.$/, "")}. ${rawSourceHeader}` : rawSourceHeader;
				sourceColLabel = "Tiếng Việt";
			} else {
				sectionHeading = multiLangHeaders.length > 1 ? `${name$1} (${h + 1})` : name$1;
				sourceColLabel = rawSourceHeader || "Tiếng Việt";
			}
			const candidateCols = new Set([sourceCol, ...current.langCols]);
			for (const colIdx of headerCols) {
				if (colIdx <= sourceCol || candidateCols.has(colIdx)) continue;
				if (dataMaps.some((r) => Boolean(r.get(colIdx)?.trim()))) candidateCols.add(colIdx);
			}
			const orderedCols = [sourceCol, ...Array.from(candidateCols).filter((c) => c !== sourceCol).sort((a, b) => a - b)];
			const tableRows = [orderedCols.map((colIdx, idx) => idx === 0 ? sourceColLabel : headerMap.get(colIdx) ?? `Col ${colIdx + 1}`)];
			for (const dataRow of dataMaps) {
				if (!(dataRow.get(sourceCol)?.trim() ?? "")) continue;
				const rowValues = orderedCols.map((colIdx) => dataRow.get(colIdx) ?? "");
				if (rowValues.slice(1).some((v) => v.trim().length > 0)) tableRows.push(rowValues);
			}
			if (tableRows.length >= 2) {
				blocks.push({
					kind: "heading",
					level: 2,
					text: sectionHeading
				});
				blocks.push({
					kind: "table",
					rows: tableRows
				});
			}
		}
		if (blocks.length > 0) return blocks;
	}
	let startIdx = 0;
	let sectionTitle = name$1;
	if (rows.length >= 3 && rows[0].size === 1 && rows[1].size >= 2) {
		const firstCell = Array.from(rows[0].values())[0];
		if (firstCell) {
			sectionTitle = firstCell;
			startIdx = 1;
		}
	}
	const trimmedTable = rowsToTrimmedTable(rows.slice(startIdx));
	if (trimmedTable.length === 0) return [];
	if (includeSheetHeading || sectionTitle !== name$1) blocks.push({
		kind: "heading",
		level: 2,
		text: sectionTitle
	});
	if (trimmedTable[0].length === 1) {
		for (const r of trimmedTable) if (r[0]) blocks.push({
			kind: "paragraph",
			text: r[0]
		});
	} else blocks.push({
		kind: "table",
		rows: trimmedTable
	});
	return blocks;
}
/**
* Parses an `.xlsx` workbook buffer using pure Node.js (`fflate` + `fast-xml-parser`)
* into a structured `RuleDocument` with Markdown tables, section headings, and
* indexed single- or multi-language glossary entries.
*/
function parseXlsxRuleDocument(buffer, meta) {
	if (buffer.length >= 4 && buffer[0] === OLE2_MAGIC[0] && buffer[1] === OLE2_MAGIC[1] && buffer[2] === OLE2_MAGIC[2] && buffer[3] === OLE2_MAGIC[3]) throw new RuleDocParseError("LEGACY_XLS_UNSUPPORTED", "Legacy binary .xls (OLE2) spreadsheets are not supported. Please save as .xlsx.");
	if (buffer.length < 4 || buffer[0] !== ZIP_MAGIC_0$1 || buffer[1] !== ZIP_MAGIC_1$1) throw new RuleDocParseError("INVALID_XLSX", "Input buffer is not a valid ZIP/XLSX archive.");
	let files;
	try {
		files = unzipSync(buffer);
	} catch (err) {
		throw new RuleDocParseError("INVALID_XLSX", `Failed to decompress XLSX archive: ${err instanceof Error ? err.message : String(err)}`);
	}
	const sharedStrings = parseSharedStrings(files["xl/sharedStrings.xml"]);
	const sheetTargets = resolveSheetTargets(files);
	const parsedSheets = [];
	for (const target of sheetTargets) {
		const sheetBytes = files[target.path];
		if (!sheetBytes || sheetBytes.length === 0) continue;
		const rows = parseWorksheetRows(sheetBytes, sharedStrings);
		if (rows.length > 0) parsedSheets.push({
			name: target.name,
			rows
		});
	}
	if (parsedSheets.length === 0) throw new RuleDocParseError("INVALID_XLSX", "Workbook does not contain any non-empty worksheets.");
	const blocks = [];
	const includeHeading = parsedSheets.length > 1;
	for (const sheet of parsedSheets) blocks.push(...convertSheetToBlocks(sheet, includeHeading));
	if (blocks.length === 0) throw new RuleDocParseError("INVALID_XLSX", "No readable table or text content was extracted from the workbook.");
	return buildRuleDocumentFromBlocks(blocks, null, meta, "xlsx");
}

//#endregion
//#region src/rules/package-ingest.ts
const MAX_ZIP_BYTES = 25 * 1024 * 1024;
const MAX_ZIP_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
const MAX_PACKAGE_FILES = 100;
const MAX_DIRECTORY_DEPTH = 5;
const ZIP_MAGIC_0 = 80;
const ZIP_MAGIC_1 = 75;
function getRuleFileKind(fileName) {
	const lower = fileName.trim().toLowerCase();
	if (lower.endsWith(".docx")) return "docx";
	if (lower.endsWith(".xlsx")) return "xlsx";
	if (lower.endsWith(".md") || lower.endsWith(".markdown")) return "md";
	if (lower.endsWith(".txt")) return "txt";
	if (lower.endsWith(".zip")) return "zip";
	if (lower.endsWith(".doc")) return "legacy_doc";
	if (lower.endsWith(".xls")) return "legacy_xls";
	return "unsupported";
}
function isOsJunkPath(entryPath) {
	const segments = entryPath.replace(/\\/g, "/").split("/").filter(Boolean);
	if (segments.length === 0) return true;
	for (const seg of segments) {
		if (seg === "__MACOSX") return true;
		if (seg === "node_modules") return true;
		if (seg.startsWith(".")) return true;
	}
	const base = segments[segments.length - 1].toLowerCase();
	return base === ".ds_store" || base === "thumbs.db" || base === "desktop.ini";
}
function isSkillManifestFileName(fileName) {
	return path.posix.basename(fileName.replace(/\\/g, "/")).toLowerCase() === "skill.md";
}
/**
* Validates that a ZIP archive member path cannot escape extraction boundaries.
* Throws `RuleDocParseError('ZIP_PATH_TRAVERSAL', ...)` on absolute paths, drive letters,
* NUL bytes, or `..` traversal segments.
*/
function assertSafeArchivePath(rawPath) {
	if (rawPath.includes("\0")) throw new RuleDocParseError("ZIP_PATH_TRAVERSAL", `Archive entry contains NUL byte: "${rawPath}"`);
	const unixPath = rawPath.replace(/\\/g, "/");
	if (unixPath.startsWith("/") || /^[a-zA-Z]:/.test(unixPath)) throw new RuleDocParseError("ZIP_PATH_TRAVERSAL", `Archive entry uses an absolute path: "${rawPath}"`);
	const segments = unixPath.split("/").filter((s) => s.length > 0 && s !== ".");
	if (segments.some((s) => s === "..")) throw new RuleDocParseError("ZIP_PATH_TRAVERSAL", `Archive entry contains path traversal (".."): "${rawPath}"`);
	return segments.join("/");
}
function toImportItem(doc, status) {
	return {
		status,
		docId: doc.id,
		title: doc.title,
		fileName: doc.fileName,
		format: doc.format,
		sourceLang: doc.sourceLang,
		targetLang: doc.targetLang,
		role: doc.role,
		enabled: doc.enabled,
		sectionsCount: doc.sectionsCount,
		tablesCount: doc.tablesCount,
		glossaryCount: doc.indexedTerms.length,
		detectedModes: [...doc.detectedModes]
	};
}
function mapFailure(fileName, err) {
	if (err instanceof RuleDocParseError) {
		if (err.code === "LEGACY_DOC_UNSUPPORTED") return {
			fileName,
			errorCode: err.code,
			error: "Định dạng .doc cũ không được hỗ trợ nạp vào Kho quy tắc.",
			recoveryHint: "Hãy mở tệp bằng Microsoft Word hoặc Google Docs, lưu lại dưới dạng .docx rồi tải lên lại."
		};
		if (err.code === "LEGACY_XLS_UNSUPPORTED") return {
			fileName,
			errorCode: err.code,
			error: "Định dạng .xls cũ không được hỗ trợ nạp vào Kho quy tắc.",
			recoveryHint: "Hãy mở tệp bằng Microsoft Excel hoặc Google Sheets, lưu lại dưới dạng .xlsx rồi tải lên lại."
		};
		if (err.code === "INVALID_XLSX") return {
			fileName,
			errorCode: err.code,
			error: `Tệp .xlsx "${fileName}" không hợp lệ hoặc bị hỏng cấu trúc bảng tính.`,
			recoveryHint: "Hãy mở tệp bằng Microsoft Excel / Google Sheets và lưu lại dưới dạng .xlsx chuẩn."
		};
		if (err.code === "INVALID_DOCX") return {
			fileName,
			errorCode: err.code,
			error: `Tệp .docx "${fileName}" không hợp lệ hoặc bị hỏng cấu trúc ZIP/OOXML.`,
			recoveryHint: "Hãy kiểm tra tệp có mở bình thường trong Microsoft Word hay không rồi lưu lại thành .docx chuẩn."
		};
		return {
			fileName,
			errorCode: err.code,
			error: err.message
		};
	}
	if (err instanceof IngestError) return {
		fileName,
		errorCode: err.code,
		error: err.message,
		...err.recoveryHint ? { recoveryHint: err.recoveryHint } : {}
	};
	if (err?.code === "ENOENT") return {
		fileName,
		errorCode: "FILE_NOT_FOUND",
		error: `Không tìm thấy tệp hoặc thư mục "${fileName}".`,
		recoveryHint: "Hãy kiểm tra lại đường dẫn tệp hoặc kéo thả lại tệp vào khung chat."
	};
	return {
		fileName,
		errorCode: "RULE_DOC_IMPORT_FAILED",
		error: err instanceof Error ? err.message : String(err)
	};
}
/**
* Safely extracts supported rule document entries from a `.zip` archive in memory,
* enforcing zip-slip path validation, file-count & uncompressed-size limits,
* OS junk filtering (`__MACOSX`, `.DS_Store`, dotfiles), and default `SKILL.md` skipping.
*/
function extractRuleEntriesFromZip(zipBuffer, opts = {}) {
	if (zipBuffer.byteLength > MAX_ZIP_BYTES) throw new RuleDocParseError("ZIP_LIMIT_EXCEEDED", `Gói .zip vượt quá giới hạn dung lượng 25 MB (${(zipBuffer.byteLength / (1024 * 1024)).toFixed(1)} MB).`);
	if (zipBuffer.length < 4 || zipBuffer[0] !== ZIP_MAGIC_0 || zipBuffer[1] !== ZIP_MAGIC_1) throw new RuleDocParseError("INVALID_ZIP", "Tệp .zip không hợp lệ hoặc bị hỏng cấu trúc nén.");
	let fileCount = 0;
	let estimatedUncompressed = 0;
	let traversalError = null;
	let limitError = null;
	let unzipped;
	try {
		unzipped = unzipSync(zipBuffer, { filter(file) {
			if (traversalError || limitError) return false;
			try {
				assertSafeArchivePath(file.name);
			} catch (err) {
				traversalError = err instanceof RuleDocParseError ? err : new RuleDocParseError("ZIP_PATH_TRAVERSAL", String(err));
				return false;
			}
			if (file.name.endsWith("/")) return false;
			if (isOsJunkPath(file.name)) return false;
			fileCount += 1;
			if (fileCount > MAX_PACKAGE_FILES) {
				limitError = new RuleDocParseError("ZIP_LIMIT_EXCEEDED", `Gói .zip chứa quá nhiều tệp (tối đa ${MAX_PACKAGE_FILES} tệp).`);
				return false;
			}
			const origSize = Number.isFinite(file.originalSize) ? file.originalSize : 0;
			estimatedUncompressed += origSize;
			if (estimatedUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
				limitError = new RuleDocParseError("ZIP_LIMIT_EXCEEDED", `Tổng dung lượng sau giải nén vượt quá giới hạn 50 MB.`);
				return false;
			}
			return true;
		} });
	} catch (err) {
		if (traversalError) throw traversalError;
		if (limitError) throw limitError;
		throw new RuleDocParseError("INVALID_ZIP", `Không thể giải nén gói .zip: ${err instanceof Error ? err.message : String(err)}`);
	}
	if (traversalError) throw traversalError;
	if (limitError) throw limitError;
	let actualTotalBytes = 0;
	for (const bytes of Object.values(unzipped)) {
		actualTotalBytes += bytes.byteLength;
		if (actualTotalBytes > MAX_ZIP_UNCOMPRESSED_BYTES) throw new RuleDocParseError("ZIP_LIMIT_EXCEEDED", "Tổng dung lượng sau giải nén vượt quá giới hạn 50 MB.");
	}
	return classifyCollectedFiles(Object.keys(unzipped).sort((a, b) => a.localeCompare(b)).map((relPath) => ({
		relPath,
		fileName: path.posix.basename(relPath.replace(/\\/g, "/")),
		buffer: unzipped[relPath]
	})), opts);
}
function classifyCollectedFiles(rawFiles, opts) {
	const supported = [];
	const skipped = [];
	const failed = [];
	for (const item of rawFiles) {
		const kind = getRuleFileKind(item.fileName);
		if (kind === "docx" || kind === "xlsx" || kind === "md" || kind === "txt") supported.push({
			...item,
			kind
		});
		else if (kind === "legacy_doc") failed.push(mapFailure(item.fileName, new RuleDocParseError("LEGACY_DOC_UNSUPPORTED", "Legacy .doc file")));
		else if (kind === "legacy_xls") failed.push(mapFailure(item.fileName, new RuleDocParseError("LEGACY_XLS_UNSUPPORTED", "Legacy .xls file")));
		else if (kind === "zip") skipped.push({
			fileName: item.relPath,
			reason: "Bỏ qua tệp .zip lồng nhau; hãy nạp trực tiếp tệp .zip đó nếu cần."
		});
		else {
			const ext = path.extname(item.fileName) || "(không có phần mở rộng)";
			skipped.push({
				fileName: item.relPath,
				reason: `Định dạng ${ext} không phải tài liệu quy tắc (.docx, .md, .txt, .xlsx).`
			});
		}
	}
	const includeSkill = opts.includeSkillManifest === true;
	const hasNonSkillSupported = supported.some((f) => !isSkillManifestFileName(f.fileName));
	const entries = [];
	const usedFileNames = /* @__PURE__ */ new Set();
	for (const item of supported) {
		if (!includeSkill && isSkillManifestFileName(item.fileName) && hasNonSkillSupported) {
			skipped.push({
				fileName: item.relPath,
				reason: "Bỏ qua tệp mô tả kỹ năng SKILL.md (đặt includeSkillManifest: true nếu muốn nạp)."
			});
			continue;
		}
		let effectiveFileName = item.fileName;
		if (usedFileNames.has(effectiveFileName.toLowerCase())) effectiveFileName = item.relPath.replace(/[\\/]+/g, "__");
		usedFileNames.add(effectiveFileName.toLowerCase());
		entries.push({
			fileName: effectiveFileName,
			sourcePath: item.relPath,
			buffer: item.buffer
		});
	}
	return {
		entries,
		skipped,
		failed
	};
}
/**
* Recursively collects supported rule document files from a local directory,
* ignoring hidden dotfiles, `__MACOSX`, `node_modules`, and symlinks escaping `rootDir`.
*/
async function collectRuleEntriesFromDirectory(rootDir, opts = {}) {
	const realRoot = await fs.realpath(rootDir);
	const collected = [];
	let totalBytes = 0;
	async function walk(currentDir, relPrefix, depth) {
		if (depth > MAX_DIRECTORY_DEPTH) return;
		const dirEntries = await fs.readdir(currentDir, { withFileTypes: true });
		dirEntries.sort((a, b) => a.name.localeCompare(b.name));
		for (const entry of dirEntries) {
			const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
			if (isOsJunkPath(relPath)) continue;
			const fullPath = path.join(currentDir, entry.name);
			const realFull = await fs.realpath(fullPath).catch(() => null);
			if (!realFull) continue;
			if (realFull !== realRoot && !realFull.startsWith(`${realRoot}${path.sep}`)) continue;
			const stat = await fs.stat(realFull).catch(() => null);
			if (!stat) continue;
			if (stat.isDirectory()) await walk(realFull, relPath, depth + 1);
			else if (stat.isFile()) {
				if (collected.length >= MAX_PACKAGE_FILES) throw new RuleDocParseError("ZIP_LIMIT_EXCEEDED", `Thư mục chứa quá nhiều tệp (tối đa ${MAX_PACKAGE_FILES} tệp).`);
				const kind = getRuleFileKind(entry.name);
				if (kind === "docx" || kind === "xlsx" || kind === "md" || kind === "txt" || kind === "legacy_doc" || kind === "legacy_xls") {
					if (stat.size > DEFAULT_MAX_BYTES) throw new RuleDocParseError("ZIP_LIMIT_EXCEEDED", `Tệp "${relPath}" vượt quá giới hạn dung lượng 15 MB.`);
					totalBytes += stat.size;
					if (totalBytes > MAX_ZIP_UNCOMPRESSED_BYTES) throw new RuleDocParseError("ZIP_LIMIT_EXCEEDED", "Tổng dung lượng các tệp trong thư mục vượt quá giới hạn 50 MB.");
					const buf = await fs.readFile(realFull);
					collected.push({
						relPath,
						fileName: entry.name,
						buffer: new Uint8Array(buf)
					});
				} else collected.push({
					relPath,
					fileName: entry.name,
					buffer: new Uint8Array(0)
				});
			}
		}
	}
	await walk(realRoot, "", 0);
	return classifyCollectedFiles(collected, opts);
}
function parseSingleEntry(entry, opts) {
	const kind = getRuleFileKind(entry.fileName);
	if (kind === "legacy_doc") throw new RuleDocParseError("LEGACY_DOC_UNSUPPORTED", "Legacy .doc files are not supported.");
	if (kind === "legacy_xls") throw new RuleDocParseError("LEGACY_XLS_UNSUPPORTED", "Legacy .xls files are not supported.");
	if (kind === "docx") {
		if (!entry.buffer || entry.buffer.byteLength === 0) throw new RuleDocParseError("INVALID_DOCX", "Empty .docx buffer.");
		if (entry.buffer.byteLength > DEFAULT_MAX_BYTES) throw new IngestError("DOCUMENT_TOO_LARGE", `Tệp "${entry.fileName}" vượt quá giới hạn dung lượng 15 MB.`, "Hãy nén hình ảnh hoặc tách tài liệu nhỏ hơn 15 MB.");
		return parseDocxRuleDocument(entry.buffer, {
			fileName: entry.fileName,
			title: opts.title,
			sourceLang: opts.sourceLang,
			targetLang: opts.targetLang,
			role: opts.role,
			format: "docx",
			id: opts.id,
			enabled: opts.enabled,
			actorEmail: opts.actorEmail
		});
	}
	if (kind === "xlsx") {
		if (!entry.buffer || entry.buffer.byteLength === 0) throw new RuleDocParseError("INVALID_XLSX", "Empty .xlsx buffer.");
		if (entry.buffer.byteLength > DEFAULT_MAX_BYTES) throw new IngestError("DOCUMENT_TOO_LARGE", `Tệp "${entry.fileName}" vượt quá giới hạn dung lượng 15 MB.`, "Hãy tách bảng tính nhỏ hơn 15 MB trước khi nạp.");
		return parseXlsxRuleDocument(entry.buffer, {
			fileName: entry.fileName,
			title: opts.title,
			sourceLang: opts.sourceLang,
			targetLang: opts.targetLang,
			role: opts.role,
			format: "xlsx",
			id: opts.id,
			enabled: opts.enabled,
			actorEmail: opts.actorEmail
		});
	}
	const text = entry.text !== void 0 ? entry.text : entry.buffer ? new TextDecoder("utf-8").decode(entry.buffer) : "";
	if (!text.trim()) throw new Error(`Nội dung tệp "${entry.fileName}" đang trống.`);
	if (Buffer.byteLength(text, "utf8") > DEFAULT_MAX_BYTES) throw new IngestError("DOCUMENT_TOO_LARGE", `Tệp "${entry.fileName}" vượt quá giới hạn dung lượng 15 MB.`, "Hãy tách tài liệu thành các phần nhỏ hơn 15 MB.");
	return parseTextRuleDocument(text, {
		fileName: entry.fileName,
		title: opts.title,
		sourceLang: opts.sourceLang,
		targetLang: opts.targetLang,
		role: opts.role,
		format: kind === "txt" ? "txt" : "md",
		id: opts.id,
		enabled: opts.enabled,
		actorEmail: opts.actorEmail
	});
}
function fileStemLower(fileName) {
	return path.posix.basename(fileName.replace(/\\/g, "/")).replace(/\.[^.]+$/, "").toLowerCase();
}
/**
* Parses and upserts a batch of `RawRuleImportEntry` items into `ruleStore`,
* handling `replaceExisting` exact-filename in-place updates (preserving unrelated docs),
* auto-detection of language pairs & roles, and duplicate coverage warnings.
*/
async function importRuleEntriesIntoStore(ruleStore, entries, opts, preSkipped = [], preFailed = []) {
	const existingDocs = await ruleStore.listDocs();
	const existingByFileName = /* @__PURE__ */ new Map();
	for (const doc of existingDocs) existingByFileName.set(doc.fileName.trim().toLowerCase(), doc);
	const imported = [];
	const updated = [];
	const skipped = [...preSkipped];
	const failed = [...preFailed];
	const warnings = [];
	const warningSet = /* @__PURE__ */ new Set();
	const addWarning = (msg) => {
		if (!warningSet.has(msg)) {
			warningSet.add(msg);
			warnings.push(msg);
		}
	};
	const replaceExisting = opts.replaceExisting ?? true;
	const isMultiEntry = entries.length > 1;
	const forceAutoDetect = opts.autoDetectLang === true;
	const explicitSource = forceAutoDetect || !opts.sourceLang?.trim() ? void 0 : opts.sourceLang.trim();
	const explicitTarget = forceAutoDetect || !opts.targetLang?.trim() || normalizeLangCode(opts.targetLang) === "auto" ? void 0 : opts.targetLang.trim();
	const stemGroups = /* @__PURE__ */ new Map();
	for (const entry of entries) {
		opts.signal?.throwIfAborted();
		const key = entry.fileName.trim().toLowerCase();
		const stem = fileStemLower(entry.fileName);
		const group = stemGroups.get(stem) ?? [];
		group.push(entry.fileName);
		stemGroups.set(stem, group);
		try {
			let existingMatch = null;
			if (opts.replaceId && !isMultiEntry) existingMatch = await ruleStore.getDoc(opts.replaceId);
			else if (replaceExisting) existingMatch = existingByFileName.get(key) ?? null;
			const parsedDoc = parseSingleEntry(entry, {
				actorEmail: opts.actorEmail,
				title: isMultiEntry ? void 0 : opts.title,
				sourceLang: explicitSource ?? (opts.replaceId && !isMultiEntry ? existingMatch?.sourceLang : void 0),
				targetLang: explicitTarget ?? (opts.replaceId && !isMultiEntry ? existingMatch?.targetLang : void 0),
				role: opts.role ?? (opts.replaceId && !isMultiEntry ? existingMatch?.role : void 0),
				id: existingMatch?.id,
				enabled: opts.enabled !== void 0 ? opts.enabled : existingMatch?.enabled ?? true
			});
			const saved = await ruleStore.upsertDoc(parsedDoc);
			existingByFileName.set(saved.fileName.trim().toLowerCase(), saved);
			if (existingMatch) updated.push(toImportItem(saved, "updated"));
			else {
				imported.push(toImportItem(saved, "imported"));
				if (saved.enabled && normalizeLangCode(saved.targetLang) !== "all") {
					const overlapping = existingDocs.filter((other) => other.id !== saved.id && other.enabled && other.fileName.trim().toLowerCase() !== saved.fileName.trim().toLowerCase() && normalizeLangCode(other.sourceLang) === normalizeLangCode(saved.sourceLang) && normalizeLangCode(other.targetLang) === normalizeLangCode(saved.targetLang));
					if (overlapping.length > 0) {
						const names = overlapping.map((d) => `"${d.fileName}"`).join(", ");
						addWarning(`Cặp ngôn ngữ ${saved.sourceLang} → ${saved.targetLang} đã có tài liệu đang bật khác (${names}); cả hai sẽ cùng được áp dụng (có thể tắt bớt bằng công tắc nếu không muốn trùng).`);
					}
				}
			}
		} catch (err) {
			failed.push(mapFailure(entry.sourcePath ?? entry.fileName, err));
		}
	}
	for (const [, files] of stemGroups.entries()) if (files.length >= 2) addWarning(`Phát hiện nhiều định dạng cùng tên gốc (${[...files].sort().map((n) => `"${n}"`).join(" và ")}) — cả hai đã được nạp riêng theo tên tệp đầy đủ; bạn có thể tắt một bản nếu chỉ muốn dùng một nguồn.`);
	const totalProcessed = imported.length + updated.length + skipped.length + failed.length;
	return {
		ok: imported.length + updated.length > 0 || failed.length === 0 && skipped.length > 0,
		imported,
		updated,
		skipped,
		failed,
		warnings,
		totalProcessed
	};
}
/**
* Extracts and imports a `.zip` package buffer directly into `ruleStore`.
*/
async function importZipRulePackage(ruleStore, zipBuffer, opts) {
	const { entries, skipped, failed } = extractRuleEntriesFromZip(zipBuffer, { includeSkillManifest: opts.includeSkillManifest });
	return importRuleEntriesIntoStore(ruleStore, entries, {
		...opts,
		replaceExisting: opts.replaceExisting ?? true
	}, skipped, failed);
}
/**
* Imports one or more host paths (any mix of `.docx`, `.md`, `.txt`, `.xlsx`, `.zip` files
* or local directories) into `ruleStore`.
*/
async function importFilePathsIntoRuleStore(ruleStore, inputPaths, opts) {
	const collectedEntries = [];
	const preSkipped = [];
	const preFailed = [];
	for (const rawPath of inputPaths) {
		const trimmed = rawPath.trim();
		if (!trimmed) continue;
		try {
			const stat = await fs.stat(trimmed);
			if (stat.isDirectory()) {
				const dirRes = await collectRuleEntriesFromDirectory(trimmed, { includeSkillManifest: opts.includeSkillManifest });
				collectedEntries.push(...dirRes.entries);
				preSkipped.push(...dirRes.skipped);
				preFailed.push(...dirRes.failed);
				continue;
			}
			const fileName = path.basename(trimmed);
			const kind = getRuleFileKind(fileName);
			if (kind === "zip") {
				if (stat.size > MAX_ZIP_BYTES) throw new RuleDocParseError("ZIP_LIMIT_EXCEEDED", `Gói .zip "${fileName}" vượt quá giới hạn dung lượng 25 MB.`);
				const zipRes = extractRuleEntriesFromZip(new Uint8Array(await fs.readFile(trimmed)), { includeSkillManifest: opts.includeSkillManifest });
				collectedEntries.push(...zipRes.entries);
				preSkipped.push(...zipRes.skipped);
				preFailed.push(...zipRes.failed);
				continue;
			}
			if (kind === "legacy_doc") {
				preFailed.push(mapFailure(fileName, new RuleDocParseError("LEGACY_DOC_UNSUPPORTED", "Legacy .doc file")));
				continue;
			}
			if (kind === "legacy_xls") {
				preFailed.push(mapFailure(fileName, new RuleDocParseError("LEGACY_XLS_UNSUPPORTED", "Legacy .xls file")));
				continue;
			}
			if (kind === "unsupported") {
				const ext = path.extname(fileName) || "(không có phần mở rộng)";
				preSkipped.push({
					fileName,
					reason: `Định dạng ${ext} không được hỗ trợ (.docx, .md, .txt, .xlsx, .zip).`
				});
				continue;
			}
			if (stat.size > DEFAULT_MAX_BYTES) {
				preFailed.push(mapFailure(fileName, new IngestError("DOCUMENT_TOO_LARGE", `Tệp "${fileName}" vượt quá giới hạn dung lượng 15 MB.`, "Hãy giảm dung lượng hoặc chia nhỏ tệp dưới 15 MB.")));
				continue;
			}
			const buf = new Uint8Array(await fs.readFile(trimmed));
			collectedEntries.push({
				fileName,
				sourcePath: trimmed,
				buffer: buf
			});
		} catch (err) {
			preFailed.push(mapFailure(trimmed, err));
		}
	}
	return importRuleEntriesIntoStore(ruleStore, collectedEntries, opts, preSkipped, preFailed);
}
/**
* Imports a public Google Docs URL into `ruleStore` as a `.docx`-parsed rule document.
*/
async function importGoogleDocsIntoRuleStore(ruleStore, googleDocsUrl, opts) {
	try {
		const fetched = await fetchPublicGoogleDocAsDocx(googleDocsUrl, {
			signal: opts.signal,
			fetchImpl: opts.fetchImpl,
			lookup: opts.lookup
		});
		const existingDocs = await ruleStore.listDocs();
		const fileName = fetched.fileName;
		const replaceExisting = opts.replaceExisting ?? true;
		let existingMatch = null;
		if (opts.replaceId) existingMatch = await ruleStore.getDoc(opts.replaceId);
		else if (replaceExisting) existingMatch = existingDocs.find((d) => d.sourceUrl === googleDocsUrl || d.fileName.trim().toLowerCase() === fileName.trim().toLowerCase()) ?? null;
		const forceAutoDetect = opts.autoDetectLang === true;
		const explicitSource = forceAutoDetect || !opts.sourceLang?.trim() ? void 0 : opts.sourceLang.trim();
		const explicitTarget = forceAutoDetect || !opts.targetLang?.trim() || normalizeLangCode(opts.targetLang) === "auto" ? void 0 : opts.targetLang.trim();
		const parsedDoc = parseDocxRuleDocument(fetched.buffer, {
			fileName,
			title: opts.title,
			sourceLang: explicitSource ?? (opts.replaceId ? existingMatch?.sourceLang : void 0),
			targetLang: explicitTarget ?? (opts.replaceId ? existingMatch?.targetLang : void 0),
			role: opts.role ?? (opts.replaceId ? existingMatch?.role : void 0),
			format: "gdocs",
			sourceUrl: googleDocsUrl,
			id: existingMatch?.id,
			enabled: opts.enabled !== void 0 ? opts.enabled : existingMatch?.enabled ?? true,
			actorEmail: opts.actorEmail
		});
		const item = toImportItem(await ruleStore.upsertDoc(parsedDoc), existingMatch ? "updated" : "imported");
		return {
			ok: true,
			imported: existingMatch ? [] : [item],
			updated: existingMatch ? [item] : [],
			skipped: [],
			failed: [],
			warnings: [],
			totalProcessed: 1
		};
	} catch (err) {
		return {
			ok: false,
			imported: [],
			updated: [],
			skipped: [],
			failed: [mapFailure(googleDocsUrl, err)],
			warnings: [],
			totalProcessed: 1
		};
	}
}
/**
* Imports inline Markdown/plain text into `ruleStore`.
*/
async function importInlineTextIntoRuleStore(ruleStore, content, fileName, opts) {
	return importRuleEntriesIntoStore(ruleStore, [{
		fileName,
		text: content
	}], opts);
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
	if (withoutParens.includes(" - ")) for (const part of withoutParens.split(" - ")) {
		const clean = part.trim();
		if (clean.length >= 3) candidates.add(clean);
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
function isWildcardSource(code) {
	return code === "auto" || code === "all";
}
function matchesSourceLang(docSource, requestSource) {
	if (isWildcardSource(requestSource) || isWildcardSource(docSource)) return true;
	return docSource === requestSource;
}
/**
* Computes the specificity tier (1 = exact, 2 = generic/fallback Chinese, 3 = universal `all`)
* or returns `null` when the document must NOT apply to `requestTarget`.
*/
function getTargetMatchTier(docTarget, requestTarget, hasGenericZhDoc) {
	if (requestTarget === "all") return docTarget === "all" ? 1 : null;
	if (requestTarget === "zh-hans") {
		if (docTarget === "zh-hans") return 1;
		if (docTarget === "zh") return 2;
		if (docTarget === "all") return 3;
		return null;
	}
	if (requestTarget === "zh-hant") {
		if (docTarget === "zh-hant") return 1;
		if (docTarget === "zh") return 2;
		if (docTarget === "all") return 3;
		return null;
	}
	if (requestTarget === "zh") {
		if (docTarget === "zh") return 1;
		if (!hasGenericZhDoc && docTarget === "zh-hans") return 2;
		if (docTarget === "all") return 3;
		return null;
	}
	if (docTarget === requestTarget) return 1;
	if (docTarget === "all") return 3;
	return null;
}
function lookupByLang(map, targetLang) {
	if (!map) return null;
	const exact = map[targetLang]?.trim();
	if (exact) return { value: exact };
	if (targetLang === "zh-hant") {
		const fromHans = map["zh-hans"]?.trim() || map.zh?.trim();
		if (fromHans) return {
			value: fromHans,
			fallbackFromZhHans: true
		};
	} else if (targetLang === "zh-hans") {
		const fromZh = map.zh?.trim();
		if (fromZh) return { value: fromZh };
	} else if (targetLang === "zh") {
		const fromHans = map["zh-hans"]?.trim();
		if (fromHans) return { value: fromHans };
	}
	return null;
}
function resolveGlossaryRowForTarget(row, targetLang) {
	if (!row.targetsByLang || Object.keys(row.targetsByLang).length === 0) {
		if (row.targetLang) {
			const rowLang = normalizeLangCode(row.targetLang);
			if (targetLang !== "all" && rowLang !== targetLang && !(targetLang === "zh" && rowLang === "zh-hans")) return null;
		}
		return row;
	}
	if (targetLang === "all") return row;
	const resolved = lookupByLang(row.targetsByLang, targetLang);
	if (!resolved) return null;
	const avoid = lookupByLang(row.avoidByLang, targetLang)?.value || row.avoid;
	const noteParts = [row.note?.trim(), resolved.fallbackFromZhHans ? "Chuyển từ cột ZH-Hans sang chữ Phồn thể (NOTES TO VERIFY)" : void 0].filter(Boolean);
	const note = noteParts.length > 0 ? noteParts.join(" — ") : void 0;
	return {
		source: row.source,
		target: resolved.value,
		targetLang,
		...avoid ? { avoid } : {},
		...note ? { note } : {},
		sectionHeading: row.sectionHeading,
		keepOriginal: row.source.toLowerCase() === resolved.value.toLowerCase()
	};
}
function findMatchedTerms(entries, sourceText, targetLang) {
	const text = sourceText?.trim();
	if (!text) return [];
	const haystackLower = text.toLowerCase();
	const matched = [];
	const seenExact = /* @__PURE__ */ new Set();
	const bestTierBySource = /* @__PURE__ */ new Map();
	for (const entry of entries) for (const rawRow of entry.doc.indexedTerms) {
		const row = resolveGlossaryRowForTarget(rawRow, targetLang);
		if (!row) continue;
		const sourceKey = row.source.toLowerCase();
		const existingBestTier = bestTierBySource.get(sourceKey);
		if (existingBestTier !== void 0 && entry.targetTier > existingBestTier) continue;
		const exactKey = `${sourceKey}|${row.target.toLowerCase()}`;
		if (seenExact.has(exactKey)) continue;
		const candidates = extractSearchCandidates(row.source);
		if (row.keepOriginal && row.target && row.target !== row.source) candidates.push(...extractSearchCandidates(row.target));
		if (candidates.some((c) => matchesPhraseInText(haystackLower, c))) {
			seenExact.add(exactKey);
			if (existingBestTier === void 0 || entry.targetTier < existingBestTier) bestTierBySource.set(sourceKey, entry.targetTier);
			matched.push(row);
		}
	}
	return matched;
}
function collectAvoidTerms(entries, targetLang) {
	const avoidTerms = [];
	const seen = /* @__PURE__ */ new Set();
	for (const entry of entries) for (const row of entry.doc.indexedTerms) {
		if (row.avoidByLang && Object.keys(row.avoidByLang).length > 0) {
			const avoid$1 = lookupByLang(row.avoidByLang, targetLang)?.value?.trim();
			if (!avoid$1) continue;
			const key$1 = avoid$1.toLowerCase();
			if (seen.has(key$1)) continue;
			seen.add(key$1);
			const replacement = lookupByLang(row.targetsByLang, targetLang)?.value?.trim();
			avoidTerms.push({
				term: avoid$1,
				...replacement ? { replacement } : {},
				sectionHeading: row.sectionHeading
			});
			continue;
		}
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
	return `=== ${doc.role === "rule" ? "TÀI LIỆU QUY TẮC" : "TÀI LIỆU THAM CHIẾU"}${normalizeLangCode(doc.targetLang) === "all" ? " [Dùng chung mọi ngôn ngữ]" : ""}: ${doc.title} (${doc.fileName}) ===`;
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
* `AssembledRuleContext`.
*
* Matching precedence:
* 1. `role === 'rule'` precedes `role === 'reference'`.
* 2. Within each role, exact target-language docs precede generic Chinese (`zh`)
*    and universal (`targetLang === 'all'`) docs so specific language guides override
*    general rules cleanly.
* 3. `zh-hans` and `zh-hant` are strictly isolated from each other.
*
* Preserves full verbatim Markdown when within `maxChars`; otherwise guarantees
* 100% verbatim retention of `prompt`, `core`, `sensitive`, and `general` sections
* from `rule` documents plus all `matchedTerms` matching `sourceText`, then fills
* remaining budget with additional glossary and reference content.
*/
function assembleRuleContext(docs, opts) {
	const targetLang = normalizeLangCode(opts.targetLang);
	const sourceLang = opts.sourceLang ? normalizeLangCode(opts.sourceLang) : "auto";
	const targetLangName = getLangDisplayName(targetLang);
	const requestedMode = opts.mode?.trim() ? opts.mode.trim().toUpperCase() : void 0;
	const maxChars = Math.max(1e3, opts.maxChars ?? DEFAULT_MAX_CONTEXT_CHARS);
	const hasGenericZhDoc = targetLang === "zh" && docs.some((doc) => doc.enabled && normalizeLangCode(doc.targetLang) === "zh" && matchesSourceLang(normalizeLangCode(doc.sourceLang), sourceLang));
	const matchedEntries = [];
	for (const doc of docs) {
		if (!doc.enabled) continue;
		const docSource = normalizeLangCode(doc.sourceLang);
		if (!matchesSourceLang(docSource, sourceLang)) continue;
		const targetTier = getTargetMatchTier(normalizeLangCode(doc.targetLang), targetLang, hasGenericZhDoc);
		if (targetTier === null) continue;
		const sourceRank = !isWildcardSource(sourceLang) && docSource === sourceLang ? 0 : 1;
		matchedEntries.push({
			doc,
			targetTier,
			sourceRank
		});
	}
	const sortedEntries = [...matchedEntries].sort((a, b) => {
		if (a.doc.role !== b.doc.role) return a.doc.role === "rule" ? -1 : 1;
		if (a.targetTier !== b.targetTier) return a.targetTier - b.targetTier;
		if (a.sourceRank !== b.sourceRank) return a.sourceRank - b.sourceRank;
		return 0;
	});
	if (sortedEntries.length === 0) return {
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
	const sorted = sortedEntries.map((e) => e.doc);
	const ruleDocs = sorted.filter((d) => d.role === "rule");
	const refDocs = sorted.filter((d) => d.role === "reference");
	const matchedTerms = findMatchedTerms(sortedEntries, opts.sourceText, targetLang);
	const avoidTerms = collectAvoidTerms(sortedEntries, targetLang);
	const expectsNotesToVerify = ruleDocs.some((doc) => /NOTES\s+TO\s+VERIFY/i.test(doc.rawMarkdown));
	const totalRawChars = sorted.reduce((sum, doc) => sum + doc.totalChars, 0);
	const modeHeader = requestedMode ? `[CHẾ ĐỘ DỊCH ĐƯỢC CHỌN: ${requestedMode}]\n\n` : "";
	let systemInstructions = "";
	if (totalRawChars <= maxChars) {
		const blocks = sorted.map((doc) => {
			const refNote = doc.role === "reference" ? "\n[Lưu ý: Đây là tài liệu tham chiếu giọng văn/phong cách, mức độ ưu tiên thấp hơn Tài liệu Quy tắc.]\n" : "\n";
			return `${formatDocHeader(doc)}${refNote}${doc.rawMarkdown}`;
		});
		const priorityBlock = matchedTerms.length > 0 && sorted.some((d) => normalizeLangCode(d.targetLang) === "all") ? `\n\n${formatPriorityGlossaryMarkdown(matchedTerms)}` : "";
		systemInstructions = `${modeHeader}${blocks.join("\n\n")}${priorityBlock}`.trim();
	} else {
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
	API_ROUTES.GRAMMARLY_STATUS,
	API_ROUTES.GRAMMARLY_SCORE,
	API_ROUTES.RULE_DOCS,
	API_ROUTES.RULE_DOCS_DETAIL,
	API_ROUTES.RULE_DOCS_UPLOAD,
	API_ROUTES.RULE_DOCS_UPDATE,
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
function isLegacyXlsFileName(fileName) {
	if (!fileName) return false;
	return /\.xls$/i.test(fileName.trim());
}
function isXlsxFileName(fileName) {
	if (!fileName) return false;
	return /\.xlsx$/i.test(fileName.trim());
}
function isZipFileName(fileName) {
	if (!fileName) return false;
	return /\.zip$/i.test(fileName.trim());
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
		if (err.code === "LEGACY_XLS_UNSUPPORTED") return jsonResponse({
			ok: false,
			errorCode: err.code,
			error: "Định dạng .xls cũ không được hỗ trợ nạp vào Kho quy tắc.",
			recoveryHint: "Hãy mở tệp bằng Microsoft Excel hoặc Google Sheets, lưu lại dưới dạng .xlsx rồi tải lên lại."
		}, 422);
		if (err.code === "INVALID_XLSX") return jsonResponse({
			ok: false,
			errorCode: err.code,
			error: "Tệp .xlsx không hợp lệ hoặc không chứa trang tính có dữ liệu.",
			recoveryHint: "Hãy kiểm tra tệp có mở bình thường trong Microsoft Excel / Google Sheets rồi lưu lại thành tệp .xlsx chuẩn."
		}, 422);
		if (err.code === "ZIP_PATH_TRAVERSAL") return jsonResponse({
			ok: false,
			errorCode: err.code,
			error: "Gói .zip chứa đường dẫn không an toàn (path traversal) và đã bị từ chối.",
			recoveryHint: "Hãy nén lại thư mục tài liệu quy tắc bằng công cụ nén chuẩn trước khi tải lên."
		}, 400);
		if (err.code === "ZIP_LIMIT_EXCEEDED" || err.code === "INVALID_ZIP") return jsonResponse({
			ok: false,
			errorCode: err.code,
			error: err.message,
			recoveryHint: "Hãy kiểm tra tệp .zip hợp lệ (tối đa 25 MB nén, 50 MB giải nén, 100 tệp) rồi thử lại."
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
		recoveryHint: "Vui lòng kiểm tra lại định dạng tệp (.docx, .md, .txt, .xlsx, .zip) hoặc liên kết Google Docs công khai rồi thử lại."
	}, 422);
}
/**
* Creates the 7 exact-path HTTP route definitions for `@sungroup/gaip-translation` v0.2.0.
*/
function createTranslationRoutes(deps) {
	const { ruleStore, tempStore, fetchImpl, lookup: lookup$1 } = deps;
	const credentials = deps.grammarlyEnabled && process.env.GRAMMARLY_CLIENT_ID && process.env.GRAMMARLY_CLIENT_SECRET ? {
		clientId: process.env.GRAMMARLY_CLIENT_ID,
		clientSecret: process.env.GRAMMARLY_CLIENT_SECRET
	} : null;
	return [
		{
			path: API_ROUTES.GRAMMARLY_STATUS,
			methods: ["GET"],
			requestBody: "buffered",
			async fetch() {
				return jsonResponse({
					ok: true,
					configured: !!credentials
				});
			}
		},
		{
			path: API_ROUTES.GRAMMARLY_SCORE,
			methods: ["POST"],
			requestBody: "buffered",
			async fetch(request) {
				if (!credentials) return jsonResponse({
					ok: false,
					errorCode: "NOT_CONNECTED"
				}, 503);
				const body = await readJsonBody(request);
				if (!body.ok) return body.response;
				const input = z.object({
					targetLang: z.string().max(16),
					text: z.string().max(1e5).optional(),
					downloadId: z.string().max(100).optional()
				}).safeParse(body.data);
				if (!input.success) return jsonResponse({
					ok: false,
					errorCode: "INVALID_INPUT"
				}, 400);
				if (!/^en(?:-|$)/i.test(input.data.targetLang)) return jsonResponse({
					ok: false,
					errorCode: "UNSUPPORTED_LANGUAGE"
				}, 400);
				let document;
				let filename;
				if (input.data.downloadId) {
					const found = await tempStore.get(input.data.downloadId);
					if (!found) return jsonResponse({
						ok: false,
						errorCode: "DOCUMENT_UNAVAILABLE"
					}, 404);
					document = found.buffer;
					filename = "translation.docx";
				} else {
					const text = input.data.text?.trim() ?? "";
					if (!text || text.split(/\s+/u).length < 30) return jsonResponse({
						ok: false,
						errorCode: "TEXT_TOO_SHORT"
					}, 400);
					document = Buffer.from(text, "utf8");
					filename = "translation.txt";
				}
				if (document.byteLength > 4194304) return jsonResponse({
					ok: false,
					errorCode: "DOCUMENT_TOO_LARGE"
				}, 400);
				try {
					return jsonResponse({
						ok: true,
						score: await scoreWithGrammarly(credentials, document, filename, request.signal, fetchImpl)
					});
				} catch (error) {
					return jsonResponse({
						ok: false,
						errorCode: error instanceof GrammarlyError ? error.code : "PROVIDER_ERROR"
					}, 502);
				}
			}
		},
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
					if (data.contentBase64 && isZipFileName(data.fileName)) {
						const decoded = Buffer.from(data.contentBase64, "base64");
						if (decoded.byteLength === 0) return jsonResponse({
							ok: false,
							errorCode: "EMPTY_CONTENT",
							error: "Gói .zip tải lên rỗng hoặc dữ liệu Base64 không hợp lệ.",
							recoveryHint: "Hãy kiểm tra lại tệp .zip và tải lên lại."
						}, 400);
						if (decoded.byteLength > MAX_ZIP_BYTES) return jsonResponse({
							ok: false,
							errorCode: "ZIP_LIMIT_EXCEEDED",
							error: `Gói .zip vượt quá giới hạn dung lượng 25 MB (${(decoded.byteLength / (1024 * 1024)).toFixed(1)} MB).`,
							recoveryHint: "Hãy chia nhỏ gói .zip dưới 25 MB trước khi tải lên."
						}, 400);
						const report = await importZipRulePackage(ruleStore, new Uint8Array(decoded), {
							actorEmail,
							sourceLang: data.autoDetectLang ? void 0 : data.sourceLang,
							targetLang: data.autoDetectLang ? void 0 : data.targetLang,
							role: data.role,
							enabled: data.enabled,
							replaceExisting: data.replaceExisting ?? true,
							autoDetectLang: data.autoDetectLang ?? (!data.sourceLang && !data.targetLang),
							includeSkillManifest: data.includeSkillManifest ?? false,
							signal: request.signal
						});
						const docs$1 = await ruleStore.listSummaries();
						if (!report.ok) {
							const firstFail = report.failed[0];
							return jsonResponse({
								ok: false,
								isBatch: true,
								errorCode: firstFail?.errorCode ?? "ZIP_IMPORT_FAILED",
								error: firstFail?.error ?? "Không tìm thấy tài liệu quy tắc hợp lệ nào (.docx, .md, .txt, .xlsx) trong gói .zip.",
								recoveryHint: firstFail?.recoveryHint ?? "Hãy kiểm tra gói .zip có chứa ít nhất một tệp .docx, .md, .txt hoặc .xlsx.",
								report,
								docs: docs$1
							}, 422);
						}
						const firstItem = report.imported[0] ?? report.updated[0];
						const firstSummary = firstItem ? docs$1.find((d) => d.id === firstItem.docId) : void 0;
						return jsonResponse({
							ok: true,
							isBatch: true,
							...firstSummary ? { doc: firstSummary } : {},
							report,
							docs: docs$1
						});
					}
					let existingDoc = null;
					if (data.replaceId) existingDoc = await ruleStore.getDoc(data.replaceId);
					else if (data.replaceExisting && data.fileName) existingDoc = (await ruleStore.listDocs()).find((d) => d.fileName.trim().toLowerCase() === data.fileName.trim().toLowerCase()) ?? null;
					const preservedId = existingDoc?.id;
					const preservedEnabled = data.enabled !== void 0 ? data.enabled : existingDoc?.enabled;
					const resolvedSourceLang = data.autoDetectLang ? void 0 : data.sourceLang ?? (data.replaceId ? existingDoc?.sourceLang : void 0);
					const resolvedTargetLang = data.autoDetectLang ? void 0 : data.targetLang ?? (data.replaceId ? existingDoc?.targetLang : void 0);
					const resolvedRole = data.role ?? (data.replaceId ? existingDoc?.role : void 0);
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
						if (isLegacyXlsFileName(data.fileName)) return jsonResponse({
							ok: false,
							errorCode: "LEGACY_XLS_UNSUPPORTED",
							error: "Định dạng .xls cũ không được hỗ trợ nạp vào Kho quy tắc.",
							recoveryHint: "Hãy mở tệp bằng Microsoft Excel hoặc Google Sheets, lưu lại dưới dạng .xlsx rồi tải lên lại."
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
						} else if (isXlsxFileName(data.fileName)) parsedDoc = parseXlsxRuleDocument(new Uint8Array(decoded), {
							fileName: data.fileName ?? "glossary.xlsx",
							title: data.title,
							sourceLang: resolvedSourceLang,
							targetLang: resolvedTargetLang,
							role: resolvedRole,
							format: "xlsx",
							id: preservedId,
							enabled: preservedEnabled,
							actorEmail
						});
						else parsedDoc = parseDocxRuleDocument(new Uint8Array(decoded), {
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
						action: existingDoc ? "updated" : "imported",
						doc: toRuleDocSummary(saved),
						docs
					});
				} catch (err) {
					return mapUploadErrorToResponse(err);
				}
			}
		},
		{
			path: API_ROUTES.RULE_DOCS_UPDATE,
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
				const validated = RuleDocUpdateRequestSchema.safeParse(parsedBody.data);
				if (!validated.success) return jsonResponse({
					ok: false,
					errorCode: "VALIDATION_ERROR",
					error: `Yêu cầu cập nhật không hợp lệ: ${formatZodError(validated.error)}`
				}, 400);
				try {
					const existing = await ruleStore.getDoc(validated.data.id);
					if (!existing) return jsonResponse({
						ok: false,
						errorCode: "RULE_DOC_NOT_FOUND",
						error: "Không tìm thấy tài liệu quy tắc cần cập nhật."
					}, 404);
					const nextSourceLang = validated.data.sourceLang ? normalizeLangCode(validated.data.sourceLang) : existing.sourceLang;
					const nextTargetLang = validated.data.targetLang ? normalizeLangCode(validated.data.targetLang) : existing.targetLang;
					if (nextTargetLang === "auto") return jsonResponse({
						ok: false,
						errorCode: "INVALID_TARGET_LANG",
						error: "Ngôn ngữ đích không thể là \"auto\". Hãy chọn ngôn ngữ cụ thể hoặc \"all\" (Dùng chung)."
					}, 400);
					const updatedDoc = RuleDocumentSchema.parse({
						...existing,
						title: validated.data.title ?? existing.title,
						sourceLang: nextSourceLang,
						targetLang: nextTargetLang,
						role: validated.data.role ?? existing.role,
						enabled: typeof validated.data.enabled === "boolean" ? validated.data.enabled : existing.enabled,
						updatedBy: actorEmail,
						updatedAt: (/* @__PURE__ */ new Date()).toISOString()
					});
					const saved = await ruleStore.upsertDoc(updatedDoc);
					const docs = await ruleStore.listSummaries();
					return jsonResponse({
						ok: true,
						doc: toRuleDocSummary(saved),
						docs
					});
				} catch (err) {
					return jsonResponse({
						ok: false,
						errorCode: "RULE_DOC_UPDATE_FAILED",
						error: err instanceof Error ? err.message : String(err)
					}, 500);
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
		if (sourceLang && sourceLang !== "auto" && sourceLang !== "all" && normalizeLangCode(doc.sourceLang) !== "auto" && normalizeLangCode(doc.sourceLang) !== "all" && normalizeLangCode(doc.sourceLang) !== sourceLang) return false;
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
* Builds the 7 global Host tool definitions for `@sungroup/gaip-translation` v0.3.0.
*/
function createTranslationTools(deps) {
	const { ruleStore, tempStore, llm } = deps;
	return [
		defineTool({
			name: TOOL_NAMES.GET_RULES,
			environment: "independent",
			isConcurrencySafe: () => true,
			description: "Tra cứu các tài liệu quy tắc dịch đang bật trong Kho quy tắc dịch của GenAI Platform cho cặp ngôn ngữ chỉ định (bao gồm cả tài liệu dùng chung \"all\" và tách biệt Tiếng Trung Giản thể \"zh-hans\" / Phồn thể \"zh-hant\"), kèm chế độ viết đã nhận diện và hướng dẫn hệ thống đã lắp ghép.",
			parameters: {
				targetLang: {
					type: "string",
					required: true,
					description: "Mã hoặc tên ngôn ngữ đích (hỗ trợ: \"en\", \"vi\", \"zh\", \"zh-hans\", \"zh-hant\", \"ko\", \"ja\", \"ru\", \"fr\", \"th\", \"hi\", \"ar\", \"all\" hoặc tên như \"Tiếng Thái\", \"Trung Phồn thể\", \"Tiếng Ả Rập\")."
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
					description: "Mã hoặc tên ngôn ngữ đích (hỗ trợ: \"en\", \"vi\", \"zh\", \"zh-hans\", \"zh-hant\", \"ko\", \"ja\", \"ru\", \"fr\", \"th\", \"hi\", \"ar\")."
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
		}),
		defineTool({
			name: TOOL_NAMES.IMPORT_RULE,
			environment: "independent",
			isConcurrencySafe: () => false,
			description: "Nạp một hoặc nhiều tài liệu quy tắc dịch / bảng thuật ngữ (.docx, .md, .txt, .xlsx), gói .zip, thư mục cục bộ, đường dẫn Google Docs công khai hoặc nội dung Markdown/văn bản dán trực tiếp vào Kho quy tắc dịch của GenAI Platform. Tự động nhận diện cặp ngôn ngữ (kể cả zh-hans, zh-hant, th, hi, ar và \"all\" dùng chung) và vai trò tài liệu.",
			parameters: {
				filePath: {
					type: "string",
					description: "Đường dẫn tuyệt đối trên Host tới tệp đính kèm (.docx, .md, .txt, .xlsx, .zip) hoặc một thư mục chứa tài liệu quy tắc."
				},
				filePaths: {
					type: "array",
					items: { type: "string" },
					description: "Danh sách nhiều đường dẫn tệp/thư mục trên Host cần nạp cùng lúc vào Kho quy tắc dịch."
				},
				googleDocsUrl: {
					type: "string",
					description: "Đường dẫn Google Docs công khai (Anyone with the link) chứa tài liệu quy tắc dịch."
				},
				content: {
					type: "string",
					description: "Nội dung tài liệu quy tắc dạng Markdown hoặc văn bản thuần người dùng dán trực tiếp trong khung chat."
				},
				fileName: {
					type: "string",
					description: "Tên tệp gợi ý khi nạp từ nội dung dán trực tiếp `content` (tùy chọn, vd: \"vi-th-guide.md\")."
				},
				title: {
					type: "string",
					description: "Tiêu đề tài liệu quy tắc (tùy chọn; tự nhận diện nếu bỏ trống)."
				},
				sourceLang: {
					type: "string",
					description: "Ngôn ngữ nguồn (tùy chọn; bỏ trống để tự động nhận diện, vd: \"vi\", \"en\", \"auto\")."
				},
				targetLang: {
					type: "string",
					description: "Ngôn ngữ đích (tùy chọn; bỏ trống hoặc \"auto\" để tự động nhận diện; hỗ trợ \"en\", \"vi\", \"zh\", \"zh-hans\", \"zh-hant\", \"ko\", \"ja\", \"ru\", \"fr\", \"th\", \"hi\", \"ar\", \"all\")."
				},
				role: {
					type: "string",
					enum: ["rule", "reference"],
					description: "Vai trò tài liệu (\"rule\" = Quy tắc dịch ưu tiên cao, \"reference\" = Tài liệu tham chiếu giọng văn; tự động nhận diện nếu bỏ trống)."
				},
				enabled: {
					type: "boolean",
					description: "Bật áp dụng tài liệu ngay sau khi nạp (mặc định true)."
				},
				replaceExisting: {
					type: "boolean",
					description: "Nếu true (mặc định), tự động cập nhật đè tài liệu đã có cùng tên tệp (fileName) và giữ nguyên các tài liệu khác; đặt false để luôn tạo bản sao mới."
				},
				includeSkillManifest: {
					type: "boolean",
					description: "Nếu true, nạp cả tệp SKILL.md trong gói .zip hoặc thư mục (mặc định false — tự bỏ qua SKILL.md khi gói chứa tài liệu quy tắc khác)."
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
				const pathList = [];
				if (args.filePath?.trim()) pathList.push(args.filePath.trim());
				if (Array.isArray(args.filePaths)) for (const p of args.filePaths) {
					const trimmed = p.trim();
					if (trimmed && !pathList.includes(trimmed)) pathList.push(trimmed);
				}
				const gdocsUrl = args.googleDocsUrl?.trim() || "";
				const inlineContent = args.content ?? "";
				const hasInlineContent = inlineContent.trim().length > 0;
				if (pathList.length === 0 && !gdocsUrl && !hasInlineContent) return toJsonRecord({
					ok: false,
					action: "import",
					errorCode: "MISSING_INPUT",
					error: "Thiếu nguồn tài liệu: cần cung cấp ít nhất một trong các tham số filePath, filePaths, googleDocsUrl hoặc content.",
					recoveryHint: "Hãy đính kèm tệp quy tắc (.docx, .md, .txt, .xlsx, .zip), truyền đường dẫn thư mục, dán link Google Docs công khai hoặc dán trực tiếp nội dung Markdown."
				});
				const importOpts = {
					actorEmail: "chat-agent",
					title: args.title?.trim() || void 0,
					sourceLang: args.sourceLang?.trim() || void 0,
					targetLang: args.targetLang?.trim() || void 0,
					role: args.role,
					enabled: args.enabled,
					replaceExisting: args.replaceExisting ?? true,
					includeSkillManifest: args.includeSkillManifest ?? false,
					signal: exec.signal,
					fetchImpl: deps.fetchImpl,
					lookup: deps.lookup
				};
				const reports = [];
				if (pathList.length > 0) reports.push(await importFilePathsIntoRuleStore(ruleStore, pathList, importOpts));
				if (gdocsUrl) reports.push(await importGoogleDocsIntoRuleStore(ruleStore, gdocsUrl, importOpts));
				if (hasInlineContent) {
					const derivedFileName = args.fileName?.trim() || (args.title?.trim() ? `${args.title.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase().slice(0, 60) || "chat-rule-document"}.md` : "chat-rule-document.md");
					reports.push(await importInlineTextIntoRuleStore(ruleStore, inlineContent, derivedFileName, importOpts));
				}
				const imported = reports.flatMap((r) => r.imported);
				const updated = reports.flatMap((r) => r.updated);
				const skipped = reports.flatMap((r) => r.skipped);
				const failed = reports.flatMap((r) => r.failed);
				const warnings = Array.from(new Set(reports.flatMap((r) => r.warnings)));
				const totalProcessed = imported.length + updated.length + skipped.length + failed.length;
				const ok = imported.length + updated.length > 0 || failed.length === 0 && skipped.length > 0;
				const allDocs = await ruleStore.listSummaries();
				const firstFailure = failed[0];
				return toJsonRecord({
					ok,
					action: "import",
					imported,
					updated,
					skipped,
					failed,
					warnings,
					totalProcessed,
					totalDocsInStore: allDocs.length,
					summary: `Đã nạp mới ${imported.length} tài liệu, cập nhật ${updated.length}, bỏ qua ${skipped.length}, lỗi ${failed.length}. Tổng trong kho: ${allDocs.length} tài liệu.`,
					...!ok && firstFailure ? {
						errorCode: firstFailure.errorCode,
						error: firstFailure.error,
						...firstFailure.recoveryHint ? { recoveryHint: firstFailure.recoveryHint } : {}
					} : {}
				});
			},
			presentCall(args) {
				return {
					card: "generic",
					title: `Nạp tài liệu vào Kho quy tắc dịch`,
					kind: "edit",
					rawInput: args.filePath ?? (args.filePaths && args.filePaths.length > 0 ? `${args.filePaths.length} tệp` : args.googleDocsUrl ?? args.title ?? "Markdown")
				};
			}
		}),
		defineTool({
			name: TOOL_NAMES.MANAGE_RULES,
			environment: "independent",
			isConcurrencySafe: (args) => args.action === "list",
			description: "Quản lý các tài liệu hiện có trong Kho quy tắc dịch của GenAI Platform: liệt kê danh sách (list), bật/tắt áp dụng (toggle), chỉnh sửa tiêu đề / cặp ngôn ngữ / vai trò (update), hoặc xóa tài liệu (delete).",
			parameters: {
				action: {
					type: "string",
					enum: [
						"list",
						"toggle",
						"update",
						"delete"
					],
					required: true,
					description: "Thao tác cần thực hiện: \"list\" (xem danh sách), \"toggle\" (bật/tắt), \"update\" (sửa siêu dữ liệu), hoặc \"delete\" (xóa)."
				},
				docId: {
					type: "string",
					description: "Mã tài liệu (`id`) trong Kho quy tắc dịch (bắt buộc cho toggle, update, delete)."
				},
				enabled: {
					type: "boolean",
					description: "Trạng thái bật/tắt áp dụng (bắt buộc cho toggle, tùy chọn cho update)."
				},
				title: {
					type: "string",
					description: "Tiêu đề tài liệu mới (dùng cho update)."
				},
				sourceLang: {
					type: "string",
					description: "Mã ngôn ngữ nguồn mới (dùng cho update, vd: \"vi\", \"en\", \"auto\")."
				},
				targetLang: {
					type: "string",
					description: "Mã ngôn ngữ đích mới (dùng cho update; hỗ trợ \"en\", \"vi\", \"zh\", \"zh-hans\", \"zh-hant\", \"ko\", \"ja\", \"ru\", \"fr\", \"th\", \"hi\", \"ar\", \"all\")."
				},
				role: {
					type: "string",
					enum: ["rule", "reference"],
					description: "Vai trò tài liệu mới (\"rule\" hoặc \"reference\", dùng cho update)."
				},
				filterTargetLang: {
					type: "string",
					description: "Lọc danh sách theo mã ngôn ngữ đích (tùy chọn cho list, vd: \"th\", \"zh-hans\", \"all\")."
				},
				enabledOnly: {
					type: "boolean",
					description: "Nếu true, chỉ liệt kê các tài liệu đang bật (tùy chọn cho list)."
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
				if (args.action === "list") {
					const summaries = (await ruleStore.listDocs({
						targetLang: args.filterTargetLang?.trim() || void 0,
						enabledOnly: args.enabledOnly
					})).map(toRuleDocSummary);
					const enabledCount = summaries.filter((d) => d.enabled).length;
					return toJsonRecord({
						ok: true,
						action: "list",
						totalCount: summaries.length,
						enabledCount,
						docs: summaries
					});
				}
				const docId = args.docId?.trim() ?? "";
				if (!docId) return toJsonRecord({
					ok: false,
					action: args.action,
					errorCode: "MISSING_DOC_ID",
					error: `Thiếu mã tài liệu (docId) để thực hiện thao tác "${args.action}".`,
					recoveryHint: "Hãy gọi translation_manage_rules với action=\"list\" trước để lấy danh sách docId hiện có."
				});
				if (args.action === "toggle") {
					if (typeof args.enabled !== "boolean") return toJsonRecord({
						ok: false,
						action: "toggle",
						errorCode: "MISSING_ENABLED_FLAG",
						error: "Thiếu tham số boolean `enabled` (true/false) cho thao tác toggle."
					});
					const updated = await ruleStore.setEnabled(docId, args.enabled, "chat-agent");
					if (!updated) return toJsonRecord({
						ok: false,
						action: "toggle",
						errorCode: "RULE_DOC_NOT_FOUND",
						error: `Không tìm thấy tài liệu quy tắc với mã "${docId}".`
					});
					const allDocs$1 = await ruleStore.listSummaries();
					return toJsonRecord({
						ok: true,
						action: "toggle",
						doc: toRuleDocSummary(updated),
						totalDocsInStore: allDocs$1.length
					});
				}
				if (args.action === "update") {
					const existing$1 = await ruleStore.getDoc(docId);
					if (!existing$1) return toJsonRecord({
						ok: false,
						action: "update",
						errorCode: "RULE_DOC_NOT_FOUND",
						error: `Không tìm thấy tài liệu quy tắc với mã "${docId}".`
					});
					const nextTitle = args.title?.trim() || existing$1.title;
					const nextSourceLang = args.sourceLang?.trim() ? normalizeLangCode(args.sourceLang) : existing$1.sourceLang;
					const nextTargetLang = args.targetLang?.trim() ? normalizeLangCode(args.targetLang) : existing$1.targetLang;
					if (nextTargetLang === "auto") return toJsonRecord({
						ok: false,
						action: "update",
						errorCode: "INVALID_TARGET_LANG",
						error: "Ngôn ngữ đích không thể là \"auto\". Hãy chọn mã ngôn ngữ cụ thể (vd \"en\", \"th\", \"zh-hans\", \"zh-hant\", \"ar\") hoặc \"all\" (dùng chung)."
					});
					const nextRole = args.role ?? existing$1.role;
					const nextEnabled = typeof args.enabled === "boolean" ? args.enabled : existing$1.enabled;
					const updatedDoc = RuleDocumentSchema.parse({
						...existing$1,
						title: nextTitle,
						sourceLang: nextSourceLang,
						targetLang: nextTargetLang,
						role: nextRole,
						enabled: nextEnabled,
						updatedBy: "chat-agent",
						updatedAt: (/* @__PURE__ */ new Date()).toISOString()
					});
					const saved = await ruleStore.upsertDoc(updatedDoc);
					const allDocs$1 = await ruleStore.listSummaries();
					return toJsonRecord({
						ok: true,
						action: "update",
						doc: toRuleDocSummary(saved),
						totalDocsInStore: allDocs$1.length
					});
				}
				const existing = await ruleStore.getDoc(docId);
				if (!existing) return toJsonRecord({
					ok: false,
					action: "delete",
					errorCode: "RULE_DOC_NOT_FOUND",
					error: `Không tìm thấy tài liệu quy tắc với mã "${docId}".`
				});
				await ruleStore.deleteDoc(docId);
				const allDocs = await ruleStore.listSummaries();
				return toJsonRecord({
					ok: true,
					action: "delete",
					deletedDoc: toRuleDocSummary(existing),
					totalDocsInStore: allDocs.length
				});
			},
			presentCall(args) {
				return {
					card: "generic",
					title: {
						list: "Xem danh sách Kho quy tắc dịch",
						toggle: "Bật/tắt tài liệu quy tắc dịch",
						update: "Cập nhật tài liệu quy tắc dịch",
						delete: "Xóa tài liệu quy tắc dịch"
					}[args.action] ?? "Quản lý Kho quy tắc dịch",
					kind: args.action === "list" ? "read" : "edit",
					rawInput: args.docId ?? args.filterTargetLang ?? args.action
				};
			}
		})
	];
}
/**
* Registers all 7 global Host tools on `ctx.tools` and returns a composite disposer.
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
	grammarlyEnabled: Schema.boolean().default(false),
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
			tempStore,
			grammarlyEnabled: config.grammarlyEnabled === true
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
	if (typeof hostCtx.inject === "function") {
		hostCtx.inject(["skills"], (skillCtx) => {
			const skillsAccess = skillCtx;
			if (!skillsAccess.skills || typeof skillsAccess.skills.registerProvider !== "function") return;
			skillCtx.effect(() => registerTranslationSkillProvider(skillsAccess, ruleStore));
		});
		hostCtx.inject(["systemPrompt"], (promptCtx) => {
			const promptAccess = promptCtx;
			if (!promptAccess.systemPrompt || typeof promptAccess.systemPrompt.section !== "function") return;
			promptCtx.effect(() => registerTranslationSystemPrompt(promptAccess));
		});
	}
}

//#endregion
export { API_PREFIX, API_ROUTES, AppliedRuleDocRefSchema, Config, IndexedGlossaryRowSchema, PANEL_ID, PLUGIN_ID, RuleDocFormatSchema, RuleDocRoleSchema, RuleDocSectionKindSchema, RuleDocSectionPreviewSchema, RuleDocSectionSchema, RuleDocSummarySchema, RuleDocUpdateRequestSchema, RuleDocUploadRequestSchema, RuleDocumentSchema, STORAGE_DOMAIN, TOOL_NAMES, TRANSLATION_PROVIDER_NAME, TRANSLATION_ROUTE_PATHS, TRANSLATION_SKILL_NAME, TRANSLATION_SYSTEM_PROMPT_SECTION, TRANSLATION_SYSTEM_PROMPT_TEXT, apply, buildDownloadUrl, contentDispositionSafe, createTranslationRoutes, createTranslationTools, detectRuleStoreIntent, detectTranslationIntent, extractActorEmail, inject, name, registerTranslationPreStepHook, registerTranslationRoutes, registerTranslationSkillProvider, registerTranslationSystemPrompt, registerTranslationTools, toRuleDocSummary };