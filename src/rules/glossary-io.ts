import { randomUUID } from 'node:crypto'
import {
  GlossaryEntrySchema,
  type GlossaryEntry,
  type GlossaryImportMode,
  type GlossaryImportResult,
} from '../types.ts'

export interface GlossaryParseError {
  line: number
  message: string
}

export type GlossaryParseResult =
  | { ok: true; entries: GlossaryEntry[] }
  | { ok: false; errors: GlossaryParseError[] }

interface ParsedCsvRow {
  line: number
  cells: string[]
}

const CSV_HEADERS = [
  'source',
  'target',
  'keepOriginal',
  'caseSensitive',
  'note',
] as const

function stripBom(text: string): string {
  return text.startsWith('\uFEFF') ? text.slice(1) : text
}

/**
 * Pure RFC-4180 CSV parser preserving the 1-based starting line number of every logical row.
 */
function parseRfc4180Rows(raw: string): {
  rows: ParsedCsvRow[]
  errors: GlossaryParseError[]
} {
  const text = stripBom(raw)
  const rows: ParsedCsvRow[] = []
  const errors: GlossaryParseError[] = []

  let currentRow: string[] = []
  let currentField = ''
  let inQuotes = false
  let fieldStartLine = 1
  let rowStartLine = 1
  let line = 1
  let i = 0

  while (i < text.length) {
    const ch = text[i]

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentField += '"'
          i += 2
          continue
        }
        inQuotes = false
        i += 1
        continue
      }
      if (ch === '\r') {
        if (text[i + 1] === '\n') {
          currentField += '\n'
          line += 1
          i += 2
          continue
        }
        currentField += '\n'
        line += 1
        i += 1
        continue
      }
      if (ch === '\n') {
        currentField += '\n'
        line += 1
        i += 1
        continue
      }
      currentField += ch
      i += 1
      continue
    }

    // Outside quotes
    if (ch === '"' && currentField.length === 0) {
      inQuotes = true
      fieldStartLine = line
      i += 1
      continue
    }

    if (ch === ',') {
      currentRow.push(currentField)
      currentField = ''
      i += 1
      continue
    }

    if (ch === '\r' || ch === '\n') {
      currentRow.push(currentField)
      rows.push({ line: rowStartLine, cells: currentRow })
      currentRow = []
      currentField = ''
      if (ch === '\r' && text[i + 1] === '\n') {
        i += 2
      } else {
        i += 1
      }
      line += 1
      rowStartLine = line
      continue
    }

    currentField += ch
    i += 1
  }

  if (inQuotes) {
    errors.push({
      line: fieldStartLine,
      message: 'Chuỗi trích dẫn CSV thiếu dấu ngoặc kép đóng (").',
    })
  }

  if (currentRow.length > 0 || currentField.length > 0) {
    currentRow.push(currentField)
    rows.push({ line: rowStartLine, cells: currentRow })
  }

  return { rows, errors }
}

function parseBooleanCell(
  raw: string | undefined,
  fieldName: string,
  line: number,
  errors: GlossaryParseError[],
): boolean {
  const val = (raw ?? '').trim().toLowerCase()
  if (val === '' || val === 'false' || val === '0' || val === 'no' || val === 'không' || val === 'khong') {
    return false
  }
  if (val === 'true' || val === '1' || val === 'yes' || val === 'có' || val === 'co' || val === 'x') {
    return true
  }
  errors.push({
    line,
    message: `Giá trị boolean không hợp lệ ở cột "${fieldName}": "${raw ?? ''}".`,
  })
  return false
}

/**
 * Parses a UTF-8 RFC-4180 CSV glossary document with columns
 * `source,target,keepOriginal,caseSensitive,note` (and optional `id`).
 *
 * @param csvText - Raw CSV text (UTF-8 BOM supported).
 * @returns Parsed `GlossaryEntry[]` on success or line-indexed validation errors.
 */
export function parseGlossaryCsv(csvText: string): GlossaryParseResult {
  const { rows, errors } = parseRfc4180Rows(csvText)
  if (errors.length > 0) {
    return { ok: false, errors }
  }

  const nonEmptyRows = rows.filter((r) =>
    r.cells.some((cell) => cell.trim().length > 0),
  )
  if (nonEmptyRows.length === 0) {
    return {
      ok: false,
      errors: [{ line: 1, message: 'Tệp CSV trống, không có dòng tiêu đề.' }],
    }
  }

  const headerRow = nonEmptyRows[0]
  const colIndex = new Map<string, number>()
  headerRow.cells.forEach((cell, idx) => {
    const normalized = cell.trim().toLowerCase().replace(/[\s_-]+/g, '')
    if (normalized) {
      colIndex.set(normalized, idx)
    }
  })

  const sourceIdx = colIndex.get('source')
  const targetIdx = colIndex.get('target')
  const keepOriginalIdx = colIndex.get('keeporiginal')
  const caseSensitiveIdx = colIndex.get('casesensitive')
  const noteIdx = colIndex.get('note')
  const idIdx = colIndex.get('id')

  if (sourceIdx === undefined) {
    return {
      ok: false,
      errors: [
        {
          line: headerRow.line,
          message: 'Thiếu cột bắt buộc "source" trong dòng tiêu đề CSV.',
        },
      ],
    }
  }

  const entries: GlossaryEntry[] = []

  for (const row of nonEmptyRows.slice(1)) {
    const source = (row.cells[sourceIdx] ?? '').trim()
    if (!source) {
      errors.push({
        line: row.line,
        message: 'Thiếu trường bắt buộc "source".',
      })
      continue
    }

    const keepOriginal = parseBooleanCell(
      keepOriginalIdx !== undefined ? row.cells[keepOriginalIdx] : undefined,
      'keepOriginal',
      row.line,
      errors,
    )
    const caseSensitive = parseBooleanCell(
      caseSensitiveIdx !== undefined ? row.cells[caseSensitiveIdx] : undefined,
      'caseSensitive',
      row.line,
      errors,
    )

    let target = (targetIdx !== undefined ? row.cells[targetIdx] ?? '' : '').trim()
    if (keepOriginal && !target) {
      target = source
    } else if (!keepOriginal && !target) {
      errors.push({
        line: row.line,
        message: 'Thiếu trường "target" khi keepOriginal=false.',
      })
      continue
    }

    const rawNote = (noteIdx !== undefined ? row.cells[noteIdx] ?? '' : '').trim()
    const rawId = (idIdx !== undefined ? row.cells[idIdx] ?? '' : '').trim()

    const candidate: GlossaryEntry = {
      id: rawId || randomUUID(),
      source,
      target,
      keepOriginal,
      caseSensitive,
      ...(rawNote ? { note: rawNote } : {}),
    }

    const validated = GlossaryEntrySchema.safeParse(candidate)
    if (!validated.success) {
      errors.push({
        line: row.line,
        message: validated.error.issues.map((iss) => iss.message).join('; '),
      })
      continue
    }

    entries.push(validated.data)
  }

  if (errors.length > 0) {
    return { ok: false, errors }
  }

  return { ok: true, entries }
}

function escapeCsvCell(value: string): string {
  if (
    value.includes(',') ||
    value.includes('"') ||
    value.includes('\n') ||
    value.includes('\r')
  ) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

/**
 * Serializes glossary entries into an RFC-4180 compliant CSV string with standard headers.
 *
 * @param entries - Glossary entries to export.
 * @returns CSV text with header `source,target,keepOriginal,caseSensitive,note`.
 */
export function serializeGlossaryCsv(entries: GlossaryEntry[]): string {
  const lines: string[] = [CSV_HEADERS.join(',')]
  for (const entry of entries) {
    const row = [
      escapeCsvCell(entry.source),
      escapeCsvCell(entry.target),
      entry.keepOriginal ? 'true' : 'false',
      entry.caseSensitive ? 'true' : 'false',
      escapeCsvCell(entry.note ?? ''),
    ]
    lines.push(row.join(','))
  }
  return lines.join('\n')
}

/**
 * Parses a JSON glossary payload accepting either a bare `GlossaryEntry[]` array
 * or an object `{ glossary: GlossaryEntry[] }`.
 *
 * @param jsonText - Raw JSON text.
 * @returns Parsed `GlossaryEntry[]` on success or 1-based item-indexed validation errors.
 */
export function parseGlossaryJson(jsonText: string): GlossaryParseResult {
  const cleaned = stripBom(jsonText).trim()
  if (!cleaned) {
    return {
      ok: false,
      errors: [{ line: 1, message: 'Tệp JSON trống.' }],
    }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(cleaned)
  } catch (err) {
    return {
      ok: false,
      errors: [
        {
          line: 1,
          message: `Cú pháp JSON không hợp lệ: ${err instanceof Error ? err.message : String(err)}`,
        },
      ],
    }
  }

  let rawItems: unknown[]
  if (Array.isArray(parsed)) {
    rawItems = parsed
  } else if (
    parsed !== null &&
    typeof parsed === 'object' &&
    'glossary' in parsed &&
    Array.isArray((parsed as { glossary: unknown }).glossary)
  ) {
    rawItems = (parsed as { glossary: unknown[] }).glossary
  } else {
    return {
      ok: false,
      errors: [
        {
          line: 1,
          message: 'JSON phải là mảng GlossaryEntry hoặc object chứa mảng "glossary".',
        },
      ],
    }
  }

  const entries: GlossaryEntry[] = []
  const errors: GlossaryParseError[] = []

  rawItems.forEach((item, index) => {
    const itemLine = index + 1
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      errors.push({
        line: itemLine,
        message: `Phần tử #${itemLine} phải là một object.`,
      })
      return
    }

    const record = item as Record<string, unknown>

    if (typeof record.source !== 'string' || record.source.trim().length === 0) {
      errors.push({
        line: itemLine,
        message: `Phần tử #${itemLine}: thiếu trường bắt buộc "source".`,
      })
      return
    }
    const source = record.source.trim()

    let keepOriginal = false
    if (record.keepOriginal !== undefined) {
      if (typeof record.keepOriginal !== 'boolean') {
        errors.push({
          line: itemLine,
          message: `Phần tử #${itemLine}: trường "keepOriginal" phải là boolean.`,
        })
        return
      }
      keepOriginal = record.keepOriginal
    }

    let caseSensitive = false
    if (record.caseSensitive !== undefined) {
      if (typeof record.caseSensitive !== 'boolean') {
        errors.push({
          line: itemLine,
          message: `Phần tử #${itemLine}: trường "caseSensitive" phải là boolean.`,
        })
        return
      }
      caseSensitive = record.caseSensitive
    }

    let target = ''
    if (record.target !== undefined) {
      if (typeof record.target !== 'string') {
        errors.push({
          line: itemLine,
          message: `Phần tử #${itemLine}: trường "target" phải là chuỗi.`,
        })
        return
      }
      target = record.target.trim()
    }

    if (keepOriginal && !target) {
      target = source
    } else if (!keepOriginal && !target) {
      errors.push({
        line: itemLine,
        message: `Phần tử #${itemLine}: thiếu trường "target" khi keepOriginal=false.`,
      })
      return
    }

    let note: string | undefined
    if (record.note !== undefined && record.note !== null) {
      if (typeof record.note !== 'string') {
        errors.push({
          line: itemLine,
          message: `Phần tử #${itemLine}: trường "note" phải là chuỗi.`,
        })
        return
      }
      const trimmedNote = record.note.trim()
      if (trimmedNote) note = trimmedNote
    }

    const rawId =
      typeof record.id === 'string' && record.id.trim().length > 0
        ? record.id.trim()
        : randomUUID()

    const validated = GlossaryEntrySchema.safeParse({
      id: rawId,
      source,
      target,
      keepOriginal,
      caseSensitive,
      ...(note !== undefined ? { note } : {}),
    })

    if (!validated.success) {
      errors.push({
        line: itemLine,
        message: `Phần tử #${itemLine}: ${validated.error.issues.map((iss) => iss.message).join('; ')}`,
      })
      return
    }

    entries.push(validated.data)
  })

  if (errors.length > 0) {
    return { ok: false, errors }
  }

  return { ok: true, entries }
}

/**
 * Serializes glossary entries as formatted JSON.
 *
 * @param entries - Glossary entries to export.
 * @returns Pretty-printed JSON string.
 */
export function serializeGlossaryJson(entries: GlossaryEntry[]): string {
  return JSON.stringify(entries, null, 2)
}

function entriesMatchBySource(a: GlossaryEntry, b: GlossaryEntry): boolean {
  const srcA = a.source.trim()
  const srcB = b.source.trim()
  if (a.caseSensitive && b.caseSensitive) {
    return srcA === srcB
  }
  return srcA.toLowerCase() === srcB.toLowerCase()
}

function entriesContentEqual(a: GlossaryEntry, b: GlossaryEntry): boolean {
  return (
    a.source.trim() === b.source.trim() &&
    a.target === b.target &&
    a.keepOriginal === b.keepOriginal &&
    a.caseSensitive === b.caseSensitive &&
    (a.note ?? '') === (b.note ?? '')
  )
}

/**
 * Merges or replaces an existing glossary list with incoming validated entries.
 *
 * - `merge`: matches by `source` respecting `caseSensitive`; updates differing matches, skips identical ones, appends new terms.
 * - `replace`: replaces the glossary with the deduplicated incoming entries.
 *
 * @param existing - Current glossary entries.
 * @param incoming - Incoming glossary entries to import.
 * @param mode - `'merge'` or `'replace'`.
 * @returns Next glossary array and import statistics.
 */
export function mergeGlossaryEntries(
  existing: GlossaryEntry[],
  incoming: GlossaryEntry[],
  mode: GlossaryImportMode,
): { entries: GlossaryEntry[]; stats: GlossaryImportResult } {
  let added = 0
  let updated = 0
  let skipped = 0

  if (mode === 'replace') {
    const next: GlossaryEntry[] = []
    for (const item of incoming) {
      const idx = next.findIndex((e) => entriesMatchBySource(e, item))
      if (idx >= 0) {
        if (entriesContentEqual(next[idx], item)) {
          skipped += 1
        } else {
          next[idx] = { ...item, id: next[idx].id }
          updated += 1
        }
      } else {
        next.push({ ...item })
        added += 1
      }
    }
    return {
      entries: next,
      stats: { added, updated, skipped, total: next.length },
    }
  }

  const next = existing.map((e) => ({ ...e }))
  for (const item of incoming) {
    const idx = next.findIndex((e) => entriesMatchBySource(e, item))
    if (idx >= 0) {
      if (entriesContentEqual(next[idx], item)) {
        skipped += 1
      } else {
        next[idx] = { ...item, id: next[idx].id }
        updated += 1
      }
    } else {
      next.push({ ...item })
      added += 1
    }
  }

  return {
    entries: next,
    stats: { added, updated, skipped, total: next.length },
  }
}
