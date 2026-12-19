import React from 'react'
import { createRoot } from 'react-dom/client'
import { TranslationDashboard } from '../../src/client/components/TranslationDashboard.tsx'
import { TranslationTurnTail } from '../../src/client/components/TranslationTurnTail.tsx'
import { TRANSLATION_CSS } from '../../src/client/styles.ts'
const style = document.createElement('style'); style.textContent = TRANSLATION_CSS; document.head.appendChild(style)
const payload = { ok: true as const, sourceType: 'text' as const, sourceLang: 'vi', targetLang: 'en', targetLangName: 'English', hasRuleSet: false, appliedRuleDocs: [], translatedText: Array(35).fill('translation').join(' '), postCheck: { passed: true, appliedGlossaryCount: 0, matchedGlossaryTerms: [], issues: [] } }
const data = { items: [{ seq: 1, callId: 'fixture', toolName: 'translation_translate_text', payload }] }
const owner = { turn: { end: { seq: 2 }, data: { get: () => data } } }
createRoot(document.getElementById('root')!).render(<main><TranslationDashboard initialDocs={[]} skipInitialFetch /><h2>Chat fixture</h2><TranslationTurnTail {...owner} /></main>)
