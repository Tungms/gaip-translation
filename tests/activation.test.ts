import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SkillProvider, SkillProviderControl } from '@deepseek-ai/dsh-skill'
import {
  detectTranslationIntent,
  registerTranslationPreStepHook,
  registerTranslationSkillProvider,
  TRANSLATION_SKILL_NAME,
  type PreStepDecisionLike,
  type PreStepPayloadLike,
} from '../src/activation/index.ts'
import { parseTextRuleDocument } from '../src/rules/index.ts'
import { HybridRuleDocStore } from '../src/storage/index.ts'
import { TOOL_NAMES } from '../src/types.ts'

describe('detectTranslationIntent', () => {
  it('matches natural Vietnamese, English, and /dich translation requests', () => {
    const positives = [
      'dịch cho tôi đoạn này sang tiếng Anh',
      'Dịch giúp mình bài viết này',
      'dịch giùm tài liệu đính kèm',
      'dịch hộ em file .docx này',
      'Dịch đoạn văn bản dưới đây sang tiếng Nhật',
      'Dịch link https://example.com/news sang tiếng Anh',
      'Dịch sang tiếng Hàn giúp tôi',
      'Hãy dịch thông cáo báo chí này',
      '/dich sang tiếng Anh: Sun Group ra mắt dự án mới',
      'Please translate this press release into English',
      'Need a translation of this document into Japanese',
    ]
    for (const sample of positives) {
      expect(detectTranslationIntent(sample), `Expected match for: "${sample}"`).toBe(true)
    }
  })

  it('does NOT false-positive on ordinary Vietnamese compounds or normal chat', () => {
    const negatives = [
      'Chất lượng dịch vụ khách hàng của Sun World rất tốt',
      'Thống kê giao dịch bất động sản quý 4',
      'Kế hoạch chiến dịch truyền thông Tết 2027',
      'Tình hình dịch bệnh tại khu vực đã ổn định',
      'Quy trình dịch chuyển nhân sự nội bộ',
      'Tóm tắt báo cáo tài chính quý 3 giúp tôi',
      'Viết email cảm ơn đối tác bằng tiếng Việt',
      '   ',
    ]
    for (const sample of negatives) {
      expect(detectTranslationIntent(sample), `Expected NO match for: "${sample}"`).toBe(false)
    }
  })
})

describe('Dynamic Skill Provider & agent/pre-step Hook v0.2.0', () => {
  let tmpDir: string
  let ruleStore: HybridRuleDocStore

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'gaip-tr-act-'))
    ruleStore = new HybridRuleDocStore({
      config: { storageMode: 'local' },
      filePath: path.join(tmpDir, 'rule-docs.json'),
    })
    await ruleStore.init()

    const initialDoc = parseTextRuleDocument(
      '# Guide dịch Việt – Anh\n\nHỗ trợ MODE: NEWS và MODE: TRAVEL.',
      {
        id: 'doc-vi-en',
        fileName: 'Guide_VI_EN.docx',
        title: 'Guide dịch Việt – Anh',
        sourceLang: 'vi',
        targetLang: 'en',
        role: 'rule',
        actorEmail: 'editor@sungroup.com.vn',
      },
    )
    await ruleStore.upsertDoc(initialDoc)
  })

  afterEach(async () => {
    await ruleStore.close()
    await fs.rm(tmpDir, { recursive: true, force: true })
  })

  it('registers dynamic "dich" skill listing enabled rule docs & modes and invalidates on RuleDocStore changes', async () => {
    const invalidate = vi.fn()
    const abortCtrl = new AbortController()
    let capturedProvider: SkillProvider | undefined

    const dispose = registerTranslationSkillProvider(
      {
        skills: {
          registerProvider(create) {
            const control: SkillProviderControl = {
              signal: abortCtrl.signal,
              invalidate,
            }
            capturedProvider = create(control)
            return () => {
              abortCtrl.abort()
            }
          },
        },
      },
      ruleStore,
    )

    expect(capturedProvider).toBeDefined()
    const listed = await capturedProvider!.list({})
    const candidates = 'candidates' in listed ? listed.candidates : listed
    expect(candidates).toHaveLength(1)
    expect(candidates[0].name).toBe(TRANSLATION_SKILL_NAME)
    expect(candidates[0].invocation.modelInvocable).toBe(true)
    expect(candidates[0].invocation.userInvocable).toBe(true)
    expect(candidates[0].description).toContain('Guide dịch Việt – Anh')
    expect(candidates[0].description).toContain('NEWS')
    expect(candidates[0].description).toContain('TRAVEL')

    const def = await capturedProvider!.get(candidates[0], {})
    expect(def?.content).toContain('Guide_VI_EN.docx')
    expect(def?.content).toContain(TOOL_NAMES.TRANSLATE_TEXT)
    expect(def?.content).toContain(TOOL_NAMES.TRANSLATE_DOCX)
    expect(def?.content).toContain(TOOL_NAMES.TRANSLATE_URL)

    // Mutating RuleDocStore triggers control.invalidate()
    const koDoc = parseTextRuleDocument(
      '# Guide dịch Việt – Hàn\n\nChế độ PR chính thức.',
      {
        id: 'doc-vi-ko',
        fileName: 'Guide_VI_KO.md',
        title: 'Guide dịch Việt – Hàn',
        sourceLang: 'vi',
        targetLang: 'ko',
        role: 'rule',
        actorEmail: 'editor@sungroup.com.vn',
      },
    )
    await ruleStore.upsertDoc(koDoc)
    expect(invalidate).toHaveBeenCalledTimes(1)

    const updatedList = await capturedProvider!.list({})
    const updatedCandidates =
      'candidates' in updatedList ? updatedList.candidates : updatedList
    expect(updatedCandidates[0].description).toContain('Guide dịch Việt – Hàn')

    // Dispose unsubscribes onChange listener
    dispose()
    await ruleStore.deleteDoc('doc-vi-ko')
    expect(invalidate).toHaveBeenCalledTimes(1)
  })

  it('agent/pre-step injects reminder only for translation intent and never loops after tool call', async () => {
    let listener:
      | ((
          payload: PreStepPayloadLike,
          next: () => Promise<PreStepDecisionLike>,
        ) => Promise<PreStepDecisionLike>)
      | undefined

    const dispose = registerTranslationPreStepHook(
      {
        on(_event, fn) {
          listener = fn
          return () => {
            listener = undefined
          }
        },
      },
      ruleStore,
    )

    expect(listener).toBeDefined()

    // 1. Normal chat -> untouched
    const normalMsg = {
      id: 'm1',
      role: 'user',
      content: [{ type: 'text', text: 'Báo cáo chất lượng dịch vụ Sun World' }],
      source: { kind: 'user' },
    }
    const normalRes = await listener!(
      { messages: [normalMsg], turn: 1, step: 1 },
      async () => ({ kind: 'enter', messages: [normalMsg] }),
    )
    expect(normalRes.kind).toBe('enter')
    if (normalRes.kind === 'enter') {
      expect(normalRes.messages).toHaveLength(1)
    }

    // 2. Translation intent -> appends <system-reminder> listing enabled docs
    const trMsg = {
      id: 'm2',
      role: 'user',
      content: [{ type: 'text', text: 'Dịch cho tôi đoạn này sang tiếng Anh' }],
      source: { kind: 'user' },
    }
    const trRes = await listener!(
      { messages: [trMsg], turn: 2, step: 1 },
      async () => ({ kind: 'enter', messages: [trMsg] }),
    )
    expect(trRes.kind).toBe('enter')
    if (trRes.kind === 'enter') {
      expect(trRes.messages).toHaveLength(2)
      const reminderText = JSON.stringify(trRes.messages[1].content)
      expect(reminderText).toContain('system-reminder')
      expect(reminderText).toContain('Guide dịch Việt – Anh')
      expect(reminderText).toContain(TOOL_NAMES.TRANSLATE_TEXT)
      expect(reminderText).toContain('downloadUrl')
      expect(reminderText).toContain('downloadId')
    }

    // 3. Same turn after a translation_* tool was already called -> no duplicate injection
    const afterToolRes = await listener!(
      {
        agent: {
          session: {
            events: [
              { type: 'tool/call', turn: 2, name: TOOL_NAMES.TRANSLATE_TEXT },
            ],
          },
        },
        messages: [trMsg],
        turn: 2,
        step: 2,
      },
      async () => ({ kind: 'enter', messages: [trMsg] }),
    )
    expect(afterToolRes.kind).toBe('enter')
    if (afterToolRes.kind === 'enter') {
      expect(afterToolRes.messages).toHaveLength(1)
    }

    // 4. Reject decision from downstream waterfall -> propagated untouched
    const rejectRes = await listener!(
      { messages: [trMsg], turn: 3, step: 1 },
      async () => ({ kind: 'reject' }),
    )
    expect(rejectRes.kind).toBe('reject')

    dispose()
    expect(listener).toBeUndefined()
  })
})
