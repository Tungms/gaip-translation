import { grammarlyStatus } from '../api.ts'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  PANEL_ID,
  type RuleDocRole,
  type RuleDocSummary,
} from '../../types.ts'
import {
  deleteRuleDoc,
  fetchRuleDocs,
  fileToBase64,
  toggleRuleDoc,
  updateRuleDoc,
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
  skipInitialFetch?: boolean
}

const ALLOWED_UPLOAD_EXTENSIONS = ['.docx', '.md', '.markdown', '.txt', '.xlsx', '.zip']
const ALLOWED_REPLACE_EXTENSIONS = ['.docx', '.md', '.markdown', '.txt', '.xlsx']

function isSupportedUploadFile(fileName: string): boolean {
  const lower = fileName.trim().toLowerCase()
  return ALLOWED_UPLOAD_EXTENSIONS.some((ext) => lower.endsWith(ext))
}

function isSupportedReplaceFile(fileName: string): boolean {
  const lower = fileName.trim().toLowerCase()
  return ALLOWED_REPLACE_EXTENSIONS.some((ext) => lower.endsWith(ext))
}

function isBinaryUploadFile(fileName: string): boolean {
  const lower = fileName.trim().toLowerCase()
  return lower.endsWith('.docx') || lower.endsWith('.xlsx') || lower.endsWith('.zip')
}

function isZipFile(fileName: string): boolean {
  return fileName.trim().toLowerCase().endsWith('.zip')
}

function isClientOsJunk(file: File): boolean {
  const relPath =
    (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name
  const segments = relPath.replace(/\\/g, '/').split('/').filter(Boolean)
  for (const seg of segments) {
    if (seg === '__MACOSX' || seg === 'node_modules' || seg.startsWith('.')) {
      return true
    }
  }
  const lower = file.name.trim().toLowerCase()
  return lower === '.ds_store' || lower === 'thumbs.db' || lower === 'desktop.ini'
}

interface BannerState {
  kind: 'ok' | 'danger'
  text: string
  recoveryHint?: string
}

export function TranslationDashboard({
  ctx,
  initialDocs,
  skipInitialFetch = false,
}: TranslationDashboardProps): React.ReactElement {
  const { locale, t } = useTranslator(ctx)

  const [tab, setTab] = useState<'rules' | 'integrations'>('rules')
  const [grammarly, setGrammarly] = useState<'loading' | 'configured' | 'disconnected' | 'error'>('loading')
  useEffect(() => {
    if (tab !== 'integrations') return
    let active = true
    setGrammarly('loading')
    void grammarlyStatus().then((status) => { if (active) setGrammarly(status.configured ? 'configured' : 'disconnected') }, () => { if (active) setGrammarly('error') })
    return () => { active = false }
  }, [tab])
  const [docs, setDocs] = useState<RuleDocSummary[]>(initialDocs ?? [])
  const [loading, setLoading] = useState(!skipInitialFetch && !initialDocs)
  const [banner, setBanner] = useState<BannerState | null>(null)

  // Dropzone & multi-file / zip / folder upload state
  const [dragging, setDragging] = useState(false)
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])
  const [autoDetectLang, setAutoDetectLang] = useState<boolean>(true)
  const [sourceLang, setSourceLang] = useState<string>('vi')
  const [targetLang, setTargetLang] = useState<string>('en')
  const [role, setRole] = useState<RuleDocRole>('rule')
  const [uploadingFile, setUploadingFile] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<string | null>(null)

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

  // Inline metadata editing state
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editSourceLang, setEditSourceLang] = useState('vi')
  const [editTargetLang, setEditTargetLang] = useState('en')
  const [editRole, setEditRole] = useState<RuleDocRole>('rule')
  const [savingEdit, setSavingEdit] = useState(false)

  // Document viewer modal
  const [viewerDocId, setViewerDocId] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const folderInputRef = useRef<HTMLInputElement | null>(null)
  const replaceInputRef = useRef<HTMLInputElement | null>(null)
  const replaceTargetRef = useRef<RuleDocSummary | null>(null)

  useEffect(() => {
    const el = folderInputRef.current
    if (el) {
      el.setAttribute('webkitdirectory', '')
      el.setAttribute('directory', '')
    }
  }, [tab])

  const loadDocs = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchRuleDocs()
      setDocs(data.docs)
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

  const acceptPickedFiles = (fileList: FileList | File[] | null | undefined) => {
    if (!fileList || fileList.length === 0) return
    const rawArr = Array.from(fileList).filter((f) => !isClientOsJunk(f))
    if (rawArr.length === 0) {
      setBanner({ kind: 'danger', text: t('dropzone.unsupportedFile') })
      return
    }

    const supported = rawArr.filter((f) => isSupportedUploadFile(f.name))
    if (supported.length === 0) {
      setBanner({ kind: 'danger', text: t('dropzone.unsupportedFile') })
      return
    }

    setBanner(null)
    setSelectedFiles(supported)

    const isMultiOrZip = supported.length > 1 || isZipFile(supported[0].name)
    if (isMultiOrZip) {
      setAutoDetectLang(true)
    } else {
      const guessed = guessLangPairFromFileName(supported[0].name)
      if (guessed) {
        setSourceLang(guessed.sourceLang)
        setTargetLang(guessed.targetLang)
      }
      setAutoDetectLang(true)
    }
  }

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    setDragging(false)
    acceptPickedFiles(event.dataTransfer?.files)
  }

  const clearSelectedFiles = () => {
    setSelectedFiles([])
    setUploadProgress(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
    if (folderInputRef.current) folderInputRef.current.value = ''
  }

  const handleUploadSelectedFiles = async () => {
    if (selectedFiles.length === 0 || uploadingFile) return
    setUploadingFile(true)
    setBanner(null)
    setUploadProgress(null)

    const isSingleNonZip =
      selectedFiles.length === 1 && !isZipFile(selectedFiles[0].name)

    // Skip SKILL.md automatically when importing a multi-file batch / folder alongside rule files
    const hasNonSkill = selectedFiles.some(
      (f) => f.name.trim().toLowerCase() !== 'skill.md',
    )
    let skippedCount = 0
    const uploadQueue: File[] = []
    for (const file of selectedFiles) {
      if (
        !isSingleNonZip &&
        hasNonSkill &&
        file.name.trim().toLowerCase() === 'skill.md'
      ) {
        skippedCount += 1
        continue
      }
      uploadQueue.push(file)
    }

    let importedCount = 0
    let updatedCount = 0
    let failedCount = 0
    const failureDetails: string[] = []
    let latestDocs: RuleDocSummary[] | null = null

    try {
      for (let i = 0; i < uploadQueue.length; i += 1) {
        const file = uploadQueue[i]
        if (uploadQueue.length > 1) {
          setUploadProgress(
            t('dropzone.uploadingProgress', {
              current: i + 1,
              total: uploadQueue.length,
              fileName: file.name,
            }),
          )
        }

        const basePayload = isBinaryUploadFile(file.name)
          ? {
              fileName: file.name,
              contentBase64: await fileToBase64(file),
            }
          : {
              fileName: file.name,
              contentText: await file.text(),
            }

        const payload = {
          ...basePayload,
          autoDetectLang,
          ...(!autoDetectLang ? { sourceLang, targetLang, role } : {}),
          replaceExisting: !isSingleNonZip,
        }

        const res = await uploadRuleDoc(payload)
        if (!res.ok) {
          if (isSingleNonZip) {
            setBanner({
              kind: 'danger',
              text: res.error || t('errors.uploadFailed'),
              recoveryHint: res.recoveryHint,
            })
            return
          }
          if (res.report) {
            importedCount += res.report.imported.length
            updatedCount += res.report.updated.length
            skippedCount += res.report.skipped.length
            failedCount += Math.max(1, res.report.failed.length)
          } else {
            failedCount += 1
          }
          failureDetails.push(`${file.name}: ${res.error || t('errors.uploadFailed')}`)
          if (res.docs) latestDocs = res.docs
          continue
        }

        latestDocs = res.docs

        if (res.isBatch && res.report) {
          importedCount += res.report.imported.length
          updatedCount += res.report.updated.length
          skippedCount += res.report.skipped.length
          failedCount += res.report.failed.length
          for (const fail of res.report.failed) {
            failureDetails.push(`${fail.fileName}: ${fail.error}`)
          }
        } else if (isSingleNonZip && res.doc) {
          setDocs(res.docs)
          clearSelectedFiles()
          setBanner({
            kind: 'ok',
            text: t('dropzone.uploadSuccess', {
              title: res.doc.title,
              sections: res.doc.sectionsCount,
              tables: res.doc.tablesCount,
              terms: res.doc.termsCount,
            }),
          })
          return
        } else if (res.action === 'updated') {
          updatedCount += 1
        } else {
          importedCount += 1
        }
      }

      if (latestDocs) {
        setDocs(latestDocs)
      }
      clearSelectedFiles()

      if (failedCount > 0) {
        setBanner({
          kind: importedCount + updatedCount > 0 ? 'ok' : 'danger',
          text: t('dropzone.batchWithErrors', {
            imported: importedCount,
            updated: updatedCount,
            skipped: skippedCount,
            failed: failedCount,
          }),
          recoveryHint: failureDetails.slice(0, 3).join(' · '),
        })
      } else {
        setBanner({
          kind: 'ok',
          text: t('dropzone.batchSuccess', {
            imported: importedCount,
            updated: updatedCount,
            skipped: skippedCount,
          }),
        })
      }
    } catch (err) {
      setBanner({
        kind: 'danger',
        text: err instanceof Error ? err.message : t('errors.uploadFailed'),
      })
    } finally {
      setUploadingFile(false)
      setUploadProgress(null)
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
        autoDetectLang,
        ...(!autoDetectLang ? { sourceLang, targetLang, role } : {}),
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
      if (res.doc) {
        setBanner({
          kind: 'ok',
          text: t('dropzone.uploadSuccess', {
            title: res.doc.title,
            sections: res.doc.sectionsCount,
            tables: res.doc.tablesCount,
            terms: res.doc.termsCount,
          }),
        })
      }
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

  const handleStartEdit = (doc: RuleDocSummary) => {
    setEditingId(doc.id)
    setEditTitle(doc.title)
    setEditSourceLang(doc.sourceLang)
    setEditTargetLang(doc.targetLang)
    setEditRole(doc.role)
  }

  const handleSaveEdit = async (doc: RuleDocSummary) => {
    if (savingEdit) return
    setSavingEdit(true)
    setBanner(null)
    try {
      const res = await updateRuleDoc({
        id: doc.id,
        title: editTitle.trim() || doc.title,
        sourceLang: editSourceLang,
        targetLang: editTargetLang,
        role: editRole,
      })
      setDocs(res.docs)
      setEditingId(null)
      setBanner({
        kind: 'ok',
        text: t('list.updateSuccess', { title: res.doc.title }),
      })
    } catch (err) {
      setBanner({
        kind: 'danger',
        text: err instanceof Error ? err.message : t('errors.updateFailed'),
      })
    } finally {
      setSavingEdit(false)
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

    if (!isSupportedReplaceFile(file.name)) {
      setBanner({ kind: 'danger', text: t('dropzone.unsupportedReplaceFile') })
      return
    }

    setReplacingId(target.id)
    setBanner(null)
    try {
      const payload = isBinaryUploadFile(file.name)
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
      if (res.doc) {
        setBanner({
          kind: 'ok',
          text: t('dropzone.replaceSuccess', {
            title: res.doc.title,
            sections: res.doc.sectionsCount,
            tables: res.doc.tablesCount,
            terms: res.doc.termsCount,
          }),
        })
      }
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

  const hasSelectedFiles = selectedFiles.length > 0
  const showConfigBar = hasSelectedFiles || gdocsUrl.trim().length > 0
  const totalSelectedBytes = selectedFiles.reduce((sum, f) => sum + f.size, 0)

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

        <nav className="gaip-tr-nav" aria-label={t('grammarly.navigation')}>
          <button type="button" className="gaip-tr-nav-item" aria-current={tab === 'rules' ? 'page' : undefined} onClick={() => setTab('rules')}>{t('grammarly.rules')}</button>{' '}
          <button type="button" className="gaip-tr-nav-item" aria-current={tab === 'integrations' ? 'page' : undefined} onClick={() => setTab('integrations')}>{t('grammarly.tab')}</button>
        </nav>
        {tab === 'integrations' ? <section className="gaip-tr-section">
          <div className="gaip-tr-integration-heading"><div><h2>{t("grammarly.title")}</h2><p>{t("grammarly.intro")}</p></div>
          <span className="gaip-tr-status" role="status">{grammarly === "loading" ? t("grammarly.checking") : t(grammarly === "configured" ? "grammarly.connected" : grammarly === "disconnected" ? "grammarly.statusDisconnected" : "grammarly.unknown")}</span></div>
          <p>{t("grammarly.statusNote")}</p>
          <details className="gaip-tr-guidance"><summary>{t("grammarly.setup")}</summary>
            <p>{t("grammarly.contactAdmin")}</p><h3>{t("grammarly.adminTitle")}</h3>
            <ol><li>{t("grammarly.stepCredentials")}</li><li>{t("grammarly.stepSecrets")}</li><li>{t("grammarly.stepEnable")}</li><li>{t("grammarly.stepTest")}</li></ol>
            <p>{t("grammarly.noSecrets")}</p>
            <p><a href="https://developer.grammarly.com/oauth-credentials.html" target="_blank" rel="noopener noreferrer">{t("grammarly.oauthDocs")}</a></p>
            <a href="https://developer.grammarly.com/writing-score-api.html" target="_blank" rel="noopener noreferrer">{t("grammarly.docs")}</a>
          </details>
        </section> : <>
        <details className="gaip-tr-import-disclosure"><summary>{t("navigation.add")}</summary>
        {/* Prominent Dropzone + Google Docs Link Row */}
        <section className="gaip-tr-section gaip-tr-panel-anim" id="gaip-tr-import" data-gaip-tr-dropzone="section">
          <input
            ref={fileInputRef}
            type="file"
            accept=".docx,.md,.txt,.xlsx,.zip"
            multiple
            style={{ display: 'none' }}
            onChange={(event) => {
              acceptPickedFiles(event.target.files)
            }}
          />
          <input
            ref={folderInputRef}
            type="file"
            multiple
            style={{ display: 'none' }}
            onChange={(event) => {
              acceptPickedFiles(event.target.files)
            }}
          />
          <input
            ref={replaceInputRef}
            type="file"
            accept=".docx,.md,.txt,.xlsx"
            style={{ display: 'none' }}
            onChange={(event) => {
              void handleReplaceFileChosen(event.target.files?.[0])
            }}
          />

          <div
            className="gaip-tr-dropzone"
            data-dragging={dragging}
            data-has-file={hasSelectedFiles}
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
              if (!hasSelectedFiles) {
                fileInputRef.current?.click()
              }
            }}
          >
            {hasSelectedFiles ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="gaip-tr-dropzone-picked">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flexWrap: 'wrap' }}>
                    {selectedFiles.length === 1 ? (
                      <>
                        <span className="gaip-tr-badge gaip-tr-badge-accent">
                          {selectedFiles[0].name.split('.').pop()?.toUpperCase() || 'FILE'}
                        </span>
                        <strong className="gaip-tr-file-name" title={selectedFiles[0].name}>
                          {selectedFiles[0].name}
                        </strong>
                        <span className="gaip-tr-muted">{formatBytes(selectedFiles[0].size)}</span>
                      </>
                    ) : (
                      <>
                        <span className="gaip-tr-badge gaip-tr-badge-accent">
                          {t('dropzone.selectedCount', { count: selectedFiles.length })}
                        </span>
                        <span className="gaip-tr-muted">{formatBytes(totalSelectedBytes)}</span>
                      </>
                    )}
                  </div>
                  <div className="gaip-tr-dropzone-actions">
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
                      className="gaip-tr-btn gaip-tr-btn-sm"
                      disabled={uploadingFile}
                      onClick={(event) => {
                        event.stopPropagation()
                        folderInputRef.current?.click()
                      }}
                    >
                      {t('dropzone.chooseFolder')}
                    </button>
                    <button
                      type="button"
                      className="gaip-tr-btn gaip-tr-btn-ghost gaip-tr-btn-sm"
                      disabled={uploadingFile}
                      onClick={(event) => {
                        event.stopPropagation()
                        clearSelectedFiles()
                      }}
                    >
                      {t('dropzone.clearFile')}
                    </button>
                  </div>
                </div>

                {selectedFiles.length > 1 ? (
                  <div className="gaip-tr-file-chips">
                    {selectedFiles.slice(0, 16).map((file, idx) => (
                      <span key={`${file.name}-${idx}`} className="gaip-tr-badge" title={file.name}>
                        {file.name}
                      </span>
                    ))}
                    {selectedFiles.length > 16 ? (
                      <span className="gaip-tr-muted">{`+${selectedFiles.length - 16}`}</span>
                    ) : null}
                  </div>
                ) : null}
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
                <div className="gaip-tr-dropzone-actions">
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
                  <button
                    type="button"
                    className="gaip-tr-btn gaip-tr-btn-sm"
                    onClick={(event) => {
                      event.stopPropagation()
                      folderInputRef.current?.click()
                    }}
                  >
                    {t('dropzone.chooseFolder')}
                  </button>
                </div>
              </div>
            )}

            {showConfigBar ? (
              <div
                className="gaip-tr-upload-controls"
                onClick={(event) => event.stopPropagation()}
              >
                <label className="gaip-tr-autodetect-label" title={t('dropzone.autoDetectHint')}>
                  <input
                    type="checkbox"
                    checked={autoDetectLang}
                    onChange={(event) => setAutoDetectLang(event.target.checked)}
                  />
                  <span>{t('dropzone.autoDetectLang')}</span>
                </label>

                {!autoDetectLang ? (
                  <>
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
                  </>
                ) : (
                  <span className="gaip-tr-muted">{t('dropzone.autoDetectHint')}</span>
                )}

                {hasSelectedFiles ? (
                  <button
                    type="button"
                    className="gaip-tr-btn gaip-tr-btn-primary"
                    disabled={uploadingFile}
                    onClick={() => {
                      void handleUploadSelectedFiles()
                    }}
                  >
                    {uploadingFile ? <SpinnerIcon /> : null}
                    <span>
                      {uploadingFile
                        ? uploadProgress || t('dropzone.uploading')
                        : selectedFiles.length > 1
                          ? t('dropzone.uploadBatchBtn', { count: selectedFiles.length })
                          : t('dropzone.uploadBtn')}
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

        </details>

        {/* Rule Documents List */}
        <section className="gaip-tr-section gaip-tr-panel-anim" id="gaip-tr-library" data-gaip-tr-list="section">
          <h2 className="gaip-tr-library-title">{t("list.title")}</h2>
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
                const isEditing = editingId === doc.id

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
                        onClick={() => {
                          if (isEditing) {
                            setEditingId(null)
                          } else {
                            handleStartEdit(doc)
                          }
                        }}
                      >
                        {t('list.editMeta')}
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

                    {isEditing ? (
                      <div className="gaip-tr-doc-edit-row">
                        <input
                          type="text"
                          className="gaip-tr-input"
                          style={{ flex: '1 1 200px', minWidth: 160 }}
                          value={editTitle}
                          placeholder={t('list.editTitlePlaceholder')}
                          onChange={(event) => setEditTitle(event.target.value)}
                        />
                        <div className="gaip-tr-lang-pair-picker">
                          <select
                            aria-label={t('dropzone.sourceLang')}
                            className="gaip-tr-select gaip-tr-select-compact"
                            value={editSourceLang}
                            onChange={(event) => setEditSourceLang(event.target.value)}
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
                            value={editTargetLang}
                            onChange={(event) => setEditTargetLang(event.target.value)}
                          >
                            {TARGET_LANG_OPTIONS.map((code) => (
                              <option key={code} value={code}>
                                {getLangFullName(code, locale)}
                              </option>
                            ))}
                          </select>
                        </div>
                        <select
                          aria-label={t('dropzone.roleLabel')}
                          className="gaip-tr-select gaip-tr-select-compact"
                          value={editRole}
                          onChange={(event) =>
                            setEditRole(event.target.value as RuleDocRole)
                          }
                        >
                          <option value="rule">{t('dropzone.roleRule')}</option>
                          <option value="reference">{t('dropzone.roleReference')}</option>
                        </select>
                        <button
                          type="button"
                          className="gaip-tr-btn gaip-tr-btn-primary gaip-tr-btn-sm"
                          disabled={savingEdit}
                          onClick={() => {
                            void handleSaveEdit(doc)
                          }}
                        >
                          {savingEdit ? <SpinnerIcon /> : null}
                          <span>{savingEdit ? t('list.savingMeta') : t('list.saveMeta')}</span>
                        </button>
                        <button
                          type="button"
                          className="gaip-tr-btn gaip-tr-btn-ghost gaip-tr-btn-sm"
                          disabled={savingEdit}
                          onClick={() => setEditingId(null)}
                        >
                          {t('actions.cancel')}
                        </button>
                      </div>
                    ) : null}
                  </article>
                )
              })}
            </div>
          )}
        </section>
        </>}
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
