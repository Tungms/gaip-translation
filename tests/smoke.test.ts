import { describe, expect, it, vi } from 'vitest'
import * as hostPlugin from '../src/index.ts'
import * as clientPlugin from '../src/client/index.tsx'
import {
  API_PREFIX,
  ContextProfileSchema,
  DoNotUseEntrySchema,
  GlossaryEntrySchema,
  LanguageRuleSetSchema,
  PANEL_ID,
  PLUGIN_ID,
  RuleAuditEntrySchema,
  STORAGE_DOMAIN,
  TOOL_NAMES,
  TranslationExampleSchema,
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
    expect(clientPlugin.inject).toEqual(['slots', 'layout', 'locale'])
  })

  it('exposes frozen plugin constants', () => {
    expect(PLUGIN_ID).toBe('@sungroup/gaip-translation')
    expect(PANEL_ID).toBe('gaip-translation')
    expect(STORAGE_DOMAIN).toMatch(/^[a-z][a-z0-9_]*$/)
    expect(API_PREFIX).toBe('/api/gaip-translation')
    expect(TOOL_NAMES).toEqual({
      GET_RULES: 'translation_get_rules',
      TRANSLATE_TEXT: 'translation_translate_text',
      TRANSLATE_URL: 'translation_translate_url',
      TRANSLATE_DOCX: 'translation_translate_docx',
      EXPORT_DOCX: 'translation_export_docx',
    })
  })
})

describe('Core Zod schemas in src/types.ts', () => {
  const sampleGlossary = {
    id: 'g-1',
    source: 'Sun Group',
    target: 'Sun Group',
    keepOriginal: true,
    caseSensitive: true,
    note: 'Brand name must remain unchanged',
  }

  const sampleDoNotUse = {
    id: 'd-1',
    term: 'cheap',
    replacement: 'accessible',
    note: 'Avoid negative brand connotation',
  }

  const sampleExample = {
    id: 'ex-1',
    source: 'Tập đoàn Sun Group kiến tạo công trình biểu tượng.',
    target: 'Sun Group crafts iconic landmarks.',
    note: 'PR headline tone',
  }

  const sampleContext = {
    id: 'pr',
    name: 'Báo chí / PR',
    triggerKeywords: ['thông cáo', 'báo chí', 'press release'],
    extraStyleGuidelines: ['Use formal journalistic tone'],
    extraFormattingRules: ['Use AP date style'],
    glossaryOverrides: [sampleGlossary],
    doNotUseOverrides: [sampleDoNotUse],
    examples: [sampleExample],
    updatedBy: 'editor@sungroup.com.vn',
    updatedAt: '2026-12-14T09:00:00.000Z',
  }

  it('parses valid GlossaryEntry, DoNotUseEntry, and TranslationExample', () => {
    expect(GlossaryEntrySchema.parse(sampleGlossary)).toEqual(sampleGlossary)
    expect(DoNotUseEntrySchema.parse(sampleDoNotUse)).toEqual(sampleDoNotUse)
    expect(TranslationExampleSchema.parse(sampleExample)).toEqual(sampleExample)
  })

  it('rejects malformed GlossaryEntry and DoNotUseEntry', () => {
    expect(() =>
      GlossaryEntrySchema.parse({ ...sampleGlossary, source: '   ' }),
    ).toThrow()
    expect(() =>
      DoNotUseEntrySchema.parse({ ...sampleDoNotUse, term: '' }),
    ).toThrow()
  })

  it('parses valid ContextProfile and LanguageRuleSet', () => {
    expect(ContextProfileSchema.parse(sampleContext)).toEqual(sampleContext)

    const ruleSet = {
      langCode: 'en',
      displayName: 'English',
      enabled: true,
      styleGuidelines: ['Natural, polished international English'],
      formattingRules: ['Use DD Month YYYY for dates'],
      doNotUse: [sampleDoNotUse],
      glossary: [sampleGlossary],
      examples: [sampleExample],
      contexts: [sampleContext],
      updatedBy: 'admin@sungroup.com.vn',
      updatedAt: '2026-12-14T09:00:00.000Z',
    }
    expect(LanguageRuleSetSchema.parse(ruleSet)).toEqual(ruleSet)
  })

  it('parses valid RuleAuditEntry and rejects invalid action', () => {
    const audit = {
      id: 'audit-1',
      timestamp: '2026-12-14T09:00:00.000Z',
      actorEmail: 'editor@sungroup.com.vn',
      langCode: 'en',
      contextId: 'pr',
      action: 'update' as const,
      summary: 'Updated PR glossary overrides',
    }
    expect(RuleAuditEntrySchema.parse(audit)).toEqual(audit)
    expect(() =>
      RuleAuditEntrySchema.parse({ ...audit, action: 'unknown' }),
    ).toThrow()
  })
})
