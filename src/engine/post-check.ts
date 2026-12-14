import type { AssembledRuleContext, PostCheckIssue, PostCheckResult } from '../types.ts'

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
 * Deterministic post-translation compliance check against `AssembledRuleContext`.
 * Checks forbidden terms (`avoidTerms`) and matched glossary / `keepOriginal` preservation.
 */
export function postCheckTranslation(
  sourceText: string,
  translatedText: string,
  rules: AssembledRuleContext,
): PostCheckResult {
  const issues: PostCheckIssue[] = []
  const matchedGlossaryTerms: string[] = []
  const seenAvoid = new Set<string>()
  const seenMatched = new Set<string>()
  let appliedGlossaryCount = 0

  for (const entry of rules.avoidTerms) {
    const term = entry.term.trim()
    if (!term) continue
    const dedupeKey = term.toLowerCase()
    if (seenAvoid.has(dedupeKey)) continue
    seenAvoid.add(dedupeKey)

    const count = countMatches(translatedText, term, false)
    if (count > 0) {
      const suggestion = entry.replacement?.trim()
      const sectionNote = entry.sectionHeading ? ` [mục: ${entry.sectionHeading}]` : ''
      issues.push({
        kind: 'do_not_use',
        term,
        ...(suggestion ? { replacement: suggestion } : {}),
        count,
        detail: suggestion
          ? `Phát hiện từ cần tránh "${term}" (${count} lần) — gợi ý thay bằng "${suggestion}"${sectionNote}.`
          : `Phát hiện từ cần tránh "${term}" (${count} lần) trong bản dịch${sectionNote}.`,
      })
    }
  }

  for (const entry of rules.matchedTerms) {
    const source = entry.source.trim()
    const target = entry.target.trim()
    if (!source) continue

    const sourceCount = countMatches(sourceText, source, false)
    const targetInSourceCount =
      sourceCount === 0 && entry.keepOriginal && target
        ? countMatches(sourceText, target, false)
        : 0
    const matchedInSourceCount = sourceCount > 0 ? sourceCount : targetInSourceCount
    if (matchedInSourceCount === 0) continue

    const dedupeKey = source.toLowerCase()
    if (seenMatched.has(dedupeKey)) continue
    seenMatched.add(dedupeKey)
    matchedGlossaryTerms.push(source)

    if (entry.keepOriginal) {
      const expected = target || source
      const keptExpectedCount = countMatches(translatedText, expected, false)
      const keptSourceCount =
        expected.toLowerCase() !== source.toLowerCase()
          ? countMatches(translatedText, source, false)
          : keptExpectedCount

      if (keptExpectedCount === 0 && keptSourceCount === 0) {
        const sectionNote = entry.sectionHeading ? ` [mục: ${entry.sectionHeading}]` : ''
        issues.push({
          kind: 'keep_original_missing',
          term: expected,
          replacement: expected,
          count: matchedInSourceCount,
          detail: `Thuật ngữ giữ nguyên "${expected}" xuất hiện trong văn bản gốc (${matchedInSourceCount} lần) nhưng không còn trong bản dịch${sectionNote}.`,
        })
      } else {
        appliedGlossaryCount += 1
      }
    } else {
      if (!target || countMatches(translatedText, target, false) > 0) {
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
