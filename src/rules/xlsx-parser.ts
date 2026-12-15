import { XMLParser } from 'fast-xml-parser'
import { strFromU8, unzipSync } from 'fflate'
import type { RuleDocument } from '../types.ts'
import {
  buildRuleDocumentFromBlocks,
  RuleDocParseError,
  type DocBlock,
  type RuleDocParseMeta,
} from './doc-parser.ts'
import { detectColumnLangCode } from './lang.ts'

const OLE2_MAGIC = [0xd0, 0xcf, 0x11, 0xe0] as const
const ZIP_MAGIC_0 = 0x50
const ZIP_MAGIC_1 = 0x4b

const xlsxXmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseTagValue: false,
  trimValues: false,
})

interface ParsedSheet {
  name: string
  rows: Array<Map<number, string>>
}

function asArray<T>(value: T | T[] | undefined | null): T[] {
  if (value === undefined || value === null) return []
  return Array.isArray(value) ? value : [value]
}

function extractXmlTextValue(node: unknown): string {
  if (node === undefined || node === null) return ''
  if (typeof node === 'string' || typeof node === 'number' || typeof node === 'boolean') {
    return String(node)
  }
  if (typeof node === 'object') {
    const rec = node as Record<string, unknown>
    if (rec['#text'] !== undefined) {
      return String(rec['#text'])
    }
  }
  return ''
}

function extractRichText(container: unknown): string {
  if (!container || typeof container !== 'object') {
    return extractXmlTextValue(container)
  }
  const rec = container as Record<string, unknown>
  if (rec.t !== undefined) {
    return extractXmlTextValue(rec.t)
  }
  if (rec.r !== undefined) {
    return asArray(rec.r)
      .map((run) => {
        if (!run || typeof run !== 'object') return ''
        return extractXmlTextValue((run as Record<string, unknown>).t)
      })
      .join('')
  }
  return ''
}

function normalizeCellText(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('; ')
    .trim()
}

/**
 * Decodes an Excel A1-style column reference (`"A1"`, `"AA21"`) into a zero-based column index.
 */
function decodeColIndex(cellRef: string | undefined, fallbackIdx: number): number {
  if (!cellRef) return fallbackIdx
  const match = cellRef.match(/^([A-Za-z]+)/)
  if (!match) return fallbackIdx
  const letters = match[1].toUpperCase()
  let col = 0
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64)
  }
  return col - 1
}

function parseSharedStrings(xmlBytes: Uint8Array | undefined): string[] {
  if (!xmlBytes || xmlBytes.length === 0) return []
  try {
    const xml = strFromU8(xmlBytes)
    const parsed = xlsxXmlParser.parse(xml) as {
      sst?: { si?: unknown | unknown[] }
    }
    return asArray(parsed.sst?.si).map((si) => extractRichText(si))
  } catch {
    return []
  }
}

function normalizeWorkbookTarget(target: string): string {
  const cleaned = target.replace(/\\/g, '/').replace(/^\/+/, '')
  if (cleaned.startsWith('xl/')) return cleaned
  if (cleaned.startsWith('../')) return cleaned.replace(/^\.\.\//, '')
  return `xl/${cleaned}`
}

function resolveSheetTargets(
  files: Record<string, Uint8Array>,
): Array<{ name: string; path: string }> {
  const wbBytes = files['xl/workbook.xml']
  if (!wbBytes || wbBytes.length === 0) {
    throw new RuleDocParseError(
      'INVALID_XLSX',
      'Archive is missing xl/workbook.xml.',
    )
  }

  const wbParsed = xlsxXmlParser.parse(strFromU8(wbBytes)) as {
    workbook?: {
      sheets?: {
        sheet?:
          | Record<string, string>
          | Array<Record<string, string>>
      }
    }
  }

  const relMap = new Map<string, string>()
  const relsBytes = files['xl/_rels/workbook.xml.rels']
  if (relsBytes && relsBytes.length > 0) {
    const relsParsed = xlsxXmlParser.parse(strFromU8(relsBytes)) as {
      Relationships?: {
        Relationship?:
          | Record<string, string>
          | Array<Record<string, string>>
      }
    }
    for (const rel of asArray(relsParsed.Relationships?.Relationship)) {
      const id = rel['@_Id']
      const target = rel['@_Target']
      if (id && target) {
        relMap.set(id, normalizeWorkbookTarget(target))
      }
    }
  }

  const resolved: Array<{ name: string; path: string }> = []
  const rawSheets = asArray(wbParsed.workbook?.sheets?.sheet)

  for (let i = 0; i < rawSheets.length; i++) {
    const sheet = rawSheets[i]
    const state = sheet['@_state']?.toLowerCase()
    if (state === 'hidden' || state === 'veryhidden') continue

    const name = (sheet['@_name'] ?? `Sheet ${i + 1}`).trim() || `Sheet ${i + 1}`
    const rId = sheet['@_r:id'] ?? sheet['@_id']
    const relTarget = rId ? relMap.get(rId) : undefined
    const fallbackPath = `xl/worksheets/sheet${i + 1}.xml`
    const sheetPath =
      relTarget && files[relTarget]
        ? relTarget
        : files[fallbackPath]
          ? fallbackPath
          : undefined

    if (sheetPath) {
      resolved.push({ name, path: sheetPath })
    }
  }

  if (resolved.length === 0) {
    const sheetFiles = Object.keys(files)
      .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    for (let i = 0; i < sheetFiles.length; i++) {
      resolved.push({ name: `Sheet ${i + 1}`, path: sheetFiles[i] })
    }
  }

  return resolved
}

function parseWorksheetRows(
  xmlBytes: Uint8Array,
  sharedStrings: readonly string[],
): Array<Map<number, string>> {
  const xml = strFromU8(xmlBytes)
  const parsed = xlsxXmlParser.parse(xml) as {
    worksheet?: {
      sheetData?: {
        row?: Record<string, unknown> | Array<Record<string, unknown>>
      }
    }
  }

  const rows: Array<Map<number, string>> = []
  for (const rawRow of asArray(parsed.worksheet?.sheetData?.row)) {
    const cells = asArray(
      rawRow.c as Record<string, unknown> | Array<Record<string, unknown>> | undefined,
    )
    const rowMap = new Map<number, string>()
    let nextCol = 0

    for (const cell of cells) {
      const colIdx = decodeColIndex(cell['@_r'] as string | undefined, nextCol)
      nextCol = colIdx + 1

      const cellType = (cell['@_t'] as string | undefined) ?? ''
      let text = ''
      if (cellType === 's') {
        const idx = Number(extractXmlTextValue(cell.v))
        if (Number.isInteger(idx) && idx >= 0 && idx < sharedStrings.length) {
          text = sharedStrings[idx]
        }
      } else if (cellType === 'inlineStr') {
        text = extractRichText(cell.is)
      } else if (cellType === 'b') {
        const rawBool = extractXmlTextValue(cell.v).trim()
        text = rawBool === '1' || rawBool.toLowerCase() === 'true' ? 'TRUE' : 'FALSE'
      } else if (cellType === 'e') {
        text = ''
      } else {
        text = extractXmlTextValue(cell.v)
      }

      const normalized = normalizeCellText(text)
      if (normalized) {
        rowMap.set(colIdx, normalized)
      }
    }

    if (rowMap.size > 0) {
      rows.push(rowMap)
    }
  }

  return rows
}

function foldHeader(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .trim()
}

function isGenericSourceHeader(text: string): boolean {
  const folded = foldHeader(text)
  return (
    !folded ||
    folded.includes('tieng viet') ||
    folded === 'vietnamese' ||
    folded === 'source' ||
    folded === 'term' ||
    folded.includes('thuat ngu') ||
    folded.includes('ban goc') ||
    folded.includes('tu khoa')
  )
}

function detectMultiLangHeaderRow(
  row: Map<number, string>,
): { langCols: number[]; firstLangCol: number } | null {
  const langCols: number[] = []
  const distinctLangs = new Set<string>()
  const sortedCols = Array.from(row.keys()).sort((a, b) => a - b)

  for (const colIdx of sortedCols) {
    const val = row.get(colIdx) ?? ''
    const code = detectColumnLangCode(val)
    if (code) {
      langCols.push(colIdx)
      distinctLangs.add(code)
    }
  }

  if (distinctLangs.size >= 2) {
    return { langCols, firstLangCol: langCols[0] }
  }
  return null
}

function rowsToTrimmedTable(rows: Array<Map<number, string>>): string[][] {
  if (rows.length === 0) return []
  const activeColsSet = new Set<number>()
  for (const row of rows) {
    for (const [colIdx, val] of row.entries()) {
      if (val.trim()) activeColsSet.add(colIdx)
    }
  }
  const activeCols = Array.from(activeColsSet).sort((a, b) => a - b)
  if (activeCols.length === 0) return []

  return rows.map((row) => activeCols.map((colIdx) => row.get(colIdx) ?? ''))
}

function convertSheetToBlocks(sheet: ParsedSheet, includeSheetHeading: boolean): DocBlock[] {
  const { name, rows } = sheet
  if (rows.length === 0) return []

  // Detect embedded multi-language header rows (e.g., regional glossary tables in one sheet)
  const multiLangHeaders: Array<{
    rowIdx: number
    langCols: number[]
    firstLangCol: number
  }> = []

  for (let i = 0; i < rows.length; i++) {
    const detected = detectMultiLangHeaderRow(rows[i])
    if (detected) {
      multiLangHeaders.push({ rowIdx: i, ...detected })
    }
  }

  const blocks: DocBlock[] = []

  // Case 1: Single- or multi-section multi-language glossary sheet (e.g. international-glossary.xlsx)
  if (multiLangHeaders.length >= 1) {
    const firstHeaderRowIdx = multiLangHeaders[0].rowIdx

    // Preserve meaningful leading intro rows before the first glossary table (skipping isolated 1-cell noise)
    const leadingRows = rows.slice(0, firstHeaderRowIdx)
    const firstMultiColIdx = leadingRows.findIndex((r) => r.size >= 2)
    if (firstMultiColIdx >= 0) {
      const introSlice = leadingRows.slice(firstMultiColIdx)
      const introTable = rowsToTrimmedTable(introSlice)
      if (introTable.length >= 2 && introTable[0].length >= 2) {
        blocks.push({ kind: 'heading', level: 2, text: name })
        blocks.push({ kind: 'table', rows: introTable })
      }
    }

    for (let h = 0; h < multiLangHeaders.length; h++) {
      const current = multiLangHeaders[h]
      const endRowIdx =
        h + 1 < multiLangHeaders.length ? multiLangHeaders[h + 1].rowIdx : rows.length
      const headerMap = rows[current.rowIdx]
      const dataMaps = rows.slice(current.rowIdx + 1, endRowIdx)

      // Determine source column: normally immediately left of the first language column
      let sourceCol = current.firstLangCol > 0 ? current.firstLangCol - 1 : 0
      const headerCols = Array.from(headerMap.keys()).sort((a, b) => a - b)
      if (current.firstLangCol === 0) {
        sourceCol = 0
      } else {
        // Verify data rows actually populate sourceCol; otherwise inspect earlier columns
        const hasSourceData = dataMaps.some((r) => Boolean(r.get(sourceCol)?.trim()))
        if (!hasSourceData) {
          for (let c = current.firstLangCol - 1; c >= 0; c--) {
            if (dataMaps.some((r) => Boolean(r.get(c)?.trim()))) {
              sourceCol = c
              break
            }
          }
        }
      }

      const rawSourceHeader = headerMap.get(sourceCol) ?? ''
      const leftPrefixCell = sourceCol > 0 ? (headerMap.get(sourceCol - 1) ?? '') : ''
      const isRomanOrNum = /^(?:[IVXLCDM]+|\d{1,2})\.?$/i.test(leftPrefixCell)

      let sectionHeading: string
      let sourceColLabel: string
      if (!isGenericSourceHeader(rawSourceHeader)) {
        sectionHeading =
          isRomanOrNum && leftPrefixCell
            ? `${leftPrefixCell.replace(/\.$/, '')}. ${rawSourceHeader}`
            : rawSourceHeader
        sourceColLabel = 'Tiếng Việt'
      } else {
        sectionHeading =
          multiLangHeaders.length > 1 ? `${name} (${h + 1})` : name
        sourceColLabel = rawSourceHeader || 'Tiếng Việt'
      }

      // Keep sourceCol + every language column + any extra column that actually has data in dataMaps
      const candidateCols = new Set<number>([sourceCol, ...current.langCols])
      for (const colIdx of headerCols) {
        if (colIdx <= sourceCol || candidateCols.has(colIdx)) continue
        if (dataMaps.some((r) => Boolean(r.get(colIdx)?.trim()))) {
          candidateCols.add(colIdx)
        }
      }
      const orderedCols = [
        sourceCol,
        ...Array.from(candidateCols)
          .filter((c) => c !== sourceCol)
          .sort((a, b) => a - b),
      ]

      const tableHeader = orderedCols.map((colIdx, idx) =>
        idx === 0 ? sourceColLabel : (headerMap.get(colIdx) ?? `Col ${colIdx + 1}`),
      )

      const tableRows: string[][] = [tableHeader]
      for (const dataRow of dataMaps) {
        const srcVal = dataRow.get(sourceCol)?.trim() ?? ''
        if (!srcVal) continue
        const rowValues = orderedCols.map((colIdx) => dataRow.get(colIdx) ?? '')
        if (rowValues.slice(1).some((v) => v.trim().length > 0)) {
          tableRows.push(rowValues)
        }
      }

      if (tableRows.length >= 2) {
        blocks.push({ kind: 'heading', level: 2, text: sectionHeading })
        blocks.push({ kind: 'table', rows: tableRows })
      }
    }

    if (blocks.length > 0) {
      return blocks
    }
  }

  // Case 2: Standard spreadsheet table (single header row + data rows)
  let startIdx = 0
  let sectionTitle = name
  if (rows.length >= 3 && rows[0].size === 1 && rows[1].size >= 2) {
    const firstCell = Array.from(rows[0].values())[0]
    if (firstCell) {
      sectionTitle = firstCell
      startIdx = 1
    }
  }

  const trimmedTable = rowsToTrimmedTable(rows.slice(startIdx))
  if (trimmedTable.length === 0) return []

  if (includeSheetHeading || sectionTitle !== name) {
    blocks.push({ kind: 'heading', level: 2, text: sectionTitle })
  }
  if (trimmedTable[0].length === 1) {
    for (const r of trimmedTable) {
      if (r[0]) blocks.push({ kind: 'paragraph', text: r[0] })
    }
  } else {
    blocks.push({ kind: 'table', rows: trimmedTable })
  }

  return blocks
}

/**
 * Parses an `.xlsx` workbook buffer using pure Node.js (`fflate` + `fast-xml-parser`)
 * into a structured `RuleDocument` with Markdown tables, section headings, and
 * indexed single- or multi-language glossary entries.
 */
export function parseXlsxRuleDocument(
  buffer: Uint8Array,
  meta: RuleDocParseMeta,
): RuleDocument {
  if (
    buffer.length >= 4 &&
    buffer[0] === OLE2_MAGIC[0] &&
    buffer[1] === OLE2_MAGIC[1] &&
    buffer[2] === OLE2_MAGIC[2] &&
    buffer[3] === OLE2_MAGIC[3]
  ) {
    throw new RuleDocParseError(
      'LEGACY_XLS_UNSUPPORTED',
      'Legacy binary .xls (OLE2) spreadsheets are not supported. Please save as .xlsx.',
    )
  }

  if (buffer.length < 4 || buffer[0] !== ZIP_MAGIC_0 || buffer[1] !== ZIP_MAGIC_1) {
    throw new RuleDocParseError(
      'INVALID_XLSX',
      'Input buffer is not a valid ZIP/XLSX archive.',
    )
  }

  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(buffer)
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err)
    throw new RuleDocParseError(
      'INVALID_XLSX',
      `Failed to decompress XLSX archive: ${detail}`,
    )
  }

  const sharedStrings = parseSharedStrings(files['xl/sharedStrings.xml'])
  const sheetTargets = resolveSheetTargets(files)

  const parsedSheets: ParsedSheet[] = []
  for (const target of sheetTargets) {
    const sheetBytes = files[target.path]
    if (!sheetBytes || sheetBytes.length === 0) continue
    const rows = parseWorksheetRows(sheetBytes, sharedStrings)
    if (rows.length > 0) {
      parsedSheets.push({ name: target.name, rows })
    }
  }

  if (parsedSheets.length === 0) {
    throw new RuleDocParseError(
      'INVALID_XLSX',
      'Workbook does not contain any non-empty worksheets.',
    )
  }

  const blocks: DocBlock[] = []
  const includeHeading = parsedSheets.length > 1
  for (const sheet of parsedSheets) {
    blocks.push(...convertSheetToBlocks(sheet, includeHeading))
  }

  if (blocks.length === 0) {
    throw new RuleDocParseError(
      'INVALID_XLSX',
      'No readable table or text content was extracted from the workbook.',
    )
  }

  return buildRuleDocumentFromBlocks(blocks, null, meta, 'xlsx')
}
