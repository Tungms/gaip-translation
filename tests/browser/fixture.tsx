import React from 'react'
import { createRoot } from 'react-dom/client'
import { TranslationDashboard } from '../../src/client/components/TranslationDashboard.tsx'
import { TranslationTurnTail } from '../../src/client/components/TranslationTurnTail.tsx'
import { TRANSLATION_CSS } from '../../src/client/styles.ts'
import { DocViewerModal } from '../../src/client/components/DocViewerModal.tsx'
import { createTranslator } from '../../src/client/i18n.ts'
import type { RuleDocument } from '../../src/types.ts'
const style = document.createElement('style'); style.textContent = TRANSLATION_CSS; document.head.appendChild(style)
const payload = { ok: true as const, sourceType: 'text' as const, sourceLang: 'vi', targetLang: 'en', targetLangName: 'English', hasRuleSet: false, appliedRuleDocs: [], translatedText: Array(35).fill('translation').join(' '), postCheck: { passed: true, appliedGlossaryCount: 0, matchedGlossaryTerms: [], issues: [] } }
const data = { items: [{ seq: 1, callId: 'fixture', toolName: 'translation_translate_text', payload }] }
const owner = { turn: { end: { seq: 2 }, data: { get: () => data } } }
const longHeading = 'Language and editorial standards for travel, tourism, and international communications'
const doc: RuleDocument = {
  id: 'long', title: 'Vietnamese to Traditional Chinese translation and editorial rules for international publications',
  fileName: 'long-guide.md', sourceLang: 'vi', targetLang: 'zh-Hant', role: 'rule', format: 'md', enabled: true,
  rawMarkdown: longHeading, sections: [{ id: 'section', heading: longHeading, level: 1, markdown: 'Text', chars: 4, tablesCount: 0, tableRowsCount: 0, kind: 'glossary' }],
  indexedTerms: [], detectedModes: [], totalChars: 4, sectionsCount: 1, tablesCount: 0, tableRowsCount: 0,
  updatedAt: '2026-12-19T00:00:00Z', updatedBy: 'tester',
}
function ViewerFixture() {
  const [open, setOpen] = React.useState(false)
  return <div className="gaip-tr-root"><button onClick={() => setOpen(true)}>Open reader</button>{open ? <DocViewerModal docId={doc.id} initialDoc={doc} locale="en" t={createTranslator('en')} onClose={() => setOpen(false)} /> : null}</div>
}
createRoot(document.getElementById('root')!).render(location.search ? <ViewerFixture /> : <main><TranslationDashboard initialDocs={[]} skipInitialFetch /><h2>Chat fixture</h2><TranslationTurnTail {...owner} /></main>)
