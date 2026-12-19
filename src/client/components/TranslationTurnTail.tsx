import React, { useState } from 'react'
import { ClientApiError, exportDocxOnDemand, scoreTranslation, triggerDocxDownload } from '../api.ts'
import { formatLangPair } from '../format.ts'
import { useTranslator } from '../i18n.ts'
import {
  selectTranslationTurnItems,
  type TranslationTurnItem,
  type TurnTailOwnerLike,
} from '../turn-tail.ts'
import type { ClientContext } from '../types.ts'
import { SpinnerIcon } from './Skeletons.tsx'

export interface TranslationTurnTailProps extends TurnTailOwnerLike {
  ctx?: ClientContext
}

function DocxFileIcon(): React.ReactElement {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <path d="M12 18v-6" />
      <path d="M9 15l3 3 3-3" />
    </svg>
  )
}

function TranslationTurnTailRow({
  item,
  ctx,
}: {
  item: TranslationTurnItem
  ctx?: ClientContext
}): React.ReactElement {
  const { locale, t } = useTranslator(ctx)
  const [scoreBusy, setScoreBusy] = useState(false)
  const [score, setScore] = useState<number | null>(null)
  const [scoreError, setScoreError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [exportedDocx, setExportedDocx] = useState<{
    downloadId: string
    fileName: string
  } | null>(null)

  const { payload } = item
  const activeDownloadId = payload.downloadId || exportedDocx?.downloadId
  const activeFileName = payload.downloadFileName || exportedDocx?.fileName
  const displayLabel =
    activeFileName || payload.title || payload.sourceName || t('chatCard.title')
  const notesCount = Array.isArray(payload.notesToVerify)
    ? payload.notesToVerify.filter((n) => typeof n === 'string' && n.trim().length > 0).length
    : 0

  const supported = /^en(?:-|$)/i.test(payload.targetLang)
  const handleScore = async () => {
    if ((payload.sourceType === 'docx' || payload.sourceType === 'gdocs') && !payload.downloadId) {
      setScoreError(t('grammarly.unavailable'))
      return
    }
    setScoreBusy(true)
    setScoreError(null)
    setScore(null)
    try {
      const result = await scoreTranslation({ targetLang: payload.targetLang, ...(payload.sourceType === 'docx' || payload.sourceType === 'gdocs' ? { downloadId: payload.downloadId } : { text: payload.translatedText }) })
      setScore(result.score)
    } catch (err) {
      const code = err instanceof ClientApiError ? err.code : ''
      const keys: Record<string, string> = { NOT_CONNECTED: 'disconnected', UNSUPPORTED_LANGUAGE: 'unsupported', TEXT_TOO_SHORT: 'short', NO_SCORE: 'noScore', PROVIDER_ACCESS: 'access', DOCUMENT_UNAVAILABLE: 'unavailable', DOCUMENT_TOO_LARGE: 'tooLarge' }
      setScoreError(t(`grammarly.${keys[code] ?? 'error'}`))
    } finally { setScoreBusy(false) }
  }

  const handleDownload = async () => {
    if (!activeDownloadId) return
    setBusy(true)
    setError(null)
    try {
      await triggerDocxDownload(activeDownloadId, activeFileName)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.downloadFailed'))
    } finally {
      setBusy(false)
    }
  }

  const handleExportAndDownload = async () => {
    setBusy(true)
    setError(null)
    try {
      const exported = await exportDocxOnDemand({
        title: payload.title,
        contentMarkdown: payload.translatedMarkdown || payload.translatedText,
        targetLang: payload.targetLang,
        fileName: payload.downloadFileName,
      })
      setExportedDocx({
        downloadId: exported.downloadId,
        fileName: exported.fileName,
      })
      await triggerDocxDownload(exported.downloadId, exported.fileName)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.exportFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="gaip-tr-download-bar-item" data-gaip-tr-download-call={item.callId}>
      <div className="gaip-tr-download-bar-row">
        <div className="gaip-tr-download-bar-info">
          <span className="gaip-tr-download-bar-icon">
            <DocxFileIcon />
          </span>
          <div className="gaip-tr-download-bar-meta">
            <span className="gaip-tr-download-bar-filename" title={displayLabel}>
              {displayLabel}
            </span>
            <div className="gaip-tr-card-badges">
              <span className="gaip-tr-badge gaip-tr-badge-accent">
                {formatLangPair(payload.sourceLang || 'auto', payload.targetLang, locale)}
              </span>
              {payload.mode ? (
                <span className="gaip-tr-badge gaip-tr-badge-ok">{payload.mode}</span>
              ) : null}
              {notesCount > 0 ? (
                <span className="gaip-tr-badge gaip-tr-badge-warn">
                  {t('chatCard.notesToVerifyCount', { count: notesCount })}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="gaip-tr-download-bar-actions">
          <button type="button" className="gaip-tr-btn gaip-tr-btn-sm" disabled={scoreBusy || !supported} title={!supported ? t('grammarly.unsupported') : t('grammarly.intro')} onClick={() => { void handleScore() }}>
            {scoreBusy ? <SpinnerIcon /> : null}{scoreBusy ? t('grammarly.loading') : t('grammarly.score')}
          </button>
          {activeDownloadId ? (
            <button
              type="button"
              className="gaip-tr-btn gaip-tr-btn-primary gaip-tr-btn-sm"
              disabled={busy}
              onClick={() => {
                void handleDownload()
              }}
            >
              {busy ? <SpinnerIcon /> : null}
              <span>{busy ? t('chatCard.downloadingDocx') : t('chatCard.downloadDocx')}</span>
            </button>
          ) : (
            <button
              type="button"
              className="gaip-tr-btn gaip-tr-btn-primary gaip-tr-btn-sm"
              disabled={busy}
              onClick={() => {
                void handleExportAndDownload()
              }}
            >
              {busy ? <SpinnerIcon /> : null}
              <span>
                {busy ? t('chatCard.exportingDocx') : t('chatCard.exportAndDownloadDocx')}
              </span>
            </button>
          )}
        </div>
      </div>

      {!supported ? <p>{t('grammarly.unsupported')}</p> : null}
      {score !== null ? <p role="status">{t('grammarly.result', { score: Math.round(score * 100) })}</p> : null}
      {scoreError ? <div role="alert" className="gaip-tr-banner gaip-tr-banner-danger">{scoreError}</div> : null}
      {error ? (
        <div className="gaip-tr-banner gaip-tr-banner-danger">
          <span>{error}</span>
        </div>
      ) : null}
    </div>
  )
}

/**
 * Prominent `.docx` download / export bar rendered in `conversation.chat.turnTail`,
 * outside the collapsed Tool accordion so users can download translated Word files
 * with a single click right beneath the assistant reply.
 */
export function TranslationTurnTail(
  props: TranslationTurnTailProps,
): React.ReactElement | null {
  const items = selectTranslationTurnItems(props)
  if (items.length === 0) return null

  return (
    <div className="gaip-tr-download-bar" data-gaip-tr-turn-tail="ready">
      {items.map((item) => (
        <TranslationTurnTailRow key={item.callId} item={item} ctx={props.ctx} />
      ))}
    </div>
  )
}
