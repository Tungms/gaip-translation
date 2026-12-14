import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  contentDispositionSafe,
  createTranslationRoutes,
  extractActorEmail,
  registerTranslationRoutes,
  TRANSLATION_ROUTE_PATHS,
  type ConnectionFetchRoute,
} from '../src/api/routes.ts'
import { FileTempDocxStore } from '../src/docx/index.ts'
import { HybridRuleStore } from '../src/storage/index.ts'
import type { LlmTextRunner } from '../src/types.ts'

describe('extractActorEmail & contentDispositionSafe', () => {
  it('extracts IAP email stripping accounts.google.com: prefix', () => {
    const h = new Headers({
      'x-goog-authenticated-user-email': 'accounts.google.com:editor@sungroup.com.vn',
      'x-forwarded-email': 'other@sungroup.com.vn',
    })
    expect(extractActorEmail(h)).toBe('editor@sungroup.com.vn')
  })

  it('falls back to x-forwarded-email, x-auth-request-email, then local-user', () => {
    expect(
      extractActorEmail(new Headers({ 'x-forwarded-email': 'proxy@sungroup.com.vn' })),
    ).toBe('proxy@sungroup.com.vn')
    expect(
      extractActorEmail(new Headers({ 'x-auth-request-email': 'oauth@sungroup.com.vn' })),
    ).toBe('oauth@sungroup.com.vn')
    expect(extractActorEmail(new Headers())).toBe('local-user')
  })

  it('builds RFC-5987 Content-Disposition with ASCII fallback and UTF-8 filename*', () => {
    const cd = contentDispositionSafe('Báo cáo Sun Group_en.docx')
    expect(cd).toContain('attachment; filename="Bao_cao_Sun_Group_en.docx"')
    expect(cd).toContain("filename*=UTF-8''")
    expect(cd).toContain(encodeURIComponent('Báo cáo Sun Group_en.docx'))
  })
})

describe('Host exact-path API routes (/api/gaip-translation/*)', () => {
  let tmpDir: string
  let ruleStore: HybridRuleStore
  let tempStore: FileTempDocxStore
  let routeMap: Map<string, ConnectionFetchRoute>
  let mockLlm: LlmTextRunner

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'gaip-tr-routes-'))
    ruleStore = new HybridRuleStore({
      config: { storageMode: 'local' },
      localFilePath: path.join(tmpDir, 'state.json'),
      seedDefaults: true,
    })
    await ruleStore.init()
    tempStore = new FileTempDocxStore({
      baseDir: path.join(tmpDir, 'tmp-docx'),
      ttlMs: 60_000,
    })
    mockLlm = {
      generateText: vi.fn(async ({ prompt }) => `Translated: ${prompt}`),
    }

    const routes = createTranslationRoutes({
      ruleStore,
      tempStore,
      llm: mockLlm,
    })
    routeMap = new Map(routes.map((r) => [r.path, r]))
  })

  afterEach(async () => {
    await ruleStore.close()
    await fs.rm(tmpDir, { recursive: true, force: true })
  })

  it('registers all 7 exact paths and disposes in reverse order', async () => {
    const registered: string[] = []
    const disposed: string[] = []
    const disposeAll = registerTranslationRoutes(
      {
        connection: {
          fetch: {
            register(route) {
              registered.push(route.path)
              return () => {
                disposed.push(route.path)
              }
            },
          },
        },
      },
      { ruleStore, tempStore, llm: mockLlm },
    )

    expect(registered).toEqual([...TRANSLATION_ROUTE_PATHS])
    await disposeAll()
    expect(disposed).toEqual([...TRANSLATION_ROUTE_PATHS].reverse())
  })

  it('GET/POST /rules & GET /audit record IAP actorEmail and Desktop fallback', async () => {
    const rulesRoute = routeMap.get('/api/gaip-translation/rules')!
    const auditRoute = routeMap.get('/api/gaip-translation/audit')!

    const getRes = await rulesRoute.fetch(
      new Request('http://localhost/api/gaip-translation/rules', {
        method: 'GET',
        headers: {
          'x-goog-authenticated-user-email': 'accounts.google.com:alice@sungroup.com.vn',
        },
      }),
    )
    expect(getRes.status).toBe(200)
    expect(getRes.headers.get('cache-control')).toBe('no-store')
    const getBody = (await getRes.json()) as {
      ok: boolean
      backend: string
      actorEmail: string
      languages: Array<{ langCode: string }>
    }
    expect(getBody.ok).toBe(true)
    expect(getBody.backend).toBe('local')
    expect(getBody.actorEmail).toBe('alice@sungroup.com.vn')
    expect(getBody.languages.map((l) => l.langCode)).toContain('en')

    // Create a new language with IAP header
    const postLangRes = await rulesRoute.fetch(
      new Request('http://localhost/api/gaip-translation/rules', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-authenticated-user-email': 'accounts.google.com:alice@sungroup.com.vn',
        },
        body: JSON.stringify({
          kind: 'language',
          ruleSet: {
            langCode: 'ja',
            displayName: '日本語',
            enabled: true,
            styleGuidelines: ['Polite desu/masu form'],
            formattingRules: [],
            doNotUse: [],
            glossary: [],
            examples: [],
            contexts: [],
            updatedBy: 'placeholder',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        }),
      }),
    )
    expect(postLangRes.status).toBe(200)
    const postLangBody = (await postLangRes.json()) as {
      ok: boolean
      languages: Array<{ langCode: string; updatedBy: string }>
    }
    expect(postLangBody.ok).toBe(true)
    const ja = postLangBody.languages.find((l) => l.langCode === 'ja')
    expect(ja?.updatedBy).toBe('alice@sungroup.com.vn')

    // Upsert a context without headers -> local-user
    const postCtxRes = await rulesRoute.fetch(
      new Request('http://localhost/api/gaip-translation/rules', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: 'context',
          langCode: 'ja',
          profile: {
            id: 'tourism',
            name: 'Du lịch',
            triggerKeywords: ['du lịch', 'resort'],
            extraStyleGuidelines: ['Warm hospitality tone'],
            extraFormattingRules: [],
            glossaryOverrides: [],
            doNotUseOverrides: [],
            examples: [],
            updatedBy: 'placeholder',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        }),
      }),
    )
    expect(postCtxRes.status).toBe(200)

    const auditRes = await auditRoute.fetch(
      new Request('http://localhost/api/gaip-translation/audit?limit=10', {
        method: 'GET',
      }),
    )
    expect(auditRes.status).toBe(200)
    const auditBody = (await auditRes.json()) as {
      ok: boolean
      entries: Array<{ actorEmail: string; langCode: string; contextId?: string }>
    }
    expect(auditBody.ok).toBe(true)
    expect(auditBody.entries[0]?.actorEmail).toBe('local-user')
    expect(auditBody.entries[0]?.contextId).toBe('tourism')
    expect(auditBody.entries[1]?.actorEmail).toBe('alice@sungroup.com.vn')
  })

  it('POST /rules-delete removes context and language cleanly', async () => {
    const deleteRoute = routeMap.get('/api/gaip-translation/rules-delete')!
    const delCtx = await deleteRoute.fetch(
      new Request('http://localhost/api/gaip-translation/rules-delete', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-email': 'bob@sungroup.com.vn',
        },
        body: JSON.stringify({ kind: 'context', langCode: 'en', contextId: 'pr' }),
      }),
    )
    expect(delCtx.status).toBe(200)

    const delLang = await deleteRoute.fetch(
      new Request('http://localhost/api/gaip-translation/rules-delete', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind: 'language', langCode: 'vi' }),
      }),
    )
    expect(delLang.status).toBe(200)
    const body = (await delLang.json()) as {
      ok: boolean
      languages: Array<{ langCode: string }>
    }
    expect(body.languages.some((l) => l.langCode === 'vi')).toBe(false)
  })

  it('POST /glossary-import validates CSV/JSON and returns 400 with line errors on bad input', async () => {
    const importRoute = routeMap.get('/api/gaip-translation/glossary-import')!

    const badRes = await importRoute.fetch(
      new Request('http://localhost/api/gaip-translation/glossary-import', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          langCode: 'en',
          format: 'csv',
          mode: 'merge',
          content: 'source,target,keepOriginal\nSun World,,false',
        }),
      }),
    )
    expect(badRes.status).toBe(400)
    const badBody = (await badRes.json()) as {
      ok: boolean
      error: string
      errors?: Array<{ line: number; message: string }>
    }
    expect(badBody.ok).toBe(false)
    expect(badBody.errors?.[0]?.line).toBe(2)

    const okRes = await importRoute.fetch(
      new Request('http://localhost/api/gaip-translation/glossary-import', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          langCode: 'en',
          format: 'csv',
          mode: 'merge',
          content: 'source,target,keepOriginal,caseSensitive,note\nCáp treo Hòn Thơm,Hon Thom Cable Car,false,false,Phu Quoc',
        }),
      }),
    )
    expect(okRes.status).toBe(200)
    const okBody = (await okRes.json()) as {
      ok: boolean
      stats: { added: number }
    }
    expect(okBody.ok).toBe(true)
    expect(okBody.stats.added).toBe(1)
  })

  it('POST /test-translate runs effective rules + LLM + post-check', async () => {
    const testRoute = routeMap.get('/api/gaip-translation/test-translate')!
    const res = await testRoute.fetch(
      new Request('http://localhost/api/gaip-translation/test-translate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          text: 'Sun Group ra mắt dự án mới.',
          targetLang: 'en',
        }),
      }),
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      ok: true
      targetLang: string
      hasRuleSet: boolean
      translatedText: string
      postCheck: { passed: boolean }
    }
    expect(body.ok).toBe(true)
    expect(body.targetLang).toBe('en')
    expect(body.hasRuleSet).toBe(true)
    expect(body.translatedText).toContain('Sun Group')
    expect(body.postCheck.passed).toBe(true)
  })

  it('POST /export-docx and GET /download serve valid binary DOCX and reject invalid/traversal IDs', async () => {
    const exportRoute = routeMap.get('/api/gaip-translation/export-docx')!
    const downloadRoute = routeMap.get('/api/gaip-translation/download')!

    const expRes = await exportRoute.fetch(
      new Request('http://localhost/api/gaip-translation/export-docx', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title: 'Thông cáo báo chí',
          contentMarkdown: '# Sun Group\n\nNội dung bản dịch.',
          targetLang: 'en',
        }),
      }),
    )
    expect(expRes.status).toBe(200)
    expect(expRes.headers.get('cache-control')).toBe('no-store')
    const expBody = (await expRes.json()) as {
      ok: true
      downloadId: string
      fileName: string
      sizeBytes: number
    }
    expect(expBody.ok).toBe(true)
    expect(expBody.fileName).toMatch(/_en\.docx$/)
    expect(expBody.sizeBytes).toBeGreaterThan(100)

    const dlRes = await downloadRoute.fetch(
      new Request(`http://localhost/api/gaip-translation/download?id=${expBody.downloadId}`, {
        method: 'GET',
      }),
    )
    expect(dlRes.status).toBe(200)
    expect(dlRes.headers.get('content-type')).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    )
    expect(dlRes.headers.get('content-disposition')).toContain('attachment;')
    expect(dlRes.headers.get('cache-control')).toBe('no-store')
    const bytes = new Uint8Array(await dlRes.arrayBuffer())
    // ZIP magic bytes PK\x03\x04
    expect(bytes[0]).toBe(0x50)
    expect(bytes[1]).toBe(0x4b)
    expect(bytes[2]).toBe(0x03)
    expect(bytes[3]).toBe(0x04)

    // Path traversal / invalid UUID -> 404
    const traversalRes = await downloadRoute.fetch(
      new Request('http://localhost/api/gaip-translation/download?id=../../etc/passwd', {
        method: 'GET',
      }),
    )
    expect(traversalRes.status).toBe(404)

    // Non-existent valid UUID -> 404
    const missingRes = await downloadRoute.fetch(
      new Request(
        'http://localhost/api/gaip-translation/download?id=00000000-0000-4000-8000-000000000000',
        { method: 'GET' },
      ),
    )
    expect(missingRes.status).toBe(404)
  })
})
