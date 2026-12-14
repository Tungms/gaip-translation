import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import type { DocumentBlock, IngestedWebDocument } from '../types.ts'
import { DEFAULT_MAX_BYTES, IngestError, safeFetchBuffer } from './ssrf.ts'
import type { DnsLookupFn } from './ssrf.ts'

export const DEFAULT_CHROMIUM_PATH = '/usr/bin/chromium'
export const DEFAULT_CHROMIUM_TIMEOUT_MS = 20_000

export interface ChromiumRenderOptions {
  chromiumPath?: string
  timeoutMs?: number
  maxOutputBytes?: number
  signal?: AbortSignal
}

export interface IngestWebUrlOptions {
  signal?: AbortSignal
  maxBytes?: number
  timeoutMs?: number
  fetchImpl?: typeof fetch
  lookup?: DnsLookupFn
  chromiumPath?: string
  chromiumRenderer?: (url: string) => Promise<string>
}

const WEB_COPY_PASTE_HINT =
  'Trang web yêu cầu đăng nhập hoặc đang chặn truy cập tự động. Vui lòng mở trang trên trình duyệt, sao chép trực tiếp văn bản cần dịch và dán vào khung chat.'

const WEB_EMPTY_HINT =
  'Không trích xuất được nội dung văn bản từ đường dẫn này. Vui lòng sao chép trực tiếp văn bản cần dịch và dán vào khung chat.'

// ---------------------------------------------------------------------------
// Process-wide Chromium concurrency mutex (max 1 concurrent render)
// ---------------------------------------------------------------------------

let chromiumQueueTail: Promise<void> = Promise.resolve()

/**
 * Serializes execution so at most one headless Chromium render runs at a time
 * within the current Node.js process.
 */
export function runWithChromiumMutex<T>(task: () => Promise<T>): Promise<T> {
  const prev = chromiumQueueTail
  let release!: () => void
  chromiumQueueTail = new Promise<void>((resolve) => {
    release = resolve
  })

  return prev
    .catch((_prevErr: unknown) => {
      // Previous queued task errors must not poison subsequent callers.
    })
    .then(async () => {
      try {
        return await task()
      } finally {
        release()
      }
    })
}

// ---------------------------------------------------------------------------
// HTML Entity Decoding & Text Normalization
// ---------------------------------------------------------------------------

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
  copy: '©',
  reg: '®',
  trade: '™',
  bull: '•',
  middot: '·',
  euro: '€',
  pound: '£',
  yen: '¥',
  times: '×',
  divide: '÷',
}

/**
 * Decodes common named HTML entities as well as decimal (`&#...;`) and hex (`&#x...;`) entities.
 */
export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (full, body: string) => {
    if (body.startsWith('#x') || body.startsWith('#X')) {
      const cp = Number.parseInt(body.slice(2), 16)
      if (Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff) {
        try {
          return String.fromCodePoint(cp)
        } catch {
          return full
        }
      }
      return full
    }
    if (body.startsWith('#')) {
      const cp = Number.parseInt(body.slice(1), 10)
      if (Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff) {
        try {
          return String.fromCodePoint(cp)
        } catch {
          return full
        }
      }
      return full
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? full
  })
}

function normalizeWhitespace(text: string): string {
  return decodeHtmlEntities(text).replace(/\s+/g, ' ').trim()
}

function stripAllTags(html: string): string {
  return normalizeWhitespace(html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' '))
}

// ---------------------------------------------------------------------------
// Pure-JS HTML Noise Stripping & Region Extraction
// ---------------------------------------------------------------------------

const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
])

const NOISE_BANNER_ATTR_RE =
  /(?:class|id)\s*=\s*(?:"[^"]*\b(?:cookie[-_]?(?:banner|consent|notice|popup|bar|modal)|gdpr[-_]?(?:banner|consent|notice)?|advertisement|ad[-_]?(?:banner|slot|container|wrapper|box)|promo[-_]?banner|newsletter[-_]?(?:popup|modal))\b[^"]*"|'[^']*\b(?:cookie[-_]?(?:banner|consent|notice|popup|bar|modal)|gdpr[-_]?(?:banner|consent|notice)?|advertisement|ad[-_]?(?:banner|slot|container|wrapper|box)|promo[-_]?banner|newsletter[-_]?(?:popup|modal))\b[^']*')/i

const NOISE_ROLE_ATTR_RE = /role\s*=\s*(?:"(?:banner|navigation|contentinfo)"|'(?:banner|navigation|contentinfo)')/i

/**
 * Removes balanced element subtrees matching a given tag predicate.
 */
function stripBalancedElements(
  html: string,
  shouldStrip: (tagName: string, attrs: string) => boolean,
): string {
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>/g
  let result = ''
  let lastIndex = 0
  let skipTag: string | null = null
  let skipDepth = 0

  let match: RegExpExecArray | null
  while ((match = tagRe.exec(html)) !== null) {
    const full = match[0]
    const tagName = match[1]!.toLowerCase()
    const attrs = match[2] ?? ''
    const isClosing = full.startsWith('</')
    const isSelfClosing = full.endsWith('/>') || VOID_TAGS.has(tagName)

    if (skipTag !== null) {
      if (tagName === skipTag) {
        if (isClosing) {
          skipDepth -= 1
          if (skipDepth <= 0) {
            skipTag = null
            skipDepth = 0
            lastIndex = tagRe.lastIndex
          }
        } else if (!isSelfClosing) {
          skipDepth += 1
        }
      }
      continue
    }

    if (!isClosing && shouldStrip(tagName, attrs)) {
      result += html.slice(lastIndex, match.index)
      if (isSelfClosing) {
        lastIndex = tagRe.lastIndex
      } else {
        skipTag = tagName
        skipDepth = 1
      }
    }
  }

  if (skipTag === null) {
    result += html.slice(lastIndex)
  }
  return result
}

/**
 * Extracts the inner HTML of the first balanced occurrence of `targetTag`.
 */
function extractFirstBalancedTagInner(html: string, targetTag: string): string | null {
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>/g
  let startInner = -1
  let depth = 0

  let match: RegExpExecArray | null
  while ((match = tagRe.exec(html)) !== null) {
    const full = match[0]
    const tagName = match[1]!.toLowerCase()
    if (tagName !== targetTag) continue

    const isClosing = full.startsWith('</')
    const isSelfClosing = full.endsWith('/>') || VOID_TAGS.has(tagName)

    if (startInner === -1) {
      if (!isClosing && !isSelfClosing) {
        startInner = tagRe.lastIndex
        depth = 1
      }
    } else if (isClosing) {
      depth -= 1
      if (depth === 0) {
        return html.slice(startInner, match.index)
      }
    } else if (!isSelfClosing) {
      depth += 1
    }
  }

  return null
}

function extractTitle(rawHtml: string, fallbackUrl: string): string {
  // 1. OpenGraph og:title
  const metaTagRe = /<meta\b[^>]*>/gi
  let metaMatch: RegExpExecArray | null
  while ((metaMatch = metaTagRe.exec(rawHtml)) !== null) {
    const tag = metaMatch[0]
    const isOgTitle =
      /(?:property|name)\s*=\s*(?:"og:title"|'og:title')/i.test(tag)
    if (!isOgTitle) continue
    const contentMatch = /content\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag)
    const content = contentMatch?.[1] ?? contentMatch?.[2]
    if (content) {
      const cleaned = normalizeWhitespace(content)
      if (cleaned) return cleaned
    }
  }

  // 2. <title>...</title>
  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(rawHtml)
  if (titleMatch?.[1]) {
    const cleaned = stripAllTags(titleMatch[1])
    if (cleaned) return cleaned
  }

  // 3. First <h1>...</h1>
  const h1Inner = extractFirstBalancedTagInner(rawHtml, 'h1')
  if (h1Inner) {
    const cleaned = stripAllTags(h1Inner)
    if (cleaned) return cleaned
  }

  try {
    return new URL(fallbackUrl).hostname
  } catch {
    return fallbackUrl
  }
}

function removeNoise(rawHtml: string): string {
  // Strip HTML comments and raw-text non-content tags first.
  let cleaned = rawHtml
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, ' ')
    .replace(/<template\b[^>]*>[\s\S]*?<\/template>/gi, ' ')
    .replace(/<canvas\b[^>]*>[\s\S]*?<\/canvas>/gi, ' ')

  // Strip structural noise landmarks and common cookie/ad banners.
  const structuralNoiseTags = new Set(['nav', 'header', 'footer', 'aside'])
  const bannerCandidateTags = new Set(['div', 'section', 'form', 'dialog'])
  cleaned = stripBalancedElements(cleaned, (tagName, attrs) => {
    if (structuralNoiseTags.has(tagName)) return true
    if (bannerCandidateTags.has(tagName)) {
      if (NOISE_BANNER_ATTR_RE.test(attrs) || NOISE_ROLE_ATTR_RE.test(attrs)) {
        return true
      }
    }
    return false
  })

  return cleaned
}

function selectPrimaryRegion(cleanedHtml: string): string {
  const bodyHtml = extractFirstBalancedTagInner(cleanedHtml, 'body') ?? cleanedHtml
  const bodyTextLen = stripAllTags(bodyHtml).length

  const articleHtml = extractFirstBalancedTagInner(bodyHtml, 'article')
  if (articleHtml) {
    const len = stripAllTags(articleHtml).length
    if (len >= 120 || (len >= 30 && len >= bodyTextLen * 0.4)) {
      return articleHtml
    }
  }

  const mainHtml = extractFirstBalancedTagInner(bodyHtml, 'main')
  if (mainHtml) {
    const len = stripAllTags(mainHtml).length
    if (len >= 120 || (len >= 30 && len >= bodyTextLen * 0.4)) {
      return mainHtml
    }
  }

  return bodyHtml
}

function parseListItems(listInnerHtml: string): string[] {
  const items: string[] = []
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>/g
  let liStart = -1
  let liDepth = 0

  let match: RegExpExecArray | null
  while ((match = tagRe.exec(listInnerHtml)) !== null) {
    const full = match[0]
    const tagName = match[1]!.toLowerCase()
    const isClosing = full.startsWith('</')
    const isSelfClosing = full.endsWith('/>') || VOID_TAGS.has(tagName)

    if (tagName === 'li') {
      if (!isClosing && !isSelfClosing) {
        if (liStart === -1) {
          liStart = tagRe.lastIndex
          liDepth = 1
        } else {
          liDepth += 1
        }
      } else if (isClosing && liStart !== -1) {
        liDepth -= 1
        if (liDepth === 0) {
          const text = stripAllTags(listInnerHtml.slice(liStart, match.index))
          if (text) items.push(text)
          liStart = -1
        }
      }
    }
  }

  // Handle unclosed final <li> (valid in HTML5)
  if (liStart !== -1) {
    const text = stripAllTags(listInnerHtml.slice(liStart))
    if (text) items.push(text)
  }

  return items
}

function parseTableRows(tableInnerHtml: string): string[][] {
  const rows: string[][] = []
  const trRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi
  let trMatch: RegExpExecArray | null
  while ((trMatch = trRe.exec(tableInnerHtml)) !== null) {
    const rowHtml = trMatch[1] ?? ''
    const cells: string[] = []
    const cellRe = /<(?:th|td)\b[^>]*>([\s\S]*?)<\/(?:th|td)>/gi
    let cellMatch: RegExpExecArray | null
    while ((cellMatch = cellRe.exec(rowHtml)) !== null) {
      cells.push(stripAllTags(cellMatch[1] ?? ''))
    }
    if (cells.some((c) => c.length > 0)) {
      rows.push(cells)
    }
  }
  return rows
}

const BLOCK_TAGS = new Set([
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'blockquote',
  'ul',
  'ol',
  'table',
])

function extractBlocksFromRegion(regionHtml: string): DocumentBlock[] {
  const blocks: DocumentBlock[] = []
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>/g

  let activeTag: string | null = null
  let activeStart = -1
  let activeDepth = 0

  let match: RegExpExecArray | null
  while ((match = tagRe.exec(regionHtml)) !== null) {
    const full = match[0]
    const tagName = match[1]!.toLowerCase()
    const isClosing = full.startsWith('</')
    const isSelfClosing = full.endsWith('/>') || VOID_TAGS.has(tagName)

    if (activeTag !== null) {
      if (tagName === activeTag) {
        if (isClosing) {
          activeDepth -= 1
          if (activeDepth <= 0) {
            const inner = regionHtml.slice(activeStart, match.index)
            emitBlock(blocks, activeTag, inner)
            activeTag = null
            activeStart = -1
            activeDepth = 0
          }
        } else if (!isSelfClosing) {
          activeDepth += 1
        }
      }
      continue
    }

    if (!isClosing && !isSelfClosing && BLOCK_TAGS.has(tagName)) {
      activeTag = tagName
      activeStart = tagRe.lastIndex
      activeDepth = 1
    }
  }

  // Fallback for div-only pages without semantic <p>/<h1>/<ul>/<table> blocks.
  if (blocks.length === 0) {
    const fallbackText = stripAllTags(regionHtml)
    if (fallbackText) {
      blocks.push({ type: 'paragraph', text: fallbackText })
    }
  }

  return blocks
}

function emitBlock(blocks: DocumentBlock[], tagName: string, innerHtml: string): void {
  if (/^h[1-6]$/.test(tagName)) {
    const text = stripAllTags(innerHtml)
    if (text) {
      blocks.push({
        type: 'heading',
        level: Number.parseInt(tagName.slice(1), 10),
        text,
      })
    }
    return
  }

  if (tagName === 'p' || tagName === 'blockquote') {
    const text = stripAllTags(innerHtml)
    if (text) {
      blocks.push({ type: 'paragraph', text })
    }
    return
  }

  if (tagName === 'ul' || tagName === 'ol') {
    const items = parseListItems(innerHtml)
    if (items.length > 0) {
      blocks.push({
        type: 'list',
        ordered: tagName === 'ol',
        items,
      })
    }
    return
  }

  if (tagName === 'table') {
    const rows = parseTableRows(innerHtml)
    if (rows.length > 0) {
      blocks.push({
        type: 'table',
        rows,
      })
    }
  }
}

function escapeMarkdownPipe(cell: string): string {
  return cell.replace(/\|/g, '\\|')
}

/**
 * Renders an ordered list of `DocumentBlock`s to clean Markdown with 1-to-1 correspondence.
 */
export function blocksToMarkdown(blocks: DocumentBlock[]): string {
  const parts: string[] = []

  for (const block of blocks) {
    switch (block.type) {
      case 'title': {
        if (block.text) parts.push(`# ${block.text}`)
        break
      }
      case 'heading': {
        if (block.text) {
          const level = Math.min(6, Math.max(1, block.level ?? 2))
          parts.push(`${'#'.repeat(level)} ${block.text}`)
        }
        break
      }
      case 'paragraph': {
        if (block.text) parts.push(block.text)
        break
      }
      case 'list': {
        const items = block.items ?? []
        if (items.length > 0) {
          const lines = block.ordered
            ? items.map((item, idx) => `${idx + 1}. ${item}`)
            : items.map((item) => `- ${item}`)
          parts.push(lines.join('\n'))
        }
        break
      }
      case 'table': {
        const rows = block.rows ?? []
        if (rows.length > 0) {
          const colCount = Math.max(...rows.map((r) => r.length))
          const padRow = (r: string[]) => {
            const out = r.slice(0, colCount)
            while (out.length < colCount) out.push('')
            return `| ${out.map(escapeMarkdownPipe).join(' | ')} |`
          }
          const header = padRow(rows[0]!)
          const sep = `| ${Array<string>(colCount).fill('---').join(' | ')} |`
          const body = rows.slice(1).map(padRow)
          parts.push([header, sep, ...body].join('\n'))
        }
        break
      }
    }
  }

  return parts.join('\n\n')
}

/**
 * Extracts title, structured `DocumentBlock[]`, and 1-to-1 Markdown from an HTML page
 * using a zero-dependency pure-JS parser.
 */
export function extractStructuredWebDocument(html: string, url: string): IngestedWebDocument {
  const title = extractTitle(html, url)
  const cleaned = removeNoise(html)
  const region = selectPrimaryRegion(cleaned)
  const blocks = extractBlocksFromRegion(region)
  const markdown = blocksToMarkdown(blocks)

  return {
    url,
    title,
    blocks,
    markdown,
    usedChromiumFallback: false,
  }
}

// ---------------------------------------------------------------------------
// SPA Shell & Blocked/Login Page Detection
// ---------------------------------------------------------------------------

const SPA_MARKER_PATTERNS = [
  /id\s*=\s*["']root["']/i,
  /id\s*=\s*["']app["']/i,
  /id\s*=\s*["']__next["']/i,
  /id\s*=\s*["']__nuxt["']/i,
  /__NEXT_DATA__/,
  /__NUXT__/,
  /data-reactroot/i,
  /ng-version\s*=/i,
]

/**
 * Detects whether a fetched HTML response appears to be an empty client-rendered SPA shell.
 */
export function looksLikeSpaShell(html: string, extractedTextLen: number): boolean {
  if (extractedTextLen >= 200) return false

  for (const pattern of SPA_MARKER_PATTERNS) {
    if (pattern.test(html)) return true
  }

  const moduleScripts = html.match(/<script\b[^>]*type\s*=\s*["']module["'][^>]*>/gi)
  if (moduleScripts && moduleScripts.length >= 2) return true

  return false
}

const CHALLENGE_PATTERNS = [
  /<title[^>]*>\s*Just a moment\.{0,3}\s*<\/title>/i,
  /cf-browser-verification/i,
  /_cf_chl_opt/i,
  /Attention Required!\s*\|\s*Cloudflare/i,
  /cdn-cgi\/challenge-platform/i,
  /Checking your browser before accessing/i,
  /<title[^>]*>[^<]*Access Denied[^<]*<\/title>/i,
]

function detectBlockedOrLoginPage(html: string, status: number): boolean {
  if (status === 401 || status === 403 || status === 429) return true

  for (const pattern of CHALLENGE_PATTERNS) {
    if (pattern.test(html)) return true
  }

  // Detect dedicated login pages where a password input dominates the page.
  if (/<input\b[^>]*type\s*=\s*["']password["'][^>]*>/i.test(html)) {
    const cleaned = removeNoise(html)
    const plainText = stripAllTags(cleaned)
    if (plainText.length < 400) return true
  }

  return false
}

// ---------------------------------------------------------------------------
// Headless Chromium Fallback Renderer
// ---------------------------------------------------------------------------

/**
 * Renders a URL using headless Chromium (`--dump-dom`), serialized via the
 * process-wide 1-process mutex with a hard timeout and guaranteed child cleanup.
 */
export async function renderWithHeadlessChromium(
  url: string,
  options?: ChromiumRenderOptions,
): Promise<string> {
  const chromiumPath = options?.chromiumPath || process.env.CHROMIUM_PATH || DEFAULT_CHROMIUM_PATH
  const timeoutMs = options?.timeoutMs ?? DEFAULT_CHROMIUM_TIMEOUT_MS
  const maxOutputBytes = options?.maxOutputBytes ?? DEFAULT_MAX_BYTES

  if (!existsSync(chromiumPath)) {
    throw new IngestError(
      'CHROMIUM_FAILED',
      `Không tìm thấy trình duyệt Chromium tại ${chromiumPath}.`,
      WEB_EMPTY_HINT,
    )
  }

  return runWithChromiumMutex(async () => {
    if (options?.signal?.aborted) {
      throw new IngestError('CHROMIUM_FAILED', 'Tác vụ kết xuất Chromium đã bị hủy.')
    }

    const child = spawn(
      chromiumPath,
      [
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu',
        '--disable-dev-shm-usage',
        '--dump-dom',
        url,
      ],
      {
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    )

    let timedOut = false
    let aborted = false
    let oversized = false
    const stdoutChunks: Buffer[] = []
    let stdoutBytes = 0
    const stderrChunks: Buffer[] = []

    const killChild = () => {
      if (child.exitCode !== null || child.signalCode !== null) return
      try {
        child.kill('SIGTERM')
      } catch {
        // Process already exited.
      }
      const sigkillTimer = setTimeout(() => {
        if (child.exitCode === null && child.signalCode === null) {
          try {
            child.kill('SIGKILL')
          } catch {
            // Process already exited.
          }
        }
      }, 2_000)
      sigkillTimer.unref()
    }

    const onAbort = () => {
      aborted = true
      killChild()
    }
    if (options?.signal) {
      options.signal.addEventListener('abort', onAbort, { once: true })
    }

    const timer = setTimeout(() => {
      timedOut = true
      killChild()
    }, timeoutMs)

    try {
      const exitCode = await new Promise<number | null>((resolve, reject) => {
        child.stdout.on('data', (chunk: Buffer) => {
          stdoutBytes += chunk.byteLength
          if (stdoutBytes > maxOutputBytes) {
            oversized = true
            killChild()
            return
          }
          stdoutChunks.push(chunk)
        })

        child.stderr.on('data', (chunk: Buffer) => {
          if (stderrChunks.length < 16) {
            stderrChunks.push(chunk)
          }
        })

        child.on('error', (err) => reject(err))
        child.on('close', (code) => resolve(code))
      })

      if (oversized) {
        throw new IngestError(
          'DOCUMENT_TOO_LARGE',
          'Nội dung DOM kết xuất từ Chromium vượt quá giới hạn dung lượng cho phép.',
        )
      }
      if (timedOut) {
        throw new IngestError(
          'FETCH_TIMEOUT',
          `Quá thời gian chờ (${Math.round(timeoutMs / 1000)}s) khi kết xuất trang bằng Chromium.`,
          WEB_EMPTY_HINT,
        )
      }
      if (aborted) {
        throw new IngestError('CHROMIUM_FAILED', 'Tác vụ kết xuất Chromium đã bị hủy.')
      }

      const dom = Buffer.concat(stdoutChunks).toString('utf8')
      if (exitCode !== 0 && dom.trim().length === 0) {
        const stderrText = Buffer.concat(stderrChunks).toString('utf8').trim()
        throw new IngestError(
          'CHROMIUM_FAILED',
          `Chromium kết thúc với mã lỗi ${exitCode}: ${stderrText || 'không có đầu ra DOM'}`,
          WEB_EMPTY_HINT,
        )
      }

      return dom
    } finally {
      clearTimeout(timer)
      if (options?.signal) {
        options.signal.removeEventListener('abort', onAbort)
      }
      killChild()
    }
  })
}

// ---------------------------------------------------------------------------
// Top-level Web Ingestion
// ---------------------------------------------------------------------------

/**
 * Fetches a public web URL with SSRF protection, detects login walls / bot challenges,
 * extracts structured blocks + Markdown, and falls back to headless Chromium for SPA shells.
 */
export async function ingestWebUrl(
  url: string,
  options?: IngestWebUrlOptions,
): Promise<IngestedWebDocument> {
  const res = await safeFetchBuffer(url, {
    signal: options?.signal,
    maxBytes: options?.maxBytes,
    timeoutMs: options?.timeoutMs,
    fetchImpl: options?.fetchImpl,
    lookup: options?.lookup,
  })

  if (res.status === 401 || res.status === 403 || res.status === 429) {
    throw new IngestError(
      'WEB_BLOCKED_OR_LOGIN_REQUIRED',
      `Trang web từ chối truy cập (HTTP ${res.status}). ${WEB_COPY_PASTE_HINT}`,
      WEB_COPY_PASTE_HINT,
    )
  }

  const html = new TextDecoder('utf-8', { fatal: false }).decode(res.buffer)

  if (detectBlockedOrLoginPage(html, res.status)) {
    throw new IngestError(
      'WEB_BLOCKED_OR_LOGIN_REQUIRED',
      `Trang web yêu cầu đăng nhập hoặc bị tường lửa chống bot chặn. ${WEB_COPY_PASTE_HINT}`,
      WEB_COPY_PASTE_HINT,
    )
  }

  if (res.status >= 400) {
    throw new IngestError(
      'FETCH_FAILED',
      `Không thể tải trang web (HTTP ${res.status}).`,
      WEB_COPY_PASTE_HINT,
    )
  }

  let doc = extractStructuredWebDocument(html, res.finalUrl)
  const extractedTextLen = doc.markdown.trim().length

  if (looksLikeSpaShell(html, extractedTextLen)) {
    const chromiumPath =
      options?.chromiumPath || process.env.CHROMIUM_PATH || DEFAULT_CHROMIUM_PATH
    let renderedHtml: string | null = null

    if (options?.chromiumRenderer) {
      const renderer = options.chromiumRenderer
      renderedHtml = await runWithChromiumMutex(() => renderer(res.finalUrl))
    } else if (existsSync(chromiumPath)) {
      renderedHtml = await renderWithHeadlessChromium(res.finalUrl, {
        chromiumPath,
        signal: options?.signal,
      })
    }

    if (renderedHtml !== null) {
      if (detectBlockedOrLoginPage(renderedHtml, 200)) {
        throw new IngestError(
          'WEB_BLOCKED_OR_LOGIN_REQUIRED',
          `Trang web yêu cầu đăng nhập hoặc bị chặn sau khi kết xuất trình duyệt. ${WEB_COPY_PASTE_HINT}`,
          WEB_COPY_PASTE_HINT,
        )
      }
      doc = extractStructuredWebDocument(renderedHtml, res.finalUrl)
      doc.usedChromiumFallback = true
    }
  }

  if (doc.markdown.trim().length < 20) {
    throw new IngestError(
      'WEB_EMPTY_CONTENT',
      `Không tìm thấy nội dung văn bản đủ dài để dịch từ đường dẫn ${res.finalUrl}. ${WEB_EMPTY_HINT}`,
      WEB_EMPTY_HINT,
    )
  }

  return doc
}
