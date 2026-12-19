import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import {
  apply,
  CHAT_TOOLVIEW_KEYS,
  createTranslationTurnDefinition,
  createTranslator,
  DocViewerModal,
  extractTranslationPayload,
  fileToBase64,
  formatBytes,
  formatDateTimeVi,
  formatDateVi,
  formatLangPair,
  guessLangPairFromFileName,
  inject,
  selectTranslationTurnItems,
  TRANSLATION_CSS,
  TRANSLATION_TURN_DATA_KEY,
  TRANSLATION_TURN_TAIL_ID,
  TranslationDashboard,
  TranslationToolCard,
  TranslationTurnTail,
} from '../src/client/index.tsx'
import type { ClientContext } from '../src/client/types.ts'
import {
  PANEL_ID,
  TOOL_NAMES,
  type RuleDocSummary,
  type RuleDocument,
  type TranslationResultPayload,
} from '../src/types.ts'

const SAMPLE_GUIDE_SUMMARY: RuleDocSummary = {
  id: 'doc_vi_en_guide',
  title: 'Guide dịch Việt – Anh cho AI (chuẩn VietnamPlus/TTXVN)',
  fileName: 'Guide_dich_Viet-Anh_TTXVN.docx',
  sourceLang: 'vi',
  targetLang: 'en',
  role: 'rule',
  format: 'docx',
  enabled: true,
  detectedModes: ['NEWS', 'TRAVEL'],
  totalChars: 48200,
  sectionsCount: 12,
  tablesCount: 35,
  tableRowsCount: 410,
  termsCount: 410,
  sectionsPreview: [
    {
      id: 'sec_1',
      heading: '1. Nguyên tắc biên tập cốt lõi',
      level: 1,
      chars: 2400,
      tablesCount: 1,
      tableRowsCount: 12,
      kind: 'core',
    },
  ],
  updatedBy: 'editor@sungroup.com.vn',
  updatedAt: '2026-12-14T08:30:00.000Z',
}

const SAMPLE_FULL_DOC: RuleDocument = {
  id: 'doc_vi_en_guide',
  title: 'Guide dịch Việt – Anh cho AI (chuẩn VietnamPlus/TTXVN)',
  fileName: 'Guide_dich_Viet-Anh_TTXVN.docx',
  sourceLang: 'vi',
  targetLang: 'en',
  role: 'rule',
  format: 'docx',
  enabled: true,
  rawMarkdown: '# 1. Nguyên tắc cốt lõi\n\nGiữ nguyên tên thương hiệu Sun Group.',
  sections: [
    {
      id: 'sec_1',
      heading: '1. Nguyên tắc cốt lõi',
      level: 1,
      markdown: 'Giữ nguyên tên thương hiệu.\n\n| Nguồn | Đích |\n| --- | --- |\n| Sun Group | Sun Group |',
      chars: 95,
      tablesCount: 1,
      tableRowsCount: 1,
      kind: 'core',
    },
    {
      id: 'sec_2',
      heading: '2. Bảng thuật ngữ du lịch',
      level: 1,
      markdown: '- Cáp treo: cable car\n- Khu nghỉ dưỡng: resort',
      chars: 52,
      tablesCount: 0,
      tableRowsCount: 0,
      kind: 'glossary',
    },
  ],
  indexedTerms: [
    {
      source: 'Sun Group',
      target: 'Sun Group',
      sectionHeading: '1. Nguyên tắc cốt lõi',
      keepOriginal: true,
    },
  ],
  detectedModes: ['NEWS', 'TRAVEL'],
  totalChars: 48200,
  sectionsCount: 2,
  tablesCount: 1,
  tableRowsCount: 1,
  updatedBy: 'editor@sungroup.com.vn',
  updatedAt: '2026-12-14T08:30:00.000Z',
}

function collectFilesRecursive(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry)
    const st = statSync(fullPath)
    if (st.isDirectory()) {
      out.push(...collectFilesRecursive(fullPath))
    } else if (st.isFile()) {
      out.push(fullPath)
    }
  }
  return out
}

describe('gaip-translation client entrypoint & slot registrations', () => {
  it('exports inject as an array containing slots, layout, locale, uiConversation', () => {
    expect(Array.isArray(inject)).toBe(true)
    expect([...inject]).toEqual(['slots', 'layout', 'locale', 'uiConversation'])
  })

  it('registers main, sidebar.panellist, all 4 tool.call.toolview keys, and conversation.chat.turnTail', () => {
    const registrations: Array<{ meta: Record<string, unknown>; component: unknown }> = []
    const effectCleanups: Array<() => void> = []
    const registeredDefinitions: unknown[] = []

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
      uiConversation: {
        events: {
          register: (def) => {
            registeredDefinitions.push(def)
            return () => {}
          },
        },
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
      TOOL_NAMES.IMPORT_RULE,
      TOOL_NAMES.MANAGE_RULES,
    ])
    expect(CHAT_TOOLVIEW_KEYS).toHaveLength(6)

    const turnTailEntry = registrations.find((r) => r.meta.name === 'conversation.chat.turnTail')
    expect(turnTailEntry?.meta.id).toBe(TRANSLATION_TURN_TAIL_ID)
    expect(registeredDefinitions).toHaveLength(1)

    for (const cleanup of effectCleanups) {
      cleanup()
    }
  })

  it('folds translation tool results into turn.data and renders TranslationTurnTail outside the tool accordion', () => {
    const def = createTranslationTurnDefinition()
    expect(def.kind).toBe(TRANSLATION_TURN_DATA_KEY)

    const startEvent = { type: 'turn/start', seq: 1, data: { turn: 3 } }
    const startMatch = def.match(startEvent)
    expect(startMatch).toEqual({ id: '3', role: 'start' })
    let state = def.start({}, { ...startMatch!, event: startEvent })

    const callEvent = {
      type: 'tool/call',
      seq: 2,
      data: { turn: 3, callId: 'call-docx-1', name: TOOL_NAMES.TRANSLATE_DOCX },
    }
    const callMatch = def.match(callEvent)
    expect(callMatch).toEqual({ id: '3', role: 'update' })
    state = def.update({ state }, { ...callMatch!, event: callEvent })

    const payload: TranslationResultPayload = {
      ok: true,
      sourceType: 'docx',
      sourceLang: 'vi',
      targetLang: 'en',
      targetLangName: 'English',
      mode: 'TRAVEL',
      hasRuleSet: true,
      appliedRuleDocs: [],
      translatedText: 'Sun World Ba Na Hills',
      notesToVerify: ['Verify exact opening date'],
      sourceName: 'Ba_Na_Hills.docx',
      downloadId: '11111111-2222-4333-8444-555555555555',
      downloadFileName: 'Ba_Na_Hills_en.docx',
      downloadUrl: '/api/gaip-translation/download?id=11111111-2222-4333-8444-555555555555',
      postCheck: {
        passed: true,
        appliedGlossaryCount: 2,
        matchedGlossaryTerms: ['Sun World'],
        issues: [],
      },
    }

    // Replacement surface copies must be ignored
    const replacementEvent = {
      type: 'tool/result',
      seq: 3,
      surfaceOp: { op: 'replace', start: 1, end: 2 },
      data: {
        turn: 3,
        message: { source: { callId: 'call-docx-1' }, content: JSON.stringify(payload) },
      },
    }
    expect(def.match(replacementEvent)).toBeNull()

    const resultEvent = {
      type: 'tool/result',
      seq: 4,
      surfaceOp: 'append',
      data: {
        turn: 3,
        message: { source: { callId: 'call-docx-1' }, content: JSON.stringify(payload), isError: false },
      },
    }
    const resultMatch = def.match(resultEvent)
    expect(resultMatch).toEqual({ id: '3', role: 'update' })
    state = def.update({ state }, { ...resultMatch!, event: resultEvent })

    const locData = def.buildLocationData({ state }, 'turn', null)
    expect(locData?.key).toBe(TRANSLATION_TURN_DATA_KEY)
    expect(locData?.value.items).toHaveLength(1)

    const turnOwner = {
      seq: 5,
      turn: {
        end: { seq: 5 },
        data: {
          get: (key: string) => (key === TRANSLATION_TURN_DATA_KEY ? locData?.value : undefined),
        },
      },
    }
    expect(selectTranslationTurnItems(turnOwner)).toHaveLength(1)

    const html = renderToStaticMarkup(React.createElement(TranslationTurnTail, turnOwner))
    expect(html).toContain('data-gaip-tr-turn-tail="ready"')
    expect(html).toContain('Ba_Na_Hills_en.docx')
    expect(html).toContain('Tải xuống .docx')
    expect(html).toContain('TRAVEL')
    expect(html).toContain('1 điểm')

    // Non-translation turn renders nothing
    const emptyHtml = renderToStaticMarkup(
      React.createElement(TranslationTurnTail, {
        seq: 1,
        turn: { data: { get: () => undefined } },
      }),
    )
    expect(emptyHtml).toBe('')
  })
})

describe('formatting, language pair guessing & base64 helpers', () => {
  it('formats Vietnamese dates, timestamps, byte sizes, and language pairs', () => {
    expect(formatDateVi('2026-04-09')).toBe('09/04/2026')
    expect(formatDateVi(new Date(2026, 11, 5))).toBe('05/12/2026')
    expect(formatDateVi('')).toBe('—')
    expect(formatDateVi('invalid')).toBe('—')

    const localDate = new Date(2026, 0, 7, 8, 5)
    expect(formatDateTimeVi(localDate)).toBe('07/01/2026 08:05')

    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(2048)).toBe('2.0 KB')
    expect(formatBytes(48200)).toBe('47 KB')
    expect(formatBytes(1_572_864)).toBe('1.5 MB')

    expect(formatLangPair('vi', 'en')).toBe('Việt → Anh')
    expect(formatLangPair('auto', 'ja')).toBe('Tự động → Nhật')
    expect(formatLangPair('vi', 'en', 'en')).toBe('Vietnamese → English')
    expect(formatLangPair('auto', 'all')).toBe('Dùng chung')
    expect(formatLangPair('vi', 'all')).toBe('Việt → Dùng chung')
    expect(formatLangPair('vi', 'th')).toBe('Việt → Thái')
    expect(formatLangPair('vi', 'hi')).toBe('Việt → Hindi')
    expect(formatLangPair('vi', 'ar')).toBe('Việt → Ả Rập')
    expect(formatLangPair('vi', 'zh-hans')).toBe('Việt → Trung (Giản thể)')
    expect(formatLangPair('vi', 'zh-hant')).toBe('Việt → Trung (Phồn thể)')
  })

  it('guesses source and target language pairs from file names', () => {
    expect(guessLangPairFromFileName('Guide dịch Việt – Anh.docx')).toEqual({
      sourceLang: 'vi',
      targetLang: 'en',
    })
    expect(guessLangPairFromFileName('Quy-tac-Viet-Trung-2026.md')).toEqual({
      sourceLang: 'vi',
      targetLang: 'zh',
    })
    expect(guessLangPairFromFileName('Anh_Viet_Press.txt')).toEqual({
      sourceLang: 'en',
      targetLang: 'vi',
    })
    expect(guessLangPairFromFileName('vi-zh-hans-guide.md')).toEqual({
      sourceLang: 'vi',
      targetLang: 'zh-hans',
    })
    expect(guessLangPairFromFileName('vi-zh-hant-guide.md')).toEqual({
      sourceLang: 'vi',
      targetLang: 'zh-hant',
    })
    expect(guessLangPairFromFileName('vi-th-guide.md')).toEqual({
      sourceLang: 'vi',
      targetLang: 'th',
    })
    expect(guessLangPairFromFileName('vi-hi-guide.md')).toEqual({
      sourceLang: 'vi',
      targetLang: 'hi',
    })
    expect(guessLangPairFromFileName('vi-ar-guide.md')).toEqual({
      sourceLang: 'vi',
      targetLang: 'ar',
    })
    expect(guessLangPairFromFileName('general-rules.md')).toEqual({
      sourceLang: 'auto',
      targetLang: 'all',
    })
    expect(guessLangPairFromFileName('international-glossary.xlsx')).toEqual({
      sourceLang: 'vi',
      targetLang: 'all',
    })
    expect(guessLangPairFromFileName('general-notes.md')).toBeNull()
  })

  it('encodes multi-chunk binary files to base64 safely without stack overflow', async () => {
    const bytes = new Uint8Array(24_000)
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = i % 251
    }
    const file = new File([bytes], 'large-guide.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    })
    const encoded = await fileToBase64(file)
    expect(encoded).toBe(Buffer.from(bytes).toString('base64'))
  })
})

describe('TranslationDashboard & DocViewerModal SSR', () => {
  it('renders single-screen empty state with zero legacy tabs and clean header', () => {
    const html = renderToStaticMarkup(
      React.createElement(TranslationDashboard, {
        initialDocs: [],
        skipInitialFetch: true,
      }),
    )

    expect(html).toContain('data-gaip-tr-dashboard="root"')
    expect(html).toContain('data-gaip-tr-dropzone="section"')
    expect(html).toContain('data-gaip-tr-empty="store"')
    expect(html).toContain('Kho quy tắc dịch')
    expect(html).toContain('<details class="gaip-tr-import-disclosure"')
    expect(html).not.toContain('gaip-tr-jump-links')
    expect(html).toContain('Làm mới')
    expect(html).toContain('Nạp link')
    expect(html).toContain('Chọn tệp')
    expect(html).toContain('Chọn thư mục')
    expect(html).toContain('accept=".docx,.md,.txt,.xlsx,.zip"')
    expect(html).toContain('multiple=""')
    // Header must not render redundant backend or actor email pills
    expect(html).not.toContain('Cục bộ · Storage')
    expect(html).not.toContain('Cloud Run · Firestore')
    expect(html).not.toContain('local-user')
    const headerMatch = html.match(/<header[^>]*>[\s\S]*?<\/header>/)
    expect(headerMatch?.[0]).toContain('Làm mới')
    expect(headerMatch?.[0]).not.toContain('gaip-tr-badge')
    // Must have ZERO legacy tabs
    expect(html).not.toContain('role="tablist"')
    expect(html).not.toContain('Glossary &amp; Từ cấm')
    expect(html).not.toContain('Thử dịch &amp; Lịch sử')
  })

  it('renders populated Guide document card with stats, modes, dd/MM/yyyy date, updatedBy, and 3 actions while keeping header clean', () => {
    const html = renderToStaticMarkup(
      React.createElement(TranslationDashboard, {
        initialDocs: [SAMPLE_GUIDE_SUMMARY],
        skipInitialFetch: true,
      }),
    )

    // Header has Refresh button only (no backend/email pills)
    const headerMatch = html.match(/<header[^>]*>[\s\S]*?<\/header>/)
    expect(headerMatch?.[0]).toContain('Làm mới')
    expect(headerMatch?.[0]).not.toContain('Cloud Run · Firestore')
    expect(headerMatch?.[0]).not.toContain('Cục bộ · Storage')
    expect(headerMatch?.[0]).not.toContain('editor@sungroup.com.vn')
    expect(headerMatch?.[0]).not.toContain('gaip-tr-badge')

    // Document card still displays updatedBy email and metadata
    expect(html).toContain('editor@sungroup.com.vn')
    expect(html).toContain('Guide dịch Việt – Anh cho AI (chuẩn VietnamPlus/TTXVN)')
    expect(html).toContain('Việt → Anh')
    expect(html).toContain('NEWS')
    expect(html).toContain('TRAVEL')
    expect(html).toContain('12 mục · 35 bảng · 410 thuật ngữ')
    expect(html).toContain('14/12/2026')
    expect(html).toContain('Xem nội dung')
    expect(html).toContain('Sửa cặp ngôn ngữ')
    expect(html).toContain('Thay bản mới')
    expect(html).toContain('Xóa')
    expect(html).not.toContain('role="tablist"')
  })

  it('renders DocViewerModal with TOC, search box, and extracted markdown table', () => {
    const t = createTranslator('vi')
    const html = renderToStaticMarkup(
      React.createElement(DocViewerModal, {
        docId: SAMPLE_FULL_DOC.id,
        initialDoc: SAMPLE_FULL_DOC,
        locale: 'vi',
        t,
        onClose: () => {},
      }),
    )

    expect(html).toContain('data-gaip-tr-viewer="modal"')
    expect(html).toContain('1. Nguyên tắc cốt lõi')
    expect(html).toContain('2. Bảng thuật ngữ du lịch')
    expect(html).toContain('<table')
    expect(html).toContain('Sun Group')
  })
})

describe('extractTranslationPayload & TranslationToolCard rendering', () => {
  const successPayload: TranslationResultPayload = {
    ok: true,
    sourceType: 'docx',
    sourceLang: 'vi',
    targetLang: 'en',
    targetLangName: 'English',
    mode: 'NEWS',
    hasRuleSet: true,
    appliedRuleDocs: [
      {
        id: 'doc_vi_en_guide',
        title: 'Guide dịch Việt – Anh cho AI (chuẩn VietnamPlus/TTXVN)',
        fileName: 'Guide_dich_Viet-Anh_TTXVN.docx',
        role: 'rule',
        sourceLang: 'vi',
        targetLang: 'en',
        detectedModes: ['NEWS', 'TRAVEL'],
      },
    ],
    translatedText: 'Sun Group officially opens the new resort.',
    notesToVerify: [
      'Kiểm chứng chức danh chính thức của lãnh đạo UBND tỉnh Quảng Ninh.',
      'Xác nhận số liệu tổng mức đầu tư 2.500 tỷ VND.',
    ],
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
          detail: 'Detected avoided term',
        },
      ],
    },
  }

  const errorPayload: TranslationResultPayload = {
    ok: false,
    errorCode: 'GDOCS_PRIVATE',
    error: 'Không thể truy cập tài liệu Google Docs này.',
    recoveryHint:
      'Vui lòng bật chia sẻ "Anyone with the link" hoặc tải xuống tệp .docx rồi kéo vào chat.',
  }

  it('extracts payload from block.meta, JSON string block.content, and content array', () => {
    expect(
      extractTranslationPayload({
        meta: successPayload as unknown as Record<string, unknown>,
      }),
    ).toEqual(successPayload)
    expect(extractTranslationPayload({ content: JSON.stringify(successPayload) })).toEqual(
      successPayload,
    )
    expect(
      extractTranslationPayload({
        content: [{ type: 'text', text: JSON.stringify(errorPayload) }],
      }),
    ).toEqual(errorPayload)
  })

  it('renders loading, result (appliedRuleDocs + notesToVerify + download), on-demand export, and error phases', () => {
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
    expect(resultDocxHtml).toContain('Việt → Anh')
    expect(resultDocxHtml).toContain('NEWS')
    expect(resultDocxHtml).toContain('Guide dịch Việt – Anh cho AI (chuẩn VietnamPlus/TTXVN)')
    expect(resultDocxHtml).toContain('Cần biên tập viên kiểm chứng (NOTES TO VERIFY)')
    expect(resultDocxHtml).toContain('Kiểm chứng chức danh chính thức của lãnh đạo UBND tỉnh Quảng Ninh.')
    expect(resultDocxHtml).toContain('Tải xuống .docx')
    expect(resultDocxHtml).toContain('press-release-en.docx')
    expect(resultDocxHtml).toContain('sun conglomerate')

    const textResultPayload: TranslationResultPayload = {
      ...successPayload,
      sourceType: 'text',
      notesToVerify: [],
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
    expect(resultTextHtml).not.toContain('NOTES TO VERIFY')

    const errorHtml = renderToStaticMarkup(
      React.createElement(TranslationToolCard, {
        phase: 'result',
        toolName: TOOL_NAMES.TRANSLATE_URL,
        block: { content: JSON.stringify(errorPayload), isError: true },
      }),
    )
    expect(errorHtml).toContain('GDOCS_PRIVATE')
    expect(errorHtml).toContain('Anyone with the link')

    const importCardHtml = renderToStaticMarkup(
      React.createElement(TranslationToolCard, {
        phase: 'result',
        toolName: TOOL_NAMES.IMPORT_RULE,
        block: {
          content: JSON.stringify({
            ok: true,
            action: 'import',
            imported: [
              {
                status: 'imported',
                docId: 'doc-th',
                title: 'Vietnamese to Thai Guide',
                fileName: 'vi-th-guide.md',
                format: 'md',
                sourceLang: 'vi',
                targetLang: 'th',
                role: 'rule',
                enabled: true,
                sectionsCount: 2,
                tablesCount: 5,
                glossaryCount: 80,
                detectedModes: [],
              },
            ],
            updated: [],
            skipped: [{ fileName: 'SKILL.md', reason: 'Skipped' }],
            failed: [],
            warnings: [],
          }),
        },
      }),
    )
    expect(importCardHtml).toContain('data-gaip-tr-card="rule-import"')
    expect(importCardHtml).toContain('Vietnamese to Thai Guide')
    expect(importCardHtml).toContain('Việt → Thái')

    const manageListHtml = renderToStaticMarkup(
      React.createElement(TranslationToolCard, {
        phase: 'result',
        toolName: TOOL_NAMES.MANAGE_RULES,
        block: {
          content: JSON.stringify({
            ok: true,
            action: 'list',
            totalCount: 1,
            enabledCount: 1,
            docs: [SAMPLE_GUIDE_SUMMARY],
          }),
        },
      }),
    )
    expect(manageListHtml).toContain('data-gaip-tr-card="rule-manage"')
    expect(manageListHtml).toContain('1 tài liệu trong kho (1 đang bật)')
  })
})

describe('styles & brand audit', () => {
  it('includes leading clearance and dark/light tokens in scoped styles', () => {
    expect(TRANSLATION_CSS).toContain('--dsh-frame-leading-clearance')
    expect(TRANSLATION_CSS).toContain('body[data-ds-dark-theme]')
    expect(TRANSLATION_CSS).toContain('.gaip-tr-dropzone')
    expect(TRANSLATION_CSS).toContain('.gaip-tr-notes-box')
  })

  it('contains zero forbidden brand strings across locale/vi.json, locale/en.json, and src/client/**', () => {
    const rootDir = resolve(process.cwd())
    const viContent = readFileSync(resolve(rootDir, 'locale/vi.json'), 'utf8')
    const enContent = readFileSync(resolve(rootDir, 'locale/en.json'), 'utf8')

    for (const content of [viContent, enContent]) {
      expect(content).not.toMatch(/DeepSeek/i)
      expect(content).not.toMatch(/Harness/i)
      expect(content).not.toMatch(/\bDSH\b/)
      expect(content).toContain('GenAI Platform')
    }

    const clientFiles = collectFilesRecursive(resolve(rootDir, 'src/client'))
    expect(clientFiles.length).toBeGreaterThan(0)
    for (const filePath of clientFiles) {
      const content = readFileSync(filePath, 'utf8')
      expect(content, `Forbidden "DeepSeek" in ${filePath}`).not.toMatch(/DeepSeek/i)
      expect(content, `Forbidden "Harness" in ${filePath}`).not.toMatch(/Harness/i)
      expect(content, `Forbidden "DSH" in ${filePath}`).not.toMatch(/\bDSH\b/)
    }
  })
})
