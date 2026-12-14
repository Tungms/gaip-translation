import type {
  AppliedRuleDocRef,
  AssembledRuleContext,
  IndexedGlossaryRow,
  RuleDocSection,
  RuleDocument,
} from '../types.ts'
import { getLangDisplayName, normalizeLangCode } from './lang.ts'

export const DEFAULT_MAX_CONTEXT_CHARS = 45_000

export interface AssembleRuleContextOptions {
  targetLang: string
  sourceLang?: string
  mode?: string
  sourceText?: string
  maxChars?: number
}

/**
 * Extracts searchable candidate phrases from a glossary term, including
 * the base phrase without parenthetical annotations and the parenthetical text itself.
 * Example: `"Thị trấn Hoàng Hôn (Sunset Town)"` -> `["thị trấn hoàng hôn (sunset town)", "thị trấn hoàng hôn", "sunset town"]`.
 */
function extractSearchCandidates(term: string): string[] {
  const trimmed = term.trim()
  if (!trimmed) return []

  const candidates = new Set<string>()
  const lower = trimmed.toLowerCase()
  if (lower.length >= 2) {
    candidates.add(lower)
  }

  // Strip parenthetical annotations: "Thị trấn Hoàng Hôn (Sunset Town)" -> "Thị trấn Hoàng Hôn"
  const withoutParens = lower.replace(/\s*\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim()
  if (withoutParens.length >= 2) {
    candidates.add(withoutParens)
  }

  // Also include parenthetical inner text if >= 3 chars
  for (const match of lower.matchAll(/\(([^)]+)\)/g)) {
    const inner = match[1].trim()
    if (inner.length >= 3) {
      candidates.add(inner)
    }
  }

  // Split slash-separated alternatives if present (e.g. "cháy vé / săn vé")
  if (withoutParens.includes(' / ')) {
    for (const part of withoutParens.split(' / ')) {
      const clean = part.trim()
      if (clean.length >= 2) candidates.add(clean)
    }
  }

  return Array.from(candidates)
}

function isWordChar(ch: string | undefined): boolean {
  if (!ch) return false
  return /[\p{L}\p{N}]/u.test(ch)
}

/**
 * Checks whether a candidate phrase occurs in `haystackLower` with clean word boundaries
 * so short phrases do not spuriously match substrings inside unrelated words.
 */
function matchesPhraseInText(haystackLower: string, phraseLower: string): boolean {
  let idx = haystackLower.indexOf(phraseLower)
  while (idx !== -1) {
    const before = idx > 0 ? haystackLower[idx - 1] : undefined
    const after =
      idx + phraseLower.length < haystackLower.length
        ? haystackLower[idx + phraseLower.length]
        : undefined
    if (!isWordChar(before) && !isWordChar(after)) {
      return true
    }
    idx = haystackLower.indexOf(phraseLower, idx + 1)
  }
  return false
}

function findMatchedTerms(
  docs: RuleDocument[],
  sourceText: string | undefined,
): IndexedGlossaryRow[] {
  const text = sourceText?.trim()
  if (!text) return []

  const haystackLower = text.toLowerCase()
  const matched: IndexedGlossaryRow[] = []
  const seen = new Set<string>()

  for (const doc of docs) {
    for (const row of doc.indexedTerms) {
      const key = `${row.source.toLowerCase()}|${row.target.toLowerCase()}`
      if (seen.has(key)) continue

      const candidates = extractSearchCandidates(row.source)
      // Also match keepOriginal English terms by their target if different
      if (row.keepOriginal && row.target && row.target !== row.source) {
        candidates.push(...extractSearchCandidates(row.target))
      }

      if (candidates.some((c) => matchesPhraseInText(haystackLower, c))) {
        seen.add(key)
        matched.push(row)
      }
    }
  }

  return matched
}

function collectAvoidTerms(
  docs: RuleDocument[],
): AssembledRuleContext['avoidTerms'] {
  const avoidTerms: AssembledRuleContext['avoidTerms'] = []
  const seen = new Set<string>()

  for (const doc of docs) {
    for (const row of doc.indexedTerms) {
      const avoid = row.avoid?.trim()
      if (!avoid) continue
      const key = avoid.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      avoidTerms.push({
        term: avoid,
        ...(row.target.trim() ? { replacement: row.target.trim() } : {}),
        sectionHeading: row.sectionHeading,
      })
    }
  }

  return avoidTerms
}

function formatPriorityGlossaryMarkdown(matchedTerms: IndexedGlossaryRow[]): string {
  if (matchedTerms.length === 0) return ''
  const lines = [
    '## BẢNG THUẬT NGỮ ƯU TIÊN (KHỚP TRỰC TIẾP VỚI VĂN BẢN CẦN DỊCH)',
    '| Nguồn | Bắt buộc dùng | Tránh dùng | Ghi chú |',
    '| --- | --- | --- | --- |',
  ]
  for (const term of matchedTerms) {
    const esc = (v: string | undefined): string =>
      (v ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, '; ').trim()
    lines.push(
      `| ${esc(term.source)} | ${esc(term.target)} | ${esc(term.avoid)} | ${esc(term.note)} |`,
    )
  }
  return lines.join('\n')
}

function formatDocHeader(doc: RuleDocument): string {
  const label =
    doc.role === 'rule' ? 'TÀI LIỆU QUY TẮC' : 'TÀI LIỆU THAM CHIẾU'
  return `=== ${label}: ${doc.title} (${doc.fileName}) ===`
}

function toAppliedRef(doc: RuleDocument): AppliedRuleDocRef {
  return {
    id: doc.id,
    title: doc.title,
    fileName: doc.fileName,
    role: doc.role,
    sourceLang: doc.sourceLang,
    targetLang: doc.targetLang,
    detectedModes: [...doc.detectedModes],
  }
}

/**
 * Assembles the active rule documents for a translation request into a structured
 * `AssembledRuleContext`. Preserves full verbatim Markdown when within `maxChars`;
 * otherwise guarantees 100% verbatim retention of `prompt`, `core`, `sensitive`,
 * and `general` sections from `rule` documents plus all `matchedTerms` matching
 * `sourceText`, then fills remaining budget with additional glossary and reference content.
 */
export function assembleRuleContext(
  docs: RuleDocument[],
  opts: AssembleRuleContextOptions,
): AssembledRuleContext {
  const targetLang = normalizeLangCode(opts.targetLang)
  const sourceLang = opts.sourceLang ? normalizeLangCode(opts.sourceLang) : 'auto'
  const targetLangName = getLangDisplayName(targetLang)
  const requestedMode = opts.mode?.trim() ? opts.mode.trim().toUpperCase() : undefined
  const maxChars = Math.max(1000, opts.maxChars ?? DEFAULT_MAX_CONTEXT_CHARS)

  // 1. Filter enabled docs matching targetLang (and sourceLang when both are specific)
  const matching = docs.filter((doc) => {
    if (!doc.enabled) return false
    const docTarget = normalizeLangCode(doc.targetLang)
    if (docTarget !== targetLang) return false
    const docSource = normalizeLangCode(doc.sourceLang)
    if (sourceLang !== 'auto' && docSource !== 'auto' && docSource !== sourceLang) {
      return false
    }
    return true
  })

  // 2. Sort: role === 'rule' before role === 'reference' (stable within each role)
  const sorted = [...matching].sort((a, b) => {
    if (a.role === b.role) return 0
    return a.role === 'rule' ? -1 : 1
  })

  if (sorted.length === 0) {
    return {
      sourceLang,
      targetLang,
      targetLangName,
      ...(requestedMode ? { requestedMode } : {}),
      hasRuleDocs: false,
      appliedDocs: [],
      systemInstructions: '',
      matchedTerms: [],
      avoidTerms: [],
      expectsNotesToVerify: false,
    }
  }

  const ruleDocs = sorted.filter((d) => d.role === 'rule')
  const refDocs = sorted.filter((d) => d.role === 'reference')

  const matchedTerms = findMatchedTerms(sorted, opts.sourceText)
  const avoidTerms = collectAvoidTerms(sorted)
  const expectsNotesToVerify = ruleDocs.some((doc) =>
    /NOTES\s+TO\s+VERIFY/i.test(doc.rawMarkdown),
  )

  const totalRawChars = sorted.reduce((sum, doc) => sum + doc.totalChars, 0)
  const modeHeader = requestedMode
    ? `[CHẾ ĐỘ DỊCH ĐƯỢC CHỌN: ${requestedMode}]\n\n`
    : ''

  let systemInstructions = ''

  if (totalRawChars <= maxChars) {
    // Verbatim mode: include every applied doc's full rawMarkdown
    const blocks = sorted.map((doc) => {
      const refNote =
        doc.role === 'reference'
          ? '\n[Lưu ý: Đây là tài liệu tham chiếu giọng văn/phong cách, mức độ ưu tiên thấp hơn Tài liệu Quy tắc.]\n'
          : '\n'
      return `${formatDocHeader(doc)}${refNote}${doc.rawMarkdown}`
    })
    systemInstructions = `${modeHeader}${blocks.join('\n\n')}`.trim()
  } else {
    // Smart budget mode:
    // Priority 1: 100% verbatim prompt, core, sensitive, general sections of all rule docs
    const essentialParts: string[] = []
    const glossarySections: Array<{ doc: RuleDocument; section: RuleDocSection }> = []

    if (modeHeader) {
      essentialParts.push(modeHeader.trim())
    }

    for (const doc of ruleDocs) {
      const essentialSections = doc.sections.filter(
        (s) => s.kind !== 'glossary',
      )
      const docGlossarySections = doc.sections.filter(
        (s) => s.kind === 'glossary',
      )
      for (const gs of docGlossarySections) {
        glossarySections.push({ doc, section: gs })
      }

      if (essentialSections.length > 0) {
        const body = essentialSections.map((s) => s.markdown).join('\n\n')
        essentialParts.push(`${formatDocHeader(doc)}\n${body}`)
      }
    }

    // Priority 2: Matched glossary terms for sourceText (always included in full)
    if (matchedTerms.length > 0) {
      essentialParts.push(formatPriorityGlossaryMarkdown(matchedTerms))
    }

    let assembled = essentialParts.join('\n\n')

    // Priority 3: Fill remaining budget with glossary sections from rule docs
    for (const { section } of glossarySections) {
      const remaining = maxChars - assembled.length - 2
      if (remaining <= 100) break
      if (section.markdown.length <= remaining) {
        assembled += `\n\n${section.markdown}`
      } else {
        // Truncate cleanly at a newline boundary within remaining budget
        const slice = section.markdown.slice(0, remaining - 40)
        const lastNewline = slice.lastIndexOf('\n')
        const cleanSlice = lastNewline > 80 ? slice.slice(0, lastNewline) : slice
        assembled += `\n\n${cleanSlice}\n\n[... phần còn lại của bảng thuật ngữ đã được rút gọn theo ngân sách ngữ cảnh ...]`
        break
      }
    }

    // Priority 4: Reference docs in remaining budget (lower priority than rule docs)
    for (const doc of refDocs) {
      const remaining = maxChars - assembled.length - 2
      if (remaining <= 200) break
      const header = `${formatDocHeader(doc)}\n[Lưu ý: Tài liệu tham chiếu giọng văn, ưu tiên thấp hơn Tài liệu Quy tắc.]\n`
      const availForBody = remaining - header.length
      if (availForBody <= 80) break
      if (doc.rawMarkdown.length <= availForBody) {
        assembled += `\n\n${header}${doc.rawMarkdown}`
      } else {
        const slice = doc.rawMarkdown.slice(0, availForBody - 40)
        const lastNewline = slice.lastIndexOf('\n')
        const cleanSlice = lastNewline > 60 ? slice.slice(0, lastNewline) : slice
        assembled += `\n\n${header}${cleanSlice}\n\n[... trích đoạn tài liệu tham chiếu ...]`
        break
      }
    }

    systemInstructions = assembled.trim()
  }

  return {
    sourceLang,
    targetLang,
    targetLangName,
    ...(requestedMode ? { requestedMode } : {}),
    hasRuleDocs: true,
    appliedDocs: sorted.map(toAppliedRef),
    systemInstructions,
    matchedTerms,
    avoidTerms,
    expectsNotesToVerify,
  }
}
