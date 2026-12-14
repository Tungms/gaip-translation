import { IngestError, safeFetchBuffer } from './ssrf.ts'
import type { DnsLookupFn } from './ssrf.ts'

export interface ParsedGoogleDocsUrl {
  docId: string
  exportDocxUrl: string
}

export interface FetchGoogleDocsOptions {
  signal?: AbortSignal
  maxBytes?: number
  timeoutMs?: number
  fetchImpl?: typeof fetch
  lookup?: DnsLookupFn
}

export interface FetchedGoogleDocResult {
  docId: string
  fileName: string
  buffer: Uint8Array
}

const GDOCS_PATH_RE = /^\/document\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)(?:\/|$)/

const GDOCS_RECOVERY_HINT =
  'Hãy bật tạm quyền chia sẻ "Anyone with the link (Viewer)" trên Google Docs, hoặc vào Google Docs chọn File → Download → Microsoft Word (.docx) rồi kéo thả tệp .docx trực tiếp vào khung chat.'

/**
 * Parses standard Google Docs document URLs into document ID and DOCX export URL.
 * Returns `null` if the URL is not a recognized Google Docs document link.
 */
export function parseGoogleDocsUrl(url: string): ParsedGoogleDocsUrl | null {
  let parsed: URL
  try {
    parsed = new URL(url.trim())
  } catch {
    return null
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null
  }
  if (parsed.hostname.toLowerCase() !== 'docs.google.com') {
    return null
  }

  const match = GDOCS_PATH_RE.exec(parsed.pathname)
  if (!match?.[1]) return null

  const docId = match[1]
  // Exclude published-to-web URLs (/document/d/e/2PACX-...) which do not support /export?format=docx.
  if (docId === 'e') return null

  return {
    docId,
    exportDocxUrl: `https://docs.google.com/document/d/${docId}/export?format=docx`,
  }
}

/**
 * Returns `true` when `url` is a recognized Google Docs document link.
 */
export function isGoogleDocsUrl(url: string): boolean {
  return parseGoogleDocsUrl(url) !== null
}

function hasZipMagicBytes(buffer: Uint8Array): boolean {
  return (
    buffer.byteLength >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  )
}

function isAccountsGoogleUrl(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase()
    return host === 'accounts.google.com' || host.endsWith('.accounts.google.com')
  } catch {
    return false
  }
}

function sanitizeFileName(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/[\r\n\0]/g, '')
    .replace(/[/\\]+/g, '_')
    .trim()
  if (!cleaned) return fallback
  return cleaned.toLowerCase().endsWith('.docx') ? cleaned : `${cleaned}.docx`
}

/**
 * Extracts a suggested `.docx` filename from a `Content-Disposition` header,
 * preferring RFC 5987 `filename*=` UTF-8 encoding over plain `filename=`.
 */
export function extractFileNameFromContentDisposition(
  headerValue: string | null,
  fallback: string,
): string {
  if (!headerValue) return fallback

  // RFC 5987: filename*=UTF-8''encoded-name.docx (optional quotes)
  const extMatch = /filename\*\s*=\s*"?(?:utf-?8)''([^";]+)"?/i.exec(headerValue)
  if (extMatch?.[1]) {
    const raw = extMatch[1].trim()
    try {
      return sanitizeFileName(decodeURIComponent(raw), fallback)
    } catch {
      return sanitizeFileName(raw, fallback)
    }
  }

  // Standard: filename="Report.docx" or filename=Report.docx
  const quotedMatch = /filename\s*=\s*"([^"]+)"/i.exec(headerValue)
  if (quotedMatch?.[1]) {
    return sanitizeFileName(quotedMatch[1], fallback)
  }

  const plainMatch = /filename\s*=\s*([^;\s]+)/i.exec(headerValue)
  if (plainMatch?.[1]) {
    return sanitizeFileName(plainMatch[1], fallback)
  }

  return fallback
}

/**
 * Downloads a publicly shared Google Docs document as a validated `.docx` binary buffer.
 * Throws `IngestError('GDOCS_PRIVATE_OR_UNAVAILABLE', ...)` with actionable Vietnamese
 * recovery instructions when the document is private, deleted, or returns an HTML login page.
 */
export async function fetchPublicGoogleDocAsDocx(
  url: string,
  options?: FetchGoogleDocsOptions,
): Promise<FetchedGoogleDocResult> {
  const parsed = parseGoogleDocsUrl(url)
  if (!parsed) {
    throw new IngestError(
      'GDOCS_INVALID_URL',
      `Đường dẫn không phải liên kết Google Docs hợp lệ: ${url}`,
      'Hãy cung cấp liên kết dạng https://docs.google.com/document/d/<DOC_ID>/edit.',
    )
  }

  const res = await safeFetchBuffer(parsed.exportDocxUrl, {
    signal: options?.signal,
    maxBytes: options?.maxBytes,
    timeoutMs: options?.timeoutMs,
    fetchImpl: options?.fetchImpl,
    lookup: options?.lookup,
  })

  const ctLower = res.contentType.toLowerCase()
  const isPrivateOrInvalid =
    res.status === 401 ||
    res.status === 403 ||
    res.status === 404 ||
    res.status < 200 ||
    res.status >= 300 ||
    isAccountsGoogleUrl(res.finalUrl) ||
    ctLower.includes('text/html') ||
    !hasZipMagicBytes(res.buffer)

  if (isPrivateOrInvalid) {
    throw new IngestError(
      'GDOCS_PRIVATE_OR_UNAVAILABLE',
      `Không thể tải Google Docs (mã tài liệu ${parsed.docId}) vì tài liệu đang bị giới hạn quyền truy cập hoặc không tồn tại. ${GDOCS_RECOVERY_HINT}`,
      GDOCS_RECOVERY_HINT,
    )
  }

  const fallbackName = `google-doc-${parsed.docId.slice(0, 8)}.docx`
  const fileName = extractFileNameFromContentDisposition(
    res.headers.get('content-disposition'),
    fallbackName,
  )

  return {
    docId: parsed.docId,
    fileName,
    buffer: res.buffer,
  }
}
