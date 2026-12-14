import type { PostCheckResult, TranslationResultPayload } from '../types.ts'
import type { SupportedLocale, ToolCardBlock } from './types.ts'

export const SOURCE_LANG_OPTIONS = ['auto', 'vi', 'en', 'zh', 'ko', 'ja', 'ru', 'fr'] as const
export const TARGET_LANG_OPTIONS = ['en', 'vi', 'zh', 'ko', 'ja', 'ru', 'fr'] as const

const LANG_SHORT_VI: Record<string, string> = {
  auto: 'Tự động',
  vi: 'Việt',
  en: 'Anh',
  zh: 'Trung',
  ko: 'Hàn',
  ja: 'Nhật',
  ru: 'Nga',
  fr: 'Pháp',
}

const LANG_SHORT_EN: Record<string, string> = {
  auto: 'Auto',
  vi: 'Vietnamese',
  en: 'English',
  zh: 'Chinese',
  ko: 'Korean',
  ja: 'Japanese',
  ru: 'Russian',
  fr: 'French',
}

const LANG_FULL_VI: Record<string, string> = {
  auto: 'Tự động',
  vi: 'Tiếng Việt',
  en: 'Tiếng Anh',
  zh: 'Tiếng Trung',
  ko: 'Tiếng Hàn',
  ja: 'Tiếng Nhật',
  ru: 'Tiếng Nga',
  fr: 'Tiếng Pháp',
}

const LANG_FULL_EN: Record<string, string> = {
  auto: 'Auto-detect',
  vi: 'Vietnamese',
  en: 'English',
  zh: 'Chinese',
  ko: 'Korean',
  ja: 'Japanese',
  ru: 'Russian',
  fr: 'French',
}

/** Return the full localized name of a language code (for dropdown selects). */
export function getLangFullName(code: string, locale: SupportedLocale = 'vi'): string {
  const key = code.trim().toLowerCase()
  const table = locale === 'en' ? LANG_FULL_EN : LANG_FULL_VI
  return table[key] ?? code.toUpperCase()
}

/** Return the compact localized name of a language code (for pair badges). */
export function getLangShortName(code: string, locale: SupportedLocale = 'vi'): string {
  const key = code.trim().toLowerCase()
  const table = locale === 'en' ? LANG_SHORT_EN : LANG_SHORT_VI
  return table[key] ?? code.toUpperCase()
}

/** Format a source → target language pair such as `Việt → Anh` or `Tự động → Nhật`. */
export function formatLangPair(
  sourceLang: string,
  targetLang: string,
  locale: SupportedLocale = 'vi',
): string {
  return `${getLangShortName(sourceLang || 'auto', locale)} → ${getLangShortName(targetLang, locale)}`
}

/** Format byte size into a compact human-readable string (`B`, `KB`, `MB`). */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${Math.round(bytes)} B`
  const kb = bytes / 1024
  if (kb < 1024) {
    return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`
  }
  const mb = kb / 1024
  return `${mb.toFixed(1)} MB`
}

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
export function formatDateVi(input: unknown): string {
  const date = parseDateValue(input)
  if (!date) return '—'
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`
}

/** Format a date/timestamp value as `dd/MM/yyyy HH:mm`. */
export function formatDateTimeVi(input: unknown): string {
  const date = parseDateValue(input)
  if (!date) return '—'
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

const LANG_TOKEN_MAP: Record<string, string> = {
  viet: 'vi',
  vietnam: 'vi',
  vietnamese: 'vi',
  vi: 'vi',
  vn: 'vi',
  anh: 'en',
  english: 'en',
  en: 'en',
  eng: 'en',
  trung: 'zh',
  hoa: 'zh',
  chinese: 'zh',
  zh: 'zh',
  cn: 'zh',
  han: 'ko',
  korean: 'ko',
  ko: 'ko',
  kr: 'ko',
  nhat: 'ja',
  japanese: 'ja',
  ja: 'ja',
  jp: 'ja',
  nga: 'ru',
  russian: 'ru',
  ru: 'ru',
  phap: 'fr',
  french: 'fr',
  fr: 'fr',
}

const LANG_TOKEN_PATTERN = Object.keys(LANG_TOKEN_MAP)
  .sort((a, b) => b.length - a.length)
  .join('|')

const LANG_PAIR_REGEX = new RegExp(
  `(?<![a-z0-9])(${LANG_TOKEN_PATTERN})(?:\\s*(?:[-–—_/>→]|to|sang)\\s*|\\s+)(${LANG_TOKEN_PATTERN})(?![a-z0-9])`,
  'i',
)

function stripDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
}

/**
 * Guess a source/target language pair from an uploaded file name
 * (e.g. `Guide dịch Việt – Anh.docx` -> `{ sourceLang: 'vi', targetLang: 'en' }`).
 */
export function guessLangPairFromFileName(
  name: string,
): { sourceLang: string; targetLang: string } | null {
  if (!name || typeof name !== 'string') return null
  const withoutExt = name.replace(/\.[^.]+$/, '')
  const normalized = stripDiacritics(withoutExt).toLowerCase()
  const match = LANG_PAIR_REGEX.exec(normalized)
  if (!match) return null

  const sourceLang = LANG_TOKEN_MAP[match[1].toLowerCase()]
  const targetLang = LANG_TOKEN_MAP[match[2].toLowerCase()]
  if (!sourceLang || !targetLang || sourceLang === targetLang) {
    return null
  }
  return { sourceLang, targetLang }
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
  if (
    firstBrace >= 0 &&
    lastBrace > firstBrace &&
    (firstBrace > 0 || lastBrace < trimmed.length - 1)
  ) {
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
        if (
          part &&
          typeof part === 'object' &&
          typeof (part as { text?: unknown }).text === 'string'
        ) {
          return (part as { text: string }).text
        }
        return ''
      })
      .filter(Boolean)
      .join('\n')
      .trim()
  } else if (
    content &&
    typeof content === 'object' &&
    typeof (content as { message?: unknown }).message === 'string'
  ) {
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
      } else if (
        part &&
        typeof part === 'object' &&
        typeof (part as { text?: unknown }).text === 'string'
      ) {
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
