import type {
  GlossaryImportResult,
  LanguageRuleSet,
  RuleAuditEntry,
  RuleStoreBackendKind,
} from '../types.ts'

export type DashboardTabId = 'languages' | 'glossary' | 'testAndAudit'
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
  register?: (namespace: string, dicts: Record<string, Record<string, string>>) => (() => void) | void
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

export interface ClientContext {
  slots: ClientSlotsService
  layout?: ClientLayoutService
  locale?: ClientLocaleService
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

export interface RulesListResponse {
  ok: true
  backend: RuleStoreBackendKind
  actorEmail: string
  languages: LanguageRuleSet[]
}

export interface RulesMutateResponse {
  ok: true
  languages: LanguageRuleSet[]
}

export interface GlossaryImportErrorItem {
  line: number
  message: string
}

export type GlossaryImportApiResponse =
  | {
      ok: true
      stats: GlossaryImportResult
      languages: LanguageRuleSet[]
    }
  | {
      ok: false
      error: string
      errors?: GlossaryImportErrorItem[]
    }

export interface AuditListResponse {
  ok: true
  entries: RuleAuditEntry[]
}

export interface ExportDocxResponse {
  ok: true
  downloadId: string
  fileName: string
  sizeBytes: number
}

export type TranslatorFn = (
  key: string,
  params?: Record<string, string | number>,
) => string
