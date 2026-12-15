import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { strToU8, zipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { extractTranslationPayload } from '../src/client/format.ts'
import { buildDocxFromMarkdown, FileTempDocxStore } from '../src/docx/index.ts'
import { parseTextRuleDocument } from '../src/rules/index.ts'
import { HybridRuleDocStore } from '../src/storage/index.ts'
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

describe('5 Global Host Tools v0.2.0 (src/tools/index.ts)', () => {
  let tmpDir: string
  let ruleStore: HybridRuleDocStore
  let tempStore: FileTempDocxStore
  let mockLlm: LlmTextRunner
  let sampleDocxBytes: Uint8Array
  let sampleDocxPath: string

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'gaip-tr-tools-'))
    ruleStore = new HybridRuleDocStore({
      config: { storageMode: 'local' },
      filePath: path.join(tmpDir, 'rule-docs.json'),
    })
    await ruleStore.init()

    const guideDoc = parseTextRuleDocument(
      [
        '# Guide dịch Việt – Anh chuẩn Sun Group',
        '',
        'Chế độ áp dụng: MODE: NEWS và MODE: TRAVEL.',
        'Nếu có số liệu chưa rõ cơ quan chứng nhận, liệt kê trong `NOTES TO VERIFY`.',
        '',
        '## Bảng thuật ngữ (Glossary)',
        '',
        '| Tiếng Việt | Tiếng Anh | Tránh dùng |',
        '| --- | --- | --- |',
        '| Sun Group | Sun Group | Tập đoàn Mặt Trời |',
        '| Sun World | Sun World | Thế giới Mặt Trời |',
        '| Thị trấn Hoàng Hôn | Sunset Town | Evening Town |',
      ].join('\n'),
      {
        fileName: 'Guide_SunGroup_VI_EN.md',
        title: 'Guide dịch Việt – Anh chuẩn Sun Group',
        sourceLang: 'vi',
        targetLang: 'en',
        role: 'rule',
        actorEmail: 'editor@sungroup.com.vn',
      },
    )
    await ruleStore.upsertDoc(guideDoc)

    tempStore = new FileTempDocxStore({
      baseDir: path.join(tmpDir, 'tmp-docx'),
      ttlMs: 60_000,
    })

    sampleDocxBytes = await buildDocxFromMarkdown({
      title: 'Thông cáo báo chí Sun Group',
      contentMarkdown: 'Sun Group ra mắt **Sun World** mới tại Thị trấn Hoàng Hôn.',
      targetLang: 'vi',
    })
    sampleDocxPath = path.join(tmpDir, 'press-release.docx')
    await fs.writeFile(sampleDocxPath, sampleDocxBytes)

    mockLlm = {
      generateText: vi.fn(async ({ prompt }) => {
        try {
          const parsed = JSON.parse(prompt) as { paragraphs?: string[] }
          if (Array.isArray(parsed.paragraphs)) {
            return JSON.stringify({
              translations: parsed.paragraphs.map((p) =>
                p
                  .replace('Thị trấn Hoàng Hôn', 'Sunset Town')
                  .replace('Thông cáo báo chí Sun Group', 'Sun Group Press Release'),
              ),
              notesToVerify: ['Verify opening date of the new attraction.'],
            })
          }
        } catch {
          // Plain text mode
        }
        return [
          `[EN] ${prompt.replace('Thị trấn Hoàng Hôn', 'Sunset Town')}`,
          '',
          '---NOTES TO VERIFY---',
          '- Verify exact visitor count statistic.',
        ].join('\n')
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

  it('translation_get_rules returns appliedRuleDocs, detectedModes, and assembled systemInstructions', async () => {
    const tools = createTranslationTools({ ruleStore, tempStore, llm: mockLlm })
    const tool = tools.find((t) => t.name === TOOL_NAMES.GET_RULES)!
    const { content } = await runTool(tool, {
      targetLang: 'Tiếng Anh',
      sourceLang: 'vi',
      mode: 'TRAVEL',
      sourceText: 'Sun Group giới thiệu Thị trấn Hoàng Hôn.',
    })

    const text = (content as Array<{ text: string }>)[0].text
    const parsed = JSON.parse(text) as {
      ok: boolean
      targetLang: string
      mode?: string
      hasRuleDocs: boolean
      appliedRuleDocs: Array<{ title: string; fileName: string }>
      detectedModes: string[]
      systemInstructions: string
      expectsNotesToVerify: boolean
    }
    expect(parsed.ok).toBe(true)
    expect(parsed.targetLang).toBe('en')
    expect(parsed.mode).toBe('TRAVEL')
    expect(parsed.hasRuleDocs).toBe(true)
    expect(parsed.appliedRuleDocs).toHaveLength(1)
    expect(parsed.appliedRuleDocs[0].fileName).toBe('Guide_SunGroup_VI_EN.md')
    expect(parsed.detectedModes).toEqual(expect.arrayContaining(['NEWS', 'TRAVEL']))
    expect(parsed.expectsNotesToVerify).toBe(true)
    expect(parsed.systemInstructions).toContain('Sunset Town')
  })

  it('translation_translate_text returns appliedRuleDocs, notesToVerify, mode, and optional .docx', async () => {
    const tools = createTranslationTools({ ruleStore, tempStore, llm: mockLlm })
    const tool = tools.find((t) => t.name === TOOL_NAMES.TRANSLATE_TEXT)!

    const { content } = await runTool(tool, {
      text: 'Sun Group giới thiệu Thị trấn Hoàng Hôn.',
      sourceLang: 'vi',
      targetLang: 'en',
      mode: 'TRAVEL',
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
    expect(payload.mode).toBe('TRAVEL')
    expect(payload.hasRuleSet).toBe(true)
    expect(payload.appliedRuleDocs).toHaveLength(1)
    expect(payload.appliedRuleDocs[0].title).toBe('Guide dịch Việt – Anh chuẩn Sun Group')
    expect(payload.notesToVerify).toEqual(['Verify exact visitor count statistic.'])
    expect(payload.translatedText).not.toContain('NOTES TO VERIFY')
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
        '<html><head><title>Sun Group News</title></head><body><article><h1>Sun Group ra mắt cáp treo</h1><p>Nội dung chi tiết về công trình biểu tượng của Sun Group tại Thị trấn Hoàng Hôn với đầy đủ thông tin và hình ảnh nổi bật trong năm nay.</p><p>Dự án thu hút hàng triệu du khách quốc tế đến tham quan và trải nghiệm dịch vụ đẳng cấp thế giới.</p></article></body></html>',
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
      mode: 'NEWS',
      exportDocx: true,
    })
    const webPayload = extractTranslationPayload({ content: webRes.content }) as Extract<
      TranslationResultPayload,
      { ok: true }
    >
    expect(webPayload.ok).toBe(true)
    expect(webPayload.sourceType).toBe('url')
    expect(webPayload.title).toBe('Sun Group News')
    expect(webPayload.appliedRuleDocs).toHaveLength(1)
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
    expect(gdocsPayload.notesToVerify).toEqual(['Verify opening date of the new attraction.'])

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
      mode: 'TRAVEL',
    })
    const okPayload = extractTranslationPayload({ content: okRes.content }) as Extract<
      TranslationResultPayload,
      { ok: true }
    >
    expect(okPayload.ok).toBe(true)
    expect(okPayload.sourceType).toBe('docx')
    expect(okPayload.mode).toBe('TRAVEL')
    expect(okPayload.appliedRuleDocs).toHaveLength(1)
    expect(okPayload.notesToVerify).toEqual(['Verify opening date of the new attraction.'])
    expect(okPayload.downloadId).toBeTruthy()
    expect(okPayload.downloadFileName).toBe('press-release_en.docx')
    expect(okPayload.downloadUrl).toBe(
      `/api/gaip-translation/download?id=${encodeURIComponent(okPayload.downloadId!)}`,
    )
    expect(okPayload.paragraphCount).toBeGreaterThan(0)
    expect(okRes.content.length).toBe(2)
    expect((okRes.content[1] as { text?: string }).text).toContain(
      `[Tải xuống ${okPayload.downloadFileName}](${okPayload.downloadUrl})`,
    )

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
    expect(payload.downloadUrl).toBe(
      `/api/gaip-translation/download?id=${encodeURIComponent(payload.downloadId!)}`,
    )
    expect(res.content.length).toBe(2)
    expect((res.content[1] as { text?: string }).text).toContain(payload.downloadUrl!)
  })

  it('translation_import_rule imports single files, multiple filePaths, .zip, directories, inline content, and reports duplicate warnings', async () => {
    const tools = createTranslationTools({ ruleStore, tempStore, llm: mockLlm })
    const importTool = tools.find((t) => t.name === TOOL_NAMES.IMPORT_RULE)!

    // 1. Missing input -> clean error
    const missingRes = await runTool(importTool, {})
    const missingJson = JSON.parse((missingRes.content[0] as { text: string }).text) as {
      ok: boolean
      errorCode: string
    }
    expect(missingJson.ok).toBe(false)
    expect(missingJson.errorCode).toBe('MISSING_INPUT')

    // 2. Inline Markdown content with explicit auto-detection
    const inlineRes = await runTool(importTool, {
      content: '# Vietnamese to Thai Translation Guide\n\n## 1. Rules\nUse formal Thai.\n\n| Tiếng Việt | Tiếng Thái |\n| --- | --- |\n| Đảo Phú Quốc | เกาะฟูก๊วก |',
      fileName: 'vi-th-guide.md',
    })
    const inlineJson = JSON.parse((inlineRes.content[0] as { text: string }).text) as {
      ok: boolean
      action: string
      imported: Array<{ docId: string; sourceLang: string; targetLang: string; glossaryCount: number }>
      updated: unknown[]
    }
    expect(inlineJson.ok).toBe(true)
    expect(inlineJson.action).toBe('import')
    expect(inlineJson.imported).toHaveLength(1)
    expect(inlineJson.imported[0].sourceLang).toBe('vi')
    expect(inlineJson.imported[0].targetLang).toBe('th')
    expect(inlineJson.imported[0].glossaryCount).toBe(1)

    // 3. Re-importing exact same filename updates in-place (replaceExisting defaults to true)
    const reimportRes = await runTool(importTool, {
      content: '# Vietnamese to Thai Guide v2\n\nUpdated rules.',
      fileName: 'vi-th-guide.md',
    })
    const reimportJson = JSON.parse((reimportRes.content[0] as { text: string }).text) as {
      ok: boolean
      imported: unknown[]
      updated: Array<{ docId: string; title: string }>
    }
    expect(reimportJson.ok).toBe(true)
    expect(reimportJson.imported).toHaveLength(0)
    expect(reimportJson.updated).toHaveLength(1)
    expect(reimportJson.updated[0].docId).toBe(inlineJson.imported[0].docId)

    // 4. Multi-file + .zip import via filePaths (plus duplicate vi->en coverage warning!)
    const zipPath = path.join(tmpDir, 'rules-pack.zip')
    const zipBytes = zipSync({
      'SKILL.md': strToU8('# Skill Manifest\nIgnored by default.'),
      'references/general-rules.md': strToU8('# General Translation Rules (All Languages)\nKeep numbers intact.'),
      'references/vi-ar-guide.md': strToU8('# Vietnamese to Arabic Guide\n| Tiếng Việt | Tiếng Ả Rập |\n| --- | --- |\n| Cầu Hôn | جسر العشاق |'),
      'references/vi-en-guide.md': strToU8('# Extra English Guide\nExtra rules for English.'),
    })
    await fs.writeFile(zipPath, zipBytes)

    const hiFile = path.join(tmpDir, 'vi-hi-guide.md')
    await fs.writeFile(hiFile, '# Vietnamese to Hindi Guide\nUse Devanagari script.', 'utf8')

    const batchRes = await runTool(importTool, {
      filePaths: [zipPath, hiFile],
    })
    const batchJson = JSON.parse((batchRes.content[0] as { text: string }).text) as {
      ok: boolean
      imported: Array<{ fileName: string; sourceLang: string; targetLang: string }>
      skipped: Array<{ fileName: string }>
      warnings: string[]
    }
    expect(batchJson.ok).toBe(true)
    expect(batchJson.imported.map((d) => d.fileName).sort()).toEqual([
      'general-rules.md',
      'vi-ar-guide.md',
      'vi-en-guide.md',
      'vi-hi-guide.md',
    ])
    expect(batchJson.skipped.some((s) => s.fileName.includes('SKILL.md'))).toBe(true)
    // Duplicate vi->en coverage warning because Guide_SunGroup_VI_EN.md was already enabled!
    expect(batchJson.warnings.some((w) => w.includes('vi → en'))).toBe(true)
  })

  it('translation_manage_rules supports list, toggle, update, delete, and clean error paths', async () => {
    const tools = createTranslationTools({ ruleStore, tempStore, llm: mockLlm })
    const manageTool = tools.find((t) => t.name === TOOL_NAMES.MANAGE_RULES)!

    // 1. list
    const listRes = await runTool(manageTool, { action: 'list' })
    const listJson = JSON.parse((listRes.content[0] as { text: string }).text) as {
      ok: boolean
      action: string
      totalCount: number
      enabledCount: number
      docs: Array<{ id: string; title: string; enabled: boolean }>
    }
    expect(listJson.ok).toBe(true)
    expect(listJson.action).toBe('list')
    expect(listJson.totalCount).toBe(1)
    expect(listJson.enabledCount).toBe(1)
    const docId = listJson.docs[0].id

    // 2. toggle off
    const toggleRes = await runTool(manageTool, {
      action: 'toggle',
      docId,
      enabled: false,
    })
    const toggleJson = JSON.parse((toggleRes.content[0] as { text: string }).text) as {
      ok: boolean
      doc: { id: string; enabled: boolean }
    }
    expect(toggleJson.ok).toBe(true)
    expect(toggleJson.doc.enabled).toBe(false)

    // 3. update metadata (normalizing targetLang alias -> zh-hant)
    const updateRes = await runTool(manageTool, {
      action: 'update',
      docId,
      title: 'Updated Traditional Chinese Guide',
      sourceLang: 'vi',
      targetLang: 'Tiếng Đài',
      role: 'reference',
      enabled: true,
    })
    const updateJson = JSON.parse((updateRes.content[0] as { text: string }).text) as {
      ok: boolean
      doc: { title: string; sourceLang: string; targetLang: string; role: string; enabled: boolean }
    }
    expect(updateJson.ok).toBe(true)
    expect(updateJson.doc).toMatchObject({
      title: 'Updated Traditional Chinese Guide',
      sourceLang: 'vi',
      targetLang: 'zh-hant',
      role: 'reference',
      enabled: true,
    })

    // 4. update rejects targetLang="auto"
    const badUpdateRes = await runTool(manageTool, {
      action: 'update',
      docId,
      targetLang: 'auto',
    })
    const badUpdateJson = JSON.parse((badUpdateRes.content[0] as { text: string }).text) as {
      ok: boolean
      errorCode: string
    }
    expect(badUpdateJson.ok).toBe(false)
    expect(badUpdateJson.errorCode).toBe('INVALID_TARGET_LANG')

    // 5. delete
    const delRes = await runTool(manageTool, { action: 'delete', docId })
    const delJson = JSON.parse((delRes.content[0] as { text: string }).text) as {
      ok: boolean
      deletedDoc: { id: string }
      totalDocsInStore: number
    }
    expect(delJson.ok).toBe(true)
    expect(delJson.deletedDoc.id).toBe(docId)
    expect(delJson.totalDocsInStore).toBe(0)

    // 6. delete unknown -> RULE_DOC_NOT_FOUND
    const notFoundRes = await runTool(manageTool, { action: 'delete', docId: 'missing-id' })
    const notFoundJson = JSON.parse((notFoundRes.content[0] as { text: string }).text) as {
      ok: boolean
      errorCode: string
    }
    expect(notFoundJson.ok).toBe(false)
    expect(notFoundJson.errorCode).toBe('RULE_DOC_NOT_FOUND')
  })
})
