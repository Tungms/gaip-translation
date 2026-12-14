import { z } from 'zod'
import { buildDocxFromMarkdown, suggestDocxFileName } from '../docx/index.ts'
import {
  DEFAULT_MAX_BYTES,
  fetchPublicGoogleDocAsDocx,
  IngestError,
  type DnsLookupFn,
} from '../ingest/index.ts'
import {
  parseDocxRuleDocument,
  parseTextRuleDocument,
  RuleDocParseError,
} from '../rules/index.ts'
import {
  API_ROUTES,
  buildDownloadUrl,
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
  API_ROUTES.RULE_DOCS,
  API_ROUTES.RULE_DOCS_DETAIL,
  API_ROUTES.RULE_DOCS_UPLOAD,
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
      recoveryHint: 'Vui lòng kiểm tra lại định dạng tệp (.docx, .md, .txt) hoặc liên kết Google Docs công khai rồi thử lại.',
    },
    422,
  )
}

export interface TranslationRoutesDeps {
  ruleStore: RuleDocStore
  tempStore: TempDocxStore
  fetchImpl?: typeof fetch
  lookup?: DnsLookupFn
}

/**
 * Creates the 7 exact-path HTTP route definitions for `@sungroup/gaip-translation` v0.2.0.
 */
export function createTranslationRoutes(
  deps: TranslationRoutesDeps,
): ConnectionFetchRoute[] {
  const { ruleStore, tempStore, fetchImpl, lookup } = deps

  return [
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
          const existingDoc = data.replaceId
            ? await ruleStore.getDoc(data.replaceId)
            : null

          const preservedId = existingDoc?.id
          const preservedEnabled = existingDoc?.enabled
          const resolvedSourceLang = data.sourceLang ?? existingDoc?.sourceLang
          const resolvedTargetLang = data.targetLang ?? existingDoc?.targetLang
          const resolvedRole = data.role ?? existingDoc?.role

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
            doc: toRuleDocSummary(saved),
            docs,
          })
        } catch (err) {
          return mapUploadErrorToResponse(err)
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
