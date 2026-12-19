import { describe, expect, it, vi } from 'vitest'
import * as hostPlugin from '../src/index.ts'
import * as clientPlugin from '../src/client/index.tsx'
import {
  API_PREFIX,
  API_ROUTES,
  IndexedGlossaryRowSchema,
  PANEL_ID,
  PLUGIN_ID,
  RuleDocSectionSchema,
  RuleDocSummarySchema,
  RuleDocUploadRequestSchema,
  RuleDocumentSchema,
  STORAGE_DOMAIN,
  TOOL_NAMES,
  toRuleDocSummary,
} from '../src/types.ts'

describe('Plugin entrypoints smoke tests', () => {
  it('exports valid host metadata and string-array inject', () => {
    expect(hostPlugin.name).toBe('gaip-translation')
    expect(typeof hostPlugin.apply).toBe('function')
    expect(Array.isArray(hostPlugin.inject)).toBe(true)
    expect(hostPlugin.inject).not.toHaveProperty('required')
    expect(hostPlugin.inject).not.toHaveProperty('optional')
    expect(hostPlugin.inject.length).toBeGreaterThan(0)
    for (const dep of hostPlugin.inject) {
      expect(typeof dep).toBe('string')
      expect(dep.length).toBeGreaterThan(0)
    }
  })

  it('registers host lifecycle cleanup via ctx.effect', async () => {
    const cleanups: Array<() => void | Promise<void>> = []
    const mockCtx = {
      effect: vi.fn((fn: () => void | (() => void | Promise<void>)) => {
        const dispose = fn()
        if (typeof dispose === 'function') cleanups.push(dispose)
      }),
    }

    await hostPlugin.apply(mockCtx as never, { storageMode: 'local' })
    expect(mockCtx.effect).toHaveBeenCalledTimes(1)
    for (const fn of cleanups) {
      await fn()
    }
  })

  it('exports valid client metadata and string-array inject', () => {
    expect(typeof clientPlugin.apply).toBe('function')
    expect(Array.isArray(clientPlugin.inject)).toBe(true)
    expect(clientPlugin.inject).not.toHaveProperty('required')
    expect(clientPlugin.inject).not.toHaveProperty('optional')
    expect(clientPlugin.inject).toEqual(['slots', 'layout', 'locale', 'uiConversation'])
  })

  it('exposes frozen v0.2.0 plugin constants and API routes', () => {
    expect(PLUGIN_ID).toBe('@sungroup/gaip-translation')
    expect(PANEL_ID).toBe('gaip-translation')
    expect(STORAGE_DOMAIN).toMatch(/^[a-z][a-z0-9_]*$/)
    expect(API_PREFIX).toBe('/api/gaip-translation')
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
    expect(TOOL_NAMES).toEqual({
      GET_RULES: 'translation_get_rules',
      TRANSLATE_TEXT: 'translation_translate_text',
      TRANSLATE_URL: 'translation_translate_url',
      TRANSLATE_DOCX: 'translation_translate_docx',
      EXPORT_DOCX: 'translation_export_docx',
      IMPORT_RULE: 'translation_import_rule',
      MANAGE_RULES: 'translation_manage_rules',
    })
  })
})

describe('Core v0.2.0 Zod schemas in src/types.ts', () => {
  const sampleSection = {
    id: 'sec-1-core',
    heading: 'Core Rules',
    level: 1,
    markdown: '# Core Rules\n\nKeep brand names unchanged.',
    chars: 42,
    tablesCount: 0,
    tableRowsCount: 0,
    kind: 'core' as const,
  }

  const sampleTerm = {
    source: 'Sun Group',
    target: 'Sun Group',
    avoid: 'Tập đoàn Mặt Trời',
    note: 'Brand name must remain unchanged',
    sectionHeading: 'Glossary',
    keepOriginal: true,
  }

  const sampleDoc = {
    id: 'doc-1',
    title: 'Guide dịch Việt – Anh',
    fileName: 'guide-vi-en.docx',
    sourceLang: 'vi',
    targetLang: 'en',
    role: 'rule' as const,
    format: 'docx' as const,
    enabled: true,
    rawMarkdown: '# Core Rules\n\nKeep brand names unchanged.',
    sections: [sampleSection],
    indexedTerms: [sampleTerm],
    detectedModes: ['NEWS', 'TRAVEL'],
    totalChars: 42,
    sectionsCount: 1,
    tablesCount: 0,
    tableRowsCount: 0,
    updatedBy: 'editor@sungroup.com.vn',
    updatedAt: '2026-12-14T09:00:00.000Z',
  }

  it('parses valid RuleDocSection, IndexedGlossaryRow, RuleDocument, and RuleDocSummary', () => {
    expect(RuleDocSectionSchema.parse(sampleSection)).toEqual(sampleSection)
    expect(IndexedGlossaryRowSchema.parse(sampleTerm)).toEqual(sampleTerm)
    expect(RuleDocumentSchema.parse(sampleDoc)).toEqual(sampleDoc)

    const summary = toRuleDocSummary(sampleDoc)
    expect(RuleDocSummarySchema.parse(summary)).toEqual(summary)
    expect(summary.termsCount).toBe(1)
    expect(summary.sectionsPreview).toHaveLength(1)
  })

  it('rejects malformed IndexedGlossaryRow and RuleDocUploadRequest', () => {
    expect(() =>
      IndexedGlossaryRowSchema.parse({ ...sampleTerm, source: '   ' }),
    ).toThrow()
    expect(() =>
      RuleDocUploadRequestSchema.parse({ role: 'invalid-role' }),
    ).toThrow()
  })
})
