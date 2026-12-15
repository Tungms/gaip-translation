import React, { useState } from 'react'
import { TOOL_NAMES, type TranslationSourceType } from '../../types.ts'
import { exportDocxOnDemand, triggerDocxDownload } from '../api.ts'
import {
  extractBlockFallbackText,
  extractRuleToolPayload,
  extractTranslationPayload,
  formatLangPair,
} from '../format.ts'
import { useTranslator } from '../i18n.ts'
import type { ClientContext, ToolCardBlock, ToolCardProps, TranslatorFn } from '../types.ts'
import { SpinnerIcon } from './Skeletons.tsx'

export interface TranslationToolCardProps extends ToolCardProps {
  ctx?: ClientContext
}

function getSourceLabel(sourceType: TranslationSourceType, t: TranslatorFn): string {
  switch (sourceType) {
    case 'text':
      return t('chatCard.sourceText')
    case 'url':
      return t('chatCard.sourceUrl')
    case 'gdocs':
      return t('chatCard.sourceGdocs')
    case 'docx':
      return t('chatCard.sourceDocx')
  }
}

function getRunningLabel(
  phase: string | undefined,
  toolName: string | undefined,
  t: TranslatorFn,
): string {
  if (phase === 'preparing') {
    return t('chatCard.preparing')
  }
  switch (toolName) {
    case TOOL_NAMES.TRANSLATE_URL:
      return t('chatCard.translatingUrl')
    case TOOL_NAMES.TRANSLATE_DOCX:
      return t('chatCard.translatingDocx')
    case TOOL_NAMES.EXPORT_DOCX:
      return t('chatCard.exportingDocxRunning')
    case TOOL_NAMES.IMPORT_RULE:
      return t('chatCard.importingRuleRunning')
    case TOOL_NAMES.MANAGE_RULES:
      return t('chatCard.managingRulesRunning')
    default:
      return t('chatCard.translatingText')
  }
}

interface ExportOnlyPayload {
  ok: true
  downloadId: string
  fileName?: string
  sizeBytes?: number
}

function extractExportOnlyPayload(
  block: ToolCardBlock | null | undefined,
): ExportOnlyPayload | null {
  if (!block || typeof block !== 'object') return null
  const candidates: unknown[] = []
  if (block.meta && typeof block.meta === 'object') {
    candidates.push(block.meta)
    if ('payload' in block.meta) candidates.push(block.meta.payload)
  }
  if (typeof block.content === 'string') {
    try {
      candidates.push(JSON.parse(block.content))
    } catch (_err) {
      // Non-JSON content ignored.
    }
  } else if (block.content && typeof block.content === 'object') {
    candidates.push(block.content)
  }

  for (const item of candidates) {
    if (
      item &&
      typeof item === 'object' &&
      (item as { ok?: unknown }).ok === true &&
      typeof (item as { downloadId?: unknown }).downloadId === 'string' &&
      !('translatedText' in item)
    ) {
      const rec = item as Record<string, unknown>
      return {
        ok: true,
        downloadId: rec.downloadId as string,
        fileName: typeof rec.fileName === 'string' ? rec.fileName : undefined,
        sizeBytes: typeof rec.sizeBytes === 'number' ? rec.sizeBytes : undefined,
      }
    }
  }
  return null
}

export function TranslationToolCard({
  ctx,
  phase,
  toolName,
  block,
}: TranslationToolCardProps): React.ReactElement {
  const { locale, t } = useTranslator(ctx)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [notesOpen, setNotesOpen] = useState(true)
  const [busyDocx, setBusyDocx] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [generatedDocx, setGeneratedDocx] = useState<{
    downloadId: string
    fileName: string
  } | null>(null)

  const resolvedToolName = toolName ?? block?.call?.name ?? block?.name

  // Phase 1 & 2: preparing / start
  if (phase === 'preparing' || phase === 'start') {
    return (
      <div className="gaip-tr-card" data-gaip-tr-card="loading" aria-busy="true">
        <div className="gaip-tr-card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <SpinnerIcon />
            <strong>{getRunningLabel(phase, resolvedToolName, t)}</strong>
          </div>
          <span className="gaip-tr-badge gaip-tr-badge-accent">{t('chatCard.title')}</span>
        </div>
        <div className="gaip-tr-skeleton" style={{ height: 14, width: '72%' }} />
        <div className="gaip-tr-skeleton" style={{ height: 14, width: '48%' }} />
      </div>
    )
  }

  // Handle export-only tool payload (translation_export_docx)
  const exportOnly = extractExportOnlyPayload(block)
  if (exportOnly) {
    const fileName = exportOnly.fileName || 'translation.docx'
    const handleDownloadExport = async () => {
      setBusyDocx(true)
      setActionError(null)
      try {
        await triggerDocxDownload(exportOnly.downloadId, fileName)
      } catch (err) {
        setActionError(err instanceof Error ? err.message : t('errors.downloadFailed'))
      } finally {
        setBusyDocx(false)
      }
    }

    return (
      <div className="gaip-tr-card" data-gaip-tr-card="export">
        <div className="gaip-tr-card-header">
          <div className="gaip-tr-card-badges">
            <strong>{t('chatCard.title')}</strong>
            <span className="gaip-tr-badge gaip-tr-badge-ok">{t('chatCard.sourceDocx')}</span>
            <span className="gaip-tr-muted">{fileName}</span>
          </div>
          <button
            type="button"
            className="gaip-tr-btn gaip-tr-btn-primary gaip-tr-btn-sm"
            disabled={busyDocx}
            onClick={() => {
              void handleDownloadExport()
            }}
          >
            {busyDocx ? <SpinnerIcon /> : null}
            <span>{busyDocx ? t('chatCard.downloadingDocx') : t('chatCard.downloadDocx')}</span>
          </button>
        </div>
        {actionError ? (
          <div className="gaip-tr-banner gaip-tr-banner-danger">
            <span>{actionError}</span>
          </div>
        ) : null}
      </div>
    )
  }

  // Handle rule-store import / manage tool payloads (translation_import_rule / translation_manage_rules)
  const rulePayload = extractRuleToolPayload(block)
  if (rulePayload) {
    if (rulePayload.action === 'import') {
      const items = [...rulePayload.imported, ...rulePayload.updated]
      return (
        <div
          className="gaip-tr-card"
          data-gaip-tr-card={rulePayload.ok ? 'rule-import' : 'error'}
        >
          <div className="gaip-tr-card-header">
            <div className="gaip-tr-card-badges">
              <strong>{t('chatCard.ruleStoreTitle')}</strong>
              <span
                className={`gaip-tr-badge ${rulePayload.ok ? 'gaip-tr-badge-ok' : 'gaip-tr-badge-danger'}`}
              >
                {t('chatCard.importSummary', {
                  imported: rulePayload.imported.length,
                  updated: rulePayload.updated.length,
                  skipped: rulePayload.skipped.length,
                })}
              </span>
              {rulePayload.failed.length > 0 ? (
                <span className="gaip-tr-badge gaip-tr-badge-danger">
                  {t('chatCard.importFailedCount', { failed: rulePayload.failed.length })}
                </span>
              ) : null}
            </div>
          </div>

          {items.length > 0 ? (
            <ul className="gaip-tr-rule-list">
              {items.slice(0, 15).map((item) => (
                <li key={`${item.docId}-${item.fileName}`} className="gaip-tr-rule-list-item">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <strong>{item.title}</strong>
                    <span className="gaip-tr-badge gaip-tr-badge-accent">
                      {formatLangPair(item.sourceLang, item.targetLang, locale)}
                    </span>
                    <span className="gaip-tr-badge">
                      {item.role === 'rule'
                        ? t('list.roleBadgeRule')
                        : t('list.roleBadgeReference')}
                    </span>
                  </div>
                  <span className="gaip-tr-muted">{item.fileName}</span>
                </li>
              ))}
            </ul>
          ) : null}

          {!rulePayload.ok && rulePayload.error ? (
            <div className="gaip-tr-banner gaip-tr-banner-danger">
              <span>{rulePayload.error}</span>
            </div>
          ) : null}

          {rulePayload.warnings && rulePayload.warnings.length > 0 ? (
            <div className="gaip-tr-banner gaip-tr-banner-warn">
              <span>{rulePayload.warnings[0]}</span>
            </div>
          ) : null}
        </div>
      )
    }

    if (!rulePayload.ok) {
      return (
        <div className="gaip-tr-card" data-gaip-tr-card="error">
          <div className="gaip-tr-card-header">
            <strong style={{ color: 'var(--gaip-tr-danger)' }}>{t('chatCard.errorTitle')}</strong>
            <span className="gaip-tr-badge gaip-tr-badge-danger">{rulePayload.errorCode}</span>
          </div>
          <div style={{ fontSize: 13 }}>{rulePayload.error}</div>
          {rulePayload.recoveryHint ? (
            <div className="gaip-tr-recovery-box">
              <strong>{t('chatCard.recoveryHintTitle')}</strong>
              <span>{rulePayload.recoveryHint}</span>
            </div>
          ) : null}
        </div>
      )
    }

    if (rulePayload.action === 'list') {
      return (
        <div className="gaip-tr-card" data-gaip-tr-card="rule-manage">
          <div className="gaip-tr-card-header">
            <strong>{t('chatCard.ruleStoreTitle')}</strong>
            <span className="gaip-tr-badge gaip-tr-badge-accent">
              {t('chatCard.manageListSummary', {
                total: rulePayload.totalCount,
                enabled: rulePayload.enabledCount,
              })}
            </span>
          </div>
          {rulePayload.docs.length > 0 ? (
            <ul className="gaip-tr-rule-list">
              {rulePayload.docs.slice(0, 15).map((doc) => (
                <li key={doc.id} className="gaip-tr-rule-list-item">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <strong>{doc.title}</strong>
                    <span className="gaip-tr-badge gaip-tr-badge-accent">
                      {formatLangPair(doc.sourceLang, doc.targetLang, locale)}
                    </span>
                    <span
                      className={`gaip-tr-badge ${doc.enabled ? 'gaip-tr-badge-ok' : ''}`}
                    >
                      {doc.enabled ? t('list.toggleEnabled') : t('list.toggleDisabled')}
                    </span>
                  </div>
                  <span className="gaip-tr-muted">{doc.fileName}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )
    }

    const affectedDoc =
      rulePayload.action === 'delete' ? rulePayload.deletedDoc : rulePayload.doc
    const statusText =
      rulePayload.action === 'delete'
        ? t('chatCard.manageDeleted')
        : rulePayload.action === 'update'
          ? t('chatCard.manageUpdated')
          : affectedDoc.enabled
            ? t('chatCard.manageToggledOn')
            : t('chatCard.manageToggledOff')

    return (
      <div className="gaip-tr-card" data-gaip-tr-card="rule-manage">
        <div className="gaip-tr-card-header">
          <div className="gaip-tr-card-badges">
            <strong>{t('chatCard.ruleStoreTitle')}</strong>
            <span className="gaip-tr-badge gaip-tr-badge-ok">{statusText}</span>
          </div>
          <span className="gaip-tr-badge gaip-tr-badge-accent">
            {formatLangPair(affectedDoc.sourceLang, affectedDoc.targetLang, locale)}
          </span>
        </div>
        <div className="gaip-tr-muted">
          <strong>{affectedDoc.title}</strong> ({affectedDoc.fileName})
        </div>
      </div>
    )
  }

  // Phase 3: result
  const payload = extractTranslationPayload(block)

  if (!payload) {
    const fallback = extractBlockFallbackText(block)
    if (block?.isError) {
      return (
        <div className="gaip-tr-card" data-gaip-tr-card="error">
          <div className="gaip-tr-banner gaip-tr-banner-danger">
            <strong>{t('chatCard.errorTitle')}</strong>
          </div>
          {fallback ? <div className="gaip-tr-muted">{fallback}</div> : null}
        </div>
      )
    }
    return (
      <div className="gaip-tr-card" data-gaip-tr-card="fallback">
        <strong>{t('chatCard.title')}</strong>
        {fallback ? <div className="gaip-tr-card-preview">{fallback}</div> : null}
      </div>
    )
  }

  // Error result payload
  if (!payload.ok) {
    return (
      <div className="gaip-tr-card" data-gaip-tr-card="error">
        <div className="gaip-tr-card-header">
          <strong style={{ color: 'var(--gaip-tr-danger)' }}>{t('chatCard.errorTitle')}</strong>
          <span className="gaip-tr-badge gaip-tr-badge-danger">{payload.errorCode}</span>
        </div>
        <div style={{ fontSize: 13 }}>{payload.error}</div>
        {payload.recoveryHint ? (
          <div className="gaip-tr-recovery-box">
            <strong>{t('chatCard.recoveryHintTitle')}</strong>
            <span>{payload.recoveryHint}</span>
          </div>
        ) : null}
      </div>
    )
  }

  // Success result payload
  const activeDownloadId = payload.downloadId || generatedDocx?.downloadId
  const activeFileName = payload.downloadFileName || generatedDocx?.fileName
  const appliedDocs = Array.isArray(payload.appliedRuleDocs) ? payload.appliedRuleDocs : []
  const notesToVerify = Array.isArray(payload.notesToVerify)
    ? payload.notesToVerify.filter((item) => typeof item === 'string' && item.trim().length > 0)
    : []

  const handleDownloadExisting = async () => {
    if (!activeDownloadId) return
    setBusyDocx(true)
    setActionError(null)
    try {
      await triggerDocxDownload(activeDownloadId, activeFileName)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('errors.downloadFailed'))
    } finally {
      setBusyDocx(false)
    }
  }

  const handleExportOnDemand = async () => {
    setBusyDocx(true)
    setActionError(null)
    try {
      const exported = await exportDocxOnDemand({
        title: payload.title,
        contentMarkdown: payload.translatedMarkdown || payload.translatedText,
        targetLang: payload.targetLang,
        fileName: payload.downloadFileName,
      })
      setGeneratedDocx({
        downloadId: exported.downloadId,
        fileName: exported.fileName,
      })
      await triggerDocxDownload(exported.downloadId, exported.fileName)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('errors.exportFailed'))
    } finally {
      setBusyDocx(false)
    }
  }

  const previewContent = payload.translatedMarkdown || payload.translatedText

  return (
    <div className="gaip-tr-card" data-gaip-tr-card="result">
      {/* Metadata badges */}
      <div className="gaip-tr-card-header">
        <div className="gaip-tr-card-badges">
          <span className="gaip-tr-badge">{getSourceLabel(payload.sourceType, t)}</span>
          <span className="gaip-tr-badge gaip-tr-badge-accent">
            {formatLangPair(payload.sourceLang || 'auto', payload.targetLang, locale)}
          </span>
          {payload.mode ? (
            <span className="gaip-tr-badge gaip-tr-badge-ok">{payload.mode}</span>
          ) : null}
          {!payload.hasRuleSet && appliedDocs.length === 0 ? (
            <span className="gaip-tr-badge gaip-tr-badge-warn">
              {t('chatCard.noRuleSetBadge')}
            </span>
          ) : null}
          {typeof payload.paragraphCount === 'number' && payload.paragraphCount > 0 ? (
            <span className="gaip-tr-badge">
              {t('chatCard.paragraphsCount', { count: payload.paragraphCount })}
            </span>
          ) : null}
        </div>
        {payload.sourceName ? (
          <span className="gaip-tr-muted" title={payload.sourceName}>
            {payload.sourceName}
          </span>
        ) : null}
      </div>

      {/* Applied Rule Documents */}
      {appliedDocs.length > 0 ? (
        <div className="gaip-tr-applied-docs" data-gaip-tr-applied-docs="list">
          <span className="gaip-tr-muted">{`${t('chatCard.appliedDocsLabel')}:`}</span>
          <div className="gaip-tr-card-badges">
            {appliedDocs.map((doc) => (
              <span
                key={doc.id}
                className="gaip-tr-badge gaip-tr-badge-ok"
                title={doc.fileName}
              >
                {doc.title}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {payload.notice ? (
        <div className="gaip-tr-banner gaip-tr-banner-info">
          <span>{payload.notice}</span>
        </div>
      ) : null}

      {/* Deterministic post-check strip */}
      <div
        className="gaip-tr-card-compliance"
        data-status={payload.postCheck.passed ? 'ok' : 'warn'}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <strong>
            {payload.postCheck.passed
              ? t('chatCard.compliancePassed')
              : t('chatCard.complianceWarnings', { count: payload.postCheck.issues.length })}
          </strong>
          <span>
            {t('chatCard.glossaryApplied', { count: payload.postCheck.appliedGlossaryCount })}
          </span>
        </div>

        {payload.postCheck.issues.length > 0 ? (
          <ul style={{ margin: '2px 0 0', paddingLeft: 18 }}>
            {payload.postCheck.issues.map((issue, idx) => (
              <li key={`card-issue-${idx}`}>
                {issue.kind === 'do_not_use'
                  ? `${t('chatCard.issueDoNotUse', { term: issue.term, count: issue.count })}${issue.replacement ? ` — ${t('chatCard.issueSuggestion', { replacement: issue.replacement })}` : ''}`
                  : t('chatCard.issueKeepOriginal', { term: issue.term })}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {/* NOTES TO VERIFY collapsible amber box */}
      {notesToVerify.length > 0 ? (
        <div className="gaip-tr-notes-box" data-gaip-tr-notes="verify">
          <div className="gaip-tr-notes-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong>{t('chatCard.notesToVerifyTitle')}</strong>
              <span className="gaip-tr-badge gaip-tr-badge-warn">
                {t('chatCard.notesToVerifyCount', { count: notesToVerify.length })}
              </span>
            </div>
            <button
              type="button"
              className="gaip-tr-btn gaip-tr-btn-ghost gaip-tr-btn-sm"
              aria-expanded={notesOpen}
              onClick={() => setNotesOpen((open) => !open)}
            >
              {notesOpen ? t('chatCard.notesHide') : t('chatCard.notesShow')}
            </button>
          </div>
          {notesOpen ? (
            <ul className="gaip-tr-notes-list">
              {notesToVerify.map((note, idx) => (
                <li key={`verify-note-${idx}`}>{note}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {/* Action bar: DOCX download/export + preview toggle */}
      <div className="gaip-tr-card-actions">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {activeDownloadId ? (
            <button
              type="button"
              className="gaip-tr-btn gaip-tr-btn-primary gaip-tr-btn-sm"
              disabled={busyDocx}
              onClick={() => {
                void handleDownloadExisting()
              }}
            >
              {busyDocx ? <SpinnerIcon /> : null}
              <span>{busyDocx ? t('chatCard.downloadingDocx') : t('chatCard.downloadDocx')}</span>
            </button>
          ) : (
            <button
              type="button"
              className="gaip-tr-btn gaip-tr-btn-primary gaip-tr-btn-sm"
              disabled={busyDocx}
              onClick={() => {
                void handleExportOnDemand()
              }}
            >
              {busyDocx ? <SpinnerIcon /> : null}
              <span>
                {busyDocx ? t('chatCard.exportingDocx') : t('chatCard.exportAndDownloadDocx')}
              </span>
            </button>
          )}
          {activeFileName ? <span className="gaip-tr-muted">{activeFileName}</span> : null}
        </div>

        {previewContent ? (
          <button
            type="button"
            className="gaip-tr-btn gaip-tr-btn-sm"
            aria-expanded={previewOpen}
            onClick={() => setPreviewOpen((open) => !open)}
          >
            {previewOpen ? t('chatCard.previewHide') : t('chatCard.previewShow')}
          </button>
        ) : null}
      </div>

      {actionError ? (
        <div className="gaip-tr-banner gaip-tr-banner-danger">
          <span>{actionError}</span>
        </div>
      ) : null}

      {previewOpen && previewContent ? (
        <div className="gaip-tr-card-preview">{previewContent}</div>
      ) : null}
    </div>
  )
}
