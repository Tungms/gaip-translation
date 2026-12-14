import { randomUUID } from 'node:crypto'
import {
  ContextProfileSchema,
  GlossaryEntrySchema,
  LanguageRuleSetSchema,
  RuleAuditEntrySchema,
  type ContextProfile,
  type GlossaryEntry,
  type GlossaryImportMode,
  type GlossaryImportResult,
  type LanguageRuleSet,
  type PluginConfig,
  type RuleAuditAction,
  type RuleAuditEntry,
  type RuleStore,
  type RuleStoreBackendKind,
} from '../types.ts'
import { createDefaultLanguageRuleSets } from '../rules/defaults.ts'
import { mergeGlossaryEntries } from '../rules/glossary-io.ts'
import { normalizeLangCode } from '../rules/resolver.ts'
import { FirestoreHttpError, FirestoreRuleBackend } from './firestore-store.ts'
import { AccessTokenProvider } from './gcp-auth.ts'
import {
  LocalRuleBackend,
  type StorageDomainFacilityLike,
} from './local-store.ts'

const DEFAULT_MAX_AUDIT_ENTRIES = 500
const DEFAULT_ACTOR = 'local-user'

interface RuleBackend {
  listLanguages(): Promise<LanguageRuleSet[]>
  getLanguage(langCode: string): Promise<LanguageRuleSet | null>
  putLanguage(ruleSet: LanguageRuleSet): Promise<void>
  deleteLanguage(langCode: string): Promise<boolean>
  listAudit(limit?: number): Promise<RuleAuditEntry[]>
  putAudit(entry: RuleAuditEntry, maxEntries: number): Promise<void>
  close(): Promise<void>
}

export interface HybridRuleStoreOptions {
  config?: PluginConfig
  storageDomain?: StorageDomainFacilityLike
  localFilePath?: string
  dshHome?: string
  tokenProvider?: AccessTokenProvider
  fetchImpl?: typeof fetch
  /** Seed starter `en`/`vi` rule sets when the store is empty on init (default `true`). */
  seedDefaults?: boolean
  /** Maximum number of audit entries retained (default `500`). */
  maxAuditEntries?: number
  logger?: { warn(message: string): void }
}

/**
 * Dual-backend `RuleStore` implementation:
 * - Prefers Firestore REST v1 on Cloud Run when a GCP project and ADC token are available and Firestore responds.
 * - Transparently falls back to local storage (`ctx.storage.domain` or JSON file) whenever
 *   Metadata Server is unavailable or Firestore returns HTTP 403/404 (`SERVICE_DISABLED` / uninitialized DB).
 * - Validates all writes with Zod, maintains an email audit log, and fires `onChange` listeners.
 */
export class HybridRuleStore implements RuleStore {
  private readonly config: PluginConfig
  private readonly localBackend: LocalRuleBackend
  private readonly tokenProvider: AccessTokenProvider
  private readonly fetchImpl?: typeof fetch
  private readonly seedDefaults: boolean
  private readonly maxAuditEntries: number
  private readonly logger: { warn(message: string): void }

  private backend: RuleBackend | null = null
  private backendKind: RuleStoreBackendKind = 'local'
  private initialized = false
  private readonly listeners = new Set<() => void>()

  constructor(options: HybridRuleStoreOptions = {}) {
    this.config = options.config ?? {}
    this.localBackend = new LocalRuleBackend({
      storageDomain: options.storageDomain,
      filePath: options.localFilePath,
      dshHome: options.dshHome,
    })
    this.tokenProvider =
      options.tokenProvider ??
      new AccessTokenProvider({ fetchImpl: options.fetchImpl })
    this.fetchImpl = options.fetchImpl
    this.seedDefaults = options.seedDefaults ?? true
    this.maxAuditEntries = options.maxAuditEntries ?? DEFAULT_MAX_AUDIT_ENTRIES
    this.logger = options.logger ?? console
  }

  async init(): Promise<void> {
    if (this.initialized) return

    const mode = this.config.storageMode ?? 'auto'
    const projectId = (
      this.config.gcpProjectId?.trim() ||
      process.env.GOOGLE_CLOUD_PROJECT?.trim() ||
      process.env.GCLOUD_PROJECT?.trim() ||
      ''
    )

    if (mode !== 'local' && projectId) {
      const firestoreBackend = new FirestoreRuleBackend({
        projectId,
        database: this.config.firestoreDatabase,
        tokenProvider: this.tokenProvider,
        fetchImpl: this.fetchImpl,
      })

      try {
        await this.tokenProvider.getToken()
        await firestoreBackend.probe()
        this.backend = firestoreBackend
        this.backendKind = 'firestore'
      } catch (err) {
        const reason =
          err instanceof FirestoreHttpError
            ? `HTTP ${err.status}`
            : err instanceof Error
              ? err.message
              : String(err)
        this.logger.warn(
          `[gaip-translation] Firestore unavailable (${reason}); falling back to local storage.`,
        )
        await this.localBackend.init()
        this.backend = this.localBackend
        this.backendKind = 'local'
      }
    } else {
      await this.localBackend.init()
      this.backend = this.localBackend
      this.backendKind = 'local'
    }

    this.initialized = true

    if (this.seedDefaults) {
      const existing = await this.requireBackend().listLanguages()
      if (existing.length === 0) {
        const defaults = createDefaultLanguageRuleSets()
        for (const rs of defaults) {
          await this.requireBackend().putLanguage(rs)
        }
      }
    }
  }

  async close(): Promise<void> {
    if (!this.initialized) return
    this.initialized = false
    const active = this.backend
    this.backend = null
    if (active) {
      return active.close()
    }
  }

  getBackendKind(): RuleStoreBackendKind {
    return this.backendKind
  }

  async listLanguages(): Promise<LanguageRuleSet[]> {
    return this.requireBackend().listLanguages()
  }

  async getLanguage(langCode: string): Promise<LanguageRuleSet | null> {
    const normalized = normalizeLangCode(langCode)
    if (!normalized) return null
    return this.requireBackend().getLanguage(normalized)
  }

  async upsertLanguage(
    ruleSet: LanguageRuleSet,
    actorEmail: string,
    summary?: string,
  ): Promise<LanguageRuleSet> {
    const backend = this.requireBackend()
    const actor = actorEmail.trim() || DEFAULT_ACTOR
    const now = new Date().toISOString()
    const normalizedCode = normalizeLangCode(ruleSet.langCode)

    const validated = LanguageRuleSetSchema.parse({
      ...ruleSet,
      langCode: normalizedCode,
      updatedBy: actor,
      updatedAt: now,
    })

    const existing = await backend.getLanguage(validated.langCode)
    const action: RuleAuditAction = existing ? 'update' : 'create'

    await backend.putLanguage(validated)
    await this.recordAudit({
      actorEmail: actor,
      langCode: validated.langCode,
      action,
      summary:
        summary?.trim() ||
        (existing
          ? `Cập nhật bộ quy tắc ngôn ngữ "${validated.langCode}" (${validated.displayName})`
          : `Tạo bộ quy tắc ngôn ngữ "${validated.langCode}" (${validated.displayName})`),
      timestamp: now,
    })

    this.emitChange()
    return validated
  }

  async deleteLanguage(langCode: string, actorEmail: string): Promise<boolean> {
    const backend = this.requireBackend()
    const normalized = normalizeLangCode(langCode)
    if (!normalized) return false

    const deleted = await backend.deleteLanguage(normalized)
    if (deleted) {
      await this.recordAudit({
        actorEmail: actorEmail.trim() || DEFAULT_ACTOR,
        langCode: normalized,
        action: 'delete',
        summary: `Xóa bộ quy tắc ngôn ngữ "${normalized}"`,
      })
      this.emitChange()
    }
    return deleted
  }

  async upsertContext(
    langCode: string,
    profile: ContextProfile,
    actorEmail: string,
    summary?: string,
  ): Promise<LanguageRuleSet> {
    const backend = this.requireBackend()
    const normalized = normalizeLangCode(langCode)
    const existingLang = await backend.getLanguage(normalized)
    if (!existingLang) {
      throw new Error(`Không tìm thấy bộ quy tắc ngôn ngữ "${langCode}".`)
    }

    const actor = actorEmail.trim() || DEFAULT_ACTOR
    const now = new Date().toISOString()

    const validatedProfile = ContextProfileSchema.parse({
      ...profile,
      updatedBy: actor,
      updatedAt: now,
    })

    const existingIdx = existingLang.contexts.findIndex(
      (c) => c.id.toLowerCase() === validatedProfile.id.toLowerCase(),
    )
    const nextContexts = existingLang.contexts.slice()
    const action: RuleAuditAction = existingIdx >= 0 ? 'update' : 'create'
    if (existingIdx >= 0) {
      nextContexts[existingIdx] = validatedProfile
    } else {
      nextContexts.push(validatedProfile)
    }

    const updatedLang = LanguageRuleSetSchema.parse({
      ...existingLang,
      contexts: nextContexts,
      updatedBy: actor,
      updatedAt: now,
    })

    await backend.putLanguage(updatedLang)
    await this.recordAudit({
      actorEmail: actor,
      langCode: updatedLang.langCode,
      contextId: validatedProfile.id,
      action,
      summary:
        summary?.trim() ||
        (existingIdx >= 0
          ? `Cập nhật ngữ cảnh "${validatedProfile.name}" (${validatedProfile.id}) của ngôn ngữ "${updatedLang.langCode}"`
          : `Thêm ngữ cảnh "${validatedProfile.name}" (${validatedProfile.id}) cho ngôn ngữ "${updatedLang.langCode}"`),
      timestamp: now,
    })

    this.emitChange()
    return updatedLang
  }

  async deleteContext(
    langCode: string,
    contextId: string,
    actorEmail: string,
  ): Promise<LanguageRuleSet | null> {
    const backend = this.requireBackend()
    const normalized = normalizeLangCode(langCode)
    const existingLang = await backend.getLanguage(normalized)
    if (!existingLang) return null

    const wantedId = contextId.trim().toLowerCase()
    const target = existingLang.contexts.find(
      (c) => c.id.toLowerCase() === wantedId,
    )
    if (!target) return null

    const actor = actorEmail.trim() || DEFAULT_ACTOR
    const now = new Date().toISOString()

    const updatedLang = LanguageRuleSetSchema.parse({
      ...existingLang,
      contexts: existingLang.contexts.filter(
        (c) => c.id.toLowerCase() !== wantedId,
      ),
      updatedBy: actor,
      updatedAt: now,
    })

    await backend.putLanguage(updatedLang)
    await this.recordAudit({
      actorEmail: actor,
      langCode: updatedLang.langCode,
      contextId: target.id,
      action: 'delete',
      summary: `Xóa ngữ cảnh "${target.name}" (${target.id}) khỏi ngôn ngữ "${updatedLang.langCode}"`,
      timestamp: now,
    })

    this.emitChange()
    return updatedLang
  }

  async importGlossary(
    langCode: string,
    contextId: string | undefined,
    entries: GlossaryEntry[],
    mode: GlossaryImportMode,
    actorEmail: string,
  ): Promise<GlossaryImportResult> {
    const backend = this.requireBackend()
    const normalized = normalizeLangCode(langCode)
    const existingLang = await backend.getLanguage(normalized)
    if (!existingLang) {
      throw new Error(`Không tìm thấy bộ quy tắc ngôn ngữ "${langCode}".`)
    }

    const validatedIncoming = entries.map((e) => GlossaryEntrySchema.parse(e))
    const actor = actorEmail.trim() || DEFAULT_ACTOR
    const now = new Date().toISOString()

    let stats: GlossaryImportResult
    let updatedLang: LanguageRuleSet
    let resolvedContextId: string | undefined

    if (contextId?.trim()) {
      const wantedId = contextId.trim().toLowerCase()
      const ctxIdx = existingLang.contexts.findIndex(
        (c) => c.id.toLowerCase() === wantedId,
      )
      if (ctxIdx < 0) {
        throw new Error(
          `Không tìm thấy ngữ cảnh "${contextId}" trong ngôn ngữ "${existingLang.langCode}".`,
        )
      }

      const targetCtx = existingLang.contexts[ctxIdx]
      resolvedContextId = targetCtx.id
      const merged = mergeGlossaryEntries(
        targetCtx.glossaryOverrides,
        validatedIncoming,
        mode,
      )
      stats = merged.stats

      const nextContexts = existingLang.contexts.slice()
      nextContexts[ctxIdx] = ContextProfileSchema.parse({
        ...targetCtx,
        glossaryOverrides: merged.entries,
        updatedBy: actor,
        updatedAt: now,
      })

      updatedLang = LanguageRuleSetSchema.parse({
        ...existingLang,
        contexts: nextContexts,
        updatedBy: actor,
        updatedAt: now,
      })
    } else {
      const merged = mergeGlossaryEntries(
        existingLang.glossary,
        validatedIncoming,
        mode,
      )
      stats = merged.stats

      updatedLang = LanguageRuleSetSchema.parse({
        ...existingLang,
        glossary: merged.entries,
        updatedBy: actor,
        updatedAt: now,
      })
    }

    await backend.putLanguage(updatedLang)
    await this.recordAudit({
      actorEmail: actor,
      langCode: updatedLang.langCode,
      contextId: resolvedContextId,
      action: 'import',
      summary: `Nhập Glossary (${mode}): +${stats.added} mới, ${stats.updated} cập nhật, ${stats.skipped} bỏ qua (tổng ${stats.total})`,
      timestamp: now,
    })

    this.emitChange()
    return stats
  }

  async listAudit(limit: number = 100): Promise<RuleAuditEntry[]> {
    return this.requireBackend().listAudit(limit)
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private requireBackend(): RuleBackend {
    if (!this.initialized || !this.backend) {
      throw new Error('HybridRuleStore chưa được khởi tạo. Hãy gọi init() trước.')
    }
    return this.backend
  }

  private async recordAudit(input: {
    actorEmail: string
    langCode: string
    contextId?: string
    action: RuleAuditAction
    summary: string
    timestamp?: string
  }): Promise<void> {
    const entry = RuleAuditEntrySchema.parse({
      id: randomUUID(),
      timestamp: input.timestamp ?? new Date().toISOString(),
      actorEmail: input.actorEmail,
      langCode: input.langCode,
      ...(input.contextId ? { contextId: input.contextId } : {}),
      action: input.action,
      summary: input.summary,
    })
    await this.requireBackend().putAudit(entry, this.maxAuditEntries)
  }

  private emitChange(): void {
    for (const listener of this.listeners) {
      try {
        listener()
      } catch (err) {
        this.logger.warn(
          `[gaip-translation] onChange listener failed: ${err instanceof Error ? err.message : String(err)}`,
        )
      }
    }
  }
}
