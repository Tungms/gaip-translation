import { describe, expect, it, vi } from 'vitest'
import type { EffectiveRules, LlmTextRunner } from '../src/types.ts'
import {
  buildTranslationSystemPrompt,
  createHostLlmRunner,
  isAbortError,
  postCheckTranslation,
  translatePlainText,
} from '../src/engine/index.ts'

const sampleRules: EffectiveRules = {
  langCode: 'en',
  displayName: 'English',
  hasRuleSet: true,
  contextId: 'pr',
  contextName: 'Báo chí / PR',
  styleGuidelines: ['Use formal international hospitality tone.', 'Keep sentences concise.'],
  formattingRules: ['Use US English spelling.', 'Keep dates in Month DD, YYYY format.'],
  glossary: [
    {
      id: 'g1',
      source: 'Sun Group',
      target: 'Sun Group',
      keepOriginal: true,
      caseSensitive: true,
      note: 'Brand name',
    },
    {
      id: 'g2',
      source: 'cáp treo',
      target: 'cable car',
      keepOriginal: false,
      caseSensitive: false,
    },
    {
      id: 'g3',
      source: 'Ba Na Hills',
      target: 'Ba Na Hills',
      keepOriginal: true,
      caseSensitive: false,
    },
  ],
  doNotUse: [
    {
      id: 'd1',
      term: 'cheap',
      replacement: 'accessible',
      note: 'Avoid low-value connotation',
    },
    {
      id: 'd2',
      term: 'giá rẻ',
      replacement: 'ưu đãi',
    },
  ],
  examples: [
    {
      id: 'e1',
      source: 'Sun Group khánh thành tuyến cáp treo mới.',
      target: 'Sun Group inaugurates a new cable car line.',
    },
  ],
}

describe('createHostLlmRunner', () => {
  it('streams text-delta chunks using lazy ctx.get lookup and currentSelection', async () => {
    const streamSpy = vi.fn(async function* () {
      yield { type: 'block-start' }
      yield { type: 'text-delta', text: 'Hello ' }
      yield { type: 'text-delta', text: 'Sun Group!' }
      yield { type: 'finish', reason: { kind: 'stop' } }
    })

    const ctx = {
      get(name: string) {
        if (name === 'llm') return { stream: streamSpy }
        if (name === 'agentDefaultModel') {
          return {
            currentSelection: () => ({
              provider: 'deepseek',
              model: 'deepseek-chat',
            }),
          }
        }
        return undefined
      },
    }

    const runner = createHostLlmRunner(ctx)
    const result = await runner.generateText({
      system: 'Translate to English',
      prompt: 'Xin chào Sun Group!',
      temperature: 0.2,
    })

    expect(result).toBe('Hello Sun Group!')
    expect(streamSpy).toHaveBeenCalledTimes(1)
    expect(streamSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: 'deepseek',
        model: 'deepseek-chat',
        system: 'Translate to English',
        temperature: 0.2,
        messages: [
          {
            role: 'user',
            content: [{ type: 'text', text: 'Xin chào Sun Group!' }],
          },
        ],
      }),
    )
  })

  it('throws AbortError when signal is already aborted or stream finishes with aborted', async () => {
    const controller = new AbortController()
    controller.abort()

    const runner = createHostLlmRunner({
      llm: {
        stream: async function* () {
          yield { type: 'text-delta', text: 'should not run' }
        },
      },
      agentDefaultModel: {
        currentSelection: () => ({ provider: 'p', model: 'm' }),
      },
    })

    await expect(
      runner.generateText({ system: 's', prompt: 'p', signal: controller.signal }),
    ).rejects.toSatisfy((err: unknown) => isAbortError(err))

    const abortedStreamRunner = createHostLlmRunner({
      llm: {
        stream: async function* () {
          yield { type: 'text-delta', text: 'partial' }
          yield {
            type: 'finish',
            reason: { kind: 'aborted', failure: { message: 'Cancelled by user' } },
          }
        },
      },
      agentDefaultModel: {
        currentSelection: () => ({ provider: 'p', model: 'm' }),
      },
    })

    await expect(
      abortedStreamRunner.generateText({ system: 's', prompt: 'p' }),
    ).rejects.toSatisfy((err: unknown) => isAbortError(err))
  })

  it('throws descriptive error when stream finishes with error', async () => {
    const runner = createHostLlmRunner({
      llm: {
        stream: async function* () {
          yield {
            type: 'finish',
            reason: {
              kind: 'error',
              failure: { code: 'RATE_LIMIT', message: 'Too many requests' },
            },
          }
        },
      },
      agentDefaultModel: {
        currentSelection: () => ({ provider: 'p', model: 'm' }),
      },
    })

    await expect(runner.generateText({ system: 's', prompt: 'p' })).rejects.toThrow(
      '[RATE_LIMIT] Too many requests',
    )
  })
})

describe('buildTranslationSystemPrompt', () => {
  it('renders all rule sections and distinguishes keepOriginal vs target in glossary', () => {
    const prompt = buildTranslationSystemPrompt(sampleRules, 'text')
    expect(prompt).toContain('English (en)')
    expect(prompt).toContain('Báo chí / PR')
    expect(prompt).toContain('Use formal international hospitality tone.')
    expect(prompt).toContain('Use US English spelling.')
    expect(prompt).toContain('"Sun Group" => KEEP ORIGINAL VERBATIM')
    expect(prompt).toContain('"cáp treo" => "cable car"')
    expect(prompt).toContain('NEVER use "cheap" (use "accessible" instead)')
    expect(prompt).toContain('Sun Group inaugurates a new cable car line.')
    expect(prompt).toContain('Output Format (Text Mode)')
  })

  it('includes strict JSON array and <g id="k"> instructions in docx_batch mode', () => {
    const prompt = buildTranslationSystemPrompt(sampleRules, 'docx_batch')
    expect(prompt).toContain('DOCX Batch Mode')
    expect(prompt).toContain('JSON array of strings')
    expect(prompt).toContain('<g id="1">...</g>')
  })
})

describe('postCheckTranslation & translatePlainText', () => {
  it('passes when glossary terms are applied, keepOriginal preserved, and no forbidden terms exist', () => {
    const result = postCheckTranslation(
      'Sun Group giới thiệu tuyến cáp treo hiện đại.',
      'Sun Group introduces a modern cable car line.',
      sampleRules,
    )

    expect(result.passed).toBe(true)
    expect(result.issues).toHaveLength(0)
    expect(result.matchedGlossaryTerms).toEqual(['Sun Group', 'cáp treo'])
    expect(result.appliedGlossaryCount).toBe(2)
  })

  it('flags doNotUse terms and missing keepOriginal terms', () => {
    const result = postCheckTranslation(
      'Sun Group mang đến dịch vụ cáp treo hàng đầu.',
      'Tập đoàn Mặt Trời offers cheap cable car tickets at giá rẻ.',
      sampleRules,
    )

    expect(result.passed).toBe(false)
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'do_not_use',
          term: 'cheap',
          replacement: 'accessible',
          count: 1,
        }),
        expect.objectContaining({
          kind: 'do_not_use',
          term: 'giá rẻ',
          replacement: 'ưu đãi',
          count: 1,
        }),
        expect.objectContaining({
          kind: 'keep_original_missing',
          term: 'Sun Group',
          count: 1,
        }),
      ]),
    )
    expect(result.matchedGlossaryTerms).toEqual(['Sun Group', 'cáp treo'])
    expect(result.appliedGlossaryCount).toBe(1)
  })

  it('supports CJK forbidden terms and avoids false positives on Latin substrings', () => {
    const cjkRules: EffectiveRules = {
      ...sampleRules,
      doNotUse: [
        { id: 'c1', term: 'hot', replacement: 'popular' },
        { id: 'c2', term: '廉价', replacement: '实惠' },
      ],
      glossary: [],
    }

    const clean = postCheckTranslation('Khách sạn', 'The hotel is wonderful.', cjkRules)
    expect(clean.passed).toBe(true)

    const flagged = postCheckTranslation('Dịch vụ', '这是非常廉价的选择。', cjkRules)
    expect(flagged.passed).toBe(false)
    expect(flagged.issues[0]).toMatchObject({
      kind: 'do_not_use',
      term: '廉价',
      replacement: '实惠',
      count: 1,
    })
  })

  it('translates plain text and returns postCheck via translatePlainText', async () => {
    const mockLlm: LlmTextRunner = {
      generateText: vi.fn(async () => '  Sun Group launches a new cable car.  '),
    }

    const res = await translatePlainText(
      mockLlm,
      'Sun Group ra mắt tuyến cáp treo mới.',
      sampleRules,
    )

    expect(res.translatedText).toBe('Sun Group launches a new cable car.')
    expect(res.postCheck.passed).toBe(true)
    expect(res.postCheck.appliedGlossaryCount).toBe(2)
  })
})
