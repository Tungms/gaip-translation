import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { extractTranslationPayload } from '../src/client/format.ts'
import { buildDocxFromMarkdown, FileTempDocxStore } from '../src/docx/index.ts'
import { HybridRuleStore } from '../src/storage/index.ts'
import {
  createTranslationTools,
  registerTranslationTools,
} from '../src/tools/index.ts'
import {
  TOOL_NAMES,
  type LlmTextRunner,
  type TranslationResultPayload,
} from '../src/types.ts'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'

function createExec(signal = new AbortController().signal) {
  return {
    callId: 'call-1',
    signal,
  } as never
}

async function runTool(tool: ToolDefinition, args: Record<string, unknown>) {
  const value = await tool.execute(args as never, createExec())
  const content = tool.output.render(args, value as never)
  return { raw: value, content }
}

describe('5 Global Host Tools (src/tools/index.ts)', () => {
  let tmpDir: string
  let ruleStore: HybridRuleStore
  let tempStore: FileTempDocxStore
  let mockLlm: LlmTextRunner
  let sampleDocxBytes: Uint8Array
  let sampleDocxPath: string

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'gaip-tr-tools-'))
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

    sampleDocxBytes = await buildDocxFromMarkdown({
      title: 'Thông cáo báo chí Sun Group',
      contentMarkdown: 'Sun Group ra mắt **Sun World** mới tại Phú Quốc.',
      targetLang: 'vi',
    })
    sampleDocxPath = path.join(tmpDir, 'press-release.docx')
    await fs.writeFile(sampleDocxPath, sampleDocxBytes)

    mockLlm = {
      generateText: vi.fn(async ({ prompt }) => {
        try {
          const parsed = JSON.parse(prompt) as { paragraphs?: string[] }
          if (Array.isArray(parsed.paragraphs)) {
            return JSON.stringify(
              parsed.paragraphs.map((p) => `[EN] ${p}`),
            )
          }
        } catch {
          // Plain text mode
        }
        return `[EN] ${prompt}`
      }),
    }
  })

  afterEach(async () => {
    await ruleStore.close()
    await fs.rm(tmpDir, { recursive: true, force: true })
  })

  it('registers all 5 tools in TOOL_NAMES and disposes them cleanly', () => {
    const names: string[] = []
    const disposed: string[] = []
    const dispose = registerTranslationTools(
      {
        tools: {
          register(tool) {
            names.push(tool.name)
            return () => disposed.push(tool.name)
          },
        },
      },
      { ruleStore, tempStore, llm: mockLlm },
    )

    expect(names).toEqual(Object.values(TOOL_NAMES))
    dispose()
    expect(disposed).toEqual(Object.values(TOOL_NAMES).reverse())
  })

  it('translation_get_rules returns merged two-tier rules and enabled language catalog', async () => {
    const tools = createTranslationTools({ ruleStore, tempStore, llm: mockLlm })
    const tool = tools.find((t) => t.name === TOOL_NAMES.GET_RULES)!
    const { content } = await runTool(tool, {
      targetLang: 'Tiếng Anh',
      promptText: 'Dịch thông cáo báo chí này giúp tôi',
    })

    const text = (content as Array<{ text: string }>)[0].text
    const parsed = JSON.parse(text) as {
      ok: boolean
      rules: { langCode: string; hasRuleSet: boolean; contextId?: string }
      availableLanguages: Array<{ langCode: string }>
    }
    expect(parsed.ok).toBe(true)
    expect(parsed.rules.langCode).toBe('en')
    expect(parsed.rules.hasRuleSet).toBe(true)
    expect(parsed.rules.contextId).toBe('pr')
    expect(parsed.availableLanguages.map((l) => l.langCode)).toContain('en')
  })

  it('translation_translate_text translates text, optionally exports .docx, and parses in TranslationToolCard', async () => {
    const tools = createTranslationTools({ ruleStore, tempStore, llm: mockLlm })
    const tool = tools.find((t) => t.name === TOOL_NAMES.TRANSLATE_TEXT)!

    const { content } = await runTool(tool, {
      text: 'Sun Group giới thiệu dự án mới.',
      targetLang: 'en',
      exportDocx: true,
      title: 'Sun Group Announcement',
    })

    const payload = extractTranslationPayload({ content }) as Extract<
      TranslationResultPayload,
      { ok: true }
    >
    expect(payload).not.toBeNull()
    expect(payload.ok).toBe(true)
    expect(payload.sourceType).toBe('text')
    expect(payload.downloadId).toBeTruthy()
    expect(payload.downloadFileName).toBe('Sun_Group_Announcement_en.docx')
    expect(payload.postCheck.passed).toBe(true)

    const saved = await tempStore.get(payload.downloadId!)
    expect(saved).not.toBeNull()
  })

  it('translation_translate_url handles regular web pages and auto-routes Google Docs URLs', async () => {
    const publicLookup = vi.fn(async () => [{ address: '93.184.216.34', family: 4 }])
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('docs.google.com/document/d/abc123/export?format=docx')) {
        return new Response(Buffer.from(sampleDocxBytes), {
          status: 200,
          headers: {
            'content-type':
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'content-disposition': 'attachment; filename="GDoc_Press.docx"',
          },
        })
      }
      if (url.includes('docs.google.com/document/d/private999/export')) {
        return new Response('<html><body>Sign in - Google Accounts</body></html>', {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        })
      }
      return new Response(
        '<html><head><title>Sun Group News</title></head><body><article><h1>Sun Group ra mắt cáp treo</h1><p>Nội dung chi tiết về công trình biểu tượng của Sun Group tại Phú Quốc với đầy đủ thông tin và hình ảnh nổi bật trong năm nay.</p><p>Dự án thu hút hàng triệu du khách quốc tế đến tham quan và trải nghiệm dịch vụ đẳng cấp thế giới.</p></article></body></html>',
        {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        },
      )
    })

    const tools = createTranslationTools({
      ruleStore,
      tempStore,
      llm: mockLlm,
      fetchImpl: mockFetch as unknown as typeof fetch,
      lookup: publicLookup,
    })
    const urlTool = tools.find((t) => t.name === TOOL_NAMES.TRANSLATE_URL)!

    // 1. Standard web URL
    const webRes = await runTool(urlTool, {
      url: 'https://example.com/news/sun-group',
      targetLang: 'en',
      exportDocx: true,
    })
    const webPayload = extractTranslationPayload({ content: webRes.content }) as Extract<
      TranslationResultPayload,
      { ok: true }
    >
    expect(webPayload.ok).toBe(true)
    expect(webPayload.sourceType).toBe('url')
    expect(webPayload.title).toBe('Sun Group News')
    expect(webPayload.downloadId).toBeTruthy()

    // 2. Public Google Docs URL auto-routed to OOXML flow
    const gdocsRes = await runTool(urlTool, {
      url: 'https://docs.google.com/document/d/abc123/edit',
      targetLang: 'en',
    })
    const gdocsPayload = extractTranslationPayload({ content: gdocsRes.content }) as Extract<
      TranslationResultPayload,
      { ok: true }
    >
    expect(gdocsPayload.ok).toBe(true)
    expect(gdocsPayload.sourceType).toBe('gdocs')
    expect(gdocsPayload.downloadId).toBeTruthy()
    expect(gdocsPayload.downloadFileName).toBe('GDoc_Press_en.docx')
    expect(gdocsPayload.paragraphCount).toBeGreaterThan(0)

    // 3. Private Google Docs -> clean structured error with recoveryHint
    const privRes = await runTool(urlTool, {
      url: 'https://docs.google.com/document/d/private999/edit',
      targetLang: 'en',
    })
    const privPayload = extractTranslationPayload({ content: privRes.content }) as Extract<
      TranslationResultPayload,
      { ok: false }
    >
    expect(privPayload.ok).toBe(false)
    expect(privPayload.errorCode).toBe('GDOCS_PRIVATE_OR_UNAVAILABLE')
    expect(privPayload.recoveryHint).toBeTruthy()

    // 4. SSRF blocked internal URL -> URL_NOT_ALLOWED
    const ssrfRes = await runTool(urlTool, {
      url: 'http://169.254.169.254/latest/meta-data/',
      targetLang: 'en',
    })
    const ssrfPayload = extractTranslationPayload({ content: ssrfRes.content }) as Extract<
      TranslationResultPayload,
      { ok: false }
    >
    expect(ssrfPayload.ok).toBe(false)
    expect(ssrfPayload.errorCode).toBe('URL_NOT_ALLOWED')
  })

  it('translation_translate_docx translates local .docx and handles .doc / missing file cleanly', async () => {
    const tools = createTranslationTools({ ruleStore, tempStore, llm: mockLlm })
    const docxTool = tools.find((t) => t.name === TOOL_NAMES.TRANSLATE_DOCX)!

    // Valid local .docx
    const okRes = await runTool(docxTool, {
      filePath: sampleDocxPath,
      targetLang: 'en',
    })
    const okPayload = extractTranslationPayload({ content: okRes.content }) as Extract<
      TranslationResultPayload,
      { ok: true }
    >
    expect(okPayload.ok).toBe(true)
    expect(okPayload.sourceType).toBe('docx')
    expect(okPayload.downloadId).toBeTruthy()
    expect(okPayload.downloadFileName).toBe('press-release_en.docx')
    expect(okPayload.paragraphCount).toBeGreaterThan(0)

    // Legacy .doc rejected cleanly
    const legacyRes = await runTool(docxTool, {
      filePath: path.join(tmpDir, 'old.doc'),
      targetLang: 'en',
    })
    const legacyPayload = extractTranslationPayload({ content: legacyRes.content }) as Extract<
      TranslationResultPayload,
      { ok: false }
    >
    expect(legacyPayload.ok).toBe(false)
    expect(legacyPayload.errorCode).toBe('LEGACY_DOC_UNSUPPORTED')
    expect(legacyPayload.recoveryHint).toBeTruthy()

    // Missing file -> FILE_NOT_FOUND
    const missingRes = await runTool(docxTool, {
      filePath: path.join(tmpDir, 'does-not-exist.docx'),
      targetLang: 'en',
    })
    const missingPayload = extractTranslationPayload({ content: missingRes.content }) as Extract<
      TranslationResultPayload,
      { ok: false }
    >
    expect(missingPayload.ok).toBe(false)
    expect(missingPayload.errorCode).toBe('FILE_NOT_FOUND')
  })

  it('translation_export_docx builds downloadable .docx from Markdown', async () => {
    const tools = createTranslationTools({ ruleStore, tempStore, llm: mockLlm })
    const exportTool = tools.find((t) => t.name === TOOL_NAMES.EXPORT_DOCX)!

    const res = await runTool(exportTool, {
      title: 'Bản dịch thử',
      contentMarkdown: '# Tiêu đề\n\n- Mục 1\n- Mục 2',
      targetLang: 'en',
      fileName: 'ban-dich',
    })
    const payload = extractTranslationPayload({ content: res.content }) as Extract<
      TranslationResultPayload,
      { ok: true }
    >
    expect(payload.ok).toBe(true)
    expect(payload.downloadId).toBeTruthy()
    expect(payload.downloadFileName).toBe('ban-dich_en.docx')
  })
})
