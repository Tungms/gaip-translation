import React, { useEffect, useMemo, useState } from 'react'
import type {
  ContextProfile,
  DoNotUseEntry,
  GlossaryEntry,
  GlossaryImportMode,
  LanguageRuleSet,
} from '../../types.ts'
import { importGlossary, triggerTextFileDownload } from '../api.ts'
import {
  generateClientId,
  serializeGlossaryCsv,
  serializeGlossaryJson,
} from '../format.ts'
import type { GlossaryImportErrorItem, TranslatorFn } from '../types.ts'
import { SpinnerIcon } from './Skeletons.tsx'

export interface GlossaryTabProps {
  languages: LanguageRuleSet[]
  selectedLangCode: string
  actorEmail: string
  saving: boolean
  t: TranslatorFn
  onSelectLang: (langCode: string) => void
  onSaveLanguage: (ruleSet: LanguageRuleSet) => Promise<void>
  onSaveContext: (langCode: string, profile: ContextProfile) => Promise<void>
  onLanguagesUpdated: (languages: LanguageRuleSet[], notice: string) => void
}

const PAGE_SIZE = 15

export function GlossaryTab({
  languages,
  selectedLangCode,
  actorEmail,
  saving,
  t,
  onSelectLang,
  onSaveLanguage,
  onSaveContext,
  onLanguagesUpdated,
}: GlossaryTabProps): React.ReactElement {
  const selectedLang = languages.find((l) => l.langCode === selectedLangCode) ?? languages[0] ?? null
  const [selectedContextId, setSelectedContextId] = useState<string>('')
  const [search, setSearch] = useState('')
  const [onlyKeepOriginal, setOnlyKeepOriginal] = useState(false)
  const [page, setPage] = useState(1)

  // Glossary entry modal state
  const [editingGlossary, setEditingGlossary] = useState<GlossaryEntry | null>(null)
  const [glossaryError, setGlossaryError] = useState<string | null>(null)

  // Do-not-use entry modal state
  const [editingDoNotUse, setEditingDoNotUse] = useState<DoNotUseEntry | null>(null)
  const [doNotUseError, setDoNotUseError] = useState<string | null>(null)

  // Import modal state
  const [importOpen, setImportOpen] = useState(false)
  const [importFormat, setImportFormat] = useState<'csv' | 'json'>('csv')
  const [importMode, setImportMode] = useState<GlossaryImportMode>('merge')
  const [importContent, setImportContent] = useState('')
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)
  const [importLineErrors, setImportLineErrors] = useState<GlossaryImportErrorItem[]>([])

  useEffect(() => {
    setSelectedContextId('')
    setPage(1)
  }, [selectedLang?.langCode])

  useEffect(() => {
    setPage(1)
  }, [search, onlyKeepOriginal, selectedContextId])

  const activeContext = useMemo(
    () => selectedLang?.contexts.find((c) => c.id === selectedContextId) ?? null,
    [selectedLang, selectedContextId],
  )

  const activeGlossary: GlossaryEntry[] = useMemo(() => {
    if (!selectedLang) return []
    return activeContext ? activeContext.glossaryOverrides : selectedLang.glossary
  }, [selectedLang, activeContext])

  const activeDoNotUse: DoNotUseEntry[] = useMemo(() => {
    if (!selectedLang) return []
    return activeContext ? activeContext.doNotUseOverrides : selectedLang.doNotUse
  }, [selectedLang, activeContext])

  const filteredGlossary = useMemo(() => {
    const q = search.trim().toLowerCase()
    return activeGlossary.filter((entry) => {
      if (onlyKeepOriginal && !entry.keepOriginal) return false
      if (!q) return true
      return (
        entry.source.toLowerCase().includes(q) ||
        entry.target.toLowerCase().includes(q) ||
        (entry.note ?? '').toLowerCase().includes(q)
      )
    })
  }, [activeGlossary, search, onlyKeepOriginal])

  const totalPages = Math.max(1, Math.ceil(filteredGlossary.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageStart = (safePage - 1) * PAGE_SIZE
  const pageItems = filteredGlossary.slice(pageStart, pageStart + PAGE_SIZE)

  if (!selectedLang) {
    return (
      <div className="gaip-tr-section">
        <p className="gaip-tr-muted" style={{ margin: 0 }}>{t('rules.noLanguages')}</p>
      </div>
    )
  }

  const persistGlossaryAndDoNotUse = async (
    nextGlossary: GlossaryEntry[],
    nextDoNotUse: DoNotUseEntry[],
  ) => {
    const now = new Date().toISOString()
    if (activeContext) {
      await onSaveContext(selectedLang.langCode, {
        ...activeContext,
        glossaryOverrides: nextGlossary,
        doNotUseOverrides: nextDoNotUse,
        updatedBy: actorEmail || activeContext.updatedBy,
        updatedAt: now,
      })
    } else {
      await onSaveLanguage({
        ...selectedLang,
        glossary: nextGlossary,
        doNotUse: nextDoNotUse,
        updatedBy: actorEmail || selectedLang.updatedBy,
        updatedAt: now,
      })
    }
  }

  const handleSaveGlossaryEntry = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!editingGlossary) return
    const source = editingGlossary.source.trim()
    if (!source) {
      setGlossaryError(t('errors.requiredFields'))
      return
    }
    const target = editingGlossary.keepOriginal
      ? editingGlossary.target.trim() || source
      : editingGlossary.target.trim()

    const clean: GlossaryEntry = {
      id: editingGlossary.id,
      source,
      target,
      keepOriginal: editingGlossary.keepOriginal,
      caseSensitive: editingGlossary.caseSensitive,
      note: editingGlossary.note?.trim() || undefined,
    }

    const exists = activeGlossary.some((item) => item.id === clean.id)
    const nextGlossary = exists
      ? activeGlossary.map((item) => (item.id === clean.id ? clean : item))
      : [...activeGlossary, clean]

    await persistGlossaryAndDoNotUse(nextGlossary, activeDoNotUse)
    setEditingGlossary(null)
  }

  const handleDeleteGlossaryEntry = async (id: string) => {
    const nextGlossary = activeGlossary.filter((item) => item.id !== id)
    await persistGlossaryAndDoNotUse(nextGlossary, activeDoNotUse)
  }

  const handleSaveDoNotUseEntry = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!editingDoNotUse) return
    const term = editingDoNotUse.term.trim()
    if (!term) {
      setDoNotUseError(t('errors.requiredFields'))
      return
    }

    const clean: DoNotUseEntry = {
      id: editingDoNotUse.id,
      term,
      replacement: editingDoNotUse.replacement?.trim() || undefined,
      note: editingDoNotUse.note?.trim() || undefined,
    }

    const exists = activeDoNotUse.some((item) => item.id === clean.id)
    const nextDoNotUse = exists
      ? activeDoNotUse.map((item) => (item.id === clean.id ? clean : item))
      : [...activeDoNotUse, clean]

    await persistGlossaryAndDoNotUse(activeGlossary, nextDoNotUse)
    setEditingDoNotUse(null)
  }

  const handleDeleteDoNotUseEntry = async (id: string) => {
    const nextDoNotUse = activeDoNotUse.filter((item) => item.id !== id)
    await persistGlossaryAndDoNotUse(activeGlossary, nextDoNotUse)
  }

  const handleExportCsv = () => {
    const scopeSuffix = activeContext ? `${selectedLang.langCode}-${activeContext.id}` : selectedLang.langCode
    triggerTextFileDownload(
      serializeGlossaryCsv(activeGlossary),
      `glossary-${scopeSuffix}.csv`,
      'text/csv;charset=utf-8',
    )
  }

  const handleExportJson = () => {
    const scopeSuffix = activeContext ? `${selectedLang.langCode}-${activeContext.id}` : selectedLang.langCode
    triggerTextFileDownload(
      serializeGlossaryJson(activeGlossary),
      `glossary-${scopeSuffix}.json`,
      'application/json;charset=utf-8',
    )
  }

  const handleImportFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (file.name.toLowerCase().endsWith('.json')) {
      setImportFormat('json')
    } else if (file.name.toLowerCase().endsWith('.csv')) {
      setImportFormat('csv')
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportContent(reader.result)
      }
    }
    reader.readAsText(file)
  }

  const handleSubmitImport = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!importContent.trim()) {
      setImportError(t('errors.requiredFields'))
      return
    }
    setImporting(true)
    setImportError(null)
    setImportLineErrors([])
    try {
      const res = await importGlossary({
        langCode: selectedLang.langCode,
        contextId: activeContext?.id || undefined,
        format: importFormat,
        mode: importMode,
        content: importContent,
      })
      if (!res.ok) {
        setImportError(res.error || t('errors.importFailed'))
        setImportLineErrors(res.errors ?? [])
        return
      }
      const notice = t('glossary.importStats', {
        added: res.stats.added,
        updated: res.stats.updated,
        skipped: res.stats.skipped,
        total: res.stats.total,
      })
      onLanguagesUpdated(res.languages, notice)
      setImportOpen(false)
      setImportContent('')
    } catch (err) {
      setImportError(err instanceof Error ? err.message : t('errors.importFailed'))
    } finally {
      setImporting(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Scope & Import/Export toolbar */}
      <div className="gaip-tr-section">
        <div className="gaip-tr-toolbar">
          <div className="gaip-tr-toolbar-group">
            <label className="gaip-tr-label" style={{ minWidth: 180 }}>
              <span>{t('glossary.scopeLanguage')}</span>
              <select
                className="gaip-tr-select"
                value={selectedLang.langCode}
                onChange={(e) => onSelectLang(e.target.value)}
              >
                {languages.map((lang) => (
                  <option key={lang.langCode} value={lang.langCode}>
                    {`${lang.displayName} (${lang.langCode})`}
                  </option>
                ))}
              </select>
            </label>

            <label className="gaip-tr-label" style={{ minWidth: 230 }}>
              <span>{t('glossary.scopeTier')}</span>
              <select
                className="gaip-tr-select"
                value={selectedContextId}
                onChange={(e) => setSelectedContextId(e.target.value)}
              >
                <option value="">
                  {t('glossary.tier1Option', { lang: selectedLang.displayName })}
                </option>
                {selectedLang.contexts.map((ctx) => (
                  <option key={ctx.id} value={ctx.id}>
                    {t('glossary.tier2Option', { name: ctx.name })}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="gaip-tr-btn gaip-tr-btn-sm" onClick={handleExportCsv}>
              {t('glossary.exportCsv')}
            </button>
            <button type="button" className="gaip-tr-btn gaip-tr-btn-sm" onClick={handleExportJson}>
              {t('glossary.exportJson')}
            </button>
            <button
              type="button"
              className="gaip-tr-btn gaip-tr-btn-primary gaip-tr-btn-sm"
              onClick={() => {
                setImportError(null)
                setImportLineErrors([])
                setImportOpen(true)
              }}
            >
              {t('glossary.importButton')}
            </button>
          </div>
        </div>
      </div>

      {/* Glossary Table */}
      <div className="gaip-tr-section">
        <div className="gaip-tr-section-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h2 className="gaip-tr-section-title">{t('glossary.title')}</h2>
            <span className="gaip-tr-badge">{activeGlossary.length}</span>
          </div>
          <button
            type="button"
            className="gaip-tr-btn gaip-tr-btn-primary gaip-tr-btn-sm"
            onClick={() => {
              setGlossaryError(null)
              setEditingGlossary({
                id: generateClientId('gl'),
                source: '',
                target: '',
                keepOriginal: false,
                caseSensitive: false,
                note: '',
              })
            }}
          >
            {t('glossary.addEntry')}
          </button>
        </div>

        <div className="gaip-tr-toolbar">
          <div style={{ flex: '1 1 240px', maxWidth: 420 }}>
            <input
              type="search"
              className="gaip-tr-input"
              value={search}
              placeholder={t('glossary.searchPlaceholder')}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <label className="gaip-tr-checkbox">
            <input
              type="checkbox"
              checked={onlyKeepOriginal}
              onChange={(e) => setOnlyKeepOriginal(e.target.checked)}
            />
            <span>{t('glossary.filterKeepOriginal')}</span>
          </label>
        </div>

        {filteredGlossary.length === 0 ? (
          <p className="gaip-tr-muted" style={{ margin: 0 }}>{t('glossary.emptyGlossary')}</p>
        ) : (
          <>
            <div className="gaip-tr-table-wrap">
              <table className="gaip-tr-table">
                <thead>
                  <tr>
                    <th>{t('glossary.source')}</th>
                    <th>{t('glossary.target')}</th>
                    <th>{t('glossary.keepOriginalShort')}</th>
                    <th>{t('glossary.caseSensitiveShort')}</th>
                    <th>{t('glossary.note')}</th>
                    <th style={{ width: 120 }} />
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((entry) => (
                    <tr key={entry.id}>
                      <td><strong>{entry.source}</strong></td>
                      <td>{entry.target || '—'}</td>
                      <td>
                        {entry.keepOriginal ? (
                          <span className="gaip-tr-badge gaip-tr-badge-accent">
                            {t('glossary.keepOriginalShort')}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>{entry.caseSensitive ? 'Aa' : '—'}</td>
                      <td className="gaip-tr-muted">{entry.note || '—'}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="gaip-tr-btn gaip-tr-btn-sm"
                            onClick={() => {
                              setGlossaryError(null)
                              setEditingGlossary({ ...entry })
                            }}
                          >
                            {t('glossary.editEntry')}
                          </button>
                          <button
                            type="button"
                            className="gaip-tr-btn gaip-tr-btn-danger gaip-tr-btn-sm"
                            disabled={saving}
                            onClick={() => {
                              void handleDeleteGlossaryEntry(entry.id)
                            }}
                          >
                            {t('actions.delete')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {filteredGlossary.length > PAGE_SIZE ? (
              <div className="gaip-tr-pagination">
                <span>
                  {t('glossary.paginationInfo', {
                    from: pageStart + 1,
                    to: Math.min(pageStart + PAGE_SIZE, filteredGlossary.length),
                    total: filteredGlossary.length,
                  })}
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="gaip-tr-btn gaip-tr-btn-sm"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    {t('glossary.prevPage')}
                  </button>
                  <button
                    type="button"
                    className="gaip-tr-btn gaip-tr-btn-sm"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    {t('glossary.nextPage')}
                  </button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>

      {/* Do-not-use Section */}
      <div className="gaip-tr-section">
        <div className="gaip-tr-section-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h2 className="gaip-tr-section-title">{t('glossary.doNotUseTitle')}</h2>
            <span className="gaip-tr-badge gaip-tr-badge-warn">{activeDoNotUse.length}</span>
          </div>
          <button
            type="button"
            className="gaip-tr-btn gaip-tr-btn-sm"
            onClick={() => {
              setDoNotUseError(null)
              setEditingDoNotUse({
                id: generateClientId('dnu'),
                term: '',
                replacement: '',
                note: '',
              })
            }}
          >
            {t('glossary.addDoNotUse')}
          </button>
        </div>

        {activeDoNotUse.length === 0 ? (
          <p className="gaip-tr-muted" style={{ margin: 0 }}>{t('glossary.emptyDoNotUse')}</p>
        ) : (
          <div className="gaip-tr-table-wrap">
            <table className="gaip-tr-table">
              <thead>
                <tr>
                  <th>{t('glossary.term')}</th>
                  <th>{t('glossary.replacement')}</th>
                  <th>{t('glossary.note')}</th>
                  <th style={{ width: 120 }} />
                </tr>
              </thead>
              <tbody>
                {activeDoNotUse.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <span className="gaip-tr-badge gaip-tr-badge-danger">{item.term}</span>
                    </td>
                    <td>{item.replacement || '—'}</td>
                    <td className="gaip-tr-muted">{item.note || '—'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="gaip-tr-btn gaip-tr-btn-sm"
                          onClick={() => {
                            setDoNotUseError(null)
                            setEditingDoNotUse({ ...item })
                          }}
                        >
                          {t('glossary.editEntry')}
                        </button>
                        <button
                          type="button"
                          className="gaip-tr-btn gaip-tr-btn-danger gaip-tr-btn-sm"
                          disabled={saving}
                          onClick={() => {
                            void handleDeleteDoNotUseEntry(item.id)
                          }}
                        >
                          {t('actions.delete')}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Glossary Entry Modal */}
      {editingGlossary ? (
        <div className="gaip-tr-modal-backdrop" role="dialog" aria-modal="true" aria-label={t('glossary.title')}>
          <form className="gaip-tr-modal" onSubmit={(e) => { void handleSaveGlossaryEntry(e) }}>
            <div className="gaip-tr-modal-header">
              <h3 className="gaip-tr-modal-title">{t('glossary.title')}</h3>
              <button
                type="button"
                className="gaip-tr-btn gaip-tr-btn-ghost gaip-tr-btn-sm"
                onClick={() => setEditingGlossary(null)}
              >
                {t('actions.close')}
              </button>
            </div>

            {glossaryError ? (
              <div className="gaip-tr-banner gaip-tr-banner-danger">
                <span>{glossaryError}</span>
              </div>
            ) : null}

            <label className="gaip-tr-label">
              <span>{t('glossary.source')}</span>
              <input
                type="text"
                className="gaip-tr-input"
                value={editingGlossary.source}
                placeholder={t('glossary.sourcePlaceholder')}
                onChange={(e) =>
                  setEditingGlossary({ ...editingGlossary, source: e.target.value })
                }
                required
              />
            </label>

            <label className="gaip-tr-label">
              <span>{t('glossary.target')}</span>
              <input
                type="text"
                className="gaip-tr-input"
                value={editingGlossary.target}
                placeholder={t('glossary.targetPlaceholder')}
                onChange={(e) =>
                  setEditingGlossary({ ...editingGlossary, target: e.target.value })
                }
              />
            </label>

            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
              <label className="gaip-tr-checkbox">
                <input
                  type="checkbox"
                  checked={editingGlossary.keepOriginal}
                  onChange={(e) =>
                    setEditingGlossary({ ...editingGlossary, keepOriginal: e.target.checked })
                  }
                />
                <span>{t('glossary.keepOriginal')}</span>
              </label>

              <label className="gaip-tr-checkbox">
                <input
                  type="checkbox"
                  checked={editingGlossary.caseSensitive}
                  onChange={(e) =>
                    setEditingGlossary({ ...editingGlossary, caseSensitive: e.target.checked })
                  }
                />
                <span>{t('glossary.caseSensitive')}</span>
              </label>
            </div>

            <label className="gaip-tr-label">
              <span>{t('glossary.note')}</span>
              <input
                type="text"
                className="gaip-tr-input"
                value={editingGlossary.note ?? ''}
                placeholder={t('glossary.notePlaceholder')}
                onChange={(e) =>
                  setEditingGlossary({ ...editingGlossary, note: e.target.value })
                }
              />
            </label>

            <div className="gaip-tr-modal-footer">
              <button type="button" className="gaip-tr-btn" onClick={() => setEditingGlossary(null)}>
                {t('actions.cancel')}
              </button>
              <button type="submit" className="gaip-tr-btn gaip-tr-btn-primary" disabled={saving}>
                {saving ? <SpinnerIcon /> : null}
                <span>{t('actions.save')}</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Add/Edit Do-Not-Use Modal */}
      {editingDoNotUse ? (
        <div className="gaip-tr-modal-backdrop" role="dialog" aria-modal="true" aria-label={t('glossary.doNotUseTitle')}>
          <form className="gaip-tr-modal" onSubmit={(e) => { void handleSaveDoNotUseEntry(e) }}>
            <div className="gaip-tr-modal-header">
              <h3 className="gaip-tr-modal-title">{t('glossary.doNotUseTitle')}</h3>
              <button
                type="button"
                className="gaip-tr-btn gaip-tr-btn-ghost gaip-tr-btn-sm"
                onClick={() => setEditingDoNotUse(null)}
              >
                {t('actions.close')}
              </button>
            </div>

            {doNotUseError ? (
              <div className="gaip-tr-banner gaip-tr-banner-danger">
                <span>{doNotUseError}</span>
              </div>
            ) : null}

            <label className="gaip-tr-label">
              <span>{t('glossary.term')}</span>
              <input
                type="text"
                className="gaip-tr-input"
                value={editingDoNotUse.term}
                placeholder={t('glossary.termPlaceholder')}
                onChange={(e) =>
                  setEditingDoNotUse({ ...editingDoNotUse, term: e.target.value })
                }
                required
              />
            </label>

            <label className="gaip-tr-label">
              <span>{t('glossary.replacement')}</span>
              <input
                type="text"
                className="gaip-tr-input"
                value={editingDoNotUse.replacement ?? ''}
                placeholder={t('glossary.replacementPlaceholder')}
                onChange={(e) =>
                  setEditingDoNotUse({ ...editingDoNotUse, replacement: e.target.value })
                }
              />
            </label>

            <label className="gaip-tr-label">
              <span>{t('glossary.note')}</span>
              <input
                type="text"
                className="gaip-tr-input"
                value={editingDoNotUse.note ?? ''}
                placeholder={t('glossary.notePlaceholder')}
                onChange={(e) =>
                  setEditingDoNotUse({ ...editingDoNotUse, note: e.target.value })
                }
              />
            </label>

            <div className="gaip-tr-modal-footer">
              <button type="button" className="gaip-tr-btn" onClick={() => setEditingDoNotUse(null)}>
                {t('actions.cancel')}
              </button>
              <button type="submit" className="gaip-tr-btn gaip-tr-btn-primary" disabled={saving}>
                {saving ? <SpinnerIcon /> : null}
                <span>{t('actions.save')}</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Import CSV / JSON Modal */}
      {importOpen ? (
        <div className="gaip-tr-modal-backdrop" role="dialog" aria-modal="true" aria-label={t('glossary.importTitle')}>
          <form className="gaip-tr-modal" onSubmit={(e) => { void handleSubmitImport(e) }}>
            <div className="gaip-tr-modal-header">
              <h3 className="gaip-tr-modal-title">{t('glossary.importTitle')}</h3>
              <button
                type="button"
                className="gaip-tr-btn gaip-tr-btn-ghost gaip-tr-btn-sm"
                onClick={() => setImportOpen(false)}
              >
                {t('actions.close')}
              </button>
            </div>

            {importError ? (
              <div className="gaip-tr-banner gaip-tr-banner-danger" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
                <strong>{importError}</strong>
                {importLineErrors.length > 0 ? (
                  <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                    {importLineErrors.slice(0, 10).map((item, idx) => (
                      <li key={`err-${idx}`}>
                        {t('glossary.importLineError', { line: item.line, message: item.message })}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label className="gaip-tr-label">
                <span>{t('glossary.importFormat')}</span>
                <select
                  className="gaip-tr-select"
                  value={importFormat}
                  onChange={(e) => setImportFormat(e.target.value as 'csv' | 'json')}
                >
                  <option value="csv">CSV</option>
                  <option value="json">JSON</option>
                </select>
              </label>

              <label className="gaip-tr-label">
                <span>{t('glossary.importFile')}</span>
                <input
                  type="file"
                  accept=".csv,.json,text/csv,application/json"
                  className="gaip-tr-input"
                  onChange={handleImportFileChange}
                />
              </label>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span className="gaip-tr-muted" style={{ fontWeight: 550 }}>{t('glossary.importMode')}</span>
              <label className="gaip-tr-checkbox">
                <input
                  type="radio"
                  name="gaip-tr-import-mode"
                  checked={importMode === 'merge'}
                  onChange={() => setImportMode('merge')}
                />
                <span>{t('glossary.modeMerge')}</span>
              </label>
              <label className="gaip-tr-checkbox">
                <input
                  type="radio"
                  name="gaip-tr-import-mode"
                  checked={importMode === 'replace'}
                  onChange={() => setImportMode('replace')}
                />
                <span>{t('glossary.modeReplace')}</span>
              </label>
            </div>

            <label className="gaip-tr-label">
              <span>{t('glossary.importContentLabel')}</span>
              <textarea
                className="gaip-tr-textarea"
                rows={6}
                value={importContent}
                placeholder={t('glossary.importContentPlaceholder')}
                onChange={(e) => setImportContent(e.target.value)}
              />
            </label>

            <div className="gaip-tr-modal-footer">
              <button type="button" className="gaip-tr-btn" onClick={() => setImportOpen(false)}>
                {t('actions.cancel')}
              </button>
              <button type="submit" className="gaip-tr-btn gaip-tr-btn-primary" disabled={importing}>
                {importing ? <SpinnerIcon /> : null}
                <span>{importing ? t('actions.importing') : t('actions.import')}</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  )
}
