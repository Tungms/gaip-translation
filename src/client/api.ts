import type {
  ContextProfile,
  GlossaryImportMode,
  LanguageRuleSet,
  TranslationResultPayload,
} from '../types.ts'
import type {
  AuditListResponse,
  ExportDocxResponse,
  GlossaryImportApiResponse,
  RulesListResponse,
  RulesMutateResponse,
} from './types.ts'

/** Relative API base (no leading slash) so Web base-path and Desktop gateways both resolve cleanly. */
export const API_BASE = 'api/gaip-translation'

export class ClientApiError extends Error {
  readonly status?: number
  readonly code: string

  constructor(message: string, code = 'API_ERROR', status?: number) {
    super(message)
    this.name = 'ClientApiError'
    this.code = code
    this.status = status
  }
}

async function requestJson<T>(
  endpoint: string,
  options: {
    method?: 'GET' | 'POST'
    body?: unknown
    signal?: AbortSignal
    allowErrorPayload?: boolean
  } = {},
): Promise<T> {
  const url = `${API_BASE}/${endpoint}`
  const method = options.method ?? 'GET'

  let res: Response
  try {
    res = await fetch(url, {
      method,
      headers: method === 'POST' ? { 'content-type': 'application/json' } : undefined,
      body: method === 'POST' ? JSON.stringify(options.body ?? {}) : undefined,
      signal: options.signal,
    })
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ClientApiError('Yêu cầu đã bị hủy.', 'ABORTED')
    }
    const detail = err instanceof Error && err.message ? err.message : String(err)
    throw new ClientApiError(
      `Không thể kết nối tới dịch vụ Kho quy tắc dịch trên GenAI Platform (${detail}).`,
      'NETWORK_ERROR',
    )
  }

  let parsed: unknown
  try {
    parsed = await res.json()
  } catch (_err) {
    if (!res.ok) {
      throw new ClientApiError(`Máy chủ phản hồi lỗi HTTP ${res.status}.`, 'HTTP_ERROR', res.status)
    }
    throw new ClientApiError('Phản hồi từ máy chủ không đúng định dạng JSON.', 'INVALID_JSON', res.status)
  }

  if (
    !options.allowErrorPayload &&
    parsed &&
    typeof parsed === 'object' &&
    'ok' in parsed &&
    (parsed as { ok: unknown }).ok === false
  ) {
    const record = parsed as { error?: unknown; errorCode?: unknown }
    const msg =
      typeof record.error === 'string' && record.error.trim()
        ? record.error.trim()
        : `Máy chủ phản hồi lỗi HTTP ${res.status}.`
    const code = typeof record.errorCode === 'string' ? record.errorCode : 'API_ERROR'
    throw new ClientApiError(msg, code, res.status)
  }

  if (!res.ok && !options.allowErrorPayload) {
    throw new ClientApiError(`Máy chủ phản hồi lỗi HTTP ${res.status}.`, 'HTTP_ERROR', res.status)
  }

  return parsed as T
}

export async function fetchRules(signal?: AbortSignal): Promise<RulesListResponse> {
  return requestJson<RulesListResponse>('rules', { method: 'GET', signal })
}

export async function saveLanguageRuleSet(
  ruleSet: LanguageRuleSet,
  signal?: AbortSignal,
): Promise<RulesMutateResponse> {
  return requestJson<RulesMutateResponse>('rules', {
    method: 'POST',
    body: { kind: 'language', ruleSet },
    signal,
  })
}

export async function saveContextProfile(
  langCode: string,
  profile: ContextProfile,
  signal?: AbortSignal,
): Promise<RulesMutateResponse> {
  return requestJson<RulesMutateResponse>('rules', {
    method: 'POST',
    body: { kind: 'context', langCode, profile },
    signal,
  })
}

export async function deleteLanguageRuleSet(
  langCode: string,
  signal?: AbortSignal,
): Promise<RulesMutateResponse> {
  return requestJson<RulesMutateResponse>('rules-delete', {
    method: 'POST',
    body: { kind: 'language', langCode },
    signal,
  })
}

export async function deleteContextProfile(
  langCode: string,
  contextId: string,
  signal?: AbortSignal,
): Promise<RulesMutateResponse> {
  return requestJson<RulesMutateResponse>('rules-delete', {
    method: 'POST',
    body: { kind: 'context', langCode, contextId },
    signal,
  })
}

export async function importGlossary(
  payload: {
    langCode: string
    contextId?: string
    format: 'csv' | 'json'
    mode: GlossaryImportMode
    content: string
  },
  signal?: AbortSignal,
): Promise<GlossaryImportApiResponse> {
  return requestJson<GlossaryImportApiResponse>('glossary-import', {
    method: 'POST',
    body: payload,
    signal,
    allowErrorPayload: true,
  })
}

export async function fetchAuditLog(
  limit = 50,
  signal?: AbortSignal,
): Promise<AuditListResponse> {
  const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)))
  return requestJson<AuditListResponse>(`audit?limit=${safeLimit}`, {
    method: 'GET',
    signal,
  })
}

export async function runTestTranslate(
  payload: {
    text: string
    targetLang: string
    contextId?: string
  },
  signal?: AbortSignal,
): Promise<TranslationResultPayload> {
  return requestJson<TranslationResultPayload>('test-translate', {
    method: 'POST',
    body: payload,
    signal,
    allowErrorPayload: true,
  })
}

export async function exportDocx(
  payload: {
    title?: string
    contentMarkdown: string
    targetLang: string
    fileName?: string
  },
  signal?: AbortSignal,
): Promise<ExportDocxResponse> {
  return requestJson<ExportDocxResponse>('export-docx', {
    method: 'POST',
    body: payload,
    signal,
  })
}

/**
 * Download a generated `.docx` file smoothly on both Web and Desktop
 * without opening a blank browser tab.
 */
export async function triggerDocxDownload(
  downloadId: string,
  fileName?: string,
  signal?: AbortSignal,
): Promise<void> {
  const url = `${API_BASE}/download?id=${encodeURIComponent(downloadId)}`
  let res: Response
  try {
    res = await fetch(url, { method: 'GET', signal })
  } catch (err) {
    const detail = err instanceof Error && err.message ? err.message : String(err)
    throw new ClientApiError(`Không thể tải tệp .docx (${detail}).`, 'DOWNLOAD_FAILED')
  }

  if (!res.ok) {
    throw new ClientApiError(`Không thể tải tệp .docx (HTTP ${res.status}).`, 'DOWNLOAD_FAILED', res.status)
  }

  const blob = await res.blob()
  const resolvedName =
    fileName && fileName.trim()
      ? fileName.trim().endsWith('.docx')
        ? fileName.trim()
        : `${fileName.trim()}.docx`
      : `translation-${downloadId.slice(0, 8)}.docx`

  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return
  }

  const objectUrl = URL.createObjectURL(blob)
  try {
    const anchor = document.createElement('a')
    anchor.href = objectUrl
    anchor.download = resolvedName
    anchor.style.display = 'none'
    document.body.appendChild(anchor)
    anchor.click()
    document.body.removeChild(anchor)
  } finally {
    setTimeout(() => {
      URL.revokeObjectURL(objectUrl)
    }, 1000)
  }
}

/** Trigger client-side download for exported CSV or JSON glossary files. */
export function triggerTextFileDownload(
  content: string,
  fileName: string,
  mimeType: string,
): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return
  }
  const blob = new Blob([content], { type: mimeType })
  const objectUrl = URL.createObjectURL(blob)
  try {
    const anchor = document.createElement('a')
    anchor.href = objectUrl
    anchor.download = fileName
    anchor.style.display = 'none'
    document.body.appendChild(anchor)
    anchor.click()
    document.body.removeChild(anchor)
  } finally {
    setTimeout(() => {
      URL.revokeObjectURL(objectUrl)
    }, 1000)
  }
}
