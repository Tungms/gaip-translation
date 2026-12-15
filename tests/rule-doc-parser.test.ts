import { existsSync, readFileSync } from 'node:fs'
import { zipSync, strToU8 } from 'fflate'
import { describe, expect, it } from 'vitest'
import {
  RuleDocParseError,
  detectColumnLangCode,
  detectLanguagePairFromText,
  detectRuleDocRole,
  getLangDisplayName,
  normalizeLangCode,
  parseDocxRuleDocument,
  parseTextRuleDocument,
  parseXlsxRuleDocument,
} from '../src/rules/index.ts'

const REAL_GUIDE_PATH =
  '/Users/tungms/Downloads/Guide dich Viet-Anh cho AI - VietnamPlus TTXVN.docx'

function buildSyntheticDocx(documentXml: string): Uint8Array {
  return zipSync({
    'word/document.xml': strToU8(documentXml),
  })
}

describe('lang utilities', () => {
  it('normalizes language codes, locale tags, Chinese variants, universal markers, and Vietnamese/English names', () => {
    expect(normalizeLangCode('vi-VN')).toBe('vi')
    expect(normalizeLangCode('en-US')).toBe('en')
    expect(normalizeLangCode('zh')).toBe('zh')
    expect(normalizeLangCode('zh-CN')).toBe('zh-hans')
    expect(normalizeLangCode('zh-SG')).toBe('zh-hans')
    expect(normalizeLangCode('zh-Hans')).toBe('zh-hans')
    expect(normalizeLangCode('giản thể')).toBe('zh-hans')
    expect(normalizeLangCode('simplified chinese')).toBe('zh-hans')
    expect(normalizeLangCode('zh-TW')).toBe('zh-hant')
    expect(normalizeLangCode('zh-HK')).toBe('zh-hant')
    expect(normalizeLangCode('zh-Hant')).toBe('zh-hant')
    expect(normalizeLangCode('phồn thể')).toBe('zh-hant')
    expect(normalizeLangCode('tiếng đài')).toBe('zh-hant')
    expect(normalizeLangCode('traditional chinese')).toBe('zh-hant')
    expect(normalizeLangCode('tiếng anh')).toBe('en')
    expect(normalizeLangCode('Tiếng Việt')).toBe('vi')
    expect(normalizeLangCode('trung')).toBe('zh')
    expect(normalizeLangCode('hàn')).toBe('ko')
    expect(normalizeLangCode('nhật')).toBe('ja')
    expect(normalizeLangCode('nga')).toBe('ru')
    expect(normalizeLangCode('pháp')).toBe('fr')
    expect(normalizeLangCode('tiếng thái')).toBe('th')
    expect(normalizeLangCode('thai')).toBe('th')
    expect(normalizeLangCode('tiếng hindi')).toBe('hi')
    expect(normalizeLangCode('hindi')).toBe('hi')
    expect(normalizeLangCode('tiếng ả rập')).toBe('ar')
    expect(normalizeLangCode('arabic')).toBe('ar')
    expect(normalizeLangCode('*')).toBe('all')
    expect(normalizeLangCode('all')).toBe('all')
    expect(normalizeLangCode('mọi ngôn ngữ')).toBe('all')
    expect(normalizeLangCode('dùng chung')).toBe('all')
    expect(normalizeLangCode('viet-anh')).toBe('en')
    expect(normalizeLangCode('vi-zh-hans')).toBe('zh-hans')
    expect(normalizeLangCode('vi-zh-hant')).toBe('zh-hant')
    expect(normalizeLangCode('auto')).toBe('auto')
  })

  it('returns Vietnamese display names for canonical codes', () => {
    expect(getLangDisplayName('vi')).toBe('Tiếng Việt')
    expect(getLangDisplayName('en')).toBe('Tiếng Anh')
    expect(getLangDisplayName('zh')).toBe('Tiếng Trung')
    expect(getLangDisplayName('zh-hans')).toBe('Tiếng Trung (Giản thể)')
    expect(getLangDisplayName('zh-hant')).toBe('Tiếng Trung (Phồn thể)')
    expect(getLangDisplayName('ko')).toBe('Tiếng Hàn')
    expect(getLangDisplayName('ja')).toBe('Tiếng Nhật')
    expect(getLangDisplayName('ru')).toBe('Tiếng Nga')
    expect(getLangDisplayName('fr')).toBe('Tiếng Pháp')
    expect(getLangDisplayName('th')).toBe('Tiếng Thái')
    expect(getLangDisplayName('hi')).toBe('Tiếng Hindi')
    expect(getLangDisplayName('ar')).toBe('Tiếng Ả Rập')
    expect(getLangDisplayName('all')).toBe('Tất cả ngôn ngữ (Dùng chung)')
    expect(getLangDisplayName('auto')).toBe('Tự động')
  })

  it('detects language pairs, universal docs, and roles from filenames and titles', () => {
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

    expect(detectLanguagePairFromText('vi-en-guide.docx')).toEqual({ sourceLang: 'vi', targetLang: 'en' })
    expect(detectLanguagePairFromText('vi-ru-guide.md')).toEqual({ sourceLang: 'vi', targetLang: 'ru' })
    expect(detectLanguagePairFromText('vi-ko-guide.md')).toEqual({ sourceLang: 'vi', targetLang: 'ko' })
    expect(detectLanguagePairFromText('vi-zh-hans-guide.md')).toEqual({ sourceLang: 'vi', targetLang: 'zh-hans' })
    expect(detectLanguagePairFromText('vi-zh-hant-guide.md')).toEqual({ sourceLang: 'vi', targetLang: 'zh-hant' })
    expect(detectLanguagePairFromText('vi-th-guide.md')).toEqual({ sourceLang: 'vi', targetLang: 'th' })
    expect(detectLanguagePairFromText('vi-hi-guide.md')).toEqual({ sourceLang: 'vi', targetLang: 'hi' })
    expect(detectLanguagePairFromText('vi-ar-guide.md')).toEqual({ sourceLang: 'vi', targetLang: 'ar' })
    expect(detectLanguagePairFromText('general-rules.md')).toEqual({ sourceLang: 'auto', targetLang: 'all' })
    expect(detectLanguagePairFromText('vi-intl-core-rules.md')).toEqual({ sourceLang: 'vi', targetLang: 'all' })
    expect(detectLanguagePairFromText('vi-multilingual-guide.md')).toEqual({ sourceLang: 'vi', targetLang: 'all' })
    expect(
      detectLanguagePairFromText(
        'international-glossary.md',
        'Bảng Thuật Ngữ Tên Riêng Quốc Tế',
      ),
    ).toEqual({ sourceLang: 'vi', targetLang: 'all' })

    expect(detectLanguagePairFromText('generic-notes.txt')).toEqual({
      sourceLang: 'vi',
      targetLang: 'en',
    })

    expect(detectRuleDocRole('vi-th-guide.md')).toBe('rule')
    expect(detectRuleDocRole('international-glossary.xlsx')).toBe('rule')
    expect(detectRuleDocRole('sample-travel-article.md')).toBe('reference')

    expect(detectColumnLangCode('Tiếng Nga (RU)')).toBe('ru')
    expect(detectColumnLangCode('Tiếng Trung Giản thể (ZH-Hans)')).toBe('zh-hans')
    expect(detectColumnLangCode('Tiếng Trung Phồn thể / Đài (ZH-Hant)')).toBe('zh-hant')
    expect(detectColumnLangCode('Tiếng Đài')).toBe('zh-hant')
    expect(detectColumnLangCode('Tiếng Thái (TH)')).toBe('th')
    expect(detectColumnLangCode('Tiếng Ả Rập (AR)')).toBe('ar')
    expect(detectColumnLangCode('ACC quản trị')).toBeNull()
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

function buildSyntheticXlsx(): Uint8Array {
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="Glossary" sheetId="1" r:id="rId1"/></sheets>
</workbook>`
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`
  const sharedStrings = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="15" uniqueCount="15">
  <si><t>I</t></si>
  <si><t>PHÚ QUỐC</t></si>
  <si><t>Tiếng Anh</t></si>
  <si><t>Tiếng Trung</t></si>
  <si><t>Tiếng Đài</t></si>
  <si><t>Tiếng Thái</t></si>
  <si><t>Tiếng Ả Rập</t></si>
  <si><t>Đảo Phú Quốc</t></si>
  <si><t>Phu Quoc Island</t></si>
  <si><t>富国岛</t></si>
  <si><t>富國島</t></si>
  <si><t>เกาะฟูก๊วก</t></si>
  <si><t>جزيرة فو كووك</t></si>
  <si><t>Cầu Hôn</t></si>
  <si><r><t>Kiss </t></r><r><t>Bridge</t></r></si>
</sst>`
  const sheet1 = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1">
      <c r="A1" t="s"><v>0</v></c>
      <c r="B1" t="s"><v>1</v></c>
      <c r="C1" t="s"><v>2</v></c>
      <c r="D1" t="s"><v>3</v></c>
      <c r="E1" t="s"><v>4</v></c>
      <c r="F1" t="s"><v>5</v></c>
      <c r="G1" t="s"><v>6</v></c>
    </row>
    <row r="2">
      <c r="B2" t="s"><v>7</v></c>
      <c r="C2" t="s"><v>8</v></c>
      <c r="D2" t="s"><v>9</v></c>
      <c r="E2" t="s"><v>10</v></c>
      <c r="F2" t="s"><v>11</v></c>
      <c r="G2" t="s"><v>12</v></c>
    </row>
    <row r="3">
      <c r="B3" t="s"><v>13</v></c>
      <c r="C3" t="s"><v>14</v></c>
      <c r="F3" t="inlineStr"><is><t>สะพานแห่งความรัก</t></is></c>
      <c r="G3" t="inlineStr"><is><t>جسر العشاق</t></is></c>
    </row>
  </sheetData>
</worksheet>`

  return zipSync({
    'xl/workbook.xml': strToU8(workbook),
    'xl/_rels/workbook.xml.rels': strToU8(rels),
    'xl/sharedStrings.xml': strToU8(sharedStrings),
    'xl/worksheets/sheet1.xml': strToU8(sheet1),
  })
}

describe('parseXlsxRuleDocument & multi-column international glossary tables', () => {
  it('parses .xlsx workbook with shared strings, rich text, inline strings, and multi-language columns', () => {
    const doc = parseXlsxRuleDocument(buildSyntheticXlsx(), {
      fileName: 'international-glossary.xlsx',
      actorEmail: 'editor@sungroup.com.vn',
    })

    expect(doc.format).toBe('xlsx')
    expect(doc.sourceLang).toBe('vi')
    expect(doc.targetLang).toBe('all')
    expect(doc.tablesCount).toBe(1)
    expect(doc.indexedTerms).toHaveLength(2)

    const pq = doc.indexedTerms.find((t) => t.source === 'Đảo Phú Quốc')
    expect(pq?.targetsByLang).toEqual({
      en: 'Phu Quoc Island',
      'zh-hans': '富国岛',
      'zh-hant': '富國島',
      th: 'เกาะฟูก๊วก',
      ar: 'جزيرة فو كووك',
    })

    const bridge = doc.indexedTerms.find((t) => t.source === 'Cầu Hôn')
    expect(bridge?.targetsByLang).toEqual({
      en: 'Kiss Bridge',
      th: 'สะพานแห่งความรัก',
      ar: 'جسر العشاق',
    })
  })

  it('rejects legacy .xls OLE2 files and corrupted .xlsx buffers cleanly', () => {
    const ole2 = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
    try {
      parseXlsxRuleDocument(ole2, { fileName: 'legacy.xls', actorEmail: 'a@b.com' })
      expect.unreachable('should throw')
    } catch (err) {
      expect(err).toBeInstanceOf(RuleDocParseError)
      expect((err as RuleDocParseError).code).toBe('LEGACY_XLS_UNSUPPORTED')
    }

    const notZip = new Uint8Array([0x00, 0x01, 0x02, 0x03])
    try {
      parseXlsxRuleDocument(notZip, { fileName: 'bad.xlsx', actorEmail: 'a@b.com' })
      expect.unreachable('should throw')
    } catch (err) {
      expect(err).toBeInstanceOf(RuleDocParseError)
      expect((err as RuleDocParseError).code).toBe('INVALID_XLSX')
    }
  })

  it('extracts targetsByLang and per-language avoidByLang from multi-column Markdown tables', () => {
    const md = `# Hướng dẫn đa ngôn ngữ

## 3.1 Chủ quyền biển đảo
| Tiếng Việt | Tiếng Nga (RU) | Tiếng Trung Giản thể (ZH-Hans) | Tiếng Trung Phồn thể (ZH-Hant) | Tiếng Thái (TH) | Tiếng Hindi (HI) | Tiếng Ả Rập (AR) |
| --- | --- | --- | --- | --- | --- | --- |
| **Biển Đông** *(Cấm dịch là South China Sea)* | Восточное море *(không dùng Южно-Китайское море)* | 东海 *(không dùng 南海)* | 東海 *(không dùng 南海)* | ทะเลตะวันออก *(không dùng ทะเลจีนใต้)* | पूर्वी सागर (ईस्ट सी) *(không dùng दक्षिण चीन सागर)* | البحر الشرقي *(không dùng بحر الصين الجنوبي)* |
`
    const doc = parseTextRuleDocument(md, {
      fileName: 'vi-multilingual-guide.md',
      actorEmail: 'editor@sungroup.com.vn',
    })

    expect(doc.sourceLang).toBe('vi')
    expect(doc.targetLang).toBe('all')
    const row = doc.indexedTerms.find((t) => t.source === 'Biển Đông')
    expect(row).toBeDefined()
    expect(row?.targetsByLang).toEqual({
      ru: 'Восточное море',
      'zh-hans': '东海',
      'zh-hant': '東海',
      th: 'ทะเลตะวันออก',
      hi: 'पूर्वी सागर (ईस्ट सी)',
      ar: 'البحر الشرقي',
    })
    expect(row?.avoidByLang).toEqual({
      ru: 'Южно-Китайское море',
      'zh-hans': '南海',
      'zh-hant': '南海',
      th: 'ทะเลจีนใต้',
      hi: 'दक्षिण चीन सागर',
      ar: 'بحر الصين الجنوبي',
    })
  })
})
