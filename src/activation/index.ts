import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type {
  SkillCandidate,
  SkillDefinition,
  SkillProvider,
  SkillProviderControl,
} from '@deepseek-ai/dsh-skill'
import {
  TOOL_NAMES,
  type RuleDocStore,
  type RuleDocument,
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
export const TRANSLATION_SYSTEM_PROMPT_SECTION = 'gaip-translation:guidance' as const
const TRANSLATION_SKILL_RANK = 500
const TRANSLATION_PROMPT_SECTION_ORDER = 5100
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

export interface SystemPromptContextLike {
  readonly systemPrompt: {
    section(section: {
      readonly name: string
      readonly order: number
      readonly text: string
      readonly interpolate?: boolean
    }): () => void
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

const RULE_STORE_DIRECT_RE =
  /(?<![\p{L}\p{N}_])(?:kho\s+quy\s+tắc(?:\s+dịch)?|translation\s+rule\s+store|translation_import_rule|translation_manage_rules)(?![\p{L}\p{N}_])/iu

const VI_RULE_STORE_ACTION_RE =
  /(?<![\p{L}\p{N}_])(?:thêm|nạp|nhập|cập\s+nhật|tải\s+lên|bổ\s+sung|upload|import|liệt\s+kê|xem|bật|tắt|xóa|xoá|sửa|đổi|quản\s+lý).{0,60}(?:quy\s+tắc\s+dịch|tài\s+liệu\s+quy\s+tắc|bộ\s+quy\s+tắc|bảng\s+thuật\s+ngữ|glossary(?:\s+dịch)?)(?![\p{L}\p{N}_])/iu

const EN_RULE_STORE_ACTION_RE =
  /(?<![\p{L}\p{N}_])(?:add|import|upload|ingest|update|list|toggle|enable|disable|delete|remove|manage).{0,50}(?:translation\s+rules?|rule\s+docs?|translation\s+glossary|glossary\s+rules?)(?![\p{L}\p{N}_])/iu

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

/**
 * Detects requests to import, list, toggle, update, or remove documents in
 * Kho quy tắc dịch (Translation Rule Store) via chat.
 */
export function detectRuleStoreIntent(text: string): boolean {
  const normalized = text.normalize('NFC').trim()
  if (!normalized) return false

  return (
    RULE_STORE_DIRECT_RE.test(normalized) ||
    VI_RULE_STORE_ACTION_RE.test(normalized) ||
    EN_RULE_STORE_ACTION_RE.test(normalized)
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

function formatRuleDocBrief(doc: RuleDocument): string {
  const pair = `${doc.sourceLang}→${doc.targetLang}`
  const modesPart =
    doc.detectedModes.length > 0
      ? ` [chế độ: ${doc.detectedModes.join(', ')}]`
      : ''
  const roleLabel = doc.role === 'reference' ? 'tham chiếu' : 'quy tắc'
  return `${doc.title} (${pair}, ${roleLabel}${modesPart})`
}

function summarizeEnabledRuleDocs(docs: readonly RuleDocument[]): string {
  const enabled = docs.filter((d) => d.enabled)
  if (enabled.length === 0) {
    return 'chưa có tài liệu quy tắc nào đang bật'
  }
  return enabled.map(formatRuleDocBrief).join('; ')
}

function buildDynamicSkillDescription(docs: readonly RuleDocument[]): string {
  const summary = summarizeEnabledRuleDocs(docs)
  return `Dịch thuật và quản lý Kho quy tắc dịch trên GenAI Platform (tài liệu đang bật: ${summary}). Hỗ trợ dịch văn bản, link web, Google Docs công khai, tệp .docx giữ định dạng & hình ảnh, và nạp/quản lý tài liệu quy tắc (.docx/.md/.txt/.xlsx/.zip/thư mục/Google Docs) ngay qua chat.`
}

function buildDynamicSkillContent(docs: readonly RuleDocument[]): string {
  const enabled = docs.filter((d) => d.enabled)
  const docLines =
    enabled.length > 0
      ? enabled.map((doc) => {
          const modesText =
            doc.detectedModes.length > 0
              ? ` | Chế độ nhận diện: ${doc.detectedModes.map((m) => `\`${m}\``).join(', ')}`
              : ''
          const roleText = doc.role === 'reference' ? 'Tài liệu tham chiếu' : 'Tài liệu quy tắc'
          return `- **${doc.title}** (\`${doc.fileName}\`) — ${roleText} \`${doc.sourceLang} → ${doc.targetLang}\` (${doc.sectionsCount} mục, ${doc.tablesCount} bảng, ${doc.indexedTerms.length} thuật ngữ${modesText}).`
        })
      : ['- Hiện chưa có tài liệu quy tắc nào đang bật trong Kho quy tắc dịch (vẫn có thể dịch chuẩn chung hoặc nạp quy tắc ngay qua chat).']

  return [
    '# Quy trình Dịch thuật & Quản lý Kho quy tắc dịch trên GenAI Platform (`/dich`)',
    '',
    '## Tài liệu quy tắc đang bật trong Kho quy tắc dịch',
    ...docLines,
    '',
    '## Ngôn ngữ hỗ trợ',
    '- Hỗ trợ đầy đủ: `en`, `vi`, `zh`, `zh-hans` (Trung – Giản thể), `zh-hant` (Trung – Phồn thể), `ko`, `ja`, `ru`, `fr`, `th` (Thái), `hi` (Hindi), `ar` (Ả Rập) và `all` (Tất cả ngôn ngữ / Dùng chung).',
    '- `zh-hans` và `zh-hant` được tách biệt hoàn toàn; các tài liệu `all` tự động áp dụng cho mọi ngôn ngữ đích với độ ưu tiên thấp hơn tài liệu chuyên biệt từng ngôn ngữ.',
    '',
    '## Quy trình bắt buộc theo loại yêu cầu',
    `1. **Nạp tài liệu quy tắc / bảng thuật ngữ vào Kho quy tắc dịch qua chat**: Khi người dùng đính kèm tệp (\`.docx\`, \`.md\`, \`.txt\`, \`.xlsx\`, \`.zip\`), đưa đường dẫn thư mục, dán link Google Docs công khai hoặc dán nội dung Markdown và yêu cầu thêm/cập nhật vào Kho quy tắc dịch, **BẮT BUỘC** gọi ngay \`${TOOL_NAMES.IMPORT_RULE}\`. **KHÔNG BAO GIỜ** nói không thể nạp qua chat và **KHÔNG** chỉ lưu rời rạc ra thư mục workspace.`,
    `2. **Quản lý Kho quy tắc dịch qua chat**: Gọi \`${TOOL_NAMES.MANAGE_RULES}\` với \`action\` là \`list\`, \`toggle\`, \`update\` hoặc \`delete\` để xem, bật/tắt, đổi cặp ngôn ngữ/vai trò hoặc xóa tài liệu.`,
    `3. **Văn bản copy-paste / Markdown**: Gọi \`${TOOL_NAMES.TRANSLATE_TEXT}\` (truyền \`text\`, \`targetLang\`, và tùy chọn \`sourceLang\`, \`mode\` như \`NEWS\`/\`TRAVEL\`). Nếu người dùng muốn tải file Word ngay, đặt \`exportDocx: true\`.`,
    `4. **Đường dẫn web công khai (http/https)**: Gọi \`${TOOL_NAMES.TRANSLATE_URL}\` (tự xử lý bài báo HTML, trang SPA và tự chuyển Google Docs công khai sang dịch \`.docx\` giữ nguyên định dạng).`,
    `5. **Google Docs công khai (Anyone with the link)**: Gọi \`${TOOL_NAMES.TRANSLATE_DOCX}\` với \`googleDocsUrl\` (hoặc \`${TOOL_NAMES.TRANSLATE_URL}\`) để dịch in-place \`.docx\` giữ nguyên bảng biểu, hình ảnh, header/footer và kiểu chữ.`,
    `6. **Tệp \`.docx\` đính kèm trong cuộc chat**: Gọi \`${TOOL_NAMES.TRANSLATE_DOCX}\` với \`filePath\` (đường dẫn tệp trên Host) để dịch trực tiếp OOXML và trả nút tải xuống \`.docx\`.`,
    `7. **Xuất \`.docx\` từ văn bản đã dịch**: Gọi \`${TOOL_NAMES.EXPORT_DOCX}\` khi người dùng yêu cầu đóng gói bản dịch thành tệp Word.`,
    `8. **Tra cứu quy tắc trước khi dịch thủ công**: Gọi \`${TOOL_NAMES.GET_RULES}\` để đọc danh sách tài liệu quy tắc đang bật, chế độ viết và hướng dẫn đã lắp ghép.`,
    '',
    '## Lưu ý trình bày kết quả',
    '- Luôn báo rõ cặp ngôn ngữ, chế độ dịch (nếu có), tên các tài liệu quy tắc đã áp dụng, cảnh báo hậu kiểm và danh sách `NOTES TO VERIFY` (nếu có).',
    '- Khi kết quả dịch có `downloadUrl` và `downloadFileName`, **BẮT BUỘC** đặt ngay 1 liên kết tải tệp rõ ràng `[Tải xuống <downloadFileName>](<downloadUrl>)` ở đầu câu trả lời và nhắc người dùng có thể bấm nút **Tải xuống `.docx`** nổi ngay bên dưới tin nhắn. **TUYỆT ĐỐI KHÔNG** chỉ in mã UUID `downloadId` trần.',
  ].join('\n')
}

function buildPreStepReminderText(
  docs: readonly RuleDocument[],
  opts: { isTranslation: boolean; isRuleStore: boolean },
): string {
  const summary = summarizeEnabledRuleDocs(docs)
  const lines: string[] = [REMINDER_TAG_PREFIX]

  if (opts.isRuleStore) {
    lines.push(
      'Người dùng đang yêu cầu nạp hoặc quản lý tài liệu trong **Kho quy tắc dịch** của plugin `@sungroup/gaip-translation`:',
      `- Nạp tệp đính kèm (\`.docx\`, \`.md\`, \`.txt\`, \`.xlsx\`, \`.zip\`), thư mục, Google Docs công khai hoặc Markdown dán trực tiếp: GỌI TRỰC TIẾP \`${TOOL_NAMES.IMPORT_RULE}\` (tự động nhận diện ngôn ngữ \`en, vi, zh, zh-hans, zh-hant, ko, ja, ru, fr, th, hi, ar, all\` và vai trò).`,
      `- Xem danh sách / bật-tắt / sửa ngôn ngữ-vai trò / xóa tài liệu trong kho: GỌI TRỰC TIẾP \`${TOOL_NAMES.MANAGE_RULES}\` (\`list | toggle | update | delete\`).`,
      '- TUYỆT ĐỐI KHÔNG bảo người dùng là không thể nạp qua chat, và KHÔNG chỉ lưu tệp quy tắc vào thư mục workspace thay vì gọi `translation_import_rule`.',
    )
  }

  if (opts.isTranslation) {
    lines.push(
      'Người dùng vừa yêu cầu dịch thuật. Bắt buộc sử dụng bộ công cụ dịch của plugin `@sungroup/gaip-translation` để tuân thủ Kho tài liệu quy tắc, Glossary và hậu kiểm:',
      `- Copy-paste văn bản: \`${TOOL_NAMES.TRANSLATE_TEXT}\``,
      `- Đường dẫn web hoặc Google Docs công khai: \`${TOOL_NAMES.TRANSLATE_URL}\``,
      `- Tệp \`.docx\` đính kèm hoặc Google Docs: \`${TOOL_NAMES.TRANSLATE_DOCX}\``,
      `- Tra cứu quy tắc: \`${TOOL_NAMES.GET_RULES}\` | Xuất Word: \`${TOOL_NAMES.EXPORT_DOCX}\``,
      '- Khi kết quả dịch có `downloadUrl` và `downloadFileName`, BẮT BUỘC đặt ngay liên kết `[Tải xuống <downloadFileName>](<downloadUrl>)` ở đầu câu trả lời (KHÔNG chỉ in mã UUID `downloadId` trần).',
    )
  }

  lines.push(`Tài liệu quy tắc đang bật: ${summary}.`, '</system-reminder>')
  return lines.join('\n')
}

export const TRANSLATION_SYSTEM_PROMPT_TEXT = [
  '## Kho quy tắc dịch & Công cụ Dịch thuật (`@sungroup/gaip-translation`)',
  `- Khi người dùng đính kèm tài liệu quy tắc/bảng thuật ngữ (\`.docx\`, \`.md\`, \`.txt\`, \`.xlsx\`, \`.zip\`), truyền đường dẫn thư mục, dán link Google Docs công khai hoặc dán Markdown và yêu cầu thêm/cập nhật vào **Kho quy tắc dịch**, hãy gọi trực tiếp công cụ \`${TOOL_NAMES.IMPORT_RULE}\` (KHÔNG từ chối và KHÔNG chỉ lưu tệp rời vào workspace).`,
  `- Để liệt kê, bật/tắt, đổi cặp ngôn ngữ/vai trò hoặc xóa tài liệu trong **Kho quy tắc dịch**, gọi \`${TOOL_NAMES.MANAGE_RULES}\` (\`list\`, \`toggle\`, \`update\`, \`delete\`).`,
  `- Hỗ trợ ngôn ngữ: \`en\`, \`vi\`, \`zh\`, \`zh-hans\` (Trung Giản thể), \`zh-hant\` (Trung Phồn thể), \`ko\`, \`ja\`, \`ru\`, \`fr\`, \`th\` (Thái), \`hi\` (Hindi), \`ar\` (Ả Rập) và \`all\` (dùng chung mọi ngôn ngữ).`,
].join('\n')

/**
 * Registers a concise static prompt section on `ctx.systemPrompt` so the model
 * always knows it can import and manage translation rules directly via chat tools.
 */
export function registerTranslationSystemPrompt(
  ctx: SystemPromptContextLike,
): () => void {
  return ctx.systemPrompt.section({
    name: TRANSLATION_SYSTEM_PROMPT_SECTION,
    order: TRANSLATION_PROMPT_SECTION_ORDER,
    text: TRANSLATION_SYSTEM_PROMPT_TEXT,
    interpolate: false,
  })
}

/**
 * Registers the dynamic `dich` skill provider on `ctx.skills` and automatically
 * invalidates the skill catalog whenever `ruleStore` changes.
 */
export function registerTranslationSkillProvider(
  ctx: SkillsContextLike,
  ruleStore: RuleDocStore,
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

    const buildCandidate = (docs: RuleDocument[]): SkillCandidate => ({
      name: TRANSLATION_SKILL_NAME,
      description: buildDynamicSkillDescription(docs),
      whenToUse:
        'Sử dụng khi người dùng yêu cầu dịch văn bản, link web, Google Docs công khai hoặc tệp .docx đính kèm theo Kho quy tắc dịch, gõ lệnh /dich, hoặc yêu cầu nạp/cập nhật/quản lý tệp quy tắc (.docx, .md, .txt, .xlsx, .zip) trong Kho quy tắc dịch.',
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
        const docs = await ruleStore.listDocs({ enabledOnly: true })
        return [buildCandidate(docs)]
      },
      async get(candidate): Promise<SkillDefinition | undefined> {
        if (candidate.name !== TRANSLATION_SKILL_NAME) return undefined
        const docs = await ruleStore.listDocs({ enabledOnly: true })
        const fresh = buildCandidate(docs)
        return {
          name: fresh.name,
          description: fresh.description,
          whenToUse: fresh.whenToUse,
          invocation: fresh.invocation,
          source: fresh.source,
          provider: fresh.provider,
          content: buildDynamicSkillContent(docs),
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
 * `<system-reminder>` ONLY when the latest user message expresses translation or
 * rule-store management intent and no `translation_*` tool has run in the current turn yet.
 * Works across all presets (`minimal`, `standard`, `ptc`, `genai`).
 */
export function registerTranslationPreStepHook(
  ctx: PreStepContextLike,
  ruleStore: RuleDocStore,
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
    const isTranslation = detectTranslationIntent(text)
    const isRuleStore = detectRuleStoreIntent(text)
    if (!isTranslation && !isRuleStore) {
      return decision
    }

    payload.signal?.throwIfAborted()
    const docs = await ruleStore.listDocs({ enabledOnly: true })
    payload.signal?.throwIfAborted()

    const reminder = createUserMessage({
      content: [
        {
          type: 'text',
          text: buildPreStepReminderText(docs, { isTranslation, isRuleStore }),
        },
      ],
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
