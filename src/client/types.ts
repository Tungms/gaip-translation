import type {
  RuleDocImportReport,
  RuleDocSummary,
  RuleDocument,
  RuleStoreBackendKind,
} from '../types.ts'

export type SupportedLocale = 'vi' | 'en'

export interface ClientLayoutService {
  selectPanel?: (panelId: string | null) => void
}

export interface ClientLocaleSnapshot {
  active?: string
  revision?: number
}

export interface ClientLocaleService {
  getLocale?: () => string
  getLanguage?: () => string
  language?: string
  getSnapshot?: () => ClientLocaleSnapshot
  subscribe?: (listener: () => void) => () => void
  register?: (
    namespace: string,
    dicts: Record<string, Record<string, string>>,
  ) => (() => void) | void
  bind?: (namespace: string) => (key: string, params?: Record<string, string | number>) => string
  t?: (key: string, params?: Record<string, string | number>) => string
}

export interface ClientSlotsService {
  inject?: (slotName: string, fn: () => unknown) => void
  register: (
    meta: {
      name: string
      key?: string
      id?: string
      order?: number
      label?: string | (() => string)
      locale?: string
    },
    component: unknown,
  ) => () => void
}

export interface ClientUiConversationService {
  events?: {
    register: (definition: unknown) => () => void
  }
}

export interface ClientContext {
  slots: ClientSlotsService
  layout?: ClientLayoutService
  locale?: ClientLocaleService
  uiConversation?: ClientUiConversationService
  get?: (name: string) => unknown
  on?: (event: string, listener: (...args: unknown[]) => void) => () => void
  effect?: (fn: () => (() => void) | void, label?: string) => void
}

export interface ToolCardBlock {
  isError?: boolean
  content?: unknown
  meta?: Record<string, unknown> | null
  name?: string
  args?: Record<string, unknown> | string | null
  call?: {
    name?: string
    args?: Record<string, unknown> | string | null
  }
}

export interface ToolCardProps {
  phase?: 'preparing' | 'start' | 'result' | string
  toolName?: string
  callId?: string
  block?: ToolCardBlock | null
}

export interface RuleDocsListResponse {
  ok: true
  backend: RuleStoreBackendKind
  actorEmail: string
  docs: RuleDocSummary[]
}

export interface RuleDocDetailResponse {
  ok: true
  doc: RuleDocument
}

export type RuleDocUploadResponse =
  | {
      ok: true
      isBatch?: boolean
      action?: 'imported' | 'updated'
      doc?: RuleDocSummary
      report?: RuleDocImportReport
      docs: RuleDocSummary[]
    }
  | {
      ok: false
      isBatch?: boolean
      error: string
      recoveryHint?: string
      errorCode?: string
      report?: RuleDocImportReport
      docs?: RuleDocSummary[]
    }

export interface RuleDocUpdateResponse {
  ok: true
  doc: RuleDocSummary
  docs: RuleDocSummary[]
}

export interface RuleDocMutateResponse {
  ok: true
  docs: RuleDocSummary[]
}

export interface ExportDocxResponse {
  ok: true
  downloadId: string
  downloadUrl?: string
  fileName: string
  sizeBytes: number
}

export type TranslatorFn = (
  key: string,
  params?: Record<string, string | number>,
) => string
