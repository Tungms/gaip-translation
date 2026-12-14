import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  PANEL_ID,
  type RuleDocRole,
  type RuleDocSummary,
  type RuleStoreBackendKind,
} from '../../types.ts'
import {
  deleteRuleDoc,
  fetchRuleDocs,
  fileToBase64,
  toggleRuleDoc,
  uploadRuleDoc,
} from '../api.ts'
import {
  formatBytes,
  formatDateVi,
  formatLangPair,
  getLangFullName,
  guessLangPairFromFileName,
  SOURCE_LANG_OPTIONS,
  TARGET_LANG_OPTIONS,
} from '../format.ts'
import { useTranslator } from '../i18n.ts'
import type { ClientContext } from '../types.ts'
import { DocViewerModal } from './DocViewerModal.tsx'
import { RuleDocsSkeleton, SpinnerIcon } from './Skeletons.tsx'

export interface TranslationDashboardProps {
  ctx?: ClientContext
  initialDocs?: RuleDocSummary[]
  initialBackend?: RuleStoreBackendKind
  initialActorEmail?: string
  skipInitialFetch?: boolean
}

const ALLOWED_EXTENSIONS = ['.docx', '.md', '.txt']

function isSupportedRuleFile(fileName: string): boolean {
  const lower = fileName.trim().toLowerCase()
  return ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))
}

function isBinaryDocx(fileName: string): boolean {
  return fileName.trim().toLowerCase().endsWith('.docx')
}

interface BannerState {
  kind: 'ok' | 'danger'
  text: string
  recoveryHint?: string
}

export function TranslationDashboard({
  ctx,
  initialDocs,
  initialBackend = 'local',
  initialActorEmail = 'local-user',
  skipInitialFetch = false,
}: TranslationDashboardProps): React.ReactElement {
  const { locale, t } = useTranslator(ctx)

  const [docs, setDocs] = useState<RuleDocSummary[]>(initialDocs ?? [])
  const [backend, setBackend] = useState<RuleStoreBackendKind>(initialBackend)
  const [actorEmail, setActorEmail] = useState<string>(initialActorEmail)
  const [loading, setLoading] = useState(!skipInitialFetch && !initialDocs)
  const [banner, setBanner] = useState<BannerState | null>(null)

  // Dropzone & upload state
  const [dragging, setDragging] = useState(false)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [sourceLang, setSourceLang] = useState<string>('vi')
  const [targetLang, setTargetLang] = useState<string>('en')
  const [role, setRole] = useState<RuleDocRole>('rule')
  const [uploadingFile, setUploadingFile] = useState(false)

  // Google Docs quick link state
  const [gdocsUrl, setGdocsUrl] = useState('')
  const [uploadingLink, setUploadingLink] = useState(false)

  // List filters & item actions
  const [filterPairKey, setFilterPairKey] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [replacingId, setReplacingId] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  // Document viewer modal
  const [viewerDocId, setViewerDocId] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const replaceInputRef = useRef<HTMLInputElement | null>(null)
  const replaceTargetRef = useRef<RuleDocSummary | null>(null)

  const loadDocs = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchRuleDocs()
      setDocs(data.docs)
      setBackend(data.backend)
      setActorEmail(data.actorEmail || 'local-user')
    } catch (err) {
      setBanner({
        kind: 'danger',
        text: err instanceof Error ? err.message : t('errors.loadFailed'),
      })
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    if (!skipInitialFetch) {
      void loadDocs()
    }
  }, [skipInitialFetch, loadDocs])

  const acceptPickedFile = (file: File | null | undefined) => {
    if (!file) return
    if (!isSupportedRuleFile(file.name)) {
      setBanner({ kind: 'danger', text: t('dropzone.unsupportedFile') })
      return
    }
    setBanner(null)
    setSelectedFile(file)
    const guessed = guessLangPairFromFileName(file.name)
    if (guessed) {
      setSourceLang(guessed.sourceLang)
      setTargetLang(guessed.targetLang)
    }
  }

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    setDragging(false)
    const file = event.dataTransfer?.files?.[0]
    acceptPickedFile(file)
  }

  const handleUploadSelectedFile = async () => {
    if (!selectedFile || uploadingFile) return
    setUploadingFile(true)
    setBanner(null)
    try {
      const payload = isBinaryDocx(selectedFile.name)
        ? {
            fileName: selectedFile.name,
            sourceLang,
            targetLang,
            role,
            contentBase64: await fileToBase64(selectedFile),
          }
        : {
            fileName: selectedFile.name,
            sourceLang,
            targetLang,
            role,
            contentText: await selectedFile.text(),
          }

      const res = await uploadRuleDoc(payload)
      if (!res.ok) {
        setBanner({
          kind: 'danger',
          text: res.error || t('errors.uploadFailed'),
          recoveryHint: res.recoveryHint,
        })
        return
      }

      setDocs(res.docs)
      setSelectedFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      setBanner({
        kind: 'ok',
        text: t('dropzone.uploadSuccess', {
          title: res.doc.title,
          sections: res.doc.sectionsCount,
          tables: res.doc.tablesCount,
          terms: res.doc.termsCount,
        }),
      })
    } catch (err) {
      setBanner({
        kind: 'danger',
        text: err instanceof Error ? err.message : t('errors.uploadFailed'),
      })
    } finally {
      setUploadingFile(false)
    }
  }

  const handleUploadGdocsLink = async (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = gdocsUrl.trim()
    if (!trimmed || !/^https?:\/\/docs\.google\.com\/document\//i.test(trimmed)) {
      setBanner({ kind: 'danger', text: t('dropzone.invalidGdocsUrl') })
      return
    }
    setUploadingLink(true)
    setBanner(null)
    try {
      const res = await uploadRuleDoc({
        googleDocsUrl: trimmed,
        sourceLang,
        targetLang,
        role,
      })
      if (!res.ok) {
        setBanner({
          kind: 'danger',
          text: res.error || t('errors.uploadFailed'),
          recoveryHint: res.recoveryHint,
        })
        return
      }
      setDocs(res.docs)
      setGdocsUrl('')
      setBanner({
        kind: 'ok',
        text: t('dropzone.uploadSuccess', {
          title: res.doc.title,
          sections: res.doc.sectionsCount,
          tables: res.doc.tablesCount,
          terms: res.doc.termsCount,
        }),
      })
    } catch (err) {
      setBanner({
        kind: 'danger',
        text: err instanceof Error ? err.message : t('errors.uploadFailed'),
      })
    } finally {
      setUploadingLink(false)
    }
  }

  const handleToggleDoc = async (doc: RuleDocSummary) => {
    if (togglingId) return
    setTogglingId(doc.id)
    setBanner(null)
    const nextEnabled = !doc.enabled
    try {
      const res = await toggleRuleDoc(doc.id, nextEnabled)
      setDocs(res.docs)
      setBanner({
        kind: 'ok',
        text: nextEnabled ? t('list.toggleSuccessOn') : t('list.toggleSuccessOff'),
      })
    } catch (err) {
      setBanner({
        kind: 'danger',
        text: err instanceof Error ? err.message : t('errors.toggleFailed'),
      })
    } finally {
      setTogglingId(null)
    }
  }

  const handleStartReplace = (doc: RuleDocSummary) => {
    replaceTargetRef.current = doc
    if (replaceInputRef.current) {
      replaceInputRef.current.value = ''
      replaceInputRef.current.click()
    }
  }

  const handleReplaceFileChosen = async (file: File | null | undefined) => {
    const target = replaceTargetRef.current
    replaceTargetRef.current = null
    if (!file || !target) return

    if (!isSupportedRuleFile(file.name)) {
      setBanner({ kind: 'danger', text: t('dropzone.unsupportedFile') })
      return
    }

    setReplacingId(target.id)
    setBanner(null)
    try {
      const payload = isBinaryDocx(file.name)
        ? {
            replaceId: target.id,
            fileName: file.name,
            sourceLang: target.sourceLang,
            targetLang: target.targetLang,
            role: target.role,
            contentBase64: await fileToBase64(file),
          }
        : {
            replaceId: target.id,
            fileName: file.name,
            sourceLang: target.sourceLang,
            targetLang: target.targetLang,
            role: target.role,
            contentText: await file.text(),
          }

      const res = await uploadRuleDoc(payload)
      if (!res.ok) {
        setBanner({
          kind: 'danger',
          text: res.error || t('errors.uploadFailed'),
          recoveryHint: res.recoveryHint,
        })
        return
      }
      setDocs(res.docs)
      setBanner({
        kind: 'ok',
        text: t('dropzone.replaceSuccess', {
          title: res.doc.title,
          sections: res.doc.sectionsCount,
          tables: res.doc.tablesCount,
          terms: res.doc.termsCount,
        }),
      })
    } catch (err) {
      setBanner({
        kind: 'danger',
        text: err instanceof Error ? err.message : t('errors.uploadFailed'),
      })
    } finally {
      setReplacingId(null)
    }
  }

  const handleConfirmDelete = async (id: string) => {
    setDeletingId(id)
    setBanner(null)
    try {
      const res = await deleteRuleDoc(id)
      setDocs(res.docs)
      setConfirmDeleteId(null)
      setBanner({ kind: 'ok', text: t('list.deleteSuccess') })
    } catch (err) {
      setBanner({
        kind: 'danger',
        text: err instanceof Error ? err.message : t('errors.deleteFailed'),
      })
    } finally {
      setDeletingId(null)
    }
  }

  // Unique language pairs actually present in the store
  const availablePairs = useMemo(() => {
    const map = new Map<string, { key: string; sourceLang: string; targetLang: string; count: number }>()
    for (const doc of docs) {
      const key = `${doc.sourceLang}->${doc.targetLang}`
      const existing = map.get(key)
      if (existing) {
        existing.count += 1
      } else {
        map.set(key, {
          key,
          sourceLang: doc.sourceLang,
          targetLang: doc.targetLang,
          count: 1,
        })
      }
    }
    return Array.from(map.values())
  }, [docs])

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return docs.filter((doc) => {
      if (filterPairKey !== 'all' && `${doc.sourceLang}->${doc.targetLang}` !== filterPairKey) {
        return false
      }
      if (
        q &&
        !doc.title.toLowerCase().includes(q) &&
        !doc.fileName.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [docs, filterPairKey, searchQuery])

  const activeViewerSummary = useMemo(
    () => (viewerDocId ? docs.find((d) => d.id === viewerDocId) : undefined),
    [docs, viewerDocId],
  )

  const showConfigBar = Boolean(selectedFile) || gdocsUrl.trim().length > 0

  return (
    <div className="gaip-tr-root" data-panel-id={PANEL_ID} data-gaip-tr-dashboard="root">
      <div className="gaip-tr-container">
        {/* Compact Header */}
        <header className="gaip-tr-header">
          <div className="gaip-tr-title-group">
            <h1 className="gaip-tr-title">{t('header.title')}</h1>
            <p className="gaip-tr-subtitle">{t('header.subtitle')}</p>
          </div>

          <div className="gaip-tr-header-actions">
            <span
              className={`gaip-tr-badge ${backend === 'firestore' ? 'gaip-tr-badge-ok' : 'gaip-tr-badge-accent'}`}
            >
              {backend === 'firestore'
                ? t('header.backendFirestore')
                : t('header.backendLocal')}
            </span>
            <span className="gaip-tr-badge" title={t('header.actorLabel')}>
              {actorEmail}
            </span>
            <button
              type="button"
              className="gaip-tr-btn gaip-tr-btn-sm"
              disabled={loading}
              onClick={() => {
                void loadDocs()
              }}
            >
              {loading ? <SpinnerIcon /> : null}
              <span>{t('actions.refresh')}</span>
            </button>
          </div>
        </header>

        {/* Prominent Dropzone + Google Docs Link Row */}
        <section className="gaip-tr-section gaip-tr-panel-anim" data-gaip-tr-dropzone="section">
          <input
            ref={fileInputRef}
            type="file"
            accept=".docx,.md,.txt"
            style={{ display: 'none' }}
            onChange={(event) => {
              acceptPickedFile(event.target.files?.[0])
            }}
          />
          <input
            ref={replaceInputRef}
            type="file"
            accept=".docx,.md,.txt"
            style={{ display: 'none' }}
            onChange={(event) => {
              void handleReplaceFileChosen(event.target.files?.[0])
            }}
          />

          <div
            className="gaip-tr-dropzone"
            data-dragging={dragging}
            data-has-file={Boolean(selectedFile)}
            onDragOver={(event) => {
              event.preventDefault()
              event.stopPropagation()
              if (!dragging) setDragging(true)
            }}
            onDragLeave={(event) => {
              event.preventDefault()
              event.stopPropagation()
              setDragging(false)
            }}
            onDrop={handleDrop}
            onClick={() => {
              if (!selectedFile) {
                fileInputRef.current?.click()
              }
            }}
          >
            {selectedFile ? (
              <div className="gaip-tr-dropzone-picked">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flexWrap: 'wrap' }}>
                  <span className="gaip-tr-badge gaip-tr-badge-accent">
                    {selectedFile.name.split('.').pop()?.toUpperCase() || 'FILE'}
                  </span>
                  <strong className="gaip-tr-file-name" title={selectedFile.name}>
                    {selectedFile.name}
                  </strong>
                  <span className="gaip-tr-muted">{formatBytes(selectedFile.size)}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button
                    type="button"
                    className="gaip-tr-btn gaip-tr-btn-sm"
                    disabled={uploadingFile}
                    onClick={(event) => {
                      event.stopPropagation()
                      fileInputRef.current?.click()
                    }}
                  >
                    {t('dropzone.changeFile')}
                  </button>
                  <button
                    type="button"
                    className="gaip-tr-btn gaip-tr-btn-ghost gaip-tr-btn-sm"
                    disabled={uploadingFile}
                    onClick={(event) => {
                      event.stopPropagation()
                      setSelectedFile(null)
                      if (fileInputRef.current) fileInputRef.current.value = ''
                    }}
                  >
                    {t('dropzone.clearFile')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="gaip-tr-dropzone-empty">
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="gaip-tr-dropzone-icon"
                  aria-hidden="true"
                >
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
                <div className="gaip-tr-dropzone-copy">
                  <strong>{t('dropzone.title')}</strong>
                  <span className="gaip-tr-muted">{t('dropzone.hint')}</span>
                </div>
                <button
                  type="button"
                  className="gaip-tr-btn gaip-tr-btn-sm"
                  onClick={(event) => {
                    event.stopPropagation()
                    fileInputRef.current?.click()
                  }}
                >
                  {t('dropzone.chooseFile')}
                </button>
              </div>
            )}

            {showConfigBar ? (
              <div
                className="gaip-tr-upload-controls"
                onClick={(event) => event.stopPropagation()}
              >
                <div className="gaip-tr-lang-pair-picker">
                  <select
                    aria-label={t('dropzone.sourceLang')}
                    className="gaip-tr-select gaip-tr-select-compact"
                    value={sourceLang}
                    onChange={(event) => setSourceLang(event.target.value)}
                  >
                    {SOURCE_LANG_OPTIONS.map((code) => (
                      <option key={code} value={code}>
                        {getLangFullName(code, locale)}
                      </option>
                    ))}
                  </select>
                  <span className="gaip-tr-arrow" aria-hidden="true">
                    →
                  </span>
                  <select
                    aria-label={t('dropzone.targetLang')}
                    className="gaip-tr-select gaip-tr-select-compact"
                    value={targetLang}
                    onChange={(event) => setTargetLang(event.target.value)}
                  >
                    {TARGET_LANG_OPTIONS.map((code) => (
                      <option key={code} value={code}>
                        {getLangFullName(code, locale)}
                      </option>
                    ))}
                  </select>
                </div>

                <div
                  className="gaip-tr-segmented"
                  role="radiogroup"
                  aria-label={t('dropzone.roleLabel')}
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={role === 'rule'}
                    className="gaip-tr-segmented-btn"
                    data-active={role === 'rule'}
                    onClick={() => setRole('rule')}
                  >
                    {t('dropzone.roleRule')}
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={role === 'reference'}
                    className="gaip-tr-segmented-btn"
                    data-active={role === 'reference'}
                    onClick={() => setRole('reference')}
                  >
                    {t('dropzone.roleReference')}
                  </button>
                </div>

                {selectedFile ? (
                  <button
                    type="button"
                    className="gaip-tr-btn gaip-tr-btn-primary"
                    disabled={uploadingFile}
                    onClick={() => {
                      void handleUploadSelectedFile()
                    }}
                  >
                    {uploadingFile ? <SpinnerIcon /> : null}
                    <span>
                      {uploadingFile ? t('dropzone.uploading') : t('dropzone.uploadBtn')}
                    </span>
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Public Google Docs Link Sub-row */}
          <form
            className="gaip-tr-gdocs-row"
            onSubmit={(event) => {
              void handleUploadGdocsLink(event)
            }}
          >
            <input
              type="url"
              className="gaip-tr-input"
              value={gdocsUrl}
              placeholder={t('dropzone.gdocsPlaceholder')}
              onChange={(event) => setGdocsUrl(event.target.value)}
            />
            <button
              type="submit"
              className="gaip-tr-btn"
              disabled={uploadingLink || !gdocsUrl.trim()}
            >
              {uploadingLink ? <SpinnerIcon /> : null}
              <span>{uploadingLink ? t('dropzone.gdocsLoading') : t('dropzone.gdocsBtn')}</span>
            </button>
          </form>

          {/* Feedback Banner */}
          {banner ? (
            <div
              className={`gaip-tr-banner ${banner.kind === 'ok' ? 'gaip-tr-banner-ok' : 'gaip-tr-banner-danger'}`}
              role="status"
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span>{banner.text}</span>
                {banner.recoveryHint ? (
                  <span style={{ fontSize: 12, opacity: 0.92 }}>{banner.recoveryHint}</span>
                ) : null}
              </div>
              <button
                type="button"
                className="gaip-tr-btn gaip-tr-btn-ghost gaip-tr-btn-sm"
                onClick={() => setBanner(null)}
              >
                {t('actions.close')}
              </button>
            </div>
          ) : null}
        </section>

        {/* Rule Documents List */}
        <section className="gaip-tr-section gaip-tr-panel-anim" data-gaip-tr-list="section">
          <div className="gaip-tr-list-toolbar">
            <div className="gaip-tr-chips" role="group" aria-label={t('list.title')}>
              <button
                type="button"
                className="gaip-tr-chip"
                data-active={filterPairKey === 'all'}
                onClick={() => setFilterPairKey('all')}
              >
                {`${t('list.filterAll')} (${docs.length})`}
              </button>
              {availablePairs.map((pair) => (
                <button
                  key={pair.key}
                  type="button"
                  className="gaip-tr-chip"
                  data-active={filterPairKey === pair.key}
                  onClick={() => setFilterPairKey(pair.key)}
                >
                  {`${formatLangPair(pair.sourceLang, pair.targetLang, locale)} (${pair.count})`}
                </button>
              ))}
            </div>

            <div className="gaip-tr-search-box">
              <input
                type="search"
                className="gaip-tr-input"
                value={searchQuery}
                placeholder={t('list.searchPlaceholder')}
                onChange={(event) => setSearchQuery(event.target.value)}
              />
            </div>
          </div>

          {loading ? (
            <RuleDocsSkeleton />
          ) : docs.length === 0 ? (
            <div className="gaip-tr-empty" data-gaip-tr-empty="store">
              {t('list.emptyStore')}
            </div>
          ) : filteredDocs.length === 0 ? (
            <div className="gaip-tr-empty" data-gaip-tr-empty="filter">
              {t('list.emptyFilter')}
            </div>
          ) : (
            <div className="gaip-tr-doc-list">
              {filteredDocs.map((doc) => {
                const isConfirmingDelete = confirmDeleteId === doc.id
                const isReplacing = replacingId === doc.id
                const isDeleting = deletingId === doc.id
                const isToggling = togglingId === doc.id

                return (
                  <article
                    key={doc.id}
                    className="gaip-tr-doc-card"
                    data-enabled={doc.enabled}
                    data-gaip-tr-doc={doc.id}
                  >
                    <div className="gaip-tr-doc-main">
                      <div className="gaip-tr-doc-title-row">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={doc.enabled}
                          aria-label={
                            doc.enabled ? t('list.toggleEnabled') : t('list.toggleDisabled')
                          }
                          className="gaip-tr-switch"
                          data-checked={doc.enabled}
                          disabled={isToggling}
                          onClick={() => {
                            void handleToggleDoc(doc)
                          }}
                        >
                          <span className="gaip-tr-switch-thumb" />
                        </button>

                        <strong className="gaip-tr-doc-title">{doc.title}</strong>

                        <span className="gaip-tr-badge gaip-tr-badge-accent">
                          {formatLangPair(doc.sourceLang, doc.targetLang, locale)}
                        </span>

                        <span className="gaip-tr-badge">
                          {doc.role === 'rule'
                            ? t('list.roleBadgeRule')
                            : t('list.roleBadgeReference')}
                        </span>

                        {doc.detectedModes.map((mode) => (
                          <span key={mode} className="gaip-tr-badge gaip-tr-badge-ok">
                            {mode}
                          </span>
                        ))}
                      </div>

                      <div className="gaip-tr-doc-meta">
                        <span>{doc.fileName}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {t('list.statsSummary', {
                            sections: doc.sectionsCount,
                            tables: doc.tablesCount,
                            terms: doc.termsCount,
                            size: formatBytes(doc.totalChars),
                          })}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {t('list.updatedBy', {
                            date: formatDateVi(doc.updatedAt),
                            email: doc.updatedBy,
                          })}
                        </span>
                      </div>
                    </div>

                    <div className="gaip-tr-doc-actions">
                      <button
                        type="button"
                        className="gaip-tr-btn gaip-tr-btn-sm"
                        onClick={() => setViewerDocId(doc.id)}
                      >
                        {t('list.viewContent')}
                      </button>

                      <button
                        type="button"
                        className="gaip-tr-btn gaip-tr-btn-sm"
                        disabled={isReplacing}
                        onClick={() => handleStartReplace(doc)}
                      >
                        {isReplacing ? <SpinnerIcon /> : null}
                        <span>
                          {isReplacing ? t('list.replacing') : t('list.replaceVersion')}
                        </span>
                      </button>

                      {isConfirmingDelete ? (
                        <div className="gaip-tr-inline-confirm">
                          <span className="gaip-tr-muted">{t('list.deleteConfirm')}</span>
                          <button
                            type="button"
                            className="gaip-tr-btn gaip-tr-btn-danger gaip-tr-btn-sm"
                            disabled={isDeleting}
                            onClick={() => {
                              void handleConfirmDelete(doc.id)
                            }}
                          >
                            {isDeleting ? <SpinnerIcon /> : null}
                            <span>{t('actions.confirm')}</span>
                          </button>
                          <button
                            type="button"
                            className="gaip-tr-btn gaip-tr-btn-ghost gaip-tr-btn-sm"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            {t('actions.cancel')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="gaip-tr-btn gaip-tr-btn-danger gaip-tr-btn-sm"
                          onClick={() => setConfirmDeleteId(doc.id)}
                        >
                          {t('actions.delete')}
                        </button>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      </div>

      {/* Document Content Viewer Modal */}
      {viewerDocId ? (
        <DocViewerModal
          docId={viewerDocId}
          initialSummary={activeViewerSummary}
          locale={locale}
          t={t}
          onClose={() => setViewerDocId(null)}
        />
      ) : null}
    </div>
  )
}
