import { existsSync, readFileSync } from 'node:fs'
import { zipSync, strToU8 } from 'fflate'
import { describe, expect, it } from 'vitest'
import {
  RuleDocParseError,
  detectLanguagePairFromText,
  getLangDisplayName,
  normalizeLangCode,
  parseDocxRuleDocument,
  parseTextRuleDocument,
} from '../src/rules/index.ts'

const REAL_GUIDE_PATH =
  '/Users/tungms/Downloads/Guide dich Viet-Anh cho AI - VietnamPlus TTXVN.docx'

function buildSyntheticDocx(documentXml: string): Uint8Array {
  return zipSync({
    'word/document.xml': strToU8(documentXml),
  })
}

describe('lang utilities', () => {
  it('normalizes language codes, locale tags, and Vietnamese/English names', () => {
    expect(normalizeLangCode('vi-VN')).toBe('vi')
    expect(normalizeLangCode('en-US')).toBe('en')
    expect(normalizeLangCode('zh-CN')).toBe('zh')
    expect(normalizeLangCode('tiếng anh')).toBe('en')
    expect(normalizeLangCode('Tiếng Việt')).toBe('vi')
    expect(normalizeLangCode('trung')).toBe('zh')
    expect(normalizeLangCode('hàn')).toBe('ko')
    expect(normalizeLangCode('nhật')).toBe('ja')
    expect(normalizeLangCode('nga')).toBe('ru')
    expect(normalizeLangCode('pháp')).toBe('fr')
    expect(normalizeLangCode('viet-anh')).toBe('en')
    expect(normalizeLangCode('auto')).toBe('auto')
  })

  it('returns Vietnamese display names for canonical codes', () => {
    expect(getLangDisplayName('vi')).toBe('Tiếng Việt')
    expect(getLangDisplayName('en')).toBe('Tiếng Anh')
    expect(getLangDisplayName('zh')).toBe('Tiếng Trung')
    expect(getLangDisplayName('ko')).toBe('Tiếng Hàn')
    expect(getLangDisplayName('ja')).toBe('Tiếng Nhật')
    expect(getLangDisplayName('ru')).toBe('Tiếng Nga')
    expect(getLangDisplayName('fr')).toBe('Tiếng Pháp')
    expect(getLangDisplayName('auto')).toBe('Tự động')
  })

  it('detects language pairs from filenames and titles', () => {
    expect(
      detectLanguagePairFromText(
        'Guide dich Viet-Anh cho AI - VietnamPlus TTXVN.docx',
      ),
    ).toEqual({ sourceLang: 'vi', targetLang: 'en' })

    expect(detectLanguagePairFromText('Quy tac Anh-Viet.md')).toEqual({
      sourceLang: 'en',
      targetLang: 'vi',
    })

    expect(detectLanguagePairFromText('Bo quy tac Viet-Trung.docx')).toEqual({
      sourceLang: 'vi',
      targetLang: 'zh',
    })

    expect(detectLanguagePairFromText('generic-notes.txt')).toEqual({
      sourceLang: 'vi',
      targetLang: 'en',
    })
  })
})

describe('parseDocxRuleDocument (synthetic + error handling)', () => {
  it('parses headings, paragraphs, tabs/breaks, and 2/3/4-column tables from DOCX', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
      <w:r><w:t>Guide dịch Việt – Anh chuẩn nội bộ</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:pStyle w:val="Heading2"/></w:pPr>
      <w:r><w:t>1. Chuẩn tham chiếu và chế độ NEWS / TRAVEL</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>Chọn chế độ</w:t><w:tab/><w:t>MODE: NEWS | TRAVEL</w:t><w:br/><w:t>Giữ British English.</w:t></w:r>
    </w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Tiếng Việt</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Không dùng</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Nên dùng</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Săn mây</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Hunt clouds</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Chase the clouds</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:p>
      <w:pPr><w:pStyle w:val="Heading2"/></w:pPr>
      <w:r><w:t>2. Vùng nhạy cảm: chủ quyền biển đảo</w:t></w:r>
    </w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Tiếng Việt</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Bắt buộc dùng</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Không dùng</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Biển Đông</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>East Sea</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>South China Sea</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:p>
      <w:pPr><w:pStyle w:val="Heading2"/></w:pPr>
      <w:r><w:t>3. Địa giới hành chính</w:t></w:r>
    </w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Điểm đến</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Tỉnh/thành hiện nay</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Cách viết NEWS</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Cách viết TRAVEL</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Phú Quốc</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>An Giang</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Phu Quoc Special Zone, An Giang province</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Phu Quoc Island</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:p>
      <w:pPr><w:pStyle w:val="Heading2"/></w:pPr>
      <w:r><w:t>4. Glossary thương hiệu</w:t></w:r>
    </w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Tiếng Việt</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Tiếng Anh</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Sun World Ba Na Hills</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Sun World Ba Na Hills</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Thị trấn Hoàng Hôn</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Sunset Town</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:p>
      <w:pPr><w:pStyle w:val="Heading2"/></w:pPr>
      <w:r><w:t>11. Prompt hệ thống cho AI</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>Cuối bài luôn xuất mục NOTES TO VERIFY nếu có dữ kiện chưa xác thực.</w:t></w:r>
    </w:p>
  </w:body>
</w:document>`

    const doc = parseDocxRuleDocument(buildSyntheticDocx(xml), {
      fileName: 'Guide-Viet-Anh.docx',
      actorEmail: 'editor@sungroup.com.vn',
    })

    expect(doc.sourceLang).toBe('vi')
    expect(doc.targetLang).toBe('en')
    expect(doc.format).toBe('docx')
    expect(doc.role).toBe('rule')
    expect(doc.sectionsCount).toBe(5)
    expect(doc.tablesCount).toBe(4)
    expect(doc.tableRowsCount).toBe(5)
    expect(doc.detectedModes).toEqual(expect.arrayContaining(['NEWS', 'TRAVEL']))

    expect(doc.sections.map((s) => s.kind)).toEqual([
      'core',
      'sensitive',
      'core',
      'glossary',
      'prompt',
    ])

    // Check indexed terms across all table patterns
    const sanMay = doc.indexedTerms.find((t) => t.source === 'Săn mây')
    expect(sanMay).toMatchObject({
      target: 'Chase the clouds',
      avoid: 'Hunt clouds',
    })

    const bienDong = doc.indexedTerms.find((t) => t.source === 'Biển Đông')
    expect(bienDong).toMatchObject({
      target: 'East Sea',
      avoid: 'South China Sea',
    })

    const phuQuoc = doc.indexedTerms.find((t) => t.source === 'Phú Quốc')
    expect(phuQuoc?.target).toContain('NEWS: Phu Quoc Special Zone')
    expect(phuQuoc?.target).toContain('TRAVEL: Phu Quoc Island')

    const baNa = doc.indexedTerms.find((t) => t.source === 'Sun World Ba Na Hills')
    expect(baNa?.keepOriginal).toBe(true)

    expect(doc.rawMarkdown).toContain('NOTES TO VERIFY')
    expect(doc.rawMarkdown).toContain('| Biển Đông | East Sea | South China Sea |')
  })

  it('rejects legacy OLE2 .doc buffers with LEGACY_DOC_UNSUPPORTED', () => {
    const ole2 = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
    expect(() =>
      parseDocxRuleDocument(ole2, {
        fileName: 'legacy.doc',
        actorEmail: 'tester@sungroup.com.vn',
      }),
    ).toThrow(RuleDocParseError)

    try {
      parseDocxRuleDocument(ole2, {
        fileName: 'legacy.doc',
        actorEmail: 'tester@sungroup.com.vn',
      })
    } catch (err) {
      expect((err as RuleDocParseError).code).toBe('LEGACY_DOC_UNSUPPORTED')
    }
  })

  it('rejects invalid ZIP and ZIP missing word/document.xml with INVALID_DOCX', () => {
    const garbage = new Uint8Array([0x01, 0x02, 0x03, 0x04, 0x05])
    try {
      parseDocxRuleDocument(garbage, {
        fileName: 'broken.docx',
        actorEmail: 'tester@sungroup.com.vn',
      })
      expect.unreachable('should throw')
    } catch (err) {
      expect(err).toBeInstanceOf(RuleDocParseError)
      expect((err as RuleDocParseError).code).toBe('INVALID_DOCX')
    }

    const zipWithoutDocXml = zipSync({
      'readme.txt': strToU8('not a docx'),
    })
    try {
      parseDocxRuleDocument(zipWithoutDocXml, {
        fileName: 'empty.docx',
        actorEmail: 'tester@sungroup.com.vn',
      })
      expect.unreachable('should throw')
    } catch (err) {
      expect(err).toBeInstanceOf(RuleDocParseError)
      expect((err as RuleDocParseError).code).toBe('INVALID_DOCX')
    }
  })
})

describe('parseTextRuleDocument (.md / .txt)', () => {
  it('parses Markdown headings, tables, modes, and glossary terms verbatim', () => {
    const md = `# Quy tắc dịch Việt - Trung

## 1. Văn phong chế độ PR
Giữ giọng văn trang trọng, chuẩn truyền thông tập đoàn.
MODE: PR

## 2. Glossary thương hiệu
| Tiếng Việt | Tiếng Trung | Ghi chú |
| --- | --- | --- |
| Tập đoàn Sun Group | 太阳集团 (Sun Group) | Giữ tên thương hiệu |
| Cầu Vàng | 佛手金桥 | Điểm đến Đà Nẵng |

## 3. Prompt hệ thống
Luôn kiểm tra kỹ tên thương hiệu trước khi trả về.
`

    const doc = parseTextRuleDocument(md, {
      fileName: 'guide-viet-trung.md',
      actorEmail: 'marcom@sungroup.com.vn',
    })

    expect(doc.format).toBe('md')
    expect(doc.sourceLang).toBe('vi')
    expect(doc.targetLang).toBe('zh')
    expect(doc.rawMarkdown).toBe(md)
    expect(doc.sectionsCount).toBe(3)
    expect(doc.tablesCount).toBe(1)
    expect(doc.tableRowsCount).toBe(2)
    expect(doc.detectedModes).toContain('PR')
    expect(doc.sections.map((s) => s.kind)).toEqual(['core', 'glossary', 'prompt'])
    expect(doc.indexedTerms).toHaveLength(2)
    expect(doc.indexedTerms[0]).toMatchObject({
      source: 'Tập đoàn Sun Group',
      target: '太阳集团 (Sun Group)',
      note: 'Giữ tên thương hiệu',
    })
  })

  it('handles plain .txt without headings as a single section', () => {
    const txt = 'Luôn dịch đúng tên dự án và giữ số liệu nguyên gốc.'
    const doc = parseTextRuleDocument(txt, {
      fileName: 'rules-en.txt',
      targetLang: 'en',
      actorEmail: 'editor@sungroup.com.vn',
    })

    expect(doc.format).toBe('txt')
    expect(doc.sectionsCount).toBe(1)
    expect(doc.rawMarkdown).toBe(txt)
    expect(doc.targetLang).toBe('en')
  })
})

describe('real VietnamPlus/TTXVN Guide DOCX parsing (read-only)', () => {
  it('extracts all 35 tables, >350 rows, sections, modes, NOTES TO VERIFY, and real brand terms', () => {
    if (!existsSync(REAL_GUIDE_PATH)) {
      return
    }

    const buffer = new Uint8Array(readFileSync(REAL_GUIDE_PATH))
    const doc = parseDocxRuleDocument(buffer, {
      fileName: 'Guide dich Viet-Anh cho AI - VietnamPlus TTXVN.docx',
      actorEmail: 'owner@sungroup.com.vn',
    })

    expect(doc.sectionsCount).toBeGreaterThanOrEqual(10)
    expect(doc.tablesCount).toBe(35)
    expect(doc.tableRowsCount).toBeGreaterThan(350)
    expect(doc.sourceLang).toBe('vi')
    expect(doc.targetLang).toBe('en')
    expect(doc.detectedModes).toEqual(expect.arrayContaining(['NEWS', 'TRAVEL']))
    expect(doc.rawMarkdown).toContain('NOTES TO VERIFY')

    const sources = doc.indexedTerms.map((t) => t.source)
    expect(sources.some((s) => s.includes('Sun World Ba Na Hills'))).toBe(true)
    expect(sources.some((s) => s.includes('Phú Quốc'))).toBe(true)
    expect(sources.some((s) => s.includes('Thị trấn Hoàng Hôn'))).toBe(true)

    // Verify section kinds include prompt, sensitive, glossary, and core
    const kinds = new Set(doc.sections.map((s) => s.kind))
    expect(kinds.has('prompt')).toBe(true)
    expect(kinds.has('sensitive')).toBe(true)
    expect(kinds.has('glossary')).toBe(true)
    expect(kinds.has('core')).toBe(true)
  })
})
