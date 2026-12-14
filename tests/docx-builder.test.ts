import { describe, expect, it } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import { XMLValidator } from 'fast-xml-parser'
import { buildDocxFromMarkdown, suggestDocxFileName } from '../src/docx/index.ts'

describe('buildDocxFromMarkdown', () => {
  it('builds a valid .docx archive from Markdown containing headings, emphasis, lists, and tables', async () => {
    const md = [
      '# Executive Summary',
      '',
      'Welcome to **Sun Group** and our *world-class* resorts.',
      '',
      '## Key Highlights',
      '',
      '- First bullet item with **bold**',
      '- Second bullet item',
      '',
      '### Steps',
      '',
      '1. Prepare translation rules',
      '2. Run post-check validation',
      '',
      '| Destination | Region |',
      '| --- | --- |',
      '| Ba Na Hills | Da Nang |',
      '| Fansipan | Lao Cai |',
    ].join('\n')

    const buffer = await buildDocxFromMarkdown({
      title: 'Sun Group Annual Report',
      contentMarkdown: md,
      targetLang: 'en',
    })

    expect(buffer.byteLength).toBeGreaterThan(500)
    // ZIP magic bytes PK\x03\x04
    expect(buffer[0]).toBe(0x50)
    expect(buffer[1]).toBe(0x4b)

    const files = unzipSync(buffer)
    expect(files['word/document.xml']).toBeDefined()

    const docXml = strFromU8(files['word/document.xml'])
    expect(XMLValidator.validate(docXml)).toBe(true)

    expect(docXml).toContain('Sun Group Annual Report')
    expect(docXml).toContain('Executive Summary')
    expect(docXml).toContain('Sun Group')
    expect(docXml).toContain('world-class')
    expect(docXml).toContain('<w:b')
    expect(docXml).toContain('<w:i')
    expect(docXml).toContain('First bullet item with ')
    expect(docXml).toContain('Prepare translation rules')
    expect(docXml).toContain('<w:tbl>')
    expect(docXml).toContain('Ba Na Hills')
    expect(docXml).toContain('Fansipan')
  })

  it('supports pre-parsed DocumentBlock[] directly', async () => {
    const buffer = await buildDocxFromMarkdown({
      contentMarkdown: '',
      blocks: [
        { type: 'title', text: 'Structured Article' },
        { type: 'heading', level: 2, text: 'Overview' },
        { type: 'paragraph', text: 'Body paragraph content.' },
        { type: 'list', ordered: false, items: ['Alpha', 'Beta'] },
        {
          type: 'table',
          rows: [
            ['Key', 'Value'],
            ['Brand', 'Sun Group'],
          ],
        },
      ],
    })

    const docXml = strFromU8(unzipSync(buffer)['word/document.xml'])
    expect(XMLValidator.validate(docXml)).toBe(true)
    expect(docXml).toContain('Structured Article')
    expect(docXml).toContain('Body paragraph content.')
    expect(docXml).toContain('Alpha')
    expect(docXml).toContain('Sun Group')
  })
})

describe('suggestDocxFileName', () => {
  it('sanitizes unsafe filename characters and appends targetLang suffix cleanly', () => {
    expect(suggestDocxFileName('Báo cáo Q4: 2026?.docx', 'en')).toBe('Báo_cáo_Q4_2026_en.docx')
    expect(suggestDocxFileName('/tmp/uploads/proposal_en.docx', 'EN')).toBe('proposal_en.docx')
    expect(suggestDocxFileName(undefined, 'ja')).toBe('translation_ja.docx')
    expect(suggestDocxFileName('../../../etc/passwd', 'vi')).toBe('passwd_vi.docx')
  })

  it('truncates long Vietnamese filenames at word boundaries without cutting words mid-syllable', () => {
    const longTitle =
      'Thương hiệu công viên chủ đề Việt Nam duy nhất được gọi tên trong gợi ý du lịch cuối năm trên truyền hình Mỹ.docx'
    const result = suggestDocxFileName(longTitle, 'en')
    expect(result).toBe(
      'Thương_hiệu_công_viên_chủ_đề_Việt_Nam_duy_nhất_được_gọi_tên_en.docx',
    )
    expect(result).not.toContain('_tr_en.docx')
    expect(result.endsWith('_en.docx')).toBe(true)

    const stem = result.replace(/_en\.docx$/, '')
    expect(stem.length).toBeLessThanOrEqual(64)
    expect(stem.endsWith('_')).toBe(false)
    expect(stem.endsWith('-')).toBe(false)
  })

  it('handles hyphen boundaries and single unbroken tokens longer than the stem limit', () => {
    const hyphenated =
      'sun-world-ba-na-hills-golden-bridge-international-press-release-vietnam-tourism-2026.docx'
    const hyphenResult = suggestDocxFileName(hyphenated, 'en')
    expect(hyphenResult).toBe(
      'sun-world-ba-na-hills-golden-bridge-international-press-release_en.docx',
    )

    const singleLongToken = `${'a'.repeat(90)}.docx`
    const singleResult = suggestDocxFileName(singleLongToken, 'vi')
    expect(singleResult).toBe(`${'a'.repeat(64)}_vi.docx`)
  })
})
