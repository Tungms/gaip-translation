import type { EffectiveRules, PostCheckIssue, PostCheckResult } from '../types.ts'

const WORD_CHAR_RE = /[\p{L}\p{N}_]/u
const CJK_CHAR_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Build a Unicode-aware global RegExp for matching a term in Latin/Vietnamese
 * (with word-boundary lookarounds) or CJK scripts (direct substring match).
 */
function buildTermRegExp(term: string, caseSensitive: boolean): RegExp {
  const trimmed = term.trim()
  const escaped = escapeRegExp(trimmed)
  const chars = Array.from(trimmed)
  const firstChar = chars[0] ?? ''
  const lastChar = chars[chars.length - 1] ?? ''

  const needLeadingBoundary = WORD_CHAR_RE.test(firstChar) && !CJK_CHAR_RE.test(firstChar)
  const needTrailingBoundary = WORD_CHAR_RE.test(lastChar) && !CJK_CHAR_RE.test(lastChar)

  const prefix = needLeadingBoundary ? '(?<![\\p{L}\\p{N}_])' : ''
  const suffix = needTrailingBoundary ? '(?![\\p{L}\\p{N}_])' : ''
  const flags = caseSensitive ? 'gu' : 'giu'

  return new RegExp(`${prefix}${escaped}${suffix}`, flags)
}

function countMatches(text: string, term: string, caseSensitive: boolean): number {
  const trimmed = term.trim()
  if (!trimmed || !text) return 0
  const re = buildTermRegExp(trimmed, caseSensitive)
  let count = 0
  while (re.exec(text) !== null) {
    count += 1
  }
  return count
}

/**
 * Deterministic post-translation compliance check against effective rules.
 * Checks forbidden terms (`doNotUse`) and Glossary / `keepOriginal` preservation.
 */
export function postCheckTranslation(
  sourceText: string,
  translatedText: string,
  rules: EffectiveRules,
): PostCheckResult {
  const issues: PostCheckIssue[] = []
  const matchedGlossaryTerms: string[] = []
  const seenMatched = new Set<string>()
  let appliedGlossaryCount = 0

  for (const entry of rules.doNotUse) {
    const term = entry.term.trim()
    if (!term) continue
    const count = countMatches(translatedText, term, false)
    if (count > 0) {
      const suggestion = entry.replacement?.trim()
      issues.push({
        kind: 'do_not_use',
        term,
        ...(suggestion ? { replacement: suggestion } : {}),
        count,
        detail: suggestion
          ? `Phát hiện từ cấm "${term}" (${count} lần) — gợi ý thay bằng "${suggestion}".`
          : `Phát hiện từ cấm "${term}" (${count} lần) trong bản dịch.`,
      })
    }
  }

  for (const entry of rules.glossary) {
    const source = entry.source.trim()
    if (!source) continue

    const sourceCount = countMatches(sourceText, source, entry.caseSensitive)
    if (sourceCount === 0) continue

    const dedupeKey = entry.caseSensitive ? source : source.toLowerCase()
    if (!seenMatched.has(dedupeKey)) {
      seenMatched.add(dedupeKey)
      matchedGlossaryTerms.push(source)
    }

    if (entry.keepOriginal) {
      const keptCount = countMatches(translatedText, source, entry.caseSensitive)
      if (keptCount === 0) {
        issues.push({
          kind: 'keep_original_missing',
          term: source,
          replacement: source,
          count: sourceCount,
          detail: `Thuật ngữ giữ nguyên "${source}" xuất hiện trong văn bản gốc (${sourceCount} lần) nhưng không còn trong bản dịch.`,
        })
      } else {
        appliedGlossaryCount += 1
      }
    } else {
      const target = entry.target.trim()
      if (!target || countMatches(translatedText, target, entry.caseSensitive) > 0) {
        appliedGlossaryCount += 1
      }
    }
  }

  return {
    passed: issues.length === 0,
    appliedGlossaryCount,
    matchedGlossaryTerms,
    issues,
  }
}
