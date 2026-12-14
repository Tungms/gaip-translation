import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import {
  apply,
  CHAT_TOOLVIEW_KEYS,
  extractTranslationPayload,
  formatVnDate,
  formatVnDateTime,
  inject,
  serializeGlossaryCsv,
  serializeGlossaryJson,
  TranslationDashboard,
  TranslationToolCard,
  TRANSLATION_CSS,
} from '../src/client/index.tsx'
import type { ClientContext } from '../src/client/types.ts'
import { PANEL_ID, TOOL_NAMES, type LanguageRuleSet, type TranslationResultPayload } from '../src/types.ts'

const SAMPLE_LANGUAGES: LanguageRuleSet[] = [
  {
    langCode: 'en',
    displayName: 'English',
    enabled: true,
    styleGuidelines: ['Use formal corporate tone'],
    formattingRules: ['Use dd/MM/yyyy for Vietnamese dates'],
    doNotUse: [
      {
        id: 'dnu_1',
        term: 'sun conglomerate',
        replacement: 'Sun Group',
        note: 'Brand rule',
      },
    ],
    glossary: [
      {
        id: 'gl_1',
        source: 'Sun Group',
        target: 'Sun Group',
        keepOriginal: true,
        caseSensitive: true,
        note: 'Brand name',
      },
    ],
    examples: [
      {
        id: 'ex_1',
        source: 'Tập đoàn Sun Group khai trương khu nghỉ dưỡng mới.',
        target: 'Sun Group launches a new resort.',
      },
    ],
    contexts: [
      {
        id: 'ctx_pr',
        name: 'Báo chí / PR',
        triggerKeywords: ['báo chí', 'PR'],
        extraStyleGuidelines: ['Concise AP-style headlines'],
        extraFormattingRules: [],
        glossaryOverrides: [],
        doNotUseOverrides: [],
        examples: [],
        updatedBy: 'editor@sungroup.com.vn',
        updatedAt: '2026-12-14T08:30:00.000Z',
      },
    ],
    updatedBy: 'admin@sungroup.com.vn',
    updatedAt: '2026-12-14T09:00:00.000Z',
  },
]

describe('gaip-translation client entrypoint & slot registrations', () => {
  it('exports inject as an array containing slots, layout, locale', () => {
    expect(Array.isArray(inject)).toBe(true)
    expect([...inject]).toEqual(['slots', 'layout', 'locale'])
  })

  it('registers main, sidebar.panellist, and all 4 tool.call.toolview keys via ctx.slots', () => {
    const registrations: Array<{ meta: Record<string, unknown>; component: unknown }> = []
    const effectCleanups: Array<() => void> = []

    const mockCtx: ClientContext = {
      slots: {
        inject: (_slotName, fn) => {
          const result = fn()
          if (result && typeof (result as Iterable<unknown>)[Symbol.iterator] === 'function') {
            for (const _item of result as Iterable<unknown>) {
              // drain generator
            }
          }
        },
        register: (meta, component) => {
          registrations.push({ meta, component })
          return () => {}
        },
      },
      locale: {
        getLocale: () => 'vi',
        register: vi.fn(() => () => {}),
      },
      effect: (fn) => {
        const cleanup = fn()
        if (typeof cleanup === 'function') {
          effectCleanups.push(cleanup)
        }
      },
    }

    apply(mockCtx)

    const mainEntry = registrations.find((r) => r.meta.name === 'main')
    expect(mainEntry?.meta.key).toBe(PANEL_ID)

    const sidebarEntry = registrations.find((r) => r.meta.name === 'sidebar.panellist')
    expect(sidebarEntry?.meta.id).toBe(PANEL_ID)
    expect(sidebarEntry?.meta.order).toBe(26)
    expect(typeof sidebarEntry?.meta.label).toBe('function')
    expect((sidebarEntry?.meta.label as () => string)()).toBe('Kho quy tắc dịch')

    const toolviewKeys = registrations
      .filter((r) => r.meta.name === 'tool.call.toolview')
      .map((r) => r.meta.key)

    expect(toolviewKeys).toEqual([
      TOOL_NAMES.TRANSLATE_TEXT,
      TOOL_NAMES.TRANSLATE_URL,
      TOOL_NAMES.TRANSLATE_DOCX,
      TOOL_NAMES.EXPORT_DOCX,
    ])
    expect(CHAT_TOOLVIEW_KEYS).toHaveLength(4)

    for (const cleanup of effectCleanups) {
      cleanup()
    }
  })
})

describe('date formatting & glossary serialization helpers', () => {
  it('formats Vietnamese dates as dd/MM/yyyy and timestamps as dd/MM/yyyy HH:mm', () => {
    expect(formatVnDate('2026-04-09')).toBe('09/04/2026')
    expect(formatVnDate(new Date(2026, 11, 5))).toBe('05/12/2026')
    expect(formatVnDate('')).toBe('—')
    expect(formatVnDate('invalid')).toBe('—')

    const localDate = new Date(2026, 0, 7, 8, 5)
    expect(formatVnDateTime(localDate)).toBe('07/01/2026 08:05')
  })

  it('serializes glossary entries to CSV and JSON cleanly', () => {
    const csv = serializeGlossaryCsv(SAMPLE_LANGUAGES[0].glossary)
    expect(csv).toContain('source,target,keepOriginal,caseSensitive,note')
    expect(csv).toContain('Sun Group,Sun Group,true,true,Brand name')

    const json = serializeGlossaryJson(SAMPLE_LANGUAGES[0].glossary)
    const parsed = JSON.parse(json) as Array<{ source: string; keepOriginal: boolean }>
    expect(parsed).toHaveLength(1)
    expect(parsed[0].source).toBe('Sun Group')
    expect(parsed[0].keepOriginal).toBe(true)
  })
})

describe('extractTranslationPayload & TranslationToolCard rendering', () => {
  const successPayload: TranslationResultPayload = {
    ok: true,
    sourceType: 'docx',
    targetLang: 'en',
    targetLangName: 'English',
    contextId: 'ctx_pr',
    contextName: 'Báo chí / PR',
    hasRuleSet: true,
    translatedText: 'Sun Group officially opens the new resort.',
    downloadId: '11111111-2222-3333-4444-555555555555',
    downloadFileName: 'press-release-en.docx',
    paragraphCount: 12,
    postCheck: {
      passed: false,
      appliedGlossaryCount: 3,
      matchedGlossaryTerms: ['Sun Group'],
      issues: [
        {
          kind: 'do_not_use',
          term: 'sun conglomerate',
          replacement: 'Sun Group',
          count: 1,
          detail: 'Detected forbidden term',
        },
      ],
    },
  }

  const errorPayload: TranslationResultPayload = {
    ok: false,
    errorCode: 'GDOCS_PRIVATE',
    error: 'Không thể truy cập tài liệu Google Docs này.',
    recoveryHint: 'Vui lòng bật chia sẻ "Anyone with the link" hoặc tải xuống tệp .docx rồi kéo vào chat.',
  }

  it('extracts payload from block.meta, JSON string block.content, and content array', () => {
    expect(extractTranslationPayload({ meta: successPayload as unknown as Record<string, unknown> })).toEqual(
      successPayload,
    )
    expect(extractTranslationPayload({ content: JSON.stringify(successPayload) })).toEqual(
      successPayload,
    )
    expect(
      extractTranslationPayload({
        content: [{ type: 'text', text: JSON.stringify(errorPayload) }],
      }),
    ).toEqual(errorPayload)
  })

  it('renders preparing, start, result (ok + warnings), result (on-demand export), and error phases via SSR', () => {
    const preparingHtml = renderToStaticMarkup(
      React.createElement(TranslationToolCard, {
        phase: 'preparing',
        toolName: TOOL_NAMES.TRANSLATE_TEXT,
      }),
    )
    expect(preparingHtml).toContain('data-gaip-tr-card="loading"')
    expect(preparingHtml).toContain('Đang chuẩn bị yêu cầu dịch...')

    const startDocxHtml = renderToStaticMarkup(
      React.createElement(TranslationToolCard, {
        phase: 'start',
        toolName: TOOL_NAMES.TRANSLATE_DOCX,
      }),
    )
    expect(startDocxHtml).toContain('Đang xử lý tệp .docx')

    const resultDocxHtml = renderToStaticMarkup(
      React.createElement(TranslationToolCard, {
        phase: 'result',
        toolName: TOOL_NAMES.TRANSLATE_DOCX,
        block: { content: JSON.stringify(successPayload) },
      }),
    )
    expect(resultDocxHtml).toContain('Tệp .docx')
    expect(resultDocxHtml).toContain('English (en)')
    expect(resultDocxHtml).toContain('Báo chí / PR')
    expect(resultDocxHtml).toContain('Tải xuống .docx')
    expect(resultDocxHtml).toContain('press-release-en.docx')
    expect(resultDocxHtml).toContain('sun conglomerate')
    expect(resultDocxHtml).toContain('Sun Group')

    const textResultPayload: TranslationResultPayload = {
      ...successPayload,
      sourceType: 'text',
      downloadId: undefined,
      downloadFileName: undefined,
      postCheck: {
        passed: true,
        appliedGlossaryCount: 2,
        matchedGlossaryTerms: ['Sun Group'],
        issues: [],
      },
    }
    const resultTextHtml = renderToStaticMarkup(
      React.createElement(TranslationToolCard, {
        phase: 'result',
        toolName: TOOL_NAMES.TRANSLATE_TEXT,
        block: { content: JSON.stringify(textResultPayload) },
      }),
    )
    expect(resultTextHtml).toContain('Xuất &amp; Tải .docx')
    expect(resultTextHtml).toContain('Tuân thủ hậu kiểm')

    const errorHtml = renderToStaticMarkup(
      React.createElement(TranslationToolCard, {
        phase: 'result',
        toolName: TOOL_NAMES.TRANSLATE_URL,
        block: { content: JSON.stringify(errorPayload), isError: true },
      }),
    )
    expect(errorHtml).toContain('GDOCS_PRIVATE')
    expect(errorHtml).toContain('Anyone with the link')
  })
})

describe('TranslationDashboard SSR & locale branding checks', () => {
  it('renders all 3 dashboard tabs cleanly with SSR without runtime errors', () => {
    for (const tab of ['languages', 'glossary', 'testAndAudit'] as const) {
      const html = renderToStaticMarkup(
        React.createElement(TranslationDashboard, {
          initialTab: tab,
          initialLanguages: SAMPLE_LANGUAGES,
          initialBackend: 'firestore',
          initialActorEmail: 'editor@sungroup.com.vn',
          skipInitialFetch: true,
        }),
      )
      expect(html).toContain('data-gaip-tr-dashboard="root"')
      expect(html).toContain('Cloud Run · Firestore')
      expect(html).toContain('editor@sungroup.com.vn')
    }
  })

  it('includes leading clearance and dark/light tokens in scoped styles', () => {
    expect(TRANSLATION_CSS).toContain('--dsh-frame-leading-clearance')
    expect(TRANSLATION_CSS).toContain('body[data-ds-dark-theme]')
    expect(TRANSLATION_CSS).toContain('.gaip-tr-skeleton')
  })

  it('contains zero forbidden brand strings in locale/vi.json and locale/en.json', () => {
    const rootDir = resolve(process.cwd())
    const viContent = readFileSync(resolve(rootDir, 'locale/vi.json'), 'utf8')
    const enContent = readFileSync(resolve(rootDir, 'locale/en.json'), 'utf8')

    for (const content of [viContent, enContent]) {
      expect(content).not.toMatch(/DeepSeek/i)
      expect(content).not.toMatch(/Harness/i)
      expect(content).not.toMatch(/\bDSH\b/)
      expect(content).toContain('GenAI Platform')
    }
  })
})
