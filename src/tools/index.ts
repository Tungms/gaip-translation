import fs from 'node:fs/promises'
import path from 'node:path'
import { defineTool, type ToolDefinition } from '@deepseek-ai/dsh-tools'
import { strFromU8, unzipSync } from 'fflate'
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
import { assembleRuleContext } from '../rules/index.ts'
import {
  buildDownloadUrl,
  TOOL_NAMES,
  toRuleDocSummary,
  type LlmTextRunner,
  type PostCheckResult,
  type RuleDocStore,
  type TempDocxStore,
  type TranslationResultPayload,
} from '../types.ts'

export interface ToolsContextLike {
  readonly tools: {
    register(tool: ToolDefinition): () => void
  }
}

export interface TranslationToolsDeps {
  ruleStore: RuleDocStore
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

/**
 * Render tool output for the model: always keep pure JSON as the first text part,
 * and append a short presentation directive when a downloadable `.docx` artifact was created.
 */
function renderTranslationToolOutput(
  value: Record<string, JsonValue>,
): Array<{ type: 'text'; text: string }> {
  const parts: Array<{ type: 'text'; text: string }> = [
    { type: 'text', text: JSON.stringify(value) },
  ]
  if (
    value.ok === true &&
    typeof value.downloadUrl === 'string' &&
    value.downloadUrl.length > 0
  ) {
    const fileName =
      typeof value.downloadFileName === 'string' && value.downloadFileName.length > 0
        ? value.downloadFileName
        : 'translation.docx'
    parts.push({
      type: 'text',
      text: `HƯỚNG DẪN TRÌNH BÀY: Tệp Word đã sẵn sàng tải xuống. BẮT BUỘC đặt ngay liên kết [Tải xuống ${fileName}](${value.downloadUrl}) ở đầu câu trả lời và nhắc người dùng có thể bấm nút Tải xuống .docx ngay bên dưới tin nhắn. KHÔNG in mã UUID downloadId trần.`,
    })
  }
  return parts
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

function buildNoRuleDocsNotice(targetLang: string): string {
  return `Chưa có tài liệu quy tắc đang bật phù hợp cho ngôn ngữ đích "${targetLang}" trong Kho quy tắc dịch; hệ thống áp dụng chế độ dịch chuẩn chung.`
}

/**
 * Best-effort plain text extraction from `word/document.xml` so `assembleRuleContext`
 * can match Glossary terms before `translateDocxBuffer` runs. Invalid buffers return
 * `undefined` and let `translateDocxBuffer` raise its typed `DocxError`.
 */
function extractPlainTextHintFromDocx(buffer: Uint8Array): string | undefined {
  try {
    if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      return undefined
    }
    const entries = unzipSync(buffer)
    const docXmlBytes = entries['word/document.xml']
    if (!docXmlBytes) return undefined
    const xml = strFromU8(docXmlBytes)
    const stripped = xml
      .replace(/<\/w:p>/g, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;|&#39;/g, "'")
      .replace(/\s+/g, ' ')
      .trim()
    return stripped || undefined
  } catch {
    return undefined
  }
}

async function runGoogleDocsDocxFlow(
  deps: TranslationToolsDeps,
  opts: {
    googleDocsUrl: string
    targetLang: string
    sourceLang?: string
    mode?: string
    signal?: AbortSignal
  },
): Promise<TranslationResultPayload> {
  try {
    const fetched = await fetchPublicGoogleDocAsDocx(opts.googleDocsUrl, {
      signal: opts.signal,
      fetchImpl: deps.fetchImpl,
      lookup: deps.lookup,
    })

    const enabledDocs = await deps.ruleStore.listDocs({ enabledOnly: true })
    const sourceTextHint = extractPlainTextHintFromDocx(fetched.buffer)
    const rules = assembleRuleContext(enabledDocs, {
      targetLang: opts.targetLang,
      sourceLang: opts.sourceLang,
      mode: opts.mode,
      sourceText: sourceTextHint,
    })

    const translated = await translateDocxBuffer(
      fetched.buffer,
      rules,
      deps.llm,
      { signal: opts.signal },
    )

    const suggestedName = suggestDocxFileName(fetched.fileName, rules.targetLang)
    const saved = await deps.tempStore.save(translated.outputBuffer, suggestedName)

    return {
      ok: true,
      sourceType: 'gdocs',
      sourceLang: rules.sourceLang,
      targetLang: rules.targetLang,
      targetLangName: rules.targetLangName,
      ...(rules.requestedMode ? { mode: rules.requestedMode } : {}),
      hasRuleSet: rules.hasRuleDocs,
      appliedRuleDocs: rules.appliedDocs,
      translatedText: translated.translatedPreview,
      ...(translated.notesToVerify.length > 0
        ? { notesToVerify: translated.notesToVerify }
        : {}),
      sourceName: fetched.fileName,
      downloadId: saved.id,
      downloadFileName: saved.fileName,
      downloadUrl: buildDownloadUrl(saved.id),
      paragraphCount: translated.paragraphCount,
      postCheck: translated.postCheck,
      ...(!rules.hasRuleDocs ? { notice: buildNoRuleDocsNotice(rules.targetLang) } : {}),
    }
  } catch (err) {
    return toErrorPayload(err)
  }
}

/**
 * Builds the 5 global Host tool definitions for `@sungroup/gaip-translation` v0.2.0.
 */
export function createTranslationTools(deps: TranslationToolsDeps): ToolDefinition[] {
  const { ruleStore, tempStore, llm } = deps

  const getRulesTool = defineTool({
    name: TOOL_NAMES.GET_RULES,
    environment: 'independent',
    isConcurrencySafe: () => true,
    description:
      'Tra cứu các tài liệu quy tắc dịch đang bật trong Kho quy tắc dịch của GenAI Platform cho cặp ngôn ngữ chỉ định, kèm các chế độ viết đã nhận diện (vd NEWS, TRAVEL) và hướng dẫn hệ thống đã lắp ghép.',
    parameters: {
      targetLang: {
        type: 'string',
        required: true,
        description: 'Mã hoặc tên ngôn ngữ đích (vd: "en", "vi", "Tiếng Anh", "zh", "ko", "ja").',
      },
      sourceLang: {
        type: 'string',
        description: 'Mã hoặc tên ngôn ngữ nguồn (tùy chọn, vd: "vi", "en", "auto").',
      },
      mode: {
        type: 'string',
        description: 'Chế độ biên tập/dịch muốn áp dụng nếu tài liệu quy tắc hỗ trợ (vd: "NEWS", "TRAVEL", "PR").',
      },
      sourceText: {
        type: 'string',
        description: 'Đoạn văn bản nguồn (tùy chọn) để khớp ưu tiên các thuật ngữ Glossary liên quan.',
      },
    },
    output: {
      schema: { type: 'object', additionalProperties: true, properties: {} },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
      presentationMeta: (_args, value) => value,
    },
    async execute(args) {
      const enabledDocs = await ruleStore.listDocs({ enabledOnly: true })
      const rules = assembleRuleContext(enabledDocs, {
        targetLang: args.targetLang,
        sourceLang: args.sourceLang,
        mode: args.mode,
        sourceText: args.sourceText,
      })

      const detectedModesSet = new Set<string>()
      for (const doc of rules.appliedDocs) {
        for (const m of doc.detectedModes) {
          detectedModesSet.add(m)
        }
      }

      return toJsonRecord({
        ok: true,
        sourceLang: rules.sourceLang,
        targetLang: rules.targetLang,
        targetLangName: rules.targetLangName,
        ...(rules.requestedMode ? { mode: rules.requestedMode } : {}),
        hasRuleDocs: rules.hasRuleDocs,
        appliedRuleDocs: rules.appliedDocs,
        detectedModes: Array.from(detectedModesSet),
        matchedTermsCount: rules.matchedTerms.length,
        expectsNotesToVerify: rules.expectsNotesToVerify,
        systemInstructions: rules.systemInstructions,
        availableRuleDocs: enabledDocs.map(toRuleDocSummary),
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
      'Dịch văn bản copy-paste hoặc Markdown theo đúng các tài liệu quy tắc đang bật trong Kho quy tắc dịch (Glossary, giọng văn, chế độ NEWS/TRAVEL, NOTES TO VERIFY) và chạy hậu kiểm tự động. Hỗ trợ tùy chọn xuất luôn tệp .docx tải xuống.',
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
      sourceLang: {
        type: 'string',
        description: 'Mã hoặc tên ngôn ngữ nguồn (tùy chọn, vd: "vi", "en", "auto").',
      },
      mode: {
        type: 'string',
        description: 'Chế độ dịch/biên tập (tùy chọn, vd: "NEWS", "TRAVEL", "PR").',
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
      render: (_args, value) => renderTranslationToolOutput(value as Record<string, JsonValue>),
      presentationMeta: (_args, value) => value,
    },
    async execute(args, exec) {
      const payload = await (async (): Promise<TranslationResultPayload> => {
        try {
          const enabledDocs = await ruleStore.listDocs({ enabledOnly: true })
          const rules = assembleRuleContext(enabledDocs, {
            targetLang: args.targetLang,
            sourceLang: args.sourceLang,
            mode: args.mode,
            sourceText: args.text,
          })

          const { translatedText, notesToVerify, postCheck } = await translatePlainText(
            llm,
            args.text,
            rules,
            exec.signal,
          )

          let downloadId: string | undefined
          let downloadFileName: string | undefined
          let downloadUrl: string | undefined

          if (args.exportDocx) {
            const docxBuffer = await buildDocxFromMarkdown({
              title: args.title,
              contentMarkdown: translatedText,
              targetLang: rules.targetLang,
            })
            const suggested = suggestDocxFileName(args.title, rules.targetLang)
            const saved = await tempStore.save(docxBuffer, suggested)
            downloadId = saved.id
            downloadFileName = saved.fileName
            downloadUrl = buildDownloadUrl(saved.id)
          }

          return {
            ok: true,
            sourceType: 'text',
            sourceLang: rules.sourceLang,
            targetLang: rules.targetLang,
            targetLangName: rules.targetLangName,
            ...(rules.requestedMode ? { mode: rules.requestedMode } : {}),
            hasRuleSet: rules.hasRuleDocs,
            appliedRuleDocs: rules.appliedDocs,
            translatedText,
            translatedMarkdown: translatedText,
            ...(notesToVerify.length > 0 ? { notesToVerify } : {}),
            ...(args.title ? { title: args.title } : {}),
            ...(downloadId ? { downloadId } : {}),
            ...(downloadFileName ? { downloadFileName } : {}),
            ...(downloadUrl ? { downloadUrl } : {}),
            postCheck,
            ...(!rules.hasRuleDocs
              ? { notice: buildNoRuleDocsNotice(rules.targetLang) }
              : {}),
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
      'Đọc và dịch nội dung từ đường dẫn web công khai (tự động hỗ trợ trang SPA) hoặc đường dẫn Google Docs công khai theo tài liệu quy tắc đang bật. Nếu là Google Docs, tự động tải .docx và dịch giữ nguyên định dạng OOXML.',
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
      sourceLang: {
        type: 'string',
        description: 'Mã hoặc tên ngôn ngữ nguồn (tùy chọn, vd: "vi", "en", "auto").',
      },
      mode: {
        type: 'string',
        description: 'Chế độ dịch/biên tập (tùy chọn, vd: "NEWS", "TRAVEL").',
      },
      exportDocx: {
        type: 'boolean',
        description: 'Nếu true (với trang web thường), xuất luôn tệp .docx tải xuống.',
      },
    },
    output: {
      schema: { type: 'object', additionalProperties: true, properties: {} },
      render: (_args, value) => renderTranslationToolOutput(value as Record<string, JsonValue>),
      presentationMeta: (_args, value) => value,
    },
    async execute(args, exec) {
      if (isGoogleDocsUrl(args.url)) {
        return toJsonRecord(
          await runGoogleDocsDocxFlow(deps, {
            googleDocsUrl: args.url,
            targetLang: args.targetLang,
            sourceLang: args.sourceLang,
            mode: args.mode,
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

          const enabledDocs = await ruleStore.listDocs({ enabledOnly: true })
          const rules = assembleRuleContext(enabledDocs, {
            targetLang: args.targetLang,
            sourceLang: args.sourceLang,
            mode: args.mode,
            sourceText: ingested.markdown,
          })

          const { translatedText, notesToVerify, postCheck } = await translatePlainText(
            llm,
            ingested.markdown,
            rules,
            exec.signal,
          )

          let downloadId: string | undefined
          let downloadFileName: string | undefined
          let downloadUrl: string | undefined

          if (args.exportDocx) {
            const docxBuffer = await buildDocxFromMarkdown({
              title: ingested.title,
              contentMarkdown: translatedText,
              targetLang: rules.targetLang,
            })
            const suggested = suggestDocxFileName(ingested.title, rules.targetLang)
            const saved = await tempStore.save(docxBuffer, suggested)
            downloadId = saved.id
            downloadFileName = saved.fileName
            downloadUrl = buildDownloadUrl(saved.id)
          }

          return {
            ok: true,
            sourceType: 'url',
            sourceLang: rules.sourceLang,
            targetLang: rules.targetLang,
            targetLangName: rules.targetLangName,
            ...(rules.requestedMode ? { mode: rules.requestedMode } : {}),
            hasRuleSet: rules.hasRuleDocs,
            appliedRuleDocs: rules.appliedDocs,
            translatedText,
            translatedMarkdown: translatedText,
            ...(notesToVerify.length > 0 ? { notesToVerify } : {}),
            title: ingested.title,
            sourceName: ingested.url,
            ...(downloadId ? { downloadId } : {}),
            ...(downloadFileName ? { downloadFileName } : {}),
            ...(downloadUrl ? { downloadUrl } : {}),
            postCheck,
            ...(!rules.hasRuleDocs
              ? { notice: buildNoRuleDocsNotice(rules.targetLang) }
              : {}),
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
      'Dịch trực tiếp tệp Microsoft Word (.docx) đính kèm trên Host hoặc tài liệu Google Docs công khai theo tài liệu quy tắc đang bật, giữ nguyên bảng biểu, header/footer, hình ảnh (<w:drawing>) và định dạng chữ, sau đó trả mã tải xuống tệp .docx đã dịch kèm NOTES TO VERIFY (nếu có).',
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
      sourceLang: {
        type: 'string',
        description: 'Mã hoặc tên ngôn ngữ nguồn (tùy chọn, vd: "vi", "en", "auto").',
      },
      mode: {
        type: 'string',
        description: 'Chế độ dịch/biên tập (tùy chọn, vd: "NEWS", "TRAVEL").',
      },
    },
    output: {
      schema: { type: 'object', additionalProperties: true, properties: {} },
      render: (_args, value) => renderTranslationToolOutput(value as Record<string, JsonValue>),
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
            sourceLang: args.sourceLang,
            mode: args.mode,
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

          const enabledDocs = await ruleStore.listDocs({ enabledOnly: true })
          const sourceTextHint = extractPlainTextHintFromDocx(buffer)
          const rules = assembleRuleContext(enabledDocs, {
            targetLang: args.targetLang,
            sourceLang: args.sourceLang,
            mode: args.mode,
            sourceText: sourceTextHint,
          })

          const translated = await translateDocxBuffer(buffer, rules, llm, {
            signal: exec.signal,
          })

          const baseName = path.basename(resolvedPath)
          const suggestedName = suggestDocxFileName(baseName, rules.targetLang)
          const saved = await tempStore.save(translated.outputBuffer, suggestedName)

          return {
            ok: true,
            sourceType: 'docx',
            sourceLang: rules.sourceLang,
            targetLang: rules.targetLang,
            targetLangName: rules.targetLangName,
            ...(rules.requestedMode ? { mode: rules.requestedMode } : {}),
            hasRuleSet: rules.hasRuleDocs,
            appliedRuleDocs: rules.appliedDocs,
            translatedText: translated.translatedPreview,
            ...(translated.notesToVerify.length > 0
              ? { notesToVerify: translated.notesToVerify }
              : {}),
            sourceName: baseName,
            downloadId: saved.id,
            downloadFileName: saved.fileName,
            downloadUrl: buildDownloadUrl(saved.id),
            paragraphCount: translated.paragraphCount,
            postCheck: translated.postCheck,
            ...(!rules.hasRuleDocs
              ? { notice: buildNoRuleDocsNotice(rules.targetLang) }
              : {}),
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
      render: (_args, value) => renderTranslationToolOutput(value as Record<string, JsonValue>),
      presentationMeta: (_args, value) => value,
    },
    async execute(args) {
      const payload = await (async (): Promise<TranslationResultPayload> => {
        try {
          const enabledDocs = await ruleStore.listDocs({ enabledOnly: true })
          const rules = assembleRuleContext(enabledDocs, {
            targetLang: args.targetLang,
          })

          const buffer = await buildDocxFromMarkdown({
            title: args.title,
            contentMarkdown: args.contentMarkdown,
            targetLang: rules.targetLang,
          })
          const suggested = suggestDocxFileName(args.fileName ?? args.title, rules.targetLang)
          const saved = await tempStore.save(buffer, suggested)

          return {
            ok: true,
            sourceType: 'docx',
            sourceLang: rules.sourceLang,
            targetLang: rules.targetLang,
            targetLangName: rules.targetLangName,
            hasRuleSet: rules.hasRuleDocs,
            appliedRuleDocs: rules.appliedDocs,
            translatedText: args.contentMarkdown,
            translatedMarkdown: args.contentMarkdown,
            ...(args.title ? { title: args.title } : {}),
            downloadId: saved.id,
            downloadFileName: saved.fileName,
            downloadUrl: buildDownloadUrl(saved.id),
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
