import React, { useEffect, useState } from 'react'
import type { ContextProfile, LanguageRuleSet, TranslationExample } from '../../types.ts'
import { formatVnDateTime, generateClientId } from '../format.ts'
import type { TranslatorFn } from '../types.ts'
import { SpinnerIcon } from './Skeletons.tsx'

export interface LanguagesTabProps {
  languages: LanguageRuleSet[]
  selectedLangCode: string
  actorEmail: string
  saving: boolean
  t: TranslatorFn
  onSelectLang: (langCode: string) => void
  onOpenAddLanguage: () => void
  onSaveLanguage: (ruleSet: LanguageRuleSet) => Promise<void>
  onDeleteLanguage: (langCode: string) => Promise<void>
  onSaveContext: (langCode: string, profile: ContextProfile) => Promise<void>
  onDeleteContext: (langCode: string, contextId: string) => Promise<void>
}

interface ContextDraft {
  id: string
  name: string
  triggerKeywordsText: string
  extraStyleGuidelines: string[]
  extraFormattingRules: string[]
  existing?: ContextProfile
}

export function LanguagesTab({
  languages,
  selectedLangCode,
  actorEmail,
  saving,
  t,
  onSelectLang,
  onOpenAddLanguage,
  onSaveLanguage,
  onDeleteLanguage,
  onSaveContext,
  onDeleteContext,
}: LanguagesTabProps): React.ReactElement {
  const selectedLang = languages.find((l) => l.langCode === selectedLangCode) ?? languages[0] ?? null

  const [styleGuidelines, setStyleGuidelines] = useState<string[]>([])
  const [formattingRules, setFormattingRules] = useState<string[]>([])
  const [examples, setExamples] = useState<TranslationExample[]>([])
  const [dirty, setDirty] = useState(false)
  const [confirmDeleteLang, setConfirmDeleteLang] = useState(false)
  const [contextModal, setContextModal] = useState<ContextDraft | null>(null)
  const [contextFormError, setContextFormError] = useState<string | null>(null)
  const [confirmDeleteContextId, setConfirmDeleteContextId] = useState<string | null>(null)

  useEffect(() => {
    if (!selectedLang) {
      setStyleGuidelines([])
      setFormattingRules([])
      setExamples([])
      setDirty(false)
      return
    }
    setStyleGuidelines([...selectedLang.styleGuidelines])
    setFormattingRules([...selectedLang.formattingRules])
    setExamples(selectedLang.examples.map((ex) => ({ ...ex })))
    setDirty(false)
    setConfirmDeleteLang(false)
  }, [selectedLang?.langCode, selectedLang?.updatedAt])

  if (languages.length === 0 || !selectedLang) {
    return (
      <div className="gaip-tr-section">
        <p className="gaip-tr-muted" style={{ margin: 0 }}>{t('rules.noLanguages')}</p>
        <div>
          <button
            type="button"
            className="gaip-tr-btn gaip-tr-btn-primary"
            onClick={onOpenAddLanguage}
          >
            {t('rules.addLanguage')}
          </button>
        </div>
      </div>
    )
  }

  const handleToggleEnabled = async (lang: LanguageRuleSet, event: React.MouseEvent) => {
    event.stopPropagation()
    await onSaveLanguage({
      ...lang,
      enabled: !lang.enabled,
      updatedBy: actorEmail || lang.updatedBy,
      updatedAt: new Date().toISOString(),
    })
  }

  const handleSaveTier1 = async () => {
    const cleanStyles = styleGuidelines.map((s) => s.trim()).filter(Boolean)
    const cleanFormatting = formattingRules.map((s) => s.trim()).filter(Boolean)
    const cleanExamples = examples
      .map((ex) => ({
        ...ex,
        source: ex.source.trim(),
        target: ex.target.trim(),
        note: ex.note?.trim() || undefined,
      }))
      .filter((ex) => ex.source.length > 0 && ex.target.length > 0)

    await onSaveLanguage({
      ...selectedLang,
      styleGuidelines: cleanStyles,
      formattingRules: cleanFormatting,
      examples: cleanExamples,
      updatedBy: actorEmail || selectedLang.updatedBy,
      updatedAt: new Date().toISOString(),
    })
    setDirty(false)
  }

  const openNewContextModal = () => {
    setContextFormError(null)
    setContextModal({
      id: generateClientId('ctx'),
      name: '',
      triggerKeywordsText: '',
      extraStyleGuidelines: [''],
      extraFormattingRules: [],
    })
  }

  const openEditContextModal = (profile: ContextProfile) => {
    setContextFormError(null)
    setContextModal({
      id: profile.id,
      name: profile.name,
      triggerKeywordsText: profile.triggerKeywords.join(', '),
      extraStyleGuidelines: profile.extraStyleGuidelines.length > 0 ? [...profile.extraStyleGuidelines] : [''],
      extraFormattingRules: [...profile.extraFormattingRules],
      existing: profile,
    })
  }

  const handleSaveContextModal = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!contextModal) return
    const name = contextModal.name.trim()
    if (!name) {
      setContextFormError(t('errors.requiredFields'))
      return
    }
    const keywords = contextModal.triggerKeywordsText
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean)

    const profile: ContextProfile = {
      id: contextModal.id,
      name,
      triggerKeywords: keywords,
      extraStyleGuidelines: contextModal.extraStyleGuidelines.map((s) => s.trim()).filter(Boolean),
      extraFormattingRules: contextModal.extraFormattingRules.map((s) => s.trim()).filter(Boolean),
      glossaryOverrides: contextModal.existing?.glossaryOverrides ?? [],
      doNotUseOverrides: contextModal.existing?.doNotUseOverrides ?? [],
      examples: contextModal.existing?.examples ?? [],
      updatedBy: actorEmail || 'local-user',
      updatedAt: new Date().toISOString(),
    }

    await onSaveContext(selectedLang.langCode, profile)
    setContextModal(null)
  }

  return (
    <div className="gaip-tr-split">
      {/* Left column: Language list */}
      <div className="gaip-tr-section">
        <div className="gaip-tr-section-header">
          <h2 className="gaip-tr-section-title">{t('rules.languageList')}</h2>
          <button
            type="button"
            className="gaip-tr-btn gaip-tr-btn-sm"
            onClick={onOpenAddLanguage}
          >
            {t('rules.addLanguage')}
          </button>
        </div>

        <div className="gaip-tr-lang-list" role="listbox" aria-label={t('rules.languageList')}>
          {languages.map((lang) => {
            const isSelected = lang.langCode === selectedLang.langCode
            return (
              <div
                key={lang.langCode}
                role="option"
                aria-selected={isSelected}
                tabIndex={0}
                className="gaip-tr-lang-item"
                data-selected={isSelected}
                onClick={() => onSelectLang(lang.langCode)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSelectLang(lang.langCode)
                  }
                }}
              >
                <div className="gaip-tr-lang-item-top">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                    <span className="gaip-tr-badge gaip-tr-badge-accent">{lang.langCode}</span>
                    <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {lang.displayName}
                    </strong>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={lang.enabled}
                    aria-label={lang.enabled ? t('rules.enabled') : t('rules.disabled')}
                    className="gaip-tr-switch"
                    data-checked={lang.enabled}
                    disabled={saving}
                    onClick={(e) => {
                      void handleToggleEnabled(lang, e)
                    }}
                  >
                    <span className="gaip-tr-switch-thumb" />
                  </button>
                </div>
                <div className="gaip-tr-lang-meta">
                  <span>{t('rules.glossaryCount', { count: lang.glossary.length })}</span>
                  <span>·</span>
                  <span>{t('rules.contextCount', { count: lang.contexts.length })}</span>
                  <span>·</span>
                  <span>{lang.enabled ? t('rules.enabled') : t('rules.disabled')}</span>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Right column: Tier 1 + Tier 2 */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
        {/* Tier 1 */}
        <div className="gaip-tr-section">
          <div className="gaip-tr-section-header">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h2 className="gaip-tr-section-title">{t('rules.tier1Title')}</h2>
                <span className="gaip-tr-badge gaip-tr-badge-accent">
                  {selectedLang.displayName} ({selectedLang.langCode})
                </span>
                {dirty ? (
                  <span className="gaip-tr-badge gaip-tr-badge-warn">{t('rules.unsavedChanges')}</span>
                ) : null}
              </div>
              <p className="gaip-tr-section-desc">{t('rules.tier1Desc')}</p>
              <p className="gaip-tr-muted" style={{ margin: '4px 0 0' }}>
                {t('rules.updatedTrail', {
                  email: selectedLang.updatedBy,
                  time: formatVnDateTime(selectedLang.updatedAt),
                })}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {confirmDeleteLang ? (
                <>
                  <button
                    type="button"
                    className="gaip-tr-btn gaip-tr-btn-danger gaip-tr-btn-sm"
                    disabled={saving}
                    onClick={() => {
                      void onDeleteLanguage(selectedLang.langCode)
                      setConfirmDeleteLang(false)
                    }}
                  >
                    {t('actions.confirm')}
                  </button>
                  <button
                    type="button"
                    className="gaip-tr-btn gaip-tr-btn-sm"
                    onClick={() => setConfirmDeleteLang(false)}
                  >
                    {t('actions.cancel')}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="gaip-tr-btn gaip-tr-btn-danger gaip-tr-btn-sm"
                  disabled={saving}
                  onClick={() => setConfirmDeleteLang(true)}
                >
                  {t('rules.deleteLanguage')}
                </button>
              )}
              <button
                type="button"
                className="gaip-tr-btn gaip-tr-btn-primary"
                disabled={saving}
                onClick={() => {
                  void handleSaveTier1()
                }}
              >
                {saving ? <SpinnerIcon /> : null}
                <span>{saving ? t('actions.saving') : t('actions.save')}</span>
              </button>
            </div>
          </div>

          {confirmDeleteLang ? (
            <div className="gaip-tr-banner gaip-tr-banner-danger">
              <span>
                {t('rules.confirmDeleteLanguage', {
                  name: selectedLang.displayName,
                  code: selectedLang.langCode,
                })}
              </span>
            </div>
          ) : null}

          {/* Style guidelines */}
          <div className="gaip-tr-list-stack">
            <div className="gaip-tr-section-header" style={{ alignItems: 'center' }}>
              <strong style={{ fontSize: 13 }}>{t('rules.styleGuidelines')}</strong>
              <button
                type="button"
                className="gaip-tr-btn gaip-tr-btn-sm"
                onClick={() => {
                  setStyleGuidelines((prev) => [...prev, ''])
                  setDirty(true)
                }}
              >
                {t('rules.addStyle')}
              </button>
            </div>
            {styleGuidelines.length === 0 ? (
              <span className="gaip-tr-muted">{t('rules.emptyListHint')}</span>
            ) : (
              styleGuidelines.map((item, idx) => (
                <div key={`style-${idx}`} className="gaip-tr-inline-row">
                  <input
                    type="text"
                    className="gaip-tr-input"
                    value={item}
                    placeholder={t('rules.stylePlaceholder')}
                    onChange={(e) => {
                      const next = [...styleGuidelines]
                      next[idx] = e.target.value
                      setStyleGuidelines(next)
                      setDirty(true)
                    }}
                  />
                  <button
                    type="button"
                    className="gaip-tr-btn gaip-tr-btn-sm"
                    onClick={() => {
                      setStyleGuidelines((prev) => prev.filter((_, i) => i !== idx))
                      setDirty(true)
                    }}
                  >
                    {t('actions.delete')}
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Formatting rules */}
          <div className="gaip-tr-list-stack">
            <div className="gaip-tr-section-header" style={{ alignItems: 'center' }}>
              <strong style={{ fontSize: 13 }}>{t('rules.formattingRules')}</strong>
              <button
                type="button"
                className="gaip-tr-btn gaip-tr-btn-sm"
                onClick={() => {
                  setFormattingRules((prev) => [...prev, ''])
                  setDirty(true)
                }}
              >
                {t('rules.addFormatting')}
              </button>
            </div>
            {formattingRules.length === 0 ? (
              <span className="gaip-tr-muted">{t('rules.emptyListHint')}</span>
            ) : (
              formattingRules.map((item, idx) => (
                <div key={`fmt-${idx}`} className="gaip-tr-inline-row">
                  <input
                    type="text"
                    className="gaip-tr-input"
                    value={item}
                    placeholder={t('rules.formattingPlaceholder')}
                    onChange={(e) => {
                      const next = [...formattingRules]
                      next[idx] = e.target.value
                      setFormattingRules(next)
                      setDirty(true)
                    }}
                  />
                  <button
                    type="button"
                    className="gaip-tr-btn gaip-tr-btn-sm"
                    onClick={() => {
                      setFormattingRules((prev) => prev.filter((_, i) => i !== idx))
                      setDirty(true)
                    }}
                  >
                    {t('actions.delete')}
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Sample translations */}
          <div className="gaip-tr-list-stack">
            <div className="gaip-tr-section-header" style={{ alignItems: 'center' }}>
              <strong style={{ fontSize: 13 }}>{t('rules.examples')}</strong>
              <button
                type="button"
                className="gaip-tr-btn gaip-tr-btn-sm"
                onClick={() => {
                  setExamples((prev) => [
                    ...prev,
                    { id: generateClientId('ex'), source: '', target: '', note: '' },
                  ])
                  setDirty(true)
                }}
              >
                {t('rules.addExample')}
              </button>
            </div>
            {examples.length === 0 ? (
              <span className="gaip-tr-muted">{t('rules.emptyListHint')}</span>
            ) : (
              examples.map((ex, idx) => (
                <div key={ex.id || `ex-${idx}`} className="gaip-tr-example-row">
                  <input
                    type="text"
                    className="gaip-tr-input"
                    value={ex.source}
                    placeholder={t('rules.exampleSource')}
                    onChange={(e) => {
                      const next = [...examples]
                      next[idx] = { ...ex, source: e.target.value }
                      setExamples(next)
                      setDirty(true)
                    }}
                  />
                  <input
                    type="text"
                    className="gaip-tr-input"
                    value={ex.target}
                    placeholder={t('rules.exampleTarget')}
                    onChange={(e) => {
                      const next = [...examples]
                      next[idx] = { ...ex, target: e.target.value }
                      setExamples(next)
                      setDirty(true)
                    }}
                  />
                  <input
                    type="text"
                    className="gaip-tr-input"
                    value={ex.note ?? ''}
                    placeholder={t('rules.exampleNote')}
                    onChange={(e) => {
                      const next = [...examples]
                      next[idx] = { ...ex, note: e.target.value }
                      setExamples(next)
                      setDirty(true)
                    }}
                  />
                  <button
                    type="button"
                    className="gaip-tr-btn gaip-tr-btn-sm"
                    onClick={() => {
                      setExamples((prev) => prev.filter((_, i) => i !== idx))
                      setDirty(true)
                    }}
                  >
                    {t('actions.delete')}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Tier 2: Context Profiles */}
        <div className="gaip-tr-section">
          <div className="gaip-tr-section-header">
            <div>
              <h2 className="gaip-tr-section-title">{t('rules.tier2Title')}</h2>
              <p className="gaip-tr-section-desc">{t('rules.tier2Desc')}</p>
            </div>
            <button
              type="button"
              className="gaip-tr-btn gaip-tr-btn-sm"
              onClick={openNewContextModal}
            >
              {t('rules.addContext')}
            </button>
          </div>

          {selectedLang.contexts.length === 0 ? (
            <p className="gaip-tr-muted" style={{ margin: 0 }}>{t('rules.noContexts')}</p>
          ) : (
            <div className="gaip-tr-context-grid">
              {selectedLang.contexts.map((profile) => (
                <div key={profile.id} className="gaip-tr-context-card">
                  <div className="gaip-tr-section-header" style={{ alignItems: 'center' }}>
                    <strong>{profile.name}</strong>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="gaip-tr-btn gaip-tr-btn-sm"
                        onClick={() => openEditContextModal(profile)}
                      >
                        {t('actions.edit')}
                      </button>
                      {confirmDeleteContextId === profile.id ? (
                        <button
                          type="button"
                          className="gaip-tr-btn gaip-tr-btn-danger gaip-tr-btn-sm"
                          disabled={saving}
                          onClick={() => {
                            void onDeleteContext(selectedLang.langCode, profile.id)
                            setConfirmDeleteContextId(null)
                          }}
                        >
                          {t('actions.confirm')}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="gaip-tr-btn gaip-tr-btn-danger gaip-tr-btn-sm"
                          onClick={() => setConfirmDeleteContextId(profile.id)}
                        >
                          {t('actions.delete')}
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="gaip-tr-muted" style={{ margin: 0 }}>
                    {t('rules.tier2InheritNote', { lang: selectedLang.displayName })}
                  </p>

                  {profile.triggerKeywords.length > 0 ? (
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      {profile.triggerKeywords.map((kw) => (
                        <span key={kw} className="gaip-tr-badge">{kw}</span>
                      ))}
                    </div>
                  ) : null}

                  <div className="gaip-tr-lang-meta">
                    <span>{t('rules.glossaryCount', { count: profile.glossaryOverrides.length })}</span>
                    <span>·</span>
                    <span>
                      {t('rules.updatedTrail', {
                        email: profile.updatedBy,
                        time: formatVnDateTime(profile.updatedAt),
                      })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Add/Edit Context Modal */}
      {contextModal ? (
        <div
          className="gaip-tr-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={contextModal.existing ? t('rules.editContext') : t('rules.addContext')}
        >
          <form className="gaip-tr-modal" onSubmit={(e) => { void handleSaveContextModal(e) }}>
            <div className="gaip-tr-modal-header">
              <h3 className="gaip-tr-modal-title">
                {contextModal.existing ? t('rules.editContext') : t('rules.addContext')}
              </h3>
              <button
                type="button"
                className="gaip-tr-btn gaip-tr-btn-ghost gaip-tr-btn-sm"
                onClick={() => setContextModal(null)}
              >
                {t('actions.close')}
              </button>
            </div>

            <div className="gaip-tr-banner gaip-tr-banner-info">
              <span>{t('rules.tier2InheritNote', { lang: selectedLang.displayName })}</span>
            </div>

            {contextFormError ? (
              <div className="gaip-tr-banner gaip-tr-banner-danger">
                <span>{contextFormError}</span>
              </div>
            ) : null}

            <label className="gaip-tr-label">
              <span>{t('rules.contextName')}</span>
              <input
                type="text"
                className="gaip-tr-input"
                value={contextModal.name}
                placeholder={t('rules.contextNamePlaceholder')}
                onChange={(e) => setContextModal({ ...contextModal, name: e.target.value })}
                required
              />
            </label>

            <label className="gaip-tr-label">
              <span>{t('rules.triggerKeywords')}</span>
              <input
                type="text"
                className="gaip-tr-input"
                value={contextModal.triggerKeywordsText}
                placeholder={t('rules.triggerKeywordsHint')}
                onChange={(e) =>
                  setContextModal({ ...contextModal, triggerKeywordsText: e.target.value })
                }
              />
            </label>

            <div className="gaip-tr-list-stack">
              <div className="gaip-tr-section-header" style={{ alignItems: 'center' }}>
                <strong style={{ fontSize: 12.5 }}>{t('rules.extraStyleGuidelines')}</strong>
                <button
                  type="button"
                  className="gaip-tr-btn gaip-tr-btn-sm"
                  onClick={() =>
                    setContextModal({
                      ...contextModal,
                      extraStyleGuidelines: [...contextModal.extraStyleGuidelines, ''],
                    })
                  }
                >
                  {t('rules.addStyle')}
                </button>
              </div>
              {contextModal.extraStyleGuidelines.map((line, idx) => (
                <div key={`ctx-style-${idx}`} className="gaip-tr-inline-row">
                  <input
                    type="text"
                    className="gaip-tr-input"
                    value={line}
                    placeholder={t('rules.stylePlaceholder')}
                    onChange={(e) => {
                      const next = [...contextModal.extraStyleGuidelines]
                      next[idx] = e.target.value
                      setContextModal({ ...contextModal, extraStyleGuidelines: next })
                    }}
                  />
                  <button
                    type="button"
                    className="gaip-tr-btn gaip-tr-btn-sm"
                    onClick={() =>
                      setContextModal({
                        ...contextModal,
                        extraStyleGuidelines: contextModal.extraStyleGuidelines.filter(
                          (_, i) => i !== idx,
                        ),
                      })
                    }
                  >
                    {t('actions.delete')}
                  </button>
                </div>
              ))}
            </div>

            <div className="gaip-tr-list-stack">
              <div className="gaip-tr-section-header" style={{ alignItems: 'center' }}>
                <strong style={{ fontSize: 12.5 }}>{t('rules.extraFormattingRules')}</strong>
                <button
                  type="button"
                  className="gaip-tr-btn gaip-tr-btn-sm"
                  onClick={() =>
                    setContextModal({
                      ...contextModal,
                      extraFormattingRules: [...contextModal.extraFormattingRules, ''],
                    })
                  }
                >
                  {t('rules.addFormatting')}
                </button>
              </div>
              {contextModal.extraFormattingRules.map((line, idx) => (
                <div key={`ctx-fmt-${idx}`} className="gaip-tr-inline-row">
                  <input
                    type="text"
                    className="gaip-tr-input"
                    value={line}
                    placeholder={t('rules.formattingPlaceholder')}
                    onChange={(e) => {
                      const next = [...contextModal.extraFormattingRules]
                      next[idx] = e.target.value
                      setContextModal({ ...contextModal, extraFormattingRules: next })
                    }}
                  />
                  <button
                    type="button"
                    className="gaip-tr-btn gaip-tr-btn-sm"
                    onClick={() =>
                      setContextModal({
                        ...contextModal,
                        extraFormattingRules: contextModal.extraFormattingRules.filter(
                          (_, i) => i !== idx,
                        ),
                      })
                    }
                  >
                    {t('actions.delete')}
                  </button>
                </div>
              ))}
            </div>

            <div className="gaip-tr-modal-footer">
              <button
                type="button"
                className="gaip-tr-btn"
                onClick={() => setContextModal(null)}
              >
                {t('actions.cancel')}
              </button>
              <button
                type="submit"
                className="gaip-tr-btn gaip-tr-btn-primary"
                disabled={saving}
              >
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
