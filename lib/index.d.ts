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
};
type ToolName = (typeof TOOL_NAMES)[keyof typeof TOOL_NAMES];
declare const GlossaryEntrySchema: z.ZodObject<{
  id: z.ZodString;
  source: z.ZodString;
  target: z.ZodString;
  keepOriginal: z.ZodBoolean;
  caseSensitive: z.ZodBoolean;
  note: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
type GlossaryEntry = z.infer<typeof GlossaryEntrySchema>;
declare const DoNotUseEntrySchema: z.ZodObject<{
  id: z.ZodString;
  term: z.ZodString;
  replacement: z.ZodOptional<z.ZodString>;
  note: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
type DoNotUseEntry = z.infer<typeof DoNotUseEntrySchema>;
declare const TranslationExampleSchema: z.ZodObject<{
  id: z.ZodString;
  source: z.ZodString;
  target: z.ZodString;
  note: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
type TranslationExample = z.infer<typeof TranslationExampleSchema>;
declare const ContextProfileSchema: z.ZodObject<{
  id: z.ZodString;
  name: z.ZodString;
  triggerKeywords: z.ZodArray<z.ZodString>;
  extraStyleGuidelines: z.ZodArray<z.ZodString>;
  extraFormattingRules: z.ZodArray<z.ZodString>;
  glossaryOverrides: z.ZodArray<z.ZodObject<{
    id: z.ZodString;
    source: z.ZodString;
    target: z.ZodString;
    keepOriginal: z.ZodBoolean;
    caseSensitive: z.ZodBoolean;
    note: z.ZodOptional<z.ZodString>;
  }, z.core.$strip>>;
  doNotUseOverrides: z.ZodArray<z.ZodObject<{
    id: z.ZodString;
    term: z.ZodString;
    replacement: z.ZodOptional<z.ZodString>;
    note: z.ZodOptional<z.ZodString>;
  }, z.core.$strip>>;
  examples: z.ZodArray<z.ZodObject<{
    id: z.ZodString;
    source: z.ZodString;
    target: z.ZodString;
    note: z.ZodOptional<z.ZodString>;
  }, z.core.$strip>>;
  updatedBy: z.ZodString;
  updatedAt: z.ZodString;
}, z.core.$strip>;
type ContextProfile = z.infer<typeof ContextProfileSchema>;
declare const LanguageRuleSetSchema: z.ZodObject<{
  langCode: z.ZodString;
  displayName: z.ZodString;
  enabled: z.ZodBoolean;
  styleGuidelines: z.ZodArray<z.ZodString>;
  formattingRules: z.ZodArray<z.ZodString>;
  doNotUse: z.ZodArray<z.ZodObject<{
    id: z.ZodString;
    term: z.ZodString;
    replacement: z.ZodOptional<z.ZodString>;
    note: z.ZodOptional<z.ZodString>;
  }, z.core.$strip>>;
  glossary: z.ZodArray<z.ZodObject<{
    id: z.ZodString;
    source: z.ZodString;
    target: z.ZodString;
    keepOriginal: z.ZodBoolean;
    caseSensitive: z.ZodBoolean;
    note: z.ZodOptional<z.ZodString>;
  }, z.core.$strip>>;
  examples: z.ZodArray<z.ZodObject<{
    id: z.ZodString;
    source: z.ZodString;
    target: z.ZodString;
    note: z.ZodOptional<z.ZodString>;
  }, z.core.$strip>>;
  contexts: z.ZodArray<z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    triggerKeywords: z.ZodArray<z.ZodString>;
    extraStyleGuidelines: z.ZodArray<z.ZodString>;
    extraFormattingRules: z.ZodArray<z.ZodString>;
    glossaryOverrides: z.ZodArray<z.ZodObject<{
      id: z.ZodString;
      source: z.ZodString;
      target: z.ZodString;
      keepOriginal: z.ZodBoolean;
      caseSensitive: z.ZodBoolean;
      note: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
    doNotUseOverrides: z.ZodArray<z.ZodObject<{
      id: z.ZodString;
      term: z.ZodString;
      replacement: z.ZodOptional<z.ZodString>;
      note: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
    examples: z.ZodArray<z.ZodObject<{
      id: z.ZodString;
      source: z.ZodString;
      target: z.ZodString;
      note: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
    updatedBy: z.ZodString;
    updatedAt: z.ZodString;
  }, z.core.$strip>>;
  updatedBy: z.ZodString;
  updatedAt: z.ZodString;
}, z.core.$strip>;
type LanguageRuleSet = z.infer<typeof LanguageRuleSetSchema>;
declare const RuleAuditActionSchema: z.ZodEnum<{
  create: "create";
  update: "update";
  delete: "delete";
  import: "import";
}>;
type RuleAuditAction = z.infer<typeof RuleAuditActionSchema>;
declare const RuleAuditEntrySchema: z.ZodObject<{
  id: z.ZodString;
  timestamp: z.ZodString;
  actorEmail: z.ZodString;
  langCode: z.ZodString;
  contextId: z.ZodOptional<z.ZodString>;
  action: z.ZodEnum<{
    create: "create";
    update: "update";
    delete: "delete";
    import: "import";
  }>;
  summary: z.ZodString;
}, z.core.$strip>;
type RuleAuditEntry = z.infer<typeof RuleAuditEntrySchema>;
interface EffectiveRules {
  langCode: string;
  displayName: string;
  hasRuleSet: boolean;
  contextId?: string;
  contextName?: string;
  styleGuidelines: string[];
  formattingRules: string[];
  doNotUse: DoNotUseEntry[];
  glossary: GlossaryEntry[];
  examples: TranslationExample[];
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
  targetLang: string;
  targetLangName: string;
  contextId?: string;
  contextName?: string;
  hasRuleSet: boolean;
  translatedText: string;
  translatedMarkdown?: string;
  title?: string;
  sourceName?: string;
  downloadId?: string;
  downloadFileName?: string;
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
type GlossaryImportMode = 'merge' | 'replace';
interface GlossaryImportResult {
  added: number;
  updated: number;
  skipped: number;
  total: number;
}
type RuleStoreBackendKind = 'firestore' | 'local';
interface PluginConfig {
  storageMode?: 'auto' | 'firestore' | 'local';
  gcpProjectId?: string;
  firestoreDatabase?: string;
  tempDocxTtlHours?: number;
}
interface RuleStore {
  init(): Promise<void>;
  close(): Promise<void>;
  getBackendKind(): RuleStoreBackendKind;
  listLanguages(): Promise<LanguageRuleSet[]>;
  getLanguage(langCode: string): Promise<LanguageRuleSet | null>;
  upsertLanguage(ruleSet: LanguageRuleSet, actorEmail: string, summary?: string): Promise<LanguageRuleSet>;
  deleteLanguage(langCode: string, actorEmail: string): Promise<boolean>;
  upsertContext(langCode: string, profile: ContextProfile, actorEmail: string, summary?: string): Promise<LanguageRuleSet>;
  deleteContext(langCode: string, contextId: string, actorEmail: string): Promise<LanguageRuleSet | null>;
  importGlossary(langCode: string, contextId: string | undefined, entries: GlossaryEntry[], mode: GlossaryImportMode, actorEmail: string): Promise<GlossaryImportResult>;
  listAudit(limit?: number): Promise<RuleAuditEntry[]>;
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
interface PreStepContextLike {
  on(event: 'agent/pre-step', listener: (payload: PreStepPayloadLike, next: () => Promise<PreStepDecisionLike>) => Promise<PreStepDecisionLike>): () => void;
}
/**
 * Detects natural Vietnamese/English translation requests while avoiding false positives
 * on unrelated Vietnamese compounds such as "dịch vụ", "giao dịch", "chiến dịch", "dịch bệnh".
 */
declare function detectTranslationIntent(text: string): boolean;
/**
 * Registers the dynamic `dich` skill provider on `ctx.skills` and automatically
 * invalidates the skill catalog whenever `ruleStore` changes.
 */
declare function registerTranslationSkillProvider(ctx: SkillsContextLike, ruleStore: RuleStore): () => void;
/**
 * Registers the lightweight `agent/pre-step` waterfall hook that injects a short
 * `<system-reminder>` ONLY when the latest user message expresses translation intent
 * and no `translation_*` tool has run in the current turn yet.
 * Works across all presets (`minimal`, `standard`, `ptc`, `genai`).
 */
declare function registerTranslationPreStepHook(ctx: PreStepContextLike, ruleStore: RuleStore): () => void;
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
declare const TRANSLATION_ROUTE_PATHS: readonly ["/api/gaip-translation/rules", "/api/gaip-translation/rules-delete", "/api/gaip-translation/glossary-import", "/api/gaip-translation/audit", "/api/gaip-translation/test-translate", "/api/gaip-translation/export-docx", "/api/gaip-translation/download"];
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
  ruleStore: RuleStore;
  tempStore: TempDocxStore;
  llm: LlmTextRunner;
}
/**
 * Creates the 7 exact-path HTTP route definitions for `@sungroup/gaip-translation`.
 */
declare function createTranslationRoutes(deps: TranslationRoutesDeps): ConnectionFetchRoute[];
/**
 * Registers all 7 exact-path routes on `ctx.connection.fetch` and returns a composite disposer.
 */
declare function registerTranslationRoutes(ctx: ConnectionContextLike, deps: TranslationRoutesDeps): () => Promise<void>;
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
//#region src/tools/index.d.ts
interface ToolsContextLike {
  readonly tools: {
    register(tool: ToolDefinition): () => void;
  };
}
interface TranslationToolsDeps {
  ruleStore: RuleStore;
  tempStore: TempDocxStore;
  llm: LlmTextRunner;
  fetchImpl?: typeof fetch;
  lookup?: DnsLookupFn;
  chromiumPath?: string;
}
/**
 * Builds the 5 global Host tool definitions for `@sungroup/gaip-translation`.
 */
declare function createTranslationTools(deps: TranslationToolsDeps): ToolDefinition[];
/**
 * Registers all 5 global Host tools on `ctx.tools` and returns a composite disposer.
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
 * Host entrypoint for `@sungroup/gaip-translation`.
 * Initializes the two-tier RuleStore (Firestore REST v1 with local `ctx.storage.domain` fallback),
 * temporary `.docx` store with TTL cleanup, 7 exact-path HTTP routes, 5 global Host tools,
 * dynamic `dich` skill provider, and lightweight `agent/pre-step` auto-activation hook.
 */
declare function apply(ctx: Context, config?: PluginConfig): Promise<void>;
//#endregion
export { API_PREFIX, Config, type ConnectionFetchRoute, ContextProfile, ContextProfileSchema, DoNotUseEntry, DoNotUseEntrySchema, DocumentBlock, EffectiveRules, GlossaryEntry, GlossaryEntrySchema, GlossaryImportMode, GlossaryImportResult, IngestedWebDocument, LanguageRuleSet, LanguageRuleSetSchema, LlmTextRunner, PANEL_ID, PLUGIN_ID, PluginConfig, PostCheckIssue, PostCheckResult, RuleAuditAction, RuleAuditActionSchema, RuleAuditEntry, RuleAuditEntrySchema, RuleStore, RuleStoreBackendKind, STORAGE_DOMAIN, TOOL_NAMES, TRANSLATION_PROVIDER_NAME, TRANSLATION_ROUTE_PATHS, TRANSLATION_SKILL_NAME, TempDocxMetadata, TempDocxStore, ToolName, TranslationExample, TranslationExampleSchema, TranslationResultPayload, TranslationSourceType, apply, contentDispositionSafe, createTranslationRoutes, createTranslationTools, detectTranslationIntent, extractActorEmail, inject, name, registerTranslationPreStepHook, registerTranslationRoutes, registerTranslationSkillProvider, registerTranslationTools };