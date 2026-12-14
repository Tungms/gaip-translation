/**
 * Language code normalization, display names, and language-pair detection
 * from rule document filenames, titles, and text samples.
 */

const DISPLAY_NAMES: Record<string, string> = {
  auto: 'Tự động',
  vi: 'Tiếng Việt',
  en: 'Tiếng Anh',
  zh: 'Tiếng Trung',
  ko: 'Tiếng Hàn',
  ja: 'Tiếng Nhật',
  ru: 'Tiếng Nga',
  fr: 'Tiếng Pháp',
  de: 'Tiếng Đức',
  es: 'Tiếng Tây Ban Nha',
  th: 'Tiếng Thái',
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

const SINGLE_LANG_ALIASES: Array<{ code: string; patterns: string[] }> = [
  {
    code: 'auto',
    patterns: ['auto', 'tu dong', 'any', 'detect', 'tat ca', 'all'],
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
    patterns: ['th', 'tha', 'thai', 'tieng thai', 'thai lan'],
  },
]

const PAIR_TOKEN_TO_CODE: Record<string, string> = {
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
}

/**
 * Normalizes a language code, locale tag (e.g., `vi-VN`, `en-US`, `zh-CN`),
 * Vietnamese/English language name (e.g., `"tiếng anh"`, `"trung"`, `"hàn"`),
 * or pair shorthand (e.g., `"viet-anh"` -> `"en"` as target) into a canonical code.
 */
export function normalizeLangCode(input: string): string {
  const raw = input.trim()
  if (!raw) return 'auto'

  const folded = foldAscii(raw)

  // Check locale tags like vi-VN, en-US, zh-CN, zh-Hans, pt-BR
  const localeMatch = folded.match(/^([a-z]{2,3})[-_]([a-z]{2,4})$/)
  if (localeMatch) {
    const first = localeMatch[1]
    const second = localeMatch[2]
    // Distinguish locale tag (en-us, vi-vn, zh-cn, zh-tw, ja-jp, ko-kr)
    // from language pair (viet-anh, vi-en, en-vi, anh-viet)
    const isSameLangLocale =
      (first === 'vi' && second === 'vn') ||
      (first === 'en' && ['us', 'gb', 'uk', 'au', 'ca', 'nz'].includes(second)) ||
      (first === 'zh' && ['cn', 'tw', 'hk', 'sg', 'hans', 'hant'].includes(second)) ||
      (first === 'ko' && second === 'kr') ||
      (first === 'ja' && second === 'jp') ||
      (first === 'ru' && second === 'ru') ||
      (first === 'fr' && ['fr', 'ca', 'be', 'ch'].includes(second)) ||
      (first === 'de' && ['de', 'at', 'ch'].includes(second)) ||
      (first === 'es' && ['es', 'mx', 'ar', 'us'].includes(second)) ||
      (first === 'th' && second === 'th')

    if (isSameLangLocale) {
      return first
    }

    const srcCode = PAIR_TOKEN_TO_CODE[first]
    const tgtCode = PAIR_TOKEN_TO_CODE[second]
    if (srcCode && tgtCode && srcCode !== tgtCode) {
      return tgtCode
    }
  }

  // Pair shorthand like "viet-anh", "anh - viet", "vi -> en"
  const pairMatch = folded.match(
    /^([a-z]+)\s*(?:-|–|—|->|=>|to|sang)\s*([a-z]+)$/,
  )
  if (pairMatch) {
    const srcCode = PAIR_TOKEN_TO_CODE[pairMatch[1]]
    const tgtCode = PAIR_TOKEN_TO_CODE[pairMatch[2]]
    if (srcCode && tgtCode && srcCode !== tgtCode) {
      return tgtCode
    }
  }

  // Exact match against aliases
  for (const entry of SINGLE_LANG_ALIASES) {
    if (entry.patterns.includes(folded)) {
      return entry.code
    }
  }

  // Fallback: strip leading "tieng " or match prefix/word
  const stripped = folded.replace(/^tieng\s+/, '')
  for (const entry of SINGLE_LANG_ALIASES) {
    if (entry.patterns.includes(stripped)) {
      return entry.code
    }
  }

  // Fallback to clean lowercase ISO-like code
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

const PAIR_TOKEN_PATTERN = Object.keys(PAIR_TOKEN_TO_CODE)
  .sort((a, b) => b.length - a.length)
  .join('|')

const EXPLICIT_PAIR_REGEX = new RegExp(
  `(?:^|[^a-z])(${PAIR_TOKEN_PATTERN})\\s*(?:-|–|—|->|=>|→|/|\\bto\\b|\\bsang\\b)\\s*(${PAIR_TOKEN_PATTERN})(?:$|[^a-z])`,
  'i',
)

const TIENG_PAIR_REGEX = new RegExp(
  `tieng\\s+(${PAIR_TOKEN_PATTERN})\\s*(?:-|–|—|->|=>|→|sang|to)\\s*(?:tieng\\s+)?(${PAIR_TOKEN_PATTERN})`,
  'i',
)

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
 * Detects a `(sourceLang, targetLang)` pair from filename, document title,
 * and an optional text sample. Defaults to `{ sourceLang: 'vi', targetLang: 'en' }`.
 */
export function detectLanguagePairFromText(
  fileName: string,
  title?: string,
  sampleText?: string,
): { sourceLang: string; targetLang: string } {
  const candidates = [
    title ?? '',
    fileName,
    (sampleText ?? '').slice(0, 1000),
  ]

  for (const candidate of candidates) {
    const pair = extractPairFromCandidate(candidate)
    if (pair) return pair
  }

  return { sourceLang: 'vi', targetLang: 'en' }
}
