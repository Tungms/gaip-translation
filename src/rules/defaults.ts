import type { LanguageRuleSet } from '../types.ts'

/**
 * Generates starter two-tier translation rule sets for Sun Group / Marcom (`en` and `vi`).
 * Every generated rule set, glossary term, and context profile is regular editable data.
 *
 * @param nowIso - Optional ISO-8601 timestamp for `updatedAt` fields (defaults to current time).
 * @returns Starter list of `LanguageRuleSet` objects.
 */
export function createDefaultLanguageRuleSets(
  nowIso: string = new Date().toISOString(),
): LanguageRuleSet[] {
  const actor = 'system-default'

  const enRuleSet: LanguageRuleSet = {
    langCode: 'en',
    displayName: 'Tiếng Anh (English)',
    enabled: true,
    styleGuidelines: [
      'Write natural, refined, internationally idiomatic English rather than literal word-for-word translation from Vietnamese.',
      'Use clear active voice and concise sentences aligned with Sun Group premium hospitality and destination brand positioning.',
      'Keep Sun Group ecosystem brand names unchanged and avoid duplicating words such as "Group".',
    ],
    formattingRules: [
      'Format dates in English style (e.g., March 15, 2026).',
      'Use comma (,) for thousands and period (.) for decimals (e.g., VND 1,500,000 or 12.5%).',
      'Place currency codes consistently before amounts (e.g., VND 500,000; USD 1,200).',
    ],
    doNotUse: [
      {
        id: 'en-dnu-1',
        term: 'Sun Group Group',
        replacement: 'Sun Group',
        note: 'Tránh lặp từ Group khi dịch "Tập đoàn Sun Group".',
      },
      {
        id: 'en-dnu-2',
        term: 'cheap',
        replacement: 'accessible',
        note: 'Không phù hợp định vị thương hiệu cao cấp.',
      },
      {
        id: 'en-dnu-3',
        term: 'very good',
        replacement: 'exceptional',
        note: 'Tránh tính từ quá chung chung trong văn bản thương hiệu.',
      },
    ],
    glossary: [
      {
        id: 'en-gl-1',
        source: 'Sun Group',
        target: 'Sun Group',
        keepOriginal: true,
        caseSensitive: true,
        note: 'Thương hiệu Tập đoàn — giữ nguyên không dịch.',
      },
      {
        id: 'en-gl-2',
        source: 'Sun World',
        target: 'Sun World',
        keepOriginal: true,
        caseSensitive: true,
        note: 'Thương hiệu vui chơi giải trí — giữ nguyên không dịch.',
      },
      {
        id: 'en-gl-3',
        source: 'Sun Property',
        target: 'Sun Property',
        keepOriginal: true,
        caseSensitive: true,
        note: 'Thương hiệu bất động sản cao cấp — giữ nguyên không dịch.',
      },
      {
        id: 'en-gl-4',
        source: 'Sun Hospitality Group',
        target: 'Sun Hospitality Group',
        keepOriginal: true,
        caseSensitive: true,
        note: 'Thương hiệu du lịch nghỉ dưỡng — giữ nguyên không dịch.',
      },
      {
        id: 'en-gl-5',
        source: 'Tập đoàn Sun Group',
        target: 'Sun Group',
        keepOriginal: false,
        caseSensitive: false,
        note: 'Dùng ngắn gọn "Sun Group" trong tiếng Anh.',
      },
      {
        id: 'en-gl-6',
        source: 'Khu du lịch',
        target: 'tourist complex',
        keepOriginal: false,
        caseSensitive: false,
        note: 'Thuật ngữ mặc định cho tổ hợp du lịch quy mô lớn.',
      },
    ],
    examples: [
      {
        id: 'en-ex-1',
        source: 'Tập đoàn Sun Group kiến tạo những công trình biểu tượng tại Việt Nam.',
        target: 'Sun Group creates iconic landmarks across Vietnam.',
        note: 'Mẫu chuyển ngữ tự nhiên, giữ nguyên tên thương hiệu.',
      },
    ],
    contexts: [
      {
        id: 'pr',
        name: 'Báo chí / PR',
        triggerKeywords: [
          'báo chí',
          'pr',
          'thông cáo',
          'press release',
          'bài báo',
          'truyền thông',
        ],
        extraStyleGuidelines: [
          'Adopt an objective, third-person journalistic tone suitable for international press releases.',
          'Lead with key facts, milestones, and verifiable figures; avoid overly promotional exclamation marks.',
        ],
        extraFormattingRules: [
          'Use AP-style attribution for executive quotes and include full titles on first mention.',
        ],
        glossaryOverrides: [
          {
            id: 'en-pr-gl-1',
            source: 'Khu du lịch',
            target: 'tourism destination',
            keepOriginal: false,
            caseSensitive: false,
            note: 'Ưu tiên dùng trong thông cáo báo chí quốc tế.',
          },
        ],
        doNotUseOverrides: [
          {
            id: 'en-pr-dnu-1',
            term: 'world-class best',
            replacement: 'internationally acclaimed',
            note: 'Tránh siêu cấp từ thiếu căn cứ trong bài PR.',
          },
        ],
        examples: [
          {
            id: 'en-pr-ex-1',
            source: 'Sự kiện đánh dấu bước phát triển mới của Sun World tại Phú Quốc.',
            target: 'The event marks a new milestone for Sun World in Phu Quoc.',
            note: 'Văn phong thông cáo báo chí chuẩn mực.',
          },
        ],
        updatedBy: actor,
        updatedAt: nowIso,
      },
      {
        id: 'marketing',
        name: 'Marketing / Brochure',
        triggerKeywords: [
          'marketing',
          'brochure',
          'quảng cáo',
          'campaign',
          'social',
          'landing page',
          'bài đăng',
        ],
        extraStyleGuidelines: [
          'Use evocative, sensory-rich luxury hospitality language that inspires travel and discovery.',
          'Keep headlines punchy and benefit-driven while staying faithful to factual claims.',
        ],
        extraFormattingRules: [
          'Preserve short scannable bullet points and call-to-action phrasing.',
        ],
        glossaryOverrides: [
          {
            id: 'en-mkt-gl-1',
            source: 'Khu du lịch',
            target: 'premier destination',
            keepOriginal: false,
            caseSensitive: false,
            note: 'Giàu cảm xúc hơn cho ấn phẩm quảng bá.',
          },
        ],
        doNotUseOverrides: [],
        examples: [
          {
            id: 'en-mkt-ex-1',
            source: 'Trải nghiệm nghỉ dưỡng đẳng cấp giữa thiên nhiên nguyên sơ.',
            target: 'Indulge in elevated resort living amidst untouched nature.',
            note: 'Văn phong brochure nghỉ dưỡng cao cấp.',
          },
        ],
        updatedBy: actor,
        updatedAt: nowIso,
      },
      {
        id: 'legal',
        name: 'Pháp lý / Hợp đồng',
        triggerKeywords: [
          'pháp lý',
          'hợp đồng',
          'legal',
          'contract',
          'điều khoản',
          'thỏa thuận',
          'quy chế',
        ],
        extraStyleGuidelines: [
          'Prioritize precision, unambiguity, and strict consistency of defined terms across clauses.',
          'Use "shall" for binding obligations and avoid stylistic synonyms for defined legal entities.',
        ],
        extraFormattingRules: [
          'Preserve clause numbering, cross-references, and capitalized Defined Terms exactly.',
        ],
        glossaryOverrides: [
          {
            id: 'en-leg-gl-1',
            source: 'Bên A',
            target: 'Party A',
            keepOriginal: false,
            caseSensitive: false,
            note: 'Thuật ngữ chuẩn trong hợp đồng.',
          },
          {
            id: 'en-leg-gl-2',
            source: 'Điều khoản',
            target: 'Clause',
            keepOriginal: false,
            caseSensitive: false,
            note: 'Giữ nhất quán xuyên suốt văn bản pháp lý.',
          },
        ],
        doNotUseOverrides: [],
        examples: [],
        updatedBy: actor,
        updatedAt: nowIso,
      },
      {
        id: 'executive',
        name: 'Phát biểu Lãnh đạo',
        triggerKeywords: [
          'phát biểu',
          'lãnh đạo',
          'speech',
          'keynote',
          'chủ tịch',
          'tổng giám đốc',
          'diễn văn',
        ],
        extraStyleGuidelines: [
          'Craft dignified, visionary, and naturally spoken English with balanced rhythm for live delivery.',
          'Maintain warm formality, gracious acknowledgements, and confident strategic framing.',
        ],
        extraFormattingRules: [
          'Keep paragraphs concise with natural breathing pauses suitable for teleprompter or podium reading.',
        ],
        glossaryOverrides: [],
        doNotUseOverrides: [],
        examples: [],
        updatedBy: actor,
        updatedAt: nowIso,
      },
    ],
    updatedBy: actor,
    updatedAt: nowIso,
  }

  const viRuleSet: LanguageRuleSet = {
    langCode: 'vi',
    displayName: 'Tiếng Việt',
    enabled: true,
    styleGuidelines: [
      'Diễn đạt bằng tiếng Việt tự nhiên, trang trọng và súc tích; tránh lối dịch từng từ theo cấu trúc câu tiếng Anh.',
      'Giữ nguyên các tên thương hiệu thuộc hệ sinh thái Sun Group và thống nhất đại từ xưng hô theo ngữ cảnh.',
    ],
    formattingRules: [
      'Định dạng ngày tháng theo chuẩn dd/MM/yyyy (ví dụ: 15/03/2026).',
      'Dùng dấu chấm (.) phân tách hàng nghìn và dấu phẩy (,) cho phần thập phân (ví dụ: 1.500.000 VNĐ; 12,5%).',
    ],
    doNotUse: [
      {
        id: 'vi-dnu-1',
        term: 'một cách rất',
        replacement: 'rất',
        note: 'Tránh lối dịch máy từ trạng từ "-ly" trong tiếng Anh.',
      },
    ],
    glossary: [
      {
        id: 'vi-gl-1',
        source: 'Sun Group',
        target: 'Sun Group',
        keepOriginal: true,
        caseSensitive: true,
        note: 'Thương hiệu Tập đoàn — giữ nguyên không dịch.',
      },
      {
        id: 'vi-gl-2',
        source: 'Sun World',
        target: 'Sun World',
        keepOriginal: true,
        caseSensitive: true,
        note: 'Thương hiệu vui chơi giải trí — giữ nguyên không dịch.',
      },
      {
        id: 'vi-gl-3',
        source: 'Sun Property',
        target: 'Sun Property',
        keepOriginal: true,
        caseSensitive: true,
        note: 'Thương hiệu bất động sản cao cấp — giữ nguyên không dịch.',
      },
    ],
    examples: [
      {
        id: 'vi-ex-1',
        source: 'Sun Group continues to elevate Vietnam on the global tourism map.',
        target: 'Sun Group tiếp tục nâng tầm vị thế Việt Nam trên bản đồ du lịch thế giới.',
        note: 'Chuyển ngữ mượt mà, giữ đúng tinh thần thương hiệu.',
      },
    ],
    contexts: [],
    updatedBy: actor,
    updatedAt: nowIso,
  }

  return [enRuleSet, viRuleSet]
}
