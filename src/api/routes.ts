import { z } from 'zod'
import { buildDocxFromMarkdown, suggestDocxFileName } from '../docx/index.ts'
import { isAbortError, translatePlainText } from '../engine/index.ts'
import {
  parseGlossaryCsv,
  parseGlossaryJson,
  resolveEffectiveRules,
} from '../rules/index.ts'
import {
  API_PREFIX,
  ContextProfileSchema,
  LanguageRuleSetSchema,
  type LlmTextRunner,
  type RuleStore,
  type TempDocxStore,
  type TranslationResultPayload,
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
  `${API_PREFIX}/rules`,
  `${API_PREFIX}/rules-delete`,
  `${API_PREFIX}/glossary-import`,
  `${API_PREFIX}/audit`,
  `${API_PREFIX}/test-translate`,
  `${API_PREFIX}/export-docx`,
  `${API_PREFIX}/download`,
] as const

const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

const rulesPostSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('language'),
    ruleSet: LanguageRuleSetSchema,
    summary: z.string().optional(),
  }),
  z.object({
    kind: z.literal('context'),
    langCode: z.string().trim().min(1),
    profile: ContextProfileSchema,
    summary: z.string().optional(),
  }),
])

const rulesDeleteSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('language'),
    langCode: z.string().trim().min(1),
  }),
  z.object({
    kind: z.literal('context'),
    langCode: z.string().trim().min(1),
    contextId: z.string().trim().min(1),
  }),
])

const glossaryImportSchema = z.object({
  langCode: z.string().trim().min(1),
  contextId: z.string().trim().min(1).optional(),
  format: z.enum(['csv', 'json']),
  mode: z.enum(['merge', 'replace']),
  content: z.string(),
})

const testTranslateSchema = z.object({
  text: z.string().trim().min(1, 'Nội dung cần dịch không được để trống.'),
  targetLang: z.string().trim().min(1, 'Thiếu mã ngôn ngữ đích.'),
  contextId: z.string().trim().min(1).optional(),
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

export interface TranslationRoutesDeps {
  ruleStore: RuleStore
  tempStore: TempDocxStore
  llm: LlmTextRunner
}

/**
 * Creates the 7 exact-path HTTP route definitions for `@sungroup/gaip-translation`.
 */
export function createTranslationRoutes(
  deps: TranslationRoutesDeps,
): ConnectionFetchRoute[] {
  const { ruleStore, tempStore, llm } = deps

  return [
    // 1. GET & POST /api/gaip-translation/rules
    {
      path: `${API_PREFIX}/rules`,
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      async fetch(request: Request): Promise<Response> {
        const actorEmail = extractActorEmail(request.headers)

        if (request.method === 'GET') {
          try {
            const languages = await ruleStore.listLanguages()
            return jsonResponse({
              ok: true,
              backend: ruleStore.getBackendKind(),
              actorEmail,
              languages,
            })
          } catch (err) {
            return jsonResponse(
              {
                ok: false,
                errorCode: 'RULES_READ_FAILED',
                error: err instanceof Error ? err.message : String(err),
              },
              500,
            )
          }
        }

        if (request.method === 'POST') {
          const parsedBody = await readJsonBody(request)
          if (!parsedBody.ok) return parsedBody.response

          const validated = rulesPostSchema.safeParse(parsedBody.data)
          if (!validated.success) {
            return jsonResponse(
              {
                ok: false,
                errorCode: 'VALIDATION_ERROR',
                error: `Dữ liệu quy tắc không hợp lệ: ${formatZodError(validated.error)}`,
              },
              400,
            )
          }

          try {
            if (validated.data.kind === 'language') {
              await ruleStore.upsertLanguage(
                validated.data.ruleSet,
                actorEmail,
                validated.data.summary,
              )
            } else {
              await ruleStore.upsertContext(
                validated.data.langCode,
                validated.data.profile,
                actorEmail,
                validated.data.summary,
              )
            }
            const languages = await ruleStore.listLanguages()
            return jsonResponse({ ok: true, languages })
          } catch (err) {
            return jsonResponse(
              {
                ok: false,
                errorCode: 'RULES_WRITE_FAILED',
                error: err instanceof Error ? err.message : String(err),
              },
              400,
            )
          }
        }

        return jsonResponse({ ok: false, error: 'Method not allowed' }, 405)
      },
    },

    // 2. POST /api/gaip-translation/rules-delete
    {
      path: `${API_PREFIX}/rules-delete`,
      methods: ['POST'],
      requestBody: 'buffered',
      async fetch(request: Request): Promise<Response> {
        if (request.method !== 'POST') {
          return jsonResponse({ ok: false, error: 'Method not allowed' }, 405)
        }
        const actorEmail = extractActorEmail(request.headers)
        const parsedBody = await readJsonBody(request)
        if (!parsedBody.ok) return parsedBody.response

        const validated = rulesDeleteSchema.safeParse(parsedBody.data)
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
          if (validated.data.kind === 'language') {
            await ruleStore.deleteLanguage(validated.data.langCode, actorEmail)
          } else {
            await ruleStore.deleteContext(
              validated.data.langCode,
              validated.data.contextId,
              actorEmail,
            )
          }
          const languages = await ruleStore.listLanguages()
          return jsonResponse({ ok: true, languages })
        } catch (err) {
          return jsonResponse(
            {
              ok: false,
              errorCode: 'RULES_DELETE_FAILED',
              error: err instanceof Error ? err.message : String(err),
            },
            500,
          )
        }
      },
    },

    // 3. POST /api/gaip-translation/glossary-import
    {
      path: `${API_PREFIX}/glossary-import`,
      methods: ['POST'],
      requestBody: 'buffered',
      async fetch(request: Request): Promise<Response> {
        if (request.method !== 'POST') {
          return jsonResponse({ ok: false, error: 'Method not allowed' }, 405)
        }
        const actorEmail = extractActorEmail(request.headers)
        const parsedBody = await readJsonBody(request)
        if (!parsedBody.ok) return parsedBody.response

        const validated = glossaryImportSchema.safeParse(parsedBody.data)
        if (!validated.success) {
          return jsonResponse(
            {
              ok: false,
              errorCode: 'VALIDATION_ERROR',
              error: `Tham số nhập Glossary không hợp lệ: ${formatZodError(validated.error)}`,
            },
            400,
          )
        }

        const { langCode, contextId, format, mode, content } = validated.data
        const parseResult =
          format === 'csv'
            ? parseGlossaryCsv(content)
            : parseGlossaryJson(content)

        if (!parseResult.ok) {
          return jsonResponse(
            {
              ok: false,
              error:
                parseResult.errors[0]?.message ??
                'Nội dung Glossary không hợp lệ.',
              errors: parseResult.errors,
            },
            400,
          )
        }

        try {
          const stats = await ruleStore.importGlossary(
            langCode,
            contextId,
            parseResult.entries,
            mode,
            actorEmail,
          )
          const languages = await ruleStore.listLanguages()
          return jsonResponse({ ok: true, stats, languages })
        } catch (err) {
          return jsonResponse(
            {
              ok: false,
              error: err instanceof Error ? err.message : String(err),
            },
            400,
          )
        }
      },
    },

    // 4. GET /api/gaip-translation/audit
    {
      path: `${API_PREFIX}/audit`,
      methods: ['GET'],
      requestBody: 'buffered',
      async fetch(request: Request): Promise<Response> {
        if (request.method !== 'GET') {
          return jsonResponse({ ok: false, error: 'Method not allowed' }, 405)
        }
        try {
          const url = new URL(request.url, 'http://localhost')
          const rawLimit = Number(url.searchParams.get('limit') ?? '50')
          const limit = Number.isFinite(rawLimit)
            ? Math.max(1, Math.min(200, Math.floor(rawLimit)))
            : 50
          const entries = await ruleStore.listAudit(limit)
          return jsonResponse({ ok: true, entries })
        } catch (err) {
          return jsonResponse(
            {
              ok: false,
              errorCode: 'AUDIT_READ_FAILED',
              error: err instanceof Error ? err.message : String(err),
            },
            500,
          )
        }
      },
    },

    // 5. POST /api/gaip-translation/test-translate
    {
      path: `${API_PREFIX}/test-translate`,
      methods: ['POST'],
      requestBody: 'buffered',
      async fetch(request: Request): Promise<Response> {
        if (request.method !== 'POST') {
          return jsonResponse({ ok: false, error: 'Method not allowed' }, 405)
        }
        const parsedBody = await readJsonBody(request)
        if (!parsedBody.ok) return parsedBody.response

        const validated = testTranslateSchema.safeParse(parsedBody.data)
        if (!validated.success) {
          const payload: TranslationResultPayload = {
            ok: false,
            errorCode: 'VALIDATION_ERROR',
            error: formatZodError(validated.error),
          }
          return jsonResponse(payload, 400)
        }

        const { text, targetLang, contextId } = validated.data
        try {
          const languages = await ruleStore.listLanguages()
          const rules = resolveEffectiveRules(languages, targetLang, {
            contextId,
            sourceText: text,
          })
          const { translatedText, postCheck } = await translatePlainText(
            llm,
            text,
            rules,
            request.signal,
          )

          const payload: TranslationResultPayload = {
            ok: true,
            sourceType: 'text',
            targetLang: rules.langCode,
            targetLangName: rules.displayName,
            ...(rules.contextId ? { contextId: rules.contextId } : {}),
            ...(rules.contextName ? { contextName: rules.contextName } : {}),
            hasRuleSet: rules.hasRuleSet,
            translatedText,
            postCheck,
            ...(!rules.hasRuleSet
              ? {
                  notice: `Ngôn ngữ "${rules.langCode}" chưa có bộ quy tắc đang bật; bản dịch sử dụng chế độ dịch chuẩn chung.`,
                }
              : {}),
          }
          return jsonResponse(payload)
        } catch (err) {
          const aborted = isAbortError(err)
          const payload: TranslationResultPayload = {
            ok: false,
            errorCode: aborted ? 'ABORTED' : 'TRANSLATION_FAILED',
            error: aborted
              ? 'Yêu cầu dịch thử đã bị hủy.'
              : err instanceof Error
                ? err.message
                : String(err),
          }
          return jsonResponse(payload, aborted ? 499 : 500)
        }
      },
    },

    // 6. POST /api/gaip-translation/export-docx
    {
      path: `${API_PREFIX}/export-docx`,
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
      path: `${API_PREFIX}/download`,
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
