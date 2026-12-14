import type { LlmTextRunner } from '../types.ts'

export interface LlmStreamChunkLike {
  type: string
  text?: string
  reason?: {
    kind?: string
    failure?: {
      message?: string
      code?: string
    }
  }
}

export interface LlmServiceLike {
  stream(options: {
    provider: string
    model: string
    reasoningEffort?: string
    system?: string
    messages: Array<{
      role: 'user'
      content: Array<{ type: 'text'; text: string }>
    }>
    temperature?: number
    maxTokens?: number
    signal?: AbortSignal
  }): AsyncIterable<LlmStreamChunkLike>
}

export interface AgentDefaultModelServiceLike {
  currentSelection(): {
    provider: string
    model: string
    reasoningEffort?: string
  } | null | undefined
}

export interface HostLlmContextLike {
  get?(name: string): unknown
  llm?: unknown
  agentDefaultModel?: unknown
}

/**
 * Create a standard `AbortError` compatible with DOM/Node abort checks.
 */
export function createAbortError(message = 'Translation aborted by user.'): Error {
  const err = new Error(message)
  err.name = 'AbortError'
  return err
}

/**
 * Check whether an error represents an abort/cancellation.
 */
export function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const e = err as { name?: unknown; code?: unknown }
  return e.name === 'AbortError' || e.code === 'ABORT_ERR'
}

function lookupService<T>(ctx: HostLlmContextLike, name: 'llm' | 'agentDefaultModel'): T | undefined {
  const fromGet = typeof ctx.get === 'function' ? ctx.get(name) : undefined
  const value = fromGet ?? ctx[name]
  return value && typeof value === 'object' ? (value as T) : undefined
}

/**
 * Create an `LlmTextRunner` backed by the Host's `ctx.llm.stream` and
 * `ctx.agentDefaultModel.currentSelection()` services using lazy duck-typed lookup.
 */
export function createHostLlmRunner(ctx: HostLlmContextLike): LlmTextRunner {
  return {
    async generateText(opts): Promise<string> {
      if (opts.signal?.aborted) {
        throw createAbortError()
      }

      const llm = lookupService<LlmServiceLike>(ctx, 'llm')
      if (!llm || typeof llm.stream !== 'function') {
        throw new Error('LLM service (ctx.llm.stream) is not available in the current host context.')
      }

      const defaultModel = lookupService<AgentDefaultModelServiceLike>(ctx, 'agentDefaultModel')
      const selection =
        defaultModel && typeof defaultModel.currentSelection === 'function'
          ? defaultModel.currentSelection()
          : undefined

      if (!selection?.provider || !selection?.model) {
        throw new Error(
          'Default model selection (ctx.agentDefaultModel.currentSelection) is not configured.',
        )
      }

      const stream = llm.stream({
        provider: selection.provider,
        model: selection.model,
        ...(selection.reasoningEffort ? { reasoningEffort: selection.reasoningEffort } : {}),
        system: opts.system,
        messages: [
          {
            role: 'user',
            content: [{ type: 'text', text: opts.prompt }],
          },
        ],
        ...(opts.temperature !== undefined ? { temperature: opts.temperature } : {}),
        ...(opts.maxTokens !== undefined ? { maxTokens: opts.maxTokens } : {}),
        ...(opts.signal ? { signal: opts.signal } : {}),
      })

      let output = ''

      for await (const chunk of stream) {
        if (opts.signal?.aborted) {
          throw createAbortError()
        }

        if (chunk.type === 'text-delta' && typeof chunk.text === 'string') {
          output += chunk.text
        } else if (chunk.type === 'finish') {
          const kind = chunk.reason?.kind
          if (kind === 'aborted') {
            throw createAbortError(chunk.reason?.failure?.message || 'LLM stream was aborted.')
          }
          if (kind === 'error') {
            const msg = chunk.reason?.failure?.message || 'LLM stream failed.'
            const code = chunk.reason?.failure?.code
            throw new Error(code ? `[${code}] ${msg}` : msg)
          }
        }
      }

      if (opts.signal?.aborted) {
        throw createAbortError()
      }

      return output
    },
  }
}
