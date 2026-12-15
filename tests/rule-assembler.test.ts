import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  assembleRuleContext,
  parseDocxRuleDocument,
  parseTextRuleDocument,
} from '../src/rules/index.ts'

const REAL_GUIDE_PATH =
  '/Users/tungms/Downloads/Guide dich Viet-Anh cho AI - VietnamPlus TTXVN.docx'

function makeRuleDoc(opts: {
  id: string
  title: string
  fileName: string
  sourceLang: string
  targetLang: string
  role?: 'rule' | 'reference'
  enabled?: boolean
  markdown: string
}) {
  return parseTextRuleDocument(opts.markdown, {
    id: opts.id,
    title: opts.title,
    fileName: opts.fileName,
    sourceLang: opts.sourceLang,
    targetLang: opts.targetLang,
    role: opts.role ?? 'rule',
    enabled: opts.enabled ?? true,
    actorEmail: 'tester@sungroup.com.vn',
  })
}

describe('assembleRuleContext', () => {
  it('returns empty context when no enabled doc matches targetLang or sourceLang', () => {
    const disabledDoc = makeRuleDoc({
      id: 'doc-disabled',
      title: 'Disabled Guide',
      fileName: 'disabled.md',
      sourceLang: 'vi',
      targetLang: 'en',
      enabled: false,
      markdown: '## 1. Quy tắc\nNội dung.',
    })
    const zhDoc = makeRuleDoc({
      id: 'doc-zh',
      title: 'Chinese Guide',
      fileName: 'zh.md',
      sourceLang: 'vi',
      targetLang: 'zh',
      markdown: '## 1. Quy tắc\nNội dung tiếng Trung.',
    })

    const ctx = assembleRuleContext([disabledDoc, zhDoc], {
      targetLang: 'en',
      sourceLang: 'vi',
    })

    expect(ctx.hasRuleDocs).toBe(false)
    expect(ctx.appliedDocs).toEqual([])
    expect(ctx.systemInstructions).toBe('')
    expect(ctx.matchedTerms).toEqual([])
    expect(ctx.avoidTerms).toEqual([])
    expect(ctx.expectsNotesToVerify).toBe(false)
    expect(ctx.targetLang).toBe('en')
    expect(ctx.targetLangName).toBe('Tiếng Anh')
  })

  it('orders rule docs before reference docs and includes verbatim Markdown when under maxChars', () => {
    const refDoc = makeRuleDoc({
      id: 'doc-ref',
      title: 'Bài mẫu du lịch',
      fileName: 'sample-travel.md',
      sourceLang: 'vi',
      targetLang: 'en',
      role: 'reference',
      markdown: '# Sample Travel Article\nWarm, evocative coastal prose.',
    })
    const ruleDoc = makeRuleDoc({
      id: 'doc-rule',
      title: 'Guide Việt-Anh',
      fileName: 'guide.md',
      sourceLang: 'vi',
      targetLang: 'en',
      role: 'rule',
      markdown: `## 1. Văn phong NEWS
Giữ British English.

## 2. Vùng nhạy cảm
| Tiếng Việt | Bắt buộc dùng | Không dùng |
| --- | --- | --- |
| Biển Đông | East Sea | South China Sea |

## 3. Glossary thương hiệu
| Tiếng Việt | Tiếng Anh |
| --- | --- |
| Thị trấn Hoàng Hôn (Sunset Town) | Sunset Town |
| Cầu Hôn | Kiss Bridge |

## 11. Prompt hệ thống
Xuất mục NOTES TO VERIFY nếu thiếu dữ kiện.`,
    })

    const ctx = assembleRuleContext([refDoc, ruleDoc], {
      targetLang: 'en-US',
      sourceLang: 'vi-VN',
      mode: 'NEWS',
      sourceText:
        'Du khách check-in tại Thị trấn Hoàng Hôn và ngắm hoàng hôn trên Cầu Hôn hướng ra Biển Đông.',
      maxChars: 45_000,
    })

    expect(ctx.hasRuleDocs).toBe(true)
    expect(ctx.appliedDocs.map((d) => d.id)).toEqual(['doc-rule', 'doc-ref'])
    expect(ctx.expectsNotesToVerify).toBe(true)
    expect(ctx.requestedMode).toBe('NEWS')

    // Verbatim sections + headers
    expect(ctx.systemInstructions).toContain('=== TÀI LIỆU QUY TẮC: Guide Việt-Anh (guide.md) ===')
    expect(ctx.systemInstructions).toContain('=== TÀI LIỆU THAM CHIẾU: Bài mẫu du lịch (sample-travel.md) ===')
    expect(ctx.systemInstructions.indexOf('TÀI LIỆU QUY TẮC')).toBeLessThan(
      ctx.systemInstructions.indexOf('TÀI LIỆU THAM CHIẾU'),
    )

    // Parenthetical matching ("Thị trấn Hoàng Hôn (Sunset Town)" matches "Thị trấn Hoàng Hôn")
    const matchedSources = ctx.matchedTerms.map((t) => t.source)
    expect(matchedSources).toContain('Thị trấn Hoàng Hôn (Sunset Town)')
    expect(matchedSources).toContain('Cầu Hôn')
    expect(matchedSources).toContain('Biển Đông')

    // Avoid terms collected
    expect(ctx.avoidTerms).toEqual([
      expect.objectContaining({
        term: 'South China Sea',
        replacement: 'East Sea',
      }),
    ])
  })

  it('retains 100% of prompt/core/sensitive sections and matched glossary rows when exceeding maxChars', () => {
    const bigGlossaryRows = Array.from({ length: 180 }, (_, idx) => {
      return `| Dự án thử nghiệm số ${idx + 1} | Test Project Number ${idx + 1} |`
    }).join('\n')

    const largeRuleDoc = makeRuleDoc({
      id: 'doc-large',
      title: 'Large Guide',
      fileName: 'large-guide.md',
      sourceLang: 'vi',
      targetLang: 'en',
      markdown: `## 1. Quy ước chính tả
CORE_RULE_MARKER: Luôn dùng British English.

## 2. Vùng nhạy cảm
SENSITIVE_RULE_MARKER: Luôn viết East Sea.

## 3. Glossary thương hiệu
| Tiếng Việt | Tiếng Anh |
| --- | --- |
${bigGlossaryRows}
| Thị trấn Hoàng Hôn | Sunset Town |
| Sun World Ba Na Hills | Sun World Ba Na Hills |

## 11. Prompt hệ thống
PROMPT_RULE_MARKER: Luôn kiểm tra NOTES TO VERIFY.`,
    })

    expect(largeRuleDoc.totalChars).toBeGreaterThan(6000)

    const ctx = assembleRuleContext([largeRuleDoc], {
      targetLang: 'en',
      sourceLang: 'vi',
      sourceText:
        'Bài viết giới thiệu Sun World Ba Na Hills tại Đà Nẵng và Thị trấn Hoàng Hôn tại Phú Quốc.',
      maxChars: 3000,
    })

    expect(ctx.hasRuleDocs).toBe(true)
    expect(ctx.systemInstructions).toContain('CORE_RULE_MARKER')
    expect(ctx.systemInstructions).toContain('SENSITIVE_RULE_MARKER')
    expect(ctx.systemInstructions).toContain('PROMPT_RULE_MARKER')

    // Even though the target terms are at the very bottom of the 180-row glossary table,
    // smart budget mode pulls them into the priority glossary block!
    expect(ctx.systemInstructions).toContain('BẢNG THUẬT NGỮ ƯU TIÊN')
    expect(ctx.systemInstructions).toContain('Sun World Ba Na Hills')
    expect(ctx.systemInstructions).toContain('Sunset Town')
    expect(ctx.matchedTerms.map((t) => t.source)).toEqual(
      expect.arrayContaining(['Sun World Ba Na Hills', 'Thị trấn Hoàng Hôn']),
    )
  })

  it('smartly assembles context from the real VietnamPlus/TTXVN Guide DOCX under budget', () => {
    if (!existsSync(REAL_GUIDE_PATH)) {
      return
    }

    const buffer = new Uint8Array(readFileSync(REAL_GUIDE_PATH))
    const realDoc = parseDocxRuleDocument(buffer, {
      fileName: 'Guide dich Viet-Anh cho AI - VietnamPlus TTXVN.docx',
      actorEmail: 'owner@sungroup.com.vn',
    })

    const ctx = assembleRuleContext([realDoc], {
      targetLang: 'en',
      sourceLang: 'vi',
      mode: 'TRAVEL',
      sourceText:
        'Mùa hè này, du khách đến Đảo Phú Quốc không thể bỏ qua Thị trấn Hoàng Hôn, Cáp treo Hòn Thơm và công viên Sun World Ba Na Hills tại Đà Nẵng.',
      maxChars: 38_000,
    })

    expect(ctx.hasRuleDocs).toBe(true)
    expect(ctx.expectsNotesToVerify).toBe(true)
    expect(ctx.matchedTerms.length).toBeGreaterThanOrEqual(4)
    expect(ctx.avoidTerms.length).toBeGreaterThan(10)
    expect(ctx.systemInstructions).toContain('NOTES TO VERIFY')
    expect(ctx.systemInstructions).toContain('Sun World Ba Na Hills')
    expect(ctx.systemInstructions).toContain('Sunset Town')
  })

  it('combines universal (all) rules with exact target rules in strict priority order and resolves multi-column glossaries', () => {
    const universalRule = makeRuleDoc({
      id: 'doc-universal',
      title: 'General Rules',
      fileName: 'general-rules.md',
      sourceLang: 'auto',
      targetLang: 'all',
      markdown: '## 1. Universal Rule\nKeep original facts and NOTES TO VERIFY.',
    })
    const intlGlossary = makeRuleDoc({
      id: 'doc-intl-glossary',
      title: 'International Glossary',
      fileName: 'international-glossary.md',
      sourceLang: 'vi',
      targetLang: 'all',
      markdown: `## I. PHÚ QUỐC
| Tiếng Việt | Tiếng Nga (RU) | Tiếng Trung Giản thể (ZH-Hans) | Tiếng Trung Phồn thể / Đài (ZH-Hant) | Tiếng Thái (TH) | Tiếng Ả Rập (AR) |
| --- | --- | --- | --- | --- | --- |
| Đảo Phú Quốc | Остров Фукуок | 富国岛 | 富國島 | เกาะฟูก๊วก | جزيرة فو كووك |
| Hòn Thơm | Хон Том | 昆仑岛 | 昆侖島 | ฮ่อนถม | هون ثوم |
| Bãi Kem | Пляж Кем | 白金灘 | — | หาดเก็ม | شاطئ كيم |
| **Biển Đông** | Восточное море *(không dùng Южно-Китайское море)* | 东海 *(không dùng 南海)* | 東海 *(không dùng 南海)* | ทะเลตะวันออก *(không dùng ทะเลจีนใต้)* | البحر الشرقي *(không dùng بحر الصين الجنوبي)* |`,
    })
    const thGuide = makeRuleDoc({
      id: 'doc-vi-th',
      title: 'Thai Guide',
      fileName: 'vi-th-guide.md',
      sourceLang: 'vi',
      targetLang: 'th',
      markdown: `## 1. Thai Rules\nUse formal Thai.\n\n## 2. Glossary\n| Tiếng Việt | Tiếng Thái |\n| --- | --- |\n| Thị trấn Hoàng Hôn | เมืองซันเซ็ต |`,
    })
    const zhHansGuide = makeRuleDoc({
      id: 'doc-vi-zh-hans',
      title: 'Simplified Chinese Guide',
      fileName: 'vi-zh-hans-guide.md',
      sourceLang: 'vi',
      targetLang: 'zh-hans',
      markdown: `## 1. ZH-Hans Rules\nUse Simplified Chinese.\n\n## 2. Glossary\n| Tiếng Việt | Tiếng Trung Giản thể |\n| --- | --- |\n| Hòn Thơm | 香岛 |`,
    })
    const zhHantGuide = makeRuleDoc({
      id: 'doc-vi-zh-hant',
      title: 'Traditional Chinese Guide',
      fileName: 'vi-zh-hant-guide.md',
      sourceLang: 'vi',
      targetLang: 'zh-hant',
      markdown: `## 1. ZH-Hant Rules\nUse Traditional Chinese.\n\n## 2. Glossary\n| Tiếng Việt | Tiếng Trung Phồn thể |\n| --- | --- |\n| Hòn Thơm | 香島 |`,
    })
    const genericZhGuide = makeRuleDoc({
      id: 'doc-vi-zh',
      title: 'Generic Chinese Guide',
      fileName: 'vi-zh-guide.md',
      sourceLang: 'vi',
      targetLang: 'zh',
      markdown: '## 1. Generic ZH Rules\nShared Chinese conventions.',
    })

    const allDocs = [universalRule, intlGlossary, thGuide, zhHansGuide, zhHantGuide]
    const sample = 'Du khách đến Đảo Phú Quốc, Thị trấn Hoàng Hôn, Hòn Thơm, Bãi Kem và ngắm Biển Đông.'

    // 1. Thai: specific vi-th precedes universal docs, pulls TH column & TH-only avoid term
    const ctxTh = assembleRuleContext(allDocs, {
      targetLang: 'Tiếng Thái',
      sourceLang: 'vi',
      sourceText: sample,
    })
    expect(ctxTh.targetLang).toBe('th')
    expect(ctxTh.appliedDocs.map((d) => d.id)).toEqual([
      'doc-vi-th',
      'doc-intl-glossary',
      'doc-universal',
    ])
    expect(ctxTh.matchedTerms.find((t) => t.source === 'Thị trấn Hoàng Hôn')?.target).toBe('เมืองซันเซ็ต')
    expect(ctxTh.matchedTerms.find((t) => t.source === 'Đảo Phú Quốc')?.target).toBe('เกาะฟูก๊วก')
    expect(ctxTh.avoidTerms.map((a) => a.term)).toEqual(['ทะเลจีนใต้'])

    // 2. ZH-Hans: matches zh-hans > generic zh > all; NEVER pulls zh-hant; specific Hòn Thơm (香岛) overrides universal (昆仑岛)
    const ctxHans = assembleRuleContext([...allDocs, genericZhGuide], {
      targetLang: 'zh-CN',
      sourceLang: 'vi',
      sourceText: sample,
    })
    expect(ctxHans.targetLang).toBe('zh-hans')
    expect(ctxHans.appliedDocs.map((d) => d.id)).toEqual([
      'doc-vi-zh-hans',
      'doc-vi-zh',
      'doc-intl-glossary',
      'doc-universal',
    ])
    expect(ctxHans.appliedDocs.some((d) => d.id === 'doc-vi-zh-hant')).toBe(false)
    expect(ctxHans.matchedTerms.filter((t) => t.source === 'Hòn Thơm').map((t) => t.target)).toEqual([
      '香岛',
    ])

    // 3. ZH-Hant: matches zh-hant > generic zh > all; NEVER pulls zh-hans; Bãi Kem falls back from ZH-Hans with note
    const ctxHant = assembleRuleContext([...allDocs, genericZhGuide], {
      targetLang: 'zh-TW',
      sourceLang: 'vi',
      sourceText: sample,
    })
    expect(ctxHant.targetLang).toBe('zh-hant')
    expect(ctxHant.appliedDocs.map((d) => d.id)).toEqual([
      'doc-vi-zh-hant',
      'doc-vi-zh',
      'doc-intl-glossary',
      'doc-universal',
    ])
    expect(ctxHant.appliedDocs.some((d) => d.id === 'doc-vi-zh-hans')).toBe(false)
    expect(ctxHant.matchedTerms.filter((t) => t.source === 'Hòn Thơm').map((t) => t.target)).toEqual([
      '香島',
    ])
    expect(ctxHant.matchedTerms.find((t) => t.source === 'Bãi Kem')?.target).toBe('白金灘')

    // 4. Generic zh when generic zh exists -> prefers generic zh + all (no zh-hans / zh-hant)
    const ctxZhWithGeneric = assembleRuleContext([...allDocs, genericZhGuide], {
      targetLang: 'zh',
      sourceLang: 'vi',
    })
    expect(ctxZhWithGeneric.appliedDocs.map((d) => d.id)).toEqual([
      'doc-vi-zh',
      'doc-intl-glossary',
      'doc-universal',
    ])

    // 5. Generic zh when NO generic zh exists -> falls back to zh-hans + all (never zh-hant)
    const ctxZhFallback = assembleRuleContext(allDocs, {
      targetLang: 'zh',
      sourceLang: 'vi',
    })
    expect(ctxZhFallback.appliedDocs.map((d) => d.id)).toEqual([
      'doc-vi-zh-hans',
      'doc-intl-glossary',
      'doc-universal',
    ])
    expect(ctxZhFallback.appliedDocs.some((d) => d.id === 'doc-vi-zh-hant')).toBe(false)
  })
})
