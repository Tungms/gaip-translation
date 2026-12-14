import {
  BorderStyle,
  Document,
  HeadingLevel,
  LevelFormat,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx'
import type { DocumentBlock } from '../types.ts'

export interface BuildDocxOptions {
  title?: string
  contentMarkdown: string
  targetLang?: string
  blocks?: DocumentBlock[]
}

const HEADING_LEVELS = {
  1: HeadingLevel.HEADING_1,
  2: HeadingLevel.HEADING_2,
  3: HeadingLevel.HEADING_3,
  4: HeadingLevel.HEADING_4,
} as const

/**
 * Parse simple inline Markdown (`***bold italic***`, `**bold**`, `*italic*`, `` `code` ``)
 * into `docx` `TextRun[]`.
 */
function parseInlineRuns(text: string, extraStyle?: { bold?: boolean }): TextRun[] {
  const runs: TextRun[] = []
  const tokenRe = /(\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g
  let lastIndex = 0
  let match: RegExpExecArray | null = tokenRe.exec(text)

  while (match !== null) {
    if (match.index > lastIndex) {
      runs.push(
        new TextRun({
          text: text.slice(lastIndex, match.index),
          ...(extraStyle?.bold ? { bold: true } : {}),
        }),
      )
    }

    const token = match[0]
    if (token.startsWith('***') && token.endsWith('***')) {
      runs.push(
        new TextRun({
          text: token.slice(3, -3),
          bold: true,
          italics: true,
        }),
      )
    } else if (token.startsWith('**') && token.endsWith('**')) {
      runs.push(
        new TextRun({
          text: token.slice(2, -2),
          bold: true,
        }),
      )
    } else if (token.startsWith('*') && token.endsWith('*')) {
      runs.push(
        new TextRun({
          text: token.slice(1, -1),
          italics: true,
          ...(extraStyle?.bold ? { bold: true } : {}),
        }),
      )
    } else if (token.startsWith('`') && token.endsWith('`')) {
      runs.push(
        new TextRun({
          text: token.slice(1, -1),
          font: 'Courier New',
          ...(extraStyle?.bold ? { bold: true } : {}),
        }),
      )
    }

    lastIndex = match.index + token.length
    match = tokenRe.exec(text)
  }

  if (lastIndex < text.length) {
    runs.push(
      new TextRun({
        text: text.slice(lastIndex),
        ...(extraStyle?.bold ? { bold: true } : {}),
      }),
    )
  }

  if (runs.length === 0) {
    runs.push(new TextRun({ text: '' }))
  }

  return runs
}

function isMarkdownTableSeparator(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed.includes('|')) return false
  const cells = trimmed
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim())
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c))
}

function splitMarkdownTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim())
}

/**
 * Parse Markdown text into structured `DocumentBlock[]` supporting headings (`#`–`####`),
 * bullet lists (`-`/`*`), numbered lists (`1.`), pipe tables, and paragraphs.
 */
export function parseMarkdownToBlocks(markdown: string): DocumentBlock[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  const blocks: DocumentBlock[] = []
  let i = 0

  while (i < lines.length) {
    const rawLine = lines[i]
    const trimmed = rawLine.trim()

    if (!trimmed) {
      i += 1
      continue
    }

    // Headings # to ####
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/)
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length,
        text: headingMatch[2].trim(),
      })
      i += 1
      continue
    }

    // Markdown table: header row + separator row
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isMarkdownTableSeparator(lines[i + 1])
    ) {
      const rows: string[][] = [splitMarkdownTableRow(trimmed)]
      i += 2
      while (i < lines.length && lines[i].trim().includes('|')) {
        rows.push(splitMarkdownTableRow(lines[i]))
        i += 1
      }
      blocks.push({ type: 'table', rows })
      continue
    }

    // Bullet list (- or *)
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ''))
        i += 1
      }
      blocks.push({ type: 'list', ordered: false, items })
      continue
    }

    // Numbered list (1. 2. ...)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''))
        i += 1
      }
      blocks.push({ type: 'list', ordered: true, items })
      continue
    }

    // Regular paragraph: coalesce consecutive non-structural lines
    const paraLines: string[] = [trimmed]
    i += 1
    while (i < lines.length) {
      const next = lines[i].trim()
      if (
        !next ||
        /^#{1,4}\s+/.test(next) ||
        /^[-*+]\s+/.test(next) ||
        /^\d+\.\s+/.test(next) ||
        (next.includes('|') && i + 1 < lines.length && isMarkdownTableSeparator(lines[i + 1]))
      ) {
        break
      }
      paraLines.push(next)
      i += 1
    }

    blocks.push({
      type: 'paragraph',
      text: paraLines.join(' '),
    })
  }

  return blocks
}

function buildTableNode(rows: string[][]): Table {
  const maxCols = Math.max(1, ...rows.map((r) => r.length))
  const colWidthPct = Math.floor(100 / maxCols)

  const tableRows = rows.map((row, rowIdx) => {
    const padded = Array.from({ length: maxCols }, (_v, idx) => row[idx] ?? '')
    const isHeader = rowIdx === 0
    return new TableRow({
      tableHeader: isHeader,
      children: padded.map(
        (cellText) =>
          new TableCell({
            width: { size: colWidthPct, type: WidthType.PERCENTAGE },
            margins: { top: 80, bottom: 80, left: 120, right: 120 },
            children: [
              new Paragraph({
                children: parseInlineRuns(cellText, { bold: isHeader }),
              }),
            ],
          }),
      ),
    })
  })

  const border = {
    style: BorderStyle.SINGLE,
    size: 4,
    color: 'D0D5DD',
  }

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: border,
      bottom: border,
      left: border,
      right: border,
      insideHorizontal: border,
      insideVertical: border,
    },
    rows: tableRows,
  })
}

/**
 * Build a clean `.docx` binary buffer on demand from Markdown text or structured `DocumentBlock[]`.
 */
export async function buildDocxFromMarkdown(opts: BuildDocxOptions): Promise<Uint8Array> {
  const blocks =
    opts.blocks && opts.blocks.length > 0
      ? opts.blocks
      : parseMarkdownToBlocks(opts.contentMarkdown)

  const children: Array<Paragraph | Table> = []

  const trimmedTitle = opts.title?.trim()
  const firstIsTitle = blocks.length > 0 && blocks[0].type === 'title'
  if (trimmedTitle && !firstIsTitle) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.TITLE,
        spacing: { after: 200 },
        children: parseInlineRuns(trimmedTitle),
      }),
    )
  }

  for (const block of blocks) {
    if (block.type === 'title' && block.text) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.TITLE,
          spacing: { after: 200 },
          children: parseInlineRuns(block.text),
        }),
      )
    } else if (block.type === 'heading' && block.text) {
      const clampedLevel = Math.min(4, Math.max(1, block.level ?? 1)) as 1 | 2 | 3 | 4
      children.push(
        new Paragraph({
          heading: HEADING_LEVELS[clampedLevel],
          spacing: { before: 200, after: 100 },
          children: parseInlineRuns(block.text),
        }),
      )
    } else if (block.type === 'paragraph' && block.text !== undefined) {
      children.push(
        new Paragraph({
          spacing: { after: 120 },
          children: parseInlineRuns(block.text),
        }),
      )
    } else if (block.type === 'list' && block.items && block.items.length > 0) {
      for (const item of block.items) {
        if (block.ordered) {
          children.push(
            new Paragraph({
              numbering: { reference: 'gaip-ordered-list', level: 0 },
              spacing: { after: 60 },
              children: parseInlineRuns(item),
            }),
          )
        } else {
          children.push(
            new Paragraph({
              bullet: { level: 0 },
              spacing: { after: 60 },
              children: parseInlineRuns(item),
            }),
          )
        }
      }
    } else if (block.type === 'table' && block.rows && block.rows.length > 0) {
      children.push(buildTableNode(block.rows))
      children.push(new Paragraph({ spacing: { after: 100 }, children: [] }))
    }
  }

  if (children.length === 0) {
    children.push(new Paragraph({ children: [new TextRun({ text: '' })] }))
  }

  const doc = new Document({
    numbering: {
      config: [
        {
          reference: 'gaip-ordered-list',
          levels: [
            {
              level: 0,
              format: LevelFormat.DECIMAL,
              text: '%1.',
              start: 1,
            },
          ],
        },
      ],
    },
    sections: [
      {
        children,
      },
    ],
  })

  const buffer = await Packer.toBuffer(doc)
  return new Uint8Array(buffer)
}

const MAX_DOCX_STEM_LENGTH = 64

/**
 * Truncate a sanitized filename stem to at most `maxLen` characters at a word
 * boundary (`_` or `-`) so Vietnamese/English words are never chopped mid-word.
 * Only falls back to a hard slice if a single word itself exceeds `maxLen`.
 */
function truncateStemAtWordBoundary(stem: string, maxLen: number): string {
  if (stem.length <= maxLen) return stem
  const head = stem.slice(0, maxLen)
  const nextChar = stem[maxLen]
  if (nextChar === '_' || nextChar === '-') {
    return head.replace(/[._-]+$/g, '')
  }
  const lastSep = Math.max(head.lastIndexOf('_'), head.lastIndexOf('-'))
  if (lastSep > 0) {
    return head.slice(0, lastSep).replace(/[._-]+$/g, '')
  }
  return head.replace(/[._-]+$/g, '')
}

/**
 * Generate a safe `.docx` download filename suffixed with `_<langCode>.docx`.
 * Truncates long stems at word boundaries (max ~64 chars) without cutting words in half.
 */
export function suggestDocxFileName(baseName: string | undefined, targetLang: string): string {
  const safeLang =
    targetLang
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '') || 'translated'

  const rawBase = (baseName ?? '')
    .trim()
    .replace(/^.*[\\/]/, '')
    .replace(/\.docx?$/i, '')

  const normalized = rawBase
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._-]+|[._-]+$/g, '')

  const sanitized = truncateStemAtWordBoundary(normalized, MAX_DOCX_STEM_LENGTH)

  const stem = sanitized || 'translation'
  const suffix = `_${safeLang}`
  if (stem.toLowerCase().endsWith(suffix)) {
    return `${stem}.docx`
  }
  return `${stem}${suffix}.docx`
}
