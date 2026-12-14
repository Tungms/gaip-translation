import { describe, expect, it, vi } from 'vitest'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { XMLValidator } from 'fast-xml-parser'
import type { EffectiveRules, LlmTextRunner } from '../src/types.ts'
import { DocxError, translateDocxBuffer } from '../src/docx/index.ts'
import { isAbortError } from '../src/engine/index.ts'

const rules: EffectiveRules = {
  langCode: 'en',
  displayName: 'English',
  hasRuleSet: true,
  styleGuidelines: ['Keep tone professional.'],
  formattingRules: [],
  glossary: [
    {
      id: 'g1',
      source: 'Sun Group',
      target: 'Sun Group',
      keepOriginal: true,
      caseSensitive: true,
    },
  ],
  doNotUse: [],
  examples: [],
}

const FAKE_PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02])

function buildSampleDocx(bodyXml: string, extraParts: Record<string, string> = {}): Uint8Array {
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Default Extension="png" ContentType="image/png"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        '</Types>',
    ),
    '_rels/.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
        '</Relationships>',
    ),
    'word/media/image1.png': FAKE_PNG,
    'word/document.xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        `<w:body>${bodyXml}</w:body>` +
        '</w:document>',
    ),
  }

  for (const [part, xml] of Object.entries(extraParts)) {
    files[part] = strToU8(xml)
  }

  return zipSync(files)
}

function createEchoBatchLlm(transform: (text: string) => string): LlmTextRunner {
  return {
    generateText: vi.fn(async ({ prompt }) => {
      const parsed = JSON.parse(prompt) as { paragraphs: string[] }
      return JSON.stringify(parsed.paragraphs.map(transform))
    }),
  }
}

describe('translateDocxBuffer', () => {
  it('translates body, inline bold/italic/color, table, header, footer, footnotes while preserving drawing & media', async () => {
    const bodyXml = [
      // Fragmented runs with same style -> should merge into single plain-text paragraph
      '<w:p><w:r><w:t xml:space="preserve">Xin </w:t></w:r><w:r><w:t>chào Sun Group</w:t></w:r></w:p>',
      // Multi-style inline paragraph: bold + italic + colored
      '<w:p>' +
        '<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Điểm nhấn </w:t></w:r>' +
        '<w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve">du lịch </w:t></w:r>' +
        '<w:r><w:rPr><w:color w:val="FF0000"/></w:rPr><w:t>đẳng cấp</w:t></w:r>' +
        '</w:p>',
      // Table
      '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Cột 1 &amp; 2</w:t></w:r></w:p></w:tc></w:tr></w:tbl>',
      // Drawing (image) paragraph
      '<w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"/></w:drawing></w:r></w:p>',
    ].join('')

    const headerXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:p><w:r><w:t>Tiêu đề đầu trang</w:t></w:r></w:p>' +
      '</w:hdr>'

    const footerXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:p><w:r><w:t>Chân trang tài liệu</w:t></w:r></w:p>' +
      '</w:ftr>'

    const footnotesXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:footnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:footnote w:id="1"><w:p><w:r><w:t>Chú thích số 1</w:t></w:r></w:p></w:footnote>' +
      '</w:footnotes>'

    const input = buildSampleDocx(bodyXml, {
      'word/header1.xml': headerXml,
      'word/footer1.xml': footerXml,
      'word/footnotes.xml': footnotesXml,
    })

    const llm = createEchoBatchLlm((text) => {
      if (text.includes('<g id="1">')) {
        return '<g id="1">Highlight </g><g id="2">tourism </g><g id="3">world-class</g>'
      }
      return `[EN] ${text}`
    })

    const result = await translateDocxBuffer(input, rules, llm)

    expect(result.paragraphCount).toBe(6)
    expect(result.postCheck.passed).toBe(true)
    expect(result.postCheck.appliedGlossaryCount).toBe(1)

    const outFiles = unzipSync(result.outputBuffer)
    expect(outFiles['word/media/image1.png']).toEqual(FAKE_PNG)

    const outDocXml = strFromU8(outFiles['word/document.xml'])
    const outHeaderXml = strFromU8(outFiles['word/header1.xml'])
    const outFooterXml = strFromU8(outFiles['word/footer1.xml'])
    const outFootnotesXml = strFromU8(outFiles['word/footnotes.xml'])

    expect(XMLValidator.validate(outDocXml)).toBe(true)
    expect(XMLValidator.validate(outHeaderXml)).toBe(true)
    expect(XMLValidator.validate(outFooterXml)).toBe(true)
    expect(XMLValidator.validate(outFootnotesXml)).toBe(true)

    expect(outDocXml).toContain('[EN] Xin chào Sun Group')
    expect(outDocXml).toContain('<w:b')
    expect(outDocXml).toContain('<w:i')
    expect(outDocXml).toContain('w:val="FF0000"')
    expect(outDocXml).toContain('Highlight ')
    expect(outDocXml).toContain('tourism ')
    expect(outDocXml).toContain('world-class')
    expect(outDocXml).toContain('<w:tbl>')
    expect(outDocXml).toContain('[EN] Cột 1 &amp; 2')
    expect(outDocXml).toContain('<w:drawing>')
    expect(outDocXml).not.toContain('<g id=')

    expect(outHeaderXml).toContain('[EN] Tiêu đề đầu trang')
    expect(outFooterXml).toContain('[EN] Chân trang tài liệu')
    expect(outFootnotesXml).toContain('[EN] Chú thích số 1')
  })

  it('falls back cleanly to dominant style run without leaking <g> tags when LLM corrupts tags', async () => {
    const bodyXml =
      '<w:p>' +
      '<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Ngắn </w:t></w:r>' +
      '<w:r><w:rPr><w:i/></w:rPr><w:t>Đây là đoạn chữ dài hơn làm style chủ đạo</w:t></w:r>' +
      '</w:p>'

    const input = buildSampleDocx(bodyXml)
    const brokenTagLlm = createEchoBatchLlm(
      () => '<g id="1">Short broken tag without closing and missing id 2',
    )

    const result = await translateDocxBuffer(input, rules, brokenTagLlm)
    const outDocXml = strFromU8(unzipSync(result.outputBuffer)['word/document.xml'])

    expect(XMLValidator.validate(outDocXml)).toBe(true)
    expect(outDocXml).not.toContain('<g')
    expect(outDocXml).not.toContain('</g>')
    expect(outDocXml).toContain('Short broken tag without closing and missing id 2')
  })

  it('chunks large documents (>30 paragraphs) with read-only contextBefore', async () => {
    const paragraphs = Array.from(
      { length: 35 },
      (_v, idx) => `<w:p><w:r><w:t>Đoạn văn số ${idx + 1}</w:t></w:r></w:p>`,
    ).join('')

    const input = buildSampleDocx(paragraphs)
    const receivedPayloads: Array<{ contextBefore: string[]; paragraphs: string[] }> = []

    const llm: LlmTextRunner = {
      generateText: vi.fn(async ({ prompt }) => {
        const parsed = JSON.parse(prompt) as { contextBefore: string[]; paragraphs: string[] }
        receivedPayloads.push(parsed)
        return JSON.stringify(parsed.paragraphs.map((p) => `TR:${p}`))
      }),
    }

    const result = await translateDocxBuffer(input, rules, llm, {
      batchSize: 10,
      concurrency: 1,
    })

    expect(result.paragraphCount).toBe(35)
    expect(receivedPayloads).toHaveLength(4)
    expect(receivedPayloads[0].contextBefore).toEqual([])
    expect(receivedPayloads[1].contextBefore).toEqual([
      'Đoạn văn số 8',
      'Đoạn văn số 9',
      'Đoạn văn số 10',
    ])

    const outDocXml = strFromU8(unzipSync(result.outputBuffer)['word/document.xml'])
    expect(outDocXml).toContain('TR:Đoạn văn số 1')
    expect(outDocXml).toContain('TR:Đoạn văn số 35')
  })

  it('aborts cleanly on AbortSignal without continuing remaining batches', async () => {
    const paragraphs = Array.from(
      { length: 20 },
      (_v, idx) => `<w:p><w:r><w:t>Paragraph ${idx + 1}</w:t></w:r></w:p>`,
    ).join('')
    const input = buildSampleDocx(paragraphs)

    const controller = new AbortController()
    let calls = 0
    const llm: LlmTextRunner = {
      generateText: vi.fn(async ({ prompt }) => {
        calls += 1
        controller.abort()
        const parsed = JSON.parse(prompt) as { paragraphs: string[] }
        return JSON.stringify(parsed.paragraphs.map((p) => `TR:${p}`))
      }),
    }

    await expect(
      translateDocxBuffer(input, rules, llm, {
        batchSize: 5,
        concurrency: 1,
        signal: controller.signal,
      }),
    ).rejects.toSatisfy((err: unknown) => isAbortError(err))

    expect(calls).toBe(1)
  })

  it('rejects legacy OLE2 .doc files and corrupted/non-DOCX buffers with typed DocxError codes', async () => {
    const dummyLlm = createEchoBatchLlm((t) => t)

    // OLE2 magic bytes
    const legacyDoc = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
    await expect(translateDocxBuffer(legacyDoc, rules, dummyLlm)).rejects.toSatisfy(
      (err: unknown) => err instanceof DocxError && err.code === 'LEGACY_DOC_UNSUPPORTED',
    )

    // Plain non-ZIP bytes
    const plainBytes = strToU8('This is not a zip file')
    await expect(translateDocxBuffer(plainBytes, rules, dummyLlm)).rejects.toSatisfy(
      (err: unknown) => err instanceof DocxError && err.code === 'INVALID_DOCX',
    )

    // Valid ZIP missing word/document.xml
    const zipWithoutDoc = zipSync({ 'hello.txt': strToU8('hi') })
    await expect(translateDocxBuffer(zipWithoutDoc, rules, dummyLlm)).rejects.toSatisfy(
      (err: unknown) => err instanceof DocxError && err.code === 'INVALID_DOCX',
    )

    // ZIP with malformed word/document.xml
    const brokenXmlDocx = zipSync({
      'word/document.xml': strToU8('<w:document><w:body><w:p><w:r></w:document>'),
    })
    await expect(translateDocxBuffer(brokenXmlDocx, rules, dummyLlm)).rejects.toSatisfy(
      (err: unknown) => err instanceof DocxError && err.code === 'INVALID_DOCX',
    )
  })
})
