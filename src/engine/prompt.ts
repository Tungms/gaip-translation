import type { AssembledRuleContext, LlmTextRunner, PostCheckResult } from '../types.ts'
import { createAbortError } from './llm.ts'
import { postCheckTranslation } from './post-check.ts'

export type TranslationPromptMode = 'text' | 'docx_batch'

/**
 * Build a deterministic, rule-aware translation system prompt from `AssembledRuleContext`.
 */
export function buildTranslationSystemPrompt(
  rules: AssembledRuleContext,
  mode: TranslationPromptMode,
): string {
  const sections: string[] = []

  const introLines = [
    `You are a professional enterprise translator for Sun Group.`,
    `Translate the user's input accurately and naturally from ${rules.sourceLang} into ${rules.targetLangName} (${rules.targetLang}).`,
    `Preserve original meaning, factual accuracy, numbers, dates, URLs, emails, and proper formatting.`,
  ]

  const requestedMode = rules.requestedMode?.trim()
  if (requestedMode) {
    introLines.push(
      `ACTIVE MODE: ${requestedMode}`,
      `Strictly follow all tone, structure, and editorial rules defined for ACTIVE MODE: ${requestedMode}.`,
    )
  }

  sections.push(introLines.join('\n'))

  if (rules.hasRuleDocs && rules.systemInstructions.trim()) {
    sections.push(
      [
        '## Highest-Priority Translation Rules & Glossary',
        'The following rule documents and matched terminology are authoritative and take highest priority over any default translation habits:',
        '',
        rules.systemInstructions,
      ].join('\n'),
    )
  }

  if (mode === 'docx_batch') {
    const batchLines = [
      '## Output Format (DOCX Batch Mode — STRICT)',
      '- You will receive a JSON payload containing optional `contextBefore` (read-only previous paragraphs for continuity; DO NOT translate or include them in output) and `paragraphs` (an array of strings to translate).',
    ]

    if (rules.expectsNotesToVerify) {
      batchLines.push(
        '- Return ONLY a valid JSON object with the exact shape `{ "translations": ["...", ...], "notesToVerify": ["..."] }`.',
        '- `translations` MUST be a JSON array of strings with the EXACT same length and order as `paragraphs`.',
        '- `notesToVerify` MUST be a JSON array of concise verification notes (facts, proper nouns not in Glossary, uncertified records/statistics, or place names needing verification per the rule documents); return `[]` if there is nothing to verify.',
        '- NEVER put `NOTES TO VERIFY` or any editorial notes inside any element of `translations` (the `.docx` paragraph text must remain 100% clean).',
      )
    } else {
      batchLines.push(
        '- Return ONLY a valid JSON array of strings (`string[]`) with the EXACT same length and order as `paragraphs`.',
      )
    }

    batchLines.push(
      '- Do NOT wrap the JSON in markdown fences or add any explanation before or after the JSON.',
      '- INLINE STYLE TAGS: Some paragraphs contain XML-like inline style spans `<g id="1">...</g><g id="2">...</g>`.',
      '  * Translate the full sentence naturally so grammar flows well in the target language.',
      '  * Preserve EVERY `<g id="k">...</g>` tag with its exact numeric `id` attribute around the corresponding translated text span.',
      '  * Do NOT invent new `<g>` tags, do NOT drop existing `<g>` ids, and do NOT nest `<g>` tags inside each other.',
    )

    sections.push(batchLines.join('\n'))
  } else {
    const textLines = [
      '## Output Format (Text Mode)',
      '- Return ONLY the translated text.',
      '- Preserve headings, paragraphs, bullet/numbered lists, and Markdown tables if present in the source.',
      '- Do NOT add commentary, greetings, or explanations.',
    ]

    if (rules.expectsNotesToVerify) {
      textLines.push(
        '- NOTES TO VERIFY: After the clean translated text, ONLY IF there are facts or proper nouns not in the Glossary, statistics/records missing certifying organizations, or place names requiring verification per the rule documents, append a final block in this EXACT format:',
        '  ---NOTES TO VERIFY---',
        '  - <ghi chú 1>',
        '  - <ghi chú 2>',
        '- If there are no points to verify, do NOT print the `---NOTES TO VERIFY---` block at all.',
      )
    }

    sections.push(textLines.join('\n'))
  }

  return sections.join('\n\n')
}

function unwrapOuterCodeFence(text: string): string {
  const trimmed = text.trim()
  const fenceMatch = trimmed.match(/^```(?:[a-zA-Z0-9_-]+)?\r?\n([\s\S]*?)\r?\n```$/)
  if (fenceMatch) {
    return fenceMatch[1].trim()
  }
  return trimmed
}

function cleanNotesBlock(rawNotes: string): string[] {
  const unwrapped = unwrapOuterCodeFence(rawNotes)
  const lines = unwrapped.replace(/\r\n/g, '\n').split('\n')
  const notes: string[] = []
  const seen = new Set<string>()

  for (const rawLine of lines) {
    const trimmed = rawLine.trim()
    if (!trimmed) continue
    if (/^```/.test(trimmed)) continue
    if (/^[-*_]{3,}$/.test(trimmed)) continue

    const cleaned = trimmed
      .replace(/^(?:[-*•–—]+|\d+[.)])(?:\s+|$)/, '')
      .trim()

    if (!cleaned) continue
    if (seen.has(cleaned)) continue
    seen.add(cleaned)
    notes.push(cleaned)
  }

  return notes
}

const NOTES_HEADER_RE =
  /(?:^|\n)[ \t]*(?:---+[ \t]*NOTES[ \t]+TO[ \t]+VERIFY[ \t]*---+|\*{0,2}#{0,6}[ \t]*NOTES[ \t]+TO[ \t]+VERIFY[ \t]*:?[ \t]*\*{0,2}[ \t]*:?)[ \t]*(?:\n|$)/gi

const INLINE_NOTES_HEADER_RE =
  /(?:^|\n)[ \t]*(?:\*{0,2}#{0,6}[ \t]*NOTES[ \t]+TO[ \t]+VERIFY[ \t]*:[ \t]*\*{0,2}|\*{0,2}#{0,6}[ \t]*NOTES[ \t]+TO[ \t]+VERIFY\*{0,2}[ \t]*:)[ \t]+(.+)$/i

/**
 * Extract an optional trailing `---NOTES TO VERIFY---` (or `NOTES TO VERIFY:`) block
 * from raw LLM text output, stripping stray markdown fences and normalizing/deduplicating notes.
 */
export function extractNotesToVerify(rawOutput: string): {
  cleanText: string
  notesToVerify: string[]
} {
  const normalized = unwrapOuterCodeFence(rawOutput.replace(/\r\n/g, '\n'))
  if (!normalized) {
    return { cleanText: '', notesToVerify: [] }
  }

  // Find the last standalone NOTES TO VERIFY header
  NOTES_HEADER_RE.lastIndex = 0
  let lastMatch: RegExpExecArray | null = null
  let match: RegExpExecArray | null = NOTES_HEADER_RE.exec(normalized)
  while (match !== null) {
    lastMatch = match
    match = NOTES_HEADER_RE.exec(normalized)
  }

  if (lastMatch) {
    const before = normalized.slice(0, lastMatch.index)
    const after = normalized.slice(lastMatch.index + lastMatch[0].length)
    const cleanText = unwrapOuterCodeFence(
      before.replace(/(?:\n[ \t]*[-*_]{3,}[ \t]*)+$/g, '').trim(),
    )
    const notesToVerify = cleanNotesBlock(after)
    return { cleanText, notesToVerify }
  }

  // Support single-line trailing `NOTES TO VERIFY: <note>`
  const inlineMatch = normalized.match(INLINE_NOTES_HEADER_RE)
  if (inlineMatch && inlineMatch.index !== undefined) {
    const before = normalized.slice(0, inlineMatch.index)
    const cleanText = unwrapOuterCodeFence(
      before.replace(/(?:\n[ \t]*[-*_]{3,}[ \t]*)+$/g, '').trim(),
    )
    const notesToVerify = cleanNotesBlock(inlineMatch[1])
    return { cleanText, notesToVerify }
  }

  return {
    cleanText: normalized,
    notesToVerify: [],
  }
}

/**
 * Translate plain text or Markdown using the given `LlmTextRunner`, extract any
 * `NOTES TO VERIFY` items, and run deterministic post-translation compliance checks.
 */
export async function translatePlainText(
  llm: LlmTextRunner,
  text: string,
  rules: AssembledRuleContext,
  signal?: AbortSignal,
): Promise<{
  translatedText: string
  notesToVerify: string[]
  postCheck: PostCheckResult
}> {
  if (signal?.aborted) {
    throw createAbortError()
  }

  if (!text.trim()) {
    return {
      translatedText: text,
      notesToVerify: [],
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

  const { cleanText, notesToVerify } = extractNotesToVerify(raw)
  const postCheck = postCheckTranslation(text, cleanText, rules)

  return {
    translatedText: cleanText,
    notesToVerify,
    postCheck,
  }
}
