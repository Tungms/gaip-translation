import React, { useCallback, useEffect, useState } from 'react'
import type {
  ContextProfile,
  LanguageRuleSet,
  RuleAuditEntry,
  RuleStoreBackendKind,
} from '../../types.ts'
import { PANEL_ID } from '../../types.ts'
import {
  deleteContextProfile,
  deleteLanguageRuleSet,
  fetchAuditLog,
  fetchRules,
  saveContextProfile,
  saveLanguageRuleSet,
} from '../api.ts'
import { useTranslator } from '../i18n.ts'
import type { ClientContext, DashboardTabId } from '../types.ts'
import { GlossaryTab } from './GlossaryTab.tsx'
import { LanguagesTab } from './LanguagesTab.tsx'
import {
  GlossaryTabSkeleton,
  LanguagesTabSkeleton,
  SpinnerIcon,
  TestAndAuditTabSkeleton,
} from './Skeletons.tsx'
import { TestAndAuditTab } from './TestAndAuditTab.tsx'

export interface TranslationDashboardProps {
  ctx?: ClientContext
  initialTab?: DashboardTabId
  initialLanguages?: LanguageRuleSet[]
  initialBackend?: RuleStoreBackendKind
  initialActorEmail?: string
  skipInitialFetch?: boolean
}

export function TranslationDashboard({
  ctx,
  initialTab = 'languages',
  initialLanguages,
  initialBackend = 'local',
  initialActorEmail = 'local-user',
  skipInitialFetch = false,
}: TranslationDashboardProps): React.ReactElement {
  const { t } = useTranslator(ctx)
  const [activeTab, setActiveTab] = useState<DashboardTabId>(initialTab)
  const [languages, setLanguages] = useState<LanguageRuleSet[]>(initialLanguages ?? [])
  const [backend, setBackend] = useState<RuleStoreBackendKind>(initialBackend)
  const [actorEmail, setActorEmail] = useState<string>(initialActorEmail)
  const [selectedLangCode, setSelectedLangCode] = useState<string>(
    initialLanguages?.[0]?.langCode ?? '',
  )
  const [loading, setLoading] = useState(!skipInitialFetch && !initialLanguages)
  const [saving, setSaving] = useState(false)
  const [banner, setBanner] = useState<{ kind: 'ok' | 'danger'; text: string } | null>(null)

  // Audit log state
  const [auditEntries, setAuditEntries] = useState<RuleAuditEntry[]>([])
  const [auditLoading, setAuditLoading] = useState(false)
  const [auditError, setAuditError] = useState<string | null>(null)

  // Add Language modal state
  const [addLangOpen, setAddLangOpen] = useState(false)
  const [newLangCode, setNewLangCode] = useState('')
  const [newLangName, setNewLangName] = useState('')
  const [newLangEnabled, setNewLangEnabled] = useState(true)
  const [addLangError, setAddLangError] = useState<string | null>(null)

  const loadRules = useCallback(async () => {
    setLoading(true)
    setBanner(null)
    try {
      const data = await fetchRules()
      setLanguages(data.languages)
      setBackend(data.backend)
      setActorEmail(data.actorEmail || 'local-user')
      setSelectedLangCode((prev) =>
        prev && data.languages.some((l) => l.langCode === prev)
          ? prev
          : (data.languages[0]?.langCode ?? ''),
      )
    } catch (err) {
      setBanner({
        kind: 'danger',
        text: err instanceof Error ? err.message : t('errors.loadFailed'),
      })
    } finally {
      setLoading(false)
    }
  }, [t])

  const loadAudit = useCallback(async () => {
    setAuditLoading(true)
    setAuditError(null)
    try {
      const data = await fetchAuditLog(50)
      setAuditEntries(data.entries)
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : t('errors.auditFailed'))
    } finally {
      setAuditLoading(false)
    }
  }, [t])

  useEffect(() => {
    if (!skipInitialFetch) {
      void loadRules()
    }
  }, [skipInitialFetch, loadRules])

  useEffect(() => {
    if (activeTab === 'testAndAudit' && !skipInitialFetch) {
      void loadAudit()
    }
  }, [activeTab, skipInitialFetch, loadAudit])

  const handleSaveLanguage = async (ruleSet: LanguageRuleSet) => {
    setSaving(true)
    setBanner(null)
    try {
      const res = await saveLanguageRuleSet(ruleSet)
      setLanguages(res.languages)
      setBanner({ kind: 'ok', text: t('status.saved') })
    } catch (err) {
      setBanner({
        kind: 'danger',
        text: err instanceof Error ? err.message : t('errors.saveFailed'),
      })
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteLanguage = async (langCode: string) => {
    setSaving(true)
    setBanner(null)
    try {
      const res = await deleteLanguageRuleSet(langCode)
      setLanguages(res.languages)
      setSelectedLangCode(res.languages[0]?.langCode ?? '')
      setBanner({ kind: 'ok', text: t('status.deleted') })
    } catch (err) {
      setBanner({
        kind: 'danger',
        text: err instanceof Error ? err.message : t('errors.deleteFailed'),
      })
    } finally {
      setSaving(false)
    }
  }

  const handleSaveContext = async (langCode: string, profile: ContextProfile) => {
    setSaving(true)
    setBanner(null)
    try {
      const res = await saveContextProfile(langCode, profile)
      setLanguages(res.languages)
      setBanner({ kind: 'ok', text: t('status.saved') })
    } catch (err) {
      setBanner({
        kind: 'danger',
        text: err instanceof Error ? err.message : t('errors.saveFailed'),
      })
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteContext = async (langCode: string, contextId: string) => {
    setSaving(true)
    setBanner(null)
    try {
      const res = await deleteContextProfile(langCode, contextId)
      setLanguages(res.languages)
      setBanner({ kind: 'ok', text: t('status.deleted') })
    } catch (err) {
      setBanner({
        kind: 'danger',
        text: err instanceof Error ? err.message : t('errors.deleteFailed'),
      })
    } finally {
      setSaving(false)
    }
  }

  const handleCreateLanguage = async (event: React.FormEvent) => {
    event.preventDefault()
    const code = newLangCode.trim().toLowerCase()
    const displayName = newLangName.trim()
    if (!code || code.length < 2 || !displayName) {
      setAddLangError(t('errors.requiredFields'))
      return
    }
    if (languages.some((l) => l.langCode.toLowerCase() === code)) {
      setAddLangError(t('errors.duplicateLangCode'))
      return
    }

    const ruleSet: LanguageRuleSet = {
      langCode: code,
      displayName,
      enabled: newLangEnabled,
      styleGuidelines: [],
      formattingRules: [],
      doNotUse: [],
      glossary: [],
      examples: [],
      contexts: [],
      updatedBy: actorEmail || 'local-user',
      updatedAt: new Date().toISOString(),
    }

    await handleSaveLanguage(ruleSet)
    setSelectedLangCode(code)
    setAddLangOpen(false)
    setNewLangCode('')
    setNewLangName('')
    setNewLangEnabled(true)
    setAddLangError(null)
  }

  const tabs: Array<{ id: DashboardTabId; label: string }> = [
    { id: 'languages', label: t('tabs.languages') },
    { id: 'glossary', label: t('tabs.glossary') },
    { id: 'testAndAudit', label: t('tabs.testAndAudit') },
  ]

  return (
    <div className="gaip-tr-root" data-panel-id={PANEL_ID} data-gaip-tr-dashboard="root">
      <div className="gaip-tr-container">
        {/* Header */}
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
                void loadRules()
                if (activeTab === 'testAndAudit') {
                  void loadAudit()
                }
              }}
            >
              {loading ? <SpinnerIcon /> : null}
              <span>{t('actions.refresh')}</span>
            </button>
            <button
              type="button"
              className="gaip-tr-btn gaip-tr-btn-primary gaip-tr-btn-sm"
              onClick={() => {
                setAddLangError(null)
                setAddLangOpen(true)
              }}
            >
              {t('rules.addLanguage')}
            </button>
          </div>
        </header>

        {/* Feedback Banner */}
        {banner ? (
          <div
            className={`gaip-tr-banner ${banner.kind === 'ok' ? 'gaip-tr-banner-ok' : 'gaip-tr-banner-danger'}`}
            role="status"
          >
            <span>{banner.text}</span>
            <button
              type="button"
              className="gaip-tr-btn gaip-tr-btn-ghost gaip-tr-btn-sm"
              onClick={() => setBanner(null)}
            >
              {t('actions.close')}
            </button>
          </div>
        ) : null}

        {/* 3-Tab Navigation */}
        <nav className="gaip-tr-tabs" role="tablist" aria-label={t('header.title')}>
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              className="gaip-tr-tab"
              aria-selected={activeTab === tab.id}
              data-active={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {/* Active Tab Content with unified skeletons */}
        <div key={activeTab} className="gaip-tr-panel-anim" role="tabpanel">
          {loading ? (
            activeTab === 'languages' ? (
              <LanguagesTabSkeleton />
            ) : activeTab === 'glossary' ? (
              <GlossaryTabSkeleton />
            ) : (
              <TestAndAuditTabSkeleton />
            )
          ) : activeTab === 'languages' ? (
            <LanguagesTab
              languages={languages}
              selectedLangCode={selectedLangCode}
              actorEmail={actorEmail}
              saving={saving}
              t={t}
              onSelectLang={setSelectedLangCode}
              onOpenAddLanguage={() => {
                setAddLangError(null)
                setAddLangOpen(true)
              }}
              onSaveLanguage={handleSaveLanguage}
              onDeleteLanguage={handleDeleteLanguage}
              onSaveContext={handleSaveContext}
              onDeleteContext={handleDeleteContext}
            />
          ) : activeTab === 'glossary' ? (
            <GlossaryTab
              languages={languages}
              selectedLangCode={selectedLangCode}
              actorEmail={actorEmail}
              saving={saving}
              t={t}
              onSelectLang={setSelectedLangCode}
              onSaveLanguage={handleSaveLanguage}
              onSaveContext={handleSaveContext}
              onLanguagesUpdated={(nextLanguages, notice) => {
                setLanguages(nextLanguages)
                setBanner({ kind: 'ok', text: notice })
              }}
            />
          ) : (
            <TestAndAuditTab
              languages={languages}
              selectedLangCode={selectedLangCode}
              auditEntries={auditEntries}
              auditLoading={auditLoading}
              auditError={auditError}
              t={t}
              onRefreshAudit={loadAudit}
            />
          )}
        </div>
      </div>

      {/* Add Language Modal */}
      {addLangOpen ? (
        <div className="gaip-tr-modal-backdrop" role="dialog" aria-modal="true" aria-label={t('rules.addLanguageTitle')}>
          <form className="gaip-tr-modal" onSubmit={(e) => { void handleCreateLanguage(e) }}>
            <div className="gaip-tr-modal-header">
              <h3 className="gaip-tr-modal-title">{t('rules.addLanguageTitle')}</h3>
              <button
                type="button"
                className="gaip-tr-btn gaip-tr-btn-ghost gaip-tr-btn-sm"
                onClick={() => setAddLangOpen(false)}
              >
                {t('actions.close')}
              </button>
            </div>

            {addLangError ? (
              <div className="gaip-tr-banner gaip-tr-banner-danger">
                <span>{addLangError}</span>
              </div>
            ) : null}

            <label className="gaip-tr-label">
              <span>{t('rules.langCode')}</span>
              <input
                type="text"
                className="gaip-tr-input"
                value={newLangCode}
                placeholder={t('rules.langCodePlaceholder')}
                onChange={(e) => setNewLangCode(e.target.value)}
                required
              />
            </label>

            <label className="gaip-tr-label">
              <span>{t('rules.displayName')}</span>
              <input
                type="text"
                className="gaip-tr-input"
                value={newLangName}
                placeholder={t('rules.displayNamePlaceholder')}
                onChange={(e) => setNewLangName(e.target.value)}
                required
              />
            </label>

            <label className="gaip-tr-checkbox">
              <input
                type="checkbox"
                checked={newLangEnabled}
                onChange={(e) => setNewLangEnabled(e.target.checked)}
              />
              <span>{t('rules.enabled')}</span>
            </label>

            <div className="gaip-tr-modal-footer">
              <button type="button" className="gaip-tr-btn" onClick={() => setAddLangOpen(false)}>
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
    </div>
  )
}
