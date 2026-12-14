import fs from 'node:fs/promises'
import path from 'node:path'
import { defineTool, type ToolDefinition } from '@deepseek-ai/dsh-tools'
import {
  buildDocxFromMarkdown,
  DocxError,
  suggestDocxFileName,
  translateDocxBuffer,
} from '../docx/index.ts'
import { isAbortError, translatePlainText } from '../engine/index.ts'
import {
  DEFAULT_MAX_BYTES,
  fetchPublicGoogleDocAsDocx,
  IngestError,
  ingestWebUrl,
  isGoogleDocsUrl,
  type DnsLookupFn,
} from '../ingest/index.ts'
import { resolveEffectiveRules } from '../rules/index.ts'
import {
  TOOL_NAMES,
  type LlmTextRunner,
  type PostCheckResult,
  type RuleStore,
  type TempDocxStore,
  type TranslationResultPayload,
} from '../types.ts'

export interface ToolsContextLike {
  readonly tools: {
    register(tool: ToolDefinition): () => void
  }
}

export interface TranslationToolsDeps {
  ruleStore: RuleStore
  tempStore: TempDocxStore
  llm: LlmTextRunner
  fetchImpl?: typeof fetch
  lookup?: DnsLookupFn
  chromiumPath?: string
}

const EMPTY_POST_CHECK: PostCheckResult = {
  passed: true,
  appliedGlossaryCount: 0,
  matchedGlossaryTerms: [],
  issues: [],
}

type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue }

/** Converts a typed plain result object into a strict JSON record for `defineTool` output validation. */
function toJsonRecord(value: object): Record<string, JsonValue> {
  return JSON.parse(JSON.stringify(value)) as Record<string, JsonValue>
}

function toErrorPayload(err: unknown): TranslationResultPayload {
  if (err instanceof IngestError) {
    return {
      ok: false,
      errorCode: err.code,
      error: err.message,
      ...(err.recoveryHint ? { recoveryHint: err.recoveryHint } : {}),
    }
  }
  if (err instanceof DocxError) {
    return {
      ok: false,
      errorCode: err.code,
      error: err.message,
      ...(err.recoveryHint ? { recoveryHint: err.recoveryHint } : {}),
    }
  }
  if (isAbortError(err)) {
    return {
      ok: false,
      errorCode: 'ABORTED',
      error: 'Yêu cầu dịch đã bị hủy giữa chừng.',
    }
  }
  const nodeErr = err as NodeJS.ErrnoException | undefined
  if (nodeErr?.code === 'ENOENT') {
    return {
      ok: false,
      errorCode: 'FILE_NOT_FOUND',
      error: 'Không tìm thấy tệp .docx tại đường dẫn được cung cấp.',
      recoveryHint:
        'Hãy kiểm tra lại đường dẫn tệp hoặc kéo thả lại tệp .docx trực tiếp vào khung chat.',
    }
  }
  return {
    ok: false,
    errorCode: 'TRANSLATION_FAILED',
    error: err instanceof Error ? err.message : String(err),
  }
}

function buildNoRuleSetNotice(langCode: string): string {
  return `Ngôn ngữ "${langCode}" chưa có bộ quy tắc đang bật trong Kho quy tắc; hệ thống áp dụng chế độ dịch chuẩn chung.`
}

async function runGoogleDocsDocxFlow(
  deps: TranslationToolsDeps,
  opts: {
    googleDocsUrl: string
    targetLang: string
    contextId?: string
    promptText?: string
    signal?: AbortSignal
  },
): Promise<TranslationResultPayload> {
  try {
    const fetched = await fetchPublicGoogleDocAsDocx(opts.googleDocsUrl, {
      signal: opts.signal,
      fetchImpl: deps.fetchImpl,
      lookup: deps.lookup,
    })

    const languages = await deps.ruleStore.listLanguages()
    const rules = resolveEffectiveRules(languages, opts.targetLang, {
      contextId: opts.contextId,
      promptText: opts.promptText,
    })

    const translated = await translateDocxBuffer(
      fetched.buffer,
      rules,
      deps.llm,
      { signal: opts.signal },
    )

    const suggestedName = suggestDocxFileName(fetched.fileName, rules.langCode)
    const saved = await deps.tempStore.save(translated.outputBuffer, suggestedName)

    return {
      ok: true,
      sourceType: 'gdocs',
      targetLang: rules.langCode,
      targetLangName: rules.displayName,
      ...(rules.contextId ? { contextId: rules.contextId } : {}),
      ...(rules.contextName ? { contextName: rules.contextName } : {}),
      hasRuleSet: rules.hasRuleSet,
      translatedText: translated.translatedPreview,
      sourceName: fetched.fileName,
      downloadId: saved.id,
      downloadFileName: saved.fileName,
      paragraphCount: translated.paragraphCount,
      postCheck: translated.postCheck,
      ...(!rules.hasRuleSet ? { notice: buildNoRuleSetNotice(rules.langCode) } : {}),
    }
  } catch (err) {
    return toErrorPayload(err)
  }
}

/**
 * Builds the 5 global Host tool definitions for `@sungroup/gaip-translation`.
 */
export function createTranslationTools(deps: TranslationToolsDeps): ToolDefinition[] {
  const { ruleStore, tempStore, llm } = deps

  const getRulesTool = defineTool({
    name: TOOL_NAMES.GET_RULES,
    environment: 'independent',
    isConcurrencySafe: () => true,
    description:
      'Tra cứu bộ quy tắc dịch 2 tầng (Ngôn ngữ mặc định + Hồ sơ ngữ cảnh) đang bật trong Kho quy tắc dịch của GenAI Platform, bao gồm hướng dẫn văn phong, quy tắc định dạng, Glossary bắt buộc, danh sách từ cấm và ví dụ chuẩn.',
    parameters: {
      targetLang: {
        type: 'string',
        required: true,
        description: 'Mã hoặc tên ngôn ngữ đích (vd: "en", "vi", "Tiếng Anh", "zh", "ko", "ja").',
      },
      contextId: {
        type: 'string',
        description: 'Mã hoặc tên hồ sơ ngữ cảnh Tầng 2 nếu đã xác định (vd: "pr", "legal", "social").',
      },
      promptText: {
        type: 'string',
        description: 'Câu yêu cầu gốc của người dùng để tự khớp từ khóa kích hoạt hồ sơ ngữ cảnh.',
      },
    },
    output: {
      schema: { type: 'object', additionalProperties: true, properties: {} },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
      presentationMeta: (_args, value) => value,
    },
    async execute(args) {
      const languages = await ruleStore.listLanguages()
      const rules = resolveEffectiveRules(languages, args.targetLang, {
        contextId: args.contextId,
        promptText: args.promptText,
      })
      const availableLanguages = languages
        .filter((l) => l.enabled)
        .map((l) => ({
          langCode: l.langCode,
          displayName: l.displayName,
          contexts: l.contexts.map((c) => ({
            id: c.id,
            name: c.name,
            triggerKeywords: c.triggerKeywords,
          })),
        }))

      return toJsonRecord({
        ok: true,
        rules,
        availableLanguages,
      })
    },
    presentCall(args) {
      return {
        card: 'generic',
        title: `Tra cứu quy tắc dịch (${args.targetLang})`,
        kind: 'read',
        rawInput: args.targetLang,
      }
    },
  })

  const translateTextTool = defineTool({
    name: TOOL_NAMES.TRANSLATE_TEXT,
    environment: 'independent',
    isConcurrencySafe: () => true,
    description:
      'Dịch văn bản copy-paste hoặc Markdown theo đúng Kho quy tắc 2 tầng (Glossary, văn phong, từ cấm) và chạy hậu kiểm tự động. Hỗ trợ tùy chọn xuất luôn tệp .docx tải xuống.',
    parameters: {
      text: {
        type: 'string',
        required: true,
        description: 'Nội dung văn bản hoặc Markdown cần dịch.',
      },
      targetLang: {
        type: 'string',
        required: true,
        description: 'Mã hoặc tên ngôn ngữ đích (vd: "en", "vi", "ja").',
      },
      contextId: {
        type: 'string',
        description: 'Hồ sơ ngữ cảnh Tầng 2 (tùy chọn, vd: "pr", "legal").',
      },
      promptText: {
        type: 'string',
        description: 'Lời nhắn yêu cầu gốc của người dùng để tự động nhận diện ngữ cảnh nếu chưa truyền contextId.',
      },
      exportDocx: {
        type: 'boolean',
        description: 'Nếu true, tạo luôn tệp .docx tải xuống từ bản dịch.',
      },
      title: {
        type: 'string',
        description: 'Tiêu đề tài liệu khi xuất .docx (tùy chọn).',
      },
    },
    output: {
      schema: { type: 'object', additionalProperties: true, properties: {} },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
      presentationMeta: (_args, value) => value,
    },
    async execute(args, exec) {
      const payload = await (async (): Promise<TranslationResultPayload> => {
        try {
          const languages = await ruleStore.listLanguages()
          const rules = resolveEffectiveRules(languages, args.targetLang, {
            contextId: args.contextId,
            promptText: args.promptText,
            sourceText: args.text,
          })

          const { translatedText, postCheck } = await translatePlainText(
            llm,
            args.text,
            rules,
            exec.signal,
          )

          let downloadId: string | undefined
          let downloadFileName: string | undefined

          if (args.exportDocx) {
            const docxBuffer = await buildDocxFromMarkdown({
              title: args.title,
              contentMarkdown: translatedText,
              targetLang: rules.langCode,
            })
            const suggested = suggestDocxFileName(args.title, rules.langCode)
            const saved = await tempStore.save(docxBuffer, suggested)
            downloadId = saved.id
            downloadFileName = saved.fileName
          }

          return {
            ok: true,
            sourceType: 'text',
            targetLang: rules.langCode,
            targetLangName: rules.displayName,
            ...(rules.contextId ? { contextId: rules.contextId } : {}),
            ...(rules.contextName ? { contextName: rules.contextName } : {}),
            hasRuleSet: rules.hasRuleSet,
            translatedText,
            translatedMarkdown: translatedText,
            ...(args.title ? { title: args.title } : {}),
            ...(downloadId ? { downloadId } : {}),
            ...(downloadFileName ? { downloadFileName } : {}),
            postCheck,
            ...(!rules.hasRuleSet ? { notice: buildNoRuleSetNotice(rules.langCode) } : {}),
          }
        } catch (err) {
          return toErrorPayload(err)
        }
      })()
      return toJsonRecord(payload)
    },
    presentCall(args) {
      return {
        card: 'generic',
        title: `Dịch văn bản sang ${args.targetLang}`,
        kind: 'other',
        rawInput: args.targetLang,
      }
    },
  })

  const translateUrlTool = defineTool({
    name: TOOL_NAMES.TRANSLATE_URL,
    environment: 'independent',
    isConcurrencySafe: () => true,
    description:
      'Đọc và dịch nội dung từ đường dẫn web công khai (tự động hỗ trợ trang SPA) hoặc đường dẫn Google Docs công khai. Nếu là Google Docs, tự động tải .docx và dịch giữ nguyên định dạng OOXML.',
    parameters: {
      url: {
        type: 'string',
        required: true,
        description: 'Đường dẫn http/https công khai (trang web hoặc Google Docs).',
      },
      targetLang: {
        type: 'string',
        required: true,
        description: 'Mã hoặc tên ngôn ngữ đích (vd: "en", "vi").',
      },
      contextId: {
        type: 'string',
        description: 'Hồ sơ ngữ cảnh Tầng 2 (tùy chọn).',
      },
      promptText: {
        type: 'string',
        description: 'Câu yêu cầu gốc của người dùng để tự động khớp hồ sơ ngữ cảnh.',
      },
      exportDocx: {
        type: 'boolean',
        description: 'Nếu true (với trang web thường), xuất luôn tệp .docx tải xuống.',
      },
    },
    output: {
      schema: { type: 'object', additionalProperties: true, properties: {} },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
      presentationMeta: (_args, value) => value,
    },
    async execute(args, exec) {
      if (isGoogleDocsUrl(args.url)) {
        return toJsonRecord(
          await runGoogleDocsDocxFlow(deps, {
            googleDocsUrl: args.url,
            targetLang: args.targetLang,
            contextId: args.contextId,
            promptText: args.promptText,
            signal: exec.signal,
          }),
        )
      }

      const payload = await (async (): Promise<TranslationResultPayload> => {
        try {
          const ingested = await ingestWebUrl(args.url, {
            signal: exec.signal,
            fetchImpl: deps.fetchImpl,
            lookup: deps.lookup,
            chromiumPath: deps.chromiumPath,
          })

          const languages = await ruleStore.listLanguages()
          const rules = resolveEffectiveRules(languages, args.targetLang, {
            contextId: args.contextId,
            promptText: args.promptText,
            sourceText: ingested.markdown,
          })

          const { translatedText, postCheck } = await translatePlainText(
            llm,
            ingested.markdown,
            rules,
            exec.signal,
          )

          let downloadId: string | undefined
          let downloadFileName: string | undefined

          if (args.exportDocx) {
            const docxBuffer = await buildDocxFromMarkdown({
              title: ingested.title,
              contentMarkdown: translatedText,
              targetLang: rules.langCode,
            })
            const suggested = suggestDocxFileName(ingested.title, rules.langCode)
            const saved = await tempStore.save(docxBuffer, suggested)
            downloadId = saved.id
            downloadFileName = saved.fileName
          }

          return {
            ok: true,
            sourceType: 'url',
            targetLang: rules.langCode,
            targetLangName: rules.displayName,
            ...(rules.contextId ? { contextId: rules.contextId } : {}),
            ...(rules.contextName ? { contextName: rules.contextName } : {}),
            hasRuleSet: rules.hasRuleSet,
            translatedText,
            translatedMarkdown: translatedText,
            title: ingested.title,
            sourceName: ingested.url,
            ...(downloadId ? { downloadId } : {}),
            ...(downloadFileName ? { downloadFileName } : {}),
            postCheck,
            ...(!rules.hasRuleSet ? { notice: buildNoRuleSetNotice(rules.langCode) } : {}),
          }
        } catch (err) {
          return toErrorPayload(err)
        }
      })()
      return toJsonRecord(payload)
    },
    presentCall(args) {
      return {
        card: 'generic',
        title: `Dịch nội dung từ liên kết (${args.targetLang})`,
        kind: 'fetch',
        rawInput: args.url,
      }
    },
  })

  const translateDocxTool = defineTool({
    name: TOOL_NAMES.TRANSLATE_DOCX,
    environment: 'independent',
    isConcurrencySafe: () => true,
    description:
      'Dịch trực tiếp tệp Microsoft Word (.docx) đính kèm trên Host hoặc tài liệu Google Docs công khai theo Kho quy tắc 2 tầng, giữ nguyên bảng biểu, header/footer, hình ảnh và định dạng chữ (in đậm/nghiêng/màu), sau đó trả mã tải xuống tệp .docx đã dịch.',
    parameters: {
      filePath: {
        type: 'string',
        description: 'Đường dẫn tuyệt đối trên Host của tệp .docx đính kèm trong cuộc chat.',
      },
      googleDocsUrl: {
        type: 'string',
        description: 'Đường dẫn Google Docs công khai (Anyone with the link) nếu dịch trực tiếp từ Google Docs.',
      },
      targetLang: {
        type: 'string',
        required: true,
        description: 'Mã hoặc tên ngôn ngữ đích (vd: "en", "vi").',
      },
      contextId: {
        type: 'string',
        description: 'Hồ sơ ngữ cảnh Tầng 2 (tùy chọn).',
      },
      promptText: {
        type: 'string',
        description: 'Câu yêu cầu gốc của người dùng để tự động khớp hồ sơ ngữ cảnh.',
      },
    },
    output: {
      schema: { type: 'object', additionalProperties: true, properties: {} },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
      presentationMeta: (_args, value) => value,
    },
    async execute(args, exec) {
      const hasFilePath = Boolean(args.filePath?.trim())
      const hasGoogleDocs = Boolean(args.googleDocsUrl?.trim())

      if (!hasFilePath && !hasGoogleDocs) {
        return toJsonRecord({
          ok: false,
          errorCode: 'MISSING_INPUT',
          error: 'Thiếu đầu vào: cần cung cấp filePath (.docx) hoặc googleDocsUrl.',
          recoveryHint:
            'Hãy đính kèm tệp .docx vào khung chat hoặc dán đường dẫn Google Docs công khai.',
        } satisfies TranslationResultPayload)
      }

      if (hasGoogleDocs && !hasFilePath) {
        return toJsonRecord(
          await runGoogleDocsDocxFlow(deps, {
            googleDocsUrl: args.googleDocsUrl!.trim(),
            targetLang: args.targetLang,
            contextId: args.contextId,
            promptText: args.promptText,
            signal: exec.signal,
          }),
        )
      }

      const resolvedPath = args.filePath!.trim()
      if (/\.doc$/i.test(resolvedPath)) {
        return toJsonRecord({
          ok: false,
          errorCode: 'LEGACY_DOC_UNSUPPORTED',
          error: 'Định dạng .doc cũ không được hỗ trợ dịch trực tiếp.',
          recoveryHint:
            'Hãy mở tệp bằng Microsoft Word hoặc Google Docs, lưu lại dưới dạng .docx (Word Document) rồi tải lên lại.',
        } satisfies TranslationResultPayload)
      }

      const payload = await (async (): Promise<TranslationResultPayload> => {
        try {
          const stat = await fs.stat(resolvedPath)
          if (stat.size > DEFAULT_MAX_BYTES) {
            return {
              ok: false,
              errorCode: 'DOCUMENT_TOO_LARGE',
              error: `Tệp .docx vượt quá giới hạn dung lượng 15 MB (${(stat.size / (1024 * 1024)).toFixed(1)} MB).`,
              recoveryHint:
                'Hãy nén hình ảnh trong Word hoặc tách tài liệu thành các phần nhỏ dưới 15 MB trước khi dịch.',
            }
          }

          const rawBuf = await fs.readFile(resolvedPath)
          const buffer = new Uint8Array(rawBuf)

          const languages = await ruleStore.listLanguages()
          const rules = resolveEffectiveRules(languages, args.targetLang, {
            contextId: args.contextId,
            promptText: args.promptText,
          })

          const translated = await translateDocxBuffer(buffer, rules, llm, {
            signal: exec.signal,
          })

          const baseName = path.basename(resolvedPath)
          const suggestedName = suggestDocxFileName(baseName, rules.langCode)
          const saved = await tempStore.save(translated.outputBuffer, suggestedName)

          return {
            ok: true,
            sourceType: 'docx',
            targetLang: rules.langCode,
            targetLangName: rules.displayName,
            ...(rules.contextId ? { contextId: rules.contextId } : {}),
            ...(rules.contextName ? { contextName: rules.contextName } : {}),
            hasRuleSet: rules.hasRuleSet,
            translatedText: translated.translatedPreview,
            sourceName: baseName,
            downloadId: saved.id,
            downloadFileName: saved.fileName,
            paragraphCount: translated.paragraphCount,
            postCheck: translated.postCheck,
            ...(!rules.hasRuleSet ? { notice: buildNoRuleSetNotice(rules.langCode) } : {}),
          }
        } catch (err) {
          return toErrorPayload(err)
        }
      })()
      return toJsonRecord(payload)
    },
    presentCall(args) {
      return {
        card: 'generic',
        title: `Dịch tài liệu .docx sang ${args.targetLang}`,
        kind: 'other',
        rawInput: args.filePath ?? args.googleDocsUrl ?? '',
      }
    },
  })

  const exportDocxTool = defineTool({
    name: TOOL_NAMES.EXPORT_DOCX,
    environment: 'independent',
    isConcurrencySafe: () => true,
    description:
      'Tạo tệp Word (.docx) mới từ nội dung Markdown hoặc văn bản đã dịch (giữ tiêu đề, danh sách, bảng) và trả mã tải xuống tệp.',
    parameters: {
      contentMarkdown: {
        type: 'string',
        required: true,
        description: 'Nội dung bản dịch (văn bản hoặc Markdown) cần đóng gói thành tệp .docx.',
      },
      targetLang: {
        type: 'string',
        required: true,
        description: 'Mã ngôn ngữ đích dùng đặt hậu tố tên tệp (vd: "en", "vi").',
      },
      title: {
        type: 'string',
        description: 'Tiêu đề tài liệu (tùy chọn).',
      },
      fileName: {
        type: 'string',
        description: 'Tên tệp gợi ý (tùy chọn, sẽ tự gắn hậu tố _<lang>.docx).',
      },
    },
    output: {
      schema: { type: 'object', additionalProperties: true, properties: {} },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
      presentationMeta: (_args, value) => value,
    },
    async execute(args) {
      const payload = await (async (): Promise<TranslationResultPayload> => {
        try {
          const languages = await ruleStore.listLanguages()
          const rules = resolveEffectiveRules(languages, args.targetLang)

          const buffer = await buildDocxFromMarkdown({
            title: args.title,
            contentMarkdown: args.contentMarkdown,
            targetLang: rules.langCode,
          })
          const suggested = suggestDocxFileName(args.fileName ?? args.title, rules.langCode)
          const saved = await tempStore.save(buffer, suggested)

          return {
            ok: true,
            sourceType: 'docx',
            targetLang: rules.langCode,
            targetLangName: rules.displayName,
            hasRuleSet: rules.hasRuleSet,
            translatedText: args.contentMarkdown,
            translatedMarkdown: args.contentMarkdown,
            ...(args.title ? { title: args.title } : {}),
            downloadId: saved.id,
            downloadFileName: saved.fileName,
            postCheck: EMPTY_POST_CHECK,
          }
        } catch (err) {
          return toErrorPayload(err)
        }
      })()
      return toJsonRecord(payload)
    },
    presentCall(args) {
      return {
        card: 'generic',
        title: `Xuất tệp .docx (${args.targetLang})`,
        kind: 'edit',
        rawInput: args.fileName ?? args.title ?? args.targetLang,
      }
    },
  })

  return [
    getRulesTool,
    translateTextTool,
    translateUrlTool,
    translateDocxTool,
    exportDocxTool,
  ]
}

/**
 * Registers all 5 global Host tools on `ctx.tools` and returns a composite disposer.
 */
export function registerTranslationTools(
  ctx: ToolsContextLike,
  deps: TranslationToolsDeps,
): () => void {
  const disposers = createTranslationTools(deps).map((tool) =>
    ctx.tools.register(tool),
  )
  return () => {
    for (const dispose of disposers.reverse()) {
      dispose()
    }
  }
}
