import React, { useEffect, useMemo, useState } from 'react'
import type {
  LanguageRuleSet,
  RuleAuditAction,
  RuleAuditEntry,
  TranslationResultPayload,
} from '../../types.ts'
import { exportDocx, runTestTranslate, triggerDocxDownload } from '../api.ts'
import { formatVnDateTime } from '../format.ts'
import type { TranslatorFn } from '../types.ts'
import { SpinnerIcon } from './Skeletons.tsx'

export interface TestAndAuditTabProps {
  languages: LanguageRuleSet[]
  selectedLangCode: string
  auditEntries: RuleAuditEntry[]
  auditLoading: boolean
  auditError: string | null
  t: TranslatorFn
  onRefreshAudit: () => Promise<void>
}

function getActionBadge(
  action: RuleAuditAction,
  t: TranslatorFn,
): { label: string; className: string } {
  switch (action) {
    case 'create':
      return { label: t('testBench.actionCreate'), className: 'gaip-tr-badge gaip-tr-badge-ok' }
    case 'update':
      return { label: t('testBench.actionUpdate'), className: 'gaip-tr-badge gaip-tr-badge-accent' }
    case 'delete':
      return { label: t('testBench.actionDelete'), className: 'gaip-tr-badge gaip-tr-badge-danger' }
    case 'import':
      return { label: t('testBench.actionImport'), className: 'gaip-tr-badge gaip-tr-badge-warn' }
  }
}

export function TestAndAuditTab({
  languages,
  selectedLangCode,
  auditEntries,
  auditLoading,
  auditError,
  t,
  onRefreshAudit,
}: TestAndAuditTabProps): React.ReactElement {
  const [targetLang, setTargetLang] = useState(
    selectedLangCode || languages[0]?.langCode || 'en',
  )
  const [contextId, setContextId] = useState('')
  const [sampleText, setSampleText] = useState('')
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<TranslationResultPayload | null>(null)
  const [testError, setTestError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  useEffect(() => {
    if (selectedLangCode && languages.some((l) => l.langCode === selectedLangCode)) {
      setTargetLang(selectedLangCode)
    } else if (!languages.some((l) => l.langCode === targetLang) && languages[0]) {
      setTargetLang(languages[0].langCode)
    }
  }, [selectedLangCode, languages])

  useEffect(() => {
    setContextId('')
  }, [targetLang])

  const selectedLanguageObj = useMemo(
    () => languages.find((l) => l.langCode === targetLang) ?? null,
    [languages, targetLang],
  )

  const handleRunTest = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!sampleText.trim()) return
    setRunning(true)
    setTestError(null)
    setExportError(null)
    try {
      const payload = await runTestTranslate({
        text: sampleText,
        targetLang,
        contextId: contextId || undefined,
      })
      setResult(payload)
    } catch (err) {
      setTestError(err instanceof Error ? err.message : t('errors.testFailed'))
    } finally {
      setRunning(false)
    }
  }

  const handleExportDocx = async () => {
    if (!result || !result.ok) return
    setExporting(true)
    setExportError(null)
    try {
      const exported = await exportDocx({
        title: result.title,
        contentMarkdown: result.translatedMarkdown || result.translatedText,
        targetLang: result.targetLang,
        fileName: result.downloadFileName,
      })
      await triggerDocxDownload(exported.downloadId, exported.fileName)
    } catch (err) {
      setExportError(err instanceof Error ? err.message : t('errors.exportFailed'))
    } finally {
      setExporting(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top half: Quick translation test bench */}
      <div className="gaip-tr-section">
        <div>
          <h2 className="gaip-tr-section-title">{t('testBench.title')}</h2>
          <p className="gaip-tr-section-desc">{t('testBench.subtitle')}</p>
        </div>

        <form onSubmit={(e) => { void handleRunTest(e) }} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
            <label className="gaip-tr-label">
              <span>{t('testBench.targetLanguage')}</span>
              <select
                className="gaip-tr-select"
                value={targetLang}
                onChange={(e) => setTargetLang(e.target.value)}
              >
                {languages.length === 0 ? (
                  <option value="en">English (en)</option>
                ) : (
                  languages.map((lang) => (
                    <option key={lang.langCode} value={lang.langCode}>
                      {`${lang.displayName} (${lang.langCode})`}
                    </option>
                  ))
                )}
              </select>
            </label>

            <label className="gaip-tr-label">
              <span>{t('testBench.contextProfile')}</span>
              <select
                className="gaip-tr-select"
                value={contextId}
                onChange={(e) => setContextId(e.target.value)}
              >
                <option value="">{t('testBench.defaultContext')}</option>
                {(selectedLanguageObj?.contexts ?? []).map((ctx) => (
                  <option key={ctx.id} value={ctx.id}>
                    {ctx.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="gaip-tr-label">
            <span>{t('testBench.inputLabel')}</span>
            <textarea
              className="gaip-tr-textarea"
              rows={4}
              value={sampleText}
              placeholder={t('testBench.inputPlaceholder')}
              onChange={(e) => setSampleText(e.target.value)}
            />
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="submit"
              className="gaip-tr-btn gaip-tr-btn-primary"
              disabled={running || !sampleText.trim()}
            >
              {running ? <SpinnerIcon /> : null}
              <span>{running ? t('testBench.runningTest') : t('testBench.runTest')}</span>
            </button>
          </div>
        </form>

        {testError ? (
          <div className="gaip-tr-banner gaip-tr-banner-danger">
            <span>{testError}</span>
          </div>
        ) : null}

        {result ? (
          result.ok ? (
            <div className="gaip-tr-card" style={{ marginTop: 4 }}>
              <div className="gaip-tr-card-header">
                <div className="gaip-tr-card-badges">
                  <strong>{t('testBench.resultTitle')}</strong>
                  <span className="gaip-tr-badge gaip-tr-badge-accent">
                    {`${result.targetLangName} (${result.targetLang})`}
                  </span>
                  {result.contextName ? (
                    <span className="gaip-tr-badge">{result.contextName}</span>
                  ) : null}
                  {!result.hasRuleSet ? (
                    <span className="gaip-tr-badge gaip-tr-badge-warn">
                      {t('chatCard.noRuleSetBadge')}
                    </span>
                  ) : null}
                  <span className="gaip-tr-badge gaip-tr-badge-ok">
                    {t('chatCard.glossaryApplied', { count: result.postCheck.appliedGlossaryCount })}
                  </span>
                </div>

                <button
                  type="button"
                  className="gaip-tr-btn gaip-tr-btn-primary gaip-tr-btn-sm"
                  disabled={exporting}
                  onClick={() => {
                    void handleExportDocx()
                  }}
                >
                  {exporting ? <SpinnerIcon /> : null}
                  <span>
                    {exporting ? t('chatCard.exportingDocx') : t('chatCard.exportAndDownloadDocx')}
                  </span>
                </button>
              </div>

              {exportError ? (
                <div className="gaip-tr-banner gaip-tr-banner-danger">
                  <span>{exportError}</span>
                </div>
              ) : null}

              <div
                className="gaip-tr-card-compliance"
                data-status={result.postCheck.passed ? 'ok' : 'warn'}
              >
                <strong>
                  {result.postCheck.passed
                    ? t('chatCard.compliancePassed')
                    : t('chatCard.complianceWarnings', { count: result.postCheck.issues.length })}
                </strong>
                {result.postCheck.matchedGlossaryTerms.length > 0 ? (
                  <div>
                    {`${t('testBench.matchedTermsLabel')}: ${result.postCheck.matchedGlossaryTerms.join(', ')}`}
                  </div>
                ) : null}
                {result.postCheck.issues.length > 0 ? (
                  <ul style={{ margin: '2px 0 0', paddingLeft: 18 }}>
                    {result.postCheck.issues.map((issue, idx) => (
                      <li key={`issue-${idx}`}>
                        {issue.kind === 'do_not_use'
                          ? `${t('chatCard.issueDoNotUse', { term: issue.term, count: issue.count })}${issue.replacement ? ` — ${t('chatCard.issueSuggestion', { replacement: issue.replacement })}` : ''}`
                          : t('chatCard.issueKeepOriginal', { term: issue.term })}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>

              <div className="gaip-tr-card-preview">{result.translatedText}</div>
            </div>
          ) : (
            <div className="gaip-tr-banner gaip-tr-banner-danger" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
              <strong>{result.error}</strong>
              {result.recoveryHint ? <span>{result.recoveryHint}</span> : null}
            </div>
          )
        ) : null}
      </div>

      {/* Bottom half: Audit Log */}
      <div className="gaip-tr-section">
        <div className="gaip-tr-section-header">
          <div>
            <h2 className="gaip-tr-section-title">{t('testBench.auditTitle')}</h2>
            <p className="gaip-tr-section-desc">{t('testBench.auditSubtitle')}</p>
          </div>
          <button
            type="button"
            className="gaip-tr-btn gaip-tr-btn-sm"
            disabled={auditLoading}
            onClick={() => {
              void onRefreshAudit()
            }}
          >
            {auditLoading ? <SpinnerIcon /> : null}
            <span>{t('actions.refresh')}</span>
          </button>
        </div>

        {auditError ? (
          <div className="gaip-tr-banner gaip-tr-banner-danger">
            <span>{auditError}</span>
          </div>
        ) : null}

        {auditLoading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }} data-gaip-tr-skeleton="audit-rows" aria-busy="true">
            <div className="gaip-tr-skeleton" style={{ height: 34, width: '100%' }} />
            <div className="gaip-tr-skeleton" style={{ height: 34, width: '100%' }} />
            <div className="gaip-tr-skeleton" style={{ height: 34, width: '100%' }} />
          </div>
        ) : auditEntries.length === 0 ? (
          <p className="gaip-tr-muted" style={{ margin: 0 }}>{t('testBench.auditEmpty')}</p>
        ) : (
          <div className="gaip-tr-table-wrap">
            <table className="gaip-tr-table">
              <thead>
                <tr>
                  <th>{t('testBench.auditColTime')}</th>
                  <th>{t('testBench.auditColAction')}</th>
                  <th>{t('testBench.auditColActor')}</th>
                  <th>{t('testBench.auditColScope')}</th>
                  <th>{t('testBench.auditColSummary')}</th>
                </tr>
              </thead>
              <tbody>
                {auditEntries.map((entry) => {
                  const badge = getActionBadge(entry.action, t)
                  return (
                    <tr key={entry.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{formatVnDateTime(entry.timestamp)}</td>
                      <td>
                        <span className={badge.className}>{badge.label}</span>
                      </td>
                      <td>{entry.actorEmail}</td>
                      <td>
                        <span className="gaip-tr-badge">
                          {entry.contextId ? `${entry.langCode} / ${entry.contextId}` : entry.langCode}
                        </span>
                      </td>
                      <td>{entry.summary}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
