import { describe, expect, it } from 'vitest'
import {
  API_PREFIX,
  API_ROUTES,
  AppliedRuleDocRefSchema,
  IndexedGlossaryRowSchema,
  PANEL_ID,
  PLUGIN_ID,
  RuleDocFormatSchema,
  RuleDocRoleSchema,
  RuleDocSectionKindSchema,
  RuleDocSectionPreviewSchema,
  RuleDocSectionSchema,
  RuleDocSummarySchema,
  RuleDocUploadRequestSchema,
  RuleDocumentSchema,
  STORAGE_DOMAIN,
  TOOL_NAMES,
  toRuleDocSummary,
  type AssembledRuleContext,
  type RuleDocument,
  type TranslationResultPayload,
} from '../src/types.ts'

function makeSampleRuleDocument(overrides: Partial<RuleDocument> = {}): RuleDocument {
  return {
    id: 'doc-vi-en-brand-01',
    title: 'Sun Group Brand Translation Rules (VI -> EN)',
    fileName: 'sun-group-vi-en-rules.docx',
    sourceLang: 'vi',
    targetLang: 'en',
    role: 'rule',
    format: 'docx',
    sourceUrl: 'https://docs.google.com/document/d/sample-id/edit',
    enabled: true,
    rawMarkdown: '# Core Rules\n\nKeep brand names intact.\n\n## Glossary\n| Source | Target |\n|---|---|\n| Sun World | Sun World |',
    sections: [
      {
        id: 'sec-1',
        heading: 'Core Rules',
        level: 1,
        markdown: 'Keep brand names intact.',
        chars: 24,
        tablesCount: 0,
        tableRowsCount: 0,
        kind: 'core',
      },
      {
        id: 'sec-2',
        heading: 'Glossary',
        level: 2,
        markdown: '| Source | Target |\n|---|---|\n| Sun World | Sun World |',
        chars: 55,
        tablesCount: 1,
        tableRowsCount: 1,
        kind: 'glossary',
      },
    ],
    indexedTerms: [
      {
        source: 'Sun World',
        target: 'Sun World',
        avoid: 'Thế giới Mặt trời',
        note: 'Brand name — keep original',
        sectionHeading: 'Glossary',
        keepOriginal: true,
      },
      {
        source: 'cáp treo',
        target: 'cable car',
        sectionHeading: 'Glossary',
        keepOriginal: false,
      },
    ],
    detectedModes: ['press-release', 'brochure'],
    totalChars: 112,
    sectionsCount: 2,
    tablesCount: 1,
    tableRowsCount: 1,
    updatedBy: 'editor@sungroup.com.vn',
    updatedAt: '2026-12-14T03:00:00.000Z',
    ...overrides,
  }
}

describe('v0.2.0 constants', () => {
  it('exports plugin constants and all 7 v0.2.0 API routes', () => {
    expect(PLUGIN_ID).toBe('@sungroup/gaip-translation')
    expect(PANEL_ID).toBe('gaip-translation')
    expect(STORAGE_DOMAIN).toBe('gaip_translation_rules')
    expect(API_PREFIX).toBe('/api/gaip-translation')

    expect(TOOL_NAMES).toEqual({
      GET_RULES: 'translation_get_rules',
      TRANSLATE_TEXT: 'translation_translate_text',
      TRANSLATE_URL: 'translation_translate_url',
      TRANSLATE_DOCX: 'translation_translate_docx',
      EXPORT_DOCX: 'translation_export_docx',
      IMPORT_RULE: 'translation_import_rule',
      MANAGE_RULES: 'translation_manage_rules',
    })

    expect(API_ROUTES).toEqual({
      RULE_DOCS: '/api/gaip-translation/rule-docs',
      RULE_DOCS_DETAIL: '/api/gaip-translation/rule-docs-detail',
      RULE_DOCS_UPLOAD: '/api/gaip-translation/rule-docs-upload',
      RULE_DOCS_UPDATE: '/api/gaip-translation/rule-docs-update',
      RULE_DOCS_TOGGLE: '/api/gaip-translation/rule-docs-toggle',
      RULE_DOCS_DELETE: '/api/gaip-translation/rule-docs-delete',
      EXPORT_DOCX: '/api/gaip-translation/export-docx',
      DOWNLOAD: '/api/gaip-translation/download',
      GRAMMARLY_STATUS: '/api/gaip-translation/grammarly-status',
      GRAMMARLY_SCORE: '/api/gaip-translation/grammarly-score',
    })
  })
})

describe('v0.2.0 enum schemas', () => {
  it('validates RuleDocRoleSchema', () => {
    expect(RuleDocRoleSchema.parse('rule')).toBe('rule')
    expect(RuleDocRoleSchema.parse('reference')).toBe('reference')
    expect(RuleDocRoleSchema.safeParse('glossary').success).toBe(false)
  })

  it('validates RuleDocFormatSchema', () => {
    for (const format of ['docx', 'md', 'txt', 'xlsx', 'gdocs'] as const) {
      expect(RuleDocFormatSchema.parse(format)).toBe(format)
    }
    expect(RuleDocFormatSchema.safeParse('pdf').success).toBe(false)
  })

  it('validates RuleDocSectionKindSchema', () => {
    for (const kind of ['core', 'glossary', 'sensitive', 'prompt', 'general'] as const) {
      expect(RuleDocSectionKindSchema.parse(kind)).toBe(kind)
    }
    expect(RuleDocSectionKindSchema.safeParse('unknown').success).toBe(false)
  })
})

describe('v0.2.0 document & glossary schemas', () => {
  it('parses a valid RuleDocSection and rejects invalid levels/counts', () => {
    const valid = RuleDocSectionSchema.parse({
      id: ' sec-1 ',
      heading: ' Sensitive Terms ',
      level: 2,
      markdown: 'Avoid literal translations.',
      chars: 27,
      tablesCount: 0,
      tableRowsCount: 0,
      kind: 'sensitive',
    })
    expect(valid.id).toBe('sec-1')
    expect(valid.heading).toBe('Sensitive Terms')

    expect(
      RuleDocSectionSchema.safeParse({
        id: 'sec-1',
        heading: 'Bad Level',
        level: 7,
        markdown: '',
        chars: 0,
        tablesCount: 0,
        tableRowsCount: 0,
        kind: 'general',
      }).success,
    ).toBe(false)

    expect(
      RuleDocSectionSchema.safeParse({
        id: 'sec-1',
        heading: 'Bad Chars',
        level: 1,
        markdown: '',
        chars: -1,
        tablesCount: 0,
        tableRowsCount: 0,
        kind: 'general',
      }).success,
    ).toBe(false)
  })

  it('parses a valid IndexedGlossaryRow and rejects empty source', () => {
    const row = IndexedGlossaryRowSchema.parse({
      source: ' Sun Paradise Land ',
      target: 'Sun Paradise Land',
      sectionHeading: 'Brand Glossary',
      keepOriginal: true,
    })
    expect(row.source).toBe('Sun Paradise Land')
    expect(row.avoid).toBeUndefined()

    expect(
      IndexedGlossaryRowSchema.safeParse({
        source: '   ',
        target: 'x',
        sectionHeading: 'Glossary',
        keepOriginal: false,
      }).success,
    ).toBe(false)
  })

  it('parses a complete RuleDocument and rejects missing required fields', () => {
    const doc = makeSampleRuleDocument()
    const parsed = RuleDocumentSchema.parse(doc)
    expect(parsed).toEqual(doc)

    const { title: _omitted, ...missingTitle } = doc
    expect(RuleDocumentSchema.safeParse(missingTitle).success).toBe(false)
  })

  it('parses RuleDocUploadRequest for file, text, and Google Docs URL flows', () => {
    const fileUpload = RuleDocUploadRequestSchema.parse({
      fileName: 'rules.docx',
      sourceLang: 'vi',
      targetLang: 'en',
      role: 'rule',
      contentBase64: 'UEsDBBQAAAAI',
    })
    expect(fileUpload.fileName).toBe('rules.docx')

    const gdocsUpload = RuleDocUploadRequestSchema.parse({
      title: 'JP Reference',
      sourceLang: 'vi',
      targetLang: 'ja',
      role: 'reference',
      googleDocsUrl: 'https://docs.google.com/document/d/abc123/edit',
      replaceId: 'doc-old-1',
    })
    expect(gdocsUpload.googleDocsUrl).toBe('https://docs.google.com/document/d/abc123/edit')
    expect(gdocsUpload.replaceId).toBe('doc-old-1')

    const textUpload = RuleDocUploadRequestSchema.parse({
      fileName: 'notes.md',
      contentText: '# Notes\nKeep tone formal.',
    })
    expect(textUpload.contentText).toBe('# Notes\nKeep tone formal.')

    expect(
      RuleDocUploadRequestSchema.safeParse({
        role: 'invalid-role',
      }).success,
    ).toBe(false)
  })

  it('validates AppliedRuleDocRefSchema and RuleDocSectionPreviewSchema', () => {
    const ref = AppliedRuleDocRefSchema.parse({
      id: 'doc-1',
      title: 'Core Rules',
      fileName: 'core.md',
      role: 'rule',
      sourceLang: 'vi',
      targetLang: 'en',
      detectedModes: ['formal'],
    })
    expect(ref.id).toBe('doc-1')

    const preview = RuleDocSectionPreviewSchema.parse({
      id: 'sec-1',
      heading: 'Intro',
      level: 1,
      chars: 42,
      tablesCount: 0,
      tableRowsCount: 0,
      kind: 'core',
    })
    expect(preview.kind).toBe('core')
  })
})

describe('toRuleDocSummary helper', () => {
  it('projects a full RuleDocument into a schema-valid RuleDocSummary without raw markdown', () => {
    const doc = makeSampleRuleDocument()
    const summary = toRuleDocSummary(doc)

    expect(RuleDocSummarySchema.parse(summary)).toEqual(summary)
    expect(summary.termsCount).toBe(2)
    expect(summary.sectionsPreview).toHaveLength(2)
    expect(summary.sectionsPreview[0]).toEqual({
      id: 'sec-1',
      heading: 'Core Rules',
      level: 1,
      chars: 24,
      tablesCount: 0,
      tableRowsCount: 0,
      kind: 'core',
    })
    expect('rawMarkdown' in summary).toBe(false)
    expect('markdown' in summary.sectionsPreview[0]!).toBe(false)
    expect(summary.sourceUrl).toBe(doc.sourceUrl)

    // Ensure detectedModes is cloned, not shared by reference
    summary.detectedModes.push('mutated')
    expect(doc.detectedModes).toEqual(['press-release', 'brochure'])
  })

  it('omits sourceUrl when undefined on source RuleDocument', () => {
    const doc = makeSampleRuleDocument({ sourceUrl: undefined })
    const summary = toRuleDocSummary(doc)
    expect('sourceUrl' in summary).toBe(false)
    expect(RuleDocSummarySchema.parse(summary)).toEqual(summary)
  })
})

describe('v0.2.0 runtime payload & context contracts', () => {
  it('supports AssembledRuleContext and TranslationResultPayload branches', () => {
    const doc = makeSampleRuleDocument()
    const appliedRef = {
      id: doc.id,
      title: doc.title,
      fileName: doc.fileName,
      role: doc.role,
      sourceLang: doc.sourceLang,
      targetLang: doc.targetLang,
      detectedModes: doc.detectedModes,
    }

    const ctx: AssembledRuleContext = {
      sourceLang: 'vi',
      targetLang: 'en',
      targetLangName: 'English',
      requestedMode: 'press-release',
      hasRuleDocs: true,
      appliedDocs: [appliedRef],
      systemInstructions: 'Follow Sun Group brand guidelines.',
      matchedTerms: doc.indexedTerms,
      avoidTerms: [
        {
          term: 'Thế giới Mặt trời',
          replacement: 'Sun World',
          sectionHeading: 'Glossary',
        },
      ],
      expectsNotesToVerify: true,
    }
    expect(ctx.hasRuleDocs).toBe(true)
    expect(ctx.avoidTerms).toHaveLength(1)

    const okPayload: TranslationResultPayload = {
      ok: true,
      sourceType: 'text',
      sourceLang: 'vi',
      targetLang: 'en',
      targetLangName: 'English',
      mode: 'press-release',
      hasRuleSet: true,
      appliedRuleDocs: [appliedRef],
      translatedText: 'Welcome to Sun World.',
      notesToVerify: ['Confirm campaign tagline'],
      postCheck: {
        passed: true,
        appliedGlossaryCount: 1,
        matchedGlossaryTerms: ['Sun World'],
        issues: [],
      },
    }
    expect(okPayload.ok).toBe(true)

    const errPayload: TranslationResultPayload = {
      ok: false,
      errorCode: 'INVALID_INPUT',
      error: 'Empty text',
      recoveryHint: 'Provide text to translate.',
    }
    expect(errPayload.ok).toBe(false)
  })
})
