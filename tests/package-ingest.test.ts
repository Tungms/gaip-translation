import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { strToU8, zipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FileTempDocxStore } from '../src/docx/index.ts'
import {
  extractRuleEntriesFromZip,
  importZipRulePackage,
  parseTextRuleDocument,
  RuleDocParseError,
} from '../src/rules/index.ts'
import { HybridRuleDocStore } from '../src/storage/index.ts'
import { createTranslationTools } from '../src/tools/index.ts'
import { TOOL_NAMES, type LlmTextRunner } from '../src/types.ts'

const REAL_MULTILINGUAL_DIR = '/Users/tungms/Downloads/multilingual-translator-v3'

function createExec() {
  return {
    callId: 'pkg-call',
    signal: new AbortController().signal,
  } as never
}

async function packDirectoryReadOnlyToZip(rootDir: string): Promise<Uint8Array> {
  const zipMap: Record<string, Uint8Array> = {}
  async function walk(dir: string, prefix: string): Promise<void> {
    const entries = await fs.readdir(dir, { withFileTypes: true })
    for (const entry of entries) {
      const full = path.join(dir, entry.name)
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name
      if (entry.isDirectory()) {
        await walk(full, rel)
      } else if (entry.isFile()) {
        zipMap[rel] = new Uint8Array(await fs.readFile(full))
      }
    }
  }
  await walk(rootDir, path.basename(rootDir))
  return zipSync(zipMap)
}

describe('package-ingest (.zip & directory safety, SKILL.md, replaceExisting)', () => {
  let tmpDir: string
  let ruleStore: HybridRuleDocStore

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'gaip-tr-pkg-'))
    ruleStore = new HybridRuleDocStore({
      config: { storageMode: 'local' },
      filePath: path.join(tmpDir, 'rule-docs.json'),
    })
    await ruleStore.init()
  })

  afterEach(async () => {
    await ruleStore.close()
    await fs.rm(tmpDir, { recursive: true, force: true })
  })

  it('rejects zip-slip path traversal entries (../, absolute, Windows drive)', () => {
    for (const badPath of ['../secret.md', '/etc/passwd', 'a/../../escape.md', 'C:\\evil.md']) {
      const malicious = zipSync({
        [badPath]: strToU8('# malicious'),
      })
      try {
        extractRuleEntriesFromZip(malicious)
        expect.unreachable(`Expected traversal failure for ${badPath}`)
      } catch (err) {
        expect(err).toBeInstanceOf(RuleDocParseError)
        expect((err as RuleDocParseError).code).toBe('ZIP_PATH_TRAVERSAL')
      }
    }
  })

  it('filters __MACOSX, .DS_Store, dotfiles, and skips SKILL.md unless single file or includeSkillManifest=true', () => {
    const zipBytes = zipSync({
      '__MACOSX/references/._vi-th-guide.md': strToU8('mac resource fork'),
      '.DS_Store': strToU8('finder metadata'),
      '.hidden/secret.md': strToU8('hidden dotdir'),
      'SKILL.md': strToU8('# Skill manifest'),
      'references/vi-th-guide.md': strToU8('# Thai Guide\nFormal Thai.'),
      'references/logo.png': new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
    })

    const defaultRes = extractRuleEntriesFromZip(zipBytes)
    expect(defaultRes.entries.map((e) => e.fileName)).toEqual(['vi-th-guide.md'])
    expect(defaultRes.skipped.some((s) => s.fileName === 'SKILL.md')).toBe(true)
    expect(defaultRes.skipped.some((s) => s.fileName === 'references/logo.png')).toBe(true)

    const withSkillRes = extractRuleEntriesFromZip(zipBytes, {
      includeSkillManifest: true,
    })
    expect(withSkillRes.entries.map((e) => e.fileName).sort()).toEqual([
      'SKILL.md',
      'vi-th-guide.md',
    ])

    // Single-file zip containing ONLY SKILL.md is NOT skipped
    const onlySkillZip = zipSync({ 'SKILL.md': strToU8('# Standalone rules') })
    const onlySkillRes = extractRuleEntriesFromZip(onlySkillZip)
    expect(onlySkillRes.entries.map((e) => e.fileName)).toEqual(['SKILL.md'])
  })

  it('handles same-stem .md + .xlsx cleanly and updates exact filenames in-place while preserving unrelated docs', async () => {
    // Seed an unrelated doc that MUST remain untouched
    const existingGuide = parseTextRuleDocument('# VietnamPlus Guide\nOfficial EN guide.', {
      id: 'existing-vietnamplus',
      fileName: 'Guide dich Viet-Anh cho AI - VietnamPlus TTXVN.docx',
      sourceLang: 'vi',
      targetLang: 'en',
      role: 'rule',
      actorEmail: 'owner@sungroup.com.vn',
    })
    await ruleStore.upsertDoc(existingGuide)

    const xlsxBytes = zipSync({
      'xl/workbook.xml': strToU8(
        `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      ),
      'xl/_rels/workbook.xml.rels': strToU8(
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>`,
      ),
      'xl/worksheets/sheet1.xml': strToU8(
        `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Tiếng Việt</t></is></c><c r="B1" t="inlineStr"><is><t>Tiếng Thái (TH)</t></is></c><c r="C1" t="inlineStr"><is><t>Tiếng Ả Rập (AR)</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Đảo Phú Quốc</t></is></c><c r="B2" t="inlineStr"><is><t>เกาะฟูก๊วก</t></is></c><c r="C2" t="inlineStr"><is><t>جزيرة فو كووك</t></is></c></row></sheetData></worksheet>`,
      ),
    })

    const packZip = zipSync({
      'references/international-glossary.md': strToU8(
        '# Bảng Thuật Ngữ Quốc Tế\n\n| Tiếng Việt | Tiếng Thái (TH) | Tiếng Ả Rập (AR) |\n| --- | --- | --- |\n| Đảo Phú Quốc | เกาะฟูก๊วก | جزيرة فو كووك |',
      ),
      'references/international-glossary.xlsx': xlsxBytes,
    })

    // First import: both .md and .xlsx imported cleanly + stem warning emitted
    const first = await importZipRulePackage(ruleStore, packZip, {
      actorEmail: 'editor@sungroup.com.vn',
    })
    expect(first.ok).toBe(true)
    expect(first.imported).toHaveLength(2)
    expect(first.updated).toHaveLength(0)
    expect(first.warnings.some((w) => w.includes('international-glossary.md'))).toBe(true)

    // Re-upload same zip with replaceExisting=true: updates both in-place, preserves existingGuide!
    const second = await importZipRulePackage(ruleStore, packZip, {
      actorEmail: 'editor@sungroup.com.vn',
      replaceExisting: true,
    })
    expect(second.ok).toBe(true)
    expect(second.imported).toHaveLength(0)
    expect(second.updated).toHaveLength(2)

    const all = await ruleStore.listDocs()
    expect(all).toHaveLength(3)
    expect(all.some((d) => d.id === 'existing-vietnamplus')).toBe(true)
  })
})

describe('Real-world read-only validation against multilingual-translator-v3', () => {
  let tmpDir: string

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'gaip-tr-real-v3-'))
  })

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true })
  })

  it('imports directory AND .zip copy via translation_import_rule and assembles all 8 languages cleanly', async () => {
    if (!existsSync(REAL_MULTILINGUAL_DIR)) {
      return
    }

    const mockLlm: LlmTextRunner = { generateText: vi.fn(async () => '') }
    const tempStore = new FileTempDocxStore({
      baseDir: path.join(tmpDir, 'tmp-docx'),
      ttlMs: 60_000,
    })

    const expectedPairs: Record<string, { sourceLang: string; targetLang: string }> = {
      'general-rules.md': { sourceLang: 'auto', targetLang: 'all' },
      'vi-intl-core-rules.md': { sourceLang: 'vi', targetLang: 'all' },
      'vi-multilingual-guide.md': { sourceLang: 'vi', targetLang: 'all' },
      'international-glossary.md': { sourceLang: 'vi', targetLang: 'all' },
      'international-glossary.xlsx': { sourceLang: 'vi', targetLang: 'all' },
      'vi-en-guide.docx': { sourceLang: 'vi', targetLang: 'en' },
      'vi-ru-guide.md': { sourceLang: 'vi', targetLang: 'ru' },
      'vi-ko-guide.md': { sourceLang: 'vi', targetLang: 'ko' },
      'vi-zh-hans-guide.md': { sourceLang: 'vi', targetLang: 'zh-hans' },
      'vi-zh-hant-guide.md': { sourceLang: 'vi', targetLang: 'zh-hant' },
      'vi-th-guide.md': { sourceLang: 'vi', targetLang: 'th' },
      'vi-hi-guide.md': { sourceLang: 'vi', targetLang: 'hi' },
      'vi-ar-guide.md': { sourceLang: 'vi', targetLang: 'ar' },
    }

    // --- Part A: Import directly from directory ---
    const dirStore = new HybridRuleDocStore({
      config: { storageMode: 'local' },
      filePath: path.join(tmpDir, 'dir-store.json'),
    })
    await dirStore.init()

    try {
      const tools = createTranslationTools({ ruleStore: dirStore, tempStore, llm: mockLlm })
      const importTool = tools.find((t) => t.name === TOOL_NAMES.IMPORT_RULE)!
      const getRulesTool = tools.find((t) => t.name === TOOL_NAMES.GET_RULES)!

      const dirVal = (await importTool.execute(
        { filePath: REAL_MULTILINGUAL_DIR } as never,
        createExec(),
      )) as {
        ok: boolean
        imported: Array<{
          fileName: string
          sourceLang: string
          targetLang: string
          sectionsCount: number
          tablesCount: number
          glossaryCount: number
        }>
        skipped: Array<{ fileName: string }>
        failed: unknown[]
      }

      expect(dirVal.ok).toBe(true)
      expect(dirVal.failed).toEqual([])
      expect(dirVal.skipped.some((s) => s.fileName === 'SKILL.md')).toBe(true)
      expect(dirVal.imported).toHaveLength(13)

      for (const item of dirVal.imported) {
        const expected = expectedPairs[item.fileName]
        expect(expected, `Unexpected file ${item.fileName}`).toBeDefined()
        expect(item.sourceLang, `sourceLang mismatch for ${item.fileName}`).toBe(expected.sourceLang)
        expect(item.targetLang, `targetLang mismatch for ${item.fileName}`).toBe(expected.targetLang)
        expect(item.sectionsCount, `sectionsCount for ${item.fileName}`).toBeGreaterThan(0)
      }

      // Verify tables & glossary terms on glossary / guide files
      const byName = new Map(dirVal.imported.map((i) => [i.fileName, i]))
      expect(byName.get('vi-en-guide.docx')!.tablesCount).toBeGreaterThanOrEqual(30)
      expect(byName.get('vi-en-guide.docx')!.glossaryCount).toBeGreaterThan(100)
      expect(byName.get('international-glossary.md')!.tablesCount).toBe(5)
      expect(byName.get('international-glossary.md')!.glossaryCount).toBeGreaterThan(80)
      expect(byName.get('international-glossary.xlsx')!.tablesCount).toBeGreaterThanOrEqual(5)
      expect(byName.get('international-glossary.xlsx')!.glossaryCount).toBeGreaterThan(80)
      for (const langFile of [
        'vi-ru-guide.md',
        'vi-ko-guide.md',
        'vi-zh-hans-guide.md',
        'vi-zh-hant-guide.md',
        'vi-th-guide.md',
        'vi-ar-guide.md',
      ]) {
        expect(byName.get(langFile)!.tablesCount, `tables for ${langFile}`).toBeGreaterThan(0)
        expect(byName.get(langFile)!.glossaryCount, `glossary for ${langFile}`).toBeGreaterThan(50)
      }

      // --- Part B: Call translation_get_rules for all 8 languages ---
      const sampleText =
        'Sun Group đón du khách quốc tế tại Đảo Phú Quốc, khám phá Thị trấn Hoàng Hôn, Cầu Hôn và Cáp treo Hòn Thơm hướng ra Biển Đông.'

      const langExpectations: Array<{
        lang: string
        guideFile: string
        mustContain: string[]
        mustNotIncludeDoc?: string
      }> = [
        { lang: 'en', guideFile: 'vi-en-guide.docx', mustContain: ['Sunset Town', 'Kiss Bridge'] },
        { lang: 'ru', guideFile: 'vi-ru-guide.md', mustContain: ['Остров Фукуок', 'Закатный город'] },
        { lang: 'ko', guideFile: 'vi-ko-guide.md', mustContain: ['푸꾸옥 섬', '선셋 타운'] },
        {
          lang: 'zh-hans',
          guideFile: 'vi-zh-hans-guide.md',
          mustContain: ['富国岛', '日落小镇', '香岛缆车'],
          mustNotIncludeDoc: 'vi-zh-hant-guide.md',
        },
        {
          lang: 'zh-hant',
          guideFile: 'vi-zh-hant-guide.md',
          mustContain: ['富國島', '日落小鎮', '香島纜車'],
          mustNotIncludeDoc: 'vi-zh-hans-guide.md',
        },
        { lang: 'th', guideFile: 'vi-th-guide.md', mustContain: ['เกาะฟูก๊วก', 'เมืองซันเซ็ต'] },
        { lang: 'hi', guideFile: 'vi-hi-guide.md', mustContain: ['फू क्वोक द्वीप', 'पूर्वी सागर'] },
        { lang: 'ar', guideFile: 'vi-ar-guide.md', mustContain: ['جزيرة فو كووك', 'بلدة الغروب'] },
      ]

      for (const spec of langExpectations) {
        const res = (await getRulesTool.execute(
          {
            sourceLang: 'vi',
            targetLang: spec.lang,
            mode: 'TRAVEL',
            sourceText: sampleText,
          } as never,
          createExec(),
        )) as {
          ok: boolean
          targetLang: string
          hasRuleDocs: boolean
          appliedRuleDocs: Array<{ fileName: string; targetLang: string }>
          matchedTermsCount: number
          systemInstructions: string
        }

        expect(res.ok).toBe(true)
        expect(res.targetLang).toBe(spec.lang)
        expect(res.hasRuleDocs).toBe(true)

        const appliedNames = res.appliedRuleDocs.map((d) => d.fileName)
        // Exact target guide MUST be first!
        expect(appliedNames[0], `First applied doc for ${spec.lang}`).toBe(spec.guideFile)
        // Universal rules & glossaries MUST also be applied!
        expect(appliedNames).toContain('general-rules.md')
        expect(appliedNames).toContain('vi-intl-core-rules.md')
        expect(appliedNames).toContain('vi-multilingual-guide.md')
        expect(appliedNames).toContain('international-glossary.md')
        expect(appliedNames).toContain('international-glossary.xlsx')

        if (spec.mustNotIncludeDoc) {
          expect(appliedNames).not.toContain(spec.mustNotIncludeDoc)
        }

        for (const snippet of spec.mustContain) {
          expect(
            res.systemInstructions,
            `Expected "${snippet}" in assembled systemInstructions for ${spec.lang}`,
          ).toContain(snippet)
        }
      }
    } finally {
      await dirStore.close()
    }

    // --- Part C: Import a temp .zip copy of multilingual-translator-v3 via translation_import_rule ---
    const zipBytes = await packDirectoryReadOnlyToZip(REAL_MULTILINGUAL_DIR)
    const zipPath = path.join(tmpDir, 'multilingual-translator-v3.zip')
    await fs.writeFile(zipPath, zipBytes)

    const zipStore = new HybridRuleDocStore({
      config: { storageMode: 'local' },
      filePath: path.join(tmpDir, 'zip-store.json'),
    })
    await zipStore.init()

    try {
      const tools = createTranslationTools({ ruleStore: zipStore, tempStore, llm: mockLlm })
      const importTool = tools.find((t) => t.name === TOOL_NAMES.IMPORT_RULE)!

      const zipVal = (await importTool.execute(
        { filePath: zipPath } as never,
        createExec(),
      )) as {
        ok: boolean
        imported: Array<{ fileName: string }>
        skipped: Array<{ fileName: string }>
        failed: unknown[]
      }

      expect(zipVal.ok).toBe(true)
      expect(zipVal.failed).toEqual([])
      expect(zipVal.imported).toHaveLength(13)
      expect(zipVal.skipped.some((s) => s.fileName.endsWith('SKILL.md'))).toBe(true)
    } finally {
      await zipStore.close()
    }
  })
})
