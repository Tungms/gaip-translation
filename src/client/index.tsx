import React from 'react'
import { PANEL_ID, TOOL_NAMES } from '../types.ts'
import { TranslationDashboard } from './components/TranslationDashboard.tsx'
import { TranslationToolCard } from './components/TranslationToolCard.tsx'
import {
  TranslationTurnTail,
  type TranslationTurnTailProps,
} from './components/TranslationTurnTail.tsx'
import { createTranslator, detectLocale, registerPluginLocales } from './i18n.ts'
import { mountTranslationStyles } from './styles.ts'
import {
  createTranslationTurnDefinition,
  selectTranslationTurnItems,
  TRANSLATION_TURN_DATA_KEY,
  TRANSLATION_TURN_TAIL_ID,
} from './turn-tail.ts'
import type { ClientContext, ClientUiConversationService, ToolCardProps } from './types.ts'

export const inject = ['slots', 'layout', 'locale', 'uiConversation'] as const

export const CHAT_TOOLVIEW_KEYS = [
  TOOL_NAMES.TRANSLATE_TEXT,
  TOOL_NAMES.TRANSLATE_URL,
  TOOL_NAMES.TRANSLATE_DOCX,
  TOOL_NAMES.EXPORT_DOCX,
  TOOL_NAMES.IMPORT_RULE,
  TOOL_NAMES.MANAGE_RULES,
] as const

export {
  API_BASE,
  ClientApiError,
  deleteRuleDoc,
  exportDocxOnDemand,
  fetchRuleDocDetail,
  fetchRuleDocs,
  fileToBase64,
  toggleRuleDoc,
  triggerDocxDownload,
  updateRuleDoc,
  uploadRuleDoc,
} from './api.ts'
export {
  extractBlockFallbackText,
  extractRuleToolPayload,
  extractTranslationPayload,
  formatBytes,
  formatDateTimeVi,
  formatDateVi,
  formatLangPair,
  getLangFullName,
  getLangShortName,
  guessLangPairFromFileName,
  SOURCE_LANG_OPTIONS,
  TARGET_LANG_OPTIONS,
  type RuleToolCardPayload,
} from './format.ts'
export {
  createTranslator,
  detectLocale,
  EN_DICT,
  LOCALE_NAMESPACE,
  registerPluginLocales,
  useTranslator,
  VI_DICT,
} from './i18n.ts'
export { mountTranslationStyles, STYLE_ELEMENT_ID, TRANSLATION_CSS } from './styles.ts'
export { DocViewerModal } from './components/DocViewerModal.tsx'
export { TranslationDashboard } from './components/TranslationDashboard.tsx'
export { TranslationToolCard } from './components/TranslationToolCard.tsx'
export { TranslationTurnTail } from './components/TranslationTurnTail.tsx'
export {
  createTranslationTurnDefinition,
  selectTranslationTurnItems,
  TRANSLATION_TURN_DATA_KEY,
  TRANSLATION_TURN_TAIL_ID,
} from './turn-tail.ts'

export function TranslationNavIcon({
  size = 18,
  active = false,
}: {
  size?: number
  active?: boolean
}): React.ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? 2.1 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 8l6 6" />
      <path d="M4 14l6-6 2-3" />
      <path d="M2 5h12" />
      <path d="M7 2h1" />
      <path d="M22 22l-5-10-5 10" />
      <path d="M14 18h6" />
    </svg>
  )
}

function registerIntoSlot(
  ctx: ClientContext,
  slotName: string,
  fn: () => (() => void) | Generator<() => void, void, unknown>,
): void {
  if (typeof ctx.slots.inject === 'function') {
    ctx.slots.inject(slotName, fn)
    return
  }
  const result = fn()
  if (typeof result === 'function') {
    if (typeof ctx.effect === 'function') {
      ctx.effect(() => result, `gaip-translation:${slotName}`)
    }
    return
  }
  if (result && typeof result[Symbol.iterator] === 'function') {
    const disposers: Array<() => void> = []
    for (const d of result) {
      if (typeof d === 'function') disposers.push(d)
    }
    if (typeof ctx.effect === 'function') {
      ctx.effect(() => () => {
        for (const d of disposers) d()
      }, `gaip-translation:${slotName}`)
    }
  }
}

function resolveUiConversation(
  ctx: ClientContext,
): ClientUiConversationService | undefined {
  if (ctx.uiConversation && typeof ctx.uiConversation === 'object') {
    return ctx.uiConversation
  }
  if (typeof ctx.get === 'function') {
    try {
      const service = ctx.get('uiConversation')
      if (service && typeof service === 'object') {
        return service as ClientUiConversationService
      }
    } catch (_err) {
      // Optional uiConversation service unavailable in isolated runtime.
    }
  }
  return undefined
}

/**
 * Client UI entrypoint for `@sungroup/gaip-translation`.
 * Mounts scoped styles, registers locales, Sidebar Rule Document Store, inline chat tool cards,
 * and the prominent turn-tail `.docx` download bar outside the collapsed tool accordion.
 */
export function apply(ctx: ClientContext): void {
  if (typeof ctx?.effect === 'function') {
    ctx.effect(() => mountTranslationStyles(), 'gaip-translation: styles')
    ctx.effect(() => registerPluginLocales(ctx), 'gaip-translation: locale')
  } else {
    mountTranslationStyles()
    registerPluginLocales(ctx)
  }

  const uiConversation = resolveUiConversation(ctx)
  if (uiConversation?.events && typeof uiConversation.events.register === 'function') {
    const registerDef = () => uiConversation.events!.register(createTranslationTurnDefinition())
    if (typeof ctx?.effect === 'function') {
      ctx.effect(registerDef, 'gaip-translation: turn-tail-definition')
    } else {
      registerDef()
    }
  }

  if (!ctx?.slots || typeof ctx.slots.register !== 'function') {
    return
  }

  const DashboardPage = () => React.createElement(TranslationDashboard, { ctx })
  const BoundToolCard = (props: ToolCardProps) =>
    React.createElement(TranslationToolCard, { ...props, ctx })
  const BoundTurnTail = (props: TranslationTurnTailProps) =>
    React.createElement(TranslationTurnTail, { ...props, ctx })

  registerIntoSlot(ctx, 'main', () =>
    ctx.slots.register(
      {
        name: 'main',
        key: PANEL_ID,
      },
      DashboardPage,
    ),
  )

  registerIntoSlot(ctx, 'sidebar.panellist', () =>
    ctx.slots.register(
      {
        name: 'sidebar.panellist',
        id: PANEL_ID,
        order: 26,
        label: () => createTranslator(detectLocale(ctx))('nav.title'),
      },
      TranslationNavIcon,
    ),
  )

  registerIntoSlot(ctx, 'tool.call.toolview', function* () {
    for (const toolKey of CHAT_TOOLVIEW_KEYS) {
      yield ctx.slots.register(
        {
          name: 'tool.call.toolview',
          key: toolKey,
        },
        BoundToolCard,
      )
    }
  })

  registerIntoSlot(ctx, 'conversation.chat.turnTail', () =>
    ctx.slots.register(
      {
        name: 'conversation.chat.turnTail',
        id: TRANSLATION_TURN_TAIL_ID,
      },
      BoundTurnTail,
    ),
  )
}
