import Schema from "@deepseek-ai/schemastery";
import { z } from "zod";
import { ToolDefinition } from "@deepseek-ai/dsh-tools";
import { Context } from "@deepseek-ai/cordis";
import { SkillProvider, SkillProviderControl } from "@deepseek-ai/dsh-skill";

//#region src/types.d.ts
declare const PLUGIN_ID: "@sungroup/gaip-translation";
declare const PANEL_ID: "gaip-translation";
declare const STORAGE_DOMAIN: "gaip_translation_rules";
declare const API_PREFIX: "/api/gaip-translation";
declare const TOOL_NAMES: {
  readonly GET_RULES: "translation_get_rules";
  readonly TRANSLATE_TEXT: "translation_translate_text";
  readonly TRANSLATE_URL: "translation_translate_url";
  readonly TRANSLATE_DOCX: "translation_translate_docx";
  readonly EXPORT_DOCX: "translation_export_docx";
  readonly IMPORT_RULE: "translation_import_rule";
  readonly MANAGE_RULES: "translation_manage_rules";
};
type ToolName = (typeof TOOL_NAMES)[keyof typeof TOOL_NAMES];
declare const API_ROUTES: {
  readonly RULE_DOCS: "/api/gaip-translation/rule-docs";
  readonly RULE_DOCS_DETAIL: "/api/gaip-translation/rule-docs-detail";
  readonly RULE_DOCS_UPLOAD: "/api/gaip-translation/rule-docs-upload";
  readonly RULE_DOCS_UPDATE: "/api/gaip-translation/rule-docs-update";
  readonly RULE_DOCS_TOGGLE: "/api/gaip-translation/rule-docs-toggle";
  readonly RULE_DOCS_DELETE: "/api/gaip-translation/rule-docs-delete";
  readonly EXPORT_DOCX: "/api/gaip-translation/export-docx";
  readonly DOWNLOAD: "/api/gaip-translation/download";
  readonly GRAMMARLY_STATUS: "/api/gaip-translation/grammarly-status";
  readonly GRAMMARLY_SCORE: "/api/gaip-translation/grammarly-score";
};
type ApiRoute = (typeof API_ROUTES)[keyof typeof API_ROUTES];
declare const RuleDocRoleSchema: z.ZodEnum<{
  rule: "rule";
  reference: "reference";
}>;
type RuleDocRole = z.infer<typeof RuleDocRoleSchema>;
declare const RuleDocFormatSchema: z.ZodEnum<{
  docx: "docx";
  md: "md";
  txt: "txt";
  xlsx: "xlsx";
  gdocs: "gdocs";
}>;
type RuleDocFormat = z.infer<typeof RuleDocFormatSchema>;
declare const RuleDocSectionKindSchema: z.ZodEnum<{
  core: "core";
  glossary: "glossary";
  sensitive: "sensitive";
  prompt: "prompt";
  general: "general";
}>;
type RuleDocSectionKind = z.infer<typeof RuleDocSectionKindSchema>;
declare const RuleDocSectionSchema: z.ZodObject<{
  id: z.ZodString;
  heading: z.ZodString;
  level: z.ZodNumber;
  markdown: z.ZodString;
  chars: z.ZodNumber;
  tablesCount: z.ZodNumber;
  tableRowsCount: z.ZodNumber;
  kind: z.ZodEnum<{
    core: "core";
    glossary: "glossary";
    sensitive: "sensitive";
    prompt: "prompt";
    general: "general";
  }>;
}, z.core.$strip>;
type RuleDocSection = z.infer<typeof RuleDocSectionSchema>;
declare const IndexedGlossaryRowSchema: z.ZodObject<{
  source: z.ZodString;
  target: z.ZodString;
  targetLang: z.ZodOptional<z.ZodString>;
  targetsByLang: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
  avoid: z.ZodOptional<z.ZodString>;
  avoidByLang: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
  note: z.ZodOptional<z.ZodString>;
  sectionHeading: z.ZodString;
  keepOriginal: z.ZodBoolean;
}, z.core.$strip>;
type IndexedGlossaryRow = z.infer<typeof IndexedGlossaryRowSchema>;
declare const RuleDocumentSchema: z.ZodObject<{
  id: z.ZodString;
  title: z.ZodString;
  fileName: z.ZodString;
  sourceLang: z.ZodString;
  targetLang: z.ZodString;
  role: z.ZodEnum<{
    rule: "rule";
    reference: "reference";
  }>;
  format: z.ZodEnum<{
    docx: "docx";
    md: "md";
    txt: "txt";
    xlsx: "xlsx";
    gdocs: "gdocs";
  }>;
  sourceUrl: z.ZodOptional<z.ZodString>;
  enabled: z.ZodBoolean;
  rawMarkdown: z.ZodString;
  sections: z.ZodArray<z.ZodObject<{
    id: z.ZodString;
    heading: z.ZodString;
    level: z.ZodNumber;
    markdown: z.ZodString;
    chars: z.ZodNumber;
    tablesCount: z.ZodNumber;
    tableRowsCount: z.ZodNumber;
    kind: z.ZodEnum<{
      core: "core";
      glossary: "glossary";
      sensitive: "sensitive";
      prompt: "prompt";
      general: "general";
    }>;
  }, z.core.$strip>>;
  indexedTerms: z.ZodArray<z.ZodObject<{
    source: z.ZodString;
    target: z.ZodString;
    targetLang: z.ZodOptional<z.ZodString>;
    targetsByLang: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
    avoid: z.ZodOptional<z.ZodString>;
    avoidByLang: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
    note: z.ZodOptional<z.ZodString>;
    sectionHeading: z.ZodString;
    keepOriginal: z.ZodBoolean;
  }, z.core.$strip>>;
  detectedModes: z.ZodArray<z.ZodString>;
  totalChars: z.ZodNumber;
  sectionsCount: z.ZodNumber;
  tablesCount: z.ZodNumber;
  tableRowsCount: z.ZodNumber;
  updatedBy: z.ZodString;
  updatedAt: z.ZodString;
}, z.core.$strip>;
type RuleDocument = z.infer<typeof RuleDocumentSchema>;
declare const RuleDocSectionPreviewSchema: z.ZodObject<{
  id: z.ZodString;
  heading: z.ZodString;
  level: z.ZodNumber;
  chars: z.ZodNumber;
  tablesCount: z.ZodNumber;
  tableRowsCount: z.ZodNumber;
  kind: z.ZodEnum<{
    core: "core";
    glossary: "glossary";
    sensitive: "sensitive";
    prompt: "prompt";
    general: "general";
  }>;
}, z.core.$strip>;
type RuleDocSectionPreview = z.infer<typeof RuleDocSectionPreviewSchema>;
declare const RuleDocSummarySchema: z.ZodObject<{
  id: z.ZodString;
  title: z.ZodString;
  fileName: z.ZodString;
  sourceLang: z.ZodString;
  targetLang: z.ZodString;
  role: z.ZodEnum<{
    rule: "rule";
    reference: "reference";
  }>;
  format: z.ZodEnum<{
    docx: "docx";
    md: "md";
    txt: "txt";
    xlsx: "xlsx";
    gdocs: "gdocs";
  }>;
  sourceUrl: z.ZodOptional<z.ZodString>;
  enabled: z.ZodBoolean;
  detectedModes: z.ZodArray<z.ZodString>;
  totalChars: z.ZodNumber;
  sectionsCount: z.ZodNumber;
  tablesCount: z.ZodNumber;
  tableRowsCount: z.ZodNumber;
  termsCount: z.ZodNumber;
  sectionsPreview: z.ZodArray<z.ZodObject<{
    id: z.ZodString;
    heading: z.ZodString;
    level: z.ZodNumber;
    chars: z.ZodNumber;
    tablesCount: z.ZodNumber;
    tableRowsCount: z.ZodNumber;
    kind: z.ZodEnum<{
      core: "core";
      glossary: "glossary";
      sensitive: "sensitive";
      prompt: "prompt";
      general: "general";
    }>;
  }, z.core.$strip>>;
  updatedBy: z.ZodString;
  updatedAt: z.ZodString;
}, z.core.$strip>;
type RuleDocSummary = z.infer<typeof RuleDocSummarySchema>;
declare const AppliedRuleDocRefSchema: z.ZodObject<{
  id: z.ZodString;
  title: z.ZodString;
  fileName: z.ZodString;
  role: z.ZodEnum<{
    rule: "rule";
    reference: "reference";
  }>;
  sourceLang: z.ZodString;
  targetLang: z.ZodString;
  detectedModes: z.ZodArray<z.ZodString>;
}, z.core.$strip>;
type AppliedRuleDocRef = z.infer<typeof AppliedRuleDocRefSchema>;
declare const RuleDocUploadRequestSchema: z.ZodObject<{
  fileName: z.ZodOptional<z.ZodString>;
  title: z.ZodOptional<z.ZodString>;
  sourceLang: z.ZodOptional<z.ZodString>;
  targetLang: z.ZodOptional<z.ZodString>;
  role: z.ZodOptional<z.ZodEnum<{
    rule: "rule";
    reference: "reference";
  }>>;
  enabled: z.ZodOptional<z.ZodBoolean>;
  replaceId: z.ZodOptional<z.ZodString>;
  replaceExisting: z.ZodOptional<z.ZodBoolean>;
  autoDetectLang: z.ZodOptional<z.ZodBoolean>;
  includeSkillManifest: z.ZodOptional<z.ZodBoolean>;
  contentBase64: z.ZodOptional<z.ZodString>;
  contentText: z.ZodOptional<z.ZodString>;
  googleDocsUrl: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
type RuleDocUploadRequest = z.infer<typeof RuleDocUploadRequestSchema>;
declare const RuleDocUpdateRequestSchema: z.ZodObject<{
  id: z.ZodString;
  title: z.ZodOptional<z.ZodString>;
  sourceLang: z.ZodOptional<z.ZodString>;
  targetLang: z.ZodOptional<z.ZodString>;
  role: z.ZodOptional<z.ZodEnum<{
    rule: "rule";
    reference: "reference";
  }>>;
  enabled: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strip>;
type RuleDocUpdateRequest = z.infer<typeof RuleDocUpdateRequestSchema>;
interface RuleDocImportItem {
  status: 'imported' | 'updated';
  docId: string;
  title: string;
  fileName: string;
  format: RuleDocFormat;
  sourceLang: string;
  targetLang: string;
  role: RuleDocRole;
  enabled: boolean;
  sectionsCount: number;
  tablesCount: number;
  glossaryCount: number;
  detectedModes: string[];
}
interface RuleDocSkippedItem {
  fileName: string;
  reason: string;
}
interface RuleDocFailedItem {
  fileName: string;
  errorCode: string;
  error: string;
  recoveryHint?: string;
}
interface RuleDocImportReport {
  ok: boolean;
  imported: RuleDocImportItem[];
  updated: RuleDocImportItem[];
  skipped: RuleDocSkippedItem[];
  failed: RuleDocFailedItem[];
  warnings: string[];
  totalProcessed: number;
}
interface AssembledRuleContext {
  sourceLang: string;
  targetLang: string;
  targetLangName: string;
  requestedMode?: string;
  hasRuleDocs: boolean;
  appliedDocs: AppliedRuleDocRef[];
  systemInstructions: string;
  matchedTerms: IndexedGlossaryRow[];
  avoidTerms: Array<{
    term: string;
    replacement?: string;
    sectionHeading: string;
  }>;
  expectsNotesToVerify: boolean;
}
interface PostCheckIssue {
  kind: 'do_not_use' | 'keep_original_missing';
  term: string;
  replacement?: string;
  count: number;
  detail: string;
}
interface PostCheckResult {
  passed: boolean;
  appliedGlossaryCount: number;
  matchedGlossaryTerms: string[];
  issues: PostCheckIssue[];
}
interface DocumentBlock {
  type: 'title' | 'heading' | 'paragraph' | 'list' | 'table';
  level?: number;
  ordered?: boolean;
  text?: string;
  items?: string[];
  rows?: string[][];
}
interface IngestedWebDocument {
  url: string;
  title: string;
  blocks: DocumentBlock[];
  markdown: string;
  usedChromiumFallback: boolean;
}
type TranslationSourceType = 'text' | 'url' | 'docx' | 'gdocs';
type TranslationResultPayload = {
  ok: true;
  sourceType: TranslationSourceType;
  sourceLang?: string;
  targetLang: string;
  targetLangName: string;
  mode?: string;
  hasRuleSet: boolean;
  appliedRuleDocs: AppliedRuleDocRef[];
  translatedText: string;
  translatedMarkdown?: string;
  notesToVerify?: string[];
  title?: string;
  sourceName?: string;
  downloadId?: string;
  downloadFileName?: string;
  downloadUrl?: string;
  paragraphCount?: number;
  postCheck: PostCheckResult;
  notice?: string;
} | {
  ok: false;
  errorCode: string;
  error: string;
  recoveryHint?: string;
};
interface TempDocxMetadata {
  id: string;
  fileName: string;
  filePath: string;
  createdAt: number;
  expiresAt: number;
  sizeBytes: number;
}
type RuleStoreBackendKind = 'firestore' | 'local';
interface PluginConfig {
  grammarlyEnabled?: boolean;
  storageMode?: 'auto' | 'firestore' | 'local';
  gcpProjectId?: string;
  firestoreDatabase?: string;
  tempDocxTtlHours?: number;
}
interface RuleDocStore {
  init(): Promise<void>;
  close(): Promise<void>;
  getBackendKind(): RuleStoreBackendKind;
  listDocs(filter?: {
    targetLang?: string;
    sourceLang?: string;
    enabledOnly?: boolean;
  }): Promise<RuleDocument[]>;
  listSummaries(filter?: {
    targetLang?: string;
    sourceLang?: string;
  }): Promise<RuleDocSummary[]>;
  getDoc(id: string): Promise<RuleDocument | null>;
  upsertDoc(doc: RuleDocument): Promise<RuleDocument>;
  setEnabled(id: string, enabled: boolean, actorEmail: string): Promise<RuleDocument | null>;
  deleteDoc(id: string): Promise<boolean>;
  onChange(listener: () => void): () => void;
}
interface LlmTextRunner {
  generateText(opts: {
    system: string;
    prompt: string;
    temperature?: number;
    maxTokens?: number;
    signal?: AbortSignal;
  }): Promise<string>;
}
interface TempDocxStore {
  save(buffer: Uint8Array, fileName: string): Promise<TempDocxMetadata>;
  get(id: string): Promise<{
    meta: TempDocxMetadata;
    buffer: Uint8Array;
  } | null>;
  cleanupExpired(): Promise<number>;
  startCleanupTimer(): () => void;
}
/** Build the direct browser download URL for a temporary `.docx` artifact. */
declare function buildDownloadUrl(downloadId: string): string;
/** Project a full RuleDocument into its lightweight RuleDocSummary representation. */
declare function toRuleDocSummary(doc: RuleDocument): RuleDocSummary;
//#endregion
//#region src/activation/index.d.ts
declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    'gaip-translation-reminder': {
      readonly kind: 'gaip-translation-reminder';
      readonly form: 'instructions';
    };
  }
}
declare const TRANSLATION_SKILL_NAME: "dich";
declare const TRANSLATION_PROVIDER_NAME: "gaip-translation";
declare const TRANSLATION_SYSTEM_PROMPT_SECTION: "gaip-translation:guidance";
interface PreStepMessageLike {
  readonly id?: string;
  readonly role?: string;
  readonly content?: string | ReadonlyArray<{
    readonly type?: string;
    readonly text?: string;
  }>;
  readonly source?: {
    readonly kind?: string;
  };
}
type PreStepDecisionLike = {
  readonly kind: 'reject';
} | {
  readonly kind: 'enter';
  readonly messages: PreStepMessageLike[];
  readonly startsRequestSeries?: true;
};
interface PreStepPayloadLike {
  readonly agent?: {
    readonly session?: {
      readonly events?: ReadonlyArray<{
        readonly type?: string;
        readonly turn?: number;
        readonly name?: string;
        readonly tool?: string;
        readonly payload?: {
          readonly name?: string;
          readonly toolName?: string;
        };
      }>;
    };
  };
  readonly messages: PreStepMessageLike[];
  readonly turn?: number;
  readonly step?: number;
  readonly signal?: AbortSignal;
}
interface SkillsContextLike {
  readonly skills: {
    registerProvider(create: (control: SkillProviderControl) => SkillProvider): () => void;
  };
}
interface SystemPromptContextLike {
  readonly systemPrompt: {
    section(section: {
      readonly name: string;
      readonly order: number;
      readonly text: string;
      readonly interpolate?: boolean;
    }): () => void;
  };
}
interface PreStepContextLike {
  on(event: 'agent/pre-step', listener: (payload: PreStepPayloadLike, next: () => Promise<PreStepDecisionLike>) => Promise<PreStepDecisionLike>): () => void;
}
/**
 * Detects natural Vietnamese/English translation requests while avoiding false positives
 * on unrelated Vietnamese compounds such as "dịch vụ", "giao dịch", "chiến dịch", "dịch bệnh".
 */
declare function detectTranslationIntent(text: string): boolean;
/**
 * Detects requests to import, list, toggle, update, or remove documents in
 * Kho quy tắc dịch (Translation Rule Store) via chat.
 */
declare function detectRuleStoreIntent(text: string): boolean;
declare const TRANSLATION_SYSTEM_PROMPT_TEXT: string;
/**
 * Registers a concise static prompt section on `ctx.systemPrompt` so the model
 * always knows it can import and manage translation rules directly via chat tools.
 */
declare function registerTranslationSystemPrompt(ctx: SystemPromptContextLike): () => void;
/**
 * Registers the dynamic `dich` skill provider on `ctx.skills` and automatically
 * invalidates the skill catalog whenever `ruleStore` changes.
 */
declare function registerTranslationSkillProvider(ctx: SkillsContextLike, ruleStore: RuleDocStore): () => void;
/**
 * Registers the lightweight `agent/pre-step` waterfall hook that injects a short
 * `<system-reminder>` ONLY when the latest user message expresses translation or
 * rule-store management intent and no `translation_*` tool has run in the current turn yet.
 * Works across all presets (`minimal`, `standard`, `ptc`, `genai`).
 */
declare function registerTranslationPreStepHook(ctx: PreStepContextLike, ruleStore: RuleDocStore): () => void;
//#endregion
//#region src/ingest/ssrf.d.ts
interface DnsLookupAddress {
  address: string;
  family: number;
}
type DnsLookupFn = (hostname: string, options: {
  all: true;
}) => Promise<DnsLookupAddress[]>;
//#endregion
//#region src/api/routes.d.ts
type ConnectionFetchMethod = 'GET' | 'HEAD' | 'POST';
type ConnectionRequestBodyMode = 'buffered' | 'streaming';
interface ConnectionFetchRoute {
  readonly path: string;
  readonly methods: readonly ConnectionFetchMethod[];
  readonly requestBody: ConnectionRequestBodyMode;
  readonly fetch: (request: Request) => Promise<Response>;
}
interface HostConnectionFetchLike {
  register(route: ConnectionFetchRoute): () => Promise<void> | void;
}
interface ConnectionContextLike {
  readonly connection: {
    readonly fetch: HostConnectionFetchLike;
  };
}
declare const TRANSLATION_ROUTE_PATHS: readonly ["/api/gaip-translation/grammarly-status", "/api/gaip-translation/grammarly-score", "/api/gaip-translation/rule-docs", "/api/gaip-translation/rule-docs-detail", "/api/gaip-translation/rule-docs-upload", "/api/gaip-translation/rule-docs-update", "/api/gaip-translation/rule-docs-toggle", "/api/gaip-translation/rule-docs-delete", "/api/gaip-translation/export-docx", "/api/gaip-translation/download"];
/**
 * Extracts the authenticated actor email from IAP or OAuth2 proxy headers,
 * falling back to `'local-user'` on Desktop or unauthenticated local setups.
 */
declare function extractActorEmail(headers: Headers): string;
/**
 * Builds a safe RFC-6266 / RFC-5987 `Content-Disposition: attachment` header
 * with both an ASCII fallback filename and UTF-8 `filename*`.
 */
declare function contentDispositionSafe(fileName: string): string;
interface TranslationRoutesDeps {
  ruleStore: RuleDocStore;
  tempStore: TempDocxStore;
  fetchImpl?: typeof fetch;
  lookup?: DnsLookupFn;
  grammarlyEnabled?: boolean;
}
/**
 * Creates the 7 exact-path HTTP route definitions for `@sungroup/gaip-translation` v0.2.0.
 */
declare function createTranslationRoutes(deps: TranslationRoutesDeps): ConnectionFetchRoute[];
/**
 * Registers all 7 exact-path routes on `ctx.connection.fetch` and returns a composite disposer.
 */
declare function registerTranslationRoutes(ctx: ConnectionContextLike, deps: TranslationRoutesDeps): () => Promise<void>;
//#endregion
//#region src/tools/index.d.ts
interface ToolsContextLike {
  readonly tools: {
    register(tool: ToolDefinition): () => void;
  };
}
interface TranslationToolsDeps {
  ruleStore: RuleDocStore;
  tempStore: TempDocxStore;
  llm: LlmTextRunner;
  fetchImpl?: typeof fetch;
  lookup?: DnsLookupFn;
  chromiumPath?: string;
}
/**
 * Builds the 7 global Host tool definitions for `@sungroup/gaip-translation` v0.3.0.
 */
declare function createTranslationTools(deps: TranslationToolsDeps): ToolDefinition[];
/**
 * Registers all 7 global Host tools on `ctx.tools` and returns a composite disposer.
 */
declare function registerTranslationTools(ctx: ToolsContextLike, deps: TranslationToolsDeps): () => void;
//#endregion
//#region src/index.d.ts
declare const name = "gaip-translation";
/**
 * Cordis v4 string-array service injection (never `{ required, optional }`).
 * `skills` is attached lazily via `ctx.inject(['skills'], ...)` inside `apply()`
 * so the plugin never stays `PENDING` on minimal profiles without the skill service.
 */
declare const inject: readonly ["tools", "connection", "storage", "llm", "agentDefaultModel"];
declare const Config: Schema<PluginConfig>;
/**
 * Host entrypoint for `@sungroup/gaip-translation` v0.2.0.
 * Initializes the document-first HybridRuleDocStore (Firestore REST v1 with local `ctx.storage.domain` fallback),
 * temporary `.docx` store with TTL cleanup, 7 exact-path HTTP routes, 5 global Host tools,
 * dynamic `dich` skill provider, and lightweight `agent/pre-step` auto-activation hook.
 */
declare function apply(ctx: Context, config?: PluginConfig): Promise<void>;
//#endregion
export { API_PREFIX, API_ROUTES, ApiRoute, AppliedRuleDocRef, AppliedRuleDocRefSchema, AssembledRuleContext, Config, type ConnectionFetchRoute, DocumentBlock, IndexedGlossaryRow, IndexedGlossaryRowSchema, IngestedWebDocument, LlmTextRunner, PANEL_ID, PLUGIN_ID, PluginConfig, PostCheckIssue, PostCheckResult, RuleDocFailedItem, RuleDocFormat, RuleDocFormatSchema, RuleDocImportItem, RuleDocImportReport, RuleDocRole, RuleDocRoleSchema, RuleDocSection, RuleDocSectionKind, RuleDocSectionKindSchema, RuleDocSectionPreview, RuleDocSectionPreviewSchema, RuleDocSectionSchema, RuleDocSkippedItem, RuleDocStore, RuleDocSummary, RuleDocSummarySchema, RuleDocUpdateRequest, RuleDocUpdateRequestSchema, RuleDocUploadRequest, RuleDocUploadRequestSchema, RuleDocument, RuleDocumentSchema, RuleStoreBackendKind, STORAGE_DOMAIN, TOOL_NAMES, TRANSLATION_PROVIDER_NAME, TRANSLATION_ROUTE_PATHS, TRANSLATION_SKILL_NAME, TRANSLATION_SYSTEM_PROMPT_SECTION, TRANSLATION_SYSTEM_PROMPT_TEXT, TempDocxMetadata, TempDocxStore, ToolName, TranslationResultPayload, TranslationSourceType, apply, buildDownloadUrl, contentDispositionSafe, createTranslationRoutes, createTranslationTools, detectRuleStoreIntent, detectTranslationIntent, extractActorEmail, inject, name, registerTranslationPreStepHook, registerTranslationRoutes, registerTranslationSkillProvider, registerTranslationSystemPrompt, registerTranslationTools, toRuleDocSummary };