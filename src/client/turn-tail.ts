import { TOOL_NAMES, type TranslationResultPayload } from '../types.ts'
import { extractTranslationPayload } from './format.ts'

export const TRANSLATION_TURN_DATA_KEY = 'gaip-translation-turn' as const
export const TRANSLATION_TURN_TAIL_ID = '@sungroup/gaip-translation' as const

const TRANSLATION_TOOL_NAME_SET = new Set<string>([
  TOOL_NAMES.TRANSLATE_TEXT,
  TOOL_NAMES.TRANSLATE_URL,
  TOOL_NAMES.TRANSLATE_DOCX,
  TOOL_NAMES.EXPORT_DOCX,
])

export type SuccessfulTranslationPayload = Extract<TranslationResultPayload, { ok: true }>

/** One settled successful translation/export tool result recorded against its owning Turn. */
export interface TranslationTurnItem {
  readonly seq: number
  readonly callId: string
  readonly toolName: string
  readonly payload: SuccessfulTranslationPayload
}

/** Immutable turn-scoped translation artifacts published into `turn.data`. */
export interface TranslationTurnData {
  readonly items: readonly TranslationTurnItem[]
}

/** Minimal structural shape of a Session event delivered to `ConversationNodeDefinition`. */
export interface SessionEventLike {
  readonly type: string
  readonly seq: number
  readonly surfaceOp?: unknown
  readonly data?: Record<string, unknown>
}

export interface ConversationMatchLike {
  readonly id: string
  readonly role: 'start' | 'update'
  readonly event: SessionEventLike
}

export interface ConversationNodeContextLike<TState> {
  readonly state: TState
}

export interface TurnLocationLike {
  readonly end?: { readonly seq: number } | null
  readonly data?: {
    get?(key: string): unknown
  }
}

export interface TurnTailOwnerLike {
  readonly turn?: TurnLocationLike | null
  readonly seq?: number
}

interface TranslationTurnState {
  readonly turn: number
  readonly calls: ReadonlyMap<string, string>
  readonly items: readonly TranslationTurnItem[]
}

interface LocationDataRecord {
  readonly kind: 'turn'
  readonly turn: number
  readonly key: typeof TRANSLATION_TURN_DATA_KEY
  readonly value: TranslationTurnData
}

function isAppendOriginEvent(event: SessionEventLike): boolean {
  // Platform session events carry `surfaceOp: 'append'` for append-origin events
  // and `{ op: 'replace', ... }` for replacement copies. Allowing `undefined` keeps
  // synthetic unit-test fixtures ergonomic while still rejecting replacement copies.
  return event.surfaceOp === 'append' || event.surfaceOp === undefined
}

function extractResultPayload(event: SessionEventLike): SuccessfulTranslationPayload | null {
  const data = event.data
  if (!data || typeof data !== 'object') return null
  const message = data.message as Record<string, unknown> | undefined
  if (!message || typeof message !== 'object') return null
  if (message.isError === true) return null

  const meta =
    data.meta && typeof data.meta === 'object'
      ? (data.meta as Record<string, unknown>)
      : null

  const payload = extractTranslationPayload({
    isError: false,
    content: message.content,
    meta,
  })
  if (payload && payload.ok === true) {
    return payload
  }
  return null
}

/**
 * Create the turn-scoped `ConversationNodeDefinition` registered with `ctx.uiConversation.events`.
 * Folds `turn/start`, `tool/call`, and append-origin `tool/result` events so the download bar
 * renders outside the collapsed tool accordion and survives session reload / replay.
 */
export function createTranslationTurnDefinition() {
  return {
    kind: TRANSLATION_TURN_DATA_KEY,
    match: (event: SessionEventLike): { id: string; role: 'start' | 'update' } | null => {
      const turnNum = event.data?.turn
      if (typeof turnNum !== 'number') return null
      if (event.type === 'turn/start') {
        return { id: String(turnNum), role: 'start' }
      }
      if (event.type === 'tool/call') {
        return { id: String(turnNum), role: 'update' }
      }
      if (event.type === 'tool/result' && isAppendOriginEvent(event)) {
        return { id: String(turnNum), role: 'update' }
      }
      return null
    },
    start: (
      _context: unknown,
      match: ConversationMatchLike,
    ): TranslationTurnState => {
      const turnNum = Number(match.event.data?.turn ?? 0)
      return {
        turn: turnNum,
        calls: new Map(),
        items: [],
      }
    },
    update: (
      context: ConversationNodeContextLike<TranslationTurnState>,
      match: ConversationMatchLike,
    ): TranslationTurnState => {
      const event = match.event
      if (event.type === 'tool/call') {
        const name = typeof event.data?.name === 'string' ? event.data.name : ''
        const callId = event.data?.callId !== undefined ? String(event.data.callId) : ''
        if (!callId || !TRANSLATION_TOOL_NAME_SET.has(name)) {
          return context.state
        }
        const calls = new Map(context.state.calls)
        calls.set(callId, name)
        return { ...context.state, calls }
      }

      if (event.type !== 'tool/result') {
        return context.state
      }

      const message = event.data?.message as Record<string, unknown> | undefined
      const source = message?.source as Record<string, unknown> | undefined
      const callId = source?.callId !== undefined ? String(source.callId) : ''
      if (!callId) return context.state

      const toolName = context.state.calls.get(callId)
      if (!toolName || !TRANSLATION_TOOL_NAME_SET.has(toolName)) {
        return context.state
      }

      const payload = extractResultPayload(event)
      if (!payload) return context.state

      if (context.state.items.some((item) => item.callId === callId)) {
        return context.state
      }

      const nextItem: TranslationTurnItem = {
        seq: event.seq,
        callId,
        toolName,
        payload,
      }
      return {
        ...context.state,
        items: [...context.state.items, nextItem],
      }
    },
    buildLocationData: (
      context: ConversationNodeContextLike<TranslationTurnState | undefined>,
      scope: string,
      previous: LocationDataRecord | null | undefined,
    ): LocationDataRecord | null => {
      if (scope !== 'turn' || !context.state) return null
      if (
        previous &&
        previous.kind === 'turn' &&
        previous.turn === context.state.turn &&
        previous.key === TRANSLATION_TURN_DATA_KEY &&
        previous.value.items === context.state.items
      ) {
        return previous
      }
      return {
        kind: 'turn',
        turn: context.state.turn,
        key: TRANSLATION_TURN_DATA_KEY,
        value: { items: context.state.items },
      }
    },
  }
}

/**
 * Select settled translation artifacts for a completed Turn up to its closing sequence.
 */
export function selectTranslationTurnItems(
  owner: TurnTailOwnerLike | null | undefined,
): readonly TranslationTurnItem[] {
  const raw = owner?.turn?.data?.get?.(TRANSLATION_TURN_DATA_KEY) as
    | TranslationTurnData
    | undefined
  if (!raw || !Array.isArray(raw.items) || raw.items.length === 0) {
    return []
  }
  const boundSeq =
    typeof owner?.turn?.end?.seq === 'number'
      ? owner.turn.end.seq
      : typeof owner?.seq === 'number'
        ? owner.seq
        : Number.POSITIVE_INFINITY
  return raw.items.filter((item) => item.seq <= boundSeq)
}
