import { describe, expect, it } from 'vitest'
import { LanguageRuleSetSchema, type GlossaryEntry } from '../src/types.ts'
import {
  createDefaultLanguageRuleSets,
  normalizeLangCode,
  resolveEffectiveRules,
} from '../src/rules/index.ts'

describe('createDefaultLanguageRuleSets', () => {
  it('generates valid en and vi starter rule sets with Sun Group brands and 4 en contexts', () => {
    const defaults = createDefaultLanguageRuleSets('2026-03-15T00:00:00.000Z')
    expect(defaults.map((r) => r.langCode)).toEqual(['en', 'vi'])

    for (const rs of defaults) {
      expect(() => LanguageRuleSetSchema.parse(rs)).not.toThrow()
    }

    const en = defaults.find((r) => r.langCode === 'en')!
    expect(en.enabled).toBe(true)
    expect(en.glossary.some((g) => g.source === 'Sun Group' && g.keepOriginal)).toBe(true)
    expect(en.glossary.some((g) => g.source === 'Sun World' && g.keepOriginal)).toBe(true)
    expect(en.glossary.some((g) => g.source === 'Sun Property' && g.keepOriginal)).toBe(true)
    expect(en.doNotUse.length).toBeGreaterThan(0)
    expect(en.contexts.map((c) => c.id)).toEqual([
      'pr',
      'marketing',
      'legal',
      'executive',
    ])

    const vi = defaults.find((r) => r.langCode === 'vi')!
    expect(vi.formattingRules.some((r) => r.includes('dd/MM/yyyy'))).toBe(true)
  })
})

describe('normalizeLangCode', () => {
  it('normalizes Vietnamese and English language names and regional tags', () => {
    expect(normalizeLangCode('tiếng anh')).toBe('en')
    expect(normalizeLangCode('Tiếng Anh')).toBe('en')
    expect(normalizeLangCode('English')).toBe('en')
    expect(normalizeLangCode('en-US')).toBe('en')
    expect(normalizeLangCode('en_GB')).toBe('en')

    expect(normalizeLangCode('tiếng việt')).toBe('vi')
    expect(normalizeLangCode('Vietnamese')).toBe('vi')
    expect(normalizeLangCode('vi-VN')).toBe('vi')

    expect(normalizeLangCode('tiếng trung')).toBe('zh')
    expect(normalizeLangCode('Chinese')).toBe('zh')
    expect(normalizeLangCode('zh-CN')).toBe('zh')

    expect(normalizeLangCode('tiếng hàn')).toBe('ko')
    expect(normalizeLangCode('Korean')).toBe('ko')

    expect(normalizeLangCode('tiếng nhật')).toBe('ja')
    expect(normalizeLangCode('Japanese')).toBe('ja')

    expect(normalizeLangCode('tiếng nga')).toBe('ru')
    expect(normalizeLangCode('Russian')).toBe('ru')

    expect(normalizeLangCode('tiếng pháp')).toBe('fr')
    expect(normalizeLangCode('French')).toBe('fr')

    expect(normalizeLangCode('de-DE')).toBe('de')
    expect(normalizeLangCode('ES')).toBe('es')
    expect(normalizeLangCode('   ')).toBe('')
  })
})

describe('resolveEffectiveRules', () => {
  const defaults = createDefaultLanguageRuleSets('2026-03-15T00:00:00.000Z')

  it('resolves Tier 1 default rules when no context is specified', () => {
    const effective = resolveEffectiveRules(defaults, 'Tiếng Anh')
    expect(effective.hasRuleSet).toBe(true)
    expect(effective.langCode).toBe('en')
    expect(effective.contextId).toBeUndefined()
    expect(effective.contextName).toBeUndefined()

    const kdl = effective.glossary.find((g) => g.source === 'Khu du lịch')
    expect(kdl?.target).toBe('tourist complex')
  })

  it('merges Tier 2 context matched by contextId or case-insensitive context name', () => {
    const byId = resolveEffectiveRules(defaults, 'en-US', { contextId: 'pr' })
    expect(byId.hasRuleSet).toBe(true)
    expect(byId.contextId).toBe('pr')
    expect(byId.contextName).toBe('Báo chí / PR')

    // Tier 2 overrides Tier 1 glossary entry with same source
    const kdlEntries = byId.glossary.filter((g) => g.source === 'Khu du lịch')
    expect(kdlEntries).toHaveLength(1)
    expect(kdlEntries[0].target).toBe('tourism destination')

    // Tier 2 appends styleGuidelines, formattingRules, doNotUse, and examples
    const baseEn = defaults.find((r) => r.langCode === 'en')!
    expect(byId.styleGuidelines.length).toBeGreaterThan(baseEn.styleGuidelines.length)
    expect(byId.formattingRules.length).toBeGreaterThan(baseEn.formattingRules.length)
    expect(byId.examples.length).toBeGreaterThan(baseEn.examples.length)
    expect(byId.doNotUse.some((d) => d.term === 'world-class best')).toBe(true)

    // Case-insensitive match by display name
    const byName = resolveEffectiveRules(defaults, 'en', {
      contextId: 'marketing / brochure',
    })
    expect(byName.contextId).toBe('marketing')
    expect(byName.glossary.find((g) => g.source === 'Khu du lịch')?.target).toBe(
      'premier destination',
    )
  })

  it('auto-selects Tier 2 context from promptText triggerKeywords', () => {
    const effective = resolveEffectiveRules(defaults, 'English', {
      promptText: 'Hãy dịch hợp đồng này sang tiếng Anh giúp tôi',
    })
    expect(effective.hasRuleSet).toBe(true)
    expect(effective.contextId).toBe('legal')
    expect(effective.glossary.some((g) => g.source === 'Bên A' && g.target === 'Party A')).toBe(
      true,
    )
  })

  it('overrides matching Tier 1 doNotUse entries when Tier 2 defines the same term', () => {
    const customSets = createDefaultLanguageRuleSets('2026-03-15T00:00:00.000Z')
    const en = customSets.find((r) => r.langCode === 'en')!
    const pr = en.contexts.find((c) => c.id === 'pr')!
    pr.doNotUseOverrides.push({
      id: 'override-cheap',
      term: 'CHEAP',
      replacement: 'cost-effective',
      note: 'Ghi đè riêng cho báo chí',
    })

    const effective = resolveEffectiveRules(customSets, 'en', { contextId: 'pr' })
    const cheapEntries = effective.doNotUse.filter(
      (d) => d.term.toLowerCase() === 'cheap',
    )
    expect(cheapEntries).toHaveLength(1)
    expect(cheapEntries[0].replacement).toBe('cost-effective')
  })

  it('returns hasRuleSet=false when target language is disabled', () => {
    const disabledSets = createDefaultLanguageRuleSets().map((rs) =>
      rs.langCode === 'en' ? { ...rs, enabled: false } : rs,
    )
    const effective = resolveEffectiveRules(disabledSets, 'en', { contextId: 'pr' })
    expect(effective.hasRuleSet).toBe(false)
    expect(effective.glossary).toEqual([])
    expect(effective.styleGuidelines).toEqual([])
    expect(effective.contextId).toBeUndefined()
  })

  it('returns hasRuleSet=false when target language is not configured', () => {
    const effective = resolveEffectiveRules(defaults, 'tiếng nhật')
    expect(effective.hasRuleSet).toBe(false)
    expect(effective.langCode).toBe('ja')
    expect(effective.glossary).toEqual([])
  })

  it('filters glossary by sourceText when exceeding maxGlossaryEntries while respecting caseSensitive', () => {
    const largeGlossary: GlossaryEntry[] = []
    for (let i = 0; i < 210; i++) {
      largeGlossary.push({
        id: `g-${i}`,
        source: `Thuật ngữ ${i}`,
        target: `Term ${i}`,
        keepOriginal: false,
        caseSensitive: false,
      })
    }
    largeGlossary.push(
      {
        id: 'cs-exact',
        source: 'Sun Group',
        target: 'Sun Group',
        keepOriginal: true,
        caseSensitive: true,
      },
      {
        id: 'cs-miss',
        source: 'SUN WORLD',
        target: 'SUN WORLD',
        keepOriginal: true,
        caseSensitive: true,
      },
      {
        id: 'ci-hit',
        source: 'Nghỉ Dưỡng',
        target: 'resort',
        keepOriginal: false,
        caseSensitive: false,
      },
    )

    const ruleSet = {
      ...defaults[0],
      glossary: largeGlossary,
    }

    const filtered = resolveEffectiveRules([ruleSet], 'en', {
      sourceText: 'Sun Group phát triển khu nghỉ dưỡng và sun world tại Phú Quốc.',
      maxGlossaryEntries: 200,
    })

    const matchedSources = filtered.glossary.map((g) => g.source)
    expect(matchedSources).toContain('Sun Group')
    expect(matchedSources).toContain('Nghỉ Dưỡng')
    // caseSensitive: true should NOT match lowercase "sun world"
    expect(matchedSources).not.toContain('SUN WORLD')
    expect(filtered.glossary.length).toBe(2)

    // When total <= maxGlossaryEntries, all entries are preserved even if not in sourceText
    const keptAll = resolveEffectiveRules([ruleSet], 'en', {
      sourceText: 'Văn bản ngắn',
      maxGlossaryEntries: 250,
    })
    expect(keptAll.glossary.length).toBe(largeGlossary.length)
  })
})
