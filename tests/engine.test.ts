import { describe, expect, it, vi } from 'vitest'
import type { AssembledRuleContext, LlmTextRunner } from '../src/types.ts'
import {
  buildTranslationSystemPrompt,
  createHostLlmRunner,
  extractNotesToVerify,
  isAbortError,
  postCheckTranslation,
  translatePlainText,
} from '../src/engine/index.ts'

const sampleRules: AssembledRuleContext = {
  sourceLang: 'vi',
  targetLang: 'en',
  targetLangName: 'English',
  requestedMode: 'NEWS',
  hasRuleDocs: true,
  appliedDocs: [
    {
      id: 'doc-vi-en-core',
      title: 'Sun Group VI-EN Editorial Rules',
      fileName: 'sun-group-vi-en.docx',
      role: 'rule',
      sourceLang: 'vi',
      targetLang: 'en',
      detectedModes: ['NEWS', 'TRAVEL'],
    },
  ],
  systemInstructions: [
    '# Sun Group VI-EN Editorial Rules',
    '- Use formal international hospitality tone.',
    '- Keep brand names verbatim.',
    '| Source | Target |',
    '| --- | --- |',
    '| Sun Group | Sun Group |',
    '| cáp treo | cable car |',
  ].join('\n'),
  matchedTerms: [
    {
      source: 'Sun Group',
      target: 'Sun Group',
      note: 'Brand name',
      sectionHeading: 'Brand Glossary',
      keepOriginal: true,
    },
    {
      source: 'cáp treo',
      target: 'cable car',
      sectionHeading: 'Hospitality Glossary',
      keepOriginal: false,
    },
    {
      source: 'Ba Na Hills',
      target: 'Ba Na Hills',
      sectionHeading: 'Destinations',
      keepOriginal: true,
    },
  ],
  avoidTerms: [
    {
      term: 'cheap',
      replacement: 'accessible',
      sectionHeading: 'Sensitive Tone',
    },
    {
      term: 'giá rẻ',
      replacement: 'ưu đãi',
      sectionHeading: 'Sensitive Tone',
    },
  ],
  expectsNotesToVerify: true,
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
  it('injects systemInstructions verbatim, emphasizes ACTIVE MODE, and adds NOTES TO VERIFY for text mode', () => {
    const prompt = buildTranslationSystemPrompt(sampleRules, 'text')
    expect(prompt).toContain('from vi into English (en)')
    expect(prompt).toContain('ACTIVE MODE: NEWS')
    expect(prompt).toContain(sampleRules.systemInstructions)
    expect(prompt).toContain('Output Format (Text Mode)')
    expect(prompt).toContain('---NOTES TO VERIFY---')
  })

  it('requests JSON object { translations, notesToVerify } and forbids polluting docx paragraphs when expectsNotesToVerify is true', () => {
    const prompt = buildTranslationSystemPrompt(
      { ...sampleRules, requestedMode: 'TRAVEL' },
      'docx_batch',
    )
    expect(prompt).toContain('ACTIVE MODE: TRAVEL')
    expect(prompt).toContain('DOCX Batch Mode')
    expect(prompt).toContain('{ "translations": ["...", ...], "notesToVerify": ["..."] }')
    expect(prompt).toContain('NEVER put `NOTES TO VERIFY`')
    expect(prompt).toContain('<g id="1">...</g>')
  })

  it('omits rule docs section and NOTES TO VERIFY instructions when disabled', () => {
    const minimalRules: AssembledRuleContext = {
      sourceLang: 'vi',
      targetLang: 'en',
      targetLangName: 'English',
      hasRuleDocs: false,
      appliedDocs: [],
      systemInstructions: 'Should not be injected when hasRuleDocs is false',
      matchedTerms: [],
      avoidTerms: [],
      expectsNotesToVerify: false,
    }

    const textPrompt = buildTranslationSystemPrompt(minimalRules, 'text')
    expect(textPrompt).not.toContain('ACTIVE MODE:')
    expect(textPrompt).not.toContain('Should not be injected')
    expect(textPrompt).not.toContain('---NOTES TO VERIFY---')

    const batchPrompt = buildTranslationSystemPrompt(minimalRules, 'docx_batch')
    expect(batchPrompt).toContain('JSON array of strings')
    expect(batchPrompt).not.toContain('"notesToVerify"')
  })
})

describe('extractNotesToVerify', () => {
  it('separates ---NOTES TO VERIFY--- block, cleans bullets, and deduplicates entries', () => {
    const raw = [
      'Sun Group launches a new cable car line.',
      '',
      '---NOTES TO VERIFY---',
      '- Verify official Guinness World Records title.',
      '* Check proper noun: Hon Thom Paradise Island.',
      '- Verify official Guinness World Records title.',
      '-   ',
      '1. Confirm 2026 visitor figure source.',
    ].join('\n')

    const { cleanText, notesToVerify } = extractNotesToVerify(raw)
    expect(cleanText).toBe('Sun Group launches a new cable car line.')
    expect(notesToVerify).toEqual([
      'Verify official Guinness World Records title.',
      'Check proper noun: Hon Thom Paradise Island.',
      'Confirm 2026 visitor figure source.',
    ])
  })

  it('handles trailing NOTES TO VERIFY: heading and outer markdown fences', () => {
    const raw = [
      '```markdown',
      'Sun World Ba Na Hills welcomes international visitors.',
      '---',
      '**NOTES TO VERIFY:**',
      '- Confirm exact elevation figure (1,487m).',
      '```',
    ].join('\n')

    const { cleanText, notesToVerify } = extractNotesToVerify(raw)
    expect(cleanText).toBe('Sun World Ba Na Hills welcomes international visitors.')
    expect(notesToVerify).toEqual(['Confirm exact elevation figure (1,487m).'])
  })

  it('returns clean text and empty notes array when no notes block is present', () => {
    const { cleanText, notesToVerify } = extractNotesToVerify(
      '  Sun Group introduces a new resort.  ',
    )
    expect(cleanText).toBe('Sun Group introduces a new resort.')
    expect(notesToVerify).toEqual([])
  })
})

describe('postCheckTranslation & translatePlainText', () => {
  it('passes when glossary terms are applied, keepOriginal preserved, and no avoidTerms exist', () => {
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

  it('flags avoidTerms with sectionHeading detail and missing keepOriginal terms', () => {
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
          detail: expect.stringContaining('Sensitive Tone'),
        }),
        expect.objectContaining({
          kind: 'do_not_use',
          term: 'giá rẻ',
          replacement: 'ưu đãi',
          count: 1,
          detail: expect.stringContaining('Sensitive Tone'),
        }),
        expect.objectContaining({
          kind: 'keep_original_missing',
          term: 'Sun Group',
          count: 1,
          detail: expect.stringContaining('Brand Glossary'),
        }),
      ]),
    )
    expect(result.matchedGlossaryTerms).toEqual(['Sun Group', 'cáp treo'])
    expect(result.appliedGlossaryCount).toBe(1)
  })

  it('supports CJK avoidTerms and avoids false positives on Latin substrings', () => {
    const cjkRules: AssembledRuleContext = {
      ...sampleRules,
      avoidTerms: [
        { term: 'hot', replacement: 'popular', sectionHeading: 'Style' },
        { term: '廉价', replacement: '实惠', sectionHeading: 'CJK Tone' },
      ],
      matchedTerms: [],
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

  it('translates plain text, extracts notesToVerify cleanly, and runs postCheck via translatePlainText', async () => {
    const mockLlm: LlmTextRunner = {
      generateText: vi.fn(
        async () =>
          [
            'Sun Group launches a new cable car.',
            '',
            '---NOTES TO VERIFY---',
            '- Verify launch date with PR team.',
          ].join('\n'),
      ),
    }

    const res = await translatePlainText(
      mockLlm,
      'Sun Group ra mắt tuyến cáp treo mới.',
      sampleRules,
    )

    expect(res.translatedText).toBe('Sun Group launches a new cable car.')
    expect(res.notesToVerify).toEqual(['Verify launch date with PR team.'])
    expect(res.postCheck.passed).toBe(true)
    expect(res.postCheck.appliedGlossaryCount).toBe(2)
  })
})
