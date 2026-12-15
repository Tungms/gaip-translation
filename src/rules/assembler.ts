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

interface MatchedDocEntry {
  doc: RuleDocument
  targetTier: number
  sourceRank: number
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

  // Split "VN - EN" compound titles like "Nụ hôn của Biển cả - Kiss of the Sea"
  if (withoutParens.includes(' - ')) {
    for (const part of withoutParens.split(' - ')) {
      const clean = part.trim()
      if (clean.length >= 3) candidates.add(clean)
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

function isWildcardSource(code: string): boolean {
  return code === 'auto' || code === 'all'
}

function matchesSourceLang(docSource: string, requestSource: string): boolean {
  if (isWildcardSource(requestSource) || isWildcardSource(docSource)) {
    return true
  }
  return docSource === requestSource
}

/**
 * Computes the specificity tier (1 = exact, 2 = generic/fallback Chinese, 3 = universal `all`)
 * or returns `null` when the document must NOT apply to `requestTarget`.
 */
function getTargetMatchTier(
  docTarget: string,
  requestTarget: string,
  hasGenericZhDoc: boolean,
): number | null {
  if (requestTarget === 'all') {
    return docTarget === 'all' ? 1 : null
  }
  if (requestTarget === 'zh-hans') {
    if (docTarget === 'zh-hans') return 1
    if (docTarget === 'zh') return 2
    if (docTarget === 'all') return 3
    return null
  }
  if (requestTarget === 'zh-hant') {
    if (docTarget === 'zh-hant') return 1
    if (docTarget === 'zh') return 2
    if (docTarget === 'all') return 3
    return null
  }
  if (requestTarget === 'zh') {
    if (docTarget === 'zh') return 1
    if (!hasGenericZhDoc && docTarget === 'zh-hans') return 2
    if (docTarget === 'all') return 3
    return null
  }
  if (docTarget === requestTarget) return 1
  if (docTarget === 'all') return 3
  return null
}

function lookupByLang(
  map: Record<string, string> | undefined,
  targetLang: string,
): { value: string; fallbackFromZhHans?: boolean } | null {
  if (!map) return null
  const exact = map[targetLang]?.trim()
  if (exact) return { value: exact }

  if (targetLang === 'zh-hant') {
    const fromHans = map['zh-hans']?.trim() || map.zh?.trim()
    if (fromHans) return { value: fromHans, fallbackFromZhHans: true }
  } else if (targetLang === 'zh-hans') {
    const fromZh = map.zh?.trim()
    if (fromZh) return { value: fromZh }
  } else if (targetLang === 'zh') {
    const fromHans = map['zh-hans']?.trim()
    if (fromHans) return { value: fromHans }
  }

  return null
}

function resolveGlossaryRowForTarget(
  row: IndexedGlossaryRow,
  targetLang: string,
): IndexedGlossaryRow | null {
  if (!row.targetsByLang || Object.keys(row.targetsByLang).length === 0) {
    if (row.targetLang) {
      const rowLang = normalizeLangCode(row.targetLang)
      if (targetLang !== 'all' && rowLang !== targetLang && !(targetLang === 'zh' && rowLang === 'zh-hans')) {
        return null
      }
    }
    return row
  }

  if (targetLang === 'all') {
    return row
  }

  const resolved = lookupByLang(row.targetsByLang, targetLang)
  if (!resolved) {
    return null
  }

  const avoidLookup = lookupByLang(row.avoidByLang, targetLang)
  const avoid = avoidLookup?.value || row.avoid
  const noteParts = [
    row.note?.trim(),
    resolved.fallbackFromZhHans
      ? 'Chuyển từ cột ZH-Hans sang chữ Phồn thể (NOTES TO VERIFY)'
      : undefined,
  ].filter(Boolean)
  const note = noteParts.length > 0 ? noteParts.join(' — ') : undefined

  return {
    source: row.source,
    target: resolved.value,
    targetLang,
    ...(avoid ? { avoid } : {}),
    ...(note ? { note } : {}),
    sectionHeading: row.sectionHeading,
    keepOriginal: row.source.toLowerCase() === resolved.value.toLowerCase(),
  }
}

function findMatchedTerms(
  entries: MatchedDocEntry[],
  sourceText: string | undefined,
  targetLang: string,
): IndexedGlossaryRow[] {
  const text = sourceText?.trim()
  if (!text) return []

  const haystackLower = text.toLowerCase()
  const matched: IndexedGlossaryRow[] = []
  const seenExact = new Set<string>()
  // Track the highest-priority tier that already supplied a translation for each source term,
  // so specific target-language guides override lower-priority universal glossaries cleanly.
  const bestTierBySource = new Map<string, number>()

  for (const entry of entries) {
    for (const rawRow of entry.doc.indexedTerms) {
      const row = resolveGlossaryRowForTarget(rawRow, targetLang)
      if (!row) continue

      const sourceKey = row.source.toLowerCase()
      const existingBestTier = bestTierBySource.get(sourceKey)
      if (existingBestTier !== undefined && entry.targetTier > existingBestTier) {
        continue
      }

      const exactKey = `${sourceKey}|${row.target.toLowerCase()}`
      if (seenExact.has(exactKey)) continue

      const candidates = extractSearchCandidates(row.source)
      // Also match keepOriginal terms by their target if different
      if (row.keepOriginal && row.target && row.target !== row.source) {
        candidates.push(...extractSearchCandidates(row.target))
      }

      if (candidates.some((c) => matchesPhraseInText(haystackLower, c))) {
        seenExact.add(exactKey)
        if (existingBestTier === undefined || entry.targetTier < existingBestTier) {
          bestTierBySource.set(sourceKey, entry.targetTier)
        }
        matched.push(row)
      }
    }
  }

  return matched
}

function collectAvoidTerms(
  entries: MatchedDocEntry[],
  targetLang: string,
): AssembledRuleContext['avoidTerms'] {
  const avoidTerms: AssembledRuleContext['avoidTerms'] = []
  const seen = new Set<string>()

  for (const entry of entries) {
    for (const row of entry.doc.indexedTerms) {
      if (row.avoidByLang && Object.keys(row.avoidByLang).length > 0) {
        const avoidLookup = lookupByLang(row.avoidByLang, targetLang)
        const avoid = avoidLookup?.value?.trim()
        if (!avoid) continue
        const key = avoid.toLowerCase()
        if (seen.has(key)) continue
        seen.add(key)
        const replacement = lookupByLang(row.targetsByLang, targetLang)?.value?.trim()
        avoidTerms.push({
          term: avoid,
          ...(replacement ? { replacement } : {}),
          sectionHeading: row.sectionHeading,
        })
        continue
      }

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
  const scopeTag =
    normalizeLangCode(doc.targetLang) === 'all' ? ' [Dùng chung mọi ngôn ngữ]' : ''
  return `=== ${label}${scopeTag}: ${doc.title} (${doc.fileName}) ===`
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
 * `AssembledRuleContext`.
 *
 * Matching precedence:
 * 1. `role === 'rule'` precedes `role === 'reference'`.
 * 2. Within each role, exact target-language docs precede generic Chinese (`zh`)
 *    and universal (`targetLang === 'all'`) docs so specific language guides override
 *    general rules cleanly.
 * 3. `zh-hans` and `zh-hant` are strictly isolated from each other.
 *
 * Preserves full verbatim Markdown when within `maxChars`; otherwise guarantees
 * 100% verbatim retention of `prompt`, `core`, `sensitive`, and `general` sections
 * from `rule` documents plus all `matchedTerms` matching `sourceText`, then fills
 * remaining budget with additional glossary and reference content.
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

  // Check whether any enabled source-matching generic `zh` doc exists (for `zh` fallback logic)
  const hasGenericZhDoc =
    targetLang === 'zh' &&
    docs.some(
      (doc) =>
        doc.enabled &&
        normalizeLangCode(doc.targetLang) === 'zh' &&
        matchesSourceLang(normalizeLangCode(doc.sourceLang), sourceLang),
    )

  // 1. Filter enabled docs matching sourceLang & targetLang (including universal `all` & Chinese variants)
  const matchedEntries: MatchedDocEntry[] = []
  for (const doc of docs) {
    if (!doc.enabled) continue
    const docSource = normalizeLangCode(doc.sourceLang)
    if (!matchesSourceLang(docSource, sourceLang)) continue

    const docTarget = normalizeLangCode(doc.targetLang)
    const targetTier = getTargetMatchTier(docTarget, targetLang, hasGenericZhDoc)
    if (targetTier === null) continue

    const sourceRank =
      !isWildcardSource(sourceLang) && docSource === sourceLang ? 0 : 1
    matchedEntries.push({ doc, targetTier, sourceRank })
  }

  // 2. Sort: role ('rule' before 'reference') -> targetTier (exact before generic/universal) -> sourceRank
  const sortedEntries = [...matchedEntries].sort((a, b) => {
    if (a.doc.role !== b.doc.role) {
      return a.doc.role === 'rule' ? -1 : 1
    }
    if (a.targetTier !== b.targetTier) {
      return a.targetTier - b.targetTier
    }
    if (a.sourceRank !== b.sourceRank) {
      return a.sourceRank - b.sourceRank
    }
    return 0
  })

  if (sortedEntries.length === 0) {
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

  const sorted = sortedEntries.map((e) => e.doc)
  const ruleDocs = sorted.filter((d) => d.role === 'rule')
  const refDocs = sorted.filter((d) => d.role === 'reference')

  const matchedTerms = findMatchedTerms(sortedEntries, opts.sourceText, targetLang)
  const avoidTerms = collectAvoidTerms(sortedEntries, targetLang)
  const expectsNotesToVerify = ruleDocs.some((doc) =>
    /NOTES\s+TO\s+VERIFY/i.test(doc.rawMarkdown),
  )

  const totalRawChars = sorted.reduce((sum, doc) => sum + doc.totalChars, 0)
  const modeHeader = requestedMode
    ? `[CHẾ ĐỘ DỊCH ĐƯỢC CHỌN: ${requestedMode}]\n\n`
    : ''

  let systemInstructions = ''

  if (totalRawChars <= maxChars) {
    // Verbatim mode: include every applied doc's full rawMarkdown in priority order
    const blocks = sorted.map((doc) => {
      const refNote =
        doc.role === 'reference'
          ? '\n[Lưu ý: Đây là tài liệu tham chiếu giọng văn/phong cách, mức độ ưu tiên thấp hơn Tài liệu Quy tắc.]\n'
          : '\n'
      return `${formatDocHeader(doc)}${refNote}${doc.rawMarkdown}`
    })
    const priorityBlock =
      matchedTerms.length > 0 &&
      sorted.some((d) => normalizeLangCode(d.targetLang) === 'all')
        ? `\n\n${formatPriorityGlossaryMarkdown(matchedTerms)}`
        : ''
    systemInstructions = `${modeHeader}${blocks.join('\n\n')}${priorityBlock}`.trim()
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

    // Priority 3: Fill remaining budget with glossary sections from rule docs (specific target before universal)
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
