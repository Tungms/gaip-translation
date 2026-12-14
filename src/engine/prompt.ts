import type { EffectiveRules, LlmTextRunner, PostCheckResult } from '../types.ts'
import { createAbortError } from './llm.ts'
import { postCheckTranslation } from './post-check.ts'

export type TranslationPromptMode = 'text' | 'docx_batch'

/**
 * Build a deterministic, rule-aware translation system prompt from two-tier `EffectiveRules`.
 */
export function buildTranslationSystemPrompt(
  rules: EffectiveRules,
  mode: TranslationPromptMode,
): string {
  const sections: string[] = []

  const contextSuffix = rules.contextName ? ` (Context profile: ${rules.contextName})` : ''
  sections.push(
    [
      `You are a professional enterprise translator for Sun Group.`,
      `Translate the user's input accurately and naturally into ${rules.displayName} (${rules.langCode})${contextSuffix}.`,
      `Preserve original meaning, factual accuracy, numbers, dates, URLs, emails, and proper formatting.`,
    ].join('\n'),
  )

  if (rules.styleGuidelines.length > 0) {
    sections.push(
      [
        '## Style & Tone Guidelines',
        ...rules.styleGuidelines.map((line) => `- ${line}`),
      ].join('\n'),
    )
  }

  if (rules.formattingRules.length > 0) {
    sections.push(
      [
        '## Formatting Rules',
        ...rules.formattingRules.map((line) => `- ${line}`),
      ].join('\n'),
    )
  }

  if (rules.glossary.length > 0) {
    const glossaryLines = rules.glossary.map((entry) => {
      const cs = entry.caseSensitive ? ' [case-sensitive]' : ''
      const note = entry.note ? ` — Note: ${entry.note}` : ''
      if (entry.keepOriginal) {
        return `- "${entry.source}" => KEEP ORIGINAL VERBATIM (GIỮ NGUYÊN KHÔNG DỊCH)${cs}${note}`
      }
      return `- "${entry.source}" => "${entry.target}"${cs}${note}`
    })
    sections.push(
      [
        '## Mandatory Glossary',
        'Strictly follow every term mapping below. Terms marked KEEP ORIGINAL VERBATIM must remain untranslated exactly as written:',
        ...glossaryLines,
      ].join('\n'),
    )
  }

  if (rules.doNotUse.length > 0) {
    const forbiddenLines = rules.doNotUse.map((entry) => {
      const replacement = entry.replacement ? ` (use "${entry.replacement}" instead)` : ''
      const note = entry.note ? ` — ${entry.note}` : ''
      return `- NEVER use "${entry.term}"${replacement}${note}`
    })
    sections.push(
      [
        '## Forbidden Terms (Do Not Use)',
        'Do NOT include any of the following terms in your translation:',
        ...forbiddenLines,
      ].join('\n'),
    )
  }

  if (rules.examples.length > 0) {
    const exampleLines = rules.examples.map((ex, idx) => {
      const note = ex.note ? ` (${ex.note})` : ''
      return `${idx + 1}.${note}\n   Source: ${ex.source}\n   Target: ${ex.target}`
    })
    sections.push(['## Reference Examples', ...exampleLines].join('\n'))
  }

  if (mode === 'docx_batch') {
    sections.push(
      [
        '## Output Format (DOCX Batch Mode — STRICT)',
        '- You will receive a JSON payload containing optional `contextBefore` (read-only previous paragraphs for continuity; DO NOT translate or include them in output) and `paragraphs` (an array of strings to translate).',
        '- Return ONLY a valid JSON array of strings (`string[]`) with the EXACT same length and order as `paragraphs`.',
        '- Do NOT wrap the JSON in markdown fences or add any explanation before or after the JSON array.',
        '- INLINE STYLE TAGS: Some paragraphs contain XML-like inline style spans `<g id="1">...</g><g id="2">...</g>`.',
        '  * Translate the full sentence naturally so grammar flows well in the target language.',
        '  * Preserve EVERY `<g id="k">...</g>` tag with its exact numeric `id` attribute around the corresponding translated text span.',
        '  * Do NOT invent new `<g>` tags, do NOT drop existing `<g>` ids, and do NOT nest `<g>` tags inside each other.',
      ].join('\n'),
    )
  } else {
    sections.push(
      [
        '## Output Format (Text Mode)',
        '- Return ONLY the translated text.',
        '- Preserve headings, paragraphs, bullet/numbered lists, and Markdown tables if present in the source.',
        '- Do NOT add commentary, greetings, or explanations.',
      ].join('\n'),
    )
  }

  return sections.join('\n\n')
}

/**
 * Translate plain text or Markdown using the given `LlmTextRunner` and run
 * deterministic post-translation compliance checks.
 */
export async function translatePlainText(
  llm: LlmTextRunner,
  text: string,
  rules: EffectiveRules,
  signal?: AbortSignal,
): Promise<{ translatedText: string; postCheck: PostCheckResult }> {
  if (signal?.aborted) {
    throw createAbortError()
  }

  if (!text.trim()) {
    return {
      translatedText: text,
      postCheck: postCheckTranslation(text, text, rules),
    }
  }

  const system = buildTranslationSystemPrompt(rules, 'text')
  const raw = await llm.generateText({
    system,
    prompt: text,
    temperature: 0.2,
    signal,
  })

  if (signal?.aborted) {
    throw createAbortError()
  }

  const translatedText = raw.trim()
  const postCheck = postCheckTranslation(text, translatedText, rules)

  return { translatedText, postCheck }
}
