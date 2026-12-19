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
  IMPORT_RULE: 'translation_import_rule',
  MANAGE_RULES: 'translation_manage_rules',
} as const

export type ToolName = (typeof TOOL_NAMES)[keyof typeof TOOL_NAMES]

export const API_ROUTES = {
  RULE_DOCS: '/api/gaip-translation/rule-docs',
  RULE_DOCS_DETAIL: '/api/gaip-translation/rule-docs-detail',
  RULE_DOCS_UPLOAD: '/api/gaip-translation/rule-docs-upload',
  RULE_DOCS_UPDATE: '/api/gaip-translation/rule-docs-update',
  RULE_DOCS_TOGGLE: '/api/gaip-translation/rule-docs-toggle',
  RULE_DOCS_DELETE: '/api/gaip-translation/rule-docs-delete',
  EXPORT_DOCX: '/api/gaip-translation/export-docx',
  DOWNLOAD: '/api/gaip-translation/download',
  GRAMMARLY_STATUS: '/api/gaip-translation/grammarly-status',
  GRAMMARLY_SCORE: '/api/gaip-translation/grammarly-score',
} as const

export type ApiRoute = (typeof API_ROUTES)[keyof typeof API_ROUTES]

// ---------------------------------------------------------------------------
// Zod v4 Schemas — Document-First Rule Store (v0.2.0)
// ---------------------------------------------------------------------------

export const RuleDocRoleSchema = z.enum(['rule', 'reference'])
export type RuleDocRole = z.infer<typeof RuleDocRoleSchema>

export const RuleDocFormatSchema = z.enum(['docx', 'md', 'txt', 'xlsx', 'gdocs'])
export type RuleDocFormat = z.infer<typeof RuleDocFormatSchema>

export const RuleDocSectionKindSchema = z.enum([
  'core',
  'glossary',
  'sensitive',
  'prompt',
  'general',
])
export type RuleDocSectionKind = z.infer<typeof RuleDocSectionKindSchema>

export const RuleDocSectionSchema = z.object({
  id: z.string().trim().min(1),
  heading: z.string().trim().min(1),
  level: z.number().int().min(0).max(6),
  markdown: z.string(),
  chars: z.number().int().min(0),
  tablesCount: z.number().int().min(0),
  tableRowsCount: z.number().int().min(0),
  kind: RuleDocSectionKindSchema,
})
export type RuleDocSection = z.infer<typeof RuleDocSectionSchema>

export const IndexedGlossaryRowSchema = z.object({
  source: z.string().trim().min(1),
  target: z.string(),
  targetLang: z.string().trim().min(1).max(16).optional(),
  targetsByLang: z.record(z.string(), z.string()).optional(),
  avoid: z.string().optional(),
  avoidByLang: z.record(z.string(), z.string()).optional(),
  note: z.string().optional(),
  sectionHeading: z.string().trim().min(1),
  keepOriginal: z.boolean(),
})
export type IndexedGlossaryRow = z.infer<typeof IndexedGlossaryRowSchema>

export const RuleDocumentSchema = z.object({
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
  updatedAt: z.string().trim().min(1),
})
export type RuleDocument = z.infer<typeof RuleDocumentSchema>

export const RuleDocSectionPreviewSchema = z.object({
  id: z.string().trim().min(1),
  heading: z.string().trim().min(1),
  level: z.number().int().min(0).max(6),
  chars: z.number().int().min(0),
  tablesCount: z.number().int().min(0),
  tableRowsCount: z.number().int().min(0),
  kind: RuleDocSectionKindSchema,
})
export type RuleDocSectionPreview = z.infer<typeof RuleDocSectionPreviewSchema>

export const RuleDocSummarySchema = z.object({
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
  updatedAt: z.string().trim().min(1),
})
export type RuleDocSummary = z.infer<typeof RuleDocSummarySchema>

export const AppliedRuleDocRefSchema = z.object({
  id: z.string().trim().min(1),
  title: z.string().trim().min(1),
  fileName: z.string().trim().min(1),
  role: RuleDocRoleSchema,
  sourceLang: z.string().trim().min(1).max(16),
  targetLang: z.string().trim().min(1).max(16),
  detectedModes: z.array(z.string().trim().min(1)),
})
export type AppliedRuleDocRef = z.infer<typeof AppliedRuleDocRefSchema>

export const RuleDocUploadRequestSchema = z.object({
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
  googleDocsUrl: z.string().trim().min(1).optional(),
})
export type RuleDocUploadRequest = z.infer<typeof RuleDocUploadRequestSchema>

export const RuleDocUpdateRequestSchema = z.object({
  id: z.string().trim().min(1, 'Thiếu mã tài liệu cần cập nhật.'),
  title: z.string().trim().min(1).optional(),
  sourceLang: z.string().trim().min(1).max(16).optional(),
  targetLang: z.string().trim().min(1).max(16).optional(),
  role: RuleDocRoleSchema.optional(),
  enabled: z.boolean().optional(),
})
export type RuleDocUpdateRequest = z.infer<typeof RuleDocUpdateRequestSchema>

export interface RuleDocImportItem {
  status: 'imported' | 'updated'
  docId: string
  title: string
  fileName: string
  format: RuleDocFormat
  sourceLang: string
  targetLang: string
  role: RuleDocRole
  enabled: boolean
  sectionsCount: number
  tablesCount: number
  glossaryCount: number
  detectedModes: string[]
}

export interface RuleDocSkippedItem {
  fileName: string
  reason: string
}

export interface RuleDocFailedItem {
  fileName: string
  errorCode: string
  error: string
  recoveryHint?: string
}

export interface RuleDocImportReport {
  ok: boolean
  imported: RuleDocImportItem[]
  updated: RuleDocImportItem[]
  skipped: RuleDocSkippedItem[]
  failed: RuleDocFailedItem[]
  warnings: string[]
  totalProcessed: number
}

// ---------------------------------------------------------------------------
// Assembled Rule Context & Post-Check Contracts
// ---------------------------------------------------------------------------

export interface AssembledRuleContext {
  sourceLang: string
  targetLang: string
  targetLangName: string
  requestedMode?: string
  hasRuleDocs: boolean
  appliedDocs: AppliedRuleDocRef[]
  systemInstructions: string
  matchedTerms: IndexedGlossaryRow[]
  avoidTerms: Array<{
    term: string
    replacement?: string
    sectionHeading: string
  }>
  expectsNotesToVerify: boolean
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
      sourceLang?: string
      targetLang: string
      targetLangName: string
      mode?: string
      hasRuleSet: boolean
      appliedRuleDocs: AppliedRuleDocRef[]
      translatedText: string
      translatedMarkdown?: string
      notesToVerify?: string[]
      title?: string
      sourceName?: string
      downloadId?: string
      downloadFileName?: string
      downloadUrl?: string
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
// Storage & Temp DOCX Contracts
// ---------------------------------------------------------------------------

export interface TempDocxMetadata {
  id: string
  fileName: string
  filePath: string
  createdAt: number
  expiresAt: number
  sizeBytes: number
}

export type RuleStoreBackendKind = 'firestore' | 'local'

export interface PluginConfig {
  grammarlyEnabled?: boolean;
  storageMode?: 'auto' | 'firestore' | 'local'
  gcpProjectId?: string
  firestoreDatabase?: string
  tempDocxTtlHours?: number
}

// ---------------------------------------------------------------------------
// Service Interfaces (Frozen for Wave 2 Parallel Workers)
// ---------------------------------------------------------------------------

export interface RuleDocStore {
  init(): Promise<void>
  close(): Promise<void>
  getBackendKind(): RuleStoreBackendKind
  listDocs(filter?: {
    targetLang?: string
    sourceLang?: string
    enabledOnly?: boolean
  }): Promise<RuleDocument[]>
  listSummaries(filter?: {
    targetLang?: string
    sourceLang?: string
  }): Promise<RuleDocSummary[]>
  getDoc(id: string): Promise<RuleDocument | null>
  upsertDoc(doc: RuleDocument): Promise<RuleDocument>
  setEnabled(
    id: string,
    enabled: boolean,
    actorEmail: string,
  ): Promise<RuleDocument | null>
  deleteDoc(id: string): Promise<boolean>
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

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build the direct browser download URL for a temporary `.docx` artifact. */
export function buildDownloadUrl(downloadId: string): string {
  return `${API_ROUTES.DOWNLOAD}?id=${encodeURIComponent(downloadId)}`
}

/** Project a full RuleDocument into its lightweight RuleDocSummary representation. */
export function toRuleDocSummary(doc: RuleDocument): RuleDocSummary {
  const sectionsPreview: RuleDocSectionPreview[] = doc.sections.map((section) => ({
    id: section.id,
    heading: section.heading,
    level: section.level,
    chars: section.chars,
    tablesCount: section.tablesCount,
    tableRowsCount: section.tableRowsCount,
    kind: section.kind,
  }))

  return {
    id: doc.id,
    title: doc.title,
    fileName: doc.fileName,
    sourceLang: doc.sourceLang,
    targetLang: doc.targetLang,
    role: doc.role,
    format: doc.format,
    ...(doc.sourceUrl !== undefined ? { sourceUrl: doc.sourceUrl } : {}),
    enabled: doc.enabled,
    detectedModes: [...doc.detectedModes],
    totalChars: doc.totalChars,
    sectionsCount: doc.sectionsCount,
    tablesCount: doc.tablesCount,
    tableRowsCount: doc.tableRowsCount,
    termsCount: doc.indexedTerms.length,
    sectionsPreview,
    updatedBy: doc.updatedBy,
    updatedAt: doc.updatedAt,
  }
}
