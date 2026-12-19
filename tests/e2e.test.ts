import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  API_ROUTES,
  apply as applyHostPlugin,
  createTranslationRoutes,
  createTranslationTools,
  TOOL_NAMES,
  type ConnectionFetchRoute,
  type LlmTextRunner,
  type TranslationResultPayload,
} from '../src/index.ts'
import { extractTranslationPayload } from '../src/client/format.ts'
import { FileTempDocxStore } from '../src/docx/index.ts'
import { parseTextRuleDocument } from '../src/rules/index.ts'
import {
  HybridRuleDocStore,
  type StorageDomainFacilityLike,
  type StorageKvTableLike,
} from '../src/storage/index.ts'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'

function buildRichSampleDocx(): Uint8Array {
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
</Types>`

  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`

  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>
</Relationships>`

  const header1 = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p><w:r><w:t>Thông cáo chính thức Sun Group</w:t></w:r></w:p>
</w:hdr>`

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:r><w:rPr><w:b/></w:rPr><w:t>Sun Group</w:t></w:r>
      <w:r><w:t xml:space="preserve"> ra mắt </w:t></w:r>
      <w:r><w:rPr><w:i/></w:rPr><w:t>Sun World</w:t></w:r>
    </w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Hạng mục</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Địa điểm</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Cáp treo Hòn Thơm</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Phú Quốc</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
  </w:body>
</w:document>`

  return zipSync({
    '[Content_Types].xml': strToU8(contentTypes),
    '_rels/.rels': strToU8(rels),
    'word/_rels/document.xml.rels': strToU8(docRels),
    'word/header1.xml': strToU8(header1),
    'word/document.xml': strToU8(documentXml),
  })
}

async function execTool(tool: ToolDefinition, args: Record<string, unknown>) {
  const value = await tool.execute(args as never, {
    callId: 'e2e-call',
    signal: new AbortController().signal,
  } as never)
  const content = tool.output.render(args, value as never)
  return extractTranslationPayload({ content })
}

function foldForMatch(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
}

async function findDownloadDocx(
  downloadsDir: string,
  predicate: (foldedName: string) => boolean,
): Promise<string | null> {
  try {
    const entries = await fs.readdir(downloadsDir)
    for (const entry of entries) {
      if (!entry.toLowerCase().endsWith('.docx')) continue
      if (predicate(foldForMatch(entry))) {
        return path.join(downloadsDir, entry)
      }
    }
    return null
  } catch {
    return null
  }
}

describe('End-to-End Integration v0.2.0 (4 Input Flows, Real 2-File .docx, Hot-Reload & Brand Audit)', () => {
  let tmpDir: string
  let ruleStore: HybridRuleDocStore
  let tempStore: FileTempDocxStore
  let mockLlm: LlmTextRunner
  let routes: Map<string, ConnectionFetchRoute>
  let tools: Map<string, ToolDefinition>
  let richDocxBytes: Uint8Array
  let richDocxPath: string

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'gaip-tr-e2e-'))
    ruleStore = new HybridRuleDocStore({
      config: { storageMode: 'local' },
      filePath: path.join(tmpDir, 'rule-docs.json'),
    })
    await ruleStore.init()

    const defaultGuide = parseTextRuleDocument(
      [
        '# Guide dịch Việt – Anh Sun Group',
        '',
        'Chế độ: **NEWS**, **TRAVEL**. Trả về `NOTES TO VERIFY` nếu cần kiểm chứng.',
        '',
        '## Bảng thuật ngữ (Glossary)',
        '',
        '| Tiếng Việt | Tiếng Anh | Tránh dùng |',
        '| --- | --- | --- |',
        '| Sun Group | Sun Group | Sun Corporation |',
        '| Sun World | Sun World | Sun Planet |',
        '| Cáp treo Hòn Thơm | Hon Thom Cable Car | Hon Thom Ropeway |',
      ].join('\n'),
      {
        fileName: 'Guide_SunGroup_VI_EN.md',
        title: 'Guide dịch Việt – Anh Sun Group',
        sourceLang: 'vi',
        targetLang: 'en',
        role: 'rule',
        actorEmail: 'editor@sungroup.com.vn',
      },
    )
    await ruleStore.upsertDoc(defaultGuide)

    tempStore = new FileTempDocxStore({
      baseDir: path.join(tmpDir, 'tmp-docx'),
      ttlMs: 60_000,
    })

    richDocxBytes = buildRichSampleDocx()
    richDocxPath = path.join(tmpDir, 'sun-group-release.docx')
    await fs.writeFile(richDocxPath, richDocxBytes)

    mockLlm = {
      generateText: vi.fn(async ({ prompt }) => {
        try {
          const parsed = JSON.parse(prompt) as { paragraphs?: string[] }
          if (Array.isArray(parsed.paragraphs)) {
            return JSON.stringify({
              translations: parsed.paragraphs.map((p) =>
                p
                  .replace('Thông cáo chính thức Sun Group', 'Official Release by Sun Group')
                  .replace(' ra mắt ', ' launches ')
                  .replace('Hạng mục', 'Category')
                  .replace('Địa điểm', 'Location')
                  .replace('Cáp treo Hòn Thơm', 'Hon Thom Cable Car')
                  .replace('Phú Quốc', 'Phu Quoc'),
              ),
              notesToVerify: ['Verify exact launch date and award title.'],
            })
          }
        } catch {
          // plain text mode
        }
        return prompt
          .replace('Sun Group giới thiệu dự án mới.', 'Sun Group unveils a new flagship project.')
          .replace('Sun Group ra mắt công trình mới', 'Sun Group launches a new landmark')
      }),
    }

    const publicLookup = vi.fn(async () => [{ address: '93.184.216.34', family: 4 }])
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('docs.google.com/document/d/pubdoc123/export?format=docx')) {
        return new Response(Buffer.from(richDocxBytes), {
          status: 200,
          headers: {
            'content-type':
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'content-disposition': 'attachment; filename="GoogleDoc_SunGroup.docx"',
          },
        })
      }
      return new Response(
        '<html><head><title>Sun Group News</title></head><body><article><h1>Sun Group ra mắt công trình mới</h1><p>Tập đoàn Sun Group chính thức khai trương công trình biểu tượng mới tại Phú Quốc nhằm đón du khách quốc tế trong mùa du lịch năm nay.</p><p>Dự án được thiết kế theo tiêu chuẩn quốc tế với trải nghiệm nghỉ dưỡng đẳng cấp.</p></article></body></html>',
        { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } },
      )
    })

    const routeList = createTranslationRoutes({ ruleStore, tempStore })
    routes = new Map(routeList.map((r) => [r.path, r]))

    const toolList = createTranslationTools({
      ruleStore,
      tempStore,
      llm: mockLlm,
      fetchImpl: mockFetch as unknown as typeof fetch,
      lookup: publicLookup,
    })
    tools = new Map(toolList.map((t) => [t.name, t]))
  })

  afterEach(async () => {
    await ruleStore.close()
    await fs.rm(tmpDir, { recursive: true, force: true })
  })

  it('Flow 1: copy-paste text -> translate -> POST /export-docx -> GET /download', async () => {
    const res = (await execTool(tools.get(TOOL_NAMES.TRANSLATE_TEXT)!, {
      text: 'Sun Group giới thiệu dự án mới.',
      targetLang: 'en',
    })) as Extract<TranslationResultPayload, { ok: true }>

    expect(res.ok).toBe(true)
    expect(res.translatedText).toContain('Sun Group')
    expect(res.appliedRuleDocs).toHaveLength(1)
    expect(res.postCheck.passed).toBe(true)

    const expRes = await routes.get(API_ROUTES.EXPORT_DOCX)!.fetch(
      new Request(`http://localhost${API_ROUTES.EXPORT_DOCX}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title: 'Sun Group Release',
          contentMarkdown: res.translatedText,
          targetLang: 'en',
        }),
      }),
    )
    expect(expRes.status).toBe(200)
    const expJson = (await expRes.json()) as {
      ok: true
      downloadId: string
      fileName: string
    }

    const dlRes = await routes.get(API_ROUTES.DOWNLOAD)!.fetch(
      new Request(`http://localhost${API_ROUTES.DOWNLOAD}?id=${expJson.downloadId}`),
    )
    expect(dlRes.status).toBe(200)
    const bytes = new Uint8Array(await dlRes.arrayBuffer())
    const unpacked = unzipSync(bytes)
    expect(unpacked['word/document.xml']).toBeDefined()
    expect(strFromU8(unpacked['word/document.xml'])).toContain('Sun Group')
  })

  it('Flow 2: public web URL -> translate + exportDocx -> GET /download', async () => {
    const res = (await execTool(tools.get(TOOL_NAMES.TRANSLATE_URL)!, {
      url: 'https://example.com/sun-group-news',
      targetLang: 'en',
      exportDocx: true,
    })) as Extract<TranslationResultPayload, { ok: true }>

    expect(res.ok).toBe(true)
    expect(res.sourceType).toBe('url')
    expect(res.downloadId).toBeTruthy()
    expect(res.translatedText).toContain('Sun Group launches a new landmark')

    const dlRes = await routes.get(API_ROUTES.DOWNLOAD)!.fetch(
      new Request(`http://localhost${API_ROUTES.DOWNLOAD}?id=${res.downloadId}`),
    )
    expect(dlRes.status).toBe(200)
    const unpacked = unzipSync(new Uint8Array(await dlRes.arrayBuffer()))
    expect(unpacked['word/document.xml']).toBeDefined()
  })

  it('Flow 3: public Google Docs URL -> in-place OOXML translation -> GET /download', async () => {
    const res = (await execTool(tools.get(TOOL_NAMES.TRANSLATE_URL)!, {
      url: 'https://docs.google.com/document/d/pubdoc123/edit',
      targetLang: 'en',
    })) as Extract<TranslationResultPayload, { ok: true }>

    expect(res.ok).toBe(true)
    expect(res.sourceType).toBe('gdocs')
    expect(res.downloadId).toBeTruthy()
    expect(res.downloadFileName).toBe('GoogleDoc_SunGroup_en.docx')

    const dlRes = await routes.get(API_ROUTES.DOWNLOAD)!.fetch(
      new Request(`http://localhost${API_ROUTES.DOWNLOAD}?id=${res.downloadId}`),
    )
    expect(dlRes.status).toBe(200)
    const unpacked = unzipSync(new Uint8Array(await dlRes.arrayBuffer()))
    expect(strFromU8(unpacked['word/header1.xml'])).toContain('Official Release by Sun Group')
  })

  it('Flow 4: attached .docx -> in-place OOXML preserving table, header, bold/italic & Glossary', async () => {
    const res = (await execTool(tools.get(TOOL_NAMES.TRANSLATE_DOCX)!, {
      filePath: richDocxPath,
      targetLang: 'en',
    })) as Extract<TranslationResultPayload, { ok: true }>

    expect(res.ok).toBe(true)
    expect(res.sourceType).toBe('docx')
    expect(res.downloadId).toBeTruthy()
    expect(res.paragraphCount).toBeGreaterThanOrEqual(5)
    expect(res.postCheck.passed).toBe(true)
    expect(res.postCheck.appliedGlossaryCount).toBeGreaterThanOrEqual(1)
    expect(res.notesToVerify).toEqual(['Verify exact launch date and award title.'])

    const dlRes = await routes.get(API_ROUTES.DOWNLOAD)!.fetch(
      new Request(`http://localhost${API_ROUTES.DOWNLOAD}?id=${res.downloadId}`),
    )
    expect(dlRes.status).toBe(200)
    const unpacked = unzipSync(new Uint8Array(await dlRes.arrayBuffer()))
    const docXml = strFromU8(unpacked['word/document.xml'])
    const hdrXml = strFromU8(unpacked['word/header1.xml'])

    expect(docXml).toContain('<w:tbl>')
    expect(docXml).toMatch(/<w:b(?:\/>|><\/w:b>)/)
    expect(docXml).toMatch(/<w:i(?:\/>|><\/w:i>)/)
    expect(docXml).toContain('Sun Group')
    expect(docXml).toContain('Hon Thom Cable Car')
    expect(hdrXml).toContain('Official Release by Sun Group')
  })

  it('Real 2-File .docx E2E: upload VietnamPlus Guide (35 tables) -> translate Sun World article (5 images preserved + NOTES TO VERIFY)', async () => {
    const downloadsDir = '/Users/tungms/Downloads'
    const guidePath = await findDownloadDocx(
      downloadsDir,
      (name) => name.includes('guide') && name.includes('vietnamplus'),
    )
    const articlePath = await findDownloadDocx(
      downloadsDir,
      (name) => name.includes('thuong hieu cong vien chu de') && name.includes('truyen hinh my'),
    )

    if (!guidePath || !articlePath) {
      // Skip cleanly in CI environments without local real files
      return
    }

    // Use a fresh empty store so ONLY the real VietnamPlus Guide is active
    const realStore = new HybridRuleDocStore({
      config: { storageMode: 'local' },
      filePath: path.join(tmpDir, 'real-rule-docs.json'),
    })
    await realStore.init()

    try {
      const realRoutes = new Map(
        createTranslationRoutes({ ruleStore: realStore, tempStore }).map((r) => [r.path, r]),
      )

      const realMockLlm: LlmTextRunner = {
        generateText: vi.fn(async ({ prompt }) => {
          const parsed = JSON.parse(prompt) as { paragraphs: string[] }
          return JSON.stringify({
            translations: parsed.paragraphs.map((p) =>
              p
                .replace(/Thị trấn Hoàng Hôn/gi, 'Sunset Town')
                .replace(/Cầu Hôn/gi, 'Kiss Bridge')
                .replace(/Phú Quốc/gi, 'Phu Quoc')
                .replace(/Đà Nẵng/gi, 'Da Nang'),
            ),
            notesToVerify: [
              'Verify US television broadcast date and exact show title.',
              'Verify Sun World Ba Na Hills / Phu Quoc award year.',
            ],
          })
        }),
      }

      const realTools = new Map(
        createTranslationTools({
          ruleStore: realStore,
          tempStore,
          llm: realMockLlm,
        }).map((t) => [t.name, t]),
      )

      // 1. Upload real VietnamPlus Guide .docx via POST /api/gaip-translation/rule-docs-upload
      const guideBytes = await fs.readFile(guidePath)
      const guideFileName = path.basename(guidePath)
      const uploadRes = await realRoutes.get(API_ROUTES.RULE_DOCS_UPLOAD)!.fetch(
        new Request(`http://localhost${API_ROUTES.RULE_DOCS_UPLOAD}`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-goog-authenticated-user-email': 'accounts.google.com:tungms@sunsignature.vn',
          },
          body: JSON.stringify({
            fileName: guideFileName,
            role: 'rule',
            contentBase64: guideBytes.toString('base64'),
          }),
        }),
      )

      expect(uploadRes.status).toBe(200)
      const uploadJson = (await uploadRes.json()) as {
        ok: boolean
        doc: {
          id: string
          fileName: string
          sourceLang: string
          targetLang: string
          sectionsCount: number
          tablesCount: number
          detectedModes: string[]
        }
      }
      expect(uploadJson.ok).toBe(true)
      expect(uploadJson.doc.sectionsCount).toBeGreaterThanOrEqual(10)
      expect(uploadJson.doc.tablesCount).toBe(35)
      expect(uploadJson.doc.sourceLang).toBe('vi')
      expect(uploadJson.doc.targetLang).toBe('en')
      expect(uploadJson.doc.detectedModes).toEqual(expect.arrayContaining(['NEWS', 'TRAVEL']))

      // 2. Translate real Sun World article .docx with mode: 'TRAVEL'
      const translateRes = (await execTool(realTools.get(TOOL_NAMES.TRANSLATE_DOCX)!, {
        filePath: articlePath,
        targetLang: 'en',
        mode: 'TRAVEL',
      })) as Extract<TranslationResultPayload, { ok: true }>

      expect(translateRes.ok).toBe(true)
      expect(translateRes.mode).toBe('TRAVEL')
      expect(translateRes.hasRuleSet).toBe(true)
      expect(translateRes.appliedRuleDocs.some((d) => d.fileName === guideFileName)).toBe(true)
      expect(translateRes.notesToVerify).toEqual(
        expect.arrayContaining([
          'Verify US television broadcast date and exact show title.',
          'Verify Sun World Ba Na Hills / Phu Quoc award year.',
        ]),
      )
      expect(translateRes.downloadId).toBeTruthy()

      // 3. Download translated .docx via GET /api/gaip-translation/download and verify all 5 <w:drawing> images preserved
      const dlRes = await realRoutes.get(API_ROUTES.DOWNLOAD)!.fetch(
        new Request(`http://localhost${API_ROUTES.DOWNLOAD}?id=${translateRes.downloadId}`),
      )
      expect(dlRes.status).toBe(200)
      const outBytes = new Uint8Array(await dlRes.arrayBuffer())
      const unpacked = unzipSync(outBytes)
      expect(unpacked['word/document.xml']).toBeDefined()
      const outDocXml = strFromU8(unpacked['word/document.xml'])

      const drawingMatches = outDocXml.match(/<w:drawing\b/g) ?? []
      expect(drawingMatches.length).toBe(5)
      expect(outDocXml).not.toContain('NOTES TO VERIFY')
    } finally {
      await realStore.close()
    }
  })

  it('Cordis lifecycle: mount + 3 consecutive hot-reloads without DomainError [already-open]', async () => {
    let domainOpen = false
    const tables = new Map<string, Map<string, unknown>>()

    const strictStorageDomain: StorageDomainFacilityLike = {
      async open(spec) {
        if (domainOpen) {
          throw new Error(`DomainError [already-open]: ${spec.name}`)
        }
        domainOpen = true
        return {
          name: spec.name,
          table<V = unknown>(tableName: string): StorageKvTableLike<V> {
            let store = tables.get(tableName)
            if (!store) {
              store = new Map<string, unknown>()
              tables.set(tableName, store)
            }
            const ref = store
            return {
              get: (k) => ref.get(k) as V | undefined,
              entries: () => ref.entries() as IterableIterator<[string, V]>,
              keys: () => ref.keys(),
              get size() {
                return ref.size
              },
              put: async (k, v) => {
                ref.set(k, v)
              },
              delete: async (k) => ref.delete(k),
              deleteMany: async (ks) => {
                let count = 0
                for (const k of ks) {
                  if (ref.delete(k)) count += 1
                }
                return count
              },
            }
          },
          async close() {
            await new Promise((r) => setTimeout(r, 5))
            domainOpen = false
          },
        }
      },
    }

    for (let cycle = 1; cycle <= 3; cycle += 1) {
      const cleanups: Array<() => void | Promise<void>> = []
      const registeredRoutes: string[] = []
      const registeredTools: string[] = []
      let skillRegistered = false

      const mockCtx = {
        storage: { domain: strictStorageDomain },
        connection: {
          fetch: {
            register(route: ConnectionFetchRoute) {
              registeredRoutes.push(route.path)
              return () => {}
            },
          },
        },
        tools: {
          register(tool: ToolDefinition) {
            registeredTools.push(tool.name)
            return () => {}
          },
        },
        skills: {
          registerProvider(create: (c: unknown) => unknown) {
            skillRegistered = true
            create({ signal: new AbortController().signal, invalidate: () => {} })
            return () => {}
          },
        },
        llm: { stream: vi.fn() },
        agentDefaultModel: { currentSelection: () => ({ provider: 'mock', model: 'mock' }) },
        on: vi.fn(() => () => {}),
        effect: vi.fn((fn: () => void | (() => void | Promise<void>)) => {
          const d = fn()
          if (typeof d === 'function') cleanups.push(d)
        }),
        inject: vi.fn((_deps: readonly string[], cb: (subCtx: unknown) => void) => {
          cb(mockCtx)
        }),
      }

      await applyHostPlugin(mockCtx as never, { storageMode: 'local' })
      expect(domainOpen).toBe(true)
      expect(registeredRoutes).toHaveLength(10)
      expect(registeredTools).toHaveLength(7)
      expect(skillRegistered).toBe(true)

      for (const dispose of cleanups.reverse()) {
        await dispose()
      }
      expect(domainOpen).toBe(false)
    }
  })

  it('Brand Audit: 0 forbidden upstream brand strings (DeepSeek, Harness, DSH) in user-facing files', async () => {
    const repoRoot = path.resolve(import.meta.dirname, '..')
    const forbiddenRe = /\b(?:DeepSeek|Harness|DSH)\b/i

    async function walkFiles(dir: string): Promise<string[]> {
      const entries = await fs.readdir(dir, { withFileTypes: true })
      const out: string[] = []
      for (const entry of entries) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) {
          out.push(...(await walkFiles(full)))
        } else {
          out.push(full)
        }
      }
      return out
    }

    const targets = [
      ...(await walkFiles(path.join(repoRoot, 'locale'))),
      ...(await walkFiles(path.join(repoRoot, 'src', 'client'))),
      path.join(repoRoot, 'README.md'),
      path.join(repoRoot, 'docs', 'DETAIL.md'),
    ]

    const violations: string[] = []
    for (const filePath of targets) {
      let content: string
      try {
        content = await fs.readFile(filePath, 'utf8')
      } catch {
        continue
      }
      const lines = content.split('\n')
      lines.forEach((line, idx) => {
        // Ignore ESM package import specifiers (`@deepseek-ai/...`) and platform CSS custom properties (`--dsh-...`)
        if (/\.(?:ts|tsx)$/.test(filePath) && /^\s*import\b/.test(line)) {
          return
        }
        const strippedCssVars = line.replace(/--dsh-[a-z0-9-]+/gi, '')
        if (forbiddenRe.test(strippedCssVars)) {
          violations.push(
            `${path.relative(repoRoot, filePath)}:${idx + 1}: ${line.trim()}`,
          )
        }
      })
    }

    expect(violations).toEqual([])
  })
})
