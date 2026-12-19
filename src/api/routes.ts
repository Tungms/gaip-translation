import { z } from 'zod'
import { GrammarlyError, scoreWithGrammarly } from './grammarly.ts'
import { buildDocxFromMarkdown, suggestDocxFileName } from '../docx/index.ts'
import {
  DEFAULT_MAX_BYTES,
  fetchPublicGoogleDocAsDocx,
  IngestError,
  type DnsLookupFn,
} from '../ingest/index.ts'
import {
  importZipRulePackage,
  MAX_ZIP_BYTES,
  normalizeLangCode,
  parseDocxRuleDocument,
  parseTextRuleDocument,
  parseXlsxRuleDocument,
  RuleDocParseError,
} from '../rules/index.ts'
import {
  API_ROUTES,
  buildDownloadUrl,
  RuleDocumentSchema,
  RuleDocUpdateRequestSchema,
  RuleDocUploadRequestSchema,
  toRuleDocSummary,
  type RuleDocFormat,
  type RuleDocStore,
  type RuleDocument,
  type TempDocxStore,
} from '../types.ts'

export type ConnectionFetchMethod = 'GET' | 'HEAD' | 'POST'
export type ConnectionRequestBodyMode = 'buffered' | 'streaming'

export interface ConnectionFetchRoute {
  readonly path: string
  readonly methods: readonly ConnectionFetchMethod[]
  readonly requestBody: ConnectionRequestBodyMode
  readonly fetch: (request: Request) => Promise<Response>
}

export interface HostConnectionFetchLike {
  register(route: ConnectionFetchRoute): () => Promise<void> | void
}

export interface ConnectionContextLike {
  readonly connection: {
    readonly fetch: HostConnectionFetchLike
  }
}

export const TRANSLATION_ROUTE_PATHS = [
  API_ROUTES.GRAMMARLY_STATUS,
  API_ROUTES.GRAMMARLY_SCORE,
  API_ROUTES.RULE_DOCS,
  API_ROUTES.RULE_DOCS_DETAIL,
  API_ROUTES.RULE_DOCS_UPLOAD,
  API_ROUTES.RULE_DOCS_UPDATE,
  API_ROUTES.RULE_DOCS_TOGGLE,
  API_ROUTES.RULE_DOCS_DELETE,
  API_ROUTES.EXPORT_DOCX,
  API_ROUTES.DOWNLOAD,
] as const

const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

const toggleRuleDocSchema = z.object({
  id: z.string().trim().min(1, 'Thiếu mã tài liệu cần bật/tắt.'),
  enabled: z.boolean(),
})

const deleteRuleDocSchema = z.object({
  id: z.string().trim().min(1, 'Thiếu mã tài liệu cần xóa.'),
})

const exportDocxSchema = z.object({
  title: z.string().optional(),
  contentMarkdown: z.string().trim().min(1, 'Nội dung xuất .docx không được để trống.'),
  targetLang: z.string().trim().min(1, 'Thiếu mã ngôn ngữ đích.'),
  fileName: z.string().optional(),
})

/**
 * Extracts the authenticated actor email from IAP or OAuth2 proxy headers,
 * falling back to `'local-user'` on Desktop or unauthenticated local setups.
 */
export function extractActorEmail(headers: Headers): string {
  const iapHeader = headers.get('x-goog-authenticated-user-email')?.trim()
  if (iapHeader) {
    const stripped = iapHeader.replace(/^accounts\.google\.com:/i, '').trim()
    if (stripped) return stripped
  }

  const forwarded = headers.get('x-forwarded-email')?.trim()
  if (forwarded) return forwarded

  const authRequest = headers.get('x-auth-request-email')?.trim()
  if (authRequest) return authRequest

  return 'local-user'
}

/**
 * Builds a safe RFC-6266 / RFC-5987 `Content-Disposition: attachment` header
 * with both an ASCII fallback filename and UTF-8 `filename*`.
 */
export function contentDispositionSafe(fileName: string): string {
  const cleaned = fileName
    .replace(/[\r\n\0]/g, '')
    .replace(/^.*[\\/]/, '')
    .trim()
  const finalName = cleaned
    ? cleaned.toLowerCase().endsWith('.docx')
      ? cleaned
      : `${cleaned}.docx`
    : 'translation.docx'

  const asciiFallback =
    finalName
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\x20-\x7e]/g, '_')
      .replace(/["\\;]/g, '_')
      .replace(/\s+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '') || 'translation.docx'

  const safeAscii = asciiFallback.toLowerCase().endsWith('.docx')
    ? asciiFallback
    : `${asciiFallback}.docx`

  const encodedUtf8 = encodeURIComponent(finalName).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  )

  return `attachment; filename="${safeAscii}"; filename*=UTF-8''${encodedUtf8}`
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

async function readJsonBody(request: Request): Promise<
  | { ok: true; data: unknown }
  | { ok: false; response: Response }
> {
  try {
    const data: unknown = await request.json()
    return { ok: true, data }
  } catch {
    return {
      ok: false,
      response: jsonResponse(
        { ok: false, errorCode: 'INVALID_JSON', error: 'Thân yêu cầu JSON không hợp lệ.' },
        400,
      ),
    }
  }
}

function formatZodError(err: z.ZodError): string {
  return err.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ')
}

function isLegacyDocFileName(fileName: string | undefined): boolean {
  if (!fileName) return false
  return /\.doc$/i.test(fileName.trim())
}

function isLegacyXlsFileName(fileName: string | undefined): boolean {
  if (!fileName) return false
  return /\.xls$/i.test(fileName.trim())
}

function isXlsxFileName(fileName: string | undefined): boolean {
  if (!fileName) return false
  return /\.xlsx$/i.test(fileName.trim())
}

function isZipFileName(fileName: string | undefined): boolean {
  if (!fileName) return false
  return /\.zip$/i.test(fileName.trim())
}

function isTextFileName(fileName: string | undefined): boolean {
  if (!fileName) return false
  return /\.(md|markdown|txt)$/i.test(fileName.trim())
}

function inferTextFormat(fileName: string | undefined): Extract<RuleDocFormat, 'md' | 'txt'> {
  if (fileName && /\.txt$/i.test(fileName.trim())) {
    return 'txt'
  }
  return 'md'
}

function mapUploadErrorToResponse(err: unknown): Response {
  if (err instanceof RuleDocParseError) {
    if (err.code === 'LEGACY_DOC_UNSUPPORTED') {
      return jsonResponse(
        {
          ok: false,
          errorCode: err.code,
          error: 'Định dạng .doc cũ không được hỗ trợ nạp vào Kho quy tắc.',
          recoveryHint:
            'Hãy mở tệp bằng Microsoft Word hoặc Google Docs, lưu lại dưới dạng .docx (Word Document) rồi tải lên lại.',
        },
        422,
      )
    }
    if (err.code === 'LEGACY_XLS_UNSUPPORTED') {
      return jsonResponse(
        {
          ok: false,
          errorCode: err.code,
          error: 'Định dạng .xls cũ không được hỗ trợ nạp vào Kho quy tắc.',
          recoveryHint:
            'Hãy mở tệp bằng Microsoft Excel hoặc Google Sheets, lưu lại dưới dạng .xlsx rồi tải lên lại.',
        },
        422,
      )
    }
    if (err.code === 'INVALID_XLSX') {
      return jsonResponse(
        {
          ok: false,
          errorCode: err.code,
          error: 'Tệp .xlsx không hợp lệ hoặc không chứa trang tính có dữ liệu.',
          recoveryHint:
            'Hãy kiểm tra tệp có mở bình thường trong Microsoft Excel / Google Sheets rồi lưu lại thành tệp .xlsx chuẩn.',
        },
        422,
      )
    }
    if (err.code === 'ZIP_PATH_TRAVERSAL') {
      return jsonResponse(
        {
          ok: false,
          errorCode: err.code,
          error: 'Gói .zip chứa đường dẫn không an toàn (path traversal) và đã bị từ chối.',
          recoveryHint: 'Hãy nén lại thư mục tài liệu quy tắc bằng công cụ nén chuẩn trước khi tải lên.',
        },
        400,
      )
    }
    if (err.code === 'ZIP_LIMIT_EXCEEDED' || err.code === 'INVALID_ZIP') {
      return jsonResponse(
        {
          ok: false,
          errorCode: err.code,
          error: err.message,
          recoveryHint:
            'Hãy kiểm tra tệp .zip hợp lệ (tối đa 25 MB nén, 50 MB giải nén, 100 tệp) rồi thử lại.',
        },
        422,
      )
    }
    return jsonResponse(
      {
        ok: false,
        errorCode: err.code,
        error: 'Tệp .docx không hợp lệ hoặc bị hỏng cấu trúc ZIP/OOXML.',
        recoveryHint:
          'Hãy kiểm tra tệp có mở bình thường trong Microsoft Word hay không, sau đó lưu lại thành tệp .docx chuẩn rồi thử lại.',
      },
      422,
    )
  }

  if (err instanceof IngestError) {
    const isClientInput =
      err.code === 'URL_NOT_ALLOWED' ||
      err.code === 'GDOCS_INVALID_URL' ||
      err.code === 'DOCUMENT_TOO_LARGE'
    return jsonResponse(
      {
        ok: false,
        errorCode: err.code,
        error: err.message,
        ...(err.recoveryHint ? { recoveryHint: err.recoveryHint } : {}),
      },
      isClientInput ? 400 : 422,
    )
  }

  if (err instanceof Error && err.message.startsWith('FIRESTORE_DOC_TOO_LARGE:')) {
    return jsonResponse(
      {
        ok: false,
        errorCode: 'DOCUMENT_TOO_LARGE',
        error: 'Tài liệu quy tắc sau khi trích xuất vượt quá giới hạn lưu trữ.',
        recoveryHint: 'Hãy chia nhỏ tài liệu quy tắc thành nhiều tệp gọn hơn rồi tải lên.',
      },
      422,
    )
  }

  return jsonResponse(
    {
      ok: false,
      errorCode: 'RULE_DOC_UPLOAD_FAILED',
      error: err instanceof Error ? err.message : String(err),
      recoveryHint:
        'Vui lòng kiểm tra lại định dạng tệp (.docx, .md, .txt, .xlsx, .zip) hoặc liên kết Google Docs công khai rồi thử lại.',
    },
    422,
  )
}

export interface TranslationRoutesDeps {
  ruleStore: RuleDocStore
  tempStore: TempDocxStore
  fetchImpl?: typeof fetch
  lookup?: DnsLookupFn
  grammarlyEnabled?: boolean
}

/**
 * Creates the 7 exact-path HTTP route definitions for `@sungroup/gaip-translation` v0.2.0.
 */
export function createTranslationRoutes(
  deps: TranslationRoutesDeps,
): ConnectionFetchRoute[] {
  const { ruleStore, tempStore, fetchImpl, lookup } = deps

  const credentials = deps.grammarlyEnabled && process.env.GRAMMARLY_CLIENT_ID && process.env.GRAMMARLY_CLIENT_SECRET
    ? { clientId: process.env.GRAMMARLY_CLIENT_ID, clientSecret: process.env.GRAMMARLY_CLIENT_SECRET }
    : null

  return [
    {
      path: API_ROUTES.GRAMMARLY_STATUS, methods: ['GET'], requestBody: 'buffered',
      async fetch(): Promise<Response> { return jsonResponse({ ok: true, configured: !!credentials }) },
    },
    {
      path: API_ROUTES.GRAMMARLY_SCORE, methods: ['POST'], requestBody: 'buffered',
      async fetch(request: Request): Promise<Response> {
        if (!credentials) return jsonResponse({ ok: false, errorCode: 'NOT_CONNECTED' }, 503)
        const body = await readJsonBody(request)
        if (!body.ok) return body.response
        const schema = z.object({ targetLang: z.string().max(16), text: z.string().max(100000).optional(), downloadId: z.string().max(100).optional() })
        const input = schema.safeParse(body.data)
        if (!input.success) return jsonResponse({ ok: false, errorCode: 'INVALID_INPUT' }, 400)
        if (!/^en(?:-|$)/i.test(input.data.targetLang)) return jsonResponse({ ok: false, errorCode: 'UNSUPPORTED_LANGUAGE' }, 400)
        let document: Uint8Array
        let filename: 'translation.txt' | 'translation.docx'
        if (input.data.downloadId) {
          const found = await tempStore.get(input.data.downloadId)
          if (!found) return jsonResponse({ ok: false, errorCode: 'DOCUMENT_UNAVAILABLE' }, 404)
          document = found.buffer
          filename = 'translation.docx'
        } else {
          const text = input.data.text?.trim() ?? ''
          if (!text || text.split(/\s+/u).length < 30) return jsonResponse({ ok: false, errorCode: 'TEXT_TOO_SHORT' }, 400)
          document = Buffer.from(text, 'utf8')
          filename = 'translation.txt'
        }
        if (document.byteLength > 4194304) return jsonResponse({ ok: false, errorCode: 'DOCUMENT_TOO_LARGE' }, 400)
        try {
          const score = await scoreWithGrammarly(credentials, document, filename, request.signal, fetchImpl)
          return jsonResponse({ ok: true, score })
        } catch (error) {
          const code = error instanceof GrammarlyError ? error.code : 'PROVIDER_ERROR'
          return jsonResponse({ ok: false, errorCode: code }, 502)
        }
      },
    },
    // 1. GET /api/gaip-translation/rule-docs
    {
      path: API_ROUTES.RULE_DOCS,
      methods: ['GET'],
      requestBody: 'buffered',
      async fetch(request: Request): Promise<Response> {
        if (request.method !== 'GET') {
          return jsonResponse({ ok: false, error: 'Method not allowed' }, 405)
        }
        const actorEmail = extractActorEmail(request.headers)
        try {
          const docs = await ruleStore.listSummaries()
          return jsonResponse({
            ok: true,
            backend: ruleStore.getBackendKind(),
            actorEmail,
            docs,
          })
        } catch (err) {
          return jsonResponse(
            {
              ok: false,
              errorCode: 'RULE_DOCS_READ_FAILED',
              error: err instanceof Error ? err.message : String(err),
            },
            500,
          )
        }
      },
    },

    // 2. GET /api/gaip-translation/rule-docs-detail?id=...
    {
      path: API_ROUTES.RULE_DOCS_DETAIL,
      methods: ['GET'],
      requestBody: 'buffered',
      async fetch(request: Request): Promise<Response> {
        if (request.method !== 'GET') {
          return jsonResponse({ ok: false, error: 'Method not allowed' }, 405)
        }
        const url = new URL(request.url, 'http://localhost')
        const id = url.searchParams.get('id')?.trim() ?? ''
        if (!id) {
          return jsonResponse(
            {
              ok: false,
              errorCode: 'MISSING_DOC_ID',
              error: 'Thiếu tham số id tài liệu quy tắc.',
            },
            400,
          )
        }
        try {
          const doc = await ruleStore.getDoc(id)
          if (!doc) {
            return jsonResponse(
              {
                ok: false,
                errorCode: 'RULE_DOC_NOT_FOUND',
                error: 'Không tìm thấy tài liệu quy tắc với mã yêu cầu.',
              },
              404,
            )
          }
          return jsonResponse({ ok: true, doc })
        } catch (err) {
          return jsonResponse(
            {
              ok: false,
              errorCode: 'RULE_DOC_DETAIL_FAILED',
              error: err instanceof Error ? err.message : String(err),
            },
            500,
          )
        }
      },
    },

    // 3. POST /api/gaip-translation/rule-docs-upload
    {
      path: API_ROUTES.RULE_DOCS_UPLOAD,
      methods: ['POST'],
      requestBody: 'buffered',
      async fetch(request: Request): Promise<Response> {
        if (request.method !== 'POST') {
          return jsonResponse({ ok: false, error: 'Method not allowed' }, 405)
        }
        const actorEmail = extractActorEmail(request.headers)
        const parsedBody = await readJsonBody(request)
        if (!parsedBody.ok) return parsedBody.response

        const validated = RuleDocUploadRequestSchema.safeParse(parsedBody.data)
        if (!validated.success) {
          return jsonResponse(
            {
              ok: false,
              errorCode: 'VALIDATION_ERROR',
              error: `Dữ liệu tải lên tài liệu quy tắc không hợp lệ: ${formatZodError(validated.error)}`,
              recoveryHint: 'Hãy chọn tệp .docx, .md, .txt hoặc dán đường dẫn Google Docs công khai hợp lệ.',
            },
            400,
          )
        }

        const data = validated.data
        const hasGoogleDocs = Boolean(data.googleDocsUrl)
        const hasBase64 = Boolean(data.contentBase64)
        const hasText = typeof data.contentText === 'string'

        if (!hasGoogleDocs && !hasBase64 && !hasText) {
          return jsonResponse(
            {
              ok: false,
              errorCode: 'MISSING_INPUT',
              error: 'Thiếu nội dung tài liệu: cần gửi tệp (.docx, .md, .txt) hoặc đường dẫn Google Docs.',
              recoveryHint: 'Kéo thả tệp vào khung tải lên hoặc dán đường dẫn Google Docs đang bật "Anyone with the link".',
            },
            400,
          )
        }

        try {
          // Handle .zip batch package uploads via shared package-ingest helper
          if (data.contentBase64 && isZipFileName(data.fileName)) {
            const decoded = Buffer.from(data.contentBase64, 'base64')
            if (decoded.byteLength === 0) {
              return jsonResponse(
                {
                  ok: false,
                  errorCode: 'EMPTY_CONTENT',
                  error: 'Gói .zip tải lên rỗng hoặc dữ liệu Base64 không hợp lệ.',
                  recoveryHint: 'Hãy kiểm tra lại tệp .zip và tải lên lại.',
                },
                400,
              )
            }
            if (decoded.byteLength > MAX_ZIP_BYTES) {
              return jsonResponse(
                {
                  ok: false,
                  errorCode: 'ZIP_LIMIT_EXCEEDED',
                  error: `Gói .zip vượt quá giới hạn dung lượng 25 MB (${(decoded.byteLength / (1024 * 1024)).toFixed(1)} MB).`,
                  recoveryHint: 'Hãy chia nhỏ gói .zip dưới 25 MB trước khi tải lên.',
                },
                400,
              )
            }

            const report = await importZipRulePackage(ruleStore, new Uint8Array(decoded), {
              actorEmail,
              sourceLang: data.autoDetectLang ? undefined : data.sourceLang,
              targetLang: data.autoDetectLang ? undefined : data.targetLang,
              role: data.role,
              enabled: data.enabled,
              replaceExisting: data.replaceExisting ?? true,
              autoDetectLang: data.autoDetectLang ?? (!data.sourceLang && !data.targetLang),
              includeSkillManifest: data.includeSkillManifest ?? false,
              signal: request.signal,
            })

            const docs = await ruleStore.listSummaries()
            if (!report.ok) {
              const firstFail = report.failed[0]
              return jsonResponse(
                {
                  ok: false,
                  isBatch: true,
                  errorCode: firstFail?.errorCode ?? 'ZIP_IMPORT_FAILED',
                  error:
                    firstFail?.error ??
                    'Không tìm thấy tài liệu quy tắc hợp lệ nào (.docx, .md, .txt, .xlsx) trong gói .zip.',
                  recoveryHint:
                    firstFail?.recoveryHint ??
                    'Hãy kiểm tra gói .zip có chứa ít nhất một tệp .docx, .md, .txt hoặc .xlsx.',
                  report,
                  docs,
                },
                422,
              )
            }

            const firstItem = report.imported[0] ?? report.updated[0]
            const firstSummary = firstItem
              ? docs.find((d) => d.id === firstItem.docId)
              : undefined
            return jsonResponse({
              ok: true,
              isBatch: true,
              ...(firstSummary ? { doc: firstSummary } : {}),
              report,
              docs,
            })
          }

          let existingDoc: RuleDocument | null = null
          if (data.replaceId) {
            existingDoc = await ruleStore.getDoc(data.replaceId)
          } else if (data.replaceExisting && data.fileName) {
            const existingAll = await ruleStore.listDocs()
            existingDoc =
              existingAll.find(
                (d) =>
                  d.fileName.trim().toLowerCase() ===
                  data.fileName!.trim().toLowerCase(),
              ) ?? null
          }

          const preservedId = existingDoc?.id
          const preservedEnabled =
            data.enabled !== undefined ? data.enabled : existingDoc?.enabled
          const resolvedSourceLang = data.autoDetectLang
            ? undefined
            : data.sourceLang ?? (data.replaceId ? existingDoc?.sourceLang : undefined)
          const resolvedTargetLang = data.autoDetectLang
            ? undefined
            : data.targetLang ?? (data.replaceId ? existingDoc?.targetLang : undefined)
          const resolvedRole =
            data.role ?? (data.replaceId ? existingDoc?.role : undefined)

          let parsedDoc: RuleDocument

          if (data.googleDocsUrl) {
            const fetched = await fetchPublicGoogleDocAsDocx(data.googleDocsUrl, {
              signal: request.signal,
              fetchImpl,
              lookup,
            })
            parsedDoc = parseDocxRuleDocument(fetched.buffer, {
              fileName: data.fileName ?? fetched.fileName,
              title: data.title,
              sourceLang: resolvedSourceLang,
              targetLang: resolvedTargetLang,
              role: resolvedRole,
              format: 'gdocs',
              sourceUrl: data.googleDocsUrl,
              id: preservedId,
              enabled: preservedEnabled,
              actorEmail,
            })
          } else if (data.contentBase64) {
            if (isLegacyDocFileName(data.fileName)) {
              return jsonResponse(
                {
                  ok: false,
                  errorCode: 'LEGACY_DOC_UNSUPPORTED',
                  error: 'Định dạng .doc cũ không được hỗ trợ nạp vào Kho quy tắc.',
                  recoveryHint:
                    'Hãy mở tệp bằng Microsoft Word hoặc Google Docs, lưu lại dưới dạng .docx (Word Document) rồi tải lên lại.',
                },
                422,
              )
            }
            if (isLegacyXlsFileName(data.fileName)) {
              return jsonResponse(
                {
                  ok: false,
                  errorCode: 'LEGACY_XLS_UNSUPPORTED',
                  error: 'Định dạng .xls cũ không được hỗ trợ nạp vào Kho quy tắc.',
                  recoveryHint:
                    'Hãy mở tệp bằng Microsoft Excel hoặc Google Sheets, lưu lại dưới dạng .xlsx rồi tải lên lại.',
                },
                422,
              )
            }

            const decoded = Buffer.from(data.contentBase64, 'base64')
            if (decoded.byteLength === 0) {
              return jsonResponse(
                {
                  ok: false,
                  errorCode: 'EMPTY_CONTENT',
                  error: 'Tệp tải lên rỗng hoặc dữ liệu Base64 không hợp lệ.',
                  recoveryHint: 'Hãy kiểm tra lại tệp nguồn và tải lên lại.',
                },
                400,
              )
            }
            if (decoded.byteLength > DEFAULT_MAX_BYTES) {
              return jsonResponse(
                {
                  ok: false,
                  errorCode: 'DOCUMENT_TOO_LARGE',
                  error: `Tệp vượt quá giới hạn dung lượng 15 MB (${(decoded.byteLength / (1024 * 1024)).toFixed(1)} MB).`,
                  recoveryHint: 'Hãy nén hình ảnh hoặc tách tài liệu thành phần nhỏ hơn 15 MB trước khi nạp.',
                },
                400,
              )
            }

            if (isTextFileName(data.fileName)) {
              const text = decoded.toString('utf8')
              if (!text.trim()) {
                return jsonResponse(
                  {
                    ok: false,
                    errorCode: 'EMPTY_CONTENT',
                    error: 'Nội dung tệp văn bản không được để trống.',
                    recoveryHint: 'Hãy chọn tệp .md hoặc .txt có chứa nội dung quy tắc.',
                  },
                  400,
                )
              }
              parsedDoc = parseTextRuleDocument(text, {
                fileName: data.fileName ?? 'rule-document.md',
                title: data.title,
                sourceLang: resolvedSourceLang,
                targetLang: resolvedTargetLang,
                role: resolvedRole,
                format: inferTextFormat(data.fileName),
                id: preservedId,
                enabled: preservedEnabled,
                actorEmail,
              })
            } else if (isXlsxFileName(data.fileName)) {
              parsedDoc = parseXlsxRuleDocument(new Uint8Array(decoded), {
                fileName: data.fileName ?? 'glossary.xlsx',
                title: data.title,
                sourceLang: resolvedSourceLang,
                targetLang: resolvedTargetLang,
                role: resolvedRole,
                format: 'xlsx',
                id: preservedId,
                enabled: preservedEnabled,
                actorEmail,
              })
            } else {
              parsedDoc = parseDocxRuleDocument(new Uint8Array(decoded), {
                fileName: data.fileName ?? 'rule-document.docx',
                title: data.title,
                sourceLang: resolvedSourceLang,
                targetLang: resolvedTargetLang,
                role: resolvedRole,
                format: 'docx',
                id: preservedId,
                enabled: preservedEnabled,
                actorEmail,
              })
            }
          } else {
            const text = data.contentText ?? ''
            const textBytes = Buffer.byteLength(text, 'utf8')
            if (!text.trim()) {
              return jsonResponse(
                {
                  ok: false,
                  errorCode: 'EMPTY_CONTENT',
                  error: 'Nội dung tài liệu quy tắc không được để trống.',
                  recoveryHint: 'Hãy chọn tệp .md hoặc .txt có nội dung quy tắc rồi thử lại.',
                },
                400,
              )
            }
            if (textBytes > DEFAULT_MAX_BYTES) {
              return jsonResponse(
                {
                  ok: false,
                  errorCode: 'DOCUMENT_TOO_LARGE',
                  error: 'Nội dung tài liệu vượt quá giới hạn dung lượng 15 MB.',
                  recoveryHint: 'Hãy tách tài liệu thành các phần nhỏ hơn 15 MB trước khi nạp.',
                },
                400,
              )
            }

            const format = inferTextFormat(data.fileName)
            parsedDoc = parseTextRuleDocument(text, {
              fileName: data.fileName ?? (format === 'txt' ? 'rule-document.txt' : 'rule-document.md'),
              title: data.title,
              sourceLang: resolvedSourceLang,
              targetLang: resolvedTargetLang,
              role: resolvedRole,
              format,
              id: preservedId,
              enabled: preservedEnabled,
              actorEmail,
            })
          }

          const saved = await ruleStore.upsertDoc(parsedDoc)
          const docs = await ruleStore.listSummaries()
          return jsonResponse({
            ok: true,
            action: existingDoc ? 'updated' : 'imported',
            doc: toRuleDocSummary(saved),
            docs,
          })
        } catch (err) {
          return mapUploadErrorToResponse(err)
        }
      },
    },

    // 4. POST /api/gaip-translation/rule-docs-update
    {
      path: API_ROUTES.RULE_DOCS_UPDATE,
      methods: ['POST'],
      requestBody: 'buffered',
      async fetch(request: Request): Promise<Response> {
        if (request.method !== 'POST') {
          return jsonResponse({ ok: false, error: 'Method not allowed' }, 405)
        }
        const actorEmail = extractActorEmail(request.headers)
        const parsedBody = await readJsonBody(request)
        if (!parsedBody.ok) return parsedBody.response

        const validated = RuleDocUpdateRequestSchema.safeParse(parsedBody.data)
        if (!validated.success) {
          return jsonResponse(
            {
              ok: false,
              errorCode: 'VALIDATION_ERROR',
              error: `Yêu cầu cập nhật không hợp lệ: ${formatZodError(validated.error)}`,
            },
            400,
          )
        }

        try {
          const existing = await ruleStore.getDoc(validated.data.id)
          if (!existing) {
            return jsonResponse(
              {
                ok: false,
                errorCode: 'RULE_DOC_NOT_FOUND',
                error: 'Không tìm thấy tài liệu quy tắc cần cập nhật.',
              },
              404,
            )
          }

          const nextSourceLang = validated.data.sourceLang
            ? normalizeLangCode(validated.data.sourceLang)
            : existing.sourceLang
          const nextTargetLang = validated.data.targetLang
            ? normalizeLangCode(validated.data.targetLang)
            : existing.targetLang

          if (nextTargetLang === 'auto') {
            return jsonResponse(
              {
                ok: false,
                errorCode: 'INVALID_TARGET_LANG',
                error:
                  'Ngôn ngữ đích không thể là "auto". Hãy chọn ngôn ngữ cụ thể hoặc "all" (Dùng chung).',
              },
              400,
            )
          }

          const updatedDoc = RuleDocumentSchema.parse({
            ...existing,
            title: validated.data.title ?? existing.title,
            sourceLang: nextSourceLang,
            targetLang: nextTargetLang,
            role: validated.data.role ?? existing.role,
            enabled:
              typeof validated.data.enabled === 'boolean'
                ? validated.data.enabled
                : existing.enabled,
            updatedBy: actorEmail,
            updatedAt: new Date().toISOString(),
          })

          const saved = await ruleStore.upsertDoc(updatedDoc)
          const docs = await ruleStore.listSummaries()
          return jsonResponse({
            ok: true,
            doc: toRuleDocSummary(saved),
            docs,
          })
        } catch (err) {
          return jsonResponse(
            {
              ok: false,
              errorCode: 'RULE_DOC_UPDATE_FAILED',
              error: err instanceof Error ? err.message : String(err),
            },
            500,
          )
        }
      },
    },

    // 4. POST /api/gaip-translation/rule-docs-toggle
    {
      path: API_ROUTES.RULE_DOCS_TOGGLE,
      methods: ['POST'],
      requestBody: 'buffered',
      async fetch(request: Request): Promise<Response> {
        if (request.method !== 'POST') {
          return jsonResponse({ ok: false, error: 'Method not allowed' }, 405)
        }
        const actorEmail = extractActorEmail(request.headers)
        const parsedBody = await readJsonBody(request)
        if (!parsedBody.ok) return parsedBody.response

        const validated = toggleRuleDocSchema.safeParse(parsedBody.data)
        if (!validated.success) {
          return jsonResponse(
            {
              ok: false,
              errorCode: 'VALIDATION_ERROR',
              error: `Yêu cầu bật/tắt không hợp lệ: ${formatZodError(validated.error)}`,
            },
            400,
          )
        }

        try {
          const updated = await ruleStore.setEnabled(
            validated.data.id,
            validated.data.enabled,
            actorEmail,
          )
          if (!updated) {
            return jsonResponse(
              {
                ok: false,
                errorCode: 'RULE_DOC_NOT_FOUND',
                error: 'Không tìm thấy tài liệu quy tắc cần thay đổi trạng thái.',
              },
              404,
            )
          }
          const docs = await ruleStore.listSummaries()
          return jsonResponse({ ok: true, docs })
        } catch (err) {
          return jsonResponse(
            {
              ok: false,
              errorCode: 'RULE_DOC_TOGGLE_FAILED',
              error: err instanceof Error ? err.message : String(err),
            },
            500,
          )
        }
      },
    },

    // 5. POST /api/gaip-translation/rule-docs-delete
    {
      path: API_ROUTES.RULE_DOCS_DELETE,
      methods: ['POST'],
      requestBody: 'buffered',
      async fetch(request: Request): Promise<Response> {
        if (request.method !== 'POST') {
          return jsonResponse({ ok: false, error: 'Method not allowed' }, 405)
        }
        const parsedBody = await readJsonBody(request)
        if (!parsedBody.ok) return parsedBody.response

        const validated = deleteRuleDocSchema.safeParse(parsedBody.data)
        if (!validated.success) {
          return jsonResponse(
            {
              ok: false,
              errorCode: 'VALIDATION_ERROR',
              error: `Yêu cầu xóa không hợp lệ: ${formatZodError(validated.error)}`,
            },
            400,
          )
        }

        try {
          await ruleStore.deleteDoc(validated.data.id)
          const docs = await ruleStore.listSummaries()
          return jsonResponse({ ok: true, docs })
        } catch (err) {
          return jsonResponse(
            {
              ok: false,
              errorCode: 'RULE_DOC_DELETE_FAILED',
              error: err instanceof Error ? err.message : String(err),
            },
            500,
          )
        }
      },
    },

    // 6. POST /api/gaip-translation/export-docx
    {
      path: API_ROUTES.EXPORT_DOCX,
      methods: ['POST'],
      requestBody: 'buffered',
      async fetch(request: Request): Promise<Response> {
        if (request.method !== 'POST') {
          return jsonResponse({ ok: false, error: 'Method not allowed' }, 405)
        }
        const parsedBody = await readJsonBody(request)
        if (!parsedBody.ok) return parsedBody.response

        const validated = exportDocxSchema.safeParse(parsedBody.data)
        if (!validated.success) {
          return jsonResponse(
            {
              ok: false,
              errorCode: 'VALIDATION_ERROR',
              error: formatZodError(validated.error),
            },
            400,
          )
        }

        const { title, contentMarkdown, targetLang, fileName } = validated.data
        try {
          const buffer = await buildDocxFromMarkdown({
            title,
            contentMarkdown,
            targetLang,
          })
          const suggested = suggestDocxFileName(fileName ?? title, targetLang)
          const meta = await tempStore.save(buffer, suggested)
          return jsonResponse({
            ok: true,
            downloadId: meta.id,
            downloadUrl: buildDownloadUrl(meta.id),
            fileName: meta.fileName,
            sizeBytes: meta.sizeBytes,
          })
        } catch (err) {
          return jsonResponse(
            {
              ok: false,
              errorCode: 'DOCX_EXPORT_FAILED',
              error: err instanceof Error ? err.message : String(err),
            },
            500,
          )
        }
      },
    },

    // 7. GET /api/gaip-translation/download?id=<uuid>
    {
      path: API_ROUTES.DOWNLOAD,
      methods: ['GET'],
      requestBody: 'buffered',
      async fetch(request: Request): Promise<Response> {
        if (request.method !== 'GET') {
          return jsonResponse({ ok: false, error: 'Method not allowed' }, 405)
        }
        const url = new URL(request.url, 'http://localhost')
        const id = url.searchParams.get('id')?.trim() ?? ''
        if (!id) {
          return jsonResponse(
            {
              ok: false,
              errorCode: 'MISSING_DOWNLOAD_ID',
              error: 'Thiếu tham số id tệp cần tải xuống.',
            },
            404,
          )
        }

        const found = await tempStore.get(id)
        if (!found) {
          return jsonResponse(
            {
              ok: false,
              errorCode: 'DOWNLOAD_NOT_FOUND',
              error: 'Tệp .docx không tồn tại, sai mã định dạng hoặc đã hết hạn tải xuống.',
            },
            404,
          )
        }

        return new Response(Buffer.from(found.buffer), {
          status: 200,
          headers: {
            'content-type': DOCX_MIME,
            'content-disposition': contentDispositionSafe(found.meta.fileName),
            'cache-control': 'no-store',
          },
        })
      },
    },
  ]
}

/**
 * Registers all 7 exact-path routes on `ctx.connection.fetch` and returns a composite disposer.
 */
export function registerTranslationRoutes(
  ctx: ConnectionContextLike,
  deps: TranslationRoutesDeps,
): () => Promise<void> {
  const routes = createTranslationRoutes(deps)
  const disposers = routes.map((route) => ctx.connection.fetch.register(route))
  return async () => {
    for (const dispose of disposers.reverse()) {
      await dispose()
    }
  }
}
