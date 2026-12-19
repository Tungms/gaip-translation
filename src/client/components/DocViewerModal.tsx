import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  RuleDocSection,
  RuleDocSectionKind,
  RuleDocSummary,
  RuleDocument,
} from '../../types.ts'
import { fetchRuleDocDetail } from '../api.ts'
import { formatDateTimeVi, formatLangPair } from '../format.ts'
import type { SupportedLocale, TranslatorFn } from '../types.ts'
import { DocViewerSkeleton } from './Skeletons.tsx'

export interface DocViewerModalProps {
  docId: string
  initialSummary?: RuleDocSummary
  initialDoc?: RuleDocument
  locale: SupportedLocale
  t: TranslatorFn
  onClose: () => void
}

function getSectionKindLabel(kind: RuleDocSectionKind, t: TranslatorFn): string {
  switch (kind) {
    case 'core':
      return t('viewer.kindCore')
    case 'glossary':
      return t('viewer.kindGlossary')
    case 'sensitive':
      return t('viewer.kindSensitive')
    case 'prompt':
      return t('viewer.kindPrompt')
    case 'general':
      return t('viewer.kindGeneral')
  }
}

function getSectionKindBadgeClass(kind: RuleDocSectionKind): string {
  switch (kind) {
    case 'core':
      return 'gaip-tr-badge gaip-tr-badge-accent'
    case 'glossary':
      return 'gaip-tr-badge gaip-tr-badge-ok'
    case 'sensitive':
      return 'gaip-tr-badge gaip-tr-badge-warn'
    case 'prompt':
      return 'gaip-tr-badge'
    case 'general':
      return 'gaip-tr-badge'
  }
}

function parsePipeRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '')
  return trimmed.split('|').map((cell) => cell.trim())
}

function isSeparatorRow(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed.includes('|')) return false
  return /^\|?[\s:|-]+\|?$/.test(trimmed) && trimmed.includes('-')
}

type MarkdownBlock =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'table'; headers: string[]; rows: string[][] }
  | { kind: 'list'; items: string[] }
  | { kind: 'paragraph'; text: string }

function parseSimpleMarkdown(markdown: string): MarkdownBlock[] {
  const lines = markdown.split(/\r?\n/)
  const blocks: MarkdownBlock[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    if (!trimmed) {
      i += 1
      continue
    }

    const headingMatch = /^(#{1,6})\s+(.+)$/.exec(trimmed)
    if (headingMatch) {
      blocks.push({
        kind: 'heading',
        level: headingMatch[1].length,
        text: headingMatch[2].trim(),
      })
      i += 1
      continue
    }

    // Markdown pipe table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isSeparatorRow(lines[i + 1])
    ) {
      const headers = parsePipeRow(trimmed)
      i += 2
      const rows: string[][] = []
      while (i < lines.length && lines[i].trim().includes('|') && !isSeparatorRow(lines[i])) {
        rows.push(parsePipeRow(lines[i]))
        i += 1
      }
      blocks.push({ kind: 'table', headers, rows })
      continue
    }

    // Bullet / numbered list
    if (/^(?:[-*•]|\d+\.)\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^(?:[-*•]|\d+\.)\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^(?:[-*•]|\d+\.)\s+/, ''))
        i += 1
      }
      blocks.push({ kind: 'list', items })
      continue
    }

    // Paragraph lines
    const paraLines: string[] = []
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^#{1,6}\s+/.test(lines[i].trim()) &&
      !/^(?:[-*•]|\d+\.)\s+/.test(lines[i].trim()) &&
      !(lines[i].trim().includes('|') && i + 1 < lines.length && isSeparatorRow(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim())
      i += 1
    }
    if (paraLines.length > 0) {
      blocks.push({ kind: 'paragraph', text: paraLines.join(' ') })
    }
  }

  return blocks
}

function SectionMarkdownView({ section }: { section: RuleDocSection }): React.ReactElement {
  const blocks = useMemo(() => parseSimpleMarkdown(section.markdown), [section.markdown])

  return (
    <div className="gaip-tr-md">
      {blocks.map((block, idx) => {
        if (block.kind === 'heading') {
          return (
            <h5 key={idx} className="gaip-tr-md-heading" data-level={block.level}>
              {block.text}
            </h5>
          )
        }
        if (block.kind === 'table') {
          return (
            <div key={idx} className="gaip-tr-table-wrap">
              <table className="gaip-tr-table">
                <thead>
                  <tr>
                    {block.headers.map((h, hIdx) => (
                      <th key={hIdx}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {block.headers.map((_, cIdx) => (
                        <td key={cIdx}>{row[cIdx] ?? ''}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
        if (block.kind === 'list') {
          return (
            <ul key={idx} className="gaip-tr-md-list">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx}>{item}</li>
              ))}
            </ul>
          )
        }
        return (
          <p key={idx} className="gaip-tr-md-p">
            {block.text}
          </p>
        )
      })}
    </div>
  )
}

export function DocViewerModal({
  docId,
  initialSummary,
  initialDoc,
  locale,
  t,
  onClose,
}: DocViewerModalProps): React.ReactElement {
  const dialogRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const [doc, setDoc] = useState<RuleDocument | null>(initialDoc ?? null)
  const [loading, setLoading] = useState(!initialDoc)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedSectionId, setSelectedSectionId] = useState<string>('all')

  const loadDetail = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true)
      setError(null)
      try {
        const res = await fetchRuleDocDetail(docId, signal)
        setDoc(res.doc)
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return
        setError(err instanceof Error ? err.message : t('viewer.loadError'))
      } finally {
        setLoading(false)
      }
    },
    [docId, t],
  )

  useEffect(() => {
    if (initialDoc) return
    const controller = new AbortController()
    void loadDetail(controller.signal)
    return () => {
      controller.abort()
    }
  }, [initialDoc, loadDetail])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const focusable = () => Array.from(dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
    )).filter((element) => element.getClientRects().length > 0)
    focusable()[0]?.focus()
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onCloseRef.current()
      } else if (event.key === 'Tab') {
        const controls = focusable()
        const first = controls[0]
        const last = controls[controls.length - 1]
        if (!first || !last) return
        if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown, true)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
      previousFocus?.focus()
    }
  }, [])

  const normalizedQuery = searchQuery.trim().toLowerCase()

  const matchingSections = useMemo(() => {
    if (!doc) return []
    if (!normalizedQuery) return doc.sections
    return doc.sections.filter(
      (section) =>
        section.heading.toLowerCase().includes(normalizedQuery) ||
        section.markdown.toLowerCase().includes(normalizedQuery),
    )
  }, [doc, normalizedQuery])

  const visibleSections = useMemo(() => {
    if (selectedSectionId === 'all') return matchingSections
    const found = matchingSections.filter((s) => s.id === selectedSectionId)
    return found.length > 0 ? found : matchingSections
  }, [matchingSections, selectedSectionId])

  const headerTitle = doc?.title ?? initialSummary?.title ?? t('viewer.title')
  const headerFileName = doc?.fileName ?? initialSummary?.fileName
  const headerSourceLang = doc?.sourceLang ?? initialSummary?.sourceLang ?? 'auto'
  const headerTargetLang = doc?.targetLang ?? initialSummary?.targetLang ?? 'en'
  const headerRole = doc?.role ?? initialSummary?.role ?? 'rule'
  const headerModes = doc?.detectedModes ?? initialSummary?.detectedModes ?? []
  const headerUpdatedAt = doc?.updatedAt ?? initialSummary?.updatedAt
  const headerUpdatedBy = doc?.updatedBy ?? initialSummary?.updatedBy

  return (
    <div
      ref={dialogRef}
      className="gaip-tr-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={headerTitle}
      data-gaip-tr-viewer="modal"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose()
        }
      }}
    >
      <div className="gaip-tr-viewer-modal">
        <div className="gaip-tr-viewer-header">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2 className="gaip-tr-modal-title">{headerTitle}</h2>
              <span className="gaip-tr-badge gaip-tr-badge-accent">
                {formatLangPair(headerSourceLang, headerTargetLang, locale)}
              </span>
              <span className="gaip-tr-badge">
                {headerRole === 'rule'
                  ? t('list.roleBadgeRule')
                  : t('list.roleBadgeReference')}
              </span>
              {headerModes.map((mode) => (
                <span key={mode} className="gaip-tr-badge gaip-tr-badge-ok">
                  {mode}
                </span>
              ))}
            </div>
            <div className="gaip-tr-muted">
              {headerFileName ? <span>{headerFileName}</span> : null}
              {headerUpdatedAt && headerUpdatedBy ? (
                <span>
                  {headerFileName ? ' · ' : ''}
                  {t('list.updatedBy', {
                    date: formatDateTimeVi(headerUpdatedAt),
                    email: headerUpdatedBy,
                  })}
                </span>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            className="gaip-tr-btn gaip-tr-btn-sm"
            onClick={onClose}
          >
            {t('actions.close')}
          </button>
        </div>

        <div className="gaip-tr-viewer-search">
          <input
            type="search"
            className="gaip-tr-input"
            value={searchQuery}
            placeholder={t('viewer.searchPlaceholder')}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
        </div>

        {loading ? (
          <DocViewerSkeleton />
        ) : error ? (
          <div className="gaip-tr-banner gaip-tr-banner-danger">
            <span>{error}</span>
            <button
              type="button"
              className="gaip-tr-btn gaip-tr-btn-sm"
              onClick={() => {
                void loadDetail()
              }}
            >
              {t('viewer.retry')}
            </button>
          </div>
        ) : doc ? (
          <div className="gaip-tr-viewer-body">
            <aside className="gaip-tr-viewer-toc" aria-label={t('viewer.tocTitle', { count: matchingSections.length })}>
              <div className="gaip-tr-viewer-toc-title">
                {t('viewer.tocTitle', { count: matchingSections.length })}
              </div>
              <button
                type="button"
                className="gaip-tr-toc-item"
                data-active={selectedSectionId === 'all'}
                onClick={() => setSelectedSectionId('all')}
              >
                <span>{t('viewer.allSections')}</span>
              </button>
              {matchingSections.map((section) => (
                <button
                  key={section.id}
                  type="button"
                  className="gaip-tr-toc-item"
                  data-active={selectedSectionId === section.id}
                  onClick={() => setSelectedSectionId(section.id)}
                >
                  <span className="gaip-tr-toc-heading">{section.heading}</span>
                  <span className={getSectionKindBadgeClass(section.kind)}>
                    {getSectionKindLabel(section.kind, t)}
                  </span>
                </button>
              ))}
            </aside>

            <div className="gaip-tr-viewer-content">
              {visibleSections.length === 0 ? (
                <div className="gaip-tr-empty">{t('viewer.noMatch')}</div>
              ) : (
                visibleSections.map((section) => (
                  <article key={section.id} className="gaip-tr-viewer-section">
                    <div className="gaip-tr-viewer-section-head">
                      <h3 className="gaip-tr-viewer-section-title">{section.heading}</h3>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span className={getSectionKindBadgeClass(section.kind)}>
                          {getSectionKindLabel(section.kind, t)}
                        </span>
                        <span className="gaip-tr-muted">
                          {t('viewer.sectionMeta', {
                            tables: section.tablesCount,
                            rows: section.tableRowsCount,
                            chars: section.chars,
                          })}
                        </span>
                      </div>
                    </div>
                    <SectionMarkdownView section={section} />
                  </article>
                ))
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
