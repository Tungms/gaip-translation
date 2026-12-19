import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { strToU8, zipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  contentDispositionSafe,
  createTranslationRoutes,
  extractActorEmail,
  registerTranslationRoutes,
  TRANSLATION_ROUTE_PATHS,
  type ConnectionFetchRoute,
} from '../src/api/routes.ts'
import { buildDocxFromMarkdown, FileTempDocxStore } from '../src/docx/index.ts'
import { HybridRuleDocStore } from '../src/storage/index.ts'
import { API_ROUTES } from '../src/types.ts'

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

describe('Host exact-path API routes v0.2.0 (/api/gaip-translation/*)', () => {
  let tmpDir: string
  let ruleStore: HybridRuleDocStore
  let tempStore: FileTempDocxStore
  let routeMap: Map<string, ConnectionFetchRoute>
  let sampleDocxBytes: Uint8Array

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'gaip-tr-routes-'))
    ruleStore = new HybridRuleDocStore({
      config: { storageMode: 'local' },
      filePath: path.join(tmpDir, 'rule-docs.json'),
    })
    await ruleStore.init()
    tempStore = new FileTempDocxStore({
      baseDir: path.join(tmpDir, 'tmp-docx'),
      ttlMs: 60_000,
    })

    sampleDocxBytes = await buildDocxFromMarkdown({
      title: 'Guide dịch Việt – Anh',
      contentMarkdown: [
        '# Quy tắc cốt lõi',
        '',
        'Hỗ trợ MODE: NEWS và MODE: TRAVEL. Ghi `NOTES TO VERIFY` nếu cần kiểm chứng.',
        '',
        '## Bảng thuật ngữ (Glossary)',
        '',
        '| Tiếng Việt | Tiếng Anh | Tránh dùng |',
        '| --- | --- | --- |',
        '| Tập đoàn Sun Group | Sun Group | Sun Corporation |',
        '| Thị trấn Hoàng Hôn | Sunset Town | Evening Town |',
      ].join('\n'),
      targetLang: 'en',
    })

    const publicLookup = vi.fn(async () => [{ address: '93.184.216.34', family: 4 }])
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('docs.google.com/document/d/guide123/export?format=docx')) {
        return new Response(Buffer.from(sampleDocxBytes), {
          status: 200,
          headers: {
            'content-type':
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'content-disposition': 'attachment; filename="Google_Guide_VI_EN.docx"',
          },
        })
      }
      if (url.includes('docs.google.com/document/d/locked999/export')) {
        return new Response('<html><body>Sign in - Google Accounts</body></html>', {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        })
      }
      return new Response('Not found', { status: 404 })
    })

    const routes = createTranslationRoutes({
      ruleStore,
      tempStore,
      fetchImpl: mockFetch as unknown as typeof fetch,
      lookup: publicLookup,
    })
    routeMap = new Map(routes.map((r) => [r.path, r]))
  })

  afterEach(async () => {
    await ruleStore.close()
    await fs.rm(tmpDir, { recursive: true, force: true })
  })

  it('registers all 7 exact v0.2.0 paths and disposes in reverse order', async () => {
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
      { ruleStore, tempStore },
    )

    expect(registered).toEqual([...TRANSLATION_ROUTE_PATHS])
    await disposeAll()
    expect(disposed).toEqual([...TRANSLATION_ROUTE_PATHS].reverse())
  })

  it('supports full lifecycle: upload (.docx, .md, Google Docs) -> list -> detail -> replace -> toggle -> delete', async () => {
    const listRoute = routeMap.get(API_ROUTES.RULE_DOCS)!
    const detailRoute = routeMap.get(API_ROUTES.RULE_DOCS_DETAIL)!
    const uploadRoute = routeMap.get(API_ROUTES.RULE_DOCS_UPLOAD)!
    const toggleRoute = routeMap.get(API_ROUTES.RULE_DOCS_TOGGLE)!
    const deleteRoute = routeMap.get(API_ROUTES.RULE_DOCS_DELETE)!

    // 1. Initial empty list with IAP actorEmail
    const emptyRes = await listRoute.fetch(
      new Request(`http://localhost${API_ROUTES.RULE_DOCS}`, {
        method: 'GET',
        headers: {
          'x-goog-authenticated-user-email': 'accounts.google.com:alice@sungroup.com.vn',
        },
      }),
    )
    expect(emptyRes.status).toBe(200)
    expect(emptyRes.headers.get('cache-control')).toBe('no-store')
    const emptyJson = (await emptyRes.json()) as {
      ok: boolean
      backend: string
      actorEmail: string
      docs: unknown[]
    }
    expect(emptyJson.ok).toBe(true)
    expect(emptyJson.backend).toBe('local')
    expect(emptyJson.actorEmail).toBe('alice@sungroup.com.vn')
    expect(emptyJson.docs).toEqual([])

    // 2. Upload .docx via contentBase64
    const docxUploadRes = await uploadRoute.fetch(
      new Request(`http://localhost${API_ROUTES.RULE_DOCS_UPLOAD}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-authenticated-user-email': 'accounts.google.com:alice@sungroup.com.vn',
        },
        body: JSON.stringify({
          fileName: 'Guide_VI_EN.docx',
          sourceLang: 'vi',
          targetLang: 'en',
          role: 'rule',
          contentBase64: Buffer.from(sampleDocxBytes).toString('base64'),
        }),
      }),
    )
    expect(docxUploadRes.status).toBe(200)
    const docxJson = (await docxUploadRes.json()) as {
      ok: boolean
      doc: {
        id: string
        format: string
        tablesCount: number
        detectedModes: string[]
        updatedBy: string
      }
      docs: Array<{ id: string }>
    }
    expect(docxJson.ok).toBe(true)
    expect(docxJson.doc.format).toBe('docx')
    expect(docxJson.doc.tablesCount).toBeGreaterThanOrEqual(1)
    expect(docxJson.doc.detectedModes).toEqual(expect.arrayContaining(['NEWS', 'TRAVEL']))
    expect(docxJson.doc.updatedBy).toBe('alice@sungroup.com.vn')
    expect(docxJson.docs).toHaveLength(1)

    const docId = docxJson.doc.id

    // 3. Detail endpoint returns full doc (and 404 on unknown id)
    const detailRes = await detailRoute.fetch(
      new Request(`http://localhost${API_ROUTES.RULE_DOCS_DETAIL}?id=${encodeURIComponent(docId)}`),
    )
    expect(detailRes.status).toBe(200)
    const detailJson = (await detailRes.json()) as {
      ok: boolean
      doc: { id: string; rawMarkdown: string; sections: unknown[] }
    }
    expect(detailJson.ok).toBe(true)
    expect(detailJson.doc.id).toBe(docId)
    expect(detailJson.doc.rawMarkdown).toContain('Sunset Town')

    const missingDetailRes = await detailRoute.fetch(
      new Request(`http://localhost${API_ROUTES.RULE_DOCS_DETAIL}?id=non-existent`),
    )
    expect(missingDetailRes.status).toBe(404)

    // 4. Toggle enabled=false -> persists and updates actorEmail
    const toggleRes = await toggleRoute.fetch(
      new Request(`http://localhost${API_ROUTES.RULE_DOCS_TOGGLE}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-email': 'bob@sungroup.com.vn',
        },
        body: JSON.stringify({ id: docId, enabled: false }),
      }),
    )
    expect(toggleRes.status).toBe(200)
    const toggleJson = (await toggleRes.json()) as {
      ok: boolean
      docs: Array<{ id: string; enabled: boolean; updatedBy: string }>
    }
    expect(toggleJson.docs[0].enabled).toBe(false)
    expect(toggleJson.docs[0].updatedBy).toBe('bob@sungroup.com.vn')

    // 5. Replace existing doc via replaceId -> preserves id, enabled=false, sourceLang, targetLang, role
    const replaceRes = await uploadRoute.fetch(
      new Request(`http://localhost${API_ROUTES.RULE_DOCS_UPLOAD}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          replaceId: docId,
          fileName: 'Guide_VI_EN_v2.md',
          contentText: '# Updated Guide\n\nAlways keep Sun Group unchanged.',
        }),
      }),
    )
    expect(replaceRes.status).toBe(200)
    const replaceJson = (await replaceRes.json()) as {
      ok: boolean
      doc: { id: string; enabled: boolean; sourceLang: string; targetLang: string; format: string }
      docs: Array<{ id: string }>
    }
    expect(replaceJson.doc.id).toBe(docId)
    expect(replaceJson.doc.enabled).toBe(false)
    expect(replaceJson.doc.sourceLang).toBe('vi')
    expect(replaceJson.doc.targetLang).toBe('en')
    expect(replaceJson.doc.format).toBe('md')
    expect(replaceJson.docs).toHaveLength(1)

    // 6. Upload from public Google Docs URL
    const gdocRes = await uploadRoute.fetch(
      new Request(`http://localhost${API_ROUTES.RULE_DOCS_UPLOAD}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          googleDocsUrl: 'https://docs.google.com/document/d/guide123/edit',
          sourceLang: 'vi',
          targetLang: 'en',
        }),
      }),
    )
    expect(gdocRes.status).toBe(200)
    const gdocJson = (await gdocRes.json()) as {
      ok: boolean
      doc: { format: string; sourceUrl?: string }
      docs: Array<{ id: string }>
    }
    expect(gdocJson.doc.format).toBe('gdocs')
    expect(gdocJson.doc.sourceUrl).toContain('guide123')
    expect(gdocJson.docs).toHaveLength(2)

    // 7. Delete first doc
    const delRes = await deleteRoute.fetch(
      new Request(`http://localhost${API_ROUTES.RULE_DOCS_DELETE}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: docId }),
      }),
    )
    expect(delRes.status).toBe(200)
    const delJson = (await delRes.json()) as { ok: boolean; docs: Array<{ id: string }> }
    expect(delJson.ok).toBe(true)
    expect(delJson.docs).toHaveLength(1)
  })

  it('rejects legacy .doc, corrupted ZIP, private Google Docs, and SSRF URLs with recoveryHint', async () => {
    const uploadRoute = routeMap.get(API_ROUTES.RULE_DOCS_UPLOAD)!

    // Legacy .doc magic bytes (OLE2)
    const ole2 = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
    const legacyRes = await uploadRoute.fetch(
      new Request(`http://localhost${API_ROUTES.RULE_DOCS_UPLOAD}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          fileName: 'old-guide.doc',
          contentBase64: ole2.toString('base64'),
        }),
      }),
    )
    expect(legacyRes.status).toBe(422)
    const legacyJson = (await legacyRes.json()) as {
      ok: boolean
      errorCode: string
      recoveryHint?: string
    }
    expect(legacyJson.ok).toBe(false)
    expect(legacyJson.errorCode).toBe('LEGACY_DOC_UNSUPPORTED')
    expect(legacyJson.recoveryHint).toBeTruthy()

    // Corrupted ZIP
    const badZipRes = await uploadRoute.fetch(
      new Request(`http://localhost${API_ROUTES.RULE_DOCS_UPLOAD}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          fileName: 'broken.docx',
          contentBase64: Buffer.from('not-a-zip-file').toString('base64'),
        }),
      }),
    )
    expect(badZipRes.status).toBe(422)
    const badZipJson = (await badZipRes.json()) as { ok: boolean; errorCode: string; recoveryHint?: string }
    expect(badZipJson.errorCode).toBe('INVALID_DOCX')
    expect(badZipJson.recoveryHint).toBeTruthy()

    // Private Google Docs
    const privRes = await uploadRoute.fetch(
      new Request(`http://localhost${API_ROUTES.RULE_DOCS_UPLOAD}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          googleDocsUrl: 'https://docs.google.com/document/d/locked999/edit',
        }),
      }),
    )
    expect(privRes.status).toBe(422)
    const privJson = (await privRes.json()) as { ok: boolean; errorCode: string; recoveryHint?: string }
    expect(privJson.errorCode).toBe('GDOCS_PRIVATE_OR_UNAVAILABLE')
    expect(privJson.recoveryHint).toBeTruthy()

    // SSRF internal URL
    const ssrfRes = await uploadRoute.fetch(
      new Request(`http://localhost${API_ROUTES.RULE_DOCS_UPLOAD}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          googleDocsUrl: 'http://169.254.169.254/latest/meta-data/',
        }),
      }),
    )
    expect(ssrfRes.status).toBe(400)
    const ssrfJson = (await ssrfRes.json()) as { ok: boolean; errorCode: string }
    expect(ssrfJson.ok).toBe(false)
  })

  it('POST /export-docx and GET /download serve valid binary DOCX and reject invalid/traversal IDs', async () => {
    const exportRoute = routeMap.get(API_ROUTES.EXPORT_DOCX)!
    const downloadRoute = routeMap.get(API_ROUTES.DOWNLOAD)!

    const expRes = await exportRoute.fetch(
      new Request(`http://localhost${API_ROUTES.EXPORT_DOCX}`, {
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
      new Request(`http://localhost${API_ROUTES.DOWNLOAD}?id=${expBody.downloadId}`, {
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
    expect(bytes[0]).toBe(0x50)
    expect(bytes[1]).toBe(0x4b)
    expect(bytes[2]).toBe(0x03)
    expect(bytes[3]).toBe(0x04)

    // Path traversal / invalid UUID -> 404
    const traversalRes = await downloadRoute.fetch(
      new Request(`http://localhost${API_ROUTES.DOWNLOAD}?id=../../etc/passwd`),
    )
    expect(traversalRes.status).toBe(404)

    // Non-existent valid UUID -> 404
    const missingRes = await downloadRoute.fetch(
      new Request(
        `http://localhost${API_ROUTES.DOWNLOAD}?id=00000000-0000-4000-8000-000000000000`,
      ),
    )
    expect(missingRes.status).toBe(404)
  })

  it('supports .xlsx upload, .zip batch upload, zip-slip 400 rejection, and POST /rule-docs-update', async () => {
    const uploadRoute = routeMap.get(API_ROUTES.RULE_DOCS_UPLOAD)!
    const updateRoute = routeMap.get(API_ROUTES.RULE_DOCS_UPDATE)!

    // 1. Upload .xlsx
    const xlsxBytes = zipSync({
      'xl/workbook.xml': strToU8(
        `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Glossary" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      ),
      'xl/_rels/workbook.xml.rels': strToU8(
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>`,
      ),
      'xl/worksheets/sheet1.xml': strToU8(
        `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Tiếng Việt</t></is></c><c r="B1" t="inlineStr"><is><t>Tiếng Thái (TH)</t></is></c><c r="C1" t="inlineStr"><is><t>Tiếng Ả Rập (AR)</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Đảo Phú Quốc</t></is></c><c r="B2" t="inlineStr"><is><t>เกาะฟูก๊วก</t></is></c><c r="C2" t="inlineStr"><is><t>جزيرة فو كووك</t></is></c></row></sheetData></worksheet>`,
      ),
    })

    const xlsxRes = await uploadRoute.fetch(
      new Request(`http://localhost${API_ROUTES.RULE_DOCS_UPLOAD}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          fileName: 'international-glossary.xlsx',
          autoDetectLang: true,
          contentBase64: Buffer.from(xlsxBytes).toString('base64'),
        }),
      }),
    )
    expect(xlsxRes.status).toBe(200)
    const xlsxJson = (await xlsxRes.json()) as {
      ok: boolean
      doc: { id: string; format: string; sourceLang: string; targetLang: string; termsCount: number }
    }
    expect(xlsxJson.ok).toBe(true)
    expect(xlsxJson.doc.format).toBe('xlsx')
    expect(xlsxJson.doc.sourceLang).toBe('vi')
    expect(xlsxJson.doc.targetLang).toBe('all')
    expect(xlsxJson.doc.termsCount).toBe(1)

    // 2. Upload .zip package
    const zipBytes = zipSync({
      'SKILL.md': strToU8('# Skill'),
      'references/vi-th-guide.md': strToU8('# Thai Guide\n| Tiếng Việt | Tiếng Thái |\n| --- | --- |\n| Cầu Hôn | สะพานแห่งความรัก |'),
      'references/vi-zh-hant-guide.md': strToU8('# Traditional Chinese Guide\n| Tiếng Việt | Tiếng Trung Phồn thể |\n| --- | --- |\n| Cầu Hôn | 愛之橋 |'),
    })
    const zipRes = await uploadRoute.fetch(
      new Request(`http://localhost${API_ROUTES.RULE_DOCS_UPLOAD}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          fileName: 'multilang-pack.zip',
          autoDetectLang: true,
          contentBase64: Buffer.from(zipBytes).toString('base64'),
        }),
      }),
    )
    expect(zipRes.status).toBe(200)
    const zipJson = (await zipRes.json()) as {
      ok: boolean
      isBatch: boolean
      report: { imported: Array<{ fileName: string; targetLang: string }>; skipped: Array<{ fileName: string }> }
      docs: Array<{ id: string }>
    }
    expect(zipJson.ok).toBe(true)
    expect(zipJson.isBatch).toBe(true)
    expect(zipJson.report.imported).toHaveLength(2)
    expect(zipJson.report.skipped).toHaveLength(1)
    expect(zipJson.docs).toHaveLength(3)

    // 3. Zip-slip traversal rejected with 400
    const maliciousZip = zipSync({
      '../escape.md': strToU8('# Evil'),
    })
    const evilRes = await uploadRoute.fetch(
      new Request(`http://localhost${API_ROUTES.RULE_DOCS_UPLOAD}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          fileName: 'evil.zip',
          contentBase64: Buffer.from(maliciousZip).toString('base64'),
        }),
      }),
    )
    expect(evilRes.status).toBe(400)
    const evilJson = (await evilRes.json()) as { ok: boolean; errorCode: string }
    expect(evilJson.ok).toBe(false)
    expect(evilJson.errorCode).toBe('ZIP_PATH_TRAVERSAL')

    // 4. POST /rule-docs-update edits metadata cleanly
    const updateRes = await updateRoute.fetch(
      new Request(`http://localhost${API_ROUTES.RULE_DOCS_UPDATE}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-email': 'reviewer@sungroup.com.vn',
        },
        body: JSON.stringify({
          id: xlsxJson.doc.id,
          title: 'Bảng Thuật Ngữ Quốc Tế (Excel)',
          sourceLang: 'vi',
          targetLang: 'all',
          role: 'reference',
        }),
      }),
    )
    expect(updateRes.status).toBe(200)
    const updateJson = (await updateRes.json()) as {
      ok: boolean
      doc: { title: string; role: string; targetLang: string; updatedBy: string }
    }
    expect(updateJson.ok).toBe(true)
    expect(updateJson.doc).toMatchObject({
      title: 'Bảng Thuật Ngữ Quốc Tế (Excel)',
      role: 'reference',
      targetLang: 'all',
      updatedBy: 'reviewer@sungroup.com.vn',
    })
  })
})

describe('Grammarly route access', () => {
  it('does not contact the provider when disabled', async () => {
    const fetchImpl = vi.fn<typeof fetch>()
    const routes = createTranslationRoutes({ ruleStore: {} as never, tempStore: {} as never, fetchImpl })
    const status = routes.find((route) => route.path === API_ROUTES.GRAMMARLY_STATUS)!
    const score = routes.find((route) => route.path === API_ROUTES.GRAMMARLY_SCORE)!
    expect(await (await status.fetch(new Request('http://localhost'))).json()).toEqual({ ok: true, configured: false })
    const response = await score.fetch(new Request('http://localhost', { method: 'POST', body: JSON.stringify({ targetLang: 'en', text: 'private' }) }))
    expect(response.status).toBe(503)
    expect(await response.json()).toMatchObject({ errorCode: 'NOT_CONNECTED' })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('submits the requested full document and returns only the provider score', async () => {
    vi.stubEnv('GRAMMARLY_CLIENT_ID', 'test')
    vi.stubEnv('GRAMMARLY_CLIENT_SECRET', 'test')
    try {
      const document = Buffer.from('the complete docx')
      const fetchImpl = vi.fn<typeof fetch>()
        .mockResolvedValueOnce(Response.json({ access_token: 'token' }))
        .mockResolvedValueOnce(Response.json({ score_request_id: 'id-1', file_upload_url: 'https://prod-writingscore-file-upload.s3-external-1.amazonaws.com/file' }))
        .mockResolvedValueOnce(new Response(null, { status: 200 }))
        .mockResolvedValueOnce(Response.json({ status: 'COMPLETED', score: { general_score: 0.91 } }))
      const tempStore = { get: vi.fn().mockResolvedValue({ buffer: document }) }
      const route = createTranslationRoutes({ ruleStore: {} as never, tempStore: tempStore as never, grammarlyEnabled: true, fetchImpl }).find((item) => item.path === API_ROUTES.GRAMMARLY_SCORE)!
      expect(fetchImpl).not.toHaveBeenCalled()
      const response = await route.fetch(new Request('http://localhost', { method: 'POST', body: JSON.stringify({ targetLang: 'en', downloadId: 'doc-id' }) }))
      expect(await response.json()).toEqual({ ok: true, score: 0.91 })
      expect(tempStore.get).toHaveBeenCalledWith('doc-id')
      expect(fetchImpl.mock.calls[2][1]?.body).toEqual(document)
    } finally { vi.unstubAllEnvs() }
  })

  it('rejects unsupported languages before contacting the provider', async () => {
    vi.stubEnv('GRAMMARLY_CLIENT_ID', 'test')
    vi.stubEnv('GRAMMARLY_CLIENT_SECRET', 'test')
    try {
      const fetchImpl = vi.fn<typeof fetch>()
      const route = createTranslationRoutes({ ruleStore: {} as never, tempStore: {} as never, grammarlyEnabled: true, fetchImpl }).find((item) => item.path === API_ROUTES.GRAMMARLY_SCORE)!
      const response = await route.fetch(new Request('http://localhost', { method: 'POST', body: JSON.stringify({ targetLang: 'vi', text: 'private' }) }))
      expect(await response.json()).toMatchObject({ errorCode: 'UNSUPPORTED_LANGUAGE' })
      expect(fetchImpl).not.toHaveBeenCalled()
    } finally { vi.unstubAllEnvs() }
  })
})
