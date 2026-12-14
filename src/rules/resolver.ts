import type {
  ContextProfile,
  DoNotUseEntry,
  EffectiveRules,
  GlossaryEntry,
  LanguageRuleSet,
} from '../types.ts'

export interface ResolveEffectiveRulesOptions {
  contextId?: string
  promptText?: string
  sourceText?: string
  maxGlossaryEntries?: number
}

const DEFAULT_MAX_GLOSSARY_ENTRIES = 200

const LANG_ALIAS_MAP: Record<string, string> = {
  // English
  en: 'en',
  eng: 'en',
  english: 'en',
  'tiếng anh': 'en',
  'tieng anh': 'en',
  anh: 'en',
  'anh ngữ': 'en',
  'anh ngu': 'en',

  // Vietnamese
  vi: 'vi',
  vie: 'vi',
  vn: 'vi',
  vietnamese: 'vi',
  'tiếng việt': 'vi',
  'tieng viet': 'vi',
  việt: 'vi',
  viet: 'vi',
  'việt ngữ': 'vi',
  'viet ngu': 'vi',

  // Chinese
  zh: 'zh',
  zho: 'zh',
  chi: 'zh',
  cn: 'zh',
  chinese: 'zh',
  mandarin: 'zh',
  'tiếng trung': 'zh',
  'tieng trung': 'zh',
  trung: 'zh',
  'trung quốc': 'zh',
  'trung quoc': 'zh',
  'tiếng hoa': 'zh',
  'tieng hoa': 'zh',
  'hoa ngữ': 'zh',

  // Korean
  ko: 'ko',
  kor: 'ko',
  kr: 'ko',
  korean: 'ko',
  'tiếng hàn': 'ko',
  'tieng han': 'ko',
  hàn: 'ko',
  'hàn quốc': 'ko',
  'han quoc': 'ko',

  // Japanese
  ja: 'ja',
  jpn: 'ja',
  jp: 'ja',
  japanese: 'ja',
  'tiếng nhật': 'ja',
  'tieng nhat': 'ja',
  nhật: 'ja',
  'nhật bản': 'ja',
  'nhat ban': 'ja',

  // Russian
  ru: 'ru',
  rus: 'ru',
  russian: 'ru',
  'tiếng nga': 'ru',
  'tieng nga': 'ru',
  nga: 'ru',

  // French
  fr: 'fr',
  fra: 'fr',
  fre: 'fr',
  french: 'fr',
  'tiếng pháp': 'fr',
  'tieng phap': 'fr',
  pháp: 'fr',
  phap: 'fr',
}

/**
 * Normalizes a human language name, regional BCP-47 tag, or ISO code into a canonical lowercase ISO code.
 *
 * @param input - Raw language identifier (e.g., `"Tiếng Anh"`, `"en-US"`, `"zh-CN"`).
 * @returns Normalized lowercase language code (e.g., `"en"`, `"zh"`).
 */
export function normalizeLangCode(input: string): string {
  const cleaned = input.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ')
  if (!cleaned) return ''

  const direct = LANG_ALIAS_MAP[cleaned]
  if (direct) return direct

  // Regional tags such as en-US, zh-CN, zh_Hans, pt-BR -> primary subtag
  const subtagMatch = /^([a-z]{2,3})[-_][a-z0-9]{2,}$/.exec(cleaned)
  if (subtagMatch) {
    const primary = subtagMatch[1]
    return LANG_ALIAS_MAP[primary] ?? primary
  }

  return cleaned
}

function matchContextProfile(
  contexts: ContextProfile[],
  contextId?: string,
  promptText?: string,
): ContextProfile | undefined {
  if (contexts.length === 0) return undefined

  const wanted = contextId?.trim().toLowerCase()
  if (wanted) {
    const byId = contexts.find((c) => c.id.trim().toLowerCase() === wanted)
    if (byId) return byId
    const byName = contexts.find((c) => c.name.trim().toLowerCase() === wanted)
    if (byName) return byName
  }

  const prompt = promptText?.normalize('NFC').toLowerCase().trim()
  if (!prompt) return undefined

  let best: ContextProfile | undefined
  let bestScore = 0

  for (const ctx of contexts) {
    let score = 0
    for (const kw of ctx.triggerKeywords) {
      const normalizedKw = kw.normalize('NFC').trim().toLowerCase()
      if (normalizedKw && prompt.includes(normalizedKw)) {
        // Weight longer, more specific trigger phrases higher.
        score = Math.max(score, normalizedKw.length)
      }
    }
    if (score > bestScore) {
      bestScore = score
      best = ctx
    }
  }

  return best
}

function glossaryEntriesMatch(a: GlossaryEntry, b: GlossaryEntry): boolean {
  const srcA = a.source.trim()
  const srcB = b.source.trim()
  if (a.caseSensitive && b.caseSensitive) {
    return srcA === srcB
  }
  return srcA.toLowerCase() === srcB.toLowerCase()
}

function mergeGlossary(
  base: GlossaryEntry[],
  overrides: GlossaryEntry[],
): GlossaryEntry[] {
  const merged = base.map((entry) => ({ ...entry }))
  for (const override of overrides) {
    const idx = merged.findIndex((existing) => glossaryEntriesMatch(existing, override))
    if (idx >= 0) {
      merged[idx] = { ...override }
    } else {
      merged.push({ ...override })
    }
  }
  return merged
}

function mergeDoNotUse(
  base: DoNotUseEntry[],
  overrides: DoNotUseEntry[],
): DoNotUseEntry[] {
  const merged = base.map((entry) => ({ ...entry }))
  for (const override of overrides) {
    const targetTerm = override.term.trim().toLowerCase()
    const idx = merged.findIndex(
      (existing) => existing.term.trim().toLowerCase() === targetTerm,
    )
    if (idx >= 0) {
      merged[idx] = { ...override }
    } else {
      merged.push({ ...override })
    }
  }
  return merged
}

function filterGlossaryForSource(
  entries: GlossaryEntry[],
  sourceText: string | undefined,
  maxEntries: number,
): GlossaryEntry[] {
  if (entries.length <= maxEntries) {
    return entries
  }
  if (sourceText === undefined) {
    return entries
  }

  const sourceLower = sourceText.toLowerCase()
  const matched: GlossaryEntry[] = []

  for (const entry of entries) {
    const needle = entry.source.trim()
    if (!needle) continue
    const found = entry.caseSensitive
      ? sourceText.includes(needle)
      : sourceLower.includes(needle.toLowerCase())
    if (found) {
      matched.push(entry)
    }
  }

  if (matched.length <= maxEntries) {
    return matched
  }

  // Keep the most specific matches (keepOriginal first, then longer terms) up to maxEntries.
  return matched
    .slice()
    .sort((a, b) => {
      if (a.keepOriginal !== b.keepOriginal) return a.keepOriginal ? -1 : 1
      return b.source.length - a.source.length
    })
    .slice(0, maxEntries)
}

/**
 * Resolves the effective two-tier translation rules for a target language and optional context.
 *
 * - Only `enabled === true` rule sets are applied; missing or disabled languages return `hasRuleSet: false`.
 * - Tier 2 context profiles (matched via `contextId` or `promptText` trigger keywords) append guidelines,
 *   formatting rules, and examples, and override matching Tier 1 `glossary` / `doNotUse` entries.
 * - When `sourceText` is provided and the merged glossary exceeds `maxGlossaryEntries` (default 200),
 *   only glossary entries appearing in `sourceText` (respecting `caseSensitive`) are kept, capped at `maxGlossaryEntries`.
 *
 * @param ruleSets - All configured language rule sets.
 * @param targetLang - Target language code or human name.
 * @param options - Optional context selector, user prompt text, source text, and glossary cap.
 * @returns Effective merged rules ready for prompt assembly and post-checking.
 */
export function resolveEffectiveRules(
  ruleSets: LanguageRuleSet[],
  targetLang: string,
  options?: ResolveEffectiveRulesOptions,
): EffectiveRules {
  const normalizedLang = normalizeLangCode(targetLang)
  const matchedLang = ruleSets.find(
    (rs) => normalizeLangCode(rs.langCode) === normalizedLang,
  )

  if (!matchedLang || !matchedLang.enabled) {
    return {
      langCode: normalizedLang,
      displayName: matchedLang?.displayName ?? normalizedLang,
      hasRuleSet: false,
      styleGuidelines: [],
      formattingRules: [],
      doNotUse: [],
      glossary: [],
      examples: [],
    }
  }

  const matchedContext = matchContextProfile(
    matchedLang.contexts,
    options?.contextId,
    options?.promptText,
  )

  const styleGuidelines = [
    ...matchedLang.styleGuidelines,
    ...(matchedContext?.extraStyleGuidelines ?? []),
  ]
  const formattingRules = [
    ...matchedLang.formattingRules,
    ...(matchedContext?.extraFormattingRules ?? []),
  ]
  const examples = [
    ...matchedLang.examples,
    ...(matchedContext?.examples ?? []),
  ]
  const doNotUse = mergeDoNotUse(
    matchedLang.doNotUse,
    matchedContext?.doNotUseOverrides ?? [],
  )
  const mergedGlossary = mergeGlossary(
    matchedLang.glossary,
    matchedContext?.glossaryOverrides ?? [],
  )

  const maxGlossary = options?.maxGlossaryEntries ?? DEFAULT_MAX_GLOSSARY_ENTRIES
  const glossary = filterGlossaryForSource(
    mergedGlossary,
    options?.sourceText,
    maxGlossary,
  )

  return {
    langCode: matchedLang.langCode,
    displayName: matchedLang.displayName,
    hasRuleSet: true,
    ...(matchedContext
      ? { contextId: matchedContext.id, contextName: matchedContext.name }
      : {}),
    styleGuidelines,
    formattingRules,
    doNotUse,
    glossary,
    examples,
  }
}
