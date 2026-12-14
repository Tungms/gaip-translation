import { z } from 'zod'

// ---------------------------------------------------------------------------
// Plugin Constants
// ---------------------------------------------------------------------------

export const PLUGIN_ID = '@sungroup/gaip-translation' as const
export const PANEL_ID = 'gaip-translation' as const
export const STORAGE_DOMAIN = 'gaip_translation_rules' as const
export const API_PREFIX = '/api/gaip-translation' as const

export const TOOL_NAMES = {
  GET_RULES: 'translation_get_rules',
  TRANSLATE_TEXT: 'translation_translate_text',
  TRANSLATE_URL: 'translation_translate_url',
  TRANSLATE_DOCX: 'translation_translate_docx',
  EXPORT_DOCX: 'translation_export_docx',
} as const

export type ToolName = (typeof TOOL_NAMES)[keyof typeof TOOL_NAMES]

// ---------------------------------------------------------------------------
// Zod v4 Schemas — Two-Tier Translation Rule Store
// ---------------------------------------------------------------------------

export const GlossaryEntrySchema = z.object({
  id: z.string().trim().min(1),
  source: z.string().trim().min(1),
  target: z.string(),
  keepOriginal: z.boolean(),
  caseSensitive: z.boolean(),
  note: z.string().optional(),
})
export type GlossaryEntry = z.infer<typeof GlossaryEntrySchema>

export const DoNotUseEntrySchema = z.object({
  id: z.string().trim().min(1),
  term: z.string().trim().min(1),
  replacement: z.string().optional(),
  note: z.string().optional(),
})
export type DoNotUseEntry = z.infer<typeof DoNotUseEntrySchema>

export const TranslationExampleSchema = z.object({
  id: z.string().trim().min(1),
  source: z.string().trim().min(1),
  target: z.string().trim().min(1),
  note: z.string().optional(),
})
export type TranslationExample = z.infer<typeof TranslationExampleSchema>

export const ContextProfileSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  triggerKeywords: z.array(z.string().trim().min(1)),
  extraStyleGuidelines: z.array(z.string()),
  extraFormattingRules: z.array(z.string()),
  glossaryOverrides: z.array(GlossaryEntrySchema),
  doNotUseOverrides: z.array(DoNotUseEntrySchema),
  examples: z.array(TranslationExampleSchema),
  updatedBy: z.string().trim().min(1),
  updatedAt: z.string().trim().min(1),
})
export type ContextProfile = z.infer<typeof ContextProfileSchema>

export const LanguageRuleSetSchema = z.object({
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
  updatedAt: z.string().trim().min(1),
})
export type LanguageRuleSet = z.infer<typeof LanguageRuleSetSchema>

export const RuleAuditActionSchema = z.enum(['create', 'update', 'delete', 'import'])
export type RuleAuditAction = z.infer<typeof RuleAuditActionSchema>

export const RuleAuditEntrySchema = z.object({
  id: z.string().trim().min(1),
  timestamp: z.string().trim().min(1),
  actorEmail: z.string().trim().min(1),
  langCode: z.string().trim().min(1),
  contextId: z.string().trim().min(1).optional(),
  action: RuleAuditActionSchema,
  summary: z.string().trim().min(1),
})
export type RuleAuditEntry = z.infer<typeof RuleAuditEntrySchema>

// ---------------------------------------------------------------------------
// Effective Rules & Post-Check Contracts
// ---------------------------------------------------------------------------

export interface EffectiveRules {
  langCode: string
  displayName: string
  hasRuleSet: boolean
  contextId?: string
  contextName?: string
  styleGuidelines: string[]
  formattingRules: string[]
  doNotUse: DoNotUseEntry[]
  glossary: GlossaryEntry[]
  examples: TranslationExample[]
}

export interface PostCheckIssue {
  kind: 'do_not_use' | 'keep_original_missing'
  term: string
  replacement?: string
  count: number
  detail: string
}

export interface PostCheckResult {
  passed: boolean
  appliedGlossaryCount: number
  matchedGlossaryTerms: string[]
  issues: PostCheckIssue[]
}

// ---------------------------------------------------------------------------
// Ingestion & Translation Payload Contracts
// ---------------------------------------------------------------------------

export interface DocumentBlock {
  type: 'title' | 'heading' | 'paragraph' | 'list' | 'table'
  level?: number
  ordered?: boolean
  text?: string
  items?: string[]
  rows?: string[][]
}

export interface IngestedWebDocument {
  url: string
  title: string
  blocks: DocumentBlock[]
  markdown: string
  usedChromiumFallback: boolean
}

export type TranslationSourceType = 'text' | 'url' | 'docx' | 'gdocs'

export type TranslationResultPayload =
  | {
      ok: true
      sourceType: TranslationSourceType
      targetLang: string
      targetLangName: string
      contextId?: string
      contextName?: string
      hasRuleSet: boolean
      translatedText: string
      translatedMarkdown?: string
      title?: string
      sourceName?: string
      downloadId?: string
      downloadFileName?: string
      paragraphCount?: number
      postCheck: PostCheckResult
      notice?: string
    }
  | {
      ok: false
      errorCode: string
      error: string
      recoveryHint?: string
    }

// ---------------------------------------------------------------------------
// Storage, Import & Temp DOCX Contracts
// ---------------------------------------------------------------------------

export interface TempDocxMetadata {
  id: string
  fileName: string
  filePath: string
  createdAt: number
  expiresAt: number
  sizeBytes: number
}

export type GlossaryImportMode = 'merge' | 'replace'

export interface GlossaryImportResult {
  added: number
  updated: number
  skipped: number
  total: number
}

export type RuleStoreBackendKind = 'firestore' | 'local'

export interface PluginConfig {
  storageMode?: 'auto' | 'firestore' | 'local'
  gcpProjectId?: string
  firestoreDatabase?: string
  tempDocxTtlHours?: number
}

// ---------------------------------------------------------------------------
// Service Interfaces (Frozen for Wave 2 Parallel Workers)
// ---------------------------------------------------------------------------

export interface RuleStore {
  init(): Promise<void>
  close(): Promise<void>
  getBackendKind(): RuleStoreBackendKind
  listLanguages(): Promise<LanguageRuleSet[]>
  getLanguage(langCode: string): Promise<LanguageRuleSet | null>
  upsertLanguage(
    ruleSet: LanguageRuleSet,
    actorEmail: string,
    summary?: string,
  ): Promise<LanguageRuleSet>
  deleteLanguage(langCode: string, actorEmail: string): Promise<boolean>
  upsertContext(
    langCode: string,
    profile: ContextProfile,
    actorEmail: string,
    summary?: string,
  ): Promise<LanguageRuleSet>
  deleteContext(
    langCode: string,
    contextId: string,
    actorEmail: string,
  ): Promise<LanguageRuleSet | null>
  importGlossary(
    langCode: string,
    contextId: string | undefined,
    entries: GlossaryEntry[],
    mode: GlossaryImportMode,
    actorEmail: string,
  ): Promise<GlossaryImportResult>
  listAudit(limit?: number): Promise<RuleAuditEntry[]>
  onChange(listener: () => void): () => void
}

export interface LlmTextRunner {
  generateText(opts: {
    system: string
    prompt: string
    temperature?: number
    maxTokens?: number
    signal?: AbortSignal
  }): Promise<string>
}

export interface TempDocxStore {
  save(buffer: Uint8Array, fileName: string): Promise<TempDocxMetadata>
  get(id: string): Promise<{ meta: TempDocxMetadata; buffer: Uint8Array } | null>
  cleanupExpired(): Promise<number>
  startCleanupTimer(): () => void
}
