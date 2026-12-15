import { randomUUID } from 'node:crypto'
import { XMLParser } from 'fast-xml-parser'
import { unzipSync } from 'fflate'
import {
  RuleDocumentSchema,
  type IndexedGlossaryRow,
  type RuleDocFormat,
  type RuleDocRole,
  type RuleDocSection,
  type RuleDocSectionKind,
  type RuleDocument,
} from '../types.ts'
import {
  detectColumnLangCode,
  detectLanguagePairFromText,
  detectRuleDocRole,
  normalizeLangCode,
} from './lang.ts'

// ---------------------------------------------------------------------------
// Public Types & Error Class
// ---------------------------------------------------------------------------

export type RuleDocParseErrorCode =
  | 'LEGACY_DOC_UNSUPPORTED'
  | 'INVALID_DOCX'
  | 'LEGACY_XLS_UNSUPPORTED'
  | 'INVALID_XLSX'
  | 'INVALID_ZIP'
  | 'ZIP_PATH_TRAVERSAL'
  | 'ZIP_LIMIT_EXCEEDED'

export class RuleDocParseError extends Error {
  readonly code: RuleDocParseErrorCode

  constructor(code: RuleDocParseErrorCode, message: string) {
    super(`${code}: ${message}`)
    this.name = 'RuleDocParseError'
    this.code = code
  }
}

export interface RuleDocParseMeta {
  fileName: string
  title?: string
  sourceLang?: string
  targetLang?: string
  role?: RuleDocRole
  format?: RuleDocFormat
  sourceUrl?: string
  id?: string
  enabled?: boolean
  actorEmail: string
}

// ---------------------------------------------------------------------------
// Internal AST & Table Types
// ---------------------------------------------------------------------------

interface ExtractedTable {
  rows: string[][]
}

export type DocBlock =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'table'; rows: string[][] }

interface XmlOrderedNode {
  [key: string]: unknown
  ':@'?: Record<string, string>
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const OLE2_MAGIC = [0xd0, 0xcf, 0x11, 0xe0] as const
const ZIP_MAGIC_0 = 0x50 // 'P'
const ZIP_MAGIC_1 = 0x4b // 'K'

const KNOWN_MODES = new Set([
  'NEWS',
  'TRAVEL',
  'PR',
  'MARKETING',
  'LEGAL',
  'EXECUTIVE',
  'EDITORIAL',
  'SOCIAL',
  'TECHNICAL',
  'FORMAL',
  'CASUAL',
])

const xmlParser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: false,
  parseTagValue: false,
})

// ---------------------------------------------------------------------------
// Helpers: Normalization & Slug
// ---------------------------------------------------------------------------

function foldLower(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .trim()
}

function slugifyHeading(heading: string, index: number): string {
  const base = foldLower(heading)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return base ? `sec-${index + 1}-${base}` : `sec-${index + 1}`
}

function deriveTitleFromFileName(fileName: string): string {
  const base = fileName.replace(/^.*[\\/]/, '')
  const withoutExt = base.replace(/\.(docx|xlsx|md|markdown|txt)$/i, '').trim()
  return withoutExt || base || 'Untitled Rule Document'
}

function inferFormatFromFileName(fileName: string): RuleDocFormat {
  const lower = fileName.toLowerCase()
  if (lower.endsWith('.docx')) return 'docx'
  if (lower.endsWith('.xlsx')) return 'xlsx'
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'md'
  return 'txt'
}

// ---------------------------------------------------------------------------
// OOXML Traversal Helpers
// ---------------------------------------------------------------------------

function hasOle2Magic(buffer: Uint8Array): boolean {
  if (buffer.length < 4) return false
  return (
    buffer[0] === OLE2_MAGIC[0] &&
    buffer[1] === OLE2_MAGIC[1] &&
    buffer[2] === OLE2_MAGIC[2] &&
    buffer[3] === OLE2_MAGIC[3]
  )
}

function hasZipMagic(buffer: Uint8Array): boolean {
  if (buffer.length < 4) return false
  return buffer[0] === ZIP_MAGIC_0 && buffer[1] === ZIP_MAGIC_1
}

function extractNodeText(nodes: unknown): string {
  if (!Array.isArray(nodes)) return ''
  let out = ''
  for (const item of nodes) {
    if (!item || typeof item !== 'object') continue
    const node = item as XmlOrderedNode
    if (node['#text'] !== undefined) {
      out += String(node['#text'])
      continue
    }
    if (node['w:tab'] !== undefined) {
      out += ' '
      continue
    }
    if (node['w:br'] !== undefined || node['w:cr'] !== undefined) {
      out += '\n'
      continue
    }
    for (const key of Object.keys(node)) {
      if (key === ':@') continue
      const val = node[key]
      if (Array.isArray(val)) {
        out += extractNodeText(val)
      }
    }
  }
  return out
}

function getParagraphStyle(pChildren: XmlOrderedNode[]): string {
  for (const child of pChildren) {
    const pPr = child['w:pPr']
    if (!Array.isArray(pPr)) continue
    for (const prop of pPr as XmlOrderedNode[]) {
      if (prop['w:pStyle'] !== undefined) {
        return prop[':@']?.['@_w:val'] ?? ''
      }
    }
  }
  return ''
}

function hasParagraphNumPr(pChildren: XmlOrderedNode[]): boolean {
  for (const child of pChildren) {
    const pPr = child['w:pPr']
    if (!Array.isArray(pPr)) continue
    for (const prop of pPr as XmlOrderedNode[]) {
      if (prop['w:numPr'] !== undefined) {
        return true
      }
    }
  }
  return false
}

function detectHeadingLevelFromStyle(style: string): number {
  if (!style) return 0
  const normalized = style.trim().toLowerCase()
  if (normalized === 'title') return 1
  const match = normalized.match(/^heading\s*([1-6])$/)
  if (match) return Number(match[1])
  if (/^toc\s*heading$/.test(normalized)) return 2
  return 0
}

function detectNumberedHeadingLevel(text: string): number {
  const trimmed = text.trim()
  if (!trimmed || trimmed.length > 110 || trimmed.includes('\n')) return 0
  // Avoid matching ordinary numbered list items ending with sentence punctuation
  if (/[.!?;,]$/.test(trimmed)) return 0
  // Top-level numbered heading like "0. Cách dùng", "1. Chuẩn tham chiếu", "11. Prompt hệ thống"
  if (/^\d{1,2}\.\s+\S+/.test(trimmed)) return 2
  // Sub-heading like "1.1 Quy tắc cấu trúc"
  if (/^\d{1,2}\.\d{1,2}\s+\S+/.test(trimmed)) return 3
  return 0
}

function extractTableCellText(tcChildren: XmlOrderedNode[]): string {
  const paragraphTexts: string[] = []
  for (const child of tcChildren) {
    if (Array.isArray(child['w:p'])) {
      const text = extractNodeText(child['w:p'])
        .replace(/\r\n?/g, '\n')
        .split('\n')
        .map((line) => line.replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .join('; ')
      if (text) paragraphTexts.push(text)
    }
  }
  return paragraphTexts.join('; ').trim()
}

function extractDocxTable(tblChildren: XmlOrderedNode[]): string[][] {
  const rows: string[][] = []
  for (const child of tblChildren) {
    const tr = child['w:tr']
    if (!Array.isArray(tr)) continue
    const cells: string[] = []
    for (const trChild of tr as XmlOrderedNode[]) {
      const tc = trChild['w:tc']
      if (!Array.isArray(tc)) continue
      cells.push(extractTableCellText(tc as XmlOrderedNode[]))
    }
    if (cells.length > 0 && cells.some((c) => c.length > 0)) {
      rows.push(cells)
    }
  }
  return rows
}

function escapeMarkdownCell(cell: string): string {
  return cell
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, '; ')
    .replace(/\s+/g, ' ')
    .trim()
}

function formatMarkdownTable(rows: string[][]): string {
  if (rows.length === 0) return ''
  const colCount = rows.reduce((max, row) => Math.max(max, row.length), 0)
  if (colCount === 0) return ''

  const padRow = (row: string[]): string[] => {
    const padded = row.map(escapeMarkdownCell)
    while (padded.length < colCount) padded.push('')
    return padded
  }

  const header = padRow(rows[0])
  const separator = Array.from({ length: colCount }, () => '---')
  const lines = [
    `| ${header.join(' | ')} |`,
    `| ${separator.join(' | ')} |`,
  ]
  for (let i = 1; i < rows.length; i++) {
    lines.push(`| ${padRow(rows[i]).join(' | ')} |`)
  }
  return lines.join('\n')
}

function extractBlocksFromDocxXml(xml: string): DocBlock[] {
  const parsed = xmlParser.parse(xml) as XmlOrderedNode[]
  if (!Array.isArray(parsed)) {
    throw new RuleDocParseError('INVALID_DOCX', 'Failed to parse word/document.xml.')
  }

  const docNode = parsed.find((n) => Array.isArray(n['w:document']))
  const docChildren = docNode?.['w:document'] as XmlOrderedNode[] | undefined
  const bodyNode = docChildren?.find((n) => Array.isArray(n['w:body']))
  const bodyChildren = bodyNode?.['w:body'] as XmlOrderedNode[] | undefined

  if (!Array.isArray(bodyChildren)) {
    throw new RuleDocParseError(
      'INVALID_DOCX',
      'Missing <w:body> element in word/document.xml.',
    )
  }

  // First pass: check if the document already uses explicit Word Heading styles
  let hasExplicitHeadings = false
  for (const child of bodyChildren) {
    if (Array.isArray(child['w:p'])) {
      const style = getParagraphStyle(child['w:p'] as XmlOrderedNode[])
      if (detectHeadingLevelFromStyle(style) > 0) {
        hasExplicitHeadings = true
        break
      }
    }
  }

  const blocks: DocBlock[] = []

  for (const child of bodyChildren) {
    if (Array.isArray(child['w:p'])) {
      const pNodes = child['w:p'] as XmlOrderedNode[]
      const style = getParagraphStyle(pNodes)
      const rawText = extractNodeText(pNodes).replace(/\r\n?/g, '\n')
      const trimmed = rawText.trim()
      if (!trimmed) continue

      let headingLevel = detectHeadingLevelFromStyle(style)
      if (headingLevel === 0 && !hasExplicitHeadings) {
        headingLevel = detectNumberedHeadingLevel(trimmed)
      }

      if (headingLevel > 0) {
        blocks.push({
          kind: 'heading',
          level: Math.min(4, Math.max(1, headingLevel)),
          text: trimmed.replace(/\s+/g, ' '),
        })
      } else {
        const isList =
          hasParagraphNumPr(pNodes) ||
          /list/i.test(style) ||
          /^[-*•]\s+/.test(trimmed)
        if (isList && !/^[-*]\s+/.test(trimmed) && !/^\d+[.)]\s+/.test(trimmed)) {
          blocks.push({
            kind: 'paragraph',
            text: `- ${trimmed.replace(/^•\s*/, '')}`,
          })
        } else {
          blocks.push({ kind: 'paragraph', text: trimmed })
        }
      }
    } else if (Array.isArray(child['w:tbl'])) {
      const rows = extractDocxTable(child['w:tbl'] as XmlOrderedNode[])
      if (rows.length > 0) {
        blocks.push({ kind: 'table', rows })
      }
    }
  }

  return blocks
}

// ---------------------------------------------------------------------------
// Markdown Table & Block Parser (for .md / .txt)
// ---------------------------------------------------------------------------

function splitMarkdownTableRow(line: string): string[] {
  const trimmed = line.trim()
  const inner = trimmed.replace(/^\|/, '').replace(/\|$/, '')
  const cells: string[] = []
  let current = ''
  for (let i = 0; i < inner.length; i++) {
    if (inner[i] === '\\' && inner[i + 1] === '|') {
      current += '|'
      i++
    } else if (inner[i] === '|') {
      cells.push(current.trim())
      current = ''
    } else {
      current += inner[i]
    }
  }
  cells.push(current.trim())
  return cells
}

function isMarkdownTableSeparator(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false
  const cells = splitMarkdownTableRow(trimmed)
  return (
    cells.length > 0 &&
    cells.every((c) => /^:?-{2,}:?$/.test(c.replace(/\s+/g, '')))
  )
}

function extractBlocksFromMarkdown(text: string): DocBlock[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const blocks: DocBlock[] = []
  let paragraphBuf: string[] = []

  const flushParagraph = (): void => {
    const joined = paragraphBuf.join('\n').trim()
    if (joined) {
      blocks.push({ kind: 'paragraph', text: joined })
    }
    paragraphBuf = []
  }

  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    // ATX Heading (# .. ####)
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+?)\s*#*$/)
    if (headingMatch) {
      flushParagraph()
      blocks.push({
        kind: 'heading',
        level: headingMatch[1].length,
        text: headingMatch[2].trim(),
      })
      i++
      continue
    }

    // Markdown Table: header line + separator line
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isMarkdownTableSeparator(lines[i + 1])
    ) {
      flushParagraph()
      const rows: string[][] = [splitMarkdownTableRow(trimmed)]
      i += 2 // skip header and separator
      while (i < lines.length) {
        const rowLine = lines[i].trim()
        if (!rowLine || !rowLine.includes('|')) break
        rows.push(splitMarkdownTableRow(rowLine))
        i++
      }
      if (rows.length > 0) {
        blocks.push({ kind: 'table', rows })
      }
      continue
    }

    if (!trimmed) {
      flushParagraph()
      i++
      continue
    }

    paragraphBuf.push(line)
    i++
  }

  flushParagraph()
  return blocks
}

// ---------------------------------------------------------------------------
// Section Classification, Mode Detection & Glossary Indexing
// ---------------------------------------------------------------------------

function classifySectionKind(
  heading: string,
  tablesCount: number,
  tableRowsCount: number,
  indexedTermsCount = 0,
): RuleDocSectionKind {
  const h = foldLower(heading)

  // 1. Prompt
  if (
    /\bprompt\b/.test(h) ||
    h.includes('system prompt') ||
    h.includes('muc 11') ||
    /^11\./.test(h)
  ) {
    return 'prompt'
  }

  // 2. Glossary (checked before sensitive so "Glossary chính trị – hành chính" -> glossary)
  const isGlossaryHeading =
    h.includes('glossary') ||
    h.includes('thuat ngu') ||
    h.includes('ten thuong hieu') ||
    h.includes('bang tu') ||
    h.includes('ten rieng') ||
    h.includes('trich luc')
  if (isGlossaryHeading) {
    return 'glossary'
  }

  // 3. Sensitive (unless it is a huge multi-table glossary section)
  const isHugeGlossary = tablesCount >= 3 && tableRowsCount >= 30
  if (
    !isHugeGlossary &&
    (h.includes('nhay cam') ||
      h.includes('chu quyen') ||
      h.includes('chinh tri') ||
      h.includes('ton giao') ||
      h.includes('sensitive') ||
      h.includes('sovereignty'))
  ) {
    return 'sensitive'
  }

  // 4. Implicit glossary by multi-table density (>= 2 tables with >= 12 rows)
  if (tablesCount >= 2 && tableRowsCount >= 12) {
    return 'glossary'
  }

  // 5. Core
  if (
    h.includes('cach dung') ||
    h.includes('chuan') ||
    h.includes('che do') ||
    h.includes('quy uoc') ||
    h.includes('chinh ta') ||
    h.includes('dinh dang') ||
    h.includes('van phong') ||
    h.includes('dia gioi') ||
    h.includes('loi thuong gap') ||
    h.includes('checklist') ||
    h.includes('style') ||
    h.includes('format') ||
    h.includes('rule') ||
    h.includes('convention') ||
    h.includes('accuracy') ||
    h.includes('priority') ||
    h.includes('self-check')
  ) {
    return 'core'
  }

  // 6. Implicit single-table regional/multi-column glossary (e.g. "## I. PHÚ QUỐC" with 10+ glossary rows)
  if (tablesCount >= 1 && tableRowsCount >= 8 && indexedTermsCount >= 6) {
    return 'glossary'
  }

  return 'general'
}

function detectModesFromBlocks(blocks: DocBlock[], rawMarkdown: string): string[] {
  const found = new Set<string>()

  const addIfKnown = (token: string): void => {
    const upper = token.trim().toUpperCase()
    if (KNOWN_MODES.has(upper)) {
      found.add(upper)
    }
  }

  for (const block of blocks) {
    if (block.kind === 'heading') {
      // e.g. "3. Văn phong chế độ NEWS", "4. Văn phong chế độ TRAVEL", "MODE: PR"
      const modeHeading = block.text.match(
        /(?:chế\s+độ|mode)\s*[:=]?\s*([A-Z][A-Z0-9_-]{1,14})\b/i,
      )
      if (modeHeading && modeHeading[1] === modeHeading[1].toUpperCase()) {
        addIfKnown(modeHeading[1])
      }
      for (const word of block.text.match(/\b[A-Z]{2,15}\b/g) ?? []) {
        addIfKnown(word)
      }
    } else if (block.kind === 'table' && block.rows.length > 0) {
      const headerRow = block.rows[0]
      for (const cell of headerRow) {
        // e.g. "NEWS (tin tức)", "TRAVEL (du lịch)", "Cách viết NEWS"
        const parenMatch = cell.trim().match(/^([A-Z]{2,15})\s*\([^)]+\)$/)
        if (parenMatch) {
          addIfKnown(parenMatch[1])
        }
        const writeMatch = cell.trim().match(/(?:cách viết|mode)\s+([A-Z]{2,15})\b/i)
        if (writeMatch && writeMatch[1] === writeMatch[1].toUpperCase()) {
          addIfKnown(writeMatch[1])
        }
      }
    }
  }

  // Scan explicit `MODE:` directives in raw text
  const modeDirectiveRegex = /\bMODE\s*[:=]\s*([A-Z][A-Z0-9_|/\s,-]{1,60})/g
  for (const match of rawMarkdown.matchAll(modeDirectiveRegex)) {
    const tokens = match[1].match(/\b[A-Z]{2,15}\b/g) ?? []
    for (const token of tokens) {
      addIfKnown(token)
    }
  }

  return Array.from(found)
}

function isEmptyPlaceholderCell(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) return true
  return /^(?:—|–|-+|n\/a|none|null)$/i.test(trimmed)
}

function stripOuterEmphasis(value: string): string {
  return value
    .trim()
    .replace(/^\*\*([\s\S]+)\*\*$/, '$1')
    .replace(/^\*([\s\S]+)\*$/, '$1')
    .replace(/^`([\s\S]+)`$/, '$1')
    .trim()
}

function parseCellWithInlineAvoid(raw: string): { value: string; avoid?: string } {
  const trimmed = raw.trim()
  if (!trimmed) return { value: '' }

  // Match inline parenthetical prohibition: "东海 *(không dùng 南海)*" or "East Sea (never South China Sea)"
  const avoidRe =
    /\s*\*?\(\s*(?:kh[oô]ng\s+d[uù]ng|tr[aá]nh\s+d[uù]ng|c[aấ]m\s+d[iị]ch\s+l[aà]|c[aấ]m\s+d[uù]ng|never(?:\s+use)?|do\s+not\s+use)\s+([^)]+?)\s*\)\*?\s*$/iu
  const match = trimmed.match(avoidRe)
  if (match) {
    const cleanValue = stripOuterEmphasis(trimmed.slice(0, match.index).trim())
    const avoid = stripOuterEmphasis(match[1].trim())
    return {
      value: cleanValue,
      ...(avoid ? { avoid } : {}),
    }
  }

  return { value: stripOuterEmphasis(trimmed) }
}

function indexTableRows(
  rows: string[][],
  sectionHeading: string,
): IndexedGlossaryRow[] {
  if (rows.length < 2) return []

  const rawHeader = rows[0]
  const header = rawHeader.map((c) => foldLower(c))
  const colCount = header.length
  const c0 = header[0] ?? ''
  const c1 = header[1] ?? ''
  const c2 = header[2] ?? ''
  const c3 = header[3] ?? ''

  // Skip non-glossary reference/meta tables
  if (
    !c0 ||
    c0 === '#' ||
    c0 === 'stt' ||
    c1 === 'khuon cau' ||
    (c1.includes('quy chuan') && c2.includes('vi du')) ||
    (c1.includes('glossary hien tai') && c2.includes('profile'))
  ) {
    return []
  }

  const results: IndexedGlossaryRow[] = []

  const pushRow = (
    source: string,
    target: string,
    opts?: {
      avoid?: string
      note?: string
      keepOriginal?: boolean
      targetLang?: string
      targetsByLang?: Record<string, string>
      avoidByLang?: Record<string, string>
    },
  ): void => {
    const cleanSource = stripOuterEmphasis(source)
    const cleanTarget = target.trim()
    if (!cleanSource) return
    const cleanAvoid = opts?.avoid?.trim() || undefined
    const cleanNote = opts?.note?.trim() || undefined
    const keepOriginal =
      opts?.keepOriginal ??
      (cleanTarget.length > 0 &&
        cleanSource.toLowerCase() === cleanTarget.toLowerCase())

    results.push({
      source: cleanSource,
      target: cleanTarget,
      ...(opts?.targetLang ? { targetLang: opts.targetLang } : {}),
      ...(opts?.targetsByLang && Object.keys(opts.targetsByLang).length > 0
        ? { targetsByLang: opts.targetsByLang }
        : {}),
      ...(cleanAvoid ? { avoid: cleanAvoid } : {}),
      ...(opts?.avoidByLang && Object.keys(opts.avoidByLang).length > 0
        ? { avoidByLang: opts.avoidByLang }
        : {}),
      ...(cleanNote ? { note: cleanNote } : {}),
      sectionHeading,
      keepOriginal,
    })
  }

  // Pattern M: Multi-column international glossary table (>= 2 distinct target language columns)
  // e.g. "Tiếng Việt | Tiếng Nga (RU) | Tiếng Hàn (KO) | Tiếng Trung Giản thể (ZH-Hans) | ..."
  if (colCount >= 3) {
    const sourceColLang = detectColumnLangCode(rawHeader[0] ?? '')
    const detectedLangCols: Array<{ colIdx: number; lang: string }> = []
    for (let colIdx = 1; colIdx < colCount; colIdx++) {
      const lang = detectColumnLangCode(rawHeader[colIdx] ?? '')
      if (lang && lang !== sourceColLang) {
        detectedLangCols.push({ colIdx, lang })
      }
    }

    // If both generic "zh" ("Tiếng Trung") and "zh-hant" ("Tiếng Đài") appear in the same table,
    // promote the generic "zh" column to "zh-hans" so Simplified & Traditional stay cleanly separated.
    const hasExplicitZhHant = detectedLangCols.some((c) => c.lang === 'zh-hant')
    const hasExplicitZhHans = detectedLangCols.some((c) => c.lang === 'zh-hans')
    const normalizedLangCols = detectedLangCols.map((col) =>
      col.lang === 'zh' && hasExplicitZhHant && !hasExplicitZhHans
        ? { ...col, lang: 'zh-hans' }
        : col,
    )

    const distinctTargetLangs = new Set(normalizedLangCols.map((c) => c.lang))
    if (distinctTargetLangs.size >= 2) {
      for (let i = 1; i < rows.length; i++) {
        const r = rows[i]
        const parsedSource = parseCellWithInlineAvoid(r[0] ?? '')
        if (!parsedSource.value || isEmptyPlaceholderCell(parsedSource.value)) {
          continue
        }

        const targetsByLang: Record<string, string> = {}
        const avoidByLang: Record<string, string> = {}
        for (const col of normalizedLangCols) {
          const rawCell = (r[col.colIdx] ?? '').trim()
          if (isEmptyPlaceholderCell(rawCell)) continue
          const parsedCell = parseCellWithInlineAvoid(rawCell)
          if (parsedCell.value && !isEmptyPlaceholderCell(parsedCell.value)) {
            if (!targetsByLang[col.lang]) {
              targetsByLang[col.lang] = parsedCell.value
            }
          }
          if (parsedCell.avoid && !avoidByLang[col.lang]) {
            avoidByLang[col.lang] = parsedCell.avoid
          }
        }

        const targetEntries = Object.entries(targetsByLang)
        if (targetEntries.length === 0) continue

        const summaryTarget = targetEntries
          .map(([lang, val]) => `${lang.toUpperCase()}: ${val}`)
          .join(' | ')

        pushRow(parsedSource.value, summaryTarget, {
          targetsByLang,
          ...(Object.keys(avoidByLang).length > 0 ? { avoidByLang } : {}),
          keepOriginal: false,
        })
      }
      return results
    }
  }

  // Pattern A: Geo/Admin 4-col table ("Điểm đến | Tỉnh/thành | Cách viết NEWS | Cách viết TRAVEL")
  if (
    colCount >= 4 &&
    (c2.includes('news') || c3.includes('travel') || c0.includes('diem den'))
  ) {
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i]
      const src = (r[0] ?? '').trim()
      const province = (r[1] ?? '').trim()
      const news = (r[2] ?? '').trim()
      const travel = (r[3] ?? '').trim()
      if (!src || (!news && !travel)) continue
      const target =
        news && travel
          ? `NEWS: ${news} / TRAVEL: ${travel}`
          : news || travel
      pushRow(src, target, {
        note: province || undefined,
        keepOriginal: false,
      })
    }
    return results
  }

  // Pattern B: 3-col "Tiếng Việt | Bắt buộc dùng | Không dùng"
  if (
    colCount >= 3 &&
    (c1.includes('bat buoc') || c1.includes('nen dung')) &&
    (c2.includes('khong dung') || c2.includes('tranh'))
  ) {
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i]
      pushRow(r[0] ?? '', r[1] ?? '', { avoid: r[2] })
    }
    return results
  }

  // Pattern C: 3-col "Tiếng Việt / Hạng mục / Bản gốc | Không dùng / Dịch sát (tránh) | Nên dùng / Bản địa hóa (nên)"
  if (
    colCount >= 3 &&
    (c1.includes('khong dung') || c1.includes('tranh') || c1.includes('dich sat')) &&
    (c2.includes('nen') || c2.includes('thay bang') || c2.includes('ban dia hoa'))
  ) {
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i]
      pushRow(r[0] ?? '', r[2] ?? '', { avoid: r[1], keepOriginal: false })
    }
    return results
  }

  // Pattern D: 2-col "Không dùng | Thay bằng / Nên dùng"
  if (
    colCount === 2 &&
    (c0.includes('khong dung') || c0.includes('tranh')) &&
    (c1.includes('thay bang') || c1.includes('nen dung'))
  ) {
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i]
      const bad = (r[0] ?? '').trim()
      const good = (r[1] ?? '').trim()
      if (!bad) continue
      pushRow(bad, good, { avoid: bad, keepOriginal: false })
    }
    return results
  }

  // Pattern E: Official brand / proper name tables ("Tên tiếng Anh chính thức | Loại hình / Ghi chú", "Tên chính thức | Loại hình / Ghi chú")
  if (
    (c0.includes('ten tieng anh chinh thuc') || c0.includes('ten chinh thuc')) &&
    (c1.includes('loai hinh') || c1.includes('ghi chu') || c1.includes('mo ta'))
  ) {
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i]
      const name = (r[0] ?? '').trim()
      if (!name) continue
      const notes = [r[1], r[2]]
        .map((v) => (v ?? '').trim())
        .filter(Boolean)
        .join(' — ')
      pushRow(name, name, {
        note: notes || undefined,
        keepOriginal: true,
      })
    }
    return results
  }

  // Pattern F: 3-4 col "Tiếng Việt | Tiếng Anh (lần đầu) | Lần sau / ghi chú | Nguồn"
  if (
    colCount >= 3 &&
    (c0.includes('tieng viet') ||
      c0.includes('ban goc') ||
      c0.includes('source') ||
      c0.includes('thuat ngu'))
  ) {
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i]
      const note = (r[2] ?? '').trim()
      pushRow(r[0] ?? '', r[1] ?? '', { note: note || undefined })
    }
    return results
  }

  // Pattern G: General 2-col glossary ("Tiếng Việt | Tiếng Anh", "Tiếng Việt | Đề xuất", "Địa phương | Cụm định vị", etc.)
  if (colCount === 2) {
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i]
      const rawTarget = (r[1] ?? '').trim()
      if (isEmptyPlaceholderCell(rawTarget)) continue
      const parsedSource = parseCellWithInlineAvoid(r[0] ?? '')
      const parsedTarget = parseCellWithInlineAvoid(rawTarget)
      pushRow(parsedSource.value, parsedTarget.value, {
        avoid: parsedTarget.avoid,
      })
    }
    return results
  }

  return results
}

function deduplicateTerms(terms: IndexedGlossaryRow[]): IndexedGlossaryRow[] {
  const seen = new Set<string>()
  const unique: IndexedGlossaryRow[] = []
  for (const row of terms) {
    const key = `${row.source.toLowerCase()}|${row.target.toLowerCase()}|${(row.avoid ?? '').toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(row)
  }
  return unique
}

// ---------------------------------------------------------------------------
// Document Assembly from Blocks
// ---------------------------------------------------------------------------

function renderBlockToMarkdown(block: DocBlock): string {
  switch (block.kind) {
    case 'heading': {
      const hashes = '#'.repeat(Math.min(6, Math.max(1, block.level)))
      return `${hashes} ${block.text}`
    }
    case 'paragraph':
      return block.text
    case 'table':
      return formatMarkdownTable(block.rows)
  }
}

export function buildRuleDocumentFromBlocks(
  blocks: DocBlock[],
  rawMarkdownOverride: string | null,
  meta: RuleDocParseMeta,
  defaultFormat: RuleDocFormat,
): RuleDocument {
  const rawMarkdown =
    rawMarkdownOverride !== null
      ? rawMarkdownOverride
      : blocks.map(renderBlockToMarkdown).filter(Boolean).join('\n\n')

  // Determine section split level: Heading2 if present, else Heading1, else single section
  const hasH2 = blocks.some((b) => b.kind === 'heading' && b.level === 2)
  const hasH1 = blocks.some((b) => b.kind === 'heading' && b.level === 1)
  const splitLevel = hasH2 ? 2 : hasH1 ? 1 : 0

  // Auto-detect title from first H1 heading if not provided
  const firstH1 = blocks.find((b) => b.kind === 'heading' && b.level === 1)
  const resolvedTitle =
    meta.title?.trim() ||
    (firstH1 && firstH1.kind === 'heading' ? firstH1.text : '') ||
    deriveTitleFromFileName(meta.fileName)

  const detectedPair = detectLanguagePairFromText(
    meta.fileName,
    resolvedTitle,
    rawMarkdown.slice(0, 1200),
  )
  const explicitSource = meta.sourceLang?.trim()
  const explicitTarget = meta.targetLang?.trim()
  const normalizedExplicitTarget = explicitTarget
    ? normalizeLangCode(explicitTarget)
    : undefined

  const sourceLang = explicitSource
    ? normalizeLangCode(explicitSource)
    : detectedPair.sourceLang
  const targetLang =
    normalizedExplicitTarget && normalizedExplicitTarget !== 'auto'
      ? normalizedExplicitTarget
      : detectedPair.targetLang
  const role = meta.role ?? detectRuleDocRole(meta.fileName, resolvedTitle)

  interface RawSectionBucket {
    heading: string
    level: number
    blocks: DocBlock[]
    tables: ExtractedTable[]
  }

  const buckets: RawSectionBucket[] = []
  let current: RawSectionBucket | null = null

  if (splitLevel === 0) {
    current = {
      heading: resolvedTitle,
      level: 0,
      blocks: [],
      tables: [],
    }
    buckets.push(current)
  }

  for (const block of blocks) {
    if (
      splitLevel > 0 &&
      block.kind === 'heading' &&
      block.level === splitLevel
    ) {
      current = {
        heading: block.text,
        level: block.level,
        blocks: [block],
        tables: [],
      }
      buckets.push(current)
      continue
    }

    if (!current) {
      // Content appearing before the first split-level heading (e.g., H1 title + intro)
      if (block.kind === 'heading' && block.level === 1 && splitLevel === 2) {
        // Keep H1 in rawMarkdown; only create an intro section if body content follows
        continue
      }
      current = {
        heading: resolvedTitle,
        level: 1,
        blocks: [],
        tables: [],
      }
      buckets.push(current)
    }

    current.blocks.push(block)
    if (block.kind === 'table') {
      current.tables.push({ rows: block.rows })
    }
  }

  if (buckets.length === 0) {
    buckets.push({
      heading: resolvedTitle,
      level: 0,
      blocks: [],
      tables: [],
    })
  }

  const sections: RuleDocSection[] = []
  const allIndexedTerms: IndexedGlossaryRow[] = []
  let totalTablesCount = 0
  let totalTableRowsCount = 0

  for (let idx = 0; idx < buckets.length; idx++) {
    const bucket = buckets[idx]
    const sectionMarkdown = bucket.blocks
      .map(renderBlockToMarkdown)
      .filter(Boolean)
      .join('\n\n')
    const tablesCount = bucket.tables.length
    const tableRowsCount = bucket.tables.reduce(
      (sum, t) => sum + Math.max(0, t.rows.length - 1),
      0,
    )
    totalTablesCount += tablesCount
    totalTableRowsCount += tableRowsCount

    const sectionTerms: IndexedGlossaryRow[] = []
    for (const table of bucket.tables) {
      const indexed = indexTableRows(table.rows, bucket.heading)
      sectionTerms.push(...indexed)
      allIndexedTerms.push(...indexed)
    }

    const kind = classifySectionKind(
      bucket.heading,
      tablesCount,
      tableRowsCount,
      sectionTerms.length,
    )

    sections.push({
      id: slugifyHeading(bucket.heading, idx),
      heading: bucket.heading,
      level: bucket.level,
      markdown: sectionMarkdown,
      chars: sectionMarkdown.length,
      tablesCount,
      tableRowsCount,
      kind,
    })
  }

  const indexedTerms = deduplicateTerms(allIndexedTerms)
  const detectedModes = detectModesFromBlocks(blocks, rawMarkdown)

  const doc: RuleDocument = {
    id: meta.id?.trim() || `doc-${randomUUID()}`,
    title: resolvedTitle,
    fileName: meta.fileName.trim() || 'rule-document.md',
    sourceLang,
    targetLang,
    role,
    format: meta.format ?? defaultFormat,
    ...(meta.sourceUrl?.trim() ? { sourceUrl: meta.sourceUrl.trim() } : {}),
    enabled: meta.enabled ?? true,
    rawMarkdown,
    sections,
    indexedTerms,
    detectedModes,
    totalChars: rawMarkdown.length,
    sectionsCount: sections.length,
    tablesCount: totalTablesCount,
    tableRowsCount: totalTableRowsCount,
    updatedBy: meta.actorEmail.trim() || 'system',
    updatedAt: new Date().toISOString(),
  }

  return RuleDocumentSchema.parse(doc)
}

// ---------------------------------------------------------------------------
// Public Entrypoints
// ---------------------------------------------------------------------------

/**
 * Parses a `.docx` rule document buffer using pure Node.js (`fflate` + `fast-xml-parser`),
 * preserving headings, paragraphs, lists, and all tables as Markdown, classifying sections,
 * detecting writing modes, and indexing glossary terms.
 */
export function parseDocxRuleDocument(
  buffer: Uint8Array,
  meta: RuleDocParseMeta,
): RuleDocument {
  if (hasOle2Magic(buffer)) {
    throw new RuleDocParseError(
      'LEGACY_DOC_UNSUPPORTED',
      'Legacy binary .doc (OLE2) files are not supported. Please convert to .docx.',
    )
  }

  if (!hasZipMagic(buffer)) {
    throw new RuleDocParseError(
      'INVALID_DOCX',
      'Input buffer is not a valid ZIP/DOCX archive.',
    )
  }

  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(buffer)
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err)
    throw new RuleDocParseError(
      'INVALID_DOCX',
      `Failed to decompress DOCX archive: ${detail}`,
    )
  }

  const documentXmlBytes = files['word/document.xml']
  if (!documentXmlBytes || documentXmlBytes.length === 0) {
    throw new RuleDocParseError(
      'INVALID_DOCX',
      'Archive is missing word/document.xml.',
    )
  }

  const xml = new TextDecoder('utf-8').decode(documentXmlBytes)
  const blocks = extractBlocksFromDocxXml(xml)
  return buildRuleDocumentFromBlocks(blocks, null, meta, 'docx')
}

/**
 * Parses a `.md` or `.txt` rule document, preserving the original text as `rawMarkdown`,
 * splitting sections by Markdown headings, extracting tables, detecting writing modes,
 * and indexing glossary terms.
 */
export function parseTextRuleDocument(
  text: string,
  meta: RuleDocParseMeta,
): RuleDocument {
  const normalizedText = text.replace(/\r\n?/g, '\n')
  const blocks = extractBlocksFromMarkdown(normalizedText)
  const inferredFormat = inferFormatFromFileName(meta.fileName)
  const textFormat =
    inferredFormat === 'docx' || inferredFormat === 'xlsx' ? 'md' : inferredFormat
  return buildRuleDocumentFromBlocks(
    blocks,
    normalizedText,
    meta,
    textFormat,
  )
}
