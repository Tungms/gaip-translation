import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
  LanguageRuleSetSchema,
  RuleAuditEntrySchema,
  STORAGE_DOMAIN,
  type LanguageRuleSet,
  type RuleAuditEntry,
} from '../types.ts'

/**
 * Duck-typed table handle compatible with `@deepseek-ai/dsh-storage-domain` `KvTable`.
 */
export interface StorageKvTableLike<V> {
  get(key: string): V | undefined
  entries(): IterableIterator<[string, V]>
  keys(): IterableIterator<string>
  readonly size: number
  put(key: string, value: V): Promise<void>
  delete(key: string): Promise<boolean>
  deleteMany(keys: readonly string[]): Promise<number>
}

/**
 * Duck-typed open domain handle compatible with `@deepseek-ai/dsh-storage-domain` `Domain`.
 */
export interface StorageDomainHandleLike {
  readonly name: string
  table<V = unknown>(name: string): StorageKvTableLike<V>
  close(): Promise<void>
}

/**
 * Duck-typed storage domain facility compatible with `ctx.storage.domain`.
 */
export interface StorageDomainFacilityLike {
  open(spec: {
    readonly name: string
    readonly version: number
    readonly tables: Record<string, { readonly valueSchema: unknown }>
  }): Promise<StorageDomainHandleLike>
}

export const TRANSLATION_DOMAIN_SPEC = {
  name: STORAGE_DOMAIN,
  version: 1,
  tables: {
    rules: { valueSchema: LanguageRuleSetSchema },
    audit: { valueSchema: RuleAuditEntrySchema },
  },
} as const

export interface LocalStoreOptions {
  /** Platform `ctx.storage.domain` facility when running inside DSH Host. */
  storageDomain?: StorageDomainFacilityLike
  /** Explicit JSON state file path (used when `storageDomain` is absent). */
  filePath?: string
  /** Optional `$DSH_HOME` override for resolving the default JSON state file path. */
  dshHome?: string
}

interface PersistedFileState {
  version: 1
  rules: Record<string, LanguageRuleSet>
  audit: RuleAuditEntry[]
}

/**
 * Local persistence adapter backed by `ctx.storage.domain` (`gaip_translation_rules`),
 * with a clean JSON file fallback under `$DSH_HOME/storages/gaip_translation_rules/state.json`
 * when `ctx.storage.domain` is unavailable (e.g., standalone unit tests).
 *
 * `close()` always awaits and returns the Promise from `domain.close()` to prevent
 * `DomainError [already-open]` during Cordis plugin hot-reload.
 */
export class LocalRuleBackend {
  private readonly storageDomain?: StorageDomainFacilityLike
  private readonly filePath: string
  private domainHandle: StorageDomainHandleLike | null = null
  private fileRules = new Map<string, LanguageRuleSet>()
  private fileAudit: RuleAuditEntry[] = []
  private opened = false

  constructor(options: LocalStoreOptions = {}) {
    this.storageDomain = options.storageDomain
    const homeBase =
      options.dshHome ??
      process.env.DSH_HOME ??
      path.join(os.homedir(), '.dsh')
    this.filePath =
      options.filePath ??
      path.join(homeBase, 'storages', STORAGE_DOMAIN, 'state.json')
  }

  async init(): Promise<void> {
    if (this.opened) return

    if (this.storageDomain) {
      this.domainHandle = await this.storageDomain.open(TRANSLATION_DOMAIN_SPEC)
      this.opened = true
      return
    }

    this.fileRules.clear()
    this.fileAudit = []

    try {
      const raw = await readFile(this.filePath, 'utf8')
      const parsed = JSON.parse(raw) as Partial<PersistedFileState>
      if (parsed.rules && typeof parsed.rules === 'object') {
        for (const [key, val] of Object.entries(parsed.rules)) {
          const valid = LanguageRuleSetSchema.safeParse(val)
          if (valid.success) {
            this.fileRules.set(key, valid.data)
          }
        }
      }
      if (Array.isArray(parsed.audit)) {
        for (const item of parsed.audit) {
          const valid = RuleAuditEntrySchema.safeParse(item)
          if (valid.success) {
            this.fileAudit.push(valid.data)
          }
        }
      }
    } catch (err) {
      const code = (err as NodeJS.ErrnoException | undefined)?.code
      if (code !== 'ENOENT') {
        // Ignore corrupt/unreadable fallback file and start cleanly.
      }
    }

    this.opened = true
  }

  async close(): Promise<void> {
    if (!this.opened) return
    this.opened = false

    const handle = this.domainHandle
    this.domainHandle = null
    if (handle) {
      return handle.close()
    }
  }

  private async flushFileState(): Promise<void> {
    const dir = path.dirname(this.filePath)
    await mkdir(dir, { recursive: true })
    const payload: PersistedFileState = {
      version: 1,
      rules: Object.fromEntries(this.fileRules.entries()),
      audit: this.fileAudit,
    }
    const tmpPath = `${this.filePath}.tmp.${process.pid}.${Date.now()}`
    await writeFile(tmpPath, JSON.stringify(payload, null, 2), 'utf8')
    await rename(tmpPath, this.filePath)
  }

  async listLanguages(): Promise<LanguageRuleSet[]> {
    if (this.domainHandle) {
      const table = this.domainHandle.table<LanguageRuleSet>('rules')
      const items = Array.from(table.entries(), ([, v]) => v)
      return items.sort((a, b) => a.langCode.localeCompare(b.langCode))
    }
    return Array.from(this.fileRules.values()).sort((a, b) =>
      a.langCode.localeCompare(b.langCode),
    )
  }

  async getLanguage(langCode: string): Promise<LanguageRuleSet | null> {
    if (this.domainHandle) {
      const table = this.domainHandle.table<LanguageRuleSet>('rules')
      return table.get(langCode) ?? null
    }
    return this.fileRules.get(langCode) ?? null
  }

  async putLanguage(ruleSet: LanguageRuleSet): Promise<void> {
    if (this.domainHandle) {
      const table = this.domainHandle.table<LanguageRuleSet>('rules')
      await table.put(ruleSet.langCode, ruleSet)
      return
    }
    this.fileRules.set(ruleSet.langCode, ruleSet)
    await this.flushFileState()
  }

  async deleteLanguage(langCode: string): Promise<boolean> {
    if (this.domainHandle) {
      const table = this.domainHandle.table<LanguageRuleSet>('rules')
      return table.delete(langCode)
    }
    const existed = this.fileRules.delete(langCode)
    if (existed) {
      await this.flushFileState()
    }
    return existed
  }

  async listAudit(limit?: number): Promise<RuleAuditEntry[]> {
    let entries: RuleAuditEntry[]
    if (this.domainHandle) {
      const table = this.domainHandle.table<RuleAuditEntry>('audit')
      entries = Array.from(table.entries(), ([, v]) => v)
    } else {
      entries = this.fileAudit.slice()
    }
    entries.sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    return limit !== undefined ? entries.slice(0, Math.max(0, limit)) : entries
  }

  async putAudit(entry: RuleAuditEntry, maxEntries: number): Promise<void> {
    if (this.domainHandle) {
      const table = this.domainHandle.table<RuleAuditEntry>('audit')
      await table.put(entry.id, entry)
      if (maxEntries > 0 && table.size > maxEntries) {
        const all = Array.from(table.entries(), ([, v]) => v).sort((a, b) =>
          b.timestamp.localeCompare(a.timestamp),
        )
        const overflowKeys = all.slice(maxEntries).map((e) => e.id)
        if (overflowKeys.length > 0) {
          await table.deleteMany(overflowKeys)
        }
      }
      return
    }

    this.fileAudit.unshift(entry)
    this.fileAudit.sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    if (maxEntries > 0 && this.fileAudit.length > maxEntries) {
      this.fileAudit = this.fileAudit.slice(0, maxEntries)
    }
    await this.flushFileState()
  }
}
