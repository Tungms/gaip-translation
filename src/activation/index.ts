import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type {
  SkillCandidate,
  SkillDefinition,
  SkillProvider,
  SkillProviderControl,
} from '@deepseek-ai/dsh-skill'
import {
  TOOL_NAMES,
  type LanguageRuleSet,
  type RuleStore,
} from '../types.ts'

declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    'gaip-translation-reminder': {
      readonly kind: 'gaip-translation-reminder'
      readonly form: 'instructions'
    }
  }
}

export const TRANSLATION_SKILL_NAME = 'dich' as const
export const TRANSLATION_PROVIDER_NAME = 'gaip-translation' as const
const TRANSLATION_SKILL_RANK = 500
const REMINDER_TAG_PREFIX = '<system-reminder data-source="gaip-translation">'

export interface PreStepMessageLike {
  readonly id?: string
  readonly role?: string
  readonly content?: string | ReadonlyArray<{ readonly type?: string; readonly text?: string }>
  readonly source?: { readonly kind?: string }
}

export type PreStepDecisionLike =
  | { readonly kind: 'reject' }
  | {
      readonly kind: 'enter'
      readonly messages: PreStepMessageLike[]
      readonly startsRequestSeries?: true
    }

export interface PreStepPayloadLike {
  readonly agent?: {
    readonly session?: {
      readonly events?: ReadonlyArray<{
        readonly type?: string
        readonly turn?: number
        readonly name?: string
        readonly tool?: string
        readonly payload?: { readonly name?: string; readonly toolName?: string }
      }>
    }
  }
  readonly messages: PreStepMessageLike[]
  readonly turn?: number
  readonly step?: number
  readonly signal?: AbortSignal
}

export interface SkillsContextLike {
  readonly skills: {
    registerProvider(
      create: (control: SkillProviderControl) => SkillProvider,
    ): () => void
  }
}

export interface PreStepContextLike {
  on(
    event: 'agent/pre-step',
    listener: (
      payload: PreStepPayloadLike,
      next: () => Promise<PreStepDecisionLike>,
    ) => Promise<PreStepDecisionLike>,
  ): () => void
}

const SLASH_DICH_RE = /(?:^|\s)\/dich(?=$|[\s:,.;!?])/iu

const VI_TRANSLATION_INTENT_RE =
  /(?<![\p{L}\p{N}_])dịch(?:\s+(?:cho\s+(?:tôi|mình|em|anh|chị|bạn)|giúp|giùm|hộ|ngay|thử|đoạn|bài|câu|phần|cái\s+này|văn\s+bản|tài\s+liệu|file|tệp|link|đường\s+dẫn|trang|email|thư|thông\s+cáo|nội\s+dung|hợp\s+đồng|báo\s+cáo|sang|qua|ra\s+tiếng|tiếng|từ\s+tiếng)|\s*:)/iu

const EN_TRANSLATION_INTENT_RE =
  /(?<![\p{L}\p{N}_])(?:translate|translation\s+(?:of|into|to))(?![\p{L}\p{N}_])/iu

const EXPLICIT_VI_REQUEST_RE =
  /(?<![\p{L}\p{N}_])(?:hãy\s+dịch|nhờ\s+dịch|cần\s+dịch|muốn\s+dịch|biên\s+dịch|phiên\s+dịch)(?![\p{L}\p{N}_])/iu

/**
 * Detects natural Vietnamese/English translation requests while avoiding false positives
 * on unrelated Vietnamese compounds such as "dịch vụ", "giao dịch", "chiến dịch", "dịch bệnh".
 */
export function detectTranslationIntent(text: string): boolean {
  const normalized = text.normalize('NFC').trim()
  if (!normalized) return false

  return (
    SLASH_DICH_RE.test(normalized) ||
    VI_TRANSLATION_INTENT_RE.test(normalized) ||
    EN_TRANSLATION_INTENT_RE.test(normalized) ||
    EXPLICIT_VI_REQUEST_RE.test(normalized)
  )
}

function extractMessageText(message: PreStepMessageLike): string {
  if (typeof message.content === 'string') return message.content
  if (!Array.isArray(message.content)) return ''
  return message.content
    .map((part) => (part && typeof part.text === 'string' ? part.text : ''))
    .filter(Boolean)
    .join('\n')
}

function isUserAuthoredMessage(message: PreStepMessageLike): boolean {
  if (!message.source) return true
  return message.source.kind === 'user'
}

function hasReminderAlready(messages: readonly PreStepMessageLike[]): boolean {
  return messages.some((msg) => {
    if (msg.source?.kind === 'gaip-translation-reminder') return true
    return extractMessageText(msg).includes(REMINDER_TAG_PREFIX)
  })
}

const TRANSLATION_TOOL_SET = new Set<string>(Object.values(TOOL_NAMES))

function hasTranslationToolCallInCurrentTurn(
  payload: PreStepPayloadLike,
): boolean {
  const events = payload.agent?.session?.events
  if (!Array.isArray(events) || events.length === 0) return false
  const currentTurn = payload.turn

  for (let i = events.length - 1; i >= 0; i -= 1) {
    const ev = events[i]
    if (
      currentTurn !== undefined &&
      typeof ev.turn === 'number' &&
      ev.turn < currentTurn
    ) {
      break
    }
    const toolName =
      ev.name ?? ev.tool ?? ev.payload?.name ?? ev.payload?.toolName
    if (toolName && TRANSLATION_TOOL_SET.has(toolName)) {
      return true
    }
  }
  return false
}

function summarizeEnabledLanguages(languages: readonly LanguageRuleSet[]): string {
  const enabled = languages.filter((l) => l.enabled)
  if (enabled.length === 0) {
    return 'chưa có ngôn ngữ nào đang bật'
  }
  return enabled
    .map((l) => {
      const ctxPart =
        l.contexts.length > 0
          ? ` [ngữ cảnh: ${l.contexts.map((c) => c.id).join(', ')}]`
          : ''
      return `${l.langCode} (${l.displayName})${ctxPart}`
    })
    .join('; ')
}

function buildDynamicSkillDescription(languages: readonly LanguageRuleSet[]): string {
  const summary = summarizeEnabledLanguages(languages)
  return `Dịch thuật theo Kho quy tắc 2 tầng trên GenAI Platform (ngôn ngữ đang bật: ${summary}). Hỗ trợ văn bản copy-paste, đường dẫn web, Google Docs công khai và tệp .docx đính kèm giữ nguyên định dạng.`
}

function buildDynamicSkillContent(languages: readonly LanguageRuleSet[]): string {
  const enabled = languages.filter((l) => l.enabled)
  const langLines =
    enabled.length > 0
      ? enabled.map((l) => {
          const ctxList =
            l.contexts.length > 0
              ? l.contexts
                  .map(
                    (c) =>
                      `\`${c.id}\` (${c.name}${c.triggerKeywords.length > 0 ? ` — từ khóa: ${c.triggerKeywords.join(', ')}` : ''})`,
                  )
                  .join('; ')
              : 'không có hồ sơ ngữ cảnh phụ'
          return `- **${l.langCode}** (${l.displayName}): ${l.glossary.length} thuật ngữ Glossary, ${l.doNotUse.length} từ cấm. Ngữ cảnh Tầng 2: ${ctxList}.`
        })
      : ['- Hiện chưa có ngôn ngữ nào đang bật trong Kho quy tắc dịch (vẫn có thể dịch chuẩn chung).']

  return [
    '# Quy trình Dịch thuật theo Quy tắc trên GenAI Platform (`/dich`)',
    '',
    '## Ngôn ngữ đích & Hồ sơ ngữ cảnh đang bật',
    ...langLines,
    '',
    '## Quy trình bắt buộc theo loại đầu vào',
    `1. **Văn bản copy-paste / Markdown**: Gọi \`${TOOL_NAMES.TRANSLATE_TEXT}\` (truyền \`text\`, \`targetLang\`, \`contextId\` hoặc \`promptText\`). Nếu người dùng muốn tải file Word ngay, đặt \`exportDocx: true\`.`,
    `2. **Đường dẫn web công khai (http/https)**: Gọi \`${TOOL_NAMES.TRANSLATE_URL}\` (tự xử lý bài báo HTML, trang SPA và tự chuyển Google Docs công khai sang dịch \`.docx\` giữ nguyên định dạng).`,
    `3. **Google Docs công khai (Anyone with the link)**: Gọi \`${TOOL_NAMES.TRANSLATE_DOCX}\` với \`googleDocsUrl\` (hoặc \`${TOOL_NAMES.TRANSLATE_URL}\`) để dịch in-place \`.docx\` giữ nguyên bảng biểu, header/footer và kiểu chữ.`,
    `4. **Tệp \`.docx\` đính kèm trong cuộc chat**: Gọi \`${TOOL_NAMES.TRANSLATE_DOCX}\` với \`filePath\` (đường dẫn tệp trên Host) để dịch trực tiếp OOXML và trả nút tải xuống \`.docx\`.`,
    `5. **Xuất \`.docx\` từ văn bản đã dịch**: Gọi \`${TOOL_NAMES.EXPORT_DOCX}\` khi người dùng yêu cầu đóng gói bản dịch thành tệp Word.`,
    `6. **Tra cứu quy tắc trước khi dịch thủ công**: Gọi \`${TOOL_NAMES.GET_RULES}\` để đọc hướng dẫn văn phong, Glossary và từ cấm 2 tầng.`,
    '',
    '## Lưu ý trình bày kết quả',
    '- Luôn báo rõ ngôn ngữ đích, hồ sơ ngữ cảnh đã áp dụng (nếu có) và cảnh báo hậu kiểm (từ cấm / thuật ngữ giữ nguyên) nếu phát hiện.',
    '- Với đầu vào `.docx` hoặc Google Docs, thẻ kết quả sẽ hiển thị nút **Tải xuống `.docx`** ngay trong cuộc chat.',
  ].join('\n')
}

function buildPreStepReminderText(languages: readonly LanguageRuleSet[]): string {
  const summary = summarizeEnabledLanguages(languages)
  return [
    REMINDER_TAG_PREFIX,
    'Người dùng vừa yêu cầu dịch thuật. Bắt buộc sử dụng bộ công cụ dịch của plugin `@sungroup/gaip-translation` để tuân thủ Kho quy tắc 2 tầng và hậu kiểm:',
    `- Copy-paste văn bản: \`${TOOL_NAMES.TRANSLATE_TEXT}\``,
    `- Đường dẫn web hoặc Google Docs công khai: \`${TOOL_NAMES.TRANSLATE_URL}\``,
    `- Tệp \`.docx\` đính kèm hoặc Google Docs: \`${TOOL_NAMES.TRANSLATE_DOCX}\``,
    `- Tra cứu quy tắc: \`${TOOL_NAMES.GET_RULES}\` | Xuất Word: \`${TOOL_NAMES.EXPORT_DOCX}\``,
    `Ngôn ngữ đang bật trong Kho quy tắc: ${summary}.`,
    '</system-reminder>',
  ].join('\n')
}

/**
 * Registers the dynamic `dich` skill provider on `ctx.skills` and automatically
 * invalidates the skill catalog whenever `ruleStore` changes.
 */
export function registerTranslationSkillProvider(
  ctx: SkillsContextLike,
  ruleStore: RuleStore,
): () => void {
  let unsubscribeRuleChange: (() => void) | null = null

  const disposeProvider = ctx.skills.registerProvider((control) => {
    unsubscribeRuleChange = ruleStore.onChange(() => {
      control.invalidate()
    })

    const onAbort = () => {
      if (unsubscribeRuleChange) {
        unsubscribeRuleChange()
        unsubscribeRuleChange = null
      }
    }
    control.signal.addEventListener('abort', onAbort, { once: true })

    const buildCandidate = (languages: LanguageRuleSet[]): SkillCandidate => ({
      name: TRANSLATION_SKILL_NAME,
      description: buildDynamicSkillDescription(languages),
      whenToUse:
        'Sử dụng khi người dùng yêu cầu dịch văn bản, link web, Google Docs công khai hoặc tệp .docx đính kèm theo quy tắc dịch của tổ chức, hoặc gõ lệnh /dich.',
      invocation: {
        modelInvocable: true,
        userInvocable: true,
      },
      source: 'bundled',
      provider: TRANSLATION_PROVIDER_NAME,
      rank: TRANSLATION_SKILL_RANK,
      locator: TRANSLATION_SKILL_NAME,
    })

    return {
      name: TRANSLATION_PROVIDER_NAME,
      async list() {
        const languages = await ruleStore.listLanguages()
        return [buildCandidate(languages)]
      },
      async get(candidate): Promise<SkillDefinition | undefined> {
        if (candidate.name !== TRANSLATION_SKILL_NAME) return undefined
        const languages = await ruleStore.listLanguages()
        const fresh = buildCandidate(languages)
        return {
          name: fresh.name,
          description: fresh.description,
          whenToUse: fresh.whenToUse,
          invocation: fresh.invocation,
          source: fresh.source,
          provider: fresh.provider,
          content: buildDynamicSkillContent(languages),
        }
      },
    }
  })

  return () => {
    if (unsubscribeRuleChange) {
      unsubscribeRuleChange()
      unsubscribeRuleChange = null
    }
    disposeProvider()
  }
}

/**
 * Registers the lightweight `agent/pre-step` waterfall hook that injects a short
 * `<system-reminder>` ONLY when the latest user message expresses translation intent
 * and no `translation_*` tool has run in the current turn yet.
 * Works across all presets (`minimal`, `standard`, `ptc`, `genai`).
 */
export function registerTranslationPreStepHook(
  ctx: PreStepContextLike,
  ruleStore: RuleStore,
): () => void {
  return ctx.on('agent/pre-step', async (payload, next) => {
    const decision = await next()
    if (decision.kind === 'reject') return decision

    if (hasReminderAlready(decision.messages)) {
      return decision
    }
    if (hasTranslationToolCallInCurrentTurn(payload)) {
      return decision
    }

    const userMessages = payload.messages.filter(isUserAuthoredMessage)
    const latestUser = userMessages[userMessages.length - 1]
    if (!latestUser) return decision

    const text = extractMessageText(latestUser)
    if (!detectTranslationIntent(text)) {
      return decision
    }

    payload.signal?.throwIfAborted()
    const languages = await ruleStore.listLanguages()
    payload.signal?.throwIfAborted()

    const reminder = createUserMessage({
      content: [{ type: 'text', text: buildPreStepReminderText(languages) }],
      source: {
        kind: 'gaip-translation-reminder',
        form: 'instructions',
      },
    })

    return {
      ...decision,
      messages: [...decision.messages, reminder],
    }
  })
}
