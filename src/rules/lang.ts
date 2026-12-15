import type { RuleDocRole } from '../types.ts'

/**
 * Language code normalization, display names, multi-column header detection,
 * and smart language-pair & role detection from filenames, titles, and text samples.
 */

export const SUPPORTED_SOURCE_LANG_CODES = [
  'auto',
  'all',
  'vi',
  'en',
  'zh',
  'zh-hans',
  'zh-hant',
  'ko',
  'ja',
  'ru',
  'fr',
  'th',
  'hi',
  'ar',
] as const

export const SUPPORTED_TARGET_LANG_CODES = [
  'all',
  'en',
  'vi',
  'zh',
  'zh-hans',
  'zh-hant',
  'ko',
  'ja',
  'ru',
  'fr',
  'th',
  'hi',
  'ar',
] as const

const DISPLAY_NAMES: Record<string, string> = {
  auto: 'Tự động',
  all: 'Tất cả ngôn ngữ (Dùng chung)',
  vi: 'Tiếng Việt',
  en: 'Tiếng Anh',
  zh: 'Tiếng Trung',
  'zh-hans': 'Tiếng Trung (Giản thể)',
  'zh-hant': 'Tiếng Trung (Phồn thể)',
  ko: 'Tiếng Hàn',
  ja: 'Tiếng Nhật',
  ru: 'Tiếng Nga',
  fr: 'Tiếng Pháp',
  de: 'Tiếng Đức',
  es: 'Tiếng Tây Ban Nha',
  th: 'Tiếng Thái',
  hi: 'Tiếng Hindi',
  ar: 'Tiếng Ả Rập',
}

/**
 * Removes Vietnamese diacritics and normalizes whitespace/case for fuzzy matching.
 */
function foldAscii(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .trim()
}

function cleanPhrase(folded: string): string {
  return folded
    .replace(/[()[\]{}–—/_|,:;]+/g, ' ')
    .replace(/\s*-\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const SINGLE_LANG_ALIASES: Array<{ code: string; patterns: string[] }> = [
  {
    code: 'auto',
    patterns: ['auto', 'tu dong', 'tu dong nhan dien', 'detect', 'auto detect'],
  },
  {
    code: 'all',
    patterns: [
      '*',
      'all',
      'any',
      'tat ca',
      'tat ca ngon ngu',
      'tat ca ngon ngu dung chung',
      'moi ngon ngu',
      'dung chung',
      'universal',
      'global',
      'all languages',
      'all language',
      'da ngon ngu',
      'multilingual',
    ],
  },
  {
    code: 'zh-hans',
    patterns: [
      'zh-hans',
      'zh_hans',
      'zh hans',
      'zh-cn',
      'zh_cn',
      'zh cn',
      'zh-sg',
      'zh_sg',
      'zh sg',
      'zh-hans-cn',
      'zh-hans-sg',
      'zh-chs',
      'chs',
      'gian the',
      'trung gian the',
      'tieng trung gian the',
      'tieng trung gian the zh hans',
      'simplified',
      'simplified chinese',
      'chinese simplified',
      'trung quoc dai luc',
    ],
  },
  {
    code: 'zh-hant',
    patterns: [
      'zh-hant',
      'zh_hant',
      'zh hant',
      'zh-tw',
      'zh_tw',
      'zh tw',
      'zh-hk',
      'zh_hk',
      'zh hk',
      'zh-mo',
      'zh_mo',
      'zh mo',
      'zh-hant-tw',
      'zh-hant-hk',
      'zh-cht',
      'cht',
      'phon the',
      'trung phon the',
      'tieng trung phon the',
      'tieng trung phon the dai',
      'tieng trung phon the dai zh hant',
      'tieng dai',
      'dai',
      'dai loan',
      'tieng dai loan',
      'traditional',
      'traditional chinese',
      'chinese traditional',
      'taiwanese',
    ],
  },
  {
    code: 'vi',
    patterns: ['vi', 'vn', 'vie', 'viet', 'vietnamese', 'tieng viet'],
  },
  {
    code: 'en',
    patterns: [
      'en',
      'eng',
      'anh',
      'english',
      'tieng anh',
      'british english',
      'american english',
    ],
  },
  {
    code: 'zh',
    patterns: [
      'zh',
      'cn',
      'zho',
      'chi',
      'trung',
      'hoa',
      'chinese',
      'mandarin',
      'tieng trung',
      'tieng hoa',
      'trung quoc',
    ],
  },
  {
    code: 'ko',
    patterns: ['ko', 'kr', 'kor', 'han', 'korean', 'tieng han', 'han quoc'],
  },
  {
    code: 'ja',
    patterns: ['ja', 'jp', 'jpn', 'nhat', 'japanese', 'tieng nhat', 'nhat ban'],
  },
  {
    code: 'ru',
    patterns: ['ru', 'rus', 'nga', 'russian', 'tieng nga'],
  },
  {
    code: 'fr',
    patterns: ['fr', 'fra', 'fre', 'phap', 'french', 'tieng phap'],
  },
  {
    code: 'de',
    patterns: ['de', 'deu', 'ger', 'duc', 'german', 'tieng duc'],
  },
  {
    code: 'es',
    patterns: [
      'es',
      'spa',
      'tay ban nha',
      'spanish',
      'tieng tay ban nha',
    ],
  },
  {
    code: 'th',
    patterns: ['th', 'tha', 'thai', 'tieng thai', 'thai lan', 'thailand'],
  },
  {
    code: 'hi',
    patterns: ['hi', 'hin', 'hindi', 'tieng hindi', 'an do', 'tieng an do'],
  },
  {
    code: 'ar',
    patterns: [
      'ar',
      'ara',
      'arabic',
      'a rap',
      'tieng a rap',
      'arap',
      'tieng arap',
      'msa',
      'modern standard arabic',
    ],
  },
]

const PAIR_TOKEN_TO_CODE: Record<string, string> = {
  // Multi-word / variant tokens first
  'zh-hans': 'zh-hans',
  zh_hans: 'zh-hans',
  'zh-cn': 'zh-hans',
  'zh-sg': 'zh-hans',
  'simplified chinese': 'zh-hans',
  'trung gian the': 'zh-hans',
  'gian the': 'zh-hans',
  'zh-hant': 'zh-hant',
  zh_hant: 'zh-hant',
  'zh-tw': 'zh-hant',
  'zh-hk': 'zh-hant',
  'traditional chinese': 'zh-hant',
  'trung phon the': 'zh-hant',
  'phon the': 'zh-hant',
  'tieng dai': 'zh-hant',
  'a rap': 'ar',
  'tay ban nha': 'es',

  // Standard tokens
  vi: 'vi',
  vn: 'vi',
  viet: 'vi',
  vietnamese: 'vi',
  en: 'en',
  eng: 'en',
  anh: 'en',
  english: 'en',
  zh: 'zh',
  cn: 'zh',
  trung: 'zh',
  hoa: 'zh',
  chinese: 'zh',
  ko: 'ko',
  kr: 'ko',
  han: 'ko',
  korean: 'ko',
  ja: 'ja',
  jp: 'ja',
  nhat: 'ja',
  japanese: 'ja',
  ru: 'ru',
  nga: 'ru',
  russian: 'ru',
  fr: 'fr',
  phap: 'fr',
  french: 'fr',
  de: 'de',
  duc: 'de',
  german: 'de',
  es: 'es',
  spanish: 'es',
  th: 'th',
  thai: 'th',
  hi: 'hi',
  hindi: 'hi',
  ar: 'ar',
  arabic: 'ar',
  arap: 'ar',
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Normalizes a language code, locale tag (e.g., `vi-VN`, `en-US`, `zh-CN`, `zh-TW`, `zh-Hans`, `zh-Hant`),
 * Vietnamese/English language name (e.g., `"tiếng anh"`, `"tiếng thái"`, `"tiếng ả rập"`, `"giản thể"`, `"tiếng đài"`),
 * universal markers (`"*"`, `"all"`, `"dùng chung"`, `"mọi ngôn ngữ"`),
 * or pair shorthand (e.g., `"viet-anh"` -> `"en"`, `"vi-zh-hans"` -> `"zh-hans"`) into a canonical code.
 */
export function normalizeLangCode(input: string): string {
  const raw = input.trim()
  if (!raw) return 'auto'

  if (raw === '*') return 'all'
  if (/简体|簡體/.test(raw)) return 'zh-hans'
  if (/繁體|繁体|正體/.test(raw)) return 'zh-hant'

  const folded = foldAscii(raw)
  const cleaned = cleanPhrase(folded)

  // Explicit Chinese script/region BCP-47 tags before generic locale matching
  if (/^zh[-_](?:hans(?:[-_][a-z]{2})?|cn|sg|chs)$/.test(folded)) {
    return 'zh-hans'
  }
  if (/^zh[-_](?:hant(?:[-_][a-z]{2})?|tw|hk|mo|cht)$/.test(folded)) {
    return 'zh-hant'
  }

  // Check locale tags like vi-VN, en-US, ko-KR, th-TH, hi-IN, ar-SA
  const localeMatch = folded.match(/^([a-z]{2,3})[-_]([a-z]{2,4})$/)
  if (localeMatch) {
    const first = localeMatch[1]
    const second = localeMatch[2]
    const isSameLangLocale =
      (first === 'vi' && second === 'vn') ||
      (first === 'en' && ['us', 'gb', 'uk', 'au', 'ca', 'nz'].includes(second)) ||
      (first === 'ko' && second === 'kr') ||
      (first === 'ja' && second === 'jp') ||
      (first === 'ru' && second === 'ru') ||
      (first === 'fr' && ['fr', 'ca', 'be', 'ch'].includes(second)) ||
      (first === 'de' && ['de', 'at', 'ch'].includes(second)) ||
      (first === 'es' && ['es', 'mx', 'ar', 'us'].includes(second)) ||
      (first === 'th' && second === 'th') ||
      (first === 'hi' && second === 'in') ||
      (first === 'ar' && ['sa', 'ae', 'eg', 'qa', 'kw', 'bh', 'om', 'jo', 'lb', 'xa'].includes(second))

    if (isSameLangLocale) {
      return first
    }

    const srcCode = PAIR_TOKEN_TO_CODE[first]
    const tgtCode = PAIR_TOKEN_TO_CODE[second]
    if (srcCode && tgtCode && srcCode !== tgtCode) {
      return tgtCode
    }
  }

  // Pair shorthand like "viet-anh", "vi -> en", "vi-zh-hans", "vi-zh-hant"
  const pairMatch = folded.match(
    /^([a-z]+)\s*(?:-|–|—|_|->|=>|→|\bto\b|\bsang\b)\s*([a-z]+(?:[-_][a-z]+)?)$/,
  )
  if (pairMatch) {
    const srcCode = PAIR_TOKEN_TO_CODE[pairMatch[1]]
    const tgtCode = PAIR_TOKEN_TO_CODE[pairMatch[2]]
    if (srcCode && tgtCode && srcCode !== tgtCode) {
      return tgtCode
    }
  }

  // Exact match against aliases (raw folded and punctuation-cleaned)
  const candidates = [
    folded,
    cleaned,
    folded.replace(/^tieng\s+/, ''),
    cleaned.replace(/^tieng\s+/, ''),
  ]
  for (const candidate of candidates) {
    if (!candidate) continue
    for (const entry of SINGLE_LANG_ALIASES) {
      if (entry.patterns.includes(candidate)) {
        return entry.code
      }
    }
  }

  // Fallback to clean lowercase ISO / BCP-47 code (preserving hyphenated script tags like zh-hans)
  const bcpMatch = folded.match(/^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/)
  if (bcpMatch) {
    return bcpMatch[0]
  }
  const isoMatch = folded.match(/^[a-z]{2,8}$/)
  if (isoMatch) {
    return isoMatch[0]
  }

  return folded.slice(0, 16) || 'auto'
}

/**
 * Returns the Vietnamese display name for a canonical language code.
 */
export function getLangDisplayName(code: string): string {
  const normalized = normalizeLangCode(code)
  return DISPLAY_NAMES[normalized] ?? normalized.toUpperCase()
}

/**
 * Recognizes a target language code from a glossary table column header cell
 * (e.g., `"Tiếng Nga (RU)"` -> `"ru"`, `"Tiếng Trung Giản thể (ZH-Hans)"` -> `"zh-hans"`,
 * `"Tiếng Đài"` -> `"zh-hant"`, `"Tiếng Ả Rập (AR)"` -> `"ar"`).
 * Returns `null` for non-language columns (`STT`, `ACC quản trị`, `Ghi chú`, etc.).
 */
export function detectColumnLangCode(headerCell: string): string | null {
  const raw = headerCell.trim()
  if (!raw) return null
  if (/简体|簡體/.test(raw)) return 'zh-hans'
  if (/繁體|繁体|正體/.test(raw)) return 'zh-hant'

  const folded = foldAscii(raw)
  const cleaned = cleanPhrase(folded)
  if (!cleaned) return null

  // Explicit parenthesized / token codes take highest priority
  if (/\bzh[-_\s]?hans\b/.test(folded) || /\bsimplified\b/.test(cleaned) || /\bgian the\b/.test(cleaned)) {
    return 'zh-hans'
  }
  if (
    /\bzh[-_\s]?hant\b/.test(folded) ||
    /\btraditional\b/.test(cleaned) ||
    /\bphon the\b/.test(cleaned) ||
    /\btieng dai\b/.test(cleaned) ||
    /\bdai loan\b/.test(cleaned) ||
    cleaned === 'dai'
  ) {
    // Distinguish "Tiếng Trung/Đài" (main Chinese column when separate "Tiếng Đài" exists)
    if (/\btieng trung\b/.test(cleaned) && !/\bphon the\b/.test(cleaned) && !/\bzh[-_\s]?hant\b/.test(folded)) {
      return 'zh'
    }
    return 'zh-hant'
  }

  // Check explicit parenthesized ISO code like "(RU)", "(KO)", "(TH)", "(HI)", "(AR)", "(EN)"
  const parenCodeMatch = folded.match(/\(([a-z]{2}(?:-[a-z]{4})?)\)/)
  if (parenCodeMatch) {
    const code = normalizeLangCode(parenCodeMatch[1])
    if (DISPLAY_NAMES[code] && code !== 'auto' && code !== 'all') {
      return code
    }
  }

  const headerMatchers: Array<{ code: string; re: RegExp }> = [
    { code: 'vi', re: /^(?:tieng viet|vietnamese|vi)$/ },
    { code: 'en', re: /^(?:tieng anh|english|en)(?:\s+.*)?$/ },
    { code: 'ru', re: /^(?:tieng nga|russian|ru)(?:\s+.*)?$/ },
    { code: 'ko', re: /^(?:tieng han|korean|ko)(?:\s+.*)?$/ },
    { code: 'ja', re: /^(?:tieng nhat|japanese|ja)(?:\s+.*)?$/ },
    { code: 'fr', re: /^(?:tieng phap|french|fr)(?:\s+.*)?$/ },
    { code: 'de', re: /^(?:tieng duc|german|de)(?:\s+.*)?$/ },
    { code: 'es', re: /^(?:tieng tay ban nha|spanish|es)(?:\s+.*)?$/ },
    { code: 'th', re: /^(?:tieng thai|thai|th)(?:\s+.*)?$/ },
    { code: 'hi', re: /^(?:tieng hindi|hindi|hi)(?:\s+.*)?$/ },
    { code: 'ar', re: /^(?:tieng a rap|tieng arap|arabic|ar)(?:\s+.*)?$/ },
    { code: 'zh', re: /^(?:tieng trung|tieng hoa|chinese|mandarin|zh)(?:\s+.*)?$/ },
  ]

  for (const matcher of headerMatchers) {
    if (matcher.re.test(cleaned)) {
      return matcher.code
    }
  }

  return null
}

const PAIR_TOKEN_PATTERN = Object.keys(PAIR_TOKEN_TO_CODE)
  .sort((a, b) => b.length - a.length)
  .map(escapeRegExp)
  .join('|')

const EXPLICIT_PAIR_REGEX = new RegExp(
  `(?:^|[^a-z0-9])(${PAIR_TOKEN_PATTERN})\\s*(?:-|–|—|_|->|=>|→|/|\\bto\\b|\\bsang\\b)\\s*(${PAIR_TOKEN_PATTERN})(?:$|[^a-z0-9])`,
  'i',
)

const TIENG_PAIR_REGEX = new RegExp(
  `tieng\\s+(${PAIR_TOKEN_PATTERN})\\s*(?:-|–|—|->|=>|→|\\bsang\\b|\\bto\\b)\\s*(?:tieng\\s+)?(${PAIR_TOKEN_PATTERN})(?:$|[^a-z0-9])`,
  'i',
)

const UNIVERSAL_FILENAME_RE =
  /(?:^|[-_\s.])(?:general[-_\s]?rules|universal[-_\s]?rules|common[-_\s]?rules|all[-_\s]?lang(?:uage)?s?|multilingual|da[-_\s]?ngon[-_\s]?ngu|intl[-_\s]?core|international[-_\s]?(?:glossary|rules|core|guide)|dung[-_\s]?chung|moi[-_\s]?ngon[-_\s]?ngu)(?:$|[-_\s.])/i

const UNIVERSAL_TEXT_RE =
  /(?:\ball\s+languages\b|\binternational\s+languages\b|\bmultilingual\b|\bda\s+ngon\s+ngu\b|\btat\s+ca\s+ngon\s+ngu\b|\bmoi\s+ngon\s+ngu\b|\bdung\s+chung\b|\bten\s+rieng\s+quoc\s+te\b|\btrich\s+luc\s+quoc\s+te\b|\binternational\s+glossary\b)/i

const FILENAME_SOURCE_PREFIX_RE = /^(vi|en|zh|ko|ja|ru|fr|th|hi|ar)[-_]/i

function inferUniversalSourceLang(
  fileName: string,
  title?: string,
  sampleText?: string,
): string {
  const baseName = foldAscii(fileName.replace(/^.*[\\/]/, ''))
  const prefixMatch = baseName.match(FILENAME_SOURCE_PREFIX_RE)
  if (prefixMatch) {
    return normalizeLangCode(prefixMatch[1])
  }

  const combined = foldAscii(`${title ?? ''}\n${(sampleText ?? '').slice(0, 1500)}`)
  if (
    /\btieng viet\b/.test(combined) ||
    /\bviet\s*(?:->|→|-|to|sang)\b/.test(combined) ||
    /\bquoc te\b/.test(combined) ||
    /\bphu quoc\b/.test(combined)
  ) {
    return 'vi'
  }

  return 'auto'
}

function extractPairFromCandidate(
  text: string,
): { sourceLang: string; targetLang: string } | null {
  const folded = foldAscii(text)
  if (!folded) return null

  const tiengMatch = folded.match(TIENG_PAIR_REGEX)
  if (tiengMatch) {
    const src = PAIR_TOKEN_TO_CODE[tiengMatch[1]]
    const tgt = PAIR_TOKEN_TO_CODE[tiengMatch[2]]
    if (src && tgt && src !== tgt) {
      return { sourceLang: src, targetLang: tgt }
    }
  }

  const pairMatch = folded.match(EXPLICIT_PAIR_REGEX)
  if (pairMatch) {
    const src = PAIR_TOKEN_TO_CODE[pairMatch[1]]
    const tgt = PAIR_TOKEN_TO_CODE[pairMatch[2]]
    if (src && tgt && src !== tgt) {
      return { sourceLang: src, targetLang: tgt }
    }
  }

  return null
}

/**
 * Detects a `(sourceLang, targetLang)` pair (including universal `targetLang: 'all'`
 * and separate `zh-hans` / `zh-hant`, `th`, `hi`, `ar`) from filename, document title,
 * and an optional text sample. Defaults to `{ sourceLang: 'vi', targetLang: 'en' }`.
 */
export function detectLanguagePairFromText(
  fileName: string,
  title?: string,
  sampleText?: string,
): { sourceLang: string; targetLang: string } {
  const baseName = fileName.replace(/^.*[\\/]/, '')
  const foldedFileName = foldAscii(baseName)
  const foldedTitle = foldAscii(title ?? '')
  const foldedSample = foldAscii((sampleText ?? '').slice(0, 1200))

  // 1. Filename universal patterns (e.g. general-rules.md, vi-intl-core-rules.md,
  //    vi-multilingual-guide.md, international-glossary.md/.xlsx)
  if (UNIVERSAL_FILENAME_RE.test(foldedFileName)) {
    return {
      sourceLang: inferUniversalSourceLang(baseName, title, sampleText),
      targetLang: 'all',
    }
  }

  // 2. Explicit pair in filename (e.g. vi-zh-hans-guide.md, vi-th-guide.md, Guide dich Viet-Anh.docx)
  const filePair = extractPairFromCandidate(baseName)
  if (filePair) return filePair

  // 3. Universal patterns in title (before checking title pair so "Hướng Dẫn Dịch Đa Ngôn Ngữ (Việt → Nga, Hàn...)" -> vi -> all)
  if (foldedTitle && UNIVERSAL_TEXT_RE.test(foldedTitle)) {
    return {
      sourceLang: inferUniversalSourceLang(baseName, title, sampleText),
      targetLang: 'all',
    }
  }

  // 4. Explicit pair in title
  const titlePair = extractPairFromCandidate(title ?? '')
  if (titlePair) return titlePair

  // 5. Universal patterns in sample text (header/intro)
  if (foldedSample && UNIVERSAL_TEXT_RE.test(foldedSample.slice(0, 500))) {
    return {
      sourceLang: inferUniversalSourceLang(baseName, title, sampleText),
      targetLang: 'all',
    }
  }

  // 6. Explicit pair in sample text
  const samplePair = extractPairFromCandidate((sampleText ?? '').slice(0, 1000))
  if (samplePair) return samplePair

  return { sourceLang: 'vi', targetLang: 'en' }
}

const REFERENCE_HINT_RE =
  /(?:^|[-_\s.])(?:sample|example|reference|tham[-_\s]?chieu|bai[-_\s]?mau|style[-_\s]?sample|voice[-_\s]?sample)(?:$|[-_\s.])/i

const RULE_HINT_RE =
  /(?:^|[-_\s.])(?:rule|rules|guide|glossary|quy[-_\s]?tac|huong[-_\s]?dan|thuat[-_\s]?ngu|prompt|checklist)(?:$|[-_\s.])/i

/**
 * Infers whether an uploaded document acts as an authoritative `'rule'` document
 * or a lower-priority `'reference'` style sample from its filename and title.
 */
export function detectRuleDocRole(
  fileName: string,
  title?: string,
): RuleDocRole {
  const baseName = foldAscii(fileName.replace(/^.*[\\/]/, ''))
  const foldedTitle = foldAscii(title ?? '')
  const combined = `${baseName} ${foldedTitle}`

  if (RULE_HINT_RE.test(combined)) {
    return 'rule'
  }
  if (REFERENCE_HINT_RE.test(combined)) {
    return 'reference'
  }
  return 'rule'
}
