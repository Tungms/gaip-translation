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
  EN_DICT: () => EN_DICT,
  LOCALE_NAMESPACE: () => LOCALE_NAMESPACE,
  STYLE_ELEMENT_ID: () => STYLE_ELEMENT_ID,
  TRANSLATION_CSS: () => TRANSLATION_CSS,
  TranslationDashboard: () => TranslationDashboard,
  TranslationNavIcon: () => TranslationNavIcon,
  TranslationToolCard: () => TranslationToolCard,
  VI_DICT: () => VI_DICT,
  apply: () => apply,
  createTranslator: () => createTranslator,
  deleteContextProfile: () => deleteContextProfile,
  deleteLanguageRuleSet: () => deleteLanguageRuleSet,
  detectLocale: () => detectLocale,
  exportDocx: () => exportDocx,
  extractBlockFallbackText: () => extractBlockFallbackText,
  extractTranslationPayload: () => extractTranslationPayload,
  fetchAuditLog: () => fetchAuditLog,
  fetchRules: () => fetchRules,
  formatVnDate: () => formatVnDate,
  formatVnDateTime: () => formatVnDateTime,
  generateClientId: () => generateClientId,
  importGlossary: () => importGlossary,
  inject: () => inject,
  mountTranslationStyles: () => mountTranslationStyles,
  registerPluginLocales: () => registerPluginLocales,
  runTestTranslate: () => runTestTranslate,
  saveContextProfile: () => saveContextProfile,
  saveLanguageRuleSet: () => saveLanguageRuleSet,
  serializeGlossaryCsv: () => serializeGlossaryCsv,
  serializeGlossaryJson: () => serializeGlossaryJson,
  triggerDocxDownload: () => triggerDocxDownload,
  triggerTextFileDownload: () => triggerTextFileDownload,
  useTranslator: () => useTranslator
});
module.exports = __toCommonJS(index_exports);
var import_react7 = __toESM(require("react"), 1);

// src/types.ts
var import_zod = require("zod");
var PANEL_ID = "gaip-translation";
var TOOL_NAMES = {
  GET_RULES: "translation_get_rules",
  TRANSLATE_TEXT: "translation_translate_text",
  TRANSLATE_URL: "translation_translate_url",
  TRANSLATE_DOCX: "translation_translate_docx",
  EXPORT_DOCX: "translation_export_docx"
};
var GlossaryEntrySchema = import_zod.z.object({
  id: import_zod.z.string().trim().min(1),
  source: import_zod.z.string().trim().min(1),
  target: import_zod.z.string(),
  keepOriginal: import_zod.z.boolean(),
  caseSensitive: import_zod.z.boolean(),
  note: import_zod.z.string().optional()
});
var DoNotUseEntrySchema = import_zod.z.object({
  id: import_zod.z.string().trim().min(1),
  term: import_zod.z.string().trim().min(1),
  replacement: import_zod.z.string().optional(),
  note: import_zod.z.string().optional()
});
var TranslationExampleSchema = import_zod.z.object({
  id: import_zod.z.string().trim().min(1),
  source: import_zod.z.string().trim().min(1),
  target: import_zod.z.string().trim().min(1),
  note: import_zod.z.string().optional()
});
var ContextProfileSchema = import_zod.z.object({
  id: import_zod.z.string().trim().min(1),
  name: import_zod.z.string().trim().min(1),
  triggerKeywords: import_zod.z.array(import_zod.z.string().trim().min(1)),
  extraStyleGuidelines: import_zod.z.array(import_zod.z.string()),
  extraFormattingRules: import_zod.z.array(import_zod.z.string()),
  glossaryOverrides: import_zod.z.array(GlossaryEntrySchema),
  doNotUseOverrides: import_zod.z.array(DoNotUseEntrySchema),
  examples: import_zod.z.array(TranslationExampleSchema),
  updatedBy: import_zod.z.string().trim().min(1),
  updatedAt: import_zod.z.string().trim().min(1)
});
var LanguageRuleSetSchema = import_zod.z.object({
  langCode: import_zod.z.string().trim().min(2).max(16),
  displayName: import_zod.z.string().trim().min(1),
  enabled: import_zod.z.boolean(),
  styleGuidelines: import_zod.z.array(import_zod.z.string()),
  formattingRules: import_zod.z.array(import_zod.z.string()),
  doNotUse: import_zod.z.array(DoNotUseEntrySchema),
  glossary: import_zod.z.array(GlossaryEntrySchema),
  examples: import_zod.z.array(TranslationExampleSchema),
  contexts: import_zod.z.array(ContextProfileSchema),
  updatedBy: import_zod.z.string().trim().min(1),
  updatedAt: import_zod.z.string().trim().min(1)
});
var RuleAuditActionSchema = import_zod.z.enum(["create", "update", "delete", "import"]);
var RuleAuditEntrySchema = import_zod.z.object({
  id: import_zod.z.string().trim().min(1),
  timestamp: import_zod.z.string().trim().min(1),
  actorEmail: import_zod.z.string().trim().min(1),
  langCode: import_zod.z.string().trim().min(1),
  contextId: import_zod.z.string().trim().min(1).optional(),
  action: RuleAuditActionSchema,
  summary: import_zod.z.string().trim().min(1)
});

// src/client/components/TranslationDashboard.tsx
var import_react5 = require("react");

// src/client/api.ts
var API_BASE = "api/gaip-translation";
var ClientApiError = class extends Error {
  status;
  code;
  constructor(message, code = "API_ERROR", status) {
    super(message);
    this.name = "ClientApiError";
    this.code = code;
    this.status = status;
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
    throw new ClientApiError("Ph\u1EA3n h\u1ED3i t\u1EEB m\xE1y ch\u1EE7 kh\xF4ng \u0111\xFAng \u0111\u1ECBnh d\u1EA1ng JSON.", "INVALID_JSON", res.status);
  }
  if (!options.allowErrorPayload && parsed && typeof parsed === "object" && "ok" in parsed && parsed.ok === false) {
    const record = parsed;
    const msg = typeof record.error === "string" && record.error.trim() ? record.error.trim() : `M\xE1y ch\u1EE7 ph\u1EA3n h\u1ED3i l\u1ED7i HTTP ${res.status}.`;
    const code = typeof record.errorCode === "string" ? record.errorCode : "API_ERROR";
    throw new ClientApiError(msg, code, res.status);
  }
  if (!res.ok && !options.allowErrorPayload) {
    throw new ClientApiError(`M\xE1y ch\u1EE7 ph\u1EA3n h\u1ED3i l\u1ED7i HTTP ${res.status}.`, "HTTP_ERROR", res.status);
  }
  return parsed;
}
async function fetchRules(signal) {
  return requestJson("rules", { method: "GET", signal });
}
async function saveLanguageRuleSet(ruleSet, signal) {
  return requestJson("rules", {
    method: "POST",
    body: { kind: "language", ruleSet },
    signal
  });
}
async function saveContextProfile(langCode, profile, signal) {
  return requestJson("rules", {
    method: "POST",
    body: { kind: "context", langCode, profile },
    signal
  });
}
async function deleteLanguageRuleSet(langCode, signal) {
  return requestJson("rules-delete", {
    method: "POST",
    body: { kind: "language", langCode },
    signal
  });
}
async function deleteContextProfile(langCode, contextId, signal) {
  return requestJson("rules-delete", {
    method: "POST",
    body: { kind: "context", langCode, contextId },
    signal
  });
}
async function importGlossary(payload, signal) {
  return requestJson("glossary-import", {
    method: "POST",
    body: payload,
    signal,
    allowErrorPayload: true
  });
}
async function fetchAuditLog(limit = 50, signal) {
  const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
  return requestJson(`audit?limit=${safeLimit}`, {
    method: "GET",
    signal
  });
}
async function runTestTranslate(payload, signal) {
  return requestJson("test-translate", {
    method: "POST",
    body: payload,
    signal,
    allowErrorPayload: true
  });
}
async function exportDocx(payload, signal) {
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
    throw new ClientApiError(`Kh\xF4ng th\u1EC3 t\u1EA3i t\u1EC7p .docx (HTTP ${res.status}).`, "DOWNLOAD_FAILED", res.status);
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
function triggerTextFileDownload(content, fileName, mimeType) {
  if (typeof document === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    return;
  }
  const blob = new Blob([content], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = fileName;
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

// src/client/i18n.ts
var import_react = require("react");

// locale/en.json
var en_default = {
  meta: {
    title: "Translation Rules & Smart Translator",
    description: "Automatically translate text, public web URLs, public Google Docs, and .docx files with layout preservation using a two-tier Translation Rule Store on GenAI Platform."
  },
  nav: {
    title: "Translation Rules"
  },
  header: {
    title: "Translation Rule Store",
    subtitle: "Manage two-tier translation rules by target language and context profile, automatically applied across every chat on GenAI Platform.",
    backendFirestore: "Cloud Run \xB7 Firestore",
    backendLocal: "Local \xB7 Storage",
    actorLabel: "Account"
  },
  tabs: {
    languages: "Language Rules",
    glossary: "Glossary & Do-Not-Use",
    testAndAudit: "Quick Test & Audit"
  },
  rules: {
    languageList: "Target languages",
    addLanguage: "+ Add language",
    addLanguageTitle: "Add new language rule set",
    deleteLanguage: "Delete language",
    confirmDeleteLanguage: 'Delete language rule set "{name}" ({code}) along with all glossary entries and contexts?',
    langCode: "Language code (ISO)",
    langCodePlaceholder: "e.g., en, vi, ja, ko, zh, fr",
    displayName: "Display name",
    displayNamePlaceholder: "e.g., English",
    enabled: "Enabled",
    disabled: "Disabled",
    glossaryCount: "{count} terms",
    contextCount: "{count} contexts",
    tier1Title: "Tier 1 \u2014 Default language rules",
    tier1Desc: "Applied by default to all translations into this language when no specific context is chosen.",
    tier2Title: "Tier 2 \u2014 Optional context profiles",
    tier2Desc: "Inherits all Tier 1 rules and adds or overrides style, formatting, and terminology for specific document types.",
    tier2InheritNote: "Automatically inherits from Tier 1 ({lang}). Entries declared here extend or override matching source terms.",
    styleGuidelines: "Style guidelines",
    stylePlaceholder: "Enter a style guideline (e.g., Formal editorial tone, natural phrasing)...",
    addStyle: "+ Add guideline",
    formattingRules: "Formatting rules",
    formattingPlaceholder: "Enter a formatting rule (e.g., Dates in dd/MM/yyyy, preserve currency units)...",
    addFormatting: "+ Add rule",
    examples: "Sample translations",
    exampleSource: "Source text",
    exampleTarget: "Preferred translation",
    exampleNote: "Note (optional)",
    addExample: "+ Add example",
    addContext: "+ Add context",
    editContext: "Edit context profile",
    deleteContext: "Delete context",
    confirmDeleteContext: 'Delete context profile "{name}"?',
    contextName: "Context name",
    contextNamePlaceholder: "e.g., Press / PR, Marketing / Brochure, Legal, Executive Speech",
    triggerKeywords: "Context trigger keywords",
    triggerKeywordsHint: "Comma-separated (e.g., press, PR, release, brochure)",
    extraStyleGuidelines: "Additional style guidelines",
    extraFormattingRules: "Additional formatting rules",
    noContexts: "No Tier 2 context profiles yet. Add a context to tailor rules for Press/PR, Marketing, Legal, or Executive Speeches.",
    noLanguages: 'No language rule sets yet. Click "+ Add language" to get started.',
    noRuleSet: "No custom rule set configured for this language",
    updatedTrail: "Updated by {email} at {time}",
    unsavedChanges: "Unsaved changes",
    emptyListHint: "No items yet."
  },
  glossary: {
    title: "Glossary",
    doNotUseTitle: "Do-not-use terms",
    scopeLanguage: "Target language",
    scopeTier: "Rule tier",
    tier1Option: "Tier 1 \u2014 Default ({lang})",
    tier2Option: "Tier 2 \u2014 {name}",
    source: "Source term",
    sourcePlaceholder: "e.g., Sun Group",
    target: "Preferred translation",
    targetPlaceholder: "e.g., Sun Group (leave blank if keep original)",
    keepOriginal: "Keep original",
    keepOriginalShort: "Keep original",
    caseSensitive: "Case sensitive",
    caseSensitiveShort: "Case sensitive",
    note: "Note",
    notePlaceholder: "Usage context...",
    term: "Forbidden term",
    termPlaceholder: "e.g., sun conglomerate",
    replacement: "Suggested replacement",
    replacementPlaceholder: "e.g., Sun Group",
    searchPlaceholder: "Search source terms, translations, or notes...",
    filterKeepOriginal: "Keep-original terms only",
    addEntry: "+ Add term",
    addDoNotUse: "+ Add forbidden term",
    editEntry: "Edit",
    emptyGlossary: "No glossary entries match your filter.",
    emptyDoNotUse: "No forbidden terms in the selected tier.",
    importButton: "Import CSV / JSON",
    importTitle: "Import glossary from CSV / JSON",
    importFormat: "Data format",
    importMode: "Import mode",
    importFile: "Choose .csv or .json file",
    importContentLabel: "Or paste CSV / JSON content",
    importContentPlaceholder: "source,target,keepOriginal,caseSensitive,note\nSun Group,Sun Group,true,true,Brand name",
    importStats: "Imported successfully: +{added} added, {updated} updated, {skipped} skipped ({total} total).",
    importLineError: "Line {line}: {message}",
    exportCsv: "Export CSV",
    exportJson: "Export JSON",
    modeMerge: "Merge (update matching keys, add new)",
    modeReplace: "Replace (overwrite current table)",
    paginationInfo: "Showing {from}\u2013{to} of {total}",
    prevPage: "Previous",
    nextPage: "Next"
  },
  testBench: {
    title: "Quick translation test",
    subtitle: "Verify how your rules and deterministic post-check behave on sample text before using them in chat.",
    inputLabel: "Sample source text",
    inputPlaceholder: "Enter or paste sample text to test translation rules...",
    targetLanguage: "Target language",
    contextProfile: "Context profile (optional)",
    defaultContext: "Default (Tier 1 only)",
    runTest: "Run test",
    runningTest: "Translating...",
    resultTitle: "Translation result",
    matchedTermsLabel: "Matched glossary terms",
    auditTitle: "Audit log",
    auditSubtitle: "Recent 50 create, update, delete, and glossary import actions.",
    auditEmpty: "No audit entries recorded yet.",
    auditColTime: "Timestamp",
    auditColAction: "Action",
    auditColActor: "Actor",
    auditColScope: "Scope",
    auditColSummary: "Summary",
    actionCreate: "Create",
    actionUpdate: "Update",
    actionDelete: "Delete",
    actionImport: "Import"
  },
  chatCard: {
    title: "Translation result",
    preparing: "Preparing translation request...",
    translatingText: "Translating text with rule store...",
    translatingUrl: "Reading web URL & translating with rule store...",
    translatingDocx: "Processing .docx & preserving layout...",
    exportingDocxRunning: "Generating .docx file...",
    sourceText: "Text",
    sourceUrl: "Web URL",
    sourceGdocs: "Google Docs",
    sourceDocx: ".docx file",
    targetLang: "Target language",
    context: "Context",
    rulesApplied: "Rule store applied",
    noRuleSetBadge: "No custom rule set",
    glossaryApplied: "{count} glossary terms matched",
    paragraphsCount: "{count} paragraphs",
    compliancePassed: "Post-check passed",
    complianceWarnings: "{count} post-check warnings",
    issueDoNotUse: 'Forbidden term "{term}" ({count}x)',
    issueSuggestion: 'Suggested replacement: "{replacement}"',
    issueKeepOriginal: 'Missing keep-original term "{term}"',
    downloadDocx: "Download .docx",
    downloadingDocx: "Downloading...",
    exportAndDownloadDocx: "Export & Download .docx",
    exportingDocx: "Exporting .docx...",
    previewShow: "Quick preview",
    previewHide: "Hide preview",
    errorTitle: "Translation failed",
    recoveryHintTitle: "How to resolve"
  },
  actions: {
    save: "Save changes",
    saving: "Saving...",
    cancel: "Cancel",
    confirm: "Confirm",
    delete: "Delete",
    edit: "Edit",
    close: "Close",
    import: "Import",
    importing: "Importing...",
    refresh: "Refresh"
  },
  status: {
    saved: "Changes saved successfully.",
    deleted: "Deleted successfully.",
    imported: "Glossary imported successfully.",
    exported: "File exported successfully."
  },
  errors: {
    loadFailed: "Failed to load translation rules",
    saveFailed: "Failed to save changes",
    deleteFailed: "Failed to delete item",
    importFailed: "Failed to import glossary",
    auditFailed: "Failed to load audit log",
    testFailed: "Failed to run test translation",
    downloadFailed: "Failed to download .docx",
    exportFailed: "Failed to export .docx",
    requiredFields: "Please fill in all required fields.",
    duplicateLangCode: "This language code already exists."
  }
};

// locale/vi.json
var vi_default = {
  meta: {
    title: "Kho Quy t\u1EAFc & D\u1ECBch thu\u1EADt Th\xF4ng minh",
    description: "T\u1EF1 \u0111\u1ED9ng d\u1ECBch v\u0103n b\u1EA3n, \u0111\u01B0\u1EDDng d\u1EABn web, Google Docs c\xF4ng khai v\xE0 t\u1EC7p .docx gi\u1EEF nguy\xEAn \u0111\u1ECBnh d\u1EA1ng theo Kho quy t\u1EAFc 2 t\u1EA7ng (Ng\xF4n ng\u1EEF & Ng\u1EEF c\u1EA3nh) ngay tr\xEAn GenAI Platform."
  },
  nav: {
    title: "Kho quy t\u1EAFc d\u1ECBch"
  },
  header: {
    title: "Kho quy t\u1EAFc d\u1ECBch",
    subtitle: "Qu\u1EA3n tr\u1ECB quy t\u1EAFc d\u1ECBch 2 t\u1EA7ng theo Ng\xF4n ng\u1EEF & Ng\u1EEF c\u1EA3nh, \u0111\u1ED3ng b\u1ED9 t\u1EF1 \u0111\u1ED9ng trong m\u1ECDi cu\u1ED9c chat tr\xEAn GenAI Platform.",
    backendFirestore: "Cloud Run \xB7 Firestore",
    backendLocal: "C\u1EE5c b\u1ED9 \xB7 Storage",
    actorLabel: "T\xE0i kho\u1EA3n"
  },
  tabs: {
    languages: "Quy t\u1EAFc theo Ng\xF4n ng\u1EEF",
    glossary: "Glossary & T\u1EEB c\u1EA5m",
    testAndAudit: "Th\u1EED d\u1ECBch & L\u1ECBch s\u1EED"
  },
  rules: {
    languageList: "Ng\xF4n ng\u1EEF \u0111\xEDch",
    addLanguage: "+ Th\xEAm ng\xF4n ng\u1EEF",
    addLanguageTitle: "Th\xEAm b\u1ED9 quy t\u1EAFc ng\xF4n ng\u1EEF m\u1EDBi",
    deleteLanguage: "X\xF3a ng\xF4n ng\u1EEF",
    confirmDeleteLanguage: 'X\xF3a b\u1ED9 quy t\u1EAFc ng\xF4n ng\u1EEF "{name}" ({code}) c\xF9ng to\xE0n b\u1ED9 Glossary v\xE0 ng\u1EEF c\u1EA3nh?',
    langCode: "M\xE3 ng\xF4n ng\u1EEF (ISO)",
    langCodePlaceholder: "vd: en, vi, ja, ko, zh, fr",
    displayName: "T\xEAn hi\u1EC3n th\u1ECB",
    displayNamePlaceholder: "vd: Ti\u1EBFng Anh (English)",
    enabled: "\u0110ang b\u1EADt",
    disabled: "\u0110ang t\u1EAFt",
    glossaryCount: "{count} thu\u1EADt ng\u1EEF",
    contextCount: "{count} ng\u1EEF c\u1EA3nh",
    tier1Title: "T\u1EA7ng 1 \u2014 Quy t\u1EAFc m\u1EB7c \u0111\u1ECBnh theo ng\xF4n ng\u1EEF",
    tier1Desc: "\xC1p d\u1EE5ng m\u1EB7c \u0111\u1ECBnh cho m\u1ECDi y\xEAu c\u1EA7u d\u1ECBch sang ng\xF4n ng\u1EEF n\xE0y khi kh\xF4ng ch\u1EC9 \u0111\u1ECBnh ng\u1EEF c\u1EA3nh ri\xEAng.",
    tier2Title: "T\u1EA7ng 2 \u2014 H\u1ED3 s\u01A1 ng\u1EEF c\u1EA3nh t\xF9y ch\u1ECDn",
    tier2Desc: "K\u1EBF th\u1EEBa to\xE0n b\u1ED9 T\u1EA7ng 1 v\xE0 b\u1ED5 sung/ghi \u0111\xE8 v\u0103n phong, \u0111\u1ECBnh d\u1EA1ng, thu\u1EADt ng\u1EEF theo t\u1EEBng lo\u1EA1i t\xE0i li\u1EC7u.",
    tier2InheritNote: "K\u1EBF th\u1EEBa t\u1EF1 \u0111\u1ED9ng t\u1EEB T\u1EA7ng 1 ({lang}). C\xE1c m\u1EE5c khai b\xE1o \u1EDF \u0111\xE2y s\u1EBD b\u1ED5 sung ho\u1EB7c ghi \u0111\xE8 c\xF9ng thu\u1EADt ng\u1EEF g\u1ED1c.",
    styleGuidelines: "Quy t\u1EAFc v\u0103n phong",
    stylePlaceholder: "Nh\u1EADp m\u1ED9t h\u01B0\u1EDBng d\u1EABn v\u0103n phong (vd: Gi\u1ECDng v\u0103n trang tr\u1ECDng, t\u1EF1 nhi\xEAn, tr\xE1nh d\u1ECBch word-by-word)...",
    addStyle: "+ Th\xEAm h\u01B0\u1EDBng d\u1EABn",
    formattingRules: "Quy t\u1EAFc \u0111\u1ECBnh d\u1EA1ng",
    formattingPlaceholder: "Nh\u1EADp m\u1ED9t quy t\u1EAFc \u0111\u1ECBnh d\u1EA1ng (vd: Ng\xE0y th\xE1ng theo dd/MM/yyyy, \u0111\u01A1n v\u1ECB ti\u1EC1n t\u1EC7 gi\u1EEF VND)...",
    addFormatting: "+ Th\xEAm quy t\u1EAFc",
    examples: "V\xED d\u1EE5 d\u1ECBch m\u1EABu",
    exampleSource: "C\xE2u g\u1ED1c",
    exampleTarget: "B\u1EA3n d\u1ECBch chu\u1EA9n",
    exampleNote: "Ghi ch\xFA (t\xF9y ch\u1ECDn)",
    addExample: "+ Th\xEAm v\xED d\u1EE5",
    addContext: "+ Th\xEAm ng\u1EEF c\u1EA3nh",
    editContext: "Ch\u1EC9nh s\u1EEDa ng\u1EEF c\u1EA3nh",
    deleteContext: "X\xF3a ng\u1EEF c\u1EA3nh",
    confirmDeleteContext: 'X\xF3a h\u1ED3 s\u01A1 ng\u1EEF c\u1EA3nh "{name}"?',
    contextName: "T\xEAn ng\u1EEF c\u1EA3nh",
    contextNamePlaceholder: "vd: B\xE1o ch\xED / PR, Marketing / Brochure, Ph\xE1p l\xFD, Ph\xE1t bi\u1EC3u L\xE3nh \u0111\u1EA1o",
    triggerKeywords: "T\u1EEB kh\xF3a nh\u1EADn di\u1EC7n ng\u1EEF c\u1EA3nh",
    triggerKeywordsHint: "Ph\xE2n c\xE1ch b\u1EB1ng d\u1EA5u ph\u1EA9y (vd: b\xE1o ch\xED, th\xF4ng c\xE1o, PR, press release)",
    extraStyleGuidelines: "V\u0103n phong b\u1ED5 sung",
    extraFormattingRules: "\u0110\u1ECBnh d\u1EA1ng b\u1ED5 sung",
    noContexts: "Ch\u01B0a c\xF3 h\u1ED3 s\u01A1 ng\u1EEF c\u1EA3nh T\u1EA7ng 2. Th\xEAm ng\u1EEF c\u1EA3nh \u0111\u1EC3 tinh ch\u1EC9nh ri\xEAng cho B\xE1o ch\xED/PR, Marketing, Ph\xE1p l\xFD ho\u1EB7c Ph\xE1t bi\u1EC3u L\xE3nh \u0111\u1EA1o.",
    noLanguages: 'Ch\u01B0a c\xF3 b\u1ED9 quy t\u1EAFc ng\xF4n ng\u1EEF n\xE0o. Nh\u1EA5n "+ Th\xEAm ng\xF4n ng\u1EEF" \u0111\u1EC3 b\u1EAFt \u0111\u1EA7u.',
    noRuleSet: "Ch\u01B0a c\xF3 b\u1ED9 quy t\u1EAFc ri\xEAng cho ng\xF4n ng\u1EEF n\xE0y",
    updatedTrail: "C\u1EADp nh\u1EADt b\u1EDFi {email} l\xFAc {time}",
    unsavedChanges: "C\xF3 thay \u0111\u1ED5i ch\u01B0a l\u01B0u",
    emptyListHint: "Ch\u01B0a c\xF3 m\u1EE5c n\xE0o."
  },
  glossary: {
    title: "B\u1EA3ng thu\u1EADt ng\u1EEF (Glossary)",
    doNotUseTitle: "Danh s\xE1ch t\u1EEB c\u1EA5m (Do-not-use)",
    scopeLanguage: "Ng\xF4n ng\u1EEF \u0111\xEDch",
    scopeTier: "T\u1EA7ng \xE1p d\u1EE5ng",
    tier1Option: "T\u1EA7ng 1 \u2014 M\u1EB7c \u0111\u1ECBnh ({lang})",
    tier2Option: "T\u1EA7ng 2 \u2014 {name}",
    source: "Thu\u1EADt ng\u1EEF g\u1ED1c",
    sourcePlaceholder: "vd: Sun Group",
    target: "B\u1EA3n d\u1ECBch chu\u1EA9n",
    targetPlaceholder: "vd: Sun Group (\u0111\u1EC3 tr\u1ED1ng n\u1EBFu gi\u1EEF nguy\xEAn)",
    keepOriginal: "Gi\u1EEF nguy\xEAn kh\xF4ng d\u1ECBch",
    keepOriginalShort: "Gi\u1EEF nguy\xEAn",
    caseSensitive: "Ph\xE2n bi\u1EC7t hoa/th\u01B0\u1EDDng",
    caseSensitiveShort: "Hoa/th\u01B0\u1EDDng",
    note: "Ghi ch\xFA",
    notePlaceholder: "B\u1ED1i c\u1EA3nh s\u1EED d\u1EE5ng...",
    term: "T\u1EEB c\u1EA5m",
    termPlaceholder: "vd: t\u1EADp \u0111o\xE0n m\u1EB7t tr\u1EDDi",
    replacement: "G\u1EE3i \xFD thay th\u1EBF",
    replacementPlaceholder: "vd: Sun Group",
    searchPlaceholder: "T\xECm ki\u1EBFm thu\u1EADt ng\u1EEF, b\u1EA3n d\u1ECBch ho\u1EB7c ghi ch\xFA...",
    filterKeepOriginal: "Ch\u1EC9 thu\u1EADt ng\u1EEF gi\u1EEF nguy\xEAn",
    addEntry: "+ Th\xEAm thu\u1EADt ng\u1EEF",
    addDoNotUse: "+ Th\xEAm t\u1EEB c\u1EA5m",
    editEntry: "S\u1EEDa",
    emptyGlossary: "Ch\u01B0a c\xF3 thu\u1EADt ng\u1EEF n\xE0o ph\xF9 h\u1EE3p b\u1ED9 l\u1ECDc.",
    emptyDoNotUse: "Ch\u01B0a c\xF3 t\u1EEB c\u1EA5m n\xE0o \u1EDF t\u1EA7ng \u0111ang ch\u1ECDn.",
    importButton: "Nh\u1EADp CSV / JSON",
    importTitle: "Nh\u1EADp Glossary t\u1EEB CSV / JSON",
    importFormat: "\u0110\u1ECBnh d\u1EA1ng d\u1EEF li\u1EC7u",
    importMode: "Ch\u1EBF \u0111\u1ED9 nh\u1EADp",
    importFile: "Ch\u1ECDn t\u1EC7p .csv ho\u1EB7c .json",
    importContentLabel: "Ho\u1EB7c d\xE1n n\u1ED9i dung CSV / JSON",
    importContentPlaceholder: "source,target,keepOriginal,caseSensitive,note\nSun Group,Sun Group,true,true,T\xEAn th\u01B0\u01A1ng hi\u1EC7u",
    importStats: "Nh\u1EADp th\xE0nh c\xF4ng: +{added} th\xEAm m\u1EDBi, {updated} c\u1EADp nh\u1EADt, {skipped} b\u1ECF qua (t\u1ED5ng {total} m\u1EE5c).",
    importLineError: "D\xF2ng {line}: {message}",
    exportCsv: "Xu\u1EA5t CSV",
    exportJson: "Xu\u1EA5t JSON",
    modeMerge: "G\u1ED9p (Merge \u2014 c\u1EADp nh\u1EADt tr\xF9ng kh\xF3a, th\xEAm m\u1EDBi)",
    modeReplace: "Thay th\u1EBF (Replace \u2014 ghi \u0111\xE8 to\xE0n b\u1ED9 b\u1EA3ng hi\u1EC7n t\u1EA1i)",
    paginationInfo: "Hi\u1EC3n th\u1ECB {from}\u2013{to} / {total} m\u1EE5c",
    prevPage: "Trang tr\u01B0\u1EDBc",
    nextPage: "Trang sau"
  },
  testBench: {
    title: "Th\u1EED d\u1ECBch nhanh",
    subtitle: "Ki\u1EC3m ch\u1EE9ng ngay c\xE1ch Kho quy t\u1EAFc v\xE0 h\u1EADu ki\u1EC3m ho\u1EA1t \u0111\u1ED9ng tr\xEAn \u0111o\u1EA1n v\u0103n b\u1EA3n m\u1EABu tr\u01B0\u1EDBc khi d\xF9ng ngo\xE0i khung chat.",
    inputLabel: "\u0110o\u1EA1n v\u0103n b\u1EA3n m\u1EABu",
    inputPlaceholder: "Nh\u1EADp ho\u1EB7c d\xE1n \u0111o\u1EA1n v\u0103n b\u1EA3n ngu\u1ED3n c\u1EA7n ch\u1EA1y th\u1EED d\u1ECBch...",
    targetLanguage: "Ng\xF4n ng\u1EEF \u0111\xEDch",
    contextProfile: "H\u1ED3 s\u01A1 ng\u1EEF c\u1EA3nh (t\xF9y ch\u1ECDn)",
    defaultContext: "M\u1EB7c \u0111\u1ECBnh (ch\u1EC9 T\u1EA7ng 1)",
    runTest: "Ch\u1EA1y th\u1EED d\u1ECBch",
    runningTest: "\u0110ang d\u1ECBch th\u1EED...",
    resultTitle: "K\u1EBFt qu\u1EA3 b\u1EA3n d\u1ECBch",
    matchedTermsLabel: "Thu\u1EADt ng\u1EEF \u0111\xE3 kh\u1EDBp",
    auditTitle: "L\u1ECBch s\u1EED ch\u1EC9nh s\u1EEDa (Audit Log)",
    auditSubtitle: "Theo d\xF5i 50 thao t\xE1c t\u1EA1o, c\u1EADp nh\u1EADt, x\xF3a v\xE0 nh\u1EADp Glossary g\u1EA7n nh\u1EA5t.",
    auditEmpty: "Ch\u01B0a c\xF3 l\u1ECBch s\u1EED ch\u1EC9nh s\u1EEDa n\xE0o.",
    auditColTime: "Th\u1EDDi gian",
    auditColAction: "Thao t\xE1c",
    auditColActor: "Ng\u01B0\u1EDDi th\u1EF1c hi\u1EC7n",
    auditColScope: "Ph\u1EA1m vi",
    auditColSummary: "T\xF3m t\u1EAFt thay \u0111\u1ED5i",
    actionCreate: "T\u1EA1o m\u1EDBi",
    actionUpdate: "C\u1EADp nh\u1EADt",
    actionDelete: "X\xF3a",
    actionImport: "Nh\u1EADp Glossary"
  },
  chatCard: {
    title: "K\u1EBFt qu\u1EA3 d\u1ECBch thu\u1EADt",
    preparing: "\u0110ang chu\u1EA9n b\u1ECB y\xEAu c\u1EA7u d\u1ECBch...",
    translatingText: "\u0110ang d\u1ECBch v\u0103n b\u1EA3n theo Kho quy t\u1EAFc...",
    translatingUrl: "\u0110ang \u0111\u1ECDc n\u1ED9i dung link web & d\u1ECBch theo Kho quy t\u1EAFc...",
    translatingDocx: "\u0110ang x\u1EED l\xFD t\u1EC7p .docx & gi\u1EEF nguy\xEAn \u0111\u1ECBnh d\u1EA1ng...",
    exportingDocxRunning: "\u0110ang d\u1EF1ng t\u1EC7p .docx...",
    sourceText: "V\u0103n b\u1EA3n",
    sourceUrl: "Link web",
    sourceGdocs: "Google Docs",
    sourceDocx: "T\u1EC7p .docx",
    targetLang: "Ng\xF4n ng\u1EEF \u0111\xEDch",
    context: "Ng\u1EEF c\u1EA3nh",
    rulesApplied: "\u0110\xE3 \xE1p d\u1EE5ng Kho quy t\u1EAFc",
    noRuleSetBadge: "Ch\u01B0a c\xF3 quy t\u1EAFc ri\xEAng",
    glossaryApplied: "{count} m\u1EE5c Glossary kh\u1EDBp",
    paragraphsCount: "{count} \u0111o\u1EA1n",
    compliancePassed: "Tu\xE2n th\u1EE7 h\u1EADu ki\u1EC3m",
    complianceWarnings: "{count} c\u1EA3nh b\xE1o h\u1EADu ki\u1EC3m",
    issueDoNotUse: 'T\u1EEB c\u1EA5m "{term}" ({count} l\u1EA7n)',
    issueSuggestion: 'G\u1EE3i \xFD thay b\u1EB1ng: "{replacement}"',
    issueKeepOriginal: 'Thi\u1EBFu thu\u1EADt ng\u1EEF gi\u1EEF nguy\xEAn "{term}"',
    downloadDocx: "T\u1EA3i xu\u1ED1ng .docx",
    downloadingDocx: "\u0110ang t\u1EA3i t\u1EC7p...",
    exportAndDownloadDocx: "Xu\u1EA5t & T\u1EA3i .docx",
    exportingDocx: "\u0110ang xu\u1EA5t .docx...",
    previewShow: "Xem nhanh b\u1EA3n d\u1ECBch",
    previewHide: "Thu g\u1ECDn b\u1EA3n d\u1ECBch",
    errorTitle: "Kh\xF4ng th\u1EC3 ho\xE0n t\u1EA5t d\u1ECBch thu\u1EADt",
    recoveryHintTitle: "H\u01B0\u1EDBng d\u1EABn kh\u1EAFc ph\u1EE5c"
  },
  actions: {
    save: "L\u01B0u thay \u0111\u1ED5i",
    saving: "\u0110ang l\u01B0u...",
    cancel: "H\u1EE7y",
    confirm: "X\xE1c nh\u1EADn",
    delete: "X\xF3a",
    edit: "S\u1EEDa",
    close: "\u0110\xF3ng",
    import: "Nh\u1EADp d\u1EEF li\u1EC7u",
    importing: "\u0110ang nh\u1EADp...",
    refresh: "L\xE0m m\u1EDBi"
  },
  status: {
    saved: "\u0110\xE3 l\u01B0u thay \u0111\u1ED5i th\xE0nh c\xF4ng.",
    deleted: "\u0110\xE3 x\xF3a th\xE0nh c\xF4ng.",
    imported: "\u0110\xE3 nh\u1EADp b\u1EA3ng thu\u1EADt ng\u1EEF th\xE0nh c\xF4ng.",
    exported: "\u0110\xE3 xu\u1EA5t t\u1EC7p th\xE0nh c\xF4ng."
  },
  errors: {
    loadFailed: "Kh\xF4ng th\u1EC3 t\u1EA3i Kho quy t\u1EAFc d\u1ECBch",
    saveFailed: "Kh\xF4ng th\u1EC3 l\u01B0u thay \u0111\u1ED5i",
    deleteFailed: "Kh\xF4ng th\u1EC3 x\xF3a d\u1EEF li\u1EC7u",
    importFailed: "Kh\xF4ng th\u1EC3 nh\u1EADp Glossary",
    auditFailed: "Kh\xF4ng th\u1EC3 t\u1EA3i l\u1ECBch s\u1EED ch\u1EC9nh s\u1EEDa",
    testFailed: "Kh\xF4ng th\u1EC3 ch\u1EA1y th\u1EED d\u1ECBch",
    downloadFailed: "Kh\xF4ng th\u1EC3 t\u1EA3i t\u1EC7p .docx",
    exportFailed: "Kh\xF4ng th\u1EC3 xu\u1EA5t t\u1EC7p .docx",
    requiredFields: "Vui l\xF2ng nh\u1EADp \u0111\u1EA7y \u0111\u1EE7 th\xF4ng tin b\u1EAFt bu\u1ED9c.",
    duplicateLangCode: "M\xE3 ng\xF4n ng\u1EEF n\xE0y \u0111\xE3 t\u1ED3n t\u1EA1i."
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

// src/client/components/GlossaryTab.tsx
var import_react2 = require("react");

// src/client/format.ts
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
function formatVnDate(input) {
  const date = parseDateValue(input);
  if (!date) return "\u2014";
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`;
}
function formatVnDateTime(input) {
  const date = parseDateValue(input);
  if (!date) return "\u2014";
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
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
function escapeCsvCell(value) {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}
function serializeGlossaryCsv(entries) {
  const header = "source,target,keepOriginal,caseSensitive,note";
  const rows = entries.map(
    (entry) => [
      escapeCsvCell(entry.source),
      escapeCsvCell(entry.target),
      entry.keepOriginal ? "true" : "false",
      entry.caseSensitive ? "true" : "false",
      escapeCsvCell(entry.note ?? "")
    ].join(",")
  );
  return `\uFEFF${[header, ...rows].join("\n")}
`;
}
function serializeGlossaryJson(entries) {
  const clean = entries.map(({ source, target, keepOriginal, caseSensitive, note }) => ({
    source,
    target,
    keepOriginal,
    caseSensitive,
    ...note ? { note } : {}
  }));
  return `${JSON.stringify(clean, null, 2)}
`;
}
function generateClientId(prefix) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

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
function LanguagesTabSkeleton() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gaip-tr-split", "data-gaip-tr-skeleton": "languages", "aria-busy": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gaip-tr-section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 18, width: "60%" } }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 58, width: "100%" } }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 58, width: "100%" } }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 58, width: "100%" } })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 16 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gaip-tr-section", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 20, width: "42%" } }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 14, width: "68%" } }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 38, width: "100%" } }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 38, width: "100%" } }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 76, width: "100%" } })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gaip-tr-section", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 20, width: "36%" } }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gaip-tr-context-grid", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 110, width: "100%" } }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 110, width: "100%" } })
        ] })
      ] })
    ] })
  ] });
}
function GlossaryTabSkeleton() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 16 }, "data-gaip-tr-skeleton": "glossary", "aria-busy": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gaip-tr-section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", gap: 10, flexWrap: "wrap" }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 34, width: 180 } }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 34, width: 220 } }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 34, flex: "1 1 200px" } })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 38, width: "100%" } }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 38, width: "100%" } }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 38, width: "100%" } }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 38, width: "100%" } })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gaip-tr-section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 18, width: "32%" } }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 36, width: "100%" } }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 36, width: "100%" } })
    ] })
  ] });
}
function TestAndAuditTabSkeleton() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 16 }, "data-gaip-tr-skeleton": "testAndAudit", "aria-busy": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gaip-tr-section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 20, width: "28%" } }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", gap: 10, flexWrap: "wrap" }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 34, width: 200 } }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 34, width: 240 } })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 100, width: "100%" } })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gaip-tr-section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 20, width: "32%" } }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 34, width: "100%" } }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 34, width: "100%" } }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 34, width: "100%" } })
    ] })
  ] });
}

// src/client/components/GlossaryTab.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
var PAGE_SIZE = 15;
function GlossaryTab({
  languages,
  selectedLangCode,
  actorEmail,
  saving,
  t,
  onSelectLang,
  onSaveLanguage,
  onSaveContext,
  onLanguagesUpdated
}) {
  const selectedLang = languages.find((l) => l.langCode === selectedLangCode) ?? languages[0] ?? null;
  const [selectedContextId, setSelectedContextId] = (0, import_react2.useState)("");
  const [search, setSearch] = (0, import_react2.useState)("");
  const [onlyKeepOriginal, setOnlyKeepOriginal] = (0, import_react2.useState)(false);
  const [page, setPage] = (0, import_react2.useState)(1);
  const [editingGlossary, setEditingGlossary] = (0, import_react2.useState)(null);
  const [glossaryError, setGlossaryError] = (0, import_react2.useState)(null);
  const [editingDoNotUse, setEditingDoNotUse] = (0, import_react2.useState)(null);
  const [doNotUseError, setDoNotUseError] = (0, import_react2.useState)(null);
  const [importOpen, setImportOpen] = (0, import_react2.useState)(false);
  const [importFormat, setImportFormat] = (0, import_react2.useState)("csv");
  const [importMode, setImportMode] = (0, import_react2.useState)("merge");
  const [importContent, setImportContent] = (0, import_react2.useState)("");
  const [importing, setImporting] = (0, import_react2.useState)(false);
  const [importError, setImportError] = (0, import_react2.useState)(null);
  const [importLineErrors, setImportLineErrors] = (0, import_react2.useState)([]);
  (0, import_react2.useEffect)(() => {
    setSelectedContextId("");
    setPage(1);
  }, [selectedLang?.langCode]);
  (0, import_react2.useEffect)(() => {
    setPage(1);
  }, [search, onlyKeepOriginal, selectedContextId]);
  const activeContext = (0, import_react2.useMemo)(
    () => selectedLang?.contexts.find((c) => c.id === selectedContextId) ?? null,
    [selectedLang, selectedContextId]
  );
  const activeGlossary = (0, import_react2.useMemo)(() => {
    if (!selectedLang) return [];
    return activeContext ? activeContext.glossaryOverrides : selectedLang.glossary;
  }, [selectedLang, activeContext]);
  const activeDoNotUse = (0, import_react2.useMemo)(() => {
    if (!selectedLang) return [];
    return activeContext ? activeContext.doNotUseOverrides : selectedLang.doNotUse;
  }, [selectedLang, activeContext]);
  const filteredGlossary = (0, import_react2.useMemo)(() => {
    const q = search.trim().toLowerCase();
    return activeGlossary.filter((entry) => {
      if (onlyKeepOriginal && !entry.keepOriginal) return false;
      if (!q) return true;
      return entry.source.toLowerCase().includes(q) || entry.target.toLowerCase().includes(q) || (entry.note ?? "").toLowerCase().includes(q);
    });
  }, [activeGlossary, search, onlyKeepOriginal]);
  const totalPages = Math.max(1, Math.ceil(filteredGlossary.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const pageItems = filteredGlossary.slice(pageStart, pageStart + PAGE_SIZE);
  if (!selectedLang) {
    return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "gaip-tr-section", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: "gaip-tr-muted", style: { margin: 0 }, children: t("rules.noLanguages") }) });
  }
  const persistGlossaryAndDoNotUse = async (nextGlossary, nextDoNotUse) => {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (activeContext) {
      await onSaveContext(selectedLang.langCode, {
        ...activeContext,
        glossaryOverrides: nextGlossary,
        doNotUseOverrides: nextDoNotUse,
        updatedBy: actorEmail || activeContext.updatedBy,
        updatedAt: now
      });
    } else {
      await onSaveLanguage({
        ...selectedLang,
        glossary: nextGlossary,
        doNotUse: nextDoNotUse,
        updatedBy: actorEmail || selectedLang.updatedBy,
        updatedAt: now
      });
    }
  };
  const handleSaveGlossaryEntry = async (event) => {
    event.preventDefault();
    if (!editingGlossary) return;
    const source = editingGlossary.source.trim();
    if (!source) {
      setGlossaryError(t("errors.requiredFields"));
      return;
    }
    const target = editingGlossary.keepOriginal ? editingGlossary.target.trim() || source : editingGlossary.target.trim();
    const clean = {
      id: editingGlossary.id,
      source,
      target,
      keepOriginal: editingGlossary.keepOriginal,
      caseSensitive: editingGlossary.caseSensitive,
      note: editingGlossary.note?.trim() || void 0
    };
    const exists = activeGlossary.some((item) => item.id === clean.id);
    const nextGlossary = exists ? activeGlossary.map((item) => item.id === clean.id ? clean : item) : [...activeGlossary, clean];
    await persistGlossaryAndDoNotUse(nextGlossary, activeDoNotUse);
    setEditingGlossary(null);
  };
  const handleDeleteGlossaryEntry = async (id) => {
    const nextGlossary = activeGlossary.filter((item) => item.id !== id);
    await persistGlossaryAndDoNotUse(nextGlossary, activeDoNotUse);
  };
  const handleSaveDoNotUseEntry = async (event) => {
    event.preventDefault();
    if (!editingDoNotUse) return;
    const term = editingDoNotUse.term.trim();
    if (!term) {
      setDoNotUseError(t("errors.requiredFields"));
      return;
    }
    const clean = {
      id: editingDoNotUse.id,
      term,
      replacement: editingDoNotUse.replacement?.trim() || void 0,
      note: editingDoNotUse.note?.trim() || void 0
    };
    const exists = activeDoNotUse.some((item) => item.id === clean.id);
    const nextDoNotUse = exists ? activeDoNotUse.map((item) => item.id === clean.id ? clean : item) : [...activeDoNotUse, clean];
    await persistGlossaryAndDoNotUse(activeGlossary, nextDoNotUse);
    setEditingDoNotUse(null);
  };
  const handleDeleteDoNotUseEntry = async (id) => {
    const nextDoNotUse = activeDoNotUse.filter((item) => item.id !== id);
    await persistGlossaryAndDoNotUse(activeGlossary, nextDoNotUse);
  };
  const handleExportCsv = () => {
    const scopeSuffix = activeContext ? `${selectedLang.langCode}-${activeContext.id}` : selectedLang.langCode;
    triggerTextFileDownload(
      serializeGlossaryCsv(activeGlossary),
      `glossary-${scopeSuffix}.csv`,
      "text/csv;charset=utf-8"
    );
  };
  const handleExportJson = () => {
    const scopeSuffix = activeContext ? `${selectedLang.langCode}-${activeContext.id}` : selectedLang.langCode;
    triggerTextFileDownload(
      serializeGlossaryJson(activeGlossary),
      `glossary-${scopeSuffix}.json`,
      "application/json;charset=utf-8"
    );
  };
  const handleImportFileChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.name.toLowerCase().endsWith(".json")) {
      setImportFormat("json");
    } else if (file.name.toLowerCase().endsWith(".csv")) {
      setImportFormat("csv");
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImportContent(reader.result);
      }
    };
    reader.readAsText(file);
  };
  const handleSubmitImport = async (event) => {
    event.preventDefault();
    if (!importContent.trim()) {
      setImportError(t("errors.requiredFields"));
      return;
    }
    setImporting(true);
    setImportError(null);
    setImportLineErrors([]);
    try {
      const res = await importGlossary({
        langCode: selectedLang.langCode,
        contextId: activeContext?.id || void 0,
        format: importFormat,
        mode: importMode,
        content: importContent
      });
      if (!res.ok) {
        setImportError(res.error || t("errors.importFailed"));
        setImportLineErrors(res.errors ?? []);
        return;
      }
      const notice = t("glossary.importStats", {
        added: res.stats.added,
        updated: res.stats.updated,
        skipped: res.stats.skipped,
        total: res.stats.total
      });
      onLanguagesUpdated(res.languages, notice);
      setImportOpen(false);
      setImportContent("");
    } catch (err) {
      setImportError(err instanceof Error ? err.message : t("errors.importFailed"));
    } finally {
      setImporting(false);
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 16 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "gaip-tr-section", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gaip-tr-toolbar", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gaip-tr-toolbar-group", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "gaip-tr-label", style: { minWidth: 180 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("glossary.scopeLanguage") }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "select",
            {
              className: "gaip-tr-select",
              value: selectedLang.langCode,
              onChange: (e) => onSelectLang(e.target.value),
              children: languages.map((lang) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: lang.langCode, children: `${lang.displayName} (${lang.langCode})` }, lang.langCode))
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "gaip-tr-label", style: { minWidth: 230 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("glossary.scopeTier") }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
            "select",
            {
              className: "gaip-tr-select",
              value: selectedContextId,
              onChange: (e) => setSelectedContextId(e.target.value),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "", children: t("glossary.tier1Option", { lang: selectedLang.displayName }) }),
                selectedLang.contexts.map((ctx) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: ctx.id, children: t("glossary.tier2Option", { name: ctx.name }) }, ctx.id))
              ]
            }
          )
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { display: "flex", gap: 8, flexWrap: "wrap" }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "gaip-tr-btn gaip-tr-btn-sm", onClick: handleExportCsv, children: t("glossary.exportCsv") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "gaip-tr-btn gaip-tr-btn-sm", onClick: handleExportJson, children: t("glossary.exportJson") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "button",
          {
            type: "button",
            className: "gaip-tr-btn gaip-tr-btn-primary gaip-tr-btn-sm",
            onClick: () => {
              setImportError(null);
              setImportLineErrors([]);
              setImportOpen(true);
            },
            children: t("glossary.importButton")
          }
        )
      ] })
    ] }) }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gaip-tr-section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gaip-tr-section-header", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h2", { className: "gaip-tr-section-title", children: t("glossary.title") }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "gaip-tr-badge", children: activeGlossary.length })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "button",
          {
            type: "button",
            className: "gaip-tr-btn gaip-tr-btn-primary gaip-tr-btn-sm",
            onClick: () => {
              setGlossaryError(null);
              setEditingGlossary({
                id: generateClientId("gl"),
                source: "",
                target: "",
                keepOriginal: false,
                caseSensitive: false,
                note: ""
              });
            },
            children: t("glossary.addEntry")
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gaip-tr-toolbar", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { style: { flex: "1 1 240px", maxWidth: 420 }, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "input",
          {
            type: "search",
            className: "gaip-tr-input",
            value: search,
            placeholder: t("glossary.searchPlaceholder"),
            onChange: (e) => setSearch(e.target.value)
          }
        ) }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "gaip-tr-checkbox", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "input",
            {
              type: "checkbox",
              checked: onlyKeepOriginal,
              onChange: (e) => setOnlyKeepOriginal(e.target.checked)
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("glossary.filterKeepOriginal") })
        ] })
      ] }),
      filteredGlossary.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: "gaip-tr-muted", style: { margin: 0 }, children: t("glossary.emptyGlossary") }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "gaip-tr-table-wrap", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("table", { className: "gaip-tr-table", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("tr", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("th", { children: t("glossary.source") }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("th", { children: t("glossary.target") }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("th", { children: t("glossary.keepOriginalShort") }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("th", { children: t("glossary.caseSensitiveShort") }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("th", { children: t("glossary.note") }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("th", { style: { width: 120 } })
          ] }) }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("tbody", { children: pageItems.map((entry) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("tr", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: entry.source }) }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("td", { children: entry.target || "\u2014" }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("td", { children: entry.keepOriginal ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-accent", children: t("glossary.keepOriginalShort") }) : "\u2014" }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("td", { children: entry.caseSensitive ? "Aa" : "\u2014" }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("td", { className: "gaip-tr-muted", children: entry.note || "\u2014" }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { display: "flex", gap: 6, justifyContent: "flex-end" }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                "button",
                {
                  type: "button",
                  className: "gaip-tr-btn gaip-tr-btn-sm",
                  onClick: () => {
                    setGlossaryError(null);
                    setEditingGlossary({ ...entry });
                  },
                  children: t("glossary.editEntry")
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                "button",
                {
                  type: "button",
                  className: "gaip-tr-btn gaip-tr-btn-danger gaip-tr-btn-sm",
                  disabled: saving,
                  onClick: () => {
                    void handleDeleteGlossaryEntry(entry.id);
                  },
                  children: t("actions.delete")
                }
              )
            ] }) })
          ] }, entry.id)) })
        ] }) }),
        filteredGlossary.length > PAGE_SIZE ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gaip-tr-pagination", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("glossary.paginationInfo", {
            from: pageStart + 1,
            to: Math.min(pageStart + PAGE_SIZE, filteredGlossary.length),
            total: filteredGlossary.length
          }) }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { display: "flex", gap: 6 }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
              "button",
              {
                type: "button",
                className: "gaip-tr-btn gaip-tr-btn-sm",
                disabled: safePage <= 1,
                onClick: () => setPage((p) => Math.max(1, p - 1)),
                children: t("glossary.prevPage")
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
              "button",
              {
                type: "button",
                className: "gaip-tr-btn gaip-tr-btn-sm",
                disabled: safePage >= totalPages,
                onClick: () => setPage((p) => Math.min(totalPages, p + 1)),
                children: t("glossary.nextPage")
              }
            )
          ] })
        ] }) : null
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gaip-tr-section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gaip-tr-section-header", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h2", { className: "gaip-tr-section-title", children: t("glossary.doNotUseTitle") }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-warn", children: activeDoNotUse.length })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "button",
          {
            type: "button",
            className: "gaip-tr-btn gaip-tr-btn-sm",
            onClick: () => {
              setDoNotUseError(null);
              setEditingDoNotUse({
                id: generateClientId("dnu"),
                term: "",
                replacement: "",
                note: ""
              });
            },
            children: t("glossary.addDoNotUse")
          }
        )
      ] }),
      activeDoNotUse.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: "gaip-tr-muted", style: { margin: 0 }, children: t("glossary.emptyDoNotUse") }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "gaip-tr-table-wrap", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("table", { className: "gaip-tr-table", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("tr", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("th", { children: t("glossary.term") }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("th", { children: t("glossary.replacement") }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("th", { children: t("glossary.note") }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("th", { style: { width: 120 } })
        ] }) }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("tbody", { children: activeDoNotUse.map((item) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("tr", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-danger", children: item.term }) }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("td", { children: item.replacement || "\u2014" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("td", { className: "gaip-tr-muted", children: item.note || "\u2014" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { display: "flex", gap: 6, justifyContent: "flex-end" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
              "button",
              {
                type: "button",
                className: "gaip-tr-btn gaip-tr-btn-sm",
                onClick: () => {
                  setDoNotUseError(null);
                  setEditingDoNotUse({ ...item });
                },
                children: t("glossary.editEntry")
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
              "button",
              {
                type: "button",
                className: "gaip-tr-btn gaip-tr-btn-danger gaip-tr-btn-sm",
                disabled: saving,
                onClick: () => {
                  void handleDeleteDoNotUseEntry(item.id);
                },
                children: t("actions.delete")
              }
            )
          ] }) })
        ] }, item.id)) })
      ] }) })
    ] }),
    editingGlossary ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "gaip-tr-modal-backdrop", role: "dialog", "aria-modal": "true", "aria-label": t("glossary.title"), children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("form", { className: "gaip-tr-modal", onSubmit: (e) => {
      void handleSaveGlossaryEntry(e);
    }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gaip-tr-modal-header", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h3", { className: "gaip-tr-modal-title", children: t("glossary.title") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "button",
          {
            type: "button",
            className: "gaip-tr-btn gaip-tr-btn-ghost gaip-tr-btn-sm",
            onClick: () => setEditingGlossary(null),
            children: t("actions.close")
          }
        )
      ] }),
      glossaryError ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "gaip-tr-banner gaip-tr-banner-danger", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: glossaryError }) }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "gaip-tr-label", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("glossary.source") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "input",
          {
            type: "text",
            className: "gaip-tr-input",
            value: editingGlossary.source,
            placeholder: t("glossary.sourcePlaceholder"),
            onChange: (e) => setEditingGlossary({ ...editingGlossary, source: e.target.value }),
            required: true
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "gaip-tr-label", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("glossary.target") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "input",
          {
            type: "text",
            className: "gaip-tr-input",
            value: editingGlossary.target,
            placeholder: t("glossary.targetPlaceholder"),
            onChange: (e) => setEditingGlossary({ ...editingGlossary, target: e.target.value })
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { display: "flex", gap: 16, flexWrap: "wrap" }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "gaip-tr-checkbox", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "input",
            {
              type: "checkbox",
              checked: editingGlossary.keepOriginal,
              onChange: (e) => setEditingGlossary({ ...editingGlossary, keepOriginal: e.target.checked })
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("glossary.keepOriginal") })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "gaip-tr-checkbox", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "input",
            {
              type: "checkbox",
              checked: editingGlossary.caseSensitive,
              onChange: (e) => setEditingGlossary({ ...editingGlossary, caseSensitive: e.target.checked })
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("glossary.caseSensitive") })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "gaip-tr-label", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("glossary.note") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "input",
          {
            type: "text",
            className: "gaip-tr-input",
            value: editingGlossary.note ?? "",
            placeholder: t("glossary.notePlaceholder"),
            onChange: (e) => setEditingGlossary({ ...editingGlossary, note: e.target.value })
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gaip-tr-modal-footer", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "gaip-tr-btn", onClick: () => setEditingGlossary(null), children: t("actions.cancel") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("button", { type: "submit", className: "gaip-tr-btn gaip-tr-btn-primary", disabled: saving, children: [
          saving ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(SpinnerIcon, {}) : null,
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("actions.save") })
        ] })
      ] })
    ] }) }) : null,
    editingDoNotUse ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "gaip-tr-modal-backdrop", role: "dialog", "aria-modal": "true", "aria-label": t("glossary.doNotUseTitle"), children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("form", { className: "gaip-tr-modal", onSubmit: (e) => {
      void handleSaveDoNotUseEntry(e);
    }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gaip-tr-modal-header", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h3", { className: "gaip-tr-modal-title", children: t("glossary.doNotUseTitle") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "button",
          {
            type: "button",
            className: "gaip-tr-btn gaip-tr-btn-ghost gaip-tr-btn-sm",
            onClick: () => setEditingDoNotUse(null),
            children: t("actions.close")
          }
        )
      ] }),
      doNotUseError ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "gaip-tr-banner gaip-tr-banner-danger", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: doNotUseError }) }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "gaip-tr-label", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("glossary.term") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "input",
          {
            type: "text",
            className: "gaip-tr-input",
            value: editingDoNotUse.term,
            placeholder: t("glossary.termPlaceholder"),
            onChange: (e) => setEditingDoNotUse({ ...editingDoNotUse, term: e.target.value }),
            required: true
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "gaip-tr-label", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("glossary.replacement") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "input",
          {
            type: "text",
            className: "gaip-tr-input",
            value: editingDoNotUse.replacement ?? "",
            placeholder: t("glossary.replacementPlaceholder"),
            onChange: (e) => setEditingDoNotUse({ ...editingDoNotUse, replacement: e.target.value })
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "gaip-tr-label", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("glossary.note") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "input",
          {
            type: "text",
            className: "gaip-tr-input",
            value: editingDoNotUse.note ?? "",
            placeholder: t("glossary.notePlaceholder"),
            onChange: (e) => setEditingDoNotUse({ ...editingDoNotUse, note: e.target.value })
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gaip-tr-modal-footer", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "gaip-tr-btn", onClick: () => setEditingDoNotUse(null), children: t("actions.cancel") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("button", { type: "submit", className: "gaip-tr-btn gaip-tr-btn-primary", disabled: saving, children: [
          saving ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(SpinnerIcon, {}) : null,
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("actions.save") })
        ] })
      ] })
    ] }) }) : null,
    importOpen ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "gaip-tr-modal-backdrop", role: "dialog", "aria-modal": "true", "aria-label": t("glossary.importTitle"), children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("form", { className: "gaip-tr-modal", onSubmit: (e) => {
      void handleSubmitImport(e);
    }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gaip-tr-modal-header", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h3", { className: "gaip-tr-modal-title", children: t("glossary.importTitle") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "button",
          {
            type: "button",
            className: "gaip-tr-btn gaip-tr-btn-ghost gaip-tr-btn-sm",
            onClick: () => setImportOpen(false),
            children: t("actions.close")
          }
        )
      ] }),
      importError ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gaip-tr-banner gaip-tr-banner-danger", style: { flexDirection: "column", alignItems: "flex-start" }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: importError }),
        importLineErrors.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("ul", { style: { margin: "4px 0 0", paddingLeft: 18 }, children: importLineErrors.slice(0, 10).map((item, idx) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("li", { children: t("glossary.importLineError", { line: item.line, message: item.message }) }, `err-${idx}`)) }) : null
      ] }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "gaip-tr-label", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("glossary.importFormat") }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
            "select",
            {
              className: "gaip-tr-select",
              value: importFormat,
              onChange: (e) => setImportFormat(e.target.value),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "csv", children: "CSV" }),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "json", children: "JSON" })
              ]
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "gaip-tr-label", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("glossary.importFile") }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "input",
            {
              type: "file",
              accept: ".csv,.json,text/csv,application/json",
              className: "gaip-tr-input",
              onChange: handleImportFileChange
            }
          )
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 6 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "gaip-tr-muted", style: { fontWeight: 550 }, children: t("glossary.importMode") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "gaip-tr-checkbox", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "input",
            {
              type: "radio",
              name: "gaip-tr-import-mode",
              checked: importMode === "merge",
              onChange: () => setImportMode("merge")
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("glossary.modeMerge") })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "gaip-tr-checkbox", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "input",
            {
              type: "radio",
              name: "gaip-tr-import-mode",
              checked: importMode === "replace",
              onChange: () => setImportMode("replace")
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("glossary.modeReplace") })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "gaip-tr-label", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("glossary.importContentLabel") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "textarea",
          {
            className: "gaip-tr-textarea",
            rows: 6,
            value: importContent,
            placeholder: t("glossary.importContentPlaceholder"),
            onChange: (e) => setImportContent(e.target.value)
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gaip-tr-modal-footer", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "gaip-tr-btn", onClick: () => setImportOpen(false), children: t("actions.cancel") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("button", { type: "submit", className: "gaip-tr-btn gaip-tr-btn-primary", disabled: importing, children: [
          importing ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(SpinnerIcon, {}) : null,
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: importing ? t("actions.importing") : t("actions.import") })
        ] })
      ] })
    ] }) }) : null
  ] });
}

// src/client/components/LanguagesTab.tsx
var import_react3 = require("react");
var import_jsx_runtime3 = require("react/jsx-runtime");
function LanguagesTab({
  languages,
  selectedLangCode,
  actorEmail,
  saving,
  t,
  onSelectLang,
  onOpenAddLanguage,
  onSaveLanguage,
  onDeleteLanguage,
  onSaveContext,
  onDeleteContext
}) {
  const selectedLang = languages.find((l) => l.langCode === selectedLangCode) ?? languages[0] ?? null;
  const [styleGuidelines, setStyleGuidelines] = (0, import_react3.useState)([]);
  const [formattingRules, setFormattingRules] = (0, import_react3.useState)([]);
  const [examples, setExamples] = (0, import_react3.useState)([]);
  const [dirty, setDirty] = (0, import_react3.useState)(false);
  const [confirmDeleteLang, setConfirmDeleteLang] = (0, import_react3.useState)(false);
  const [contextModal, setContextModal] = (0, import_react3.useState)(null);
  const [contextFormError, setContextFormError] = (0, import_react3.useState)(null);
  const [confirmDeleteContextId, setConfirmDeleteContextId] = (0, import_react3.useState)(null);
  (0, import_react3.useEffect)(() => {
    if (!selectedLang) {
      setStyleGuidelines([]);
      setFormattingRules([]);
      setExamples([]);
      setDirty(false);
      return;
    }
    setStyleGuidelines([...selectedLang.styleGuidelines]);
    setFormattingRules([...selectedLang.formattingRules]);
    setExamples(selectedLang.examples.map((ex) => ({ ...ex })));
    setDirty(false);
    setConfirmDeleteLang(false);
  }, [selectedLang?.langCode, selectedLang?.updatedAt]);
  if (languages.length === 0 || !selectedLang) {
    return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gaip-tr-muted", style: { margin: 0 }, children: t("rules.noLanguages") }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
        "button",
        {
          type: "button",
          className: "gaip-tr-btn gaip-tr-btn-primary",
          onClick: onOpenAddLanguage,
          children: t("rules.addLanguage")
        }
      ) })
    ] });
  }
  const handleToggleEnabled = async (lang, event) => {
    event.stopPropagation();
    await onSaveLanguage({
      ...lang,
      enabled: !lang.enabled,
      updatedBy: actorEmail || lang.updatedBy,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    });
  };
  const handleSaveTier1 = async () => {
    const cleanStyles = styleGuidelines.map((s) => s.trim()).filter(Boolean);
    const cleanFormatting = formattingRules.map((s) => s.trim()).filter(Boolean);
    const cleanExamples = examples.map((ex) => ({
      ...ex,
      source: ex.source.trim(),
      target: ex.target.trim(),
      note: ex.note?.trim() || void 0
    })).filter((ex) => ex.source.length > 0 && ex.target.length > 0);
    await onSaveLanguage({
      ...selectedLang,
      styleGuidelines: cleanStyles,
      formattingRules: cleanFormatting,
      examples: cleanExamples,
      updatedBy: actorEmail || selectedLang.updatedBy,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    });
    setDirty(false);
  };
  const openNewContextModal = () => {
    setContextFormError(null);
    setContextModal({
      id: generateClientId("ctx"),
      name: "",
      triggerKeywordsText: "",
      extraStyleGuidelines: [""],
      extraFormattingRules: []
    });
  };
  const openEditContextModal = (profile) => {
    setContextFormError(null);
    setContextModal({
      id: profile.id,
      name: profile.name,
      triggerKeywordsText: profile.triggerKeywords.join(", "),
      extraStyleGuidelines: profile.extraStyleGuidelines.length > 0 ? [...profile.extraStyleGuidelines] : [""],
      extraFormattingRules: [...profile.extraFormattingRules],
      existing: profile
    });
  };
  const handleSaveContextModal = async (event) => {
    event.preventDefault();
    if (!contextModal) return;
    const name = contextModal.name.trim();
    if (!name) {
      setContextFormError(t("errors.requiredFields"));
      return;
    }
    const keywords = contextModal.triggerKeywordsText.split(",").map((k) => k.trim()).filter(Boolean);
    const profile = {
      id: contextModal.id,
      name,
      triggerKeywords: keywords,
      extraStyleGuidelines: contextModal.extraStyleGuidelines.map((s) => s.trim()).filter(Boolean),
      extraFormattingRules: contextModal.extraFormattingRules.map((s) => s.trim()).filter(Boolean),
      glossaryOverrides: contextModal.existing?.glossaryOverrides ?? [],
      doNotUseOverrides: contextModal.existing?.doNotUseOverrides ?? [],
      examples: contextModal.existing?.examples ?? [],
      updatedBy: actorEmail || "local-user",
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    await onSaveContext(selectedLang.langCode, profile);
    setContextModal(null);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-split", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-section-header", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h2", { className: "gaip-tr-section-title", children: t("rules.languageList") }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
          "button",
          {
            type: "button",
            className: "gaip-tr-btn gaip-tr-btn-sm",
            onClick: onOpenAddLanguage,
            children: t("rules.addLanguage")
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gaip-tr-lang-list", role: "listbox", "aria-label": t("rules.languageList"), children: languages.map((lang) => {
        const isSelected = lang.langCode === selectedLang.langCode;
        return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
          "div",
          {
            role: "option",
            "aria-selected": isSelected,
            tabIndex: 0,
            className: "gaip-tr-lang-item",
            "data-selected": isSelected,
            onClick: () => onSelectLang(lang.langCode),
            onKeyDown: (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelectLang(lang.langCode);
              }
            },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-lang-item-top", children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 6, minWidth: 0 }, children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-accent", children: lang.langCode }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: lang.displayName })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                  "button",
                  {
                    type: "button",
                    role: "switch",
                    "aria-checked": lang.enabled,
                    "aria-label": lang.enabled ? t("rules.enabled") : t("rules.disabled"),
                    className: "gaip-tr-switch",
                    "data-checked": lang.enabled,
                    disabled: saving,
                    onClick: (e) => {
                      void handleToggleEnabled(lang, e);
                    },
                    children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gaip-tr-switch-thumb" })
                  }
                )
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-lang-meta", children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("rules.glossaryCount", { count: lang.glossary.length }) }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\xB7" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("rules.contextCount", { count: lang.contexts.length }) }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\xB7" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: lang.enabled ? t("rules.enabled") : t("rules.disabled") })
              ] })
            ]
          },
          lang.langCode
        );
      }) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-section", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-section-header", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h2", { className: "gaip-tr-section-title", children: t("rules.tier1Title") }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gaip-tr-badge gaip-tr-badge-accent", children: [
                selectedLang.displayName,
                " (",
                selectedLang.langCode,
                ")"
              ] }),
              dirty ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-warn", children: t("rules.unsavedChanges") }) : null
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gaip-tr-section-desc", children: t("rules.tier1Desc") }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gaip-tr-muted", style: { margin: "4px 0 0" }, children: t("rules.updatedTrail", {
              email: selectedLang.updatedBy,
              time: formatVnDateTime(selectedLang.updatedAt)
            }) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { style: { display: "flex", gap: 8, flexWrap: "wrap" }, children: [
            confirmDeleteLang ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                "button",
                {
                  type: "button",
                  className: "gaip-tr-btn gaip-tr-btn-danger gaip-tr-btn-sm",
                  disabled: saving,
                  onClick: () => {
                    void onDeleteLanguage(selectedLang.langCode);
                    setConfirmDeleteLang(false);
                  },
                  children: t("actions.confirm")
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                "button",
                {
                  type: "button",
                  className: "gaip-tr-btn gaip-tr-btn-sm",
                  onClick: () => setConfirmDeleteLang(false),
                  children: t("actions.cancel")
                }
              )
            ] }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "button",
              {
                type: "button",
                className: "gaip-tr-btn gaip-tr-btn-danger gaip-tr-btn-sm",
                disabled: saving,
                onClick: () => setConfirmDeleteLang(true),
                children: t("rules.deleteLanguage")
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
              "button",
              {
                type: "button",
                className: "gaip-tr-btn gaip-tr-btn-primary",
                disabled: saving,
                onClick: () => {
                  void handleSaveTier1();
                },
                children: [
                  saving ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SpinnerIcon, {}) : null,
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: saving ? t("actions.saving") : t("actions.save") })
                ]
              }
            )
          ] })
        ] }),
        confirmDeleteLang ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gaip-tr-banner gaip-tr-banner-danger", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("rules.confirmDeleteLanguage", {
          name: selectedLang.displayName,
          code: selectedLang.langCode
        }) }) }) : null,
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-list-stack", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-section-header", style: { alignItems: "center" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { style: { fontSize: 13 }, children: t("rules.styleGuidelines") }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "button",
              {
                type: "button",
                className: "gaip-tr-btn gaip-tr-btn-sm",
                onClick: () => {
                  setStyleGuidelines((prev) => [...prev, ""]);
                  setDirty(true);
                },
                children: t("rules.addStyle")
              }
            )
          ] }),
          styleGuidelines.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gaip-tr-muted", children: t("rules.emptyListHint") }) : styleGuidelines.map((item, idx) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-inline-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "input",
              {
                type: "text",
                className: "gaip-tr-input",
                value: item,
                placeholder: t("rules.stylePlaceholder"),
                onChange: (e) => {
                  const next = [...styleGuidelines];
                  next[idx] = e.target.value;
                  setStyleGuidelines(next);
                  setDirty(true);
                }
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "button",
              {
                type: "button",
                className: "gaip-tr-btn gaip-tr-btn-sm",
                onClick: () => {
                  setStyleGuidelines((prev) => prev.filter((_, i) => i !== idx));
                  setDirty(true);
                },
                children: t("actions.delete")
              }
            )
          ] }, `style-${idx}`))
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-list-stack", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-section-header", style: { alignItems: "center" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { style: { fontSize: 13 }, children: t("rules.formattingRules") }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "button",
              {
                type: "button",
                className: "gaip-tr-btn gaip-tr-btn-sm",
                onClick: () => {
                  setFormattingRules((prev) => [...prev, ""]);
                  setDirty(true);
                },
                children: t("rules.addFormatting")
              }
            )
          ] }),
          formattingRules.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gaip-tr-muted", children: t("rules.emptyListHint") }) : formattingRules.map((item, idx) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-inline-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "input",
              {
                type: "text",
                className: "gaip-tr-input",
                value: item,
                placeholder: t("rules.formattingPlaceholder"),
                onChange: (e) => {
                  const next = [...formattingRules];
                  next[idx] = e.target.value;
                  setFormattingRules(next);
                  setDirty(true);
                }
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "button",
              {
                type: "button",
                className: "gaip-tr-btn gaip-tr-btn-sm",
                onClick: () => {
                  setFormattingRules((prev) => prev.filter((_, i) => i !== idx));
                  setDirty(true);
                },
                children: t("actions.delete")
              }
            )
          ] }, `fmt-${idx}`))
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-list-stack", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-section-header", style: { alignItems: "center" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { style: { fontSize: 13 }, children: t("rules.examples") }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "button",
              {
                type: "button",
                className: "gaip-tr-btn gaip-tr-btn-sm",
                onClick: () => {
                  setExamples((prev) => [
                    ...prev,
                    { id: generateClientId("ex"), source: "", target: "", note: "" }
                  ]);
                  setDirty(true);
                },
                children: t("rules.addExample")
              }
            )
          ] }),
          examples.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gaip-tr-muted", children: t("rules.emptyListHint") }) : examples.map((ex, idx) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-example-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "input",
              {
                type: "text",
                className: "gaip-tr-input",
                value: ex.source,
                placeholder: t("rules.exampleSource"),
                onChange: (e) => {
                  const next = [...examples];
                  next[idx] = { ...ex, source: e.target.value };
                  setExamples(next);
                  setDirty(true);
                }
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "input",
              {
                type: "text",
                className: "gaip-tr-input",
                value: ex.target,
                placeholder: t("rules.exampleTarget"),
                onChange: (e) => {
                  const next = [...examples];
                  next[idx] = { ...ex, target: e.target.value };
                  setExamples(next);
                  setDirty(true);
                }
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "input",
              {
                type: "text",
                className: "gaip-tr-input",
                value: ex.note ?? "",
                placeholder: t("rules.exampleNote"),
                onChange: (e) => {
                  const next = [...examples];
                  next[idx] = { ...ex, note: e.target.value };
                  setExamples(next);
                  setDirty(true);
                }
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "button",
              {
                type: "button",
                className: "gaip-tr-btn gaip-tr-btn-sm",
                onClick: () => {
                  setExamples((prev) => prev.filter((_, i) => i !== idx));
                  setDirty(true);
                },
                children: t("actions.delete")
              }
            )
          ] }, ex.id || `ex-${idx}`))
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-section", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-section-header", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h2", { className: "gaip-tr-section-title", children: t("rules.tier2Title") }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gaip-tr-section-desc", children: t("rules.tier2Desc") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
            "button",
            {
              type: "button",
              className: "gaip-tr-btn gaip-tr-btn-sm",
              onClick: openNewContextModal,
              children: t("rules.addContext")
            }
          )
        ] }),
        selectedLang.contexts.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gaip-tr-muted", style: { margin: 0 }, children: t("rules.noContexts") }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gaip-tr-context-grid", children: selectedLang.contexts.map((profile) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-context-card", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-section-header", style: { alignItems: "center" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: profile.name }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { style: { display: "flex", gap: 6 }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                "button",
                {
                  type: "button",
                  className: "gaip-tr-btn gaip-tr-btn-sm",
                  onClick: () => openEditContextModal(profile),
                  children: t("actions.edit")
                }
              ),
              confirmDeleteContextId === profile.id ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                "button",
                {
                  type: "button",
                  className: "gaip-tr-btn gaip-tr-btn-danger gaip-tr-btn-sm",
                  disabled: saving,
                  onClick: () => {
                    void onDeleteContext(selectedLang.langCode, profile.id);
                    setConfirmDeleteContextId(null);
                  },
                  children: t("actions.confirm")
                }
              ) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                "button",
                {
                  type: "button",
                  className: "gaip-tr-btn gaip-tr-btn-danger gaip-tr-btn-sm",
                  onClick: () => setConfirmDeleteContextId(profile.id),
                  children: t("actions.delete")
                }
              )
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gaip-tr-muted", style: { margin: 0 }, children: t("rules.tier2InheritNote", { lang: selectedLang.displayName }) }),
          profile.triggerKeywords.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { style: { display: "flex", gap: 5, flexWrap: "wrap" }, children: profile.triggerKeywords.map((kw) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gaip-tr-badge", children: kw }, kw)) }) : null,
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-lang-meta", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("rules.glossaryCount", { count: profile.glossaryOverrides.length }) }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\xB7" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("rules.updatedTrail", {
              email: profile.updatedBy,
              time: formatVnDateTime(profile.updatedAt)
            }) })
          ] })
        ] }, profile.id)) })
      ] })
    ] }),
    contextModal ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
      "div",
      {
        className: "gaip-tr-modal-backdrop",
        role: "dialog",
        "aria-modal": "true",
        "aria-label": contextModal.existing ? t("rules.editContext") : t("rules.addContext"),
        children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("form", { className: "gaip-tr-modal", onSubmit: (e) => {
          void handleSaveContextModal(e);
        }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-modal-header", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h3", { className: "gaip-tr-modal-title", children: contextModal.existing ? t("rules.editContext") : t("rules.addContext") }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "button",
              {
                type: "button",
                className: "gaip-tr-btn gaip-tr-btn-ghost gaip-tr-btn-sm",
                onClick: () => setContextModal(null),
                children: t("actions.close")
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gaip-tr-banner gaip-tr-banner-info", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("rules.tier2InheritNote", { lang: selectedLang.displayName }) }) }),
          contextFormError ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gaip-tr-banner gaip-tr-banner-danger", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: contextFormError }) }) : null,
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gaip-tr-label", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("rules.contextName") }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "input",
              {
                type: "text",
                className: "gaip-tr-input",
                value: contextModal.name,
                placeholder: t("rules.contextNamePlaceholder"),
                onChange: (e) => setContextModal({ ...contextModal, name: e.target.value }),
                required: true
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gaip-tr-label", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("rules.triggerKeywords") }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "input",
              {
                type: "text",
                className: "gaip-tr-input",
                value: contextModal.triggerKeywordsText,
                placeholder: t("rules.triggerKeywordsHint"),
                onChange: (e) => setContextModal({ ...contextModal, triggerKeywordsText: e.target.value })
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-list-stack", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-section-header", style: { alignItems: "center" }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { style: { fontSize: 12.5 }, children: t("rules.extraStyleGuidelines") }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                "button",
                {
                  type: "button",
                  className: "gaip-tr-btn gaip-tr-btn-sm",
                  onClick: () => setContextModal({
                    ...contextModal,
                    extraStyleGuidelines: [...contextModal.extraStyleGuidelines, ""]
                  }),
                  children: t("rules.addStyle")
                }
              )
            ] }),
            contextModal.extraStyleGuidelines.map((line, idx) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-inline-row", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                "input",
                {
                  type: "text",
                  className: "gaip-tr-input",
                  value: line,
                  placeholder: t("rules.stylePlaceholder"),
                  onChange: (e) => {
                    const next = [...contextModal.extraStyleGuidelines];
                    next[idx] = e.target.value;
                    setContextModal({ ...contextModal, extraStyleGuidelines: next });
                  }
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                "button",
                {
                  type: "button",
                  className: "gaip-tr-btn gaip-tr-btn-sm",
                  onClick: () => setContextModal({
                    ...contextModal,
                    extraStyleGuidelines: contextModal.extraStyleGuidelines.filter(
                      (_, i) => i !== idx
                    )
                  }),
                  children: t("actions.delete")
                }
              )
            ] }, `ctx-style-${idx}`))
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-list-stack", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-section-header", style: { alignItems: "center" }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { style: { fontSize: 12.5 }, children: t("rules.extraFormattingRules") }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                "button",
                {
                  type: "button",
                  className: "gaip-tr-btn gaip-tr-btn-sm",
                  onClick: () => setContextModal({
                    ...contextModal,
                    extraFormattingRules: [...contextModal.extraFormattingRules, ""]
                  }),
                  children: t("rules.addFormatting")
                }
              )
            ] }),
            contextModal.extraFormattingRules.map((line, idx) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-inline-row", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                "input",
                {
                  type: "text",
                  className: "gaip-tr-input",
                  value: line,
                  placeholder: t("rules.formattingPlaceholder"),
                  onChange: (e) => {
                    const next = [...contextModal.extraFormattingRules];
                    next[idx] = e.target.value;
                    setContextModal({ ...contextModal, extraFormattingRules: next });
                  }
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                "button",
                {
                  type: "button",
                  className: "gaip-tr-btn gaip-tr-btn-sm",
                  onClick: () => setContextModal({
                    ...contextModal,
                    extraFormattingRules: contextModal.extraFormattingRules.filter(
                      (_, i) => i !== idx
                    )
                  }),
                  children: t("actions.delete")
                }
              )
            ] }, `ctx-fmt-${idx}`))
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gaip-tr-modal-footer", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "button",
              {
                type: "button",
                className: "gaip-tr-btn",
                onClick: () => setContextModal(null),
                children: t("actions.cancel")
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
              "button",
              {
                type: "submit",
                className: "gaip-tr-btn gaip-tr-btn-primary",
                disabled: saving,
                children: [
                  saving ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SpinnerIcon, {}) : null,
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("actions.save") })
                ]
              }
            )
          ] })
        ] })
      }
    ) : null
  ] });
}

// src/client/components/TestAndAuditTab.tsx
var import_react4 = require("react");
var import_jsx_runtime4 = require("react/jsx-runtime");
function getActionBadge(action, t) {
  switch (action) {
    case "create":
      return { label: t("testBench.actionCreate"), className: "gaip-tr-badge gaip-tr-badge-ok" };
    case "update":
      return { label: t("testBench.actionUpdate"), className: "gaip-tr-badge gaip-tr-badge-accent" };
    case "delete":
      return { label: t("testBench.actionDelete"), className: "gaip-tr-badge gaip-tr-badge-danger" };
    case "import":
      return { label: t("testBench.actionImport"), className: "gaip-tr-badge gaip-tr-badge-warn" };
  }
}
function TestAndAuditTab({
  languages,
  selectedLangCode,
  auditEntries,
  auditLoading,
  auditError,
  t,
  onRefreshAudit
}) {
  const [targetLang, setTargetLang] = (0, import_react4.useState)(
    selectedLangCode || languages[0]?.langCode || "en"
  );
  const [contextId, setContextId] = (0, import_react4.useState)("");
  const [sampleText, setSampleText] = (0, import_react4.useState)("");
  const [running, setRunning] = (0, import_react4.useState)(false);
  const [result, setResult] = (0, import_react4.useState)(null);
  const [testError, setTestError] = (0, import_react4.useState)(null);
  const [exporting, setExporting] = (0, import_react4.useState)(false);
  const [exportError, setExportError] = (0, import_react4.useState)(null);
  (0, import_react4.useEffect)(() => {
    if (selectedLangCode && languages.some((l) => l.langCode === selectedLangCode)) {
      setTargetLang(selectedLangCode);
    } else if (!languages.some((l) => l.langCode === targetLang) && languages[0]) {
      setTargetLang(languages[0].langCode);
    }
  }, [selectedLangCode, languages]);
  (0, import_react4.useEffect)(() => {
    setContextId("");
  }, [targetLang]);
  const selectedLanguageObj = (0, import_react4.useMemo)(
    () => languages.find((l) => l.langCode === targetLang) ?? null,
    [languages, targetLang]
  );
  const handleRunTest = async (event) => {
    event.preventDefault();
    if (!sampleText.trim()) return;
    setRunning(true);
    setTestError(null);
    setExportError(null);
    try {
      const payload = await runTestTranslate({
        text: sampleText,
        targetLang,
        contextId: contextId || void 0
      });
      setResult(payload);
    } catch (err) {
      setTestError(err instanceof Error ? err.message : t("errors.testFailed"));
    } finally {
      setRunning(false);
    }
  };
  const handleExportDocx = async () => {
    if (!result || !result.ok) return;
    setExporting(true);
    setExportError(null);
    try {
      const exported = await exportDocx({
        title: result.title,
        contentMarkdown: result.translatedMarkdown || result.translatedText,
        targetLang: result.targetLang,
        fileName: result.downloadFileName
      });
      await triggerDocxDownload(exported.downloadId, exported.fileName);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : t("errors.exportFailed"));
    } finally {
      setExporting(false);
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 16 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("h2", { className: "gaip-tr-section-title", children: t("testBench.title") }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("p", { className: "gaip-tr-section-desc", children: t("testBench.subtitle") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("form", { onSubmit: (e) => {
        void handleRunTest(e);
      }, style: { display: "flex", flexDirection: "column", gap: 12 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("label", { className: "gaip-tr-label", children: [
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: t("testBench.targetLanguage") }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
              "select",
              {
                className: "gaip-tr-select",
                value: targetLang,
                onChange: (e) => setTargetLang(e.target.value),
                children: languages.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("option", { value: "en", children: "English (en)" }) : languages.map((lang) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("option", { value: lang.langCode, children: `${lang.displayName} (${lang.langCode})` }, lang.langCode))
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("label", { className: "gaip-tr-label", children: [
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: t("testBench.contextProfile") }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
              "select",
              {
                className: "gaip-tr-select",
                value: contextId,
                onChange: (e) => setContextId(e.target.value),
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("option", { value: "", children: t("testBench.defaultContext") }),
                  (selectedLanguageObj?.contexts ?? []).map((ctx) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("option", { value: ctx.id, children: ctx.name }, ctx.id))
                ]
              }
            )
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("label", { className: "gaip-tr-label", children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: t("testBench.inputLabel") }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
            "textarea",
            {
              className: "gaip-tr-textarea",
              rows: 4,
              value: sampleText,
              placeholder: t("testBench.inputPlaceholder"),
              onChange: (e) => setSampleText(e.target.value)
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { style: { display: "flex", justifyContent: "flex-end" }, children: /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
          "button",
          {
            type: "submit",
            className: "gaip-tr-btn gaip-tr-btn-primary",
            disabled: running || !sampleText.trim(),
            children: [
              running ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(SpinnerIcon, {}) : null,
              /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: running ? t("testBench.runningTest") : t("testBench.runTest") })
            ]
          }
        ) })
      ] }),
      testError ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "gaip-tr-banner gaip-tr-banner-danger", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: testError }) }) : null,
      result ? result.ok ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card", style: { marginTop: 4 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card-header", children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-card-badges", children: [
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: t("testBench.resultTitle") }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-accent", children: `${result.targetLangName} (${result.targetLang})` }),
            result.contextName ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-badge", children: result.contextName }) : null,
            !result.hasRuleSet ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-warn", children: t("chatCard.noRuleSetBadge") }) : null,
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-ok", children: t("chatCard.glossaryApplied", { count: result.postCheck.appliedGlossaryCount }) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
            "button",
            {
              type: "button",
              className: "gaip-tr-btn gaip-tr-btn-primary gaip-tr-btn-sm",
              disabled: exporting,
              onClick: () => {
                void handleExportDocx();
              },
              children: [
                exporting ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(SpinnerIcon, {}) : null,
                /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: exporting ? t("chatCard.exportingDocx") : t("chatCard.exportAndDownloadDocx") })
              ]
            }
          )
        ] }),
        exportError ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "gaip-tr-banner gaip-tr-banner-danger", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: exportError }) }) : null,
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
          "div",
          {
            className: "gaip-tr-card-compliance",
            "data-status": result.postCheck.passed ? "ok" : "warn",
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: result.postCheck.passed ? t("chatCard.compliancePassed") : t("chatCard.complianceWarnings", { count: result.postCheck.issues.length }) }),
              result.postCheck.matchedGlossaryTerms.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { children: `${t("testBench.matchedTermsLabel")}: ${result.postCheck.matchedGlossaryTerms.join(", ")}` }) : null,
              result.postCheck.issues.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("ul", { style: { margin: "2px 0 0", paddingLeft: 18 }, children: result.postCheck.issues.map((issue, idx) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("li", { children: issue.kind === "do_not_use" ? `${t("chatCard.issueDoNotUse", { term: issue.term, count: issue.count })}${issue.replacement ? ` \u2014 ${t("chatCard.issueSuggestion", { replacement: issue.replacement })}` : ""}` : t("chatCard.issueKeepOriginal", { term: issue.term }) }, `issue-${idx}`)) }) : null
            ]
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "gaip-tr-card-preview", children: result.translatedText })
      ] }) : /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-banner gaip-tr-banner-danger", style: { flexDirection: "column", alignItems: "flex-start" }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: result.error }),
        result.recoveryHint ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: result.recoveryHint }) : null
      ] }) : null
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "gaip-tr-section-header", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("h2", { className: "gaip-tr-section-title", children: t("testBench.auditTitle") }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("p", { className: "gaip-tr-section-desc", children: t("testBench.auditSubtitle") })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
          "button",
          {
            type: "button",
            className: "gaip-tr-btn gaip-tr-btn-sm",
            disabled: auditLoading,
            onClick: () => {
              void onRefreshAudit();
            },
            children: [
              auditLoading ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(SpinnerIcon, {}) : null,
              /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: t("actions.refresh") })
            ]
          }
        )
      ] }),
      auditError ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "gaip-tr-banner gaip-tr-banner-danger", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: auditError }) }) : null,
      auditLoading ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, "data-gaip-tr-skeleton": "audit-rows", "aria-busy": "true", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 34, width: "100%" } }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 34, width: "100%" } }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 34, width: "100%" } })
      ] }) : auditEntries.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("p", { className: "gaip-tr-muted", style: { margin: 0 }, children: t("testBench.auditEmpty") }) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "gaip-tr-table-wrap", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("table", { className: "gaip-tr-table", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("tr", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("th", { children: t("testBench.auditColTime") }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("th", { children: t("testBench.auditColAction") }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("th", { children: t("testBench.auditColActor") }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("th", { children: t("testBench.auditColScope") }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("th", { children: t("testBench.auditColSummary") })
        ] }) }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("tbody", { children: auditEntries.map((entry) => {
          const badge = getActionBadge(entry.action, t);
          return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("tr", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: { whiteSpace: "nowrap" }, children: formatVnDateTime(entry.timestamp) }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: badge.className, children: badge.label }) }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { children: entry.actorEmail }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "gaip-tr-badge", children: entry.contextId ? `${entry.langCode} / ${entry.contextId}` : entry.langCode }) }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { children: entry.summary })
          ] }, entry.id);
        }) })
      ] }) })
    ] })
  ] });
}

// src/client/components/TranslationDashboard.tsx
var import_jsx_runtime5 = require("react/jsx-runtime");
function TranslationDashboard({
  ctx,
  initialTab = "languages",
  initialLanguages,
  initialBackend = "local",
  initialActorEmail = "local-user",
  skipInitialFetch = false
}) {
  const { t } = useTranslator(ctx);
  const [activeTab, setActiveTab] = (0, import_react5.useState)(initialTab);
  const [languages, setLanguages] = (0, import_react5.useState)(initialLanguages ?? []);
  const [backend, setBackend] = (0, import_react5.useState)(initialBackend);
  const [actorEmail, setActorEmail] = (0, import_react5.useState)(initialActorEmail);
  const [selectedLangCode, setSelectedLangCode] = (0, import_react5.useState)(
    initialLanguages?.[0]?.langCode ?? ""
  );
  const [loading, setLoading] = (0, import_react5.useState)(!skipInitialFetch && !initialLanguages);
  const [saving, setSaving] = (0, import_react5.useState)(false);
  const [banner, setBanner] = (0, import_react5.useState)(null);
  const [auditEntries, setAuditEntries] = (0, import_react5.useState)([]);
  const [auditLoading, setAuditLoading] = (0, import_react5.useState)(false);
  const [auditError, setAuditError] = (0, import_react5.useState)(null);
  const [addLangOpen, setAddLangOpen] = (0, import_react5.useState)(false);
  const [newLangCode, setNewLangCode] = (0, import_react5.useState)("");
  const [newLangName, setNewLangName] = (0, import_react5.useState)("");
  const [newLangEnabled, setNewLangEnabled] = (0, import_react5.useState)(true);
  const [addLangError, setAddLangError] = (0, import_react5.useState)(null);
  const loadRules = (0, import_react5.useCallback)(async () => {
    setLoading(true);
    setBanner(null);
    try {
      const data = await fetchRules();
      setLanguages(data.languages);
      setBackend(data.backend);
      setActorEmail(data.actorEmail || "local-user");
      setSelectedLangCode(
        (prev) => prev && data.languages.some((l) => l.langCode === prev) ? prev : data.languages[0]?.langCode ?? ""
      );
    } catch (err) {
      setBanner({
        kind: "danger",
        text: err instanceof Error ? err.message : t("errors.loadFailed")
      });
    } finally {
      setLoading(false);
    }
  }, [t]);
  const loadAudit = (0, import_react5.useCallback)(async () => {
    setAuditLoading(true);
    setAuditError(null);
    try {
      const data = await fetchAuditLog(50);
      setAuditEntries(data.entries);
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : t("errors.auditFailed"));
    } finally {
      setAuditLoading(false);
    }
  }, [t]);
  (0, import_react5.useEffect)(() => {
    if (!skipInitialFetch) {
      void loadRules();
    }
  }, [skipInitialFetch, loadRules]);
  (0, import_react5.useEffect)(() => {
    if (activeTab === "testAndAudit" && !skipInitialFetch) {
      void loadAudit();
    }
  }, [activeTab, skipInitialFetch, loadAudit]);
  const handleSaveLanguage = async (ruleSet) => {
    setSaving(true);
    setBanner(null);
    try {
      const res = await saveLanguageRuleSet(ruleSet);
      setLanguages(res.languages);
      setBanner({ kind: "ok", text: t("status.saved") });
    } catch (err) {
      setBanner({
        kind: "danger",
        text: err instanceof Error ? err.message : t("errors.saveFailed")
      });
    } finally {
      setSaving(false);
    }
  };
  const handleDeleteLanguage = async (langCode) => {
    setSaving(true);
    setBanner(null);
    try {
      const res = await deleteLanguageRuleSet(langCode);
      setLanguages(res.languages);
      setSelectedLangCode(res.languages[0]?.langCode ?? "");
      setBanner({ kind: "ok", text: t("status.deleted") });
    } catch (err) {
      setBanner({
        kind: "danger",
        text: err instanceof Error ? err.message : t("errors.deleteFailed")
      });
    } finally {
      setSaving(false);
    }
  };
  const handleSaveContext = async (langCode, profile) => {
    setSaving(true);
    setBanner(null);
    try {
      const res = await saveContextProfile(langCode, profile);
      setLanguages(res.languages);
      setBanner({ kind: "ok", text: t("status.saved") });
    } catch (err) {
      setBanner({
        kind: "danger",
        text: err instanceof Error ? err.message : t("errors.saveFailed")
      });
    } finally {
      setSaving(false);
    }
  };
  const handleDeleteContext = async (langCode, contextId) => {
    setSaving(true);
    setBanner(null);
    try {
      const res = await deleteContextProfile(langCode, contextId);
      setLanguages(res.languages);
      setBanner({ kind: "ok", text: t("status.deleted") });
    } catch (err) {
      setBanner({
        kind: "danger",
        text: err instanceof Error ? err.message : t("errors.deleteFailed")
      });
    } finally {
      setSaving(false);
    }
  };
  const handleCreateLanguage = async (event) => {
    event.preventDefault();
    const code = newLangCode.trim().toLowerCase();
    const displayName = newLangName.trim();
    if (!code || code.length < 2 || !displayName) {
      setAddLangError(t("errors.requiredFields"));
      return;
    }
    if (languages.some((l) => l.langCode.toLowerCase() === code)) {
      setAddLangError(t("errors.duplicateLangCode"));
      return;
    }
    const ruleSet = {
      langCode: code,
      displayName,
      enabled: newLangEnabled,
      styleGuidelines: [],
      formattingRules: [],
      doNotUse: [],
      glossary: [],
      examples: [],
      contexts: [],
      updatedBy: actorEmail || "local-user",
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    await handleSaveLanguage(ruleSet);
    setSelectedLangCode(code);
    setAddLangOpen(false);
    setNewLangCode("");
    setNewLangName("");
    setNewLangEnabled(true);
    setAddLangError(null);
  };
  const tabs = [
    { id: "languages", label: t("tabs.languages") },
    { id: "glossary", label: t("tabs.glossary") },
    { id: "testAndAudit", label: t("tabs.testAndAudit") }
  ];
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "gaip-tr-root", "data-panel-id": PANEL_ID, "data-gaip-tr-dashboard": "root", children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "gaip-tr-container", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("header", { className: "gaip-tr-header", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "gaip-tr-title-group", children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("h1", { className: "gaip-tr-title", children: t("header.title") }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "gaip-tr-subtitle", children: t("header.subtitle") })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "gaip-tr-header-actions", children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
            "span",
            {
              className: `gaip-tr-badge ${backend === "firestore" ? "gaip-tr-badge-ok" : "gaip-tr-badge-accent"}`,
              children: backend === "firestore" ? t("header.backendFirestore") : t("header.backendLocal")
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "gaip-tr-badge", title: t("header.actorLabel"), children: actorEmail }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
            "button",
            {
              type: "button",
              className: "gaip-tr-btn gaip-tr-btn-sm",
              disabled: loading,
              onClick: () => {
                void loadRules();
                if (activeTab === "testAndAudit") {
                  void loadAudit();
                }
              },
              children: [
                loading ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(SpinnerIcon, {}) : null,
                /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: t("actions.refresh") })
              ]
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
            "button",
            {
              type: "button",
              className: "gaip-tr-btn gaip-tr-btn-primary gaip-tr-btn-sm",
              onClick: () => {
                setAddLangError(null);
                setAddLangOpen(true);
              },
              children: t("rules.addLanguage")
            }
          )
        ] })
      ] }),
      banner ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
        "div",
        {
          className: `gaip-tr-banner ${banner.kind === "ok" ? "gaip-tr-banner-ok" : "gaip-tr-banner-danger"}`,
          role: "status",
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: banner.text }),
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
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
      ) : null,
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("nav", { className: "gaip-tr-tabs", role: "tablist", "aria-label": t("header.title"), children: tabs.map((tab) => /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
        "button",
        {
          type: "button",
          role: "tab",
          className: "gaip-tr-tab",
          "aria-selected": activeTab === tab.id,
          "data-active": activeTab === tab.id,
          onClick: () => setActiveTab(tab.id),
          children: tab.label
        },
        tab.id
      )) }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "gaip-tr-panel-anim", role: "tabpanel", children: loading ? activeTab === "languages" ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(LanguagesTabSkeleton, {}) : activeTab === "glossary" ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(GlossaryTabSkeleton, {}) : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(TestAndAuditTabSkeleton, {}) : activeTab === "languages" ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
        LanguagesTab,
        {
          languages,
          selectedLangCode,
          actorEmail,
          saving,
          t,
          onSelectLang: setSelectedLangCode,
          onOpenAddLanguage: () => {
            setAddLangError(null);
            setAddLangOpen(true);
          },
          onSaveLanguage: handleSaveLanguage,
          onDeleteLanguage: handleDeleteLanguage,
          onSaveContext: handleSaveContext,
          onDeleteContext: handleDeleteContext
        }
      ) : activeTab === "glossary" ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
        GlossaryTab,
        {
          languages,
          selectedLangCode,
          actorEmail,
          saving,
          t,
          onSelectLang: setSelectedLangCode,
          onSaveLanguage: handleSaveLanguage,
          onSaveContext: handleSaveContext,
          onLanguagesUpdated: (nextLanguages, notice) => {
            setLanguages(nextLanguages);
            setBanner({ kind: "ok", text: notice });
          }
        }
      ) : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
        TestAndAuditTab,
        {
          languages,
          selectedLangCode,
          auditEntries,
          auditLoading,
          auditError,
          t,
          onRefreshAudit: loadAudit
        }
      ) }, activeTab)
    ] }),
    addLangOpen ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "gaip-tr-modal-backdrop", role: "dialog", "aria-modal": "true", "aria-label": t("rules.addLanguageTitle"), children: /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("form", { className: "gaip-tr-modal", onSubmit: (e) => {
      void handleCreateLanguage(e);
    }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "gaip-tr-modal-header", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("h3", { className: "gaip-tr-modal-title", children: t("rules.addLanguageTitle") }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
          "button",
          {
            type: "button",
            className: "gaip-tr-btn gaip-tr-btn-ghost gaip-tr-btn-sm",
            onClick: () => setAddLangOpen(false),
            children: t("actions.close")
          }
        )
      ] }),
      addLangError ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "gaip-tr-banner gaip-tr-banner-danger", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: addLangError }) }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("label", { className: "gaip-tr-label", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: t("rules.langCode") }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
          "input",
          {
            type: "text",
            className: "gaip-tr-input",
            value: newLangCode,
            placeholder: t("rules.langCodePlaceholder"),
            onChange: (e) => setNewLangCode(e.target.value),
            required: true
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("label", { className: "gaip-tr-label", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: t("rules.displayName") }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
          "input",
          {
            type: "text",
            className: "gaip-tr-input",
            value: newLangName,
            placeholder: t("rules.displayNamePlaceholder"),
            onChange: (e) => setNewLangName(e.target.value),
            required: true
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("label", { className: "gaip-tr-checkbox", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
          "input",
          {
            type: "checkbox",
            checked: newLangEnabled,
            onChange: (e) => setNewLangEnabled(e.target.checked)
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: t("rules.enabled") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "gaip-tr-modal-footer", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", className: "gaip-tr-btn", onClick: () => setAddLangOpen(false), children: t("actions.cancel") }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("button", { type: "submit", className: "gaip-tr-btn gaip-tr-btn-primary", disabled: saving, children: [
          saving ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(SpinnerIcon, {}) : null,
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: t("actions.save") })
        ] })
      ] })
    ] }) }) : null
  ] });
}

// src/client/components/TranslationToolCard.tsx
var import_react6 = require("react");
var import_jsx_runtime6 = require("react/jsx-runtime");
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
  const { t } = useTranslator(ctx);
  const [previewOpen, setPreviewOpen] = (0, import_react6.useState)(false);
  const [busyDocx, setBusyDocx] = (0, import_react6.useState)(false);
  const [actionError, setActionError] = (0, import_react6.useState)(null);
  const [generatedDocx, setGeneratedDocx] = (0, import_react6.useState)(null);
  const resolvedToolName = toolName ?? block?.call?.name ?? block?.name;
  if (phase === "preparing" || phase === "start") {
    return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "gaip-tr-card", "data-gaip-tr-card": "loading", "aria-busy": "true", children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "gaip-tr-card-header", children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(SpinnerIcon, {}),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("strong", { children: getRunningLabel(phase, resolvedToolName, t) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-accent", children: t("chatCard.title") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 14, width: "72%" } }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "gaip-tr-skeleton", style: { height: 14, width: "48%" } })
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
    return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "gaip-tr-card", "data-gaip-tr-card": "export", children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "gaip-tr-card-header", children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "gaip-tr-card-badges", children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("strong", { children: t("chatCard.title") }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-ok", children: t("chatCard.sourceDocx") }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "gaip-tr-muted", children: fileName })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
          "button",
          {
            type: "button",
            className: "gaip-tr-btn gaip-tr-btn-primary gaip-tr-btn-sm",
            disabled: busyDocx,
            onClick: () => {
              void handleDownloadExport();
            },
            children: [
              busyDocx ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(SpinnerIcon, {}) : null,
              /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: busyDocx ? t("chatCard.downloadingDocx") : t("chatCard.downloadDocx") })
            ]
          }
        )
      ] }),
      actionError ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "gaip-tr-banner gaip-tr-banner-danger", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: actionError }) }) : null
    ] });
  }
  const payload = extractTranslationPayload(block);
  if (!payload) {
    const fallback = extractBlockFallbackText(block);
    if (block?.isError) {
      return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "gaip-tr-card", "data-gaip-tr-card": "error", children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "gaip-tr-banner gaip-tr-banner-danger", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("strong", { children: t("chatCard.errorTitle") }) }),
        fallback ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "gaip-tr-muted", children: fallback }) : null
      ] });
    }
    return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "gaip-tr-card", "data-gaip-tr-card": "fallback", children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("strong", { children: t("chatCard.title") }),
      fallback ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "gaip-tr-card-preview", children: fallback }) : null
    ] });
  }
  if (!payload.ok) {
    return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "gaip-tr-card", "data-gaip-tr-card": "error", children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "gaip-tr-card-header", children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("strong", { style: { color: "var(--gaip-tr-danger)" }, children: t("chatCard.errorTitle") }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-danger", children: payload.errorCode })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { style: { fontSize: 13 }, children: payload.error }),
      payload.recoveryHint ? /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "gaip-tr-recovery-box", children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("strong", { children: t("chatCard.recoveryHintTitle") }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: payload.recoveryHint })
      ] }) : null
    ] });
  }
  const activeDownloadId = payload.downloadId || generatedDocx?.downloadId;
  const activeFileName = payload.downloadFileName || generatedDocx?.fileName;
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
      const exported = await exportDocx({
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
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "gaip-tr-card", "data-gaip-tr-card": "result", children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "gaip-tr-card-header", children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "gaip-tr-card-badges", children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "gaip-tr-badge", children: getSourceLabel(payload.sourceType, t) }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-accent", children: `${payload.targetLangName} (${payload.targetLang})` }),
        payload.contextName ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "gaip-tr-badge", children: payload.contextName }) : null,
        payload.hasRuleSet ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-ok", children: t("chatCard.rulesApplied") }) : /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "gaip-tr-badge gaip-tr-badge-warn", children: t("chatCard.noRuleSetBadge") }),
        typeof payload.paragraphCount === "number" && payload.paragraphCount > 0 ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "gaip-tr-badge", children: t("chatCard.paragraphsCount", { count: payload.paragraphCount }) }) : null
      ] }),
      payload.sourceName ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "gaip-tr-muted", title: payload.sourceName, children: payload.sourceName }) : null
    ] }),
    payload.notice ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "gaip-tr-banner gaip-tr-banner-info", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: payload.notice }) }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
      "div",
      {
        className: "gaip-tr-card-compliance",
        "data-status": payload.postCheck.passed ? "ok" : "warn",
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { style: { display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("strong", { children: payload.postCheck.passed ? t("chatCard.compliancePassed") : t("chatCard.complianceWarnings", { count: payload.postCheck.issues.length }) }),
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: t("chatCard.glossaryApplied", { count: payload.postCheck.appliedGlossaryCount }) })
          ] }),
          payload.postCheck.issues.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("ul", { style: { margin: "2px 0 0", paddingLeft: 18 }, children: payload.postCheck.issues.map((issue, idx) => /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("li", { children: issue.kind === "do_not_use" ? `${t("chatCard.issueDoNotUse", { term: issue.term, count: issue.count })}${issue.replacement ? ` \u2014 ${t("chatCard.issueSuggestion", { replacement: issue.replacement })}` : ""}` : t("chatCard.issueKeepOriginal", { term: issue.term }) }, `card-issue-${idx}`)) }) : null
        ]
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "gaip-tr-card-actions", children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }, children: [
        activeDownloadId ? /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
          "button",
          {
            type: "button",
            className: "gaip-tr-btn gaip-tr-btn-primary gaip-tr-btn-sm",
            disabled: busyDocx,
            onClick: () => {
              void handleDownloadExisting();
            },
            children: [
              busyDocx ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(SpinnerIcon, {}) : null,
              /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: busyDocx ? t("chatCard.downloadingDocx") : t("chatCard.downloadDocx") })
            ]
          }
        ) : /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
          "button",
          {
            type: "button",
            className: "gaip-tr-btn gaip-tr-btn-primary gaip-tr-btn-sm",
            disabled: busyDocx,
            onClick: () => {
              void handleExportOnDemand();
            },
            children: [
              busyDocx ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(SpinnerIcon, {}) : null,
              /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: busyDocx ? t("chatCard.exportingDocx") : t("chatCard.exportAndDownloadDocx") })
            ]
          }
        ),
        activeFileName ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "gaip-tr-muted", children: activeFileName }) : null
      ] }),
      previewContent ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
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
    actionError ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "gaip-tr-banner gaip-tr-banner-danger", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: actionError }) }) : null,
    previewOpen && previewContent ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "gaip-tr-card-preview", children: previewContent }) : null
  ] });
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
  --gaip-tr-accent-bg: rgba(37, 99, 235, 0.1);
  --gaip-tr-accent-border: rgba(37, 99, 235, 0.3);
  --gaip-tr-focus-ring: rgba(37, 99, 235, 0.24);

  --gaip-tr-ok: #065f46;
  --gaip-tr-ok-bg: rgba(16, 185, 129, 0.12);
  --gaip-tr-ok-border: rgba(16, 185, 129, 0.32);

  --gaip-tr-warn: #854d0e;
  --gaip-tr-warn-bg: rgba(245, 158, 11, 0.14);
  --gaip-tr-warn-border: rgba(245, 158, 11, 0.34);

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
  --gaip-tr-accent-border: rgba(96, 165, 250, 0.36);
  --gaip-tr-focus-ring: rgba(96, 165, 250, 0.34);

  --gaip-tr-ok: #34d399;
  --gaip-tr-ok-bg: rgba(16, 185, 129, 0.16);
  --gaip-tr-ok-border: rgba(52, 211, 153, 0.36);

  --gaip-tr-warn: #fbbf24;
  --gaip-tr-warn-bg: rgba(245, 158, 11, 0.18);
  --gaip-tr-warn-border: rgba(251, 191, 36, 0.38);

  --gaip-tr-danger: #fca5a5;
  --gaip-tr-danger-bg: rgba(239, 68, 68, 0.18);
  --gaip-tr-danger-border: rgba(248, 113, 113, 0.4);

  --gaip-tr-neutral: #cbd5e1;
  --gaip-tr-neutral-bg: rgba(148, 163, 184, 0.18);
  --gaip-tr-neutral-border: rgba(148, 163, 184, 0.34);

  --gaip-tr-shimmer-a: rgba(255, 255, 255, 0.06);
  --gaip-tr-shimmer-b: rgba(255, 255, 255, 0.13);
  --gaip-tr-modal-backdrop: rgba(0, 0, 0, 0.62);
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
  padding: 16px 24px 36px calc(max(24px, var(--dsh-frame-leading-clearance, 24px)));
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
  max-width: 1340px;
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

/* Tabs */
.gaip-tr-tabs {
  display: flex;
  align-items: center;
  gap: 4px;
  border-bottom: 1px solid var(--gaip-tr-border);
  overflow-x: auto;
  scrollbar-width: none;
}

.gaip-tr-tabs::-webkit-scrollbar {
  display: none;
}

.gaip-tr-tab {
  position: relative;
  appearance: none;
  border: none;
  background: transparent;
  color: var(--gaip-tr-muted);
  font-size: 13px;
  font-weight: 550;
  padding: 10px 14px;
  cursor: pointer;
  white-space: nowrap;
  border-bottom: 2px solid transparent;
  transition: color 180ms var(--gaip-tr-ease), border-color 180ms var(--gaip-tr-ease);
}

.gaip-tr-tab:hover {
  color: var(--gaip-tr-fg);
}

.gaip-tr-tab[data-active='true'] {
  color: var(--gaip-tr-accent);
  border-bottom-color: var(--gaip-tr-accent-solid);
}

/* Animations */
@keyframes gaip-tr-fade-slide {
  from {
    opacity: 0;
    transform: translateY(8px);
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
  animation: gaip-tr-fade-slide 220ms var(--gaip-tr-ease) backwards;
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
  padding: 4px 9px;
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

/* Form controls */
.gaip-tr-input,
.gaip-tr-textarea,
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
.gaip-tr-textarea:focus,
.gaip-tr-select:focus {
  outline: none;
  border-color: var(--gaip-tr-accent-solid);
  box-shadow: 0 0 0 3px var(--gaip-tr-focus-ring);
}

.gaip-tr-textarea {
  resize: vertical;
  min-height: 84px;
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

.gaip-tr-select option {
  background: var(--gaip-tr-option-bg);
  color: var(--gaip-tr-option-fg);
}

.gaip-tr-label {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12px;
  font-weight: 550;
  color: var(--gaip-tr-muted);
}

.gaip-tr-checkbox {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  cursor: pointer;
  user-select: none;
}

.gaip-tr-checkbox input[type='checkbox'],
.gaip-tr-checkbox input[type='radio'] {
  accent-color: var(--gaip-tr-accent-solid);
  width: 15px;
  height: 15px;
  margin: 0;
  cursor: pointer;
}

/* Toggle switch */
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

/* Surfaces & Layout */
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

.gaip-tr-section-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
}

.gaip-tr-section-title {
  margin: 0;
  font-size: 14.5px;
  font-weight: 650;
}

.gaip-tr-section-desc {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--gaip-tr-muted);
}

.gaip-tr-split {
  display: grid;
  grid-template-columns: 270px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

@media (max-width: 860px) {
  .gaip-tr-split {
    grid-template-columns: minmax(0, 1fr);
  }
}

.gaip-tr-lang-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gaip-tr-lang-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-border);
  background: var(--gaip-tr-control-bg);
  cursor: pointer;
  text-align: left;
  width: 100%;
  transition: border-color 160ms var(--gaip-tr-ease), background 160ms var(--gaip-tr-ease);
}

.gaip-tr-lang-item:hover {
  background: var(--gaip-tr-control-hover);
  border-color: var(--gaip-tr-border-strong);
}

.gaip-tr-lang-item[data-selected='true'] {
  border-color: var(--gaip-tr-accent-solid);
  background: var(--gaip-tr-accent-bg);
}

.gaip-tr-lang-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.gaip-tr-lang-meta {
  display: flex;
  gap: 8px;
  font-size: 11.5px;
  color: var(--gaip-tr-muted);
  flex-wrap: wrap;
}

/* Editable string list & examples */
.gaip-tr-list-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gaip-tr-inline-row {
  display: flex;
  gap: 8px;
  align-items: flex-start;
}

.gaip-tr-example-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 0.7fr) auto;
  gap: 8px;
  align-items: start;
}

@media (max-width: 720px) {
  .gaip-tr-example-row {
    grid-template-columns: minmax(0, 1fr);
  }
}

.gaip-tr-context-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 12px;
}

.gaip-tr-context-card {
  border: 1px solid var(--gaip-tr-border);
  border-radius: var(--gaip-tr-radius-sm);
  background: var(--gaip-tr-control-bg);
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

/* Tables */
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
  font-size: 12.5px;
}

.gaip-tr-table th,
.gaip-tr-table td {
  padding: 8px 10px;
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

.gaip-tr-table tbody tr:hover td {
  background: var(--gaip-tr-surface-hover);
}

/* Toolbar & Filters */
.gaip-tr-toolbar {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.gaip-tr-toolbar-group {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  flex-wrap: wrap;
  flex: 1 1 auto;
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

/* Modal */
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

.gaip-tr-modal {
  width: 100%;
  max-width: 560px;
  max-height: 88vh;
  overflow-y: auto;
  border-radius: var(--gaip-tr-radius);
  border: 1px solid var(--gaip-tr-border-strong);
  background: var(--gaip-tr-surface-elevated);
  color: var(--gaip-tr-fg);
  box-shadow: var(--gaip-tr-modal-shadow);
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.gaip-tr-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.gaip-tr-modal-title {
  margin: 0;
  font-size: 15.5px;
  font-weight: 650;
}

.gaip-tr-modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 6px;
  border-top: 1px solid var(--gaip-tr-border);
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

.gaip-tr-pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--gaip-tr-muted);
}

.gaip-tr-muted {
  color: var(--gaip-tr-muted);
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
var import_jsx_runtime7 = require("react/jsx-runtime");
var inject = ["slots", "layout", "locale"];
var CHAT_TOOLVIEW_KEYS = [
  TOOL_NAMES.TRANSLATE_TEXT,
  TOOL_NAMES.TRANSLATE_URL,
  TOOL_NAMES.TRANSLATE_DOCX,
  TOOL_NAMES.EXPORT_DOCX
];
function TranslationNavIcon({
  size = 18,
  active = false
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(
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
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("path", { d: "M5 8l6 6" }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("path", { d: "M4 14l6-6 2-3" }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("path", { d: "M2 5h12" }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("path", { d: "M7 2h1" }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("path", { d: "M22 22l-5-10-5 10" }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("path", { d: "M14 18h6" })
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
function apply(ctx) {
  if (typeof ctx?.effect === "function") {
    ctx.effect(() => mountTranslationStyles(), "gaip-translation: styles");
    ctx.effect(() => registerPluginLocales(ctx), "gaip-translation: locale");
  } else {
    mountTranslationStyles();
    registerPluginLocales(ctx);
  }
  if (!ctx?.slots || typeof ctx.slots.register !== "function") {
    return;
  }
  const DashboardPage = () => import_react7.default.createElement(TranslationDashboard, { ctx });
  const BoundToolCard = (props) => import_react7.default.createElement(TranslationToolCard, { ...props, ctx });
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
}
return module.exports;}});
