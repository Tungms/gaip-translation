import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate'
import { XMLBuilder, XMLParser, XMLValidator } from 'fast-xml-parser'
import type { AssembledRuleContext, LlmTextRunner, PostCheckResult } from '../types.ts'
import {
  buildTranslationSystemPrompt,
  createAbortError,
  extractNotesToVerify,
  postCheckTranslation,
} from '../engine/index.ts'

export type DocxErrorCode = 'LEGACY_DOC_UNSUPPORTED' | 'INVALID_DOCX'

/**
 * Typed error for DOCX archive or OOXML validation failures.
 */
export class DocxError extends Error {
  readonly code: DocxErrorCode
  readonly recoveryHint?: string

  constructor(code: DocxErrorCode, message: string, recoveryHint?: string) {
    super(message)
    this.name = 'DocxError'
    this.code = code
    this.recoveryHint = recoveryHint
  }
}

export interface TranslateDocxOptions {
  signal?: AbortSignal
  batchSize?: number
  maxBatchChars?: number
  concurrency?: number
}

export interface TranslateDocxResult {
  outputBuffer: Uint8Array
  sourcePreview: string
  translatedPreview: string
  paragraphCount: number
  notesToVerify: string[]
  postCheck: PostCheckResult
}

type XmlAttrs = Record<string, string>
type OrderedNode = Record<string, unknown> & { ':@'?: XmlAttrs }

const XML_PARSER_OPTIONS = {
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: false,
  parseTagValue: false,
  processEntities: false,
  commentPropName: '#comment',
} as const

const XML_BUILDER_OPTIONS = {
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  processEntities: false,
  format: false,
  suppressEmptyNode: false,
  commentPropName: '#comment',
} as const

const NON_TEXT_RUN_CHILDREN = new Set([
  'w:drawing',
  'w:pict',
  'w:fldChar',
  'w:instrText',
  'w:delInstrText',
  'w:delText',
  'w:object',
  'w:tab',
  'w:br',
  'w:cr',
  'w:sym',
  'w:footnoteReference',
  'w:endnoteReference',
  'w:commentReference',
  'w:pgNum',
])

const PREVIEW_MAX_CHARS = 2000
const DEFAULT_BATCH_SIZE = 25
const DEFAULT_MAX_BATCH_CHARS = 6000
const DEFAULT_CONCURRENCY = 2
const CONTEXT_BEFORE_COUNT = 3

function isOle2Magic(buf: Uint8Array): boolean {
  return (
    buf.length >= 4 &&
    buf[0] === 0xd0 &&
    buf[1] === 0xcf &&
    buf[2] === 0x11 &&
    buf[3] === 0xe0
  )
}

function isZipMagic(buf: Uint8Array): boolean {
  return (
    buf.length >= 4 &&
    buf[0] === 0x50 &&
    buf[1] === 0x4b &&
    buf[2] === 0x03 &&
    buf[3] === 0x04
  )
}

function unescapeXmlText(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#([0-9]+);/g, (_m, dec: string) =>
      String.fromCodePoint(Number.parseInt(dec, 10)),
    )
    .replace(/&amp;/g, '&')
}

function escapeXmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function getTagName(node: OrderedNode): string | undefined {
  for (const key of Object.keys(node)) {
    if (key !== ':@') return key
  }
  return undefined
}

function getChildren(node: OrderedNode, tag: string): OrderedNode[] {
  const val = node[tag]
  return Array.isArray(val) ? (val as OrderedNode[]) : []
}

function isTranslatablePart(partName: string): boolean {
  if (partName === 'word/document.xml') return true
  if (partName === 'word/footnotes.xml') return true
  if (partName === 'word/endnotes.xml') return true
  if (/^word\/header\d*\.xml$/i.test(partName)) return true
  if (/^word\/footer\d*\.xml$/i.test(partName)) return true
  return false
}

function sortPartNames(names: string[]): string[] {
  const rank = (name: string): number => {
    if (name === 'word/document.xml') return 0
    if (/^word\/header/i.test(name)) return 1
    if (/^word\/footer/i.test(name)) return 2
    if (name === 'word/footnotes.xml') return 3
    if (name === 'word/endnotes.xml') return 4
    return 5
  }
  return [...names].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
}

interface StyleGroup {
  id: number
  runs: OrderedNode[]
  text: string
}

interface TranslatableParagraph {
  groups: StyleGroup[]
  sourcePlainText: string
  promptText: string
  hasInlineTags: boolean
}

function getRunFldCharType(runNode: OrderedNode): string | undefined {
  for (const child of getChildren(runNode, 'w:r')) {
    if ('w:fldChar' in child) {
      return child[':@']?.['@_w:fldCharType']
    }
  }
  return undefined
}

function extractRunText(runNode: OrderedNode): string {
  let out = ''
  for (const child of getChildren(runNode, 'w:r')) {
    if ('w:t' in child) {
      for (const tChild of getChildren(child, 'w:t')) {
        if (typeof tChild['#text'] === 'string') {
          out += unescapeXmlText(tChild['#text'])
        }
      }
    }
  }
  return out
}

function isPureTextRun(runNode: OrderedNode): boolean {
  const children = getChildren(runNode, 'w:r')
  let hasText = false
  for (const child of children) {
    const tag = getTagName(child)
    if (!tag) continue
    if (tag === 'w:t') {
      hasText = true
    } else if (NON_TEXT_RUN_CHILDREN.has(tag)) {
      return false
    }
  }
  return hasText
}

function getRunStyleSignature(runNode: OrderedNode): string {
  const children = getChildren(runNode, 'w:r')
  const rPr = children.find((child) => 'w:rPr' in child)
  if (!rPr) return 'default'
  return JSON.stringify(rPr)
}

function setRunText(runNode: OrderedNode, text: string): void {
  const children = getChildren(runNode, 'w:r')
  const escaped = escapeXmlText(text)
  let firstTextUpdated = false

  for (const child of children) {
    if ('w:t' in child) {
      if (!firstTextUpdated) {
        child['w:t'] = escaped.length > 0 ? [{ '#text': escaped }] : []
        if (!child[':@']) {
          child[':@'] = {}
        }
        child[':@']['@_xml:space'] = 'preserve'
        firstTextUpdated = true
      } else {
        child['w:t'] = []
      }
    }
  }

  if (!firstTextUpdated) {
    children.push({
      'w:t': escaped.length > 0 ? [{ '#text': escaped }] : [],
      ':@': { '@_xml:space': 'preserve' },
    })
  }
}

function clearRunText(runNode: OrderedNode): void {
  const children = getChildren(runNode, 'w:r')
  for (const child of children) {
    if ('w:t' in child) {
      child['w:t'] = []
    }
  }
}

function collectParagraphFromNode(
  pNode: OrderedNode,
  out: TranslatableParagraph[],
): void {
  const pChildren = getChildren(pNode, 'w:p')
  const groups: StyleGroup[] = []
  let lastGroupKey: string | null = null
  let fieldDepth = 0
  let containerSeq = 0

  const visitRunList = (nodes: OrderedNode[], containerKey: string): void => {
    for (const child of nodes) {
      const tag = getTagName(child)
      if (!tag) continue

      if (tag === 'w:r') {
        const fldType = getRunFldCharType(child)
        if (fldType === 'begin') {
          fieldDepth += 1
          lastGroupKey = null
        } else if (fldType === 'end') {
          fieldDepth = Math.max(0, fieldDepth - 1)
          lastGroupKey = null
        }

        if (fieldDepth === 0 && isPureTextRun(child)) {
          const text = extractRunText(child)
          const sig = `${containerKey}::${getRunStyleSignature(child)}`
          if (lastGroupKey === sig && groups.length > 0) {
            const current = groups[groups.length - 1]
            current.runs.push(child)
            current.text += text
          } else {
            groups.push({
              id: groups.length + 1,
              runs: [child],
              text,
            })
            lastGroupKey = sig
          }
        } else {
          // Non-text run (drawing, tab, br, field, etc.) breaks adjacency
          // and may contain nested paragraphs (e.g., text boxes in drawings).
          lastGroupKey = null
          collectNestedParagraphs(getChildren(child, 'w:r'), out)
        }
      } else if (tag === 'w:hyperlink' || tag === 'w:ins' || tag === 'w:smartTag') {
        containerSeq += 1
        lastGroupKey = null
        visitRunList(getChildren(child, tag), `${tag}:${containerSeq}`)
        lastGroupKey = null
      } else if (tag === 'w:pPr' || tag === 'w:bookmarkStart' || tag === 'w:bookmarkEnd') {
        // Structural paragraph metadata; ignore without breaking inline text unnecessarily
      } else {
        lastGroupKey = null
        collectNestedParagraphs(getChildren(child, tag), out)
      }
    }
  }

  visitRunList(pChildren, 'root')

  const sourcePlainText = groups.map((g) => g.text).join('')
  if (!sourcePlainText.trim()) {
    return
  }

  const hasInlineTags = groups.length > 1
  const promptText = hasInlineTags
    ? groups.map((g) => `<g id="${g.id}">${g.text}</g>`).join('')
    : sourcePlainText

  out.push({
    groups,
    sourcePlainText,
    promptText,
    hasInlineTags,
  })
}

function collectNestedParagraphs(
  nodes: OrderedNode[],
  out: TranslatableParagraph[],
): void {
  for (const node of nodes) {
    const tag = getTagName(node)
    if (!tag || tag === '#text' || tag === '#comment' || tag.startsWith('?')) continue

    if (tag === 'w:p') {
      collectParagraphFromNode(node, out)
    } else {
      collectNestedParagraphs(getChildren(node, tag), out)
    }
  }
}

function stripInlineTags(text: string): string {
  return text.replace(/<\/?g(?:\s+[^>]*)?>/gi, '')
}

function applyTranslationToParagraph(
  para: TranslatableParagraph,
  translatedRaw: string,
): string {
  if (!para.hasInlineTags) {
    const clean = stripInlineTags(translatedRaw)
    const group = para.groups[0]
    setRunText(group.runs[0], clean)
    for (let i = 1; i < group.runs.length; i += 1) {
      clearRunText(group.runs[i])
    }
    return clean
  }

  // Parse <g id="k">...</g> spans
  const tagRe = /<g\s+id=["'](\d+)["']\s*>([\s\S]*?)<\/g>/gi
  const matchedById = new Map<number, string>()
  let matchCount = 0
  let match: RegExpExecArray | null = tagRe.exec(translatedRaw)
  while (match !== null) {
    const id = Number.parseInt(match[1], 10)
    const content = match[2]
    if (matchedById.has(id)) {
      // Duplicate id -> trigger clean fallback
      matchedById.clear()
      break
    }
    matchedById.set(id, content)
    matchCount += 1
    match = tagRe.exec(translatedRaw)
  }

  const expectedCount = para.groups.length
  const allExpectedPresent =
    matchCount === expectedCount &&
    para.groups.every((g) => matchedById.has(g.id))

  // Check if any stray unclosed/malformed <g> tags remain outside valid pairs
  const remainder = translatedRaw.replace(tagRe, '')
  const hasStrayTag = /<\/?g\b/i.test(remainder)

  if (allExpectedPresent && !hasStrayTag) {
    const plainParts: string[] = []
    for (const group of para.groups) {
      const spanText = stripInlineTags(matchedById.get(group.id) ?? '')
      setRunText(group.runs[0], spanText)
      for (let i = 1; i < group.runs.length; i += 1) {
        clearRunText(group.runs[i])
      }
      plainParts.push(spanText)
    }
    return plainParts.join('')
  }

  // Safe fallback: strip all <g> tags and write into the dominant style group
  const fallbackText = stripInlineTags(translatedRaw)
  let dominantIdx = 0
  let maxLen = -1
  for (let i = 0; i < para.groups.length; i += 1) {
    const len = para.groups[i].text.trim().length
    if (len > maxLen) {
      maxLen = len
      dominantIdx = i
    }
  }

  for (let i = 0; i < para.groups.length; i += 1) {
    const group = para.groups[i]
    if (i === dominantIdx) {
      setRunText(group.runs[0], fallbackText)
      for (let r = 1; r < group.runs.length; r += 1) {
        clearRunText(group.runs[r])
      }
    } else {
      for (const run of group.runs) {
        clearRunText(run)
      }
    }
  }

  return fallbackText
}

interface TranslationBatch {
  startIndex: number
  items: TranslatableParagraph[]
  contextBefore: string[]
}

function buildBatches(
  paragraphs: TranslatableParagraph[],
  batchSize: number,
  maxBatchChars: number,
): TranslationBatch[] {
  const batches: TranslationBatch[] = []
  let idx = 0

  while (idx < paragraphs.length) {
    const startIndex = idx
    const items: TranslatableParagraph[] = []
    let charCount = 0

    while (idx < paragraphs.length && items.length < batchSize) {
      const next = paragraphs[idx]
      const nextLen = next.promptText.length
      if (items.length > 0 && charCount + nextLen > maxBatchChars) {
        break
      }
      items.push(next)
      charCount += nextLen
      idx += 1
    }

    const contextStart = Math.max(0, startIndex - CONTEXT_BEFORE_COUNT)
    const contextBefore = paragraphs
      .slice(contextStart, startIndex)
      .map((p) => p.sourcePlainText)

    batches.push({ startIndex, items, contextBefore })
  }

  return batches
}

interface ParsedBatchResponse {
  translations: string[]
  notesToVerify: string[]
}

function normalizeNotesList(rawNotes: unknown): string[] {
  if (!Array.isArray(rawNotes)) return []
  const cleaned: string[] = []
  const seen = new Set<string>()
  for (const item of rawNotes) {
    if (typeof item !== 'string') continue
    const text = item
      .trim()
      .replace(/^(?:[-*•–—]+|\d+[.)])\s+/, '')
      .trim()
    if (!text || seen.has(text)) continue
    seen.add(text)
    cleaned.push(text)
  }
  return cleaned
}

function sanitizeBatchTranslations(
  rawTranslations: string[],
  initialNotes: string[],
): ParsedBatchResponse {
  const translations: string[] = []
  const notesToVerify: string[] = []
  const seenNotes = new Set<string>()

  const pushNote = (note: string): void => {
    const trimmed = note.trim()
    if (!trimmed || seenNotes.has(trimmed)) return
    seenNotes.add(trimmed)
    notesToVerify.push(trimmed)
  }

  for (const item of rawTranslations) {
    const extracted = extractNotesToVerify(item)
    translations.push(extracted.cleanText)
    for (const note of extracted.notesToVerify) {
      pushNote(note)
    }
  }

  for (const note of initialNotes) {
    pushNote(note)
  }

  return { translations, notesToVerify }
}

function parseBatchResponse(raw: string, expectedLength: number): ParsedBatchResponse | null {
  let cleaned = raw.trim()
  const fenceMatch = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim()
  }

  const tryParse = (candidate: string): ParsedBatchResponse | null => {
    try {
      const parsed: unknown = JSON.parse(candidate)
      if (
        Array.isArray(parsed) &&
        parsed.length === expectedLength &&
        parsed.every((item) => typeof item === 'string')
      ) {
        return sanitizeBatchTranslations(parsed, [])
      }
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const obj = parsed as Record<string, unknown>
        if (
          Array.isArray(obj.translations) &&
          obj.translations.length === expectedLength &&
          obj.translations.every((item) => typeof item === 'string')
        ) {
          return sanitizeBatchTranslations(obj.translations, normalizeNotesList(obj.notesToVerify))
        }
      }
    } catch {
      // Invalid JSON; fall through to bracket extraction or retry
    }
    return null
  }

  const direct = tryParse(cleaned)
  if (direct) return direct

  const firstBrace = cleaned.indexOf('{')
  const lastBrace = cleaned.lastIndexOf('}')
  const firstBracket = cleaned.indexOf('[')
  const lastBracket = cleaned.lastIndexOf(']')

  const candidates: string[] = []
  const braceSlice =
    firstBrace !== -1 && lastBrace > firstBrace
      ? cleaned.slice(firstBrace, lastBrace + 1)
      : null
  const bracketSlice =
    firstBracket !== -1 && lastBracket > firstBracket
      ? cleaned.slice(firstBracket, lastBracket + 1)
      : null

  if (braceSlice && bracketSlice) {
    if (firstBrace < firstBracket) {
      candidates.push(braceSlice, bracketSlice)
    } else {
      candidates.push(bracketSlice, braceSlice)
    }
  } else if (braceSlice) {
    candidates.push(braceSlice)
  } else if (bracketSlice) {
    candidates.push(bracketSlice)
  }

  for (const candidate of candidates) {
    const parsed = tryParse(candidate)
    if (parsed) return parsed
  }

  return null
}

async function translateBatch(
  batch: TranslationBatch,
  systemPrompt: string,
  singleSystemPrompt: string,
  expectsNotesToVerify: boolean,
  llm: LlmTextRunner,
  signal?: AbortSignal,
): Promise<ParsedBatchResponse> {
  if (signal?.aborted) {
    throw createAbortError()
  }

  const payload = JSON.stringify(
    {
      contextBefore: batch.contextBefore,
      paragraphs: batch.items.map((item) => item.promptText),
    },
    null,
    2,
  )

  const rawFirst = await llm.generateText({
    system: systemPrompt,
    prompt: payload,
    temperature: 0.2,
    signal,
  })

  if (signal?.aborted) {
    throw createAbortError()
  }

  const parsedFirst = parseBatchResponse(rawFirst, batch.items.length)
  if (parsedFirst) return parsedFirst

  // Retry once with an explicit length correction reminder
  const formatReminder = expectsNotesToVerify
    ? `Output ONLY a valid JSON object { "translations": string[${batch.items.length}], "notesToVerify": string[] } with no extra text.`
    : `Output ONLY a valid JSON array of length ${batch.items.length} with no extra text.`

  const retryPrompt = [
    payload,
    '',
    `IMPORTANT: Your previous response did not parse as valid JSON with exactly ${batch.items.length} translated strings. ${formatReminder}`,
  ].join('\n')

  const rawRetry = await llm.generateText({
    system: systemPrompt,
    prompt: retryPrompt,
    temperature: 0.1,
    signal,
  })

  if (signal?.aborted) {
    throw createAbortError()
  }

  const parsedRetry = parseBatchResponse(rawRetry, batch.items.length)
  if (parsedRetry) return parsedRetry

  // Final fallback: translate each paragraph individually so the DOCX never corrupts
  const translations: string[] = []
  const notesToVerify: string[] = []
  const seenNotes = new Set<string>()
  for (const item of batch.items) {
    if (signal?.aborted) {
      throw createAbortError()
    }
    const singlePrompt = item.hasInlineTags
      ? `Translate the following paragraph and preserve every <g id="k">...</g> inline style tag verbatim around the matching translated span:\n\n${item.promptText}`
      : item.promptText
    const single = await llm.generateText({
      system: singleSystemPrompt,
      prompt: singlePrompt,
      temperature: 0.2,
      signal,
    })
    const extracted = extractNotesToVerify(single)
    translations.push(extracted.cleanText)
    for (const note of extracted.notesToVerify) {
      if (!seenNotes.has(note)) {
        seenNotes.add(note)
        notesToVerify.push(note)
      }
    }
  }
  return { translations, notesToVerify }
}

function truncatePreview(text: string): string {
  if (text.length <= PREVIEW_MAX_CHARS) return text
  return `${text.slice(0, PREVIEW_MAX_CHARS)}…`
}

/**
 * Translate a `.docx` binary buffer in-place using pure Node.js OOXML processing
 * (`fflate` + `fast-xml-parser` with `preserveOrder: true`).
 * Preserves images, tables, styles, headers, footers, footnotes, endnotes, and inline formatting.
 */
export async function translateDocxBuffer(
  inputBuffer: Uint8Array,
  rules: AssembledRuleContext,
  llm: LlmTextRunner,
  options: TranslateDocxOptions = {},
): Promise<TranslateDocxResult> {
  const {
    signal,
    batchSize = DEFAULT_BATCH_SIZE,
    maxBatchChars = DEFAULT_MAX_BATCH_CHARS,
    concurrency = DEFAULT_CONCURRENCY,
  } = options

  if (signal?.aborted) {
    throw createAbortError()
  }

  if (isOle2Magic(inputBuffer)) {
    throw new DocxError(
      'LEGACY_DOC_UNSUPPORTED',
      'Tệp đầu vào là định dạng .doc nhị phân cũ (OLE2) không được hỗ trợ.',
      'Vui lòng mở tệp trong Microsoft Word hoặc Google Docs và lưu lại dưới định dạng .docx rồi thử lại.',
    )
  }

  if (!isZipMagic(inputBuffer)) {
    throw new DocxError(
      'INVALID_DOCX',
      'Tệp đầu vào không phải là tệp .docx (ZIP/OOXML) hợp lệ.',
      'Vui lòng kiểm tra lại tệp hoặc lưu lại dưới định dạng .docx.',
    )
  }

  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(inputBuffer)
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err)
    throw new DocxError(
      'INVALID_DOCX',
      `Không thể giải nén cấu trúc ZIP của tệp .docx: ${detail}`,
      'Tệp có thể đã bị hỏng. Vui lòng mở lại bằng Word và lưu mới dưới dạng .docx.',
    )
  }

  if (!files['word/document.xml']) {
    throw new DocxError(
      'INVALID_DOCX',
      'Tệp .docx thiếu phần tử bắt buộc word/document.xml.',
      'Vui lòng đảm bảo tệp là tài liệu Microsoft Word (.docx) hợp lệ.',
    )
  }

  const parser = new XMLParser(XML_PARSER_OPTIONS)
  const builder = new XMLBuilder(XML_BUILDER_OPTIONS)

  const targetPartNames = sortPartNames(
    Object.keys(files).filter((name) => isTranslatablePart(name)),
  )

  const parsedParts = new Map<string, OrderedNode[]>()
  const allParagraphs: TranslatableParagraph[] = []

  for (const partName of targetPartNames) {
    const xmlStr = strFromU8(files[partName])
    const validation = XMLValidator.validate(xmlStr)
    if (validation !== true) {
      throw new DocxError(
        'INVALID_DOCX',
        `XML trong ${partName} bị hỏng (${validation.err.msg} tại dòng ${validation.err.line}).`,
        'Vui lòng mở lại tệp bằng Word và lưu lại dưới định dạng .docx.',
      )
    }

    const parsed = parser.parse(xmlStr) as OrderedNode[]
    parsedParts.set(partName, parsed)
    collectNestedParagraphs(parsed, allParagraphs)
  }

  if (allParagraphs.length === 0) {
    const emptyCheck = postCheckTranslation('', '', rules)
    return {
      outputBuffer: new Uint8Array(inputBuffer),
      sourcePreview: '',
      translatedPreview: '',
      paragraphCount: 0,
      notesToVerify: [],
      postCheck: emptyCheck,
    }
  }

  const batches = buildBatches(
    allParagraphs,
    Math.max(1, batchSize),
    Math.max(200, maxBatchChars),
  )
  const batchSystemPrompt = buildTranslationSystemPrompt(rules, 'docx_batch')
  const singleSystemPrompt = buildTranslationSystemPrompt(rules, 'text')
  const translatedRawByIndex = new Array<string>(allParagraphs.length)
  const notesByBatchIndex = new Array<string[]>(batches.length)

  const workerCount = Math.min(Math.max(1, concurrency), batches.length)
  let nextBatchIdx = 0

  const runWorker = async (): Promise<void> => {
    while (nextBatchIdx < batches.length) {
      if (signal?.aborted) {
        throw createAbortError()
      }
      const currentIdx = nextBatchIdx
      nextBatchIdx += 1
      const batch = batches[currentIdx]

      const batchResult = await translateBatch(
        batch,
        batchSystemPrompt,
        singleSystemPrompt,
        rules.expectsNotesToVerify,
        llm,
        signal,
      )

      for (let i = 0; i < batch.items.length; i += 1) {
        translatedRawByIndex[batch.startIndex + i] = batchResult.translations[i]
      }
      notesByBatchIndex[currentIdx] = batchResult.notesToVerify
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => runWorker()))

  if (signal?.aborted) {
    throw createAbortError()
  }

  const aggregatedNotes: string[] = []
  const seenNotes = new Set<string>()
  for (const batchNotes of notesByBatchIndex) {
    if (!batchNotes) continue
    for (const note of batchNotes) {
      if (!seenNotes.has(note)) {
        seenNotes.add(note)
        aggregatedNotes.push(note)
      }
    }
  }

  const sourcePlainParts: string[] = []
  const translatedPlainParts: string[] = []

  for (let i = 0; i < allParagraphs.length; i += 1) {
    const para = allParagraphs[i]
    sourcePlainParts.push(para.sourcePlainText)
    const appliedPlain = applyTranslationToParagraph(para, translatedRawByIndex[i] ?? '')
    translatedPlainParts.push(appliedPlain)
  }

  const outputFiles: Record<string, Uint8Array> = { ...files }
  for (const [partName, nodes] of parsedParts.entries()) {
    const rebuiltXml = builder.build(nodes) as string
    outputFiles[partName] = strToU8(rebuiltXml)
  }

  const outputBuffer = zipSync(outputFiles)
  const fullSourceText = sourcePlainParts.join('\n')
  const fullTranslatedText = translatedPlainParts.join('\n')
  const postCheck = postCheckTranslation(fullSourceText, fullTranslatedText, rules)

  return {
    outputBuffer,
    sourcePreview: truncatePreview(fullSourceText),
    translatedPreview: truncatePreview(fullTranslatedText),
    paragraphCount: allParagraphs.length,
    notesToVerify: aggregatedNotes,
    postCheck,
  }
}
