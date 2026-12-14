import { describe, expect, it } from 'vitest'
import type { GlossaryEntry } from '../src/types.ts'
import {
  mergeGlossaryEntries,
  parseGlossaryCsv,
  parseGlossaryJson,
  serializeGlossaryCsv,
  serializeGlossaryJson,
} from '../src/rules/index.ts'

describe('CSV glossary parse & serialize', () => {
  it('parses UTF-8 Vietnamese CSV with BOM, commas, escaped quotes, newlines, and keepOriginal auto-target', () => {
    const csv = [
      '\uFEFFsource,target,keepOriginal,caseSensitive,note',
      'Sun Group,,true,true,"Thương hiệu Tập đoàn, giữ nguyên ""100%"""',
      '"Khu du lịch, nghỉ dưỡng","resort, leisure complex",false,false,"Dòng 1\nDòng 2"',
      'Cáp treo,cable car,false,false,Phổ thông',
    ].join('\r\n')

    const parsed = parseGlossaryCsv(csv)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return

    expect(parsed.entries).toHaveLength(3)
    expect(parsed.entries[0]).toMatchObject({
      source: 'Sun Group',
      target: 'Sun Group',
      keepOriginal: true,
      caseSensitive: true,
      note: 'Thương hiệu Tập đoàn, giữ nguyên "100%"',
    })
    expect(parsed.entries[1]).toMatchObject({
      source: 'Khu du lịch, nghỉ dưỡng',
      target: 'resort, leisure complex',
      keepOriginal: false,
      caseSensitive: false,
      note: 'Dòng 1\nDòng 2',
    })
    expect(parsed.entries[2]).toMatchObject({
      source: 'Cáp treo',
      target: 'cable car',
      keepOriginal: false,
      caseSensitive: false,
      note: 'Phổ thông',
    })

    // Round-trip serialize -> parse
    const serialized = serializeGlossaryCsv(parsed.entries)
    const reparsed = parseGlossaryCsv(serialized)
    expect(reparsed.ok).toBe(true)
    if (!reparsed.ok) return
    expect(reparsed.entries.map(({ id: _id, ...rest }) => rest)).toEqual(
      parsed.entries.map(({ id: _id, ...rest }) => rest),
    )
  })

  it('reports exact line numbers for missing source or missing target when keepOriginal=false', () => {
    const badCsv = [
      'source,target,keepOriginal,caseSensitive,note',
      'Sun Group,,true,true,OK',
      ',Missing source,false,false,Lỗi dòng 3',
      'Thiếu đích,,false,false,Lỗi dòng 4',
    ].join('\n')

    const parsed = parseGlossaryCsv(badCsv)
    expect(parsed.ok).toBe(false)
    if (parsed.ok) return

    expect(parsed.errors).toHaveLength(2)
    expect(parsed.errors[0].line).toBe(3)
    expect(parsed.errors[1].line).toBe(4)
  })

  it('rejects CSV missing source header or unclosed quote', () => {
    const noSource = parseGlossaryCsv('term,translation\nA,B')
    expect(noSource.ok).toBe(false)
    if (!noSource.ok) {
      expect(noSource.errors[0].line).toBe(1)
    }

    const unclosed = parseGlossaryCsv('source,target\n"Sun Group,Sun Group')
    expect(unclosed.ok).toBe(false)
    if (!unclosed.ok) {
      expect(unclosed.errors[0].line).toBe(2)
    }
  })
})

describe('JSON glossary parse & serialize', () => {
  it('accepts bare GlossaryEntry[] and { glossary: [...] } payloads and round-trips', () => {
    const wrapped = JSON.stringify({
      glossary: [
        { source: 'Sun World', keepOriginal: true, caseSensitive: true },
        { source: 'Bến du thuyền', target: 'marina', note: 'Bất động sản ven biển' },
      ],
    })

    const parsed = parseGlossaryJson(wrapped)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return

    expect(parsed.entries).toHaveLength(2)
    expect(parsed.entries[0].target).toBe('Sun World')
    expect(parsed.entries[1]).toMatchObject({
      source: 'Bến du thuyền',
      target: 'marina',
      keepOriginal: false,
      caseSensitive: false,
      note: 'Bất động sản ven biển',
    })

    const serialized = serializeGlossaryJson(parsed.entries)
    const reparsed = parseGlossaryJson(serialized)
    expect(reparsed.ok).toBe(true)
    if (!reparsed.ok) return
    expect(reparsed.entries).toEqual(parsed.entries)
  })

  it('reports syntax errors and exact 1-based item index for malformed JSON entries', () => {
    const syntaxErr = parseGlossaryJson('{ not valid json')
    expect(syntaxErr.ok).toBe(false)

    const wrongRoot = parseGlossaryJson('{"items": []}')
    expect(wrongRoot.ok).toBe(false)

    const badItems = parseGlossaryJson(
      JSON.stringify([
        { source: 'Hợp lệ', target: 'Valid' },
        { source: '', target: 'Thiếu source' },
        { source: 'Thiếu target', keepOriginal: false },
      ]),
    )
    expect(badItems.ok).toBe(false)
    if (badItems.ok) return

    expect(badItems.errors).toHaveLength(2)
    expect(badItems.errors[0].line).toBe(2)
    expect(badItems.errors[1].line).toBe(3)
  })
})

describe('mergeGlossaryEntries', () => {
  const existing: GlossaryEntry[] = [
    {
      id: 'id-1',
      source: 'Sun Group',
      target: 'Sun Group',
      keepOriginal: true,
      caseSensitive: true,
    },
    {
      id: 'id-2',
      source: 'Khu du lịch',
      target: 'tourist complex',
      keepOriginal: false,
      caseSensitive: false,
    },
  ]

  it('merges by source respecting caseSensitive and counts added/updated/skipped/total', () => {
    const incoming: GlossaryEntry[] = [
      // Identical -> skipped
      {
        id: 'new-1',
        source: 'Sun Group',
        target: 'Sun Group',
        keepOriginal: true,
        caseSensitive: true,
      },
      // Different case with both caseSensitive=true -> treated as new entry (added)
      {
        id: 'new-2',
        source: 'sun group',
        target: 'Sun Group',
        keepOriginal: false,
        caseSensitive: true,
      },
      // Case-insensitive match with different target -> updated (preserves existing id-2)
      {
        id: 'new-3',
        source: 'khu du lịch',
        target: 'tourism destination',
        keepOriginal: false,
        caseSensitive: false,
      },
      // Brand new -> added
      {
        id: 'new-4',
        source: 'Cầu Hôn',
        target: 'Kiss Bridge',
        keepOriginal: false,
        caseSensitive: false,
      },
    ]

    const { entries, stats } = mergeGlossaryEntries(existing, incoming, 'merge')
    expect(stats).toEqual({ added: 2, updated: 1, skipped: 1, total: 4 })

    const updatedKdl = entries.find((e) => e.id === 'id-2')
    expect(updatedKdl?.target).toBe('tourism destination')
    expect(entries.some((e) => e.source === 'Cầu Hôn')).toBe(true)
  })

  it('replaces existing glossary completely in replace mode', () => {
    const incoming: GlossaryEntry[] = [
      {
        id: 'rep-1',
        source: 'Cầu Vàng',
        target: 'Golden Bridge',
        keepOriginal: false,
        caseSensitive: false,
      },
    ]

    const { entries, stats } = mergeGlossaryEntries(existing, incoming, 'replace')
    expect(stats).toEqual({ added: 1, updated: 0, skipped: 0, total: 1 })
    expect(entries).toHaveLength(1)
    expect(entries[0].source).toBe('Cầu Vàng')
  })
})
