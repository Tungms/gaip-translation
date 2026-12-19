import path from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { defaultDshHome } from '@deepseek-ai/dsh-home-paths'
import Schema from '@deepseek-ai/schemastery'
import {
  registerTranslationPreStepHook,
  registerTranslationSkillProvider,
  registerTranslationSystemPrompt,
  type PreStepContextLike,
  type SkillsContextLike,
  type SystemPromptContextLike,
} from './activation/index.ts'
import {
  registerTranslationRoutes,
  type ConnectionContextLike,
} from './api/routes.ts'
import { FileTempDocxStore } from './docx/index.ts'
import { createHostLlmRunner, type HostLlmContextLike } from './engine/index.ts'
import {
  HybridRuleDocStore,
  type StorageDomainFacilityLike,
} from './storage/index.ts'
import {
  registerTranslationTools,
  type ToolsContextLike,
} from './tools/index.ts'
import type { PluginConfig } from './types.ts'

export * from './types.ts'
export {
  detectRuleStoreIntent,
  detectTranslationIntent,
  registerTranslationPreStepHook,
  registerTranslationSkillProvider,
  registerTranslationSystemPrompt,
  TRANSLATION_PROVIDER_NAME,
  TRANSLATION_SKILL_NAME,
  TRANSLATION_SYSTEM_PROMPT_SECTION,
  TRANSLATION_SYSTEM_PROMPT_TEXT,
} from './activation/index.ts'
export {
  contentDispositionSafe,
  createTranslationRoutes,
  extractActorEmail,
  registerTranslationRoutes,
  TRANSLATION_ROUTE_PATHS,
  type ConnectionFetchRoute,
} from './api/routes.ts'
export {
  createTranslationTools,
  registerTranslationTools,
} from './tools/index.ts'

export const name = 'gaip-translation'

/**
 * Cordis v4 string-array service injection (never `{ required, optional }`).
 * `skills` is attached lazily via `ctx.inject(['skills'], ...)` inside `apply()`
 * so the plugin never stays `PENDING` on minimal profiles without the skill service.
 */
export const inject = [
  'tools',
  'connection',
  'storage',
  'llm',
  'agentDefaultModel',
] as const

export const Config: Schema<PluginConfig> = Schema.object({
  grammarlyEnabled: Schema.boolean().default(false),
  storageMode: Schema.union(['auto', 'firestore', 'local']).default('auto'),
  gcpProjectId: Schema.string().default(''),
  firestoreDatabase: Schema.string().default('(default)'),
  tempDocxTtlHours: Schema.number().min(1).max(168).default(24),
})

interface HostContextAccess extends HostLlmContextLike {
  readonly storage?: { readonly domain?: StorageDomainFacilityLike }
  readonly storageDomain?: StorageDomainFacilityLike
  readonly connection?: ConnectionContextLike['connection']
  readonly tools?: ToolsContextLike['tools']
  readonly on?: PreStepContextLike['on']
  readonly inject?: (
    deps: readonly string[],
    callback: (subCtx: Context) => void,
  ) => unknown
}

function resolveStorageDomain(ctx: HostContextAccess): StorageDomainFacilityLike | undefined {
  const fromGet =
    typeof ctx.get === 'function'
      ? (ctx.get('storageDomain') as StorageDomainFacilityLike | undefined) ??
        ((ctx.get('storage') as { domain?: StorageDomainFacilityLike } | undefined)?.domain)
      : undefined
  return fromGet ?? ctx.storage?.domain ?? ctx.storageDomain
}

/**
 * Host entrypoint for `@sungroup/gaip-translation` v0.2.0.
 * Initializes the document-first HybridRuleDocStore (Firestore REST v1 with local `ctx.storage.domain` fallback),
 * temporary `.docx` store with TTL cleanup, 7 exact-path HTTP routes, 5 global Host tools,
 * dynamic `dich` skill provider, and lightweight `agent/pre-step` auto-activation hook.
 */
export async function apply(
  ctx: Context,
  config: PluginConfig = {},
): Promise<void> {
  const hostCtx = ctx as unknown as HostContextAccess
  const storageDomain = resolveStorageDomain(hostCtx)

  const ruleStore = new HybridRuleDocStore({
    config,
    storageDomain,
  })
  await ruleStore.init()

  const ttlHours =
    typeof config.tempDocxTtlHours === 'number' && Number.isFinite(config.tempDocxTtlHours)
      ? Math.max(1, Math.min(168, config.tempDocxTtlHours))
      : 24

  const dshHomeDir = process.env.DSH_HOME?.trim() || defaultDshHome()
  const tempStore = new FileTempDocxStore({
    baseDir: path.join(dshHomeDir, 'storages', 'gaip_translation', 'tmp'),
    ttlMs: ttlHours * 60 * 60 * 1000,
  })

  const llm = createHostLlmRunner(hostCtx)

  // Manage full async teardown in one effect so hot-reload awaits ruleStore.close() cleanly.
  ctx.effect(() => {
    const stopCleanupTimer = tempStore.startCleanupTimer()

    const disposeRoutes =
      hostCtx.connection?.fetch && typeof hostCtx.connection.fetch.register === 'function'
        ? registerTranslationRoutes(hostCtx as ConnectionContextLike, {
            ruleStore,
            tempStore,
            grammarlyEnabled: config.grammarlyEnabled === true,
          })
        : null

    const disposeTools =
      hostCtx.tools && typeof hostCtx.tools.register === 'function'
        ? registerTranslationTools(hostCtx as ToolsContextLike, {
            ruleStore,
            tempStore,
            llm,
          })
        : null

    const disposePreStep =
      typeof hostCtx.on === 'function'
        ? registerTranslationPreStepHook(hostCtx as PreStepContextLike, ruleStore)
        : null

    return async () => {
      stopCleanupTimer()
      if (disposePreStep) disposePreStep()
      if (disposeTools) disposeTools()
      if (disposeRoutes) await disposeRoutes()
      await ruleStore.close()
    }
  })

  if (typeof hostCtx.inject === 'function') {
    hostCtx.inject(['skills'], (skillCtx) => {
      const skillsAccess = skillCtx as unknown as Partial<SkillsContextLike>
      if (
        !skillsAccess.skills ||
        typeof skillsAccess.skills.registerProvider !== 'function'
      ) {
        return
      }
      skillCtx.effect(() =>
        registerTranslationSkillProvider(
          skillsAccess as SkillsContextLike,
          ruleStore,
        ),
      )
    })

    hostCtx.inject(['systemPrompt'], (promptCtx) => {
      const promptAccess = promptCtx as unknown as Partial<SystemPromptContextLike>
      if (
        !promptAccess.systemPrompt ||
        typeof promptAccess.systemPrompt.section !== 'function'
      ) {
        return
      }
      promptCtx.effect(() =>
        registerTranslationSystemPrompt(promptAccess as SystemPromptContextLike),
      )
    })
  }
}
