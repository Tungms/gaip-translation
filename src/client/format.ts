import type { GlossaryEntry, PostCheckResult, TranslationResultPayload } from '../types.ts'
import type { ToolCardBlock } from './types.ts'

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function parseDateValue(input: unknown): Date | null {
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input
  }
  if (typeof input === 'number' && Number.isFinite(input)) {
    const d = new Date(input)
    return Number.isNaN(d.getTime()) ? null : d
  }
  if (typeof input === 'string') {
    const trimmed = input.trim()
    if (!trimmed) return null
    const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed)
    if (dateOnlyMatch) {
      const year = Number(dateOnlyMatch[1])
      const month = Number(dateOnlyMatch[2]) - 1
      const day = Number(dateOnlyMatch[3])
      const d = new Date(year, month, day)
      return Number.isNaN(d.getTime()) ? null : d
    }
    const d = new Date(trimmed)
    return Number.isNaN(d.getTime()) ? null : d
  }
  return null
}

/** Format a date value as `dd/MM/yyyy` for Vietnamese UI consistency. */
export function formatVnDate(input: unknown): string {
  const date = parseDateValue(input)
  if (!date) return '—'
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`
}

/** Format a date/timestamp value as `dd/MM/yyyy HH:mm` for Audit Log and update trails. */
export function formatVnDateTime(input: unknown): string {
  const date = parseDateValue(input)
  if (!date) return '—'
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

function isPostCheckResult(value: unknown): value is PostCheckResult {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return (
    typeof record.passed === 'boolean' &&
    typeof record.appliedGlossaryCount === 'number' &&
    Array.isArray(record.issues)
  )
}

function isTranslationResultPayload(value: unknown): value is TranslationResultPayload {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  if (record.ok === true) {
    return (
      typeof record.targetLang === 'string' &&
      typeof record.translatedText === 'string' &&
      isPostCheckResult(record.postCheck)
    )
  }
  if (record.ok === false) {
    return typeof record.error === 'string' && typeof record.errorCode === 'string'
  }
  return false
}

function tryParseJsonPayload(raw: string): TranslationResultPayload | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  const candidates: string[] = [trimmed]
  const firstBrace = trimmed.indexOf('{')
  const lastBrace = trimmed.lastIndexOf('}')
  if (firstBrace >= 0 && lastBrace > firstBrace && (firstBrace > 0 || lastBrace < trimmed.length - 1)) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1))
  }

  for (const candidate of candidates) {
    try {
      const parsed: unknown = JSON.parse(candidate)
      if (isTranslationResultPayload(parsed)) {
        return parsed
      }
      if (parsed && typeof parsed === 'object' && 'result' in parsed) {
        const inner = (parsed as { result?: unknown }).result
        if (isTranslationResultPayload(inner)) {
          return inner
        }
      }
    } catch (_err) {
      // Non-JSON text falls through to next candidate or fallback.
    }
  }
  return null
}

/** Extract plain fallback text from a `tool.call.toolview` block. */
export function extractBlockFallbackText(block: ToolCardBlock | null | undefined): string {
  if (!block || typeof block !== 'object') return ''
  const content = block.content
  let text = ''
  if (typeof content === 'string') {
    text = content.trim()
  } else if (Array.isArray(content)) {
    text = content
      .map((part) => {
        if (typeof part === 'string') return part
        if (part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string') {
          return (part as { text: string }).text
        }
        return ''
      })
      .filter(Boolean)
      .join('\n')
      .trim()
  } else if (content && typeof content === 'object' && typeof (content as { message?: unknown }).message === 'string') {
    text = (content as { message: string }).message.trim()
  }
  return text
}

/**
 * Extract a typed {@link TranslationResultPayload} from a `tool.call.toolview` result block.
 * Inspects `block.meta`, `block.meta.payload`, `block.content` (object, JSON string, or text parts).
 */
export function extractTranslationPayload(
  block: ToolCardBlock | null | undefined,
): TranslationResultPayload | null {
  if (!block || typeof block !== 'object') return null

  if (block.meta && typeof block.meta === 'object') {
    if (isTranslationResultPayload(block.meta)) {
      return block.meta
    }
    if ('payload' in block.meta && isTranslationResultPayload(block.meta.payload)) {
      return block.meta.payload
    }
    if ('result' in block.meta && isTranslationResultPayload(block.meta.result)) {
      return block.meta.result
    }
  }

  const content = block.content
  if (isTranslationResultPayload(content)) {
    return content
  }

  if (typeof content === 'string') {
    const parsed = tryParseJsonPayload(content)
    if (parsed) return parsed
  } else if (Array.isArray(content)) {
    for (const part of content) {
      if (isTranslationResultPayload(part)) {
        return part
      }
      if (typeof part === 'string') {
        const parsed = tryParseJsonPayload(part)
        if (parsed) return parsed
      } else if (part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string') {
        const parsed = tryParseJsonPayload((part as { text: string }).text)
        if (parsed) return parsed
      }
    }
  }

  if (block.isError) {
    const errText = extractBlockFallbackText(block)
    if (errText) {
      return {
        ok: false,
        errorCode: 'TOOL_ERROR',
        error: errText,
      }
    }
  }

  return null
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

/** Serialize glossary entries to RFC-4180 CSV with UTF-8 BOM for Excel compatibility. */
export function serializeGlossaryCsv(entries: readonly GlossaryEntry[]): string {
  const header = 'source,target,keepOriginal,caseSensitive,note'
  const rows = entries.map((entry) =>
    [
      escapeCsvCell(entry.source),
      escapeCsvCell(entry.target),
      entry.keepOriginal ? 'true' : 'false',
      entry.caseSensitive ? 'true' : 'false',
      escapeCsvCell(entry.note ?? ''),
    ].join(','),
  )
  return `\uFEFF${[header, ...rows].join('\n')}\n`
}

/** Serialize glossary entries to formatted JSON for export. */
export function serializeGlossaryJson(entries: readonly GlossaryEntry[]): string {
  const clean = entries.map(({ source, target, keepOriginal, caseSensitive, note }) => ({
    source,
    target,
    keepOriginal,
    caseSensitive,
    ...(note ? { note } : {}),
  }))
  return `${JSON.stringify(clean, null, 2)}\n`
}

/** Generate a stable client-side identifier for new rule/glossary/context entries. */
export function generateClientId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}
