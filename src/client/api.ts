import type { RuleDocUpdateRequest, RuleDocUploadRequest } from '../types.ts'
import type {
  ExportDocxResponse,
  RuleDocDetailResponse,
  RuleDocMutateResponse,
  RuleDocsListResponse,
  RuleDocUpdateResponse,
  RuleDocUploadResponse,
} from './types.ts'

/** Relative API base (no leading slash) so Web base-path and Desktop gateways both resolve cleanly. */
export const API_BASE = 'api/gaip-translation'

export class ClientApiError extends Error {
  readonly status?: number
  readonly code: string
  readonly recoveryHint?: string

  constructor(message: string, code = 'API_ERROR', status?: number, recoveryHint?: string) {
    super(message)
    this.name = 'ClientApiError'
    this.code = code
    this.status = status
    this.recoveryHint = recoveryHint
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
    throw new ClientApiError(
      'Phản hồi từ máy chủ không đúng định dạng JSON.',
      'INVALID_JSON',
      res.status,
    )
  }

  if (
    !options.allowErrorPayload &&
    parsed &&
    typeof parsed === 'object' &&
    'ok' in parsed &&
    (parsed as { ok: unknown }).ok === false
  ) {
    const record = parsed as { error?: unknown; errorCode?: unknown; recoveryHint?: unknown }
    const msg =
      typeof record.error === 'string' && record.error.trim()
        ? record.error.trim()
        : `Máy chủ phản hồi lỗi HTTP ${res.status}.`
    const code = typeof record.errorCode === 'string' ? record.errorCode : 'API_ERROR'
    const hint =
      typeof record.recoveryHint === 'string' && record.recoveryHint.trim()
        ? record.recoveryHint.trim()
        : undefined
    throw new ClientApiError(msg, code, res.status, hint)
  }

  if (!res.ok && !options.allowErrorPayload) {
    throw new ClientApiError(`Máy chủ phản hồi lỗi HTTP ${res.status}.`, 'HTTP_ERROR', res.status)
  }

  return parsed as T
}

/** Fetch all rule document summaries from the store. */
export async function fetchRuleDocs(signal?: AbortSignal): Promise<RuleDocsListResponse> {
  return requestJson<RuleDocsListResponse>('rule-docs', { method: 'GET', signal })
}

/** Fetch a full rule document including extracted sections and indexed terms. */
export async function fetchRuleDocDetail(
  id: string,
  signal?: AbortSignal,
): Promise<RuleDocDetailResponse> {
  return requestJson<RuleDocDetailResponse>(
    `rule-docs-detail?id=${encodeURIComponent(id)}`,
    { method: 'GET', signal },
  )
}

/** Upload or replace a rule document (.docx, .md, .txt, .xlsx, .zip) or public Google Docs URL. */
export async function uploadRuleDoc(
  payload: RuleDocUploadRequest,
  signal?: AbortSignal,
): Promise<RuleDocUploadResponse> {
  return requestJson<RuleDocUploadResponse>('rule-docs-upload', {
    method: 'POST',
    body: payload,
    signal,
    allowErrorPayload: true,
  })
}

/** Update metadata (title, language pair, role, enabled) of an existing rule document. */
export async function updateRuleDoc(
  payload: RuleDocUpdateRequest,
  signal?: AbortSignal,
): Promise<RuleDocUpdateResponse> {
  return requestJson<RuleDocUpdateResponse>('rule-docs-update', {
    method: 'POST',
    body: payload,
    signal,
  })
}

/** Toggle enabled/disabled status of a rule document. */
export async function toggleRuleDoc(
  id: string,
  enabled: boolean,
  signal?: AbortSignal,
): Promise<RuleDocMutateResponse> {
  return requestJson<RuleDocMutateResponse>('rule-docs-toggle', {
    method: 'POST',
    body: { id, enabled },
    signal,
  })
}

/** Delete a rule document from the store. */
export async function deleteRuleDoc(
  id: string,
  signal?: AbortSignal,
): Promise<RuleDocMutateResponse> {
  return requestJson<RuleDocMutateResponse>('rule-docs-delete', {
    method: 'POST',
    body: { id },
    signal,
  })
}

/** Export translated markdown/text to a downloadable `.docx` file on demand. */
export async function exportDocxOnDemand(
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
    throw new ClientApiError(
      `Không thể tải tệp .docx (HTTP ${res.status}).`,
      'DOWNLOAD_FAILED',
      res.status,
    )
  }

  const blob = await res.blob()
  const resolvedName =
    fileName && fileName.trim()
      ? fileName.trim().endsWith('.docx')
        ? fileName.trim()
        : `${fileName.trim()}.docx`
      : `translation-${downloadId.slice(0, 8)}.docx`

  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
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

/**
 * Read a browser File into a Base64 string using 8192-byte chunks
 * so large `.docx` files never trigger a call-stack overflow.
 */
export async function fileToBase64(file: File): Promise<string> {
  const buffer = await file.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  if (typeof btoa !== 'function') {
    return Buffer.from(bytes).toString('base64')
  }
  const chunkSize = 8192
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length))
    binary += String.fromCharCode(...chunk)
  }
  return btoa(binary)
}

/** Return whether an administrator configured the Grammarly integration. */
export async function grammarlyStatus(): Promise<{ ok: true; configured: boolean }> {
  return requestJson('grammarly-status')
}

/** Submit a translation only after the user requests a score. */
export async function scoreTranslation(payload: { targetLang: string; text?: string; downloadId?: string }): Promise<{ ok: true; score: number }> {
  return requestJson('grammarly-score', { method: 'POST', body: payload })
}
