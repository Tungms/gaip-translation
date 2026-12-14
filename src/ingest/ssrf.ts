import { lookup as dnsLookup } from 'node:dns/promises'
import { isIP } from 'node:net'

export const DEFAULT_MAX_BYTES = 15 * 1024 * 1024 // 15 MB
export const DEFAULT_TIMEOUT_MS = 30_000 // 30s
export const DEFAULT_MAX_REDIRECTS = 5

export type IngestErrorCode =
  | 'URL_NOT_ALLOWED'
  | 'DOCUMENT_TOO_LARGE'
  | 'FETCH_TIMEOUT'
  | 'FETCH_FAILED'
  | 'TOO_MANY_REDIRECTS'
  | 'GDOCS_INVALID_URL'
  | 'GDOCS_PRIVATE_OR_UNAVAILABLE'
  | 'WEB_BLOCKED_OR_LOGIN_REQUIRED'
  | 'WEB_EMPTY_CONTENT'
  | 'CHROMIUM_FAILED'

/**
 * Structured error thrown by URL ingestion and SSRF guard helpers.
 */
export class IngestError extends Error {
  readonly code: IngestErrorCode
  readonly recoveryHint?: string

  constructor(code: IngestErrorCode, message: string, recoveryHint?: string) {
    super(message)
    this.name = 'IngestError'
    this.code = code
    this.recoveryHint = recoveryHint
  }
}

export interface DnsLookupAddress {
  address: string
  family: number
}

export type DnsLookupFn = (
  hostname: string,
  options: { all: true },
) => Promise<DnsLookupAddress[]>

export interface AssertSafeUrlDeps {
  lookup?: DnsLookupFn
}

export interface SafeFetchOptions {
  maxBytes?: number
  timeoutMs?: number
  maxRedirects?: number
  signal?: AbortSignal
  headers?: Record<string, string>
  fetchImpl?: typeof fetch
  lookup?: DnsLookupFn
}

export interface SafeFetchResult {
  finalUrl: string
  status: number
  contentType: string
  headers: Headers
  buffer: Uint8Array
}

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (compatible; GAIP-Translation/1.0; +https://sungroup.com.vn)'

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])

function defaultLookup(hostname: string, options: { all: true }): Promise<DnsLookupAddress[]> {
  return dnsLookup(hostname, options)
}

function stripIpBracketsAndZone(raw: string): string {
  let host = raw.trim().toLowerCase()
  if (host.startsWith('[') && host.endsWith(']')) {
    host = host.slice(1, -1)
  }
  const zoneIdx = host.indexOf('%')
  if (zoneIdx !== -1) {
    host = host.slice(0, zoneIdx)
  }
  return host
}

function isBlockedIpv4Octets(a: number, b: number, c: number, _d: number): boolean {
  if (a === 0) return true // 0.0.0.0/8 ("this" network)
  if (a === 10) return true // 10.0.0.0/8 (private)
  if (a === 100 && b >= 64 && b <= 127) return true // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true // 172.16.0.0/12 (private)
  if (a === 192 && b === 0 && c === 0) return true // 192.0.0.0/24 (IETF protocol)
  if (a === 192 && b === 0 && c === 2) return true // 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 168) return true // 192.168.0.0/16 (private)
  if (a === 198 && (b === 18 || b === 19)) return true // 198.18.0.0/15 (benchmarking)
  if (a === 198 && b === 51 && c === 100) return true // 198.51.100.0/24 (TEST-NET-2)
  if (a === 203 && b === 0 && c === 113) return true // 203.0.113.0/24 (TEST-NET-3)
  if (a >= 224) return true // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved/broadcast
  return false
}

function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  const parts = ip.split('.')
  if (parts.length !== 4) return null
  const nums: number[] = []
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null
    const val = Number(part)
    if (val < 0 || val > 255) return null
    nums.push(val)
  }
  return [nums[0]!, nums[1]!, nums[2]!, nums[3]!]
}

function expandIpv6Groups(ip: string): number[] | null {
  let working = ip.toLowerCase()
  const lastColon = working.lastIndexOf(':')
  if (lastColon !== -1 && working.slice(lastColon + 1).includes('.')) {
    const ipv4Part = working.slice(lastColon + 1)
    const octets = parseIpv4Octets(ipv4Part)
    if (!octets) return null
    const hi = ((octets[0] << 8) | octets[1]).toString(16)
    const lo = ((octets[2] << 8) | octets[3]).toString(16)
    working = `${working.slice(0, lastColon)}:${hi}:${lo}`
  }

  const halves = working.split('::')
  if (halves.length > 2) return null

  const left = halves[0] ? halves[0].split(':') : []
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : []

  const missing = 8 - (left.length + right.length)
  if (halves.length === 1 && missing !== 0) return null
  if (halves.length === 2 && missing < 1) return null

  const full = [...left, ...Array<string>(Math.max(0, missing)).fill('0'), ...right]
  if (full.length !== 8) return null

  const groups: number[] = []
  for (const g of full) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null
    groups.push(Number.parseInt(g, 16))
  }
  return groups
}

/**
 * Checks whether an IPv4 or IPv6 address belongs to a blocked loopback, private,
 * link-local, metadata, CGNAT, multicast, or reserved range.
 */
export function isBlockedIp(rawIp: string): boolean {
  const ip = stripIpBracketsAndZone(rawIp)
  const family = isIP(ip)
  if (family === 4) {
    const octets = parseIpv4Octets(ip)
    if (!octets) return true
    return isBlockedIpv4Octets(octets[0], octets[1], octets[2], octets[3])
  }
  if (family === 6) {
    const g = expandIpv6Groups(ip)
    if (!g) return true
    const g0 = g[0]!
    const g1 = g[1]!
    const g2 = g[2]!
    const g3 = g[3]!
    const g4 = g[4]!
    const g5 = g[5]!
    const g6 = g[6]!
    const g7 = g[7]!

    // :: (unspecified) and ::1 (loopback)
    const firstSixZero = g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0
    if (firstSixZero && g6 === 0 && (g7 === 0 || g7 === 1)) return true

    // IPv4-compatible ::/96
    if (firstSixZero) {
      return isBlockedIpv4Octets(g6 >> 8, g6 & 0xff, g7 >> 8, g7 & 0xff)
    }

    // IPv4-mapped ::ffff:0:0/96
    if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0xffff) {
      return isBlockedIpv4Octets(g6 >> 8, g6 & 0xff, g7 >> 8, g7 & 0xff)
    }

    // NAT64 well-known prefix 64:ff9b::/96
    if (g0 === 0x0064 && g1 === 0xff9b && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) {
      return isBlockedIpv4Octets(g6 >> 8, g6 & 0xff, g7 >> 8, g7 & 0xff)
    }

    // fc00::/7 (Unique Local Address)
    if ((g0 & 0xfe00) === 0xfc00) return true
    // fe80::/10 (Link-Local)
    if ((g0 & 0xffc0) === 0xfe80) return true
    // fec0::/10 (Deprecated Site-Local)
    if ((g0 & 0xffc0) === 0xfec0) return true
    // ff00::/8 (Multicast)
    if ((g0 & 0xff00) === 0xff00) return true
    // 2001:db8::/32 (Documentation)
    if (g0 === 0x2001 && g1 === 0x0db8) return true
    // 100::/64 (Discard-only)
    if (g0 === 0x0100 && g1 === 0 && g2 === 0 && g3 === 0) return true

    return false
  }
  return true
}

function isBlockedHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/\.+$/, '')
  if (!normalized) return true
  if (normalized === 'localhost') return true
  if (normalized === 'metadata.google.internal') return true
  if (normalized === 'metadata') return true
  if (normalized.endsWith('.localhost')) return true
  if (normalized.endsWith('.local')) return true
  if (normalized.endsWith('.internal')) return true
  return false
}

/**
 * Validates that a URL uses http/https and resolves exclusively to public IP addresses.
 * Throws `IngestError('URL_NOT_ALLOWED', ...)` when blocked.
 */
export async function assertSafePublicUrl(
  rawUrl: string,
  deps?: AssertSafeUrlDeps,
): Promise<URL> {
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    throw new IngestError(
      'URL_NOT_ALLOWED',
      `Đường dẫn không hợp lệ: ${rawUrl}`,
      'Vui lòng kiểm tra lại định dạng URL (bắt đầu bằng http:// hoặc https://).',
    )
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new IngestError(
      'URL_NOT_ALLOWED',
      `Giao thức không được phép (${parsed.protocol}). Chỉ hỗ trợ http:// và https://.`,
      'Hãy cung cấp đường dẫn web công khai bắt đầu bằng http:// hoặc https://.',
    )
  }

  const bareHost = stripIpBracketsAndZone(parsed.hostname)
  if (!bareHost || isBlockedHostname(bareHost)) {
    throw new IngestError(
      'URL_NOT_ALLOWED',
      `Địa chỉ máy chủ không được phép truy cập: ${parsed.hostname}`,
      'Hệ thống không cho phép truy cập địa chỉ nội bộ, localhost hoặc metadata máy chủ.',
    )
  }

  if (isIP(bareHost) !== 0) {
    if (isBlockedIp(bareHost)) {
      throw new IngestError(
        'URL_NOT_ALLOWED',
        `Địa chỉ IP nội bộ hoặc bị hạn chế không được phép truy cập: ${bareHost}`,
        'Hệ thống chỉ hỗ trợ tải nội dung từ địa chỉ mạng công khai.',
      )
    }
    return parsed
  }

  const lookupFn = deps?.lookup ?? defaultLookup
  let records: DnsLookupAddress[]
  try {
    records = await lookupFn(bareHost, { all: true })
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err)
    throw new IngestError(
      'FETCH_FAILED',
      `Không thể phân giải tên miền ${bareHost}: ${detail}`,
      'Kiểm tra lại đường dẫn hoặc sao chép trực tiếp văn bản vào khung chat.',
    )
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw new IngestError(
      'URL_NOT_ALLOWED',
      `Không tìm thấy địa chỉ IP hợp lệ cho tên miền: ${bareHost}`,
    )
  }

  for (const record of records) {
    if (isBlockedIp(record.address)) {
      throw new IngestError(
        'URL_NOT_ALLOWED',
        `Tên miền ${bareHost} trỏ tới địa chỉ IP nội bộ/hạn chế (${record.address}) nên bị chặn.`,
        'Hệ thống chỉ hỗ trợ tải nội dung từ địa chỉ mạng công khai.',
      )
    }
  }

  return parsed
}

function concatChunks(chunks: Uint8Array[], totalLength: number): Uint8Array {
  if (chunks.length === 1) return chunks[0]!
  const out = new Uint8Array(totalLength)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.byteLength
  }
  return out
}

function formatMb(bytes: number): string {
  const mb = bytes / (1024 * 1024)
  return Number.isInteger(mb) ? `${mb} MB` : `${mb.toFixed(1)} MB`
}

/**
 * Performs a safe HTTP GET with per-hop SSRF validation on redirects, hard timeout,
 * and streaming size limit enforcement.
 */
export async function safeFetchBuffer(
  rawUrl: string,
  options?: SafeFetchOptions,
): Promise<SafeFetchResult> {
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_BYTES
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const maxRedirects = options?.maxRedirects ?? DEFAULT_MAX_REDIRECTS
  const fetchFn = options?.fetchImpl ?? fetch
  const lookupFn = options?.lookup

  const controller = new AbortController()
  let timedOut = false

  const onExternalAbort = () => {
    controller.abort(options?.signal?.reason)
  }
  if (options?.signal) {
    if (options.signal.aborted) {
      controller.abort(options.signal.reason)
    } else {
      options.signal.addEventListener('abort', onExternalAbort, { once: true })
    }
  }

  const timer = setTimeout(() => {
    timedOut = true
    controller.abort(new Error(`Timeout after ${timeoutMs}ms`))
  }, timeoutMs)

  try {
    let currentUrl = rawUrl
    let redirects = 0

    for (;;) {
      const safeUrl = await assertSafePublicUrl(currentUrl, { lookup: lookupFn })

      let response: Response
      try {
        response = await fetchFn(safeUrl.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'user-agent': DEFAULT_USER_AGENT,
            ...options?.headers,
          },
        })
      } catch (err) {
        if (err instanceof IngestError) throw err
        if (timedOut) {
          throw new IngestError(
            'FETCH_TIMEOUT',
            `Quá thời gian chờ (${Math.round(timeoutMs / 1000)}s) khi tải đường dẫn.`,
            'Trang web phản hồi quá chậm. Vui lòng thử lại hoặc sao chép trực tiếp văn bản vào khung chat.',
          )
        }
        const detail = err instanceof Error ? err.message : String(err)
        throw new IngestError(
          'FETCH_FAILED',
          `Không thể tải đường dẫn ${safeUrl.toString()}: ${detail}`,
          'Vui lòng kiểm tra đường dẫn hoặc sao chép trực tiếp văn bản vào khung chat.',
        )
      }

      if (REDIRECT_STATUSES.has(response.status)) {
        const location = response.headers.get('location')
        if (response.body) {
          await response.body.cancel().catch((_cancelErr: unknown) => {
            // Body cancellation failure on a redirect response does not affect following Location.
          })
        }
        if (location) {
          if (redirects >= maxRedirects) {
            throw new IngestError(
              'TOO_MANY_REDIRECTS',
              `Đường dẫn chuyển hướng quá số lần cho phép (${maxRedirects}).`,
              'Kiểm tra lại đường dẫn gốc hoặc sao chép trực tiếp nội dung vào khung chat.',
            )
          }
          currentUrl = new URL(location, safeUrl).toString()
          redirects += 1
          continue
        }
      }

      const contentLengthHeader = response.headers.get('content-length')
      if (contentLengthHeader) {
        const declaredBytes = Number.parseInt(contentLengthHeader, 10)
        if (Number.isFinite(declaredBytes) && declaredBytes > maxBytes) {
          if (response.body) {
            await response.body.cancel().catch((_cancelErr: unknown) => {
              // Ignore stream cancel error when already rejecting oversized content.
            })
          }
          throw new IngestError(
            'DOCUMENT_TOO_LARGE',
            `Dung lượng tài liệu (${formatMb(declaredBytes)}) vượt quá giới hạn tối đa ${formatMb(maxBytes)}.`,
            `Hãy chia nhỏ tài liệu hoặc giữ kích thước dưới ${formatMb(maxBytes)}.`,
          )
        }
      }

      let buffer: Uint8Array
      if (response.body && typeof response.body.getReader === 'function') {
        const reader = response.body.getReader()
        const chunks: Uint8Array[] = []
        let totalBytes = 0
        try {
          for (;;) {
            const { done, value } = await reader.read()
            if (done) break
            if (!value || value.byteLength === 0) continue
            totalBytes += value.byteLength
            if (totalBytes > maxBytes) {
              await reader.cancel().catch((_cancelErr: unknown) => {
                // Ignore reader cancel error when already rejecting oversized stream.
              })
              throw new IngestError(
                'DOCUMENT_TOO_LARGE',
                `Dung lượng tài liệu vượt quá giới hạn tối đa ${formatMb(maxBytes)}.`,
                `Hãy chia nhỏ tài liệu hoặc giữ kích thước dưới ${formatMb(maxBytes)}.`,
              )
            }
            chunks.push(value)
          }
        } catch (err) {
          if (err instanceof IngestError) throw err
          if (timedOut) {
            throw new IngestError(
              'FETCH_TIMEOUT',
              `Quá thời gian chờ (${Math.round(timeoutMs / 1000)}s) khi đọc dữ liệu phản hồi.`,
              'Vui lòng thử lại hoặc sao chép trực tiếp văn bản vào khung chat.',
            )
          }
          const detail = err instanceof Error ? err.message : String(err)
          throw new IngestError('FETCH_FAILED', `Lỗi khi đọc dữ liệu phản hồi: ${detail}`)
        }
        buffer = concatChunks(chunks, totalBytes)
      } else {
        const ab = await response.arrayBuffer()
        if (ab.byteLength > maxBytes) {
          throw new IngestError(
            'DOCUMENT_TOO_LARGE',
            `Dung lượng tài liệu vượt quá giới hạn tối đa ${formatMb(maxBytes)}.`,
            `Hãy chia nhỏ tài liệu hoặc giữ kích thước dưới ${formatMb(maxBytes)}.`,
          )
        }
        buffer = new Uint8Array(ab)
      }

      return {
        finalUrl: safeUrl.toString(),
        status: response.status,
        contentType: response.headers.get('content-type') ?? '',
        headers: response.headers,
        buffer,
      }
    }
  } finally {
    clearTimeout(timer)
    if (options?.signal) {
      options.signal.removeEventListener('abort', onExternalAbort)
    }
  }
}
