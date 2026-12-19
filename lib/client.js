window.__ModuleLoader__.load({id:"@sungroup/gaip-translation",factory:function(require){var module={exports:{}};var exports=module.exports;
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.tsx
var index_exports = {};
__export(index_exports, {
  API_BASE: () => API_BASE,
  CHAT_TOOLVIEW_KEYS: () => CHAT_TOOLVIEW_KEYS,
  ClientApiError: () => ClientApiError,
  DocViewerModal: () => DocViewerModal,
  EN_DICT: () => EN_DICT,
  LOCALE_NAMESPACE: () => LOCALE_NAMESPACE,
  SOURCE_LANG_OPTIONS: () => SOURCE_LANG_OPTIONS,
  STYLE_ELEMENT_ID: () => STYLE_ELEMENT_ID,
  TARGET_LANG_OPTIONS: () => TARGET_LANG_OPTIONS,
  TRANSLATION_CSS: () => TRANSLATION_CSS,
  TRANSLATION_TURN_DATA_KEY: () => TRANSLATION_TURN_DATA_KEY,
  TRANSLATION_TURN_TAIL_ID: () => TRANSLATION_TURN_TAIL_ID,
  TranslationDashboard: () => TranslationDashboard,
  TranslationNavIcon: () => TranslationNavIcon,
  TranslationToolCard: () => TranslationToolCard,
  TranslationTurnTail: () => TranslationTurnTail,
  VI_DICT: () => VI_DICT,
  apply: () => apply,
  createTranslationTurnDefinition: () => createTranslationTurnDefinition,
  createTranslator: () => createTranslator,
  deleteRuleDoc: () => deleteRuleDoc,
  detectLocale: () => detectLocale,
  exportDocxOnDemand: () => exportDocxOnDemand,
  extractBlockFallbackText: () => extractBlockFallbackText,
  extractRuleToolPayload: () => extractRuleToolPayload,
  extractTranslationPayload: () => extractTranslationPayload,
  fetchRuleDocDetail: () => fetchRuleDocDetail,
  fetchRuleDocs: () => fetchRuleDocs,
  fileToBase64: () => fileToBase64,
  formatBytes: () => formatBytes,
  formatDateTimeVi: () => formatDateTimeVi,
  formatDateVi: () => formatDateVi,
  formatLangPair: () => formatLangPair,
  getLangFullName: () => getLangFullName,
  getLangShortName: () => getLangShortName,
  guessLangPairFromFileName: () => guessLangPairFromFileName,
  inject: () => inject,
  mountTranslationStyles: () => mountTranslationStyles,
  registerPluginLocales: () => registerPluginLocales,
  selectTranslationTurnItems: () => selectTranslationTurnItems,
  toggleRuleDoc: () => toggleRuleDoc,
  triggerDocxDownload: () => triggerDocxDownload,
  updateRuleDoc: () => updateRuleDoc,
  uploadRuleDoc: () => uploadRuleDoc,
  useTranslator: () => useTranslator
});
module.exports = __toCommonJS(index_exports);
var import_react6 = __toESM(require("react"), 1);

// src/types.ts
var import_zod = require("zod");
var PANEL_ID = "gaip-translation";
var TOOL_NAMES = {
  GET_RULES: "translation_get_rules",
  TRANSLATE_TEXT: "translation_translate_text",
  TRANSLATE_URL: "translation_translate_url",
  TRANSLATE_DOCX: "translation_translate_docx",
  EXPORT_DOCX: "translation_export_docx",
  IMPORT_RULE: "translation_import_rule",
  MANAGE_RULES: "translation_manage_rules"
};
var RuleDocRoleSchema = import_zod.z.enum(["rule", "reference"]);
var RuleDocFormatSchema = import_zod.z.enum(["docx", "md", "txt", "xlsx", "gdocs"]);
var RuleDocSectionKindSchema = import_zod.z.enum([
  "core",
  "glossary",
  "sensitive",
  "prompt",
  "general"
]);
var RuleDocSectionSchema = import_zod.z.object({
  id: import_zod.z.string().trim().min(1),
  heading: import_zod.z.string().trim().min(1),
  level: import_zod.z.number().int().min(0).max(6),
  markdown: import_zod.z.string(),
  chars: import_zod.z.number().int().min(0),
  tablesCount: import_zod.z.number().int().min(0),
  tableRowsCount: import_zod.z.number().int().min(0),
  kind: RuleDocSectionKindSchema
});
var IndexedGlossaryRowSchema = import_zod.z.object({
  source: import_zod.z.string().trim().min(1),
  target: import_zod.z.string(),
  targetLang: import_zod.z.string().trim().min(1).max(16).optional(),
  targetsByLang: import_zod.z.record(import_zod.z.string(), import_zod.z.string()).optional(),
  avoid: import_zod.z.string().optional(),
  avoidByLang: import_zod.z.record(import_zod.z.string(), import_zod.z.string()).optional(),
  note: import_zod.z.string().optional(),
  sectionHeading: import_zod.z.string().trim().min(1),
  keepOriginal: import_zod.z.boolean()
});
var RuleDocumentSchema = import_zod.z.object({
  id: import_zod.z.string().trim().min(1),
  title: import_zod.z.string().trim().min(1),
  fileName: import_zod.z.string().trim().min(1),
  sourceLang: import_zod.z.string().trim().min(1).max(16),
  targetLang: import_zod.z.string().trim().min(1).max(16),
  role: RuleDocRoleSchema,
  format: RuleDocFormatSchema,
  sourceUrl: import_zod.z.string().trim().min(1).optional(),
  enabled: import_zod.z.boolean(),
  rawMarkdown: import_zod.z.string(),
  sections: import_zod.z.array(RuleDocSectionSchema),
  indexedTerms: import_zod.z.array(IndexedGlossaryRowSchema),
  detectedModes: import_zod.z.array(import_zod.z.string().trim().min(1)),
  totalChars: import_zod.z.number().int().min(0),
  sectionsCount: import_zod.z.number().int().min(0),
  tablesCount: import_zod.z.number().int().min(0),
  tableRowsCount: import_zod.z.number().int().min(0),
  updatedBy: import_zod.z.string().trim().min(1),
  updatedAt: import_zod.z.string().trim().min(1)
});
var RuleDocSectionPreviewSchema = import_zod.z.object({
  id: import_zod.z.string().trim().min(1),
  heading: import_zod.z.string().trim().min(1),
  level: import_zod.z.number().int().min(0).max(6),
  chars: import_zod.z.number().int().min(0),
  tablesCount: import_zod.z.number().int().min(0),
  tableRowsCount: import_zod.z.number().int().min(0),
  kind: RuleDocSectionKindSchema
});
var RuleDocSummarySchema = import_zod.z.object({
  id: import_zod.z.string().trim().min(1),
  title: import_zod.z.string().trim().min(1),
  fileName: import_zod.z.string().trim().min(1),
  sourceLang: import_zod.z.string().trim().min(1).max(16),
  targetLang: import_zod.z.string().trim().min(1).max(16),
  role: RuleDocRoleSchema,
  format: RuleDocFormatSchema,
  sourceUrl: import_zod.z.string().trim().min(1).optional(),
  enabled: import_zod.z.boolean(),
  detectedModes: import_zod.z.array(import_zod.z.string().trim().min(1)),
  totalChars: import_zod.z.number().int().min(0),
  sectionsCount: import_zod.z.number().int().min(0),
  tablesCount: import_zod.z.number().int().min(0),
  tableRowsCount: import_zod.z.number().int().min(0),
  termsCount: import_zod.z.number().int().min(0),
  sectionsPreview: import_zod.z.array(RuleDocSectionPreviewSchema),
  updatedBy: import_zod.z.string().trim().min(1),
  updatedAt: import_zod.z.string().trim().min(1)
});
var AppliedRuleDocRefSchema = import_zod.z.object({
  id: import_zod.z.string().trim().min(1),
  title: import_zod.z.string().trim().min(1),
  fileName: import_zod.z.string().trim().min(1),
  role: RuleDocRoleSchema,
  sourceLang: import_zod.z.string().trim().min(1).max(16),
  targetLang: import_zod.z.string().trim().min(1).max(16),
  detectedModes: import_zod.z.array(import_zod.z.string().trim().min(1))
});
var RuleDocUploadRequestSchema = import_zod.z.object({
  fileName: import_zod.z.string().trim().min(1).optional(),
  title: import_zod.z.string().trim().min(1).optional(),
  sourceLang: import_zod.z.string().trim().min(1).max(16).optional(),
  targetLang: import_zod.z.string().trim().min(1).max(16).optional(),
  role: RuleDocRoleSchema.optional(),
  enabled: import_zod.z.boolean().optional(),
  replaceId: import_zod.z.string().trim().min(1).optional(),
  replaceExisting: import_zod.z.boolean().optional(),
  autoDetectLang: import_zod.z.boolean().optional(),
  includeSkillManifest: import_zod.z.boolean().optional(),
  contentBase64: import_zod.z.string().min(1).optional(),
  contentText: import_zod.z.string().optional(),
  googleDocsUrl: import_zod.z.string().trim().min(1).optional()
});
var RuleDocUpdateRequestSchema = import_zod.z.object({
  id: import_zod.z.string().trim().min(1, "Thi\u1EBFu m\xE3 t\xE0i li\u1EC7u c\u1EA7n c\u1EADp nh\u1EADt."),
  title: import_zod.z.string().trim().min(1).optional(),
  sourceLang: import_zod.z.string().trim().min(1).max(16).optional(),
  targetLang: import_zod.z.string().trim().min(1).max(16).optional(),
  role: RuleDocRoleSchema.optional(),
  enabled: import_zod.z.boolean().optional()
});

// src/client/api.ts
var API_BASE = "api/gaip-translation";
var ClientApiError = class extends Error {
  status;
  code;
  recoveryHint;
  constructor(message, code = "API_ERROR", status, recoveryHint) {
    super(message);
    this.name = "ClientApiError";
    this.code = code;
    this.status = status;
    this.recoveryHint = recoveryHint;
  }
};
async function requestJson(endpoint, options = {}) {
  const url = `${API_BASE}/${endpoint}`;
  const method = options.method ?? "GET";
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: method === "POST" ? { "content-type": "application/json" } : void 0,
      body: method === "POST" ? JSON.stringify(options.body ?? {}) : void 0,
      signal: options.signal
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new ClientApiError("Y\xEAu c\u1EA7u \u0111\xE3 b\u1ECB h\u1EE7y.", "ABORTED");
    }
    const detail = err instanceof Error && err.message ? err.message : String(err);
    throw new ClientApiError(
      `Kh\xF4ng th\u1EC3 k\u1EBFt n\u1ED1i t\u1EDBi d\u1ECBch v\u1EE5 Kho quy t\u1EAFc d\u1ECBch tr\xEAn GenAI Platform (${detail}).`,
      "NETWORK_ERROR"
    );
  }
  let parsed;
  try {
    parsed = await res.json();
  } catch (_err) {
    if (!res.ok) {
      throw new ClientApiError(`M\xE1y ch\u1EE7 ph\u1EA3n h\u1ED3i l\u1ED7i HTTP ${res.status}.`, "HTTP_ERROR", res.status);
    }
    throw new ClientApiError(
      "Ph\u1EA3n h\u1ED3i t\u1EEB m\xE1y ch\u1EE7 kh\xF4ng \u0111\xFAng \u0111\u1ECBnh d\u1EA1ng JSON.",
      "INVALID_JSON",
      res.status
    );
  }
  if (!options.allowErrorPayload && parsed && typeof parsed === "object" && "ok" in parsed && parsed.ok === false) {
    const record = parsed;
    const msg = typeof record.error === "string" && record.error.trim() ? record.error.trim() : `M\xE1y ch\u1EE7 ph\u1EA3n h\u1ED3i l\u1ED7i HTTP ${res.status}.`;
    const code = typeof record.errorCode === "string" ? record.errorCode : "API_ERROR";
    const hint = typeof record.recoveryHint === "string" && record.recoveryHint.trim() ? record.recoveryHint.trim() : void 0;
    throw new ClientApiError(msg, code, res.status, hint);
  }
  if (!res.ok && !options.allowErrorPayload) {
    throw new ClientApiError(`M\xE1y ch\u1EE7 ph\u1EA3n h\u1ED3i l\u1ED7i HTTP ${res.status}.`, "HTTP_ERROR", res.status);
  }
  return parsed;
}
async function fetchRuleDocs(signal) {
  return requestJson("rule-docs", { method: "GET", signal });
}
async function fetchRuleDocDetail(id, signal) {
  return requestJson(
    `rule-docs-detail?id=${encodeURIComponent(id)}`,
    { method: "GET", signal }
  );
}
async function uploadRuleDoc(payload, signal) {
  return requestJson("rule-docs-upload", {
    method: "POST",
    body: payload,
    signal,
    allowErrorPayload: true
  });
}
async function updateRuleDoc(payload, signal) {
  return requestJson("rule-docs-update", {
    method: "POST",
    body: payload,
    signal
  });
}
async function toggleRuleDoc(id, enabled, signal) {
  return requestJson("rule-docs-toggle", {
    method: "POST",
    body: { id, enabled },
    signal
  });
}
async function deleteRuleDoc(id, signal) {
  return requestJson("rule-docs-delete", {
    method: "POST",
    body: { id },
    signal
  });
}
async function exportDocxOnDemand(payload, signal) {
  return requestJson("export-docx", {
    method: "POST",
    body: payload,
    signal
  });
}
async function triggerDocxDownload(downloadId, fileName, signal) {
  const url = `${API_BASE}/download?id=${encodeURIComponent(downloadId)}`;
  let res;
  try {
    res = await fetch(url, { method: "GET", signal });
  } catch (err) {
    const detail = err instanceof Error && err.message ? err.message : String(err);
    throw new ClientApiError(`Kh\xF4ng th\u1EC3 t\u1EA3i t\u1EC7p .docx (${detail}).`, "DOWNLOAD_FAILED");
  }
  if (!res.ok) {
    throw new ClientApiError(
      `Kh\xF4ng th\u1EC3 t\u1EA3i t\u1EC7p .docx (HTTP ${res.status}).`,
      "DOWNLOAD_FAILED",
      res.status
    );
  }
  const blob = await res.blob();
  const resolvedName = fileName && fileName.trim() ? fileName.trim().endsWith(".docx") ? fileName.trim() : `${fileName.trim()}.docx` : `translation-${downloadId.slice(0, 8)}.docx`;
  if (typeof document === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    return;
  }
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = resolvedName;
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } finally {
    setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 1e3);
  }
}
async function fileToBase64(file) {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (typeof btoa !== "function") {
    return Buffer.from(bytes).toString("base64");
  }
  const chunkSize = 8192;
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length));
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}
async function grammarlyStatus() {
  return requestJson("grammarly-status");
}
async function scoreTranslation(payload) {
  return requestJson("grammarly-score", { method: "POST", body: payload });
}

// src/client/components/TranslationDashboard.tsx
var import_react3 = require("react");

// src/client/format.ts
var SOURCE_LANG_OPTIONS = [
  "auto",
  "all",
  "vi",
  "en",
  "zh",
  "zh-hans",
  "zh-hant",
  "ko",
  "ja",
  "ru",
  "fr",
  "th",
  "hi",
  "ar"
];
var TARGET_LANG_OPTIONS = [
  "all",
  "en",
  "vi",
  "zh",
  "zh-hans",
  "zh-hant",
  "ko",
  "ja",
  "ru",
  "fr",
  "th",
  "hi",
  "ar"
];
var LANG_SHORT_VI = {
  auto: "T\u1EF1 \u0111\u1ED9ng",
  all: "D\xF9ng chung",
  vi: "Vi\u1EC7t",
  en: "Anh",
  zh: "Trung",
  "zh-hans": "Trung (Gi\u1EA3n th\u1EC3)",
  "zh-hant": "Trung (Ph\u1ED3n th\u1EC3)",
  ko: "H\xE0n",
  ja: "Nh\u1EADt",
  ru: "Nga",
  fr: "Ph\xE1p",
  th: "Th\xE1i",
  hi: "Hindi",
  ar: "\u1EA2 R\u1EADp"
};
var LANG_SHORT_EN = {
  auto: "Auto",
  all: "Universal",
  vi: "Vietnamese",
  en: "English",
  zh: "Chinese",
  "zh-hans": "Chinese (Simplified)",
  "zh-hant": "Chinese (Traditional)",
  ko: "Korean",
  ja: "Japanese",
  ru: "Russian",
  fr: "French",
  th: "Thai",
  hi: "Hindi",
  ar: "Arabic"
};
var LANG_FULL_VI = {
  auto: "T\u1EF1 \u0111\u1ED9ng",
  all: "T\u1EA5t c\u1EA3 ng\xF4n ng\u1EEF (D\xF9ng chung)",
  vi: "Ti\u1EBFng Vi\u1EC7t",
  en: "Ti\u1EBFng Anh",
  zh: "Ti\u1EBFng Trung",
  "zh-hans": "Ti\u1EBFng Trung \u2013 Gi\u1EA3n th\u1EC3",
  "zh-hant": "Ti\u1EBFng Trung \u2013 Ph\u1ED3n th\u1EC3",
  ko: "Ti\u1EBFng H\xE0n",
  ja: "Ti\u1EBFng Nh\u1EADt",
  ru: "Ti\u1EBFng Nga",
  fr: "Ti\u1EBFng Ph\xE1p",
  th: "Ti\u1EBFng Th\xE1i",
  hi: "Ti\u1EBFng Hindi",
  ar: "Ti\u1EBFng \u1EA2 R\u1EADp"
};
var LANG_FULL_EN = {
  auto: "Auto-detect",
  all: "All languages (Universal)",
  vi: "Vietnamese",
  en: "English",
  zh: "Chinese",
  "zh-hans": "Chinese (Simplified)",
  "zh-hant": "Chinese (Traditional)",
  ko: "Korean",
  ja: "Japanese",
  ru: "Russian",
  fr: "French",
  th: "Thai",
  hi: "Hindi",
  ar: "Arabic"
};
function getLangFullName(code, locale = "vi") {
  const key = code.trim().toLowerCase();
  const table = locale === "en" ? LANG_FULL_EN : LANG_FULL_VI;
  return table[key] ?? code.toUpperCase();
}
function getLangShortName(code, locale = "vi") {
  const key = code.trim().toLowerCase();
  const table = locale === "en" ? LANG_SHORT_EN : LANG_SHORT_VI;
  return table[key] ?? code.toUpperCase();
}
function formatLangPair(sourceLang, targetLang, locale = "vi") {
  const src = (sourceLang || "auto").trim().toLowerCase();
  const tgt = targetLang.trim().toLowerCase();
  if (tgt === "all" && (src === "auto" || src === "all")) {
    return getLangShortName("all", locale);
  }
  return `${getLangShortName(src, locale)} \u2192 ${getLangShortName(tgt, locale)}`;
}
function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  }
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}
function pad2(n) {
  return String(n).padStart(2, "0");
}
function parseDateValue(input) {
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  if (typeof input === "number" && Number.isFinite(input)) {
    const d = new Date(input);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (!trimmed) return null;
    const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (dateOnlyMatch) {
      const year = Number(dateOnlyMatch[1]);
      const month = Number(dateOnlyMatch[2]) - 1;
      const day = Number(dateOnlyMatch[3]);
      const d2 = new Date(year, month, day);
      return Number.isNaN(d2.getTime()) ? null : d2;
    }
    const d = new Date(trimmed);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}
function formatDateVi(input) {
  const date = parseDateValue(input);
  if (!date) return "\u2014";
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`;
}
function formatDateTimeVi(input) {
  const date = parseDateValue(input);
  if (!date) return "\u2014";
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}
var LANG_TOKEN_MAP = {
  "zh-hans": "zh-hans",
  zh_hans: "zh-hans",
  "zh-cn": "zh-hans",
  "zh-sg": "zh-hans",
  "zh-hant": "zh-hant",
  zh_hant: "zh-hant",
  "zh-tw": "zh-hant",
  "zh-hk": "zh-hant",
  viet: "vi",
  vietnam: "vi",
  vietnamese: "vi",
  vi: "vi",
  vn: "vi",
  anh: "en",
  english: "en",
  en: "en",
  eng: "en",
  trung: "zh",
  hoa: "zh",
  chinese: "zh",
  zh: "zh",
  cn: "zh",
  han: "ko",
  korean: "ko",
  ko: "ko",
  kr: "ko",
  nhat: "ja",
  japanese: "ja",
  ja: "ja",
  jp: "ja",
  nga: "ru",
  russian: "ru",
  ru: "ru",
  phap: "fr",
  french: "fr",
  fr: "fr",
  thai: "th",
  th: "th",
  hindi: "hi",
  hi: "hi",
  arabic: "ar",
  arap: "ar",
  "a-rap": "ar",
  ar: "ar"
};
var LANG_TOKEN_PATTERN = Object.keys(LANG_TOKEN_MAP).sort((a, b) => b.length - a.length).map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
var LANG_PAIR_REGEX = new RegExp(
  `(?<![a-z0-9])(${LANG_TOKEN_PATTERN})(?:\\s*(?:[-\u2013\u2014_/>\u2192]|to|sang)\\s*|\\s+)(${LANG_TOKEN_PATTERN})(?![a-z0-9])`,
  "i"
);
var UNIVERSAL_FILENAME_RE = /(?:^|[-_\s.])(?:general[-_\s]?rules|universal[-_\s]?rules|common[-_\s]?rules|all[-_\s]?lang(?:uage)?s?|multilingual|da[-_\s]?ngon[-_\s]?ngu|intl[-_\s]?core|international[-_\s]?(?:glossary|rules|core|guide)|dung[-_\s]?chung)(?:$|[-_\s.])/i;
function stripDiacritics(input) {
  return input.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d");
}
function guessLangPairFromFileName(name) {
  if (!name || typeof name !== "string") return null;
  const baseName = name.replace(/^.*[\\/]/, "");
  const withoutExt = baseName.replace(/\.[^.]+$/, "");
  const normalized = stripDiacritics(withoutExt).toLowerCase();
  if (UNIVERSAL_FILENAME_RE.test(normalized)) {
    const prefix = /^(vi|en|zh|ko|ja|ru|fr|th|hi|ar)[-_]/i.exec(normalized);
    if (prefix) {
      return { sourceLang: prefix[1].toLowerCase(), targetLang: "all" };
    }
    if (normalized.includes("international-glossary") || normalized.includes("international_glossary")) {
      return { sourceLang: "vi", targetLang: "all" };
    }
    return { sourceLang: "auto", targetLang: "all" };
  }
  const match = LANG_PAIR_REGEX.exec(normalized);
  if (!match) return null;
  const sourceLang = LANG_TOKEN_MAP[match[1].toLowerCase()];
  const targetLang = LANG_TOKEN_MAP[match[2].toLowerCase()];
  if (!sourceLang || !targetLang || sourceLang === targetLang) {
    return null;
  }
  return { sourceLang, targetLang };
}
function isRuleToolCardPayload(value) {
  if (!value || typeof value !== "object") return false;
  const rec = value;
  if (typeof rec.ok !== "boolean" || typeof rec.action !== "string") return false;
  return ["import", "list", "toggle", "update", "delete"].includes(rec.action);
}
function tryParseRuleToolJson(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed);
    if (isRuleToolCardPayload(parsed)) return parsed;
  } catch {
  }
  return null;
}
function extractRuleToolPayload(block) {
  if (!block || typeof block !== "object") return null;
  if (block.meta && typeof block.meta === "object") {
    if (isRuleToolCardPayload(block.meta)) return block.meta;
    if ("payload" in block.meta && isRuleToolCardPayload(block.meta.payload)) {
      return block.meta.payload;
    }
  }
  if (isRuleToolCardPayload(block.content)) return block.content;
  if (typeof block.content === "string") {
    return tryParseRuleToolJson(block.content);
  }
  if (Array.isArray(block.content)) {
    for (const part of block.content) {
      if (isRuleToolCardPayload(part)) return part;
      if (typeof part === "string") {
        const parsed = tryParseRuleToolJson(part);
        if (parsed) return parsed;
      } else if (part && typeof part === "object" && typeof part.text === "string") {
        const parsed = tryParseRuleToolJson(part.text);
        if (parsed) return parsed;
      }
    }
  }
  return null;
}
function isPostCheckResult(value) {
  if (!value || typeof value !== "object") return false;
  const record = value;
  return typeof record.passed === "boolean" && typeof record.appliedGlossaryCount === "number" && Array.isArray(record.issues);
}
function isTranslationResultPayload(value) {
  if (!value || typeof value !== "object") return false;
  const record = value;
  if (record.ok === true) {
    return typeof record.targetLang === "string" && typeof record.translatedText === "string" && isPostCheckResult(record.postCheck);
  }
  if (record.ok === false) {
    return typeof record.error === "string" && typeof record.errorCode === "string";
  }
  return false;
}
function tryParseJsonPayload(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidates = [trimmed];
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace && (firstBrace > 0 || lastBrace < trimmed.length - 1)) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (isTranslationResultPayload(parsed)) {
        return parsed;
      }
      if (parsed && typeof parsed === "object" && "result" in parsed) {
        const inner = parsed.result;
        if (isTranslationResultPayload(inner)) {
          return inner;
        }
      }
    } catch (_err) {
    }
  }
  return null;
}
function extractBlockFallbackText(block) {
  if (!block || typeof block !== "object") return "";
  const content = block.content;
  let text = "";
  if (typeof content === "string") {
    text = content.trim();
  } else if (Array.isArray(content)) {
    text = content.map((part) => {
      if (typeof part === "string") return part;
      if (part && typeof part === "object" && typeof part.text === "string") {
        return part.text;
      }
      return "";
    }).filter(Boolean).join("\n").trim();
  } else if (content && typeof content === "object" && typeof content.message === "string") {
    text = content.message.trim();
  }
  return text;
}
function extractTranslationPayload(block) {
  if (!block || typeof block !== "object") return null;
  if (block.meta && typeof block.meta === "object") {
    if (isTranslationResultPayload(block.meta)) {
      return block.meta;
    }
    if ("payload" in block.meta && isTranslationResultPayload(block.meta.payload)) {
      return block.meta.payload;
    }
    if ("result" in block.meta && isTranslationResultPayload(block.meta.result)) {
      return block.meta.result;
    }
  }
  const content = block.content;
  if (isTranslationResultPayload(content)) {
    return content;
  }
  if (typeof content === "string") {
    const parsed = tryParseJsonPayload(content);
    if (parsed) return parsed;
  } else if (Array.isArray(content)) {
    for (const part of content) {
      if (isTranslationResultPayload(part)) {
        return part;
      }
      if (typeof part === "string") {
        const parsed = tryParseJsonPayload(part);
        if (parsed) return parsed;
      } else if (part && typeof part === "object" && typeof part.text === "string") {
        const parsed = tryParseJsonPayload(part.text);
        if (parsed) return parsed;
      }
    }
  }
  if (block.isError) {
    const errText = extractBlockFallbackText(block);
    if (errText) {
      return {
        ok: false,
        errorCode: "TOOL_ERROR",
        error: errText
      };
    }
  }
  return null;
}

// src/client/i18n.ts
var import_react = require("react");

// locale/en.json
var en_default = {
  meta: {
    title: "Translation Rules & Smart Translator",
    description: "Drag and drop translation rule documents (.docx, .md, .txt, .xlsx, .zip), choose a folder, or paste public Google Docs links to automatically apply multilingual rules and manage them via chat on GenAI Platform."
  },
  nav: {
    title: "Translation Rules"
  },
  header: {
    title: "Translation Rule Store",
    subtitle: "Manage translation rules and integrations."
  },
  dropzone: {
    title: "Drop one or more rule documents (.docx, .md, .txt, .xlsx, .zip) here",
    hint: "Supports multi-file upload, .zip packages, and folder selection \u2014 auto-detects languages (EN, ZH-Hans, ZH-Hant, KO, JA, RU, FR, TH, HI, AR, Universal) and terminology tables.",
    chooseFile: "Choose files",
    chooseFolder: "Choose folder",
    changeFile: "Change files",
    clearFile: "Clear",
    selectedCount: "{count} files selected",
    autoDetectLang: "Auto-detect language",
    autoDetectHint: "Detects language pair per file from filename and content",
    sourceLang: "Source language",
    targetLang: "Target language",
    roleLabel: "Document type",
    roleRule: "Translation rules",
    roleReference: "Reference document",
    uploadBtn: "Add to store",
    uploadBatchBtn: "Import {count} files",
    uploading: "Extracting & importing...",
    uploadingProgress: "Importing {current}/{total}: {fileName}",
    gdocsPlaceholder: "Or paste a public Google Docs link (https://docs.google.com/document/d/...)",
    gdocsBtn: "Import link",
    gdocsLoading: "Importing link...",
    unsupportedFile: "Unsupported format. Please select .docx, .md, .txt, .xlsx, or .zip files.",
    unsupportedReplaceFile: "Unsupported replacement format. Please select a .docx, .md, .txt, or .xlsx file.",
    invalidGdocsUrl: "Please paste a valid Google Docs URL.",
    uploadSuccess: "Added {title} ({sections} sections \xB7 {tables} tables \xB7 {terms} glossary rows).",
    batchSuccess: "Imported {imported} document(s), updated {updated}, skipped {skipped}.",
    batchWithErrors: "Imported {imported} document(s), updated {updated}, skipped {skipped}, failed {failed}.",
    replaceSuccess: "Updated {title} ({sections} sections \xB7 {tables} tables \xB7 {terms} glossary rows)."
  },
  list: {
    title: "Documents in store",
    filterAll: "All",
    searchPlaceholder: "Search by document title or file name...",
    emptyStore: "No rule documents yet. Drop .docx / .md / .txt / .xlsx / .zip files, choose a folder, or paste a Google Docs link above to get started.",
    emptyFilter: "No documents match the current filter.",
    roleBadgeRule: "Rule",
    roleBadgeReference: "Reference",
    toggleEnabled: "Enabled",
    toggleDisabled: "Disabled",
    statsSummary: "{sections} sections \xB7 {tables} tables \xB7 {terms} terms \xB7 {size}",
    updatedBy: "Updated {date} by {email}",
    viewContent: "View content",
    editMeta: "Edit language",
    saveMeta: "Save",
    savingMeta: "Saving...",
    editTitlePlaceholder: "Document title",
    updateSuccess: "Updated metadata for {title}.",
    replaceVersion: "Replace version",
    replacing: "Replacing...",
    deleteConfirm: "Delete?",
    deleteSuccess: "Document deleted from store.",
    toggleSuccessOn: "Document enabled.",
    toggleSuccessOff: "Document disabled."
  },
  viewer: {
    title: "Rule document content",
    tocTitle: "Contents ({count})",
    allSections: "All sections",
    searchPlaceholder: "Search within document content...",
    noMatch: "No sections match your search query.",
    kindCore: "Core rules",
    kindGlossary: "Glossary",
    kindSensitive: "Sensitive notes",
    kindPrompt: "Prompt guide",
    kindGeneral: "General",
    sectionMeta: "{tables} tables \xB7 {rows} rows \xB7 {chars} chars",
    retry: "Retry",
    loadError: "Failed to load document details."
  },
  chatCard: {
    title: "Translation result",
    ruleStoreTitle: "Translation Rule Store",
    preparing: "Preparing translation request...",
    translatingText: "Translating text with rule store...",
    translatingUrl: "Reading web URL & translating with rule store...",
    translatingDocx: "Processing .docx & preserving layout...",
    exportingDocxRunning: "Generating .docx file...",
    importingRuleRunning: "Extracting & importing into Translation Rule Store...",
    managingRulesRunning: "Updating Translation Rule Store...",
    importSummary: "Imported {imported} \xB7 Updated {updated} \xB7 Skipped {skipped}",
    importFailedCount: "{failed} failed",
    manageListSummary: "{total} document(s) in store ({enabled} enabled)",
    manageToggledOn: "Rule document enabled",
    manageToggledOff: "Rule document disabled",
    manageUpdated: "Rule document metadata updated",
    manageDeleted: "Rule document removed from store",
    sourceText: "Text",
    sourceUrl: "Web URL",
    sourceGdocs: "Google Docs",
    sourceDocx: ".docx file",
    appliedDocsLabel: "Applied rules",
    noRuleSetBadge: "No custom rules",
    glossaryApplied: "{count} terms matched",
    paragraphsCount: "{count} paragraphs",
    compliancePassed: "Post-check passed",
    complianceWarnings: "{count} post-check warnings",
    issueDoNotUse: 'Avoided term "{term}" ({count}x)',
    issueSuggestion: 'Suggested replacement: "{replacement}"',
    issueKeepOriginal: 'Missing keep-original brand term "{term}"',
    notesToVerifyTitle: "Needs editor verification (NOTES TO VERIFY)",
    notesToVerifyCount: "{count} items",
    notesShow: "Expand",
    notesHide: "Collapse",
    downloadDocx: "Download .docx",
    downloadingDocx: "Downloading...",
    exportAndDownloadDocx: "Export & Download .docx",
    exportingDocx: "Exporting .docx...",
    previewShow: "Quick preview",
    previewHide: "Hide preview",
    errorTitle: "Request failed",
    recoveryHintTitle: "How to resolve"
  },
  actions: {
    cancel: "Cancel",
    confirm: "Confirm",
    delete: "Delete",
    close: "Close",
    refresh: "Refresh"
  },
  errors: {
    loadFailed: "Failed to load rule documents.",
    uploadFailed: "Failed to upload rule document.",
    updateFailed: "Failed to update rule document.",
    toggleFailed: "Failed to update document status.",
    deleteFailed: "Failed to delete document.",
    downloadFailed: "Failed to download .docx.",
    exportFailed: "Failed to export .docx."
  },
  grammarly: {
    rules: "Rules",
    tab: "Integrations",
    title: "Grammarly Writing Score",
    intro: "Your translation is sent to Grammarly only when you select Score. Only English is enabled; Grammarly has not published a language list for this API.",
    connected: "Configured",
    disconnected: "Not connected: an administrator must enable the integration and configure OAuth on the server.",
    unknown: "Could not check the connection.",
    score: "Score with Grammarly",
    loading: "Scoring\u2026",
    result: "Grammarly score: {score}/100",
    unsupported: "Only English translations can currently be scored.",
    error: "Could not score this translation. Try again or contact an administrator.",
    short: "Grammarly needs at least 30 words to return a score.",
    noScore: "Grammarly did not return a score for this document.",
    access: "Grammarly denied access; check the OAuth permissions.",
    unavailable: "The translated file has expired; translate it again to score it.",
    tooLarge: "The document exceeds Grammarly\u2019s 4 MB limit.",
    navigation: "Translation navigation",
    checking: "Checking status\u2026",
    statusNote: "Configured means server settings are present; it does not verify credentials or API access.",
    setup: "Setup and testing guidance",
    contactAdmin: "Writing Score uses OAuth credentials issued by an eligible organization. An ordinary personal Grammarly account generally cannot create them; contact your organization\u2019s administrator. The current server configuration applies to all users; personal connections are not available yet.",
    adminTitle: "For administrators",
    stepCredentials: "Confirm your Grammarly Enterprise or Education organization has Writing Score API access. In Grammarly Admin panel, open Organization \u2192 OAuth 2.0 credentials and request scores-api:read and scores-api:write.",
    stepSecrets: "Provide GRAMMARLY_CLIENT_ID and GRAMMARLY_CLIENT_SECRET using the server environment\u2019s secret mechanism.",
    stepEnable: "Enable grammarlyEnabled in the plugin configuration and restart the plugin.",
    stepTest: "Translate an English text of at least 30 words, then select Score with Grammarly in the translation result. A provider score confirms the test; check permissions if it fails.",
    noSecrets: "Never share credentials in chat or commit them to source control.",
    docs: "Grammarly Writing Score API documentation",
    statusDisconnected: "Not configured",
    oauthDocs: "Grammarly OAuth credential requirements"
  },
  navigation: {
    add: "Add or import rules",
    library: "Rule library"
  }
};

// locale/vi.json
var vi_default = {
  meta: {
    title: "Kho Quy t\u1EAFc & D\u1ECBch thu\u1EADt Th\xF4ng minh",
    description: "K\xE9o-th\u1EA3 t\xE0i li\u1EC7u quy t\u1EAFc d\u1ECBch (.docx, .md, .txt, .xlsx, .zip), ch\u1ECDn th\u01B0 m\u1EE5c ho\u1EB7c d\xE1n link Google Docs c\xF4ng khai \u0111\u1EC3 t\u1EF1 \u0111\u1ED9ng \xE1p d\u1EE5ng cho m\u1ECDi ng\xF4n ng\u1EEF khi d\u1ECBch v\xE0 qu\u1EA3n l\xFD ngay trong chat tr\xEAn GenAI Platform."
  },
  nav: {
    title: "Kho quy t\u1EAFc d\u1ECBch"
  },
  header: {
    title: "Kho quy t\u1EAFc d\u1ECBch",
    subtitle: "Qu\u1EA3n l\xFD quy t\u1EAFc d\u1ECBch v\xE0 t\xEDch h\u1EE3p."
  },
  dropzone: {
    title: "K\xE9o-th\u1EA3 m\u1ED9t ho\u1EB7c nhi\u1EC1u t\u1EC7p quy t\u1EAFc (.docx, .md, .txt, .xlsx, .zip) v\xE0o \u0111\xE2y",
    hint: "H\u1ED7 tr\u1EE3 ch\u1ECDn nhi\u1EC1u t\u1EC7p, t\u1EA3i g\xF3i .zip ho\u1EB7c ch\u1ECDn c\u1EA3 th\u01B0 m\u1EE5c \u2014 t\u1EF1 \u0111\u1ED9ng nh\u1EADn di\u1EC7n ng\xF4n ng\u1EEF (Anh, Trung Gi\u1EA3n/Ph\u1ED3n, H\xE0n, Nh\u1EADt, Nga, Ph\xE1p, Th\xE1i, Hindi, \u1EA2 R\u1EADp, D\xF9ng chung) v\xE0 b\u1EA3ng thu\u1EADt ng\u1EEF.",
    chooseFile: "Ch\u1ECDn t\u1EC7p",
    chooseFolder: "Ch\u1ECDn th\u01B0 m\u1EE5c",
    changeFile: "\u0110\u1ED5i t\u1EC7p",
    clearFile: "B\u1ECF ch\u1ECDn",
    selectedCount: "\u0110\xE3 ch\u1ECDn {count} t\u1EC7p",
    autoDetectLang: "T\u1EF1 \u0111\u1ED9ng nh\u1EADn di\u1EC7n ng\xF4n ng\u1EEF",
    autoDetectHint: "T\u1EF1 \u0111\u1ED9ng nh\u1EADn di\u1EC7n t\u1EEBng t\u1EC7p theo t\xEAn t\u1EC7p v\xE0 n\u1ED9i dung",
    sourceLang: "Ng\xF4n ng\u1EEF ngu\u1ED3n",
    targetLang: "Ng\xF4n ng\u1EEF \u0111\xEDch",
    roleLabel: "Lo\u1EA1i t\xE0i li\u1EC7u",
    roleRule: "Quy t\u1EAFc d\u1ECBch",
    roleReference: "T\xE0i li\u1EC7u tham chi\u1EBFu",
    uploadBtn: "N\u1EA1p v\xE0o kho",
    uploadBatchBtn: "N\u1EA1p {count} t\u1EC7p v\xE0o kho",
    uploading: "\u0110ang b\xF3c t\xE1ch & n\u1EA1p...",
    uploadingProgress: "\u0110ang n\u1EA1p {current}/{total}: {fileName}",
    gdocsPlaceholder: "Ho\u1EB7c d\xE1n link Google Docs chia s\u1EBB c\xF4ng khai (https://docs.google.com/document/d/...)",
    gdocsBtn: "N\u1EA1p link",
    gdocsLoading: "\u0110ang t\u1EA3i link...",
    unsupportedFile: "\u0110\u1ECBnh d\u1EA1ng ch\u01B0a h\u1ED7 tr\u1EE3. Vui l\xF2ng ch\u1ECDn t\u1EC7p .docx, .md, .txt, .xlsx ho\u1EB7c .zip.",
    unsupportedReplaceFile: "\u0110\u1ECBnh d\u1EA1ng thay th\u1EBF ch\u01B0a h\u1ED7 tr\u1EE3. Vui l\xF2ng ch\u1ECDn t\u1EC7p .docx, .md, .txt ho\u1EB7c .xlsx.",
    invalidGdocsUrl: "Vui l\xF2ng d\xE1n \u0111\u01B0\u1EDDng d\u1EABn Google Docs h\u1EE3p l\u1EC7.",
    uploadSuccess: "\u0110\xE3 n\u1EA1p {title} ({sections} m\u1EE5c \xB7 {tables} b\u1EA3ng \xB7 {terms} d\xF2ng thu\u1EADt ng\u1EEF).",
    batchSuccess: "\u0110\xE3 nh\u1EADp {imported} t\xE0i li\u1EC7u, c\u1EADp nh\u1EADt {updated}, b\u1ECF qua {skipped}.",
    batchWithErrors: "\u0110\xE3 nh\u1EADp {imported} t\xE0i li\u1EC7u, c\u1EADp nh\u1EADt {updated}, b\u1ECF qua {skipped}, l\u1ED7i {failed}.",
    replaceSuccess: "\u0110\xE3 c\u1EADp nh\u1EADt b\u1EA3n m\u1EDBi cho {title} ({sections} m\u1EE5c \xB7 {tables} b\u1EA3ng \xB7 {terms} d\xF2ng thu\u1EADt ng\u1EEF)."
  },
  list: {
    title: "T\xE0i li\u1EC7u trong kho",
    filterAll: "T\u1EA5t c\u1EA3",
    searchPlaceholder: "T\xECm ki\u1EBFm theo t\xEAn t\xE0i li\u1EC7u ho\u1EB7c t\xEAn file...",
    emptyStore: "Kho ch\u01B0a c\xF3 t\xE0i li\u1EC7u quy t\u1EAFc n\xE0o. K\xE9o-th\u1EA3 t\u1EC7p (.docx, .md, .txt, .xlsx, .zip), ch\u1ECDn th\u01B0 m\u1EE5c ho\u1EB7c d\xE1n link Google Docs \u1EDF tr\xEAn \u0111\u1EC3 b\u1EAFt \u0111\u1EA7u.",
    emptyFilter: "Kh\xF4ng t\xECm th\u1EA5y t\xE0i li\u1EC7u n\xE0o kh\u1EDBp b\u1ED9 l\u1ECDc hi\u1EC7n t\u1EA1i.",
    roleBadgeRule: "Quy t\u1EAFc",
    roleBadgeReference: "Tham chi\u1EBFu",
    toggleEnabled: "\u0110ang b\u1EADt \xE1p d\u1EE5ng",
    toggleDisabled: "\u0110ang t\u1EAFt",
    statsSummary: "{sections} m\u1EE5c \xB7 {tables} b\u1EA3ng \xB7 {terms} thu\u1EADt ng\u1EEF \xB7 {size}",
    updatedBy: "C\u1EADp nh\u1EADt {date} b\u1EDFi {email}",
    viewContent: "Xem n\u1ED9i dung",
    editMeta: "S\u1EEDa c\u1EB7p ng\xF4n ng\u1EEF",
    saveMeta: "L\u01B0u",
    savingMeta: "\u0110ang l\u01B0u...",
    editTitlePlaceholder: "Ti\xEAu \u0111\u1EC1 t\xE0i li\u1EC7u",
    updateSuccess: "\u0110\xE3 c\u1EADp nh\u1EADt th\xF4ng tin t\xE0i li\u1EC7u {title}.",
    replaceVersion: "Thay b\u1EA3n m\u1EDBi",
    replacing: "\u0110ang thay...",
    deleteConfirm: "X\xF3a?",
    deleteSuccess: "\u0110\xE3 x\xF3a t\xE0i li\u1EC7u kh\u1ECFi kho.",
    toggleSuccessOn: "\u0110\xE3 b\u1EADt \xE1p d\u1EE5ng t\xE0i li\u1EC7u.",
    toggleSuccessOff: "\u0110\xE3 t\u1EAFt \xE1p d\u1EE5ng t\xE0i li\u1EC7u."
  },
  viewer: {
    title: "N\u1ED9i dung t\xE0i li\u1EC7u quy t\u1EAFc",
    tocTitle: "M\u1EE5c l\u1EE5c ({count})",
    allSections: "T\u1EA5t c\u1EA3 c\xE1c m\u1EE5c",
    searchPlaceholder: "T\xECm nhanh trong n\u1ED9i dung t\xE0i li\u1EC7u...",
    noMatch: "Kh\xF4ng c\xF3 m\u1EE5c n\xE0o kh\u1EDBp t\u1EEB kh\xF3a t\xECm ki\u1EBFm.",
    kindCore: "Quy t\u1EAFc l\xF5i",
    kindGlossary: "Thu\u1EADt ng\u1EEF",
    kindSensitive: "L\u01B0u \xFD nh\u1EA1y c\u1EA3m",
    kindPrompt: "H\u01B0\u1EDBng d\u1EABn m\u1EABu",
    kindGeneral: "N\u1ED9i dung chung",
    sectionMeta: "{tables} b\u1EA3ng \xB7 {rows} d\xF2ng \xB7 {chars} k\xFD t\u1EF1",
    retry: "Th\u1EED t\u1EA3i l\u1EA1i",
    loadError: "Kh\xF4ng th\u1EC3 t\u1EA3i chi ti\u1EBFt t\xE0i li\u1EC7u."
  },
  chatCard: {
    title: "K\u1EBFt qu\u1EA3 d\u1ECBch thu\u1EADt",
    ruleStoreTitle: "Kho quy t\u1EAFc d\u1ECBch",
    preparing: "\u0110ang chu\u1EA9n b\u1ECB y\xEAu c\u1EA7u d\u1ECBch...",
    translatingText: "\u0110ang d\u1ECBch v\u0103n b\u1EA3n theo Kho quy t\u1EAFc...",
    translatingUrl: "\u0110ang \u0111\u1ECDc n\u1ED9i dung link web & d\u1ECBch theo Kho quy t\u1EAFc...",
    translatingDocx: "\u0110ang x\u1EED l\xFD t\u1EC7p .docx & gi\u1EEF nguy\xEAn \u0111\u1ECBnh d\u1EA1ng...",
    exportingDocxRunning: "\u0110ang d\u1EF1ng t\u1EC7p .docx...",
    importingRuleRunning: "\u0110ang b\xF3c t\xE1ch & n\u1EA1p v\xE0o Kho quy t\u1EAFc d\u1ECBch...",
    managingRulesRunning: "\u0110ang c\u1EADp nh\u1EADt Kho quy t\u1EAFc d\u1ECBch...",
    importSummary: "\u0110\xE3 n\u1EA1p {imported} \xB7 C\u1EADp nh\u1EADt {updated} \xB7 B\u1ECF qua {skipped}",
    importFailedCount: "L\u1ED7i {failed}",
    manageListSummary: "{total} t\xE0i li\u1EC7u trong kho ({enabled} \u0111ang b\u1EADt)",
    manageToggledOn: "\u0110\xE3 b\u1EADt \xE1p d\u1EE5ng t\xE0i li\u1EC7u quy t\u1EAFc",
    manageToggledOff: "\u0110\xE3 t\u1EAFt \xE1p d\u1EE5ng t\xE0i li\u1EC7u quy t\u1EAFc",
    manageUpdated: "\u0110\xE3 c\u1EADp nh\u1EADt th\xF4ng tin t\xE0i li\u1EC7u quy t\u1EAFc",
    manageDeleted: "\u0110\xE3 x\xF3a t\xE0i li\u1EC7u kh\u1ECFi Kho quy t\u1EAFc d\u1ECBch",
    sourceText: "V\u0103n b\u1EA3n",
    sourceUrl: "Link web",
    sourceGdocs: "Google Docs",
    sourceDocx: "T\u1EC7p .docx",
    appliedDocsLabel: "Quy t\u1EAFc \u0111\xE3 \xE1p d\u1EE5ng",
    noRuleSetBadge: "Ch\u01B0a c\xF3 quy t\u1EAFc ri\xEAng",
    glossaryApplied: "{count} thu\u1EADt ng\u1EEF kh\u1EDBp",
    paragraphsCount: "{count} \u0111o\u1EA1n",
    compliancePassed: "Tu\xE2n th\u1EE7 h\u1EADu ki\u1EC3m",
    complianceWarnings: "{count} c\u1EA3nh b\xE1o h\u1EADu ki\u1EC3m",
    issueDoNotUse: 'T\u1EEB tr\xE1nh d\xF9ng "{term}" ({count} l\u1EA7n)',
    issueSuggestion: 'G\u1EE3i \xFD thay b\u1EB1ng: "{replacement}"',
    issueKeepOriginal: 'Thi\u1EBFu thu\u1EADt ng\u1EEF th\u01B0\u01A1ng hi\u1EC7u gi\u1EEF nguy\xEAn "{term}"',
    notesToVerifyTitle: "C\u1EA7n bi\xEAn t\u1EADp vi\xEAn ki\u1EC3m ch\u1EE9ng (NOTES TO VERIFY)",
    notesToVerifyCount: "{count} \u0111i\u1EC3m",
    notesShow: "M\u1EDF r\u1ED9ng",
    notesHide: "Thu g\u1ECDn",
    downloadDocx: "T\u1EA3i xu\u1ED1ng .docx",
    downloadingDocx: "\u0110ang t\u1EA3i t\u1EC7p...",
    exportAndDownloadDocx: "Xu\u1EA5t & T\u1EA3i .docx",
    exportingDocx: "\u0110ang xu\u1EA5t .docx...",
    previewShow: "Xem nhanh b\u1EA3n d\u1ECBch",
    previewHide: "Thu g\u1ECDn b\u1EA3n d\u1ECBch",
    errorTitle: "Kh\xF4ng th\u1EC3 ho\xE0n t\u1EA5t y\xEAu c\u1EA7u",
    recoveryHintTitle: "H\u01B0\u1EDBng d\u1EABn kh\u1EAFc ph\u1EE5c"
  },
  actions: {
    cancel: "H\u1EE7y",
    confirm: "X\xE1c nh\u1EADn",
    delete: "X\xF3a",
    close: "\u0110\xF3ng",
    refresh: "L\xE0m m\u1EDBi"
  },
  errors: {
    loadFailed: "Kh\xF4ng th\u1EC3 t\u1EA3i danh s\xE1ch t\xE0i li\u1EC7u quy t\u1EAFc.",
    uploadFailed: "Kh\xF4ng th\u1EC3 n\u1EA1p t\xE0i li\u1EC7u v\xE0o kho.",
    updateFailed: "Kh\xF4ng th\u1EC3 c\u1EADp nh\u1EADt th\xF4ng tin t\xE0i li\u1EC7u.",
    toggleFailed: "Kh\xF4ng th\u1EC3 c\u1EADp nh\u1EADt tr\u1EA1ng th\xE1i b\u1EADt/t\u1EAFt.",
    deleteFailed: "Kh\xF4ng th\u1EC3 x\xF3a t\xE0i li\u1EC7u.",
    downloadFailed: "Kh\xF4ng th\u1EC3 t\u1EA3i t\u1EC7p .docx.",
    exportFailed: "Kh\xF4ng th\u1EC3 xu\u1EA5t t\u1EC7p .docx."
  },
  grammarly: {
    rules: "Quy t\u1EAFc",
    tab: "T\xEDch h\u1EE3p",
    title: "Grammarly Writing Score",
    intro: "Ch\u1EC9 g\u1EEDi b\u1EA3n d\u1ECBch t\u1EDBi Grammarly khi b\u1EA1n b\u1EA5m Ch\u1EA5m \u0111i\u1EC3m. Hi\u1EC7n ch\u1EC9 cho ph\xE9p ti\u1EBFng Anh; Grammarly ch\u01B0a c\xF4ng b\u1ED1 danh s\xE1ch ng\xF4n ng\u1EEF c\u1EE7a API n\xE0y.",
    connected: "\u0110\xE3 c\u1EA5u h\xECnh",
    disconnected: "Ch\u01B0a k\u1EBFt n\u1ED1i: qu\u1EA3n tr\u1ECB vi\xEAn c\u1EA7n b\u1EADt t\xEDch h\u1EE3p v\xE0 c\u1EA5u h\xECnh OAuth tr\xEAn m\xE1y ch\u1EE7.",
    unknown: "Kh\xF4ng th\u1EC3 ki\u1EC3m tra k\u1EBFt n\u1ED1i.",
    score: "Ch\u1EA5m \u0111i\u1EC3m v\u1EDBi Grammarly",
    loading: "\u0110ang ch\u1EA5m \u0111i\u1EC3m\u2026",
    result: "\u0110i\u1EC3m Grammarly: {score}/100",
    unsupported: "Hi\u1EC7n ch\u1EC9 cho ph\xE9p ch\u1EA5m \u0111i\u1EC3m b\u1EA3n d\u1ECBch ti\u1EBFng Anh.",
    error: "Kh\xF4ng th\u1EC3 ch\u1EA5m \u0111i\u1EC3m. H\xE3y th\u1EED l\u1EA1i ho\u1EB7c li\xEAn h\u1EC7 qu\u1EA3n tr\u1ECB vi\xEAn.",
    short: "Grammarly c\u1EA7n \xEDt nh\u1EA5t 30 t\u1EEB \u0111\u1EC3 tr\u1EA3 \u0111i\u1EC3m.",
    noScore: "Grammarly kh\xF4ng tr\u1EA3 \u0111i\u1EC3m cho t\xE0i li\u1EC7u n\xE0y.",
    access: "Grammarly t\u1EEB ch\u1ED1i quy\u1EC1n truy c\u1EADp; h\xE3y ki\u1EC3m tra quy\u1EC1n OAuth.",
    unavailable: "T\u1EC7p d\u1ECBch \u0111\xE3 h\u1EBFt h\u1EA1n; h\xE3y d\u1ECBch l\u1EA1i \u0111\u1EC3 ch\u1EA5m \u0111i\u1EC3m.",
    tooLarge: "T\xE0i li\u1EC7u v\u01B0\u1EE3t gi\u1EDBi h\u1EA1n 4 MB c\u1EE7a Grammarly.",
    navigation: "\u0110i\u1EC1u h\u01B0\u1EDBng d\u1ECBch thu\u1EADt",
    checking: "\u0110ang ki\u1EC3m tra tr\u1EA1ng th\xE1i\u2026",
    statusNote: "\u0110\xE3 c\u1EA5u h\xECnh ch\u1EC9 cho bi\u1EBFt m\xE1y ch\u1EE7 c\xF3 thi\u1EBFt l\u1EADp; ch\u01B0a x\xE1c minh th\xF4ng tin x\xE1c th\u1EF1c ho\u1EB7c quy\u1EC1n truy c\u1EADp API.",
    setup: "H\u01B0\u1EDBng d\u1EABn thi\u1EBFt l\u1EADp v\xE0 ki\u1EC3m tra",
    contactAdmin: "Writing Score d\xF9ng th\xF4ng tin OAuth do t\u1ED5 ch\u1EE9c \u0111\u1EE7 \u0111i\u1EC1u ki\u1EC7n c\u1EA5p. T\xE0i kho\u1EA3n Grammarly c\xE1 nh\xE2n th\xF4ng th\u01B0\u1EDDng kh\xF4ng t\u1EF1 t\u1EA1o \u0111\u01B0\u1EE3c; h\xE3y li\xEAn h\u1EC7 qu\u1EA3n tr\u1ECB vi\xEAn c\u1EE7a t\u1ED5 ch\u1EE9c. C\u1EA5u h\xECnh m\xE1y ch\u1EE7 hi\u1EC7n \xE1p d\u1EE5ng cho m\u1ECDi ng\u01B0\u1EDDi d\xF9ng; ch\u01B0a h\u1ED7 tr\u1EE3 k\u1EBFt n\u1ED1i ri\xEAng.",
    adminTitle: "D\xE0nh cho qu\u1EA3n tr\u1ECB vi\xEAn",
    stepCredentials: "X\xE1c nh\u1EADn t\u1ED5 ch\u1EE9c Grammarly Enterprise ho\u1EB7c Education c\xF3 quy\u1EC1n d\xF9ng Writing Score API. Trong Grammarly Admin panel, m\u1EDF Organization \u2192 OAuth 2.0 credentials v\xE0 y\xEAu c\u1EA7u quy\u1EC1n scores-api:read v\xE0 scores-api:write.",
    stepSecrets: "Cung c\u1EA5p GRAMMARLY_CLIENT_ID v\xE0 GRAMMARLY_CLIENT_SECRET qua c\u01A1 ch\u1EBF qu\u1EA3n l\xFD secret c\u1EE7a m\xE1y ch\u1EE7.",
    stepEnable: "B\u1EADt grammarlyEnabled trong c\u1EA5u h\xECnh plugin v\xE0 kh\u1EDFi \u0111\u1ED9ng l\u1EA1i plugin.",
    stepTest: "D\u1ECBch m\u1ED9t \u0111o\u1EA1n ti\u1EBFng Anh \xEDt nh\u1EA5t 30 t\u1EEB, sau \u0111\xF3 ch\u1ECDn Ch\u1EA5m \u0111i\u1EC3m v\u1EDBi Grammarly trong k\u1EBFt qu\u1EA3 d\u1ECBch. \u0110i\u1EC3m do Grammarly tr\u1EA3 v\u1EC1 x\xE1c nh\u1EADn ph\xE9p th\u1EED; ki\u1EC3m tra quy\u1EC1n n\u1EBFu th\u1EA5t b\u1EA1i.",
    noSecrets: "Kh\xF4ng g\u1EEDi th\xF4ng tin x\xE1c th\u1EF1c qua chat ho\u1EB7c commit v\xE0o m\xE3 ngu\u1ED3n.",
    docs: "T\xE0i li\u1EC7u Grammarly Writing Score API",
    statusDisconnected: "Ch\u01B0a c\u1EA5u h\xECnh",
    oauthDocs: "\u0110i\u1EC1u ki\u1EC7n c\u1EA5p th\xF4ng tin OAuth c\u1EE7a Grammarly"
  },
  navigation: {
    add: "Th\xEAm ho\u1EB7c nh\u1EADp quy t\u1EAFc",
    library: "Th\u01B0 vi\u1EC7n quy t\u1EAFc"
  }
};

// src/client/i18n.ts
var LOCALE_NAMESPACE = "gaip-translation";
function flattenDict(input, prefix = "") {
  const result = {};
  for (const [key, value] of Object.entries(input)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") {
      result[fullKey] = value;
    } else if (value && typeof value === "object" && !Array.isArray(value)) {
      Object.assign(result, flattenDict(value, fullKey));
    }
  }
  return result;
}
var VI_DICT = flattenDict(vi_default);
var EN_DICT = flattenDict(en_default);
var DICTS = {
  vi: VI_DICT,
  en: EN_DICT
};
function getLocaleService(ctx) {
  if (!ctx) return void 0;
  if (typeof ctx.get === "function") {
    try {
      const resolved = ctx.get("locale");
      if (resolved && typeof resolved === "object") {
        return resolved;
      }
    } catch (_err) {
    }
  }
  return ctx.locale;
}
function resolveLocaleCode(raw) {
  if (!raw) return "vi";
  const normalized = raw.trim().toLowerCase();
  if (normalized.startsWith("en")) return "en";
  return "vi";
}
function detectLocale(ctx) {
  const localeService = getLocaleService(ctx);
  const snapshotActive = typeof localeService?.getSnapshot === "function" ? localeService.getSnapshot()?.active : void 0;
  const active = snapshotActive ?? (typeof localeService?.getLocale === "function" ? localeService.getLocale() : void 0) ?? (typeof localeService?.getLanguage === "function" ? localeService.getLanguage() : void 0) ?? localeService?.language ?? (typeof document !== "undefined" ? document.documentElement?.lang : void 0);
  return resolveLocaleCode(active);
}
function interpolate(template, params) {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_match, token) => {
    const replacement = params[token];
    return replacement === void 0 ? `{${token}}` : String(replacement);
  });
}
function createTranslator(locale = "vi") {
  const dict = DICTS[locale] ?? VI_DICT;
  return (key, params) => {
    const template = dict[key] ?? VI_DICT[key] ?? EN_DICT[key] ?? key;
    return interpolate(template, params);
  };
}
function registerPluginLocales(ctx) {
  const localeService = getLocaleService(ctx);
  if (localeService && typeof localeService.register === "function") {
    const disposer = localeService.register(LOCALE_NAMESPACE, {
      vi: VI_DICT,
      en: EN_DICT
    });
    if (typeof disposer === "function") {
      return disposer;
    }
  }
  return () => {
  };
}
function useTranslator(ctx) {
  const [locale, setLocale] = (0, import_react.useState)(() => detectLocale(ctx));
  (0, import_react.useEffect)(() => {
    const update = () => {
      const next = detectLocale(ctx);
      setLocale((prev) => prev === next ? prev : next);
    };
    update();
    const unsubscribers = [];
    const localeService = getLocaleService(ctx);
    if (localeService && typeof localeService.subscribe === "function") {
      const unsub = localeService.subscribe(update);
      if (typeof unsub === "function") unsubscribers.push(unsub);
    }
    if (ctx && typeof ctx.on === "function") {
      const off = ctx.on("locale/change", update);
      if (typeof off === "function") unsubscribers.push(off);
    }
    return () => {
      for (const unsub of unsubscribers) {
        unsub();
      }
    };
  }, [ctx]);
  const t = (0, import_react.useMemo)(() => createTranslator(locale), [locale]);
  return { locale, t };
}

// src/client/components/DocViewerModal.tsx
var import_react2 = require("react");

// src/client/components/Skeletons.tsx
var import_jsx_runtime = require("react/jsx-runtime");
function SpinnerIcon({ size = 14 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "span",
    {
      className: "gaip-tr-spinner",
      style: { width: size, height: size },
      "aria-hidden": "true"
    }
  );
}
function RuleDocsSkeleton() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "div",
    {
      className: "gaip-tr-doc-list",
      "data-gaip-tr-skeleton": "rule-docs",
      "aria-busy": "true",
      children: [0, 1, 2].map((idx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gaip-tr-doc-card", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gaip-tr-doc-main", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 10 }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 19, width: 34, borderRadius: 999 } }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 16, width: idx === 0 ? "48%" : "38%" } }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 18, width: 78, borderRadius: 999 } })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 13, width: "68%", marginLeft: 44 } })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gaip-tr-doc-actions", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 28, width: 88 } }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 28, width: 92 } }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 28, width: 52 } })
        ] })
      ] }, idx))
    }
  );
}
function DocViewerSkeleton() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gaip-tr-viewer-body", "data-gaip-tr-skeleton": "doc-viewer", "aria-busy": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gaip-tr-viewer-toc", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 16, width: "60%" } }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 30, width: "100%" } }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 30, width: "100%" } }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 30, width: "100%" } }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 30, width: "85%" } })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gaip-tr-viewer-content", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 20, width: "44%" } }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 14, width: "92%" } }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 14, width: "84%" } }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 96, width: "100%" } }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 14, width: "76%" } })
    ] })
  ] });
}

// src/client/components/DocViewerModal.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
function getSectionKindLabel(kind, t) {
  switch (kind) {
    case "core":
      return t("viewer.kindCore");
    case "glossary":
      return t("viewer.kindGlossary");
    case "sensitive":
      return t("viewer.kindSensitive");
    case "prompt":
      return t("viewer.kindPrompt");
    case "general":
      return t("viewer.kindGeneral");
  }
}
function getSectionKindBadgeClass(kind) {
  switch (kind) {
    case "core":
      return "gaip-tr-badge gaip-tr-badge-accent";
    case "glossary":
      return "gaip-tr-badge gaip-tr-badge-ok";
    case "sensitive":
      return "gaip-tr-badge gaip-tr-badge-warn";
    case "prompt":
      return "gaip-tr-badge";
    case "general":
      return "gaip-tr-badge";
  }
}
function parsePipeRow(line) {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}
function isSeparatorRow(line) {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  return /^\|?[\s:|-]+\|?$/.test(trimmed) && trimmed.includes("-");
}
function parseSimpleMarkdown(markdown) {
  const lines = markdown.split(/\r?\n/);
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) {
      i += 1;
      continue;
    }
    const headingMatch = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      blocks.push({
        kind: "heading",
        level: headingMatch[1].length,
        text: headingMatch[2].trim()
      });
      i += 1;
      continue;
    }
    if (trimmed.includes("|") && i + 1 < lines.length && isSeparatorRow(lines[i + 1])) {
      const headers = parsePipeRow(trimmed);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().includes("|") && !isSeparatorRow(lines[i])) {
        rows.push(parsePipeRow(lines[i]));
        i += 1;
      }
      blocks.push({ kind: "table", headers, rows });
      continue;
    }
    if (/^(?:[-*•]|\d+\.)\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^(?:[-*•]|\d+\.)\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^(?:[-*•]|\d+\.)\s+/, ""));
        i += 1;
      }
      blocks.push({ kind: "list", items });
      continue;
    }
    const paraLines = [];
    while (i < lines.length && lines[i].trim() !== "" && !/^#{1,6}\s+/.test(lines[i].trim()) && !/^(?:[-*•]|\d+\.)\s+/.test(lines[i].trim()) && !(lines[i].trim().includes("|") && i + 1 < lines.length && isSeparatorRow(lines[i + 1]))) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ kind: "paragraph", text: paraLines.join(" ") });
    }
  }
  return blocks;
}
function SectionMarkdownView({ section }) {
  const blocks = (0, import_react2.useMemo)(() => parseSimpleMarkdown(section.markdown), [section.markdown]);
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "gaip-tr-md", children: blocks.map((block, idx) => {
    if (block.kind === "heading") {
      return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h5", { className: "gaip-tr-md-heading", "data-level": block.level, children: block.text }, idx);
    }
    if (block.kind === "table") {
      return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "gaip-tr-table-wrap", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("table", { className: "gaip-tr-table", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("tr", { children: block.headers.map((h, hIdx) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("th", { children: h }, hIdx)) }) }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("tbody", { children: block.rows.map((row, rIdx) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("tr", { children: block.headers.map((_, cIdx) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("td", { children: row[cIdx] ?? "" }, cIdx)) }, rIdx)) })
      ] }) }, idx);
    }
    if (block.kind === "list") {
      return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("ul", { className: "gaip-tr-md-list", children: block.items.map((item, itemIdx) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("li", { children: item }, itemIdx)) }, idx);
    }
    return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: "gaip-tr-md-p", children: block.text }, idx);
  }) });
}
function DocViewerModal({
  docId,
  initialSummary,
  initialDoc,
  locale,
  t,
  onClose
}) {
  const dialogRef = (0, import_react2.useRef)(null);
  const onCloseRef = (0, import_react2.useRef)(onClose);
  onCloseRef.current = onClose;
  const [doc, setDoc] = (0, import_react2.useState)(initialDoc ?? null);
  const [loading, setLoading] = (0, import_react2.useState)(!initialDoc);
  const [error, setError] = (0, import_react2.useState)(null);
  const [searchQuery, setSearchQuery] = (0, import_react2.useState)("");
  const [selectedSectionId, setSelectedSectionId] = (0, import_react2.useState)("all");
  const loadDetail = (0, import_react2.useCallback)(
    async (signal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchRuleDocDetail(docId, signal);
        setDoc(res.doc);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : t("viewer.loadError"));
      } finally {
        setLoading(false);
      }
    },
    [docId, t]
  );
  (0, import_react2.useEffect)(() => {
    if (initialDoc) return;
    const controller = new AbortController();
    void loadDetail(controller.signal);
    return () => {
      controller.abort();
    };
  }, [initialDoc, loadDetail]);
  (0, import_react2.useEffect)(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusable = () => Array.from(dialog.querySelectorAll(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
    )).filter((element) => element.getClientRects().length > 0);
    focusable()[0]?.focus();
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
      } else if (event.key === "Tab") {
        const controls = focusable();
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (!first || !last) return;
        if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      previousFocus?.focus();
    };
  }, []);
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const matchingSections = (0, import_react2.useMemo)(() => {
    if (!doc) return [];
    if (!normalizedQuery) return doc.sections;
    return doc.sections.filter(
      (section) => section.heading.toLowerCase().includes(normalizedQuery) || section.markdown.toLowerCase().includes(normalizedQuery)
    );
  }, [doc, normalizedQuery]);
  const visibleSections = (0, import_react2.useMemo)(() => {
    if (selectedSectionId === "all") return matchingSections;
    const found = matchingSections.filter((s) => s.id === selectedSectionId);
    return found.length > 0 ? found : matchingSections;
  }, [matchingSections, selectedSectionId]);
  const headerTitle = doc?.title ?? initialSummary?.title ?? t("viewer.title");
  const headerFileName = doc?.fileName ?? initialSummary?.fileName;
  const headerSourceLang = doc?.sourceLang ?? initialSummary?.sourceLang ?? "auto";
  const headerTargetLang = doc?.targetLang ?? initialSummary?.targetLang ?? "en";
  const headerRole = doc?.role ?? initialSummary?.role ?? "rule";
  const headerModes = doc?.detectedModes ?? initialSummary?.detectedModes ?? [];
  const headerUpdatedAt = doc?.updatedAt ?? initialSummary?.updatedAt;
  const headerUpdatedBy = doc?.updatedBy ?? initialSummary?.updatedBy;
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
    "div",
    {
      ref: dialogRef,
      className: "gaip-tr-modal-backdrop",
      role: "dialog",
      "aria-modal": "true",
      "aria-label": headerTitle,
      "data-gaip-tr-viewer": "modal",
      onClick: (event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      },
      children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gaip-tr-viewer-modal", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gaip-tr-viewer-header", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h2", { className: "gaip-tr-modal-title", children: headerTitle }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-accent", children: formatLangPair(headerSourceLang, headerTargetLang, locale) }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "gaip-tr-badge", children: headerRole === "rule" ? t("list.roleBadgeRule") : t("list.roleBadgeReference") }),
              headerModes.map((mode) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-ok", children: mode }, mode))
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gaip-tr-muted", children: [
              headerFileName ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: headerFileName }) : null,
              headerUpdatedAt && headerUpdatedBy ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
                headerFileName ? " \xB7 " : "",
                t("list.updatedBy", {
                  date: formatDateTimeVi(headerUpdatedAt),
                  email: headerUpdatedBy
                })
              ] }) : null
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "button",
            {
              type: "button",
              className: "gaip-tr-btn gaip-tr-btn-sm",
              onClick: onClose,
              children: t("actions.close")
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "gaip-tr-viewer-search", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "input",
          {
            type: "search",
            className: "gaip-tr-input",
            value: searchQuery,
            placeholder: t("viewer.searchPlaceholder"),
            onChange: (event) => setSearchQuery(event.target.value)
          }
        ) }),
        loading ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(DocViewerSkeleton, {}) : error ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gaip-tr-banner gaip-tr-banner-danger", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: error }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "button",
            {
              type: "button",
              className: "gaip-tr-btn gaip-tr-btn-sm",
              onClick: () => {
                void loadDetail();
              },
              children: t("viewer.retry")
            }
          )
        ] }) : doc ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gaip-tr-viewer-body", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("aside", { className: "gaip-tr-viewer-toc", "aria-label": t("viewer.tocTitle", { count: matchingSections.length }), children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "gaip-tr-viewer-toc-title", children: t("viewer.tocTitle", { count: matchingSections.length }) }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
              "button",
              {
                type: "button",
                className: "gaip-tr-toc-item",
                "data-active": selectedSectionId === "all",
                onClick: () => setSelectedSectionId("all"),
                children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("viewer.allSections") })
              }
            ),
            matchingSections.map((section) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
              "button",
              {
                type: "button",
                className: "gaip-tr-toc-item",
                "data-active": selectedSectionId === section.id,
                onClick: () => setSelectedSectionId(section.id),
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "gaip-tr-toc-heading", children: section.heading }),
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: getSectionKindBadgeClass(section.kind), children: getSectionKindLabel(section.kind, t) })
                ]
              },
              section.id
            ))
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "gaip-tr-viewer-content", children: visibleSections.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "gaip-tr-empty", children: t("viewer.noMatch") }) : visibleSections.map((section) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("article", { className: "gaip-tr-viewer-section", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gaip-tr-viewer-section-head", children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h3", { className: "gaip-tr-viewer-section-title", children: section.heading }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }, children: [
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: getSectionKindBadgeClass(section.kind), children: getSectionKindLabel(section.kind, t) }),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "gaip-tr-muted", children: t("viewer.sectionMeta", {
                  tables: section.tablesCount,
                  rows: section.tableRowsCount,
                  chars: section.chars
                }) })
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(SectionMarkdownView, { section })
          ] }, section.id)) })
        ] }) : null
      ] })
    }
  );
}

// src/client/components/TranslationDashboard.tsx
var import_jsx_runtime3 = require("react/jsx-runtime");
var ALLOWED_UPLOAD_EXTENSIONS = [".docx", ".md", ".markdown", ".txt", ".xlsx", ".zip"];
var ALLOWED_REPLACE_EXTENSIONS = [".docx", ".md", ".markdown", ".txt", ".xlsx"];
function isSupportedUploadFile(fileName) {
  const lower = fileName.trim().toLowerCase();
  return ALLOWED_UPLOAD_EXTENSIONS.some((ext) => lower.endsWith(ext));
}
function isSupportedReplaceFile(fileName) {
  const lower = fileName.trim().toLowerCase();
  return ALLOWED_REPLACE_EXTENSIONS.some((ext) => lower.endsWith(ext));
}
function isBinaryUploadFile(fileName) {
  const lower = fileName.trim().toLowerCase();
  return lower.endsWith(".docx") || lower.endsWith(".xlsx") || lower.endsWith(".zip");
}
function isZipFile(fileName) {
  return fileName.trim().toLowerCase().endsWith(".zip");
}
function isClientOsJunk(file) {
  const relPath = file.webkitRelativePath || file.name;
  const segments = relPath.replace(/\\/g, "/").split("/").filter(Boolean);
  for (const seg of segments) {
    if (seg === "__MACOSX" || seg === "node_modules" || seg.startsWith(".")) {
      return true;
    }
  }
  const lower = file.name.trim().toLowerCase();
  return lower === ".ds_store" || lower === "thumbs.db" || lower === "desktop.ini";
}
function TranslationDashboard({
  ctx,
  initialDocs,
  skipInitialFetch = false
}) {
  const { locale, t } = useTranslator(ctx);
  const [tab, setTab] = (0, import_react3.useState)("rules");
  const [grammarly, setGrammarly] = (0, import_react3.useState)("loading");
  (0, import_react3.useEffect)(() => {
    if (tab !== "integrations") return;
    let active = true;
    setGrammarly("loading");
    void grammarlyStatus().then((status) => {
      if (active) setGrammarly(status.configured ? "configured" : "disconnected");
    }, () => {
      if (active) setGrammarly("error");
    });
    return () => {
      active = false;
    };
  }, [tab]);
  const [docs, setDocs] = (0, import_react3.useState)(initialDocs ?? []);
  const [loading, setLoading] = (0, import_react3.useState)(!skipInitialFetch && !initialDocs);
  const [banner, setBanner] = (0, import_react3.useState)(null);
  const [dragging, setDragging] = (0, import_react3.useState)(false);
  const [selectedFiles, setSelectedFiles] = (0, import_react3.useState)([]);
  const [autoDetectLang, setAutoDetectLang] = (0, import_react3.useState)(true);
  const [sourceLang, setSourceLang] = (0, import_react3.useState)("vi");
  const [targetLang, setTargetLang] = (0, import_react3.useState)("en");
  const [role, setRole] = (0, import_react3.useState)("rule");
  const [uploadingFile, setUploadingFile] = (0, import_react3.useState)(false);
  const [uploadProgress, setUploadProgress] = (0, import_react3.useState)(null);
  const [gdocsUrl, setGdocsUrl] = (0, import_react3.useState)("");
  const [uploadingLink, setUploadingLink] = (0, import_react3.useState)(false);
  const [filterPairKey, setFilterPairKey] = (0, import_react3.useState)("all");
  const [searchQuery, setSearchQuery] = (0, import_react3.useState)("");
  const [togglingId, setTogglingId] = (0, import_react3.useState)(null);
  const [replacingId, setReplacingId] = (0, import_react3.useState)(null);
  const [confirmDeleteId, setConfirmDeleteId] = (0, import_react3.useState)(null);
  const [deletingId, setDeletingId] = (0, import_react3.useState)(null);
  const [editingId, setEditingId] = (0, import_react3.useState)(null);
  const [editTitle, setEditTitle] = (0, import_react3.useState)("");
  const [editSourceLang, setEditSourceLang] = (0, import_react3.useState)("vi");
  const [editTargetLang, setEditTargetLang] = (0, import_react3.useState)("en");
  const [editRole, setEditRole] = (0, import_react3.useState)("rule");
  const [savingEdit, setSavingEdit] = (0, import_react3.useState)(false);
  const [viewerDocId, setViewerDocId] = (0, import_react3.useState)(null);
  const fileInputRef = (0, import_react3.useRef)(null);
  const folderInputRef = (0, import_react3.useRef)(null);
  const replaceInputRef = (0, import_react3.useRef)(null);
  const replaceTargetRef = (0, import_react3.useRef)(null);
  (0, import_react3.useEffect)(() => {
    const el = folderInputRef.current;
    if (el) {
      el.setAttribute("webkitdirectory", "");
      el.setAttribute("directory", "");
    }
  }, [tab]);
  const loadDocs = (0, import_react3.useCallback)(async () => {
    setLoading(true);
    try {
      const data = await fetchRuleDocs();
      setDocs(data.docs);
    } catch (err) {
      setBanner({
        kind: "danger",
        text: err instanceof Error ? err.message : t("errors.loadFailed")
      });
    } finally {
      setLoading(false);
    }
  }, [t]);
  (0, import_react3.useEffect)(() => {
    if (!skipInitialFetch) {
      void loadDocs();
    }
  }, [skipInitialFetch, loadDocs]);
  const acceptPickedFiles = (fileList) => {
    if (!fileList || fileList.length === 0) return;
    const rawArr = Array.from(fileList).filter((f) => !isClientOsJunk(f));
    if (rawArr.length === 0) {
      setBanner({ kind: "danger", text: t("dropzone.unsupportedFile") });
      return;
    }
    const supported = rawArr.filter((f) => isSupportedUploadFile(f.name));
    if (supported.length === 0) {
      setBanner({ kind: "danger", text: t("dropzone.unsupportedFile") });
      return;
    }
    setBanner(null);
    setSelectedFiles(supported);
    const isMultiOrZip = supported.length > 1 || isZipFile(supported[0].name);
    if (isMultiOrZip) {
      setAutoDetectLang(true);
    } else {
      const guessed = guessLangPairFromFileName(supported[0].name);
      if (guessed) {
        setSourceLang(guessed.sourceLang);
        setTargetLang(guessed.targetLang);
      }
      setAutoDetectLang(true);
    }
  };
  const handleDrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
    acceptPickedFiles(event.dataTransfer?.files);
  };
  const clearSelectedFiles = () => {
    setSelectedFiles([]);
    setUploadProgress(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (folderInputRef.current) folderInputRef.current.value = "";
  };
  const handleUploadSelectedFiles = async () => {
    if (selectedFiles.length === 0 || uploadingFile) return;
    setUploadingFile(true);
    setBanner(null);
    setUploadProgress(null);
    const isSingleNonZip = selectedFiles.length === 1 && !isZipFile(selectedFiles[0].name);
    const hasNonSkill = selectedFiles.some(
      (f) => f.name.trim().toLowerCase() !== "skill.md"
    );
    let skippedCount = 0;
    const uploadQueue = [];
    for (const file of selectedFiles) {
      if (!isSingleNonZip && hasNonSkill && file.name.trim().toLowerCase() === "skill.md") {
        skippedCount += 1;
        continue;
      }
      uploadQueue.push(file);
    }
    let importedCount = 0;
    let updatedCount = 0;
    let failedCount = 0;
    const failureDetails = [];
    let latestDocs = null;
    try {
      for (let i = 0; i < uploadQueue.length; i += 1) {
        const file = uploadQueue[i];
        if (uploadQueue.length > 1) {
          setUploadProgress(
            t("dropzone.uploadingProgress", {
              current: i + 1,
              total: uploadQueue.length,
              fileName: file.name
            })
          );
        }
        const basePayload = isBinaryUploadFile(file.name) ? {
          fileName: file.name,
          contentBase64: await fileToBase64(file)
        } : {
          fileName: file.name,
          contentText: await file.text()
        };
        const payload = {
          ...basePayload,
          autoDetectLang,
          ...!autoDetectLang ? { sourceLang, targetLang, role } : {},
          replaceExisting: !isSingleNonZip
        };
        const res = await uploadRuleDoc(payload);
        if (!res.ok) {
          if (isSingleNonZip) {
            setBanner({
              kind: "danger",
              text: res.error || t("errors.uploadFailed"),
              recoveryHint: res.recoveryHint
            });
            return;
          }
          if (res.report) {
            importedCount += res.report.imported.length;
            updatedCount += res.report.updated.length;
            skippedCount += res.report.skipped.length;
            failedCount += Math.max(1, res.report.failed.length);
          } else {
            failedCount += 1;
          }
          failureDetails.push(`${file.name}: ${res.error || t("errors.uploadFailed")}`);
          if (res.docs) latestDocs = res.docs;
          continue;
        }
        latestDocs = res.docs;
        if (res.isBatch && res.report) {
          importedCount += res.report.imported.length;
          updatedCount += res.report.updated.length;
          skippedCount += res.report.skipped.length;
          failedCount += res.report.failed.length;
          for (const fail of res.report.failed) {
            failureDetails.push(`${fail.fileName}: ${fail.error}`);
          }
        } else if (isSingleNonZip && res.doc) {
          setDocs(res.docs);
          clearSelectedFiles();
          setBanner({
            kind: "ok",
            text: t("dropzone.uploadSuccess", {
              title: res.doc.title,
              sections: res.doc.sectionsCount,
              tables: res.doc.tablesCount,
              terms: res.doc.termsCount
            })
          });
          return;
        } else if (res.action === "updated") {
          updatedCount += 1;
        } else {
          importedCount += 1;
        }
      }
      if (latestDocs) {
        setDocs(latestDocs);
      }
      clearSelectedFiles();
      if (failedCount > 0) {
        setBanner({
          kind: importedCount + updatedCount > 0 ? "ok" : "danger",
          text: t("dropzone.batchWithErrors", {
            imported: importedCount,
            updated: updatedCount,
            skipped: skippedCount,
            failed: failedCount
          }),
          recoveryHint: failureDetails.slice(0, 3).join(" \xB7 ")
        });
      } else {
        setBanner({
          kind: "ok",
          text: t("dropzone.batchSuccess", {
            imported: importedCount,
            updated: updatedCount,
            skipped: skippedCount
          })
        });
      }
    } catch (err) {
      setBanner({
        kind: "danger",
        text: err instanceof Error ? err.message : t("errors.uploadFailed")
      });
    } finally {
      setUploadingFile(false);
      setUploadProgress(null);
    }
  };
  const handleUploadGdocsLink = async (event) => {
    event.preventDefault();
    const trimmed = gdocsUrl.trim();
    if (!trimmed || !/^https?:\/\/docs\.google\.com\/document\//i.test(trimmed)) {
      setBanner({ kind: "danger", text: t("dropzone.invalidGdocsUrl") });
      return;
    }
    setUploadingLink(true);
    setBanner(null);
    try {
      const res = await uploadRuleDoc({
        googleDocsUrl: trimmed,
        autoDetectLang,
        ...!autoDetectLang ? { sourceLang, targetLang, role } : {}
      });
      if (!res.ok) {
        setBanner({
          kind: "danger",
          text: res.error || t("errors.uploadFailed"),
          recoveryHint: res.recoveryHint
        });
        return;
      }
      setDocs(res.docs);
      setGdocsUrl("");
      if (res.doc) {
        setBanner({
          kind: "ok",
          text: t("dropzone.uploadSuccess", {
            title: res.doc.title,
            sections: res.doc.sectionsCount,
            tables: res.doc.tablesCount,
            terms: res.doc.termsCount
          })
        });
      }
    } catch (err) {
      setBanner({
        kind: "danger",
        text: err instanceof Error ? err.message : t("errors.uploadFailed")
      });
    } finally {
      setUploadingLink(false);
    }
  };
  const handleToggleDoc = async (doc) => {
    if (togglingId) return;
    setTogglingId(doc.id);
    setBanner(null);
    const nextEnabled = !doc.enabled;
    try {
      const res = await toggleRuleDoc(doc.id, nextEnabled);
      setDocs(res.docs);
      setBanner({
        kind: "ok",
        text: nextEnabled ? t("list.toggleSuccessOn") : t("list.toggleSuccessOff")
      });
    } catch (err) {
      setBanner({
        kind: "danger",
        text: err instanceof Error ? err.message : t("errors.toggleFailed")
      });
    } finally {
      setTogglingId(null);
    }
  };
  const handleStartEdit = (doc) => {
    setEditingId(doc.id);
    setEditTitle(doc.title);
    setEditSourceLang(doc.sourceLang);
    setEditTargetLang(doc.targetLang);
    setEditRole(doc.role);
  };
  const handleSaveEdit = async (doc) => {
    if (savingEdit) return;
    setSavingEdit(true);
    setBanner(null);
    try {
      const res = await updateRuleDoc({
        id: doc.id,
        title: editTitle.trim() || doc.title,
        sourceLang: editSourceLang,
        targetLang: editTargetLang,
        role: editRole
      });
      setDocs(res.docs);
      setEditingId(null);
      setBanner({
        kind: "ok",
        text: t("list.updateSuccess", { title: res.doc.title })
      });
    } catch (err) {
      setBanner({
        kind: "danger",
        text: err instanceof Error ? err.message : t("errors.updateFailed")
      });
    } finally {
      setSavingEdit(false);
    }
  };
  const handleStartReplace = (doc) => {
    replaceTargetRef.current = doc;
    if (replaceInputRef.current) {
      replaceInputRef.current.value = "";
      replaceInputRef.current.click();
    }
  };
  const handleReplaceFileChosen = async (file) => {
    const target = replaceTargetRef.current;
    replaceTargetRef.current = null;
    if (!file || !target) return;
    if (!isSupportedReplaceFile(file.name)) {
      setBanner({ kind: "danger", text: t("dropzone.unsupportedReplaceFile") });
      return;
    }
    setReplacingId(target.id);
    setBanner(null);
    try {
      const payload = isBinaryUploadFile(file.name) ? {
        replaceId: target.id,
        fileName: file.name,
        sourceLang: target.sourceLang,
        targetLang: target.targetLang,
        role: target.role,
        contentBase64: await fileToBase64(file)
      } : {
        replaceId: target.id,
        fileName: file.name,
        sourceLang: target.sourceLang,
        targetLang: target.targetLang,
        role: target.role,
        contentText: await file.text()
      };
      const res = await uploadRuleDoc(payload);
      if (!res.ok) {
        setBanner({
          kind: "danger",
          text: res.error || t("errors.uploadFailed"),
          recoveryHint: res.recoveryHint
        });
        return;
      }
      setDocs(res.docs);
      if (res.doc) {
        setBanner({
          kind: "ok",
          text: t("dropzone.replaceSuccess", {
            title: res.doc.title,
            sections: res.doc.sectionsCount,
            tables: res.doc.tablesCount,
            terms: res.doc.termsCount
          })
        });
      }
    } catch (err) {
      setBanner({
        kind: "danger",
        text: err instanceof Error ? err.message : t("errors.uploadFailed")
      });
    } finally {
      setReplacingId(null);
    }
  };
  const handleConfirmDelete = async (id) => {
    setDeletingId(id);
    setBanner(null);
    try {
      const res = await deleteRuleDoc(id);
      setDocs(res.docs);
      setConfirmDeleteId(null);
      setBanner({ kind: "ok", text: t("list.deleteSuccess") });
    } catch (err) {
      setBanner({
        kind: "danger",
        text: err instanceof Error ? err.message : t("errors.deleteFailed")
      });
    } finally {
      setDeletingId(null);
    }
  };
  const availablePairs = (0, import_react3.useMemo)(() => {
    const map = /* @__PURE__ */ new Map();
    for (const doc of docs) {
      const key = `${doc.sourceLang}->${doc.targetLang}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, {
          key,
          sourceLang: doc.sourceLang,
          targetLang: doc.targetLang,
          count: 1
        });
      }
    }
    return Array.from(map.values());
  }, [docs]);
  const filteredDocs = (0, import_react3.useMemo)(() => {
    const q = searchQuery.trim().toLowerCase();
    return docs.filter((doc) => {
      if (filterPairKey !== "all" && `${doc.sourceLang}->${doc.targetLang}` !== filterPairKey) {
        return false;
      }
      if (q && !doc.title.toLowerCase().includes(q) && !doc.fileName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [docs, filterPairKey, searchQuery]);
  const activeViewerSummary = (0, import_react3.useMemo)(
    () => viewerDocId ? docs.find((d) => d.id === viewerDocId) : void 0,
    [docs, viewerDocId]
  );
  const hasSelectedFiles = selectedFiles.length > 0;
  const showConfigBar = hasSelectedFiles || gdocsUrl.trim().length > 0;
  const totalSelectedBytes = selectedFiles.reduce((sum, f) => sum + f.size, 0);
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-root", "data-panel-id": PANEL_ID, "data-gaip-tr-dashboard": "root", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-container", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("header", { className: "gaip-tr-header", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-title-group", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h1", { className: "gaip-tr-title", children: t("header.title") }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gaip-tr-subtitle", children: t("header.subtitle") })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gaip-tr-header-actions", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
          "button",
          {
            type: "button",
            className: "gaip-tr-btn gaip-tr-btn-sm",
            disabled: loading,
            onClick: () => {
              void loadDocs();
            },
            children: [
              loading ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SpinnerIcon, {}) : null,
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("actions.refresh") })
            ]
          }
        ) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("nav", { className: "gaip-tr-nav", "aria-label": t("grammarly.navigation"), children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "gaip-tr-nav-item", "aria-current": tab === "rules" ? "page" : void 0, onClick: () => setTab("rules"), children: t("grammarly.rules") }),
        " ",
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "gaip-tr-nav-item", "aria-current": tab === "integrations" ? "page" : void 0, onClick: () => setTab("integrations"), children: t("grammarly.tab") })
      ] }),
      tab === "integrations" ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "gaip-tr-section", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-integration-heading", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h2", { children: t("grammarly.title") }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { children: t("grammarly.intro") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gaip-tr-status", role: "status", children: grammarly === "loading" ? t("grammarly.checking") : t(grammarly === "configured" ? "grammarly.connected" : grammarly === "disconnected" ? "grammarly.statusDisconnected" : "grammarly.unknown") })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { children: t("grammarly.statusNote") }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("details", { className: "gaip-tr-guidance", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("summary", { children: t("grammarly.setup") }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { children: t("grammarly.contactAdmin") }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h3", { children: t("grammarly.adminTitle") }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("ol", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("li", { children: t("grammarly.stepCredentials") }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("li", { children: t("grammarly.stepSecrets") }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("li", { children: t("grammarly.stepEnable") }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("li", { children: t("grammarly.stepTest") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { children: t("grammarly.noSecrets") }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("a", { href: "https://developer.grammarly.com/oauth-credentials.html", target: "_blank", rel: "noopener noreferrer", children: t("grammarly.oauthDocs") }) }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("a", { href: "https://developer.grammarly.com/writing-score-api.html", target: "_blank", rel: "noopener noreferrer", children: t("grammarly.docs") })
        ] })
      ] }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("details", { className: "gaip-tr-import-disclosure", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("summary", { children: t("navigation.add") }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "gaip-tr-section gaip-tr-panel-anim", id: "gaip-tr-import", "data-gaip-tr-dropzone": "section", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "input",
              {
                ref: fileInputRef,
                type: "file",
                accept: ".docx,.md,.txt,.xlsx,.zip",
                multiple: true,
                style: { display: "none" },
                onChange: (event) => {
                  acceptPickedFiles(event.target.files);
                }
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "input",
              {
                ref: folderInputRef,
                type: "file",
                multiple: true,
                style: { display: "none" },
                onChange: (event) => {
                  acceptPickedFiles(event.target.files);
                }
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "input",
              {
                ref: replaceInputRef,
                type: "file",
                accept: ".docx,.md,.txt,.xlsx",
                style: { display: "none" },
                onChange: (event) => {
                  void handleReplaceFileChosen(event.target.files?.[0]);
                }
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
              "div",
              {
                className: "gaip-tr-dropzone",
                "data-dragging": dragging,
                "data-has-file": hasSelectedFiles,
                onDragOver: (event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  if (!dragging) setDragging(true);
                },
                onDragLeave: (event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  setDragging(false);
                },
                onDrop: handleDrop,
                onClick: () => {
                  if (!hasSelectedFiles) {
                    fileInputRef.current?.click();
                  }
                },
                children: [
                  hasSelectedFiles ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 10 }, children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-dropzone-picked", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { style: { display: "flex", alignItems: "center", gap: 10, minWidth: 0, flexWrap: "wrap" }, children: selectedFiles.length === 1 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-accent", children: selectedFiles[0].name.split(".").pop()?.toUpperCase() || "FILE" }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { className: "gaip-tr-file-name", title: selectedFiles[0].name, children: selectedFiles[0].name }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gaip-tr-muted", children: formatBytes(selectedFiles[0].size) })
                      ] }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-accent", children: t("dropzone.selectedCount", { count: selectedFiles.length }) }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gaip-tr-muted", children: formatBytes(totalSelectedBytes) })
                      ] }) }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-dropzone-actions", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                          "button",
                          {
                            type: "button",
                            className: "gaip-tr-btn gaip-tr-btn-sm",
                            disabled: uploadingFile,
                            onClick: (event) => {
                              event.stopPropagation();
                              fileInputRef.current?.click();
                            },
                            children: t("dropzone.changeFile")
                          }
                        ),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                          "button",
                          {
                            type: "button",
                            className: "gaip-tr-btn gaip-tr-btn-sm",
                            disabled: uploadingFile,
                            onClick: (event) => {
                              event.stopPropagation();
                              folderInputRef.current?.click();
                            },
                            children: t("dropzone.chooseFolder")
                          }
                        ),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                          "button",
                          {
                            type: "button",
                            className: "gaip-tr-btn gaip-tr-btn-ghost gaip-tr-btn-sm",
                            disabled: uploadingFile,
                            onClick: (event) => {
                              event.stopPropagation();
                              clearSelectedFiles();
                            },
                            children: t("dropzone.clearFile")
                          }
                        )
                      ] })
                    ] }),
                    selectedFiles.length > 1 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-file-chips", children: [
                      selectedFiles.slice(0, 16).map((file, idx) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gaip-tr-badge", title: file.name, children: file.name }, `${file.name}-${idx}`)),
                      selectedFiles.length > 16 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gaip-tr-muted", children: `+${selectedFiles.length - 16}` }) : null
                    ] }) : null
                  ] }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-dropzone-empty", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                      "svg",
                      {
                        width: "24",
                        height: "24",
                        viewBox: "0 0 24 24",
                        fill: "none",
                        stroke: "currentColor",
                        strokeWidth: "1.75",
                        strokeLinecap: "round",
                        strokeLinejoin: "round",
                        className: "gaip-tr-dropzone-icon",
                        "aria-hidden": "true",
                        children: [
                          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("path", { d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" }),
                          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("polyline", { points: "17 8 12 3 7 8" }),
                          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("line", { x1: "12", y1: "3", x2: "12", y2: "15" })
                        ]
                      }
                    ),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-dropzone-copy", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: t("dropzone.title") }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gaip-tr-muted", children: t("dropzone.hint") })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-dropzone-actions", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                        "button",
                        {
                          type: "button",
                          className: "gaip-tr-btn gaip-tr-btn-sm",
                          onClick: (event) => {
                            event.stopPropagation();
                            fileInputRef.current?.click();
                          },
                          children: t("dropzone.chooseFile")
                        }
                      ),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                        "button",
                        {
                          type: "button",
                          className: "gaip-tr-btn gaip-tr-btn-sm",
                          onClick: (event) => {
                            event.stopPropagation();
                            folderInputRef.current?.click();
                          },
                          children: t("dropzone.chooseFolder")
                        }
                      )
                    ] })
                  ] }),
                  showConfigBar ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                    "div",
                    {
                      className: "gaip-tr-upload-controls",
                      onClick: (event) => event.stopPropagation(),
                      children: [
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gaip-tr-autodetect-label", title: t("dropzone.autoDetectHint"), children: [
                          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                            "input",
                            {
                              type: "checkbox",
                              checked: autoDetectLang,
                              onChange: (event) => setAutoDetectLang(event.target.checked)
                            }
                          ),
                          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("dropzone.autoDetectLang") })
                        ] }),
                        !autoDetectLang ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
                          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-lang-pair-picker", children: [
                            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                              "select",
                              {
                                "aria-label": t("dropzone.sourceLang"),
                                className: "gaip-tr-select gaip-tr-select-compact",
                                value: sourceLang,
                                onChange: (event) => setSourceLang(event.target.value),
                                children: SOURCE_LANG_OPTIONS.map((code) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: code, children: getLangFullName(code, locale) }, code))
                              }
                            ),
                            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gaip-tr-arrow", "aria-hidden": "true", children: "\u2192" }),
                            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                              "select",
                              {
                                "aria-label": t("dropzone.targetLang"),
                                className: "gaip-tr-select gaip-tr-select-compact",
                                value: targetLang,
                                onChange: (event) => setTargetLang(event.target.value),
                                children: TARGET_LANG_OPTIONS.map((code) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: code, children: getLangFullName(code, locale) }, code))
                              }
                            )
                          ] }),
                          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                            "div",
                            {
                              className: "gaip-tr-segmented",
                              role: "radiogroup",
                              "aria-label": t("dropzone.roleLabel"),
                              children: [
                                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                                  "button",
                                  {
                                    type: "button",
                                    role: "radio",
                                    "aria-checked": role === "rule",
                                    className: "gaip-tr-segmented-btn",
                                    "data-active": role === "rule",
                                    onClick: () => setRole("rule"),
                                    children: t("dropzone.roleRule")
                                  }
                                ),
                                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                                  "button",
                                  {
                                    type: "button",
                                    role: "radio",
                                    "aria-checked": role === "reference",
                                    className: "gaip-tr-segmented-btn",
                                    "data-active": role === "reference",
                                    onClick: () => setRole("reference"),
                                    children: t("dropzone.roleReference")
                                  }
                                )
                              ]
                            }
                          )
                        ] }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gaip-tr-muted", children: t("dropzone.autoDetectHint") }),
                        hasSelectedFiles ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                          "button",
                          {
                            type: "button",
                            className: "gaip-tr-btn gaip-tr-btn-primary",
                            disabled: uploadingFile,
                            onClick: () => {
                              void handleUploadSelectedFiles();
                            },
                            children: [
                              uploadingFile ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SpinnerIcon, {}) : null,
                              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: uploadingFile ? uploadProgress || t("dropzone.uploading") : selectedFiles.length > 1 ? t("dropzone.uploadBatchBtn", { count: selectedFiles.length }) : t("dropzone.uploadBtn") })
                            ]
                          }
                        ) : null
                      ]
                    }
                  ) : null
                ]
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
              "form",
              {
                className: "gaip-tr-gdocs-row",
                onSubmit: (event) => {
                  void handleUploadGdocsLink(event);
                },
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                    "input",
                    {
                      type: "url",
                      className: "gaip-tr-input",
                      value: gdocsUrl,
                      placeholder: t("dropzone.gdocsPlaceholder"),
                      onChange: (event) => setGdocsUrl(event.target.value)
                    }
                  ),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                    "button",
                    {
                      type: "submit",
                      className: "gaip-tr-btn",
                      disabled: uploadingLink || !gdocsUrl.trim(),
                      children: [
                        uploadingLink ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SpinnerIcon, {}) : null,
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: uploadingLink ? t("dropzone.gdocsLoading") : t("dropzone.gdocsBtn") })
                      ]
                    }
                  )
                ]
              }
            ),
            banner ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
              "div",
              {
                className: `gaip-tr-banner ${banner.kind === "ok" ? "gaip-tr-banner-ok" : "gaip-tr-banner-danger"}`,
                role: "status",
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 4 }, children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: banner.text }),
                    banner.recoveryHint ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { style: { fontSize: 12, opacity: 0.92 }, children: banner.recoveryHint }) : null
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                    "button",
                    {
                      type: "button",
                      className: "gaip-tr-btn gaip-tr-btn-ghost gaip-tr-btn-sm",
                      onClick: () => setBanner(null),
                      children: t("actions.close")
                    }
                  )
                ]
              }
            ) : null
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "gaip-tr-section gaip-tr-panel-anim", id: "gaip-tr-library", "data-gaip-tr-list": "section", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h2", { className: "gaip-tr-library-title", children: t("list.title") }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-list-toolbar", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-chips", role: "group", "aria-label": t("list.title"), children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                "button",
                {
                  type: "button",
                  className: "gaip-tr-chip",
                  "data-active": filterPairKey === "all",
                  onClick: () => setFilterPairKey("all"),
                  children: `${t("list.filterAll")} (${docs.length})`
                }
              ),
              availablePairs.map((pair) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                "button",
                {
                  type: "button",
                  className: "gaip-tr-chip",
                  "data-active": filterPairKey === pair.key,
                  onClick: () => setFilterPairKey(pair.key),
                  children: `${formatLangPair(pair.sourceLang, pair.targetLang, locale)} (${pair.count})`
                },
                pair.key
              ))
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gaip-tr-search-box", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "input",
              {
                type: "search",
                className: "gaip-tr-input",
                value: searchQuery,
                placeholder: t("list.searchPlaceholder"),
                onChange: (event) => setSearchQuery(event.target.value)
              }
            ) })
          ] }),
          loading ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(RuleDocsSkeleton, {}) : docs.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gaip-tr-empty", "data-gaip-tr-empty": "store", children: t("list.emptyStore") }) : filteredDocs.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gaip-tr-empty", "data-gaip-tr-empty": "filter", children: t("list.emptyFilter") }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gaip-tr-doc-list", children: filteredDocs.map((doc) => {
            const isConfirmingDelete = confirmDeleteId === doc.id;
            const isReplacing = replacingId === doc.id;
            const isDeleting = deletingId === doc.id;
            const isToggling = togglingId === doc.id;
            const isEditing = editingId === doc.id;
            return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
              "article",
              {
                className: "gaip-tr-doc-card",
                "data-enabled": doc.enabled,
                "data-gaip-tr-doc": doc.id,
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-doc-main", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-doc-title-row", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                        "button",
                        {
                          type: "button",
                          role: "switch",
                          "aria-checked": doc.enabled,
                          "aria-label": doc.enabled ? t("list.toggleEnabled") : t("list.toggleDisabled"),
                          className: "gaip-tr-switch",
                          "data-checked": doc.enabled,
                          disabled: isToggling,
                          onClick: () => {
                            void handleToggleDoc(doc);
                          },
                          children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gaip-tr-switch-thumb" })
                        }
                      ),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { className: "gaip-tr-doc-title", children: doc.title }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-accent", children: formatLangPair(doc.sourceLang, doc.targetLang, locale) }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gaip-tr-badge", children: doc.role === "rule" ? t("list.roleBadgeRule") : t("list.roleBadgeReference") }),
                      doc.detectedModes.map((mode) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-ok", children: mode }, mode))
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-doc-meta", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: doc.fileName }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { "aria-hidden": "true", children: "\xB7" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("list.statsSummary", {
                        sections: doc.sectionsCount,
                        tables: doc.tablesCount,
                        terms: doc.termsCount,
                        size: formatBytes(doc.totalChars)
                      }) }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { "aria-hidden": "true", children: "\xB7" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("list.updatedBy", {
                        date: formatDateVi(doc.updatedAt),
                        email: doc.updatedBy
                      }) })
                    ] })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-doc-actions", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                      "button",
                      {
                        type: "button",
                        className: "gaip-tr-btn gaip-tr-btn-sm",
                        onClick: () => setViewerDocId(doc.id),
                        children: t("list.viewContent")
                      }
                    ),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                      "button",
                      {
                        type: "button",
                        className: "gaip-tr-btn gaip-tr-btn-sm",
                        onClick: () => {
                          if (isEditing) {
                            setEditingId(null);
                          } else {
                            handleStartEdit(doc);
                          }
                        },
                        children: t("list.editMeta")
                      }
                    ),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                      "button",
                      {
                        type: "button",
                        className: "gaip-tr-btn gaip-tr-btn-sm",
                        disabled: isReplacing,
                        onClick: () => handleStartReplace(doc),
                        children: [
                          isReplacing ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SpinnerIcon, {}) : null,
                          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: isReplacing ? t("list.replacing") : t("list.replaceVersion") })
                        ]
                      }
                    ),
                    isConfirmingDelete ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-inline-confirm", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gaip-tr-muted", children: t("list.deleteConfirm") }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                        "button",
                        {
                          type: "button",
                          className: "gaip-tr-btn gaip-tr-btn-danger gaip-tr-btn-sm",
                          disabled: isDeleting,
                          onClick: () => {
                            void handleConfirmDelete(doc.id);
                          },
                          children: [
                            isDeleting ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SpinnerIcon, {}) : null,
                            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("actions.confirm") })
                          ]
                        }
                      ),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                        "button",
                        {
                          type: "button",
                          className: "gaip-tr-btn gaip-tr-btn-ghost gaip-tr-btn-sm",
                          disabled: isDeleting,
                          onClick: () => setConfirmDeleteId(null),
                          children: t("actions.cancel")
                        }
                      )
                    ] }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                      "button",
                      {
                        type: "button",
                        className: "gaip-tr-btn gaip-tr-btn-danger gaip-tr-btn-sm",
                        onClick: () => setConfirmDeleteId(doc.id),
                        children: t("actions.delete")
                      }
                    )
                  ] }),
                  isEditing ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-doc-edit-row", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                      "input",
                      {
                        type: "text",
                        className: "gaip-tr-input",
                        style: { flex: "1 1 200px", minWidth: 160 },
                        value: editTitle,
                        placeholder: t("list.editTitlePlaceholder"),
                        onChange: (event) => setEditTitle(event.target.value)
                      }
                    ),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-lang-pair-picker", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                        "select",
                        {
                          "aria-label": t("dropzone.sourceLang"),
                          className: "gaip-tr-select gaip-tr-select-compact",
                          value: editSourceLang,
                          onChange: (event) => setEditSourceLang(event.target.value),
                          children: SOURCE_LANG_OPTIONS.map((code) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: code, children: getLangFullName(code, locale) }, code))
                        }
                      ),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gaip-tr-arrow", "aria-hidden": "true", children: "\u2192" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                        "select",
                        {
                          "aria-label": t("dropzone.targetLang"),
                          className: "gaip-tr-select gaip-tr-select-compact",
                          value: editTargetLang,
                          onChange: (event) => setEditTargetLang(event.target.value),
                          children: TARGET_LANG_OPTIONS.map((code) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: code, children: getLangFullName(code, locale) }, code))
                        }
                      )
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                      "select",
                      {
                        "aria-label": t("dropzone.roleLabel"),
                        className: "gaip-tr-select gaip-tr-select-compact",
                        value: editRole,
                        onChange: (event) => setEditRole(event.target.value),
                        children: [
                          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "rule", children: t("dropzone.roleRule") }),
                          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "reference", children: t("dropzone.roleReference") })
                        ]
                      }
                    ),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                      "button",
                      {
                        type: "button",
                        className: "gaip-tr-btn gaip-tr-btn-primary gaip-tr-btn-sm",
                        disabled: savingEdit,
                        onClick: () => {
                          void handleSaveEdit(doc);
                        },
                        children: [
                          savingEdit ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SpinnerIcon, {}) : null,
                          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: savingEdit ? t("list.savingMeta") : t("list.saveMeta") })
                        ]
                      }
                    ),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                      "button",
                      {
                        type: "button",
                        className: "gaip-tr-btn gaip-tr-btn-ghost gaip-tr-btn-sm",
                        disabled: savingEdit,
                        onClick: () => setEditingId(null),
                        children: t("actions.cancel")
                      }
                    )
                  ] }) : null
                ]
              },
              doc.id
            );
          }) })
        ] })
      ] })
    ] }),
    viewerDocId ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
      DocViewerModal,
      {
        docId: viewerDocId,
        initialSummary: activeViewerSummary,
        locale,
        t,
        onClose: () => setViewerDocId(null)
      }
    ) : null
  ] });
}

// src/client/components/TranslationToolCard.tsx
var import_react4 = require("react");
var import_jsx_runtime4 = require("react/jsx-runtime");
function getSourceLabel(sourceType, t) {
  switch (sourceType) {
    case "text":
      return t("chatCard.sourceText");
    case "url":
      return t("chatCard.sourceUrl");
    case "gdocs":
      return t("chatCard.sourceGdocs");
    case "docx":
      return t("chatCard.sourceDocx");
  }
}
function getRunningLabel(phase, toolName, t) {
  if (phase === "preparing") {
    return t("chatCard.preparing");
  }
  switch (toolName) {
    case TOOL_NAMES.TRANSLATE_URL:
      return t("chatCard.translatingUrl");
    case TOOL_NAMES.TRANSLATE_DOCX:
      return t("chatCard.translatingDocx");
    case TOOL_NAMES.EXPORT_DOCX:
      return t("chatCard.exportingDocxRunning");
    case TOOL_NAMES.IMPORT_RULE:
      return t("chatCard.importingRuleRunning");
    case TOOL_NAMES.MANAGE_RULES:
      return t("chatCard.managingRulesRunning");
    default:
      return t("chatCard.translatingText");
  }
}
function extractExportOnlyPayload(block) {
  if (!block || typeof block !== "object") return null;
  const candidates = [];
  if (block.meta && typeof block.meta === "object") {
    candidates.push(block.meta);
    if ("payload" in block.meta) candidates.push(block.meta.payload);
  }
  if (typeof block.content === "string") {
    try {
      candidates.push(JSON.parse(block.content));
    } catch (_err) {
    }
  } else if (block.content && typeof block.content === "object") {
    candidates.push(block.content);
  }
  for (const item of candidates) {
    if (item && typeof item === "object" && item.ok === true && typeof item.downloadId === "string" && !("translatedText" in item)) {
      const rec = item;
      return {
        ok: true,
        downloadId: rec.downloadId,
        fileName: typeof rec.fileName === "string" ? rec.fileName : void 0,
        sizeBytes: typeof rec.sizeBytes === "number" ? rec.sizeBytes : void 0
      };
    }
  }
  return null;
}
function TranslationToolCard({
  ctx,
  phase,
  toolName,
  block
}) {
  const { locale, t } = useTranslator(ctx);
  const [previewOpen, setPreviewOpen] = (0, import_react4.useState)(false);
  const [notesOpen, setNotesOpen] = (0, import_react4.useState)(true);
  const [busyDocx, setBusyDocx] = (0, import_react4.useState)(false);
  const [actionError, setActionError] = (0, import_react4.useState)(null);
  const [generatedDocx, setGeneratedDocx] = (0, import_react4.useState)(null);
  const resolvedToolName = toolName ?? block?.call?.name ?? block?.name;
  if (phase === "preparing" || phase === "start") {
    return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card", "data-gaip-tr-card": "loading", "aria-busy": "true", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card-header", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(SpinnerIcon, {}),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: getRunningLabel(phase, resolvedToolName, t) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-accent", children: t("chatCard.title") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 14, width: "72%" } }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 14, width: "48%" } })
    ] });
  }
  const exportOnly = extractExportOnlyPayload(block);
  if (exportOnly) {
    const fileName = exportOnly.fileName || "translation.docx";
    const handleDownloadExport = async () => {
      setBusyDocx(true);
      setActionError(null);
      try {
        await triggerDocxDownload(exportOnly.downloadId, fileName);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : t("errors.downloadFailed"));
      } finally {
        setBusyDocx(false);
      }
    };
    return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card", "data-gaip-tr-card": "export", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card-header", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card-badges", children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: t("chatCard.title") }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-ok", children: t("chatCard.sourceDocx") }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-muted", children: fileName })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
          "button",
          {
            type: "button",
            className: "gaip-tr-btn gaip-tr-btn-primary gaip-tr-btn-sm",
            disabled: busyDocx,
            onClick: () => {
              void handleDownloadExport();
            },
            children: [
              busyDocx ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(SpinnerIcon, {}) : null,
              /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: busyDocx ? t("chatCard.downloadingDocx") : t("chatCard.downloadDocx") })
            ]
          }
        )
      ] }),
      actionError ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "gaip-tr-banner gaip-tr-banner-danger", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: actionError }) }) : null
    ] });
  }
  const rulePayload = extractRuleToolPayload(block);
  if (rulePayload) {
    if (rulePayload.action === "import") {
      const items = [...rulePayload.imported, ...rulePayload.updated];
      return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
        "div",
        {
          className: "gaip-tr-card",
          "data-gaip-tr-card": rulePayload.ok ? "rule-import" : "error",
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "gaip-tr-card-header", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card-badges", children: [
              /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: t("chatCard.ruleStoreTitle") }),
              /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
                "span",
                {
                  className: `gaip-tr-badge ${rulePayload.ok ? "gaip-tr-badge-ok" : "gaip-tr-badge-danger"}`,
                  children: t("chatCard.importSummary", {
                    imported: rulePayload.imported.length,
                    updated: rulePayload.updated.length,
                    skipped: rulePayload.skipped.length
                  })
                }
              ),
              rulePayload.failed.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-danger", children: t("chatCard.importFailedCount", { failed: rulePayload.failed.length }) }) : null
            ] }) }),
            items.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("ul", { className: "gaip-tr-rule-list", children: items.slice(0, 15).map((item) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("li", { className: "gaip-tr-rule-list-item", children: [
              /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }, children: [
                /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: item.title }),
                /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-accent", children: formatLangPair(item.sourceLang, item.targetLang, locale) }),
                /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-badge", children: item.role === "rule" ? t("list.roleBadgeRule") : t("list.roleBadgeReference") })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-muted", children: item.fileName })
            ] }, `${item.docId}-${item.fileName}`)) }) : null,
            !rulePayload.ok && rulePayload.error ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "gaip-tr-banner gaip-tr-banner-danger", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: rulePayload.error }) }) : null,
            rulePayload.warnings && rulePayload.warnings.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "gaip-tr-banner gaip-tr-banner-warn", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: rulePayload.warnings[0] }) }) : null
          ]
        }
      );
    }
    if (!rulePayload.ok) {
      return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card", "data-gaip-tr-card": "error", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card-header", children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { style: { color: "var(--gaip-tr-danger)" }, children: t("chatCard.errorTitle") }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-danger", children: rulePayload.errorCode })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { style: { fontSize: 13 }, children: rulePayload.error }),
        rulePayload.recoveryHint ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-recovery-box", children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: t("chatCard.recoveryHintTitle") }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: rulePayload.recoveryHint })
        ] }) : null
      ] });
    }
    if (rulePayload.action === "list") {
      return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card", "data-gaip-tr-card": "rule-manage", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card-header", children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: t("chatCard.ruleStoreTitle") }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-accent", children: t("chatCard.manageListSummary", {
            total: rulePayload.totalCount,
            enabled: rulePayload.enabledCount
          }) })
        ] }),
        rulePayload.docs.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("ul", { className: "gaip-tr-rule-list", children: rulePayload.docs.slice(0, 15).map((doc) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("li", { className: "gaip-tr-rule-list-item", children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: doc.title }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-accent", children: formatLangPair(doc.sourceLang, doc.targetLang, locale) }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
              "span",
              {
                className: `gaip-tr-badge ${doc.enabled ? "gaip-tr-badge-ok" : ""}`,
                children: doc.enabled ? t("list.toggleEnabled") : t("list.toggleDisabled")
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-muted", children: doc.fileName })
        ] }, doc.id)) }) : null
      ] });
    }
    const affectedDoc = rulePayload.action === "delete" ? rulePayload.deletedDoc : rulePayload.doc;
    const statusText = rulePayload.action === "delete" ? t("chatCard.manageDeleted") : rulePayload.action === "update" ? t("chatCard.manageUpdated") : affectedDoc.enabled ? t("chatCard.manageToggledOn") : t("chatCard.manageToggledOff");
    return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card", "data-gaip-tr-card": "rule-manage", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card-header", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card-badges", children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: t("chatCard.ruleStoreTitle") }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-ok", children: statusText })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-accent", children: formatLangPair(affectedDoc.sourceLang, affectedDoc.targetLang, locale) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-muted", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: affectedDoc.title }),
        " (",
        affectedDoc.fileName,
        ")"
      ] })
    ] });
  }
  const payload = extractTranslationPayload(block);
  if (!payload) {
    const fallback = extractBlockFallbackText(block);
    if (block?.isError) {
      return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card", "data-gaip-tr-card": "error", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "gaip-tr-banner gaip-tr-banner-danger", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: t("chatCard.errorTitle") }) }),
        fallback ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "gaip-tr-muted", children: fallback }) : null
      ] });
    }
    return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card", "data-gaip-tr-card": "fallback", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: t("chatCard.title") }),
      fallback ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "gaip-tr-card-preview", children: fallback }) : null
    ] });
  }
  if (!payload.ok) {
    return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card", "data-gaip-tr-card": "error", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card-header", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { style: { color: "var(--gaip-tr-danger)" }, children: t("chatCard.errorTitle") }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-danger", children: payload.errorCode })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { style: { fontSize: 13 }, children: payload.error }),
      payload.recoveryHint ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-recovery-box", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: t("chatCard.recoveryHintTitle") }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: payload.recoveryHint })
      ] }) : null
    ] });
  }
  const activeDownloadId = payload.downloadId || generatedDocx?.downloadId;
  const activeFileName = payload.downloadFileName || generatedDocx?.fileName;
  const appliedDocs = Array.isArray(payload.appliedRuleDocs) ? payload.appliedRuleDocs : [];
  const notesToVerify = Array.isArray(payload.notesToVerify) ? payload.notesToVerify.filter((item) => typeof item === "string" && item.trim().length > 0) : [];
  const handleDownloadExisting = async () => {
    if (!activeDownloadId) return;
    setBusyDocx(true);
    setActionError(null);
    try {
      await triggerDocxDownload(activeDownloadId, activeFileName);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t("errors.downloadFailed"));
    } finally {
      setBusyDocx(false);
    }
  };
  const handleExportOnDemand = async () => {
    setBusyDocx(true);
    setActionError(null);
    try {
      const exported = await exportDocxOnDemand({
        title: payload.title,
        contentMarkdown: payload.translatedMarkdown || payload.translatedText,
        targetLang: payload.targetLang,
        fileName: payload.downloadFileName
      });
      setGeneratedDocx({
        downloadId: exported.downloadId,
        fileName: exported.fileName
      });
      await triggerDocxDownload(exported.downloadId, exported.fileName);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t("errors.exportFailed"));
    } finally {
      setBusyDocx(false);
    }
  };
  const previewContent = payload.translatedMarkdown || payload.translatedText;
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card", "data-gaip-tr-card": "result", children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card-header", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card-badges", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-badge", children: getSourceLabel(payload.sourceType, t) }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-accent", children: formatLangPair(payload.sourceLang || "auto", payload.targetLang, locale) }),
        payload.mode ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-ok", children: payload.mode }) : null,
        !payload.hasRuleSet && appliedDocs.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-warn", children: t("chatCard.noRuleSetBadge") }) : null,
        typeof payload.paragraphCount === "number" && payload.paragraphCount > 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-badge", children: t("chatCard.paragraphsCount", { count: payload.paragraphCount }) }) : null
      ] }),
      payload.sourceName ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-muted", title: payload.sourceName, children: payload.sourceName }) : null
    ] }),
    appliedDocs.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-applied-docs", "data-gaip-tr-applied-docs": "list", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-muted", children: `${t("chatCard.appliedDocsLabel")}:` }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "gaip-tr-card-badges", children: appliedDocs.map((doc) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
        "span",
        {
          className: "gaip-tr-badge gaip-tr-badge-ok",
          title: doc.fileName,
          children: doc.title
        },
        doc.id
      )) })
    ] }) : null,
    payload.notice ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "gaip-tr-banner gaip-tr-banner-info", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: payload.notice }) }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
      "div",
      {
        className: "gaip-tr-card-compliance",
        "data-status": payload.postCheck.passed ? "ok" : "warn",
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { style: { display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: payload.postCheck.passed ? t("chatCard.compliancePassed") : t("chatCard.complianceWarnings", { count: payload.postCheck.issues.length }) }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: t("chatCard.glossaryApplied", { count: payload.postCheck.appliedGlossaryCount }) })
          ] }),
          payload.postCheck.issues.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("ul", { style: { margin: "2px 0 0", paddingLeft: 18 }, children: payload.postCheck.issues.map((issue, idx) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("li", { children: issue.kind === "do_not_use" ? `${t("chatCard.issueDoNotUse", { term: issue.term, count: issue.count })}${issue.replacement ? ` \u2014 ${t("chatCard.issueSuggestion", { replacement: issue.replacement })}` : ""}` : t("chatCard.issueKeepOriginal", { term: issue.term }) }, `card-issue-${idx}`)) }) : null
        ]
      }
    ),
    notesToVerify.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-notes-box", "data-gaip-tr-notes": "verify", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-notes-header", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: t("chatCard.notesToVerifyTitle") }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-warn", children: t("chatCard.notesToVerifyCount", { count: notesToVerify.length }) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
          "button",
          {
            type: "button",
            className: "gaip-tr-btn gaip-tr-btn-ghost gaip-tr-btn-sm",
            "aria-expanded": notesOpen,
            onClick: () => setNotesOpen((open) => !open),
            children: notesOpen ? t("chatCard.notesHide") : t("chatCard.notesShow")
          }
        )
      ] }),
      notesOpen ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("ul", { className: "gaip-tr-notes-list", children: notesToVerify.map((note, idx) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("li", { children: note }, `verify-note-${idx}`)) }) : null
    ] }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card-actions", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }, children: [
        activeDownloadId ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
          "button",
          {
            type: "button",
            className: "gaip-tr-btn gaip-tr-btn-primary gaip-tr-btn-sm",
            disabled: busyDocx,
            onClick: () => {
              void handleDownloadExisting();
            },
            children: [
              busyDocx ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(SpinnerIcon, {}) : null,
              /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: busyDocx ? t("chatCard.downloadingDocx") : t("chatCard.downloadDocx") })
            ]
          }
        ) : /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
          "button",
          {
            type: "button",
            className: "gaip-tr-btn gaip-tr-btn-primary gaip-tr-btn-sm",
            disabled: busyDocx,
            onClick: () => {
              void handleExportOnDemand();
            },
            children: [
              busyDocx ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(SpinnerIcon, {}) : null,
              /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: busyDocx ? t("chatCard.exportingDocx") : t("chatCard.exportAndDownloadDocx") })
            ]
          }
        ),
        activeFileName ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-muted", children: activeFileName }) : null
      ] }),
      previewContent ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
        "button",
        {
          type: "button",
          className: "gaip-tr-btn gaip-tr-btn-sm",
          "aria-expanded": previewOpen,
          onClick: () => setPreviewOpen((open) => !open),
          children: previewOpen ? t("chatCard.previewHide") : t("chatCard.previewShow")
        }
      ) : null
    ] }),
    actionError ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "gaip-tr-banner gaip-tr-banner-danger", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: actionError }) }) : null,
    previewOpen && previewContent ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "gaip-tr-card-preview", children: previewContent }) : null
  ] });
}

// src/client/components/TranslationTurnTail.tsx
var import_react5 = require("react");

// src/client/turn-tail.ts
var TRANSLATION_TURN_DATA_KEY = "gaip-translation-turn";
var TRANSLATION_TURN_TAIL_ID = "@sungroup/gaip-translation";
var TRANSLATION_TOOL_NAME_SET = /* @__PURE__ */ new Set([
  TOOL_NAMES.TRANSLATE_TEXT,
  TOOL_NAMES.TRANSLATE_URL,
  TOOL_NAMES.TRANSLATE_DOCX,
  TOOL_NAMES.EXPORT_DOCX
]);
function isAppendOriginEvent(event) {
  return event.surfaceOp === "append" || event.surfaceOp === void 0;
}
function extractResultPayload(event) {
  const data = event.data;
  if (!data || typeof data !== "object") return null;
  const message = data.message;
  if (!message || typeof message !== "object") return null;
  if (message.isError === true) return null;
  const meta = data.meta && typeof data.meta === "object" ? data.meta : null;
  const payload = extractTranslationPayload({
    isError: false,
    content: message.content,
    meta
  });
  if (payload && payload.ok === true) {
    return payload;
  }
  return null;
}
function createTranslationTurnDefinition() {
  return {
    kind: TRANSLATION_TURN_DATA_KEY,
    match: (event) => {
      const turnNum = event.data?.turn;
      if (typeof turnNum !== "number") return null;
      if (event.type === "turn/start") {
        return { id: String(turnNum), role: "start" };
      }
      if (event.type === "tool/call") {
        return { id: String(turnNum), role: "update" };
      }
      if (event.type === "tool/result" && isAppendOriginEvent(event)) {
        return { id: String(turnNum), role: "update" };
      }
      return null;
    },
    start: (_context, match) => {
      const turnNum = Number(match.event.data?.turn ?? 0);
      return {
        turn: turnNum,
        calls: /* @__PURE__ */ new Map(),
        items: []
      };
    },
    update: (context, match) => {
      const event = match.event;
      if (event.type === "tool/call") {
        const name = typeof event.data?.name === "string" ? event.data.name : "";
        const callId2 = event.data?.callId !== void 0 ? String(event.data.callId) : "";
        if (!callId2 || !TRANSLATION_TOOL_NAME_SET.has(name)) {
          return context.state;
        }
        const calls = new Map(context.state.calls);
        calls.set(callId2, name);
        return { ...context.state, calls };
      }
      if (event.type !== "tool/result") {
        return context.state;
      }
      const message = event.data?.message;
      const source = message?.source;
      const callId = source?.callId !== void 0 ? String(source.callId) : "";
      if (!callId) return context.state;
      const toolName = context.state.calls.get(callId);
      if (!toolName || !TRANSLATION_TOOL_NAME_SET.has(toolName)) {
        return context.state;
      }
      const payload = extractResultPayload(event);
      if (!payload) return context.state;
      if (context.state.items.some((item) => item.callId === callId)) {
        return context.state;
      }
      const nextItem = {
        seq: event.seq,
        callId,
        toolName,
        payload
      };
      return {
        ...context.state,
        items: [...context.state.items, nextItem]
      };
    },
    buildLocationData: (context, scope, previous) => {
      if (scope !== "turn" || !context.state) return null;
      if (previous && previous.kind === "turn" && previous.turn === context.state.turn && previous.key === TRANSLATION_TURN_DATA_KEY && previous.value.items === context.state.items) {
        return previous;
      }
      return {
        kind: "turn",
        turn: context.state.turn,
        key: TRANSLATION_TURN_DATA_KEY,
        value: { items: context.state.items }
      };
    }
  };
}
function selectTranslationTurnItems(owner) {
  const raw = owner?.turn?.data?.get?.(TRANSLATION_TURN_DATA_KEY);
  if (!raw || !Array.isArray(raw.items) || raw.items.length === 0) {
    return [];
  }
  const boundSeq = typeof owner?.turn?.end?.seq === "number" ? owner.turn.end.seq : typeof owner?.seq === "number" ? owner.seq : Number.POSITIVE_INFINITY;
  return raw.items.filter((item) => item.seq <= boundSeq);
}

// src/client/components/TranslationTurnTail.tsx
var import_jsx_runtime5 = require("react/jsx-runtime");
function DocxFileIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
    "svg",
    {
      width: 16,
      height: 16,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.9,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": "true",
      style: { flexShrink: 0 },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("path", { d: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("polyline", { points: "14 2 14 8 20 8" }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("path", { d: "M12 18v-6" }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("path", { d: "M9 15l3 3 3-3" })
      ]
    }
  );
}
function TranslationTurnTailRow({
  item,
  ctx
}) {
  const { locale, t } = useTranslator(ctx);
  const [scoreBusy, setScoreBusy] = (0, import_react5.useState)(false);
  const [score, setScore] = (0, import_react5.useState)(null);
  const [scoreError, setScoreError] = (0, import_react5.useState)(null);
  const [busy, setBusy] = (0, import_react5.useState)(false);
  const [error, setError] = (0, import_react5.useState)(null);
  const [exportedDocx, setExportedDocx] = (0, import_react5.useState)(null);
  const { payload } = item;
  const activeDownloadId = payload.downloadId || exportedDocx?.downloadId;
  const activeFileName = payload.downloadFileName || exportedDocx?.fileName;
  const displayLabel = activeFileName || payload.title || payload.sourceName || t("chatCard.title");
  const notesCount = Array.isArray(payload.notesToVerify) ? payload.notesToVerify.filter((n) => typeof n === "string" && n.trim().length > 0).length : 0;
  const supported = /^en(?:-|$)/i.test(payload.targetLang);
  const handleScore = async () => {
    if ((payload.sourceType === "docx" || payload.sourceType === "gdocs") && !payload.downloadId) {
      setScoreError(t("grammarly.unavailable"));
      return;
    }
    setScoreBusy(true);
    setScoreError(null);
    setScore(null);
    try {
      const result = await scoreTranslation({ targetLang: payload.targetLang, ...payload.sourceType === "docx" || payload.sourceType === "gdocs" ? { downloadId: payload.downloadId } : { text: payload.translatedText } });
      setScore(result.score);
    } catch (err) {
      const code = err instanceof ClientApiError ? err.code : "";
      const keys = { NOT_CONNECTED: "disconnected", UNSUPPORTED_LANGUAGE: "unsupported", TEXT_TOO_SHORT: "short", NO_SCORE: "noScore", PROVIDER_ACCESS: "access", DOCUMENT_UNAVAILABLE: "unavailable", DOCUMENT_TOO_LARGE: "tooLarge" };
      setScoreError(t(`grammarly.${keys[code] ?? "error"}`));
    } finally {
      setScoreBusy(false);
    }
  };
  const handleDownload = async () => {
    if (!activeDownloadId) return;
    setBusy(true);
    setError(null);
    try {
      await triggerDocxDownload(activeDownloadId, activeFileName);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("errors.downloadFailed"));
    } finally {
      setBusy(false);
    }
  };
  const handleExportAndDownload = async () => {
    setBusy(true);
    setError(null);
    try {
      const exported = await exportDocxOnDemand({
        title: payload.title,
        contentMarkdown: payload.translatedMarkdown || payload.translatedText,
        targetLang: payload.targetLang,
        fileName: payload.downloadFileName
      });
      setExportedDocx({
        downloadId: exported.downloadId,
        fileName: exported.fileName
      });
      await triggerDocxDownload(exported.downloadId, exported.fileName);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("errors.exportFailed"));
    } finally {
      setBusy(false);
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "gaip-tr-download-bar-item", "data-gaip-tr-download-call": item.callId, children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "gaip-tr-download-bar-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "gaip-tr-download-bar-info", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "gaip-tr-download-bar-icon", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(DocxFileIcon, {}) }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "gaip-tr-download-bar-meta", children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "gaip-tr-download-bar-filename", title: displayLabel, children: displayLabel }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "gaip-tr-card-badges", children: [
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-accent", children: formatLangPair(payload.sourceLang || "auto", payload.targetLang, locale) }),
            payload.mode ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-ok", children: payload.mode }) : null,
            notesCount > 0 ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-warn", children: t("chatCard.notesToVerifyCount", { count: notesCount }) }) : null
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "gaip-tr-download-bar-actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("button", { type: "button", className: "gaip-tr-btn gaip-tr-btn-sm", disabled: scoreBusy || !supported, title: !supported ? t("grammarly.unsupported") : t("grammarly.intro"), onClick: () => {
          void handleScore();
        }, children: [
          scoreBusy ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(SpinnerIcon, {}) : null,
          scoreBusy ? t("grammarly.loading") : t("grammarly.score")
        ] }),
        activeDownloadId ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
          "button",
          {
            type: "button",
            className: "gaip-tr-btn gaip-tr-btn-primary gaip-tr-btn-sm",
            disabled: busy,
            onClick: () => {
              void handleDownload();
            },
            children: [
              busy ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(SpinnerIcon, {}) : null,
              /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: busy ? t("chatCard.downloadingDocx") : t("chatCard.downloadDocx") })
            ]
          }
        ) : /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
          "button",
          {
            type: "button",
            className: "gaip-tr-btn gaip-tr-btn-primary gaip-tr-btn-sm",
            disabled: busy,
            onClick: () => {
              void handleExportAndDownload();
            },
            children: [
              busy ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(SpinnerIcon, {}) : null,
              /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: busy ? t("chatCard.exportingDocx") : t("chatCard.exportAndDownloadDocx") })
            ]
          }
        )
      ] })
    ] }),
    !supported ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { children: t("grammarly.unsupported") }) : null,
    score !== null ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { role: "status", children: t("grammarly.result", { score: Math.round(score * 100) }) }) : null,
    scoreError ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { role: "alert", className: "gaip-tr-banner gaip-tr-banner-danger", children: scoreError }) : null,
    error ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "gaip-tr-banner gaip-tr-banner-danger", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: error }) }) : null
  ] });
}
function TranslationTurnTail(props) {
  const items = selectTranslationTurnItems(props);
  if (items.length === 0) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "gaip-tr-download-bar", "data-gaip-tr-turn-tail": "ready", children: items.map((item) => /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(TranslationTurnTailRow, { item, ctx: props.ctx }, item.callId)) });
}

// src/client/styles.ts
var STYLE_ELEMENT_ID = "gaip-translation-styles";
var TRANSLATION_CSS = `
:root,
.gaip-tr-root,
.gaip-tr-card {
  --gaip-tr-ease: cubic-bezier(0.22, 1, 0.36, 1);

  /* Light-mode tokens (WCAG AA >= 4.5:1) */
  --gaip-tr-bg: transparent;
  --gaip-tr-surface: rgba(15, 23, 42, 0.028);
  --gaip-tr-surface-elevated: #ffffff;
  --gaip-tr-surface-hover: rgba(15, 23, 42, 0.05);
  --gaip-tr-control-bg: #ffffff;
  --gaip-tr-control-hover: #f8fafc;
  --gaip-tr-option-bg: #ffffff;
  --gaip-tr-option-fg: #0f172a;
  --gaip-tr-border: rgba(15, 23, 42, 0.13);
  --gaip-tr-border-strong: rgba(15, 23, 42, 0.24);
  --gaip-tr-fg: inherit;
  --gaip-tr-muted: rgba(15, 23, 42, 0.64);
  --gaip-tr-accent: #1d4ed8;
  --gaip-tr-accent-solid: #2563eb;
  --gaip-tr-accent-hover: #1e40af;
  --gaip-tr-accent-bg: rgba(37, 99, 235, 0.09);
  --gaip-tr-accent-border: rgba(37, 99, 235, 0.32);
  --gaip-tr-focus-ring: rgba(37, 99, 235, 0.24);

  --gaip-tr-ok: #065f46;
  --gaip-tr-ok-bg: rgba(16, 185, 129, 0.12);
  --gaip-tr-ok-border: rgba(16, 185, 129, 0.32);

  --gaip-tr-warn: #854d0e;
  --gaip-tr-warn-bg: rgba(245, 158, 11, 0.13);
  --gaip-tr-warn-border: rgba(245, 158, 11, 0.38);

  --gaip-tr-danger: #991b1b;
  --gaip-tr-danger-bg: rgba(239, 68, 68, 0.12);
  --gaip-tr-danger-border: rgba(239, 68, 68, 0.32);

  --gaip-tr-neutral: #334155;
  --gaip-tr-neutral-bg: rgba(100, 116, 139, 0.12);
  --gaip-tr-neutral-border: rgba(100, 116, 139, 0.28);

  --gaip-tr-shimmer-a: rgba(15, 23, 42, 0.06);
  --gaip-tr-shimmer-b: rgba(15, 23, 42, 0.12);
  --gaip-tr-modal-backdrop: rgba(15, 23, 42, 0.45);
  --gaip-tr-modal-shadow: 0 18px 48px rgba(15, 23, 42, 0.22);
  --gaip-tr-select-chevron: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 16 16' fill='none'%3E%3Cpath d='M4 6l4 4 4-4' stroke='%23475569' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");

  --gaip-tr-radius: 12px;
  --gaip-tr-radius-sm: 8px;
}

body[data-ds-dark-theme],
html[data-sg-style-dark],
.dark,
body[data-ds-dark-theme] .gaip-tr-root,
html[data-sg-style-dark] .gaip-tr-root,
.dark .gaip-tr-root,
body[data-ds-dark-theme] .gaip-tr-card,
html[data-sg-style-dark] .gaip-tr-card,
.dark .gaip-tr-card {
  --gaip-tr-surface: rgba(255, 255, 255, 0.04);
  --gaip-tr-surface-elevated: #23211e;
  --gaip-tr-surface-hover: rgba(255, 255, 255, 0.07);
  --gaip-tr-control-bg: #262420;
  --gaip-tr-control-hover: #2f2c27;
  --gaip-tr-option-bg: #262420;
  --gaip-tr-option-fg: #f8fafc;
  --gaip-tr-border: rgba(255, 255, 255, 0.14);
  --gaip-tr-border-strong: rgba(255, 255, 255, 0.25);
  --gaip-tr-muted: rgba(255, 252, 245, 0.68);
  --gaip-tr-accent: #93c5fd;
  --gaip-tr-accent-solid: #2563eb;
  --gaip-tr-accent-hover: #3b82f6;
  --gaip-tr-accent-bg: rgba(96, 165, 250, 0.16);
  --gaip-tr-accent-border: rgba(96, 165, 250, 0.4);
  --gaip-tr-focus-ring: rgba(96, 165, 250, 0.34);

  --gaip-tr-ok: #34d399;
  --gaip-tr-ok-bg: rgba(16, 185, 129, 0.16);
  --gaip-tr-ok-border: rgba(52, 211, 153, 0.36);

  --gaip-tr-warn: #fbbf24;
  --gaip-tr-warn-bg: rgba(245, 158, 11, 0.16);
  --gaip-tr-warn-border: rgba(251, 191, 36, 0.42);

  --gaip-tr-danger: #fca5a5;
  --gaip-tr-danger-bg: rgba(239, 68, 68, 0.18);
  --gaip-tr-danger-border: rgba(248, 113, 113, 0.4);

  --gaip-tr-neutral: #cbd5e1;
  --gaip-tr-neutral-bg: rgba(148, 163, 184, 0.18);
  --gaip-tr-neutral-border: rgba(148, 163, 184, 0.34);

  --gaip-tr-shimmer-a: rgba(255, 255, 255, 0.06);
  --gaip-tr-shimmer-b: rgba(255, 255, 255, 0.13);
  --gaip-tr-modal-backdrop: rgba(0, 0, 0, 0.64);
  --gaip-tr-modal-shadow: 0 18px 48px rgba(0, 0, 0, 0.55);
  --gaip-tr-select-chevron: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 16 16' fill='none'%3E%3Cpath d='M4 6l4 4 4-4' stroke='%23d4d4d8' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
}

.gaip-tr-root {
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  color: var(--gaip-tr-fg);
  background: var(--gaip-tr-bg);
  font-size: 13px;
  line-height: 1.5;
  padding: 16px 24px 32px calc(max(24px, var(--dsh-frame-leading-clearance, 24px)));
}

.gaip-tr-root *,
.gaip-tr-root *::before,
.gaip-tr-root *::after,
.gaip-tr-card *,
.gaip-tr-card *::before,
.gaip-tr-card *::after {
  box-sizing: border-box;
}

.gaip-tr-container {
  max-width: 1360px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* Header */
.gaip-tr-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
}

.gaip-tr-title-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.gaip-tr-title {
  margin: 0;
  font-size: 20px;
  font-weight: 650;
  letter-spacing: -0.015em;
  line-height: 1.25;
}

.gaip-tr-subtitle {
  margin: 0;
  font-size: 12.5px;
  color: var(--gaip-tr-muted);
}

.gaip-tr-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.gaip-tr-nav { display: flex; gap: 4px; border-bottom: 1px solid var(--gaip-tr-border); overflow-x: auto; }
.gaip-tr-nav-item { appearance: none; border: 0; border-bottom: 2px solid transparent; background: transparent; color: var(--gaip-tr-muted); padding: 10px 12px; font: inherit; font-weight: 600; white-space: nowrap; cursor: pointer; }
.gaip-tr-nav-item[aria-current] { color: var(--gaip-tr-fg); border-bottom-color: currentColor; }
.gaip-tr-nav-item:focus-visible, .gaip-tr-guidance summary:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
.gaip-tr-import-disclosure > summary { cursor: pointer; width: fit-content; padding: 8px 14px; border: 1px solid var(--gaip-tr-accent-border); border-radius: var(--gaip-tr-radius-sm); background: var(--gaip-tr-accent-bg); color: var(--gaip-tr-accent); font-weight: 500; }
.gaip-tr-import-disclosure > summary:focus-visible { outline: 2px solid var(--gaip-tr-accent); outline-offset: 2px; }
.gaip-tr-import-disclosure[open] > summary { margin-bottom: 12px; }
.gaip-tr-library-title { margin: 0 0 12px; font-size: 16px; font-weight: 500; }
.gaip-tr-integration-heading { display: flex; justify-content: space-between; align-items: start; flex-wrap: wrap; gap: 12px; }
.gaip-tr-integration-heading h2 { margin: 0; font-size: 16px; }
.gaip-tr-status { border: 1px solid var(--gaip-tr-border); border-radius: 999px; padding: 4px 10px; font-size: 12px; }
.gaip-tr-guidance { border-top: 1px solid var(--gaip-tr-border); padding-top: 14px; }
.gaip-tr-guidance summary { cursor: pointer; font-weight: 600; }
.gaip-tr-guidance li { margin: 8px 0; }
/* Animations */
@keyframes gaip-tr-fade-slide {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes gaip-tr-shimmer {
  0% {
    background-position: -200% 0;
  }
  100% {
    background-position: 200% 0;
  }
}

@keyframes gaip-tr-spin {
  to {
    transform: rotate(360deg);
  }
}

.gaip-tr-panel-anim {
  animation: gaip-tr-fade-slide 200ms var(--gaip-tr-ease) backwards;
}

.gaip-tr-spinner {
  display: inline-block;
  width: 14px;
  height: 14px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: gaip-tr-spin 700ms linear infinite;
  flex-shrink: 0;
}

.gaip-tr-skeleton {
  border-radius: 6px;
  background: linear-gradient(
    90deg,
    var(--gaip-tr-shimmer-a) 25%,
    var(--gaip-tr-shimmer-b) 50%,
    var(--gaip-tr-shimmer-a) 75%
  );
  background-size: 200% 100%;
  animation: gaip-tr-shimmer 1.4s ease-in-out infinite;
}

@media (prefers-reduced-motion: reduce) {
  .gaip-tr-panel-anim,
  .gaip-tr-skeleton,
  .gaip-tr-spinner {
    animation: none;
  }
}

/* Badges */
.gaip-tr-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 550;
  line-height: 1.45;
  border: 1px solid var(--gaip-tr-neutral-border);
  background: var(--gaip-tr-neutral-bg);
  color: var(--gaip-tr-neutral);
  white-space: nowrap;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gaip-tr-badge-accent {
  background: var(--gaip-tr-accent-bg);
  color: var(--gaip-tr-accent);
  border-color: var(--gaip-tr-accent-border);
}

.gaip-tr-badge-ok {
  background: var(--gaip-tr-ok-bg);
  color: var(--gaip-tr-ok);
  border-color: var(--gaip-tr-ok-border);
}

.gaip-tr-badge-warn {
  background: var(--gaip-tr-warn-bg);
  color: var(--gaip-tr-warn);
  border-color: var(--gaip-tr-warn-border);
}

.gaip-tr-badge-danger {
  background: var(--gaip-tr-danger-bg);
  color: var(--gaip-tr-danger);
  border-color: var(--gaip-tr-danger-border);
}

/* Buttons */
.gaip-tr-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 7px 13px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-border);
  background: var(--gaip-tr-control-bg);
  color: var(--gaip-tr-fg);
  font-size: 12.5px;
  font-weight: 550;
  cursor: pointer;
  white-space: nowrap;
  transition: background 160ms var(--gaip-tr-ease), border-color 160ms var(--gaip-tr-ease), opacity 160ms var(--gaip-tr-ease);
}

.gaip-tr-btn:hover:not(:disabled) {
  background: var(--gaip-tr-control-hover);
  border-color: var(--gaip-tr-border-strong);
}

.gaip-tr-btn:focus-visible {
  outline: none;
  box-shadow: 0 0 0 3px var(--gaip-tr-focus-ring);
}

.gaip-tr-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.gaip-tr-btn-primary {
  background: var(--gaip-tr-accent-solid);
  border-color: var(--gaip-tr-accent-solid);
  color: #ffffff;
}

.gaip-tr-btn-primary:hover:not(:disabled) {
  background: var(--gaip-tr-accent-hover);
  border-color: var(--gaip-tr-accent-hover);
}

.gaip-tr-btn-danger {
  color: var(--gaip-tr-danger);
  border-color: var(--gaip-tr-danger-border);
  background: var(--gaip-tr-danger-bg);
}

.gaip-tr-btn-danger:hover:not(:disabled) {
  opacity: 0.88;
}

.gaip-tr-btn-sm {
  padding: 5px 10px;
  font-size: 12px;
}

.gaip-tr-btn-ghost {
  background: transparent;
  border-color: transparent;
}

.gaip-tr-btn-ghost:hover:not(:disabled) {
  background: var(--gaip-tr-surface-hover);
  border-color: transparent;
}

/* Inputs & Selects (high contrast in both Light and Dark Mode) */
.gaip-tr-input,
.gaip-tr-select {
  width: 100%;
  padding: 7px 10px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-border);
  background: var(--gaip-tr-control-bg);
  color: var(--gaip-tr-fg);
  font-size: 13px;
  font-family: inherit;
  line-height: 1.45;
  transition: border-color 160ms var(--gaip-tr-ease), box-shadow 160ms var(--gaip-tr-ease);
}

.gaip-tr-input:focus,
.gaip-tr-select:focus {
  outline: none;
  border-color: var(--gaip-tr-accent-solid);
  box-shadow: 0 0 0 3px var(--gaip-tr-focus-ring);
}

.gaip-tr-select {
  appearance: none;
  -webkit-appearance: none;
  padding-right: 30px;
  background-image: var(--gaip-tr-select-chevron);
  background-repeat: no-repeat;
  background-position: right 10px center;
  background-size: 14px 14px;
  cursor: pointer;
}

.gaip-tr-select-compact {
  width: auto;
  min-width: 132px;
  padding-top: 6px;
  padding-bottom: 6px;
  font-size: 12.5px;
}

.gaip-tr-select option {
  background: var(--gaip-tr-option-bg);
  color: var(--gaip-tr-option-fg);
}

/* Toggle Switch */
.gaip-tr-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  width: 34px;
  height: 19px;
  border-radius: 999px;
  border: 1px solid var(--gaip-tr-border-strong);
  background: var(--gaip-tr-neutral-bg);
  cursor: pointer;
  padding: 2px;
  transition: background 180ms var(--gaip-tr-ease), border-color 180ms var(--gaip-tr-ease);
  flex-shrink: 0;
}

.gaip-tr-switch[data-checked='true'] {
  background: var(--gaip-tr-accent-solid);
  border-color: var(--gaip-tr-accent-solid);
}

.gaip-tr-switch:disabled {
  opacity: 0.6;
  cursor: wait;
}

.gaip-tr-switch-thumb {
  width: 13px;
  height: 13px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
  transition: transform 180ms var(--gaip-tr-ease);
  transform: translateX(0);
}

.gaip-tr-switch[data-checked='true'] .gaip-tr-switch-thumb {
  transform: translateX(15px);
}

/* Sections */
.gaip-tr-section {
  border: 1px solid var(--gaip-tr-border);
  border-radius: var(--gaip-tr-radius);
  background: var(--gaip-tr-surface);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

/* Dropzone */
.gaip-tr-dropzone {
  border: 1.5px dashed var(--gaip-tr-border-strong);
  border-radius: var(--gaip-tr-radius);
  background: var(--gaip-tr-control-bg);
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  cursor: pointer;
  transition: border-color 180ms var(--gaip-tr-ease), background 180ms var(--gaip-tr-ease), box-shadow 180ms var(--gaip-tr-ease);
}

.gaip-tr-dropzone:hover {
  border-color: var(--gaip-tr-accent-solid);
  background: var(--gaip-tr-control-hover);
}

.gaip-tr-dropzone[data-dragging='true'] {
  border-color: var(--gaip-tr-accent-solid);
  background: var(--gaip-tr-accent-bg);
  box-shadow: 0 0 0 3px var(--gaip-tr-focus-ring);
}

.gaip-tr-dropzone[data-has-file='true'] {
  border-style: solid;
  border-color: var(--gaip-tr-accent-border);
  cursor: default;
}

.gaip-tr-dropzone-empty {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.gaip-tr-dropzone-icon {
  color: var(--gaip-tr-accent);
  flex-shrink: 0;
}

.gaip-tr-dropzone-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1 1 260px;
  min-width: 0;
}

.gaip-tr-dropzone-picked {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.gaip-tr-file-name {
  font-size: 13.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 440px;
}

.gaip-tr-upload-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding-top: 12px;
  border-top: 1px solid var(--gaip-tr-border);
}

.gaip-tr-lang-pair-picker {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.gaip-tr-arrow {
  color: var(--gaip-tr-muted);
  font-weight: 600;
}

/* Segmented Pill */
.gaip-tr-segmented {
  display: inline-flex;
  align-items: center;
  padding: 3px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-border);
  background: var(--gaip-tr-surface);
  gap: 2px;
}

.gaip-tr-segmented-btn {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--gaip-tr-muted);
  font-size: 12px;
  font-weight: 550;
  padding: 5px 11px;
  border-radius: 6px;
  cursor: pointer;
  white-space: nowrap;
  transition: background 150ms var(--gaip-tr-ease), color 150ms var(--gaip-tr-ease);
}

.gaip-tr-segmented-btn:hover {
  color: var(--gaip-tr-fg);
}

.gaip-tr-segmented-btn[data-active='true'] {
  background: var(--gaip-tr-accent-solid);
  color: #ffffff;
}

/* Google Docs Sub-row */
.gaip-tr-gdocs-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* List Toolbar & Chips */
.gaip-tr-list-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.gaip-tr-chips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.gaip-tr-chip {
  appearance: none;
  border: 1px solid var(--gaip-tr-border);
  background: var(--gaip-tr-control-bg);
  color: var(--gaip-tr-muted);
  border-radius: 999px;
  padding: 4px 11px;
  font-size: 12px;
  font-weight: 550;
  cursor: pointer;
  white-space: nowrap;
  transition: background 150ms var(--gaip-tr-ease), border-color 150ms var(--gaip-tr-ease), color 150ms var(--gaip-tr-ease);
}

.gaip-tr-chip:hover {
  border-color: var(--gaip-tr-border-strong);
  color: var(--gaip-tr-fg);
}

.gaip-tr-chip[data-active='true'] {
  background: var(--gaip-tr-accent-bg);
  border-color: var(--gaip-tr-accent-border);
  color: var(--gaip-tr-accent);
}

.gaip-tr-search-box {
  width: 260px;
  max-width: 100%;
  flex: 0 1 260px;
}

/* Document Cards */
.gaip-tr-doc-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.gaip-tr-doc-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding: 13px 15px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-border);
  background: var(--gaip-tr-control-bg);
  transition: border-color 160ms var(--gaip-tr-ease), opacity 160ms var(--gaip-tr-ease);
}

.gaip-tr-doc-card:hover {
  border-color: var(--gaip-tr-border-strong);
}

.gaip-tr-doc-card[data-enabled='false'] {
  opacity: 0.68;
}

.gaip-tr-doc-main {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  flex: 1 1 380px;
}

.gaip-tr-doc-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.gaip-tr-doc-title {
  font-size: 13.5px;
  font-weight: 600;
  word-break: break-word;
}

.gaip-tr-doc-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--gaip-tr-muted);
  padding-left: 42px;
  overflow-wrap: anywhere;
}

.gaip-tr-doc-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  min-width: 0;
  max-width: 100%;
}

.gaip-tr-inline-confirm {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 6px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-danger-border);
  background: var(--gaip-tr-danger-bg);
}

.gaip-tr-empty {
  padding: 22px 14px;
  text-align: center;
  color: var(--gaip-tr-muted);
  font-size: 13px;
}

/* Alerts & Banners */
.gaip-tr-banner {
  padding: 10px 14px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-border);
  font-size: 12.5px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.gaip-tr-banner-ok {
  background: var(--gaip-tr-ok-bg);
  color: var(--gaip-tr-ok);
  border-color: var(--gaip-tr-ok-border);
}

.gaip-tr-banner-warn {
  background: var(--gaip-tr-warn-bg);
  color: var(--gaip-tr-warn);
  border-color: var(--gaip-tr-warn-border);
}

.gaip-tr-banner-danger {
  background: var(--gaip-tr-danger-bg);
  color: var(--gaip-tr-danger);
  border-color: var(--gaip-tr-danger-border);
}

.gaip-tr-banner-info {
  background: var(--gaip-tr-accent-bg);
  color: var(--gaip-tr-accent);
  border-color: var(--gaip-tr-accent-border);
}

/* Tables (DocViewerModal) */
.gaip-tr-table-wrap {
  width: 100%;
  overflow-x: auto;
  border: 1px solid var(--gaip-tr-border);
  border-radius: var(--gaip-tr-radius-sm);
  background: var(--gaip-tr-control-bg);
}

.gaip-tr-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.gaip-tr-table th,
.gaip-tr-table td {
  padding: 7px 9px;
  text-align: left;
  border-bottom: 1px solid var(--gaip-tr-border);
  vertical-align: top;
}

.gaip-tr-table th {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--gaip-tr-muted);
  background: var(--gaip-tr-surface);
  white-space: nowrap;
}

.gaip-tr-table tbody tr:last-child td {
  border-bottom: none;
}

/* DocViewerModal */
.gaip-tr-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: var(--gaip-tr-modal-backdrop);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  animation: gaip-tr-fade-slide 160ms var(--gaip-tr-ease);
}

.gaip-tr-viewer-modal {
  width: 100%;
  max-width: 1040px;
  height: 86vh;
  border-radius: var(--gaip-tr-radius);
  border: 1px solid var(--gaip-tr-border-strong);
  background: var(--gaip-tr-surface-elevated);
  color: var(--gaip-tr-fg);
  box-shadow: var(--gaip-tr-modal-shadow);
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow: hidden;
}

.gaip-tr-viewer-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.gaip-tr-modal-title {
  margin: 0;
  font-size: 16px;
  font-weight: 650;
}

.gaip-tr-viewer-search {
  flex-shrink: 0;
}

.gaip-tr-viewer-body {
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr);
  gap: 14px;
  min-height: 0;
  flex: 1 1 auto;
  overflow: hidden;
}

@media (max-width: 780px) {
  .gaip-tr-viewer-body {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, auto) minmax(0, 1fr);
  }
  .gaip-tr-viewer-toc {
    max-height: 150px;
  }
}

.gaip-tr-viewer-toc {
  border: 1px solid var(--gaip-tr-border);
  border-radius: var(--gaip-tr-radius-sm);
  background: var(--gaip-tr-surface);
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow-y: auto;
}

.gaip-tr-viewer-toc-title {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--gaip-tr-muted);
  padding: 2px 6px 4px;
}

.gaip-tr-toc-item {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: var(--gaip-tr-fg);
  border-radius: 6px;
  padding: 6px 8px;
  text-align: left;
  font-size: 12px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  transition: background 140ms var(--gaip-tr-ease), border-color 140ms var(--gaip-tr-ease);
}

.gaip-tr-toc-item:hover {
  background: var(--gaip-tr-surface-hover);
}

.gaip-tr-toc-item[data-active='true'] {
  background: var(--gaip-tr-accent-bg);
  border-color: var(--gaip-tr-accent-border);
  color: var(--gaip-tr-accent);
  font-weight: 600;
}

.gaip-tr-toc-heading {
  min-width: 0;
  overflow-wrap: anywhere;
  white-space: normal;
}
.gaip-tr-toc-item { flex: 0 0 auto; flex-wrap: wrap; align-items: flex-start; }
.gaip-tr-viewer-toc-title { flex: 0 0 auto; }
.gaip-tr-viewer-header { max-height: 30%; overflow-y: auto; }
.gaip-tr-toc-item .gaip-tr-badge { flex: 0 1 auto; max-width: 100%; white-space: normal; overflow-wrap: anywhere; }
.gaip-tr-modal-title, .gaip-tr-viewer-header .gaip-tr-muted { overflow-wrap: anywhere; min-width: 0; }
.gaip-tr-viewer-header { min-width: 0; }
.gaip-tr-viewer-header > button { flex-shrink: 0; }

.gaip-tr-viewer-content {
  border: 1px solid var(--gaip-tr-border);
  border-radius: var(--gaip-tr-radius-sm);
  background: var(--gaip-tr-control-bg);
  padding: 14px 16px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.gaip-tr-viewer-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--gaip-tr-border);
}

.gaip-tr-viewer-section:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.gaip-tr-viewer-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.gaip-tr-viewer-section-title {
  margin: 0;
  font-size: 14px;
  font-weight: 650;
}

.gaip-tr-md {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 12.5px;
  line-height: 1.55;
}

.gaip-tr-md-heading {
  margin: 4px 0 0;
  font-size: 13px;
  font-weight: 600;
}

.gaip-tr-md-p {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
}

.gaip-tr-md-list {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

/* Inline Chat Tool Card */
.gaip-tr-card {
  border: 1px solid var(--gaip-tr-border);
  border-radius: var(--gaip-tr-radius);
  background: var(--gaip-tr-surface);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--gaip-tr-fg);
  max-width: 100%;
  overflow: hidden;
}

.gaip-tr-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.gaip-tr-card-badges {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.gaip-tr-applied-docs {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.gaip-tr-card-compliance {
  padding: 8px 10px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-ok-border);
  background: var(--gaip-tr-ok-bg);
  color: var(--gaip-tr-ok);
  font-size: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.gaip-tr-card-compliance[data-status='warn'] {
  border-color: var(--gaip-tr-warn-border);
  background: var(--gaip-tr-warn-bg);
  color: var(--gaip-tr-warn);
}

.gaip-tr-notes-box {
  padding: 9px 11px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-warn-border);
  background: var(--gaip-tr-warn-bg);
  color: var(--gaip-tr-warn);
  font-size: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.gaip-tr-notes-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.gaip-tr-notes-list {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.gaip-tr-card-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.gaip-tr-card-preview {
  padding: 10px 12px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-border);
  background: var(--gaip-tr-control-bg);
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 280px;
  overflow-y: auto;
  font-size: 12.5px;
  line-height: 1.55;
}

.gaip-tr-recovery-box {
  padding: 9px 11px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-warn-border);
  background: var(--gaip-tr-warn-bg);
  color: var(--gaip-tr-warn);
  font-size: 12px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.gaip-tr-muted {
  color: var(--gaip-tr-muted);
  font-size: 12px;
}

/* Turn-tail prominent download bar (outside collapsed tool accordion) */
.gaip-tr-download-bar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 8px;
  margin-bottom: 4px;
}

.gaip-tr-download-bar-item {
  border: 1px solid var(--gaip-tr-accent-border);
  border-radius: var(--gaip-tr-radius-sm);
  background: var(--gaip-tr-surface);
  color: var(--gaip-tr-fg);
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-family: inherit;
  animation: gaip-tr-fade-slide 160ms var(--gaip-tr-ease);
}

.gaip-tr-download-bar-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.gaip-tr-download-bar-info {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1 1 220px;
}

.gaip-tr-download-bar-icon {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: var(--gaip-tr-accent-bg);
  color: var(--gaip-tr-accent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.gaip-tr-download-bar-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.gaip-tr-download-bar-filename {
  font-size: 13px;
  font-weight: 600;
  color: var(--gaip-tr-fg);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gaip-tr-download-bar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.gaip-tr-dropzone-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.gaip-tr-autodetect-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 550;
  color: var(--gaip-tr-fg);
  cursor: pointer;
  user-select: none;
  padding: 4px 8px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-border);
  background: var(--gaip-tr-surface);
}

.gaip-tr-autodetect-label input[type='checkbox'] {
  accent-color: var(--gaip-tr-accent-solid);
  cursor: pointer;
}

.gaip-tr-file-chips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  max-height: 84px;
  overflow-y: auto;
}

.gaip-tr-doc-edit-row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding-top: 10px;
  margin-top: 6px;
  border-top: 1px solid var(--gaip-tr-border);
}

.gaip-tr-rule-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.gaip-tr-rule-list-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 6px 10px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-border);
  background: var(--gaip-tr-surface);
  font-size: 12px;
}
`;
function mountTranslationStyles() {
  if (typeof document === "undefined") {
    return () => {
    };
  }
  const existing = document.getElementById(STYLE_ELEMENT_ID);
  if (existing) {
    existing.textContent = TRANSLATION_CSS;
    return () => {
      existing.remove();
    };
  }
  const style = document.createElement("style");
  style.id = STYLE_ELEMENT_ID;
  style.textContent = TRANSLATION_CSS;
  document.head.appendChild(style);
  return () => {
    style.remove();
  };
}

// src/client/index.tsx
var import_jsx_runtime6 = require("react/jsx-runtime");
var inject = ["slots", "layout", "locale", "uiConversation"];
var CHAT_TOOLVIEW_KEYS = [
  TOOL_NAMES.TRANSLATE_TEXT,
  TOOL_NAMES.TRANSLATE_URL,
  TOOL_NAMES.TRANSLATE_DOCX,
  TOOL_NAMES.EXPORT_DOCX,
  TOOL_NAMES.IMPORT_RULE,
  TOOL_NAMES.MANAGE_RULES
];
function TranslationNavIcon({
  size = 18,
  active = false
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: active ? 2.1 : 1.8,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": "true",
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("path", { d: "M5 8l6 6" }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("path", { d: "M4 14l6-6 2-3" }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("path", { d: "M2 5h12" }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("path", { d: "M7 2h1" }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("path", { d: "M22 22l-5-10-5 10" }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("path", { d: "M14 18h6" })
      ]
    }
  );
}
function registerIntoSlot(ctx, slotName, fn) {
  if (typeof ctx.slots.inject === "function") {
    ctx.slots.inject(slotName, fn);
    return;
  }
  const result = fn();
  if (typeof result === "function") {
    if (typeof ctx.effect === "function") {
      ctx.effect(() => result, `gaip-translation:${slotName}`);
    }
    return;
  }
  if (result && typeof result[Symbol.iterator] === "function") {
    const disposers = [];
    for (const d of result) {
      if (typeof d === "function") disposers.push(d);
    }
    if (typeof ctx.effect === "function") {
      ctx.effect(() => () => {
        for (const d of disposers) d();
      }, `gaip-translation:${slotName}`);
    }
  }
}
function resolveUiConversation(ctx) {
  if (ctx.uiConversation && typeof ctx.uiConversation === "object") {
    return ctx.uiConversation;
  }
  if (typeof ctx.get === "function") {
    try {
      const service = ctx.get("uiConversation");
      if (service && typeof service === "object") {
        return service;
      }
    } catch (_err) {
    }
  }
  return void 0;
}
function apply(ctx) {
  if (typeof ctx?.effect === "function") {
    ctx.effect(() => mountTranslationStyles(), "gaip-translation: styles");
    ctx.effect(() => registerPluginLocales(ctx), "gaip-translation: locale");
  } else {
    mountTranslationStyles();
    registerPluginLocales(ctx);
  }
  const uiConversation = resolveUiConversation(ctx);
  if (uiConversation?.events && typeof uiConversation.events.register === "function") {
    const registerDef = () => uiConversation.events.register(createTranslationTurnDefinition());
    if (typeof ctx?.effect === "function") {
      ctx.effect(registerDef, "gaip-translation: turn-tail-definition");
    } else {
      registerDef();
    }
  }
  if (!ctx?.slots || typeof ctx.slots.register !== "function") {
    return;
  }
  const DashboardPage = () => import_react6.default.createElement(TranslationDashboard, { ctx });
  const BoundToolCard = (props) => import_react6.default.createElement(TranslationToolCard, { ...props, ctx });
  const BoundTurnTail = (props) => import_react6.default.createElement(TranslationTurnTail, { ...props, ctx });
  registerIntoSlot(
    ctx,
    "main",
    () => ctx.slots.register(
      {
        name: "main",
        key: PANEL_ID
      },
      DashboardPage
    )
  );
  registerIntoSlot(
    ctx,
    "sidebar.panellist",
    () => ctx.slots.register(
      {
        name: "sidebar.panellist",
        id: PANEL_ID,
        order: 26,
        label: () => createTranslator(detectLocale(ctx))("nav.title")
      },
      TranslationNavIcon
    )
  );
  registerIntoSlot(ctx, "tool.call.toolview", function* () {
    for (const toolKey of CHAT_TOOLVIEW_KEYS) {
      yield ctx.slots.register(
        {
          name: "tool.call.toolview",
          key: toolKey
        },
        BoundToolCard
      );
    }
  });
  registerIntoSlot(
    ctx,
    "conversation.chat.turnTail",
    () => ctx.slots.register(
      {
        name: "conversation.chat.turnTail",
        id: TRANSLATION_TURN_TAIL_ID
      },
      BoundTurnTail
    )
  );
}
return module.exports;}});
