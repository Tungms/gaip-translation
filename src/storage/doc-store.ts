import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { normalizeLangCode } from '../rules/lang.ts'
import {
  RuleDocumentSchema,
  STORAGE_DOMAIN,
  toRuleDocSummary,
  type PluginConfig,
  type RuleDocStore,
  type RuleDocSummary,
  type RuleDocument,
  type RuleStoreBackendKind,
} from '../types.ts'
import { AccessTokenProvider } from './gcp-auth.ts'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const FIRESTORE_RULE_DOCS_COLLECTION = 'gaip_translation_rule_docs' as const
export const FIRESTORE_MAX_DOC_BYTES = 850 * 1024

// ---------------------------------------------------------------------------
// Duck-typed DSH Storage Domain Interfaces
// ---------------------------------------------------------------------------

export interface StorageKvTableLike<V> {
  get(key: string): V | undefined
  entries(): IterableIterator<[string, V]>
  keys(): IterableIterator<string>
  readonly size: number
  put(key: string, value: V): Promise<void>
  delete(key: string): Promise<boolean>
  deleteMany(keys: readonly string[]): Promise<number>
}

export interface StorageDomainHandleLike {
  readonly name: string
  table<V = unknown>(name: string): StorageKvTableLike<V>
  close(): Promise<void>
}

export interface StorageDomainFacilityLike {
  open(spec: {
    readonly name: string
    readonly version: number
    readonly tables: Record<string, { readonly valueSchema: unknown }>
  }): Promise<StorageDomainHandleLike>
}

export const RULE_DOCS_DOMAIN_SPEC = {
  name: FIRESTORE_RULE_DOCS_COLLECTION,
  version: 1,
  tables: {
    rule_docs: { valueSchema: RuleDocumentSchema },
  },
} as const

// ---------------------------------------------------------------------------
// Firestore REST v1 Serialization Helpers
// ---------------------------------------------------------------------------

type FirestoreValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { stringValue: string }
  | { timestampValue: string }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } }

interface FirestoreDocument {
  name?: string
  fields?: Record<string, FirestoreValue>
}

export class FirestoreHttpError extends Error {
  readonly status: number
  readonly responseBody: string

  constructor(status: number, responseBody: string, message?: string) {
    super(
      message ??
        `Firestore REST API error (HTTP ${status}): ${responseBody.slice(0, 300)}`,
    )
    this.name = 'FirestoreHttpError'
    this.status = status
    this.responseBody = responseBody
  }
}

function toFirestoreValue(value: unknown): FirestoreValue {
  if (value === null || value === undefined) {
    return { nullValue: null }
  }
  if (typeof value === 'boolean') {
    return { booleanValue: value }
  }
  if (typeof value === 'number') {
    if (Number.isInteger(value)) {
      return { integerValue: String(value) }
    }
    return { doubleValue: value }
  }
  if (typeof value === 'string') {
    return { stringValue: value }
  }
  if (Array.isArray(value)) {
    return {
      arrayValue: {
        values: value.map((item) => toFirestoreValue(item)),
      },
    }
  }
  if (typeof value === 'object') {
    const fields: Record<string, FirestoreValue> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v)
      }
    }
    return { mapValue: { fields } }
  }
  return { stringValue: String(value) }
}

function fromFirestoreValue(value: FirestoreValue): unknown {
  if ('nullValue' in value) return null
  if ('booleanValue' in value) return value.booleanValue
  if ('integerValue' in value) return Number(value.integerValue)
  if ('doubleValue' in value) return value.doubleValue
  if ('stringValue' in value) return value.stringValue
  if ('timestampValue' in value) return value.timestampValue
  if ('arrayValue' in value) {
    return (value.arrayValue.values ?? []).map((item) =>
      fromFirestoreValue(item),
    )
  }
  if ('mapValue' in value) {
    const result: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value.mapValue.fields ?? {})) {
      result[k] = fromFirestoreValue(v)
    }
    return result
  }
  return null
}

function toFirestoreFields(record: object): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {}
  for (const [k, v] of Object.entries(record)) {
    if (v !== undefined) {
      fields[k] = toFirestoreValue(v)
    }
  }
  return fields
}

function fromFirestoreDocument(doc: FirestoreDocument): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(doc.fields ?? {})) {
    result[k] = fromFirestoreValue(v)
  }
  return result
}

// ---------------------------------------------------------------------------
// Internal Local & Firestore Backends
// ---------------------------------------------------------------------------

interface PersistedFileState {
  version: 2
  docs: Record<string, RuleDocument>
}

class LocalRuleDocBackend {
  private readonly storageDomain?: StorageDomainFacilityLike
  private readonly filePath: string
  private domainHandle: StorageDomainHandleLike | null = null
  private fileDocs = new Map<string, RuleDocument>()
  private opened = false

  constructor(opts: {
    storageDomain?: StorageDomainFacilityLike
    filePath?: string
    dshHome?: string
  }) {
    this.storageDomain = opts.storageDomain
    const homeBase =
      opts.dshHome ??
      process.env.DSH_HOME ??
      path.join(os.homedir(), '.dsh')
    this.filePath =
      opts.filePath ??
      path.join(homeBase, 'storages', STORAGE_DOMAIN, 'rule-docs.json')
  }

  async init(): Promise<void> {
    if (this.opened) return

    if (this.storageDomain) {
      this.domainHandle = await this.storageDomain.open(RULE_DOCS_DOMAIN_SPEC)
      this.opened = true
      return
    }

    this.fileDocs.clear()
    try {
      const raw = await readFile(this.filePath, 'utf8')
      const parsed = JSON.parse(raw) as Partial<PersistedFileState>
      if (parsed.docs && typeof parsed.docs === 'object') {
        for (const [id, val] of Object.entries(parsed.docs)) {
          const valid = RuleDocumentSchema.safeParse(val)
          if (valid.success) {
            this.fileDocs.set(id, valid.data)
          }
        }
      }
    } catch (err) {
      const code = (err as NodeJS.ErrnoException | undefined)?.code
      if (code !== 'ENOENT') {
        // Ignore unreadable/corrupt file and start cleanly with empty store.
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

  private async flushFile(): Promise<void> {
    const dir = path.dirname(this.filePath)
    await mkdir(dir, { recursive: true })
    const payload: PersistedFileState = {
      version: 2,
      docs: Object.fromEntries(this.fileDocs.entries()),
    }
    const tmpPath = `${this.filePath}.tmp.${process.pid}.${Date.now()}`
    await writeFile(tmpPath, JSON.stringify(payload, null, 2), 'utf8')
    await rename(tmpPath, this.filePath)
  }

  async listAll(): Promise<RuleDocument[]> {
    if (this.domainHandle) {
      const table = this.domainHandle.table<RuleDocument>('rule_docs')
      const result: RuleDocument[] = []
      for (const [, val] of table.entries()) {
        const parsed = RuleDocumentSchema.safeParse(val)
        if (parsed.success) result.push(parsed.data)
      }
      return result
    }
    return Array.from(this.fileDocs.values())
  }

  async get(id: string): Promise<RuleDocument | null> {
    if (this.domainHandle) {
      const table = this.domainHandle.table<RuleDocument>('rule_docs')
      const raw = table.get(id)
      if (!raw) return null
      const parsed = RuleDocumentSchema.safeParse(raw)
      return parsed.success ? parsed.data : null
    }
    return this.fileDocs.get(id) ?? null
  }

  async put(doc: RuleDocument): Promise<void> {
    if (this.domainHandle) {
      const table = this.domainHandle.table<RuleDocument>('rule_docs')
      await table.put(doc.id, doc)
      return
    }
    this.fileDocs.set(doc.id, doc)
    await this.flushFile()
  }

  async delete(id: string): Promise<boolean> {
    if (this.domainHandle) {
      const table = this.domainHandle.table<RuleDocument>('rule_docs')
      return table.delete(id)
    }
    const existed = this.fileDocs.delete(id)
    if (existed) {
      await this.flushFile()
    }
    return existed
  }
}

class FirestoreRuleDocBackend {
  private readonly baseUrl: string
  private readonly tokenProvider: AccessTokenProvider
  private readonly fetchImpl: typeof fetch
  private readonly timeoutMs: number

  constructor(opts: {
    projectId: string
    database?: string
    tokenProvider: AccessTokenProvider
    fetchImpl?: typeof fetch
    timeoutMs?: number
  }) {
    const database = opts.database?.trim() || '(default)'
    this.baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(opts.projectId)}/databases/${encodeURIComponent(database)}/documents`
    this.tokenProvider = opts.tokenProvider
    this.fetchImpl = opts.fetchImpl ?? globalThis.fetch
    this.timeoutMs = opts.timeoutMs ?? 10_000
  }

  private async request<T>(
    url: string,
    init: { method: string; body?: string },
  ): Promise<T> {
    const token = await this.tokenProvider.getToken()
    const response = await this.fetchImpl(url, {
      method: init.method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(init.body ? { body: init.body } : {}),
      signal: AbortSignal.timeout(this.timeoutMs),
    })

    if (!response.ok) {
      const bodyText = await response.text().catch(() => '')
      throw new FirestoreHttpError(response.status, bodyText)
    }

    const text = await response.text()
    if (!text) return {} as T
    return JSON.parse(text) as T
  }

  async probe(): Promise<void> {
    const url = `${this.baseUrl}/${FIRESTORE_RULE_DOCS_COLLECTION}?pageSize=1`
    await this.request<unknown>(url, { method: 'GET' })
  }

  async listAll(): Promise<RuleDocument[]> {
    const rawDocs: FirestoreDocument[] = []
    let pageToken: string | undefined

    do {
      const params = new URLSearchParams({ pageSize: '200' })
      if (pageToken) params.set('pageToken', pageToken)
      const url = `${this.baseUrl}/${FIRESTORE_RULE_DOCS_COLLECTION}?${params.toString()}`
      const res = await this.request<{
        documents?: FirestoreDocument[]
        nextPageToken?: string
      }>(url, { method: 'GET' })

      if (res.documents) {
        rawDocs.push(...res.documents)
      }
      pageToken = res.nextPageToken
    } while (pageToken)

    const result: RuleDocument[] = []
    for (const raw of rawDocs) {
      const parsed = RuleDocumentSchema.safeParse(fromFirestoreDocument(raw))
      if (parsed.success) {
        result.push(parsed.data)
      }
    }
    return result
  }

  async get(id: string): Promise<RuleDocument | null> {
    const url = `${this.baseUrl}/${FIRESTORE_RULE_DOCS_COLLECTION}/${encodeURIComponent(id)}`
    try {
      const doc = await this.request<FirestoreDocument>(url, { method: 'GET' })
      const parsed = RuleDocumentSchema.safeParse(fromFirestoreDocument(doc))
      return parsed.success ? parsed.data : null
    } catch (err) {
      if (err instanceof FirestoreHttpError && err.status === 404) {
        return null
      }
      throw err
    }
  }

  async put(doc: RuleDocument): Promise<void> {
    const body = JSON.stringify({ fields: toFirestoreFields(doc) })
    const byteLength = Buffer.byteLength(body, 'utf8')
    if (byteLength > FIRESTORE_MAX_DOC_BYTES) {
      throw new Error(
        `FIRESTORE_DOC_TOO_LARGE: Document "${doc.id}" is ${byteLength} bytes (limit ${FIRESTORE_MAX_DOC_BYTES} bytes).`,
      )
    }
    const url = `${this.baseUrl}/${FIRESTORE_RULE_DOCS_COLLECTION}/${encodeURIComponent(doc.id)}`
    await this.request<FirestoreDocument>(url, {
      method: 'PATCH',
      body,
    })
  }

  async delete(id: string): Promise<boolean> {
    const existing = await this.get(id)
    if (!existing) return false
    const url = `${this.baseUrl}/${FIRESTORE_RULE_DOCS_COLLECTION}/${encodeURIComponent(id)}`
    await this.request<unknown>(url, { method: 'DELETE' })
    return true
  }
}

// ---------------------------------------------------------------------------
// HybridRuleDocStore (Public RuleDocStore Implementation)
// ---------------------------------------------------------------------------

export interface HybridRuleDocStoreOptions {
  config?: PluginConfig
  storageDomain?: StorageDomainFacilityLike
  filePath?: string
  dshHome?: string
  tokenProvider?: AccessTokenProvider
  fetchImpl?: typeof fetch
  firestoreTimeoutMs?: number
}

function shouldFallbackFromFirestore(err: unknown): boolean {
  if (err instanceof FirestoreHttpError) {
    return err.status === 403 || err.status === 404 || err.status >= 500
  }
  if (err instanceof Error && err.message.startsWith('FIRESTORE_DOC_TOO_LARGE:')) {
    return true
  }
  return true
}

function applyDocFilter(
  docs: RuleDocument[],
  filter?: {
    targetLang?: string
    sourceLang?: string
    enabledOnly?: boolean
  },
): RuleDocument[] {
  const targetLang = filter?.targetLang
    ? normalizeLangCode(filter.targetLang)
    : undefined
  const sourceLang = filter?.sourceLang
    ? normalizeLangCode(filter.sourceLang)
    : undefined

  return docs
    .filter((doc) => {
      if (filter?.enabledOnly && !doc.enabled) return false
      if (targetLang && normalizeLangCode(doc.targetLang) !== targetLang) {
        return false
      }
      if (
        sourceLang &&
        sourceLang !== 'auto' &&
        sourceLang !== 'all' &&
        normalizeLangCode(doc.sourceLang) !== 'auto' &&
        normalizeLangCode(doc.sourceLang) !== 'all' &&
        normalizeLangCode(doc.sourceLang) !== sourceLang
      ) {
        return false
      }
      return true
    })
    .sort((a, b) => {
      if (a.role !== b.role) return a.role === 'rule' ? -1 : 1
      return b.updatedAt.localeCompare(a.updatedAt)
    })
}

/**
 * Document-first rule store (`RuleDocStore`) with Firestore REST v1 primary
 * backend (`gaip_translation_rule_docs`) and automatic fallback to local
 * persistence (`ctx.storage.domain` or atomic JSON file under `$DSH_HOME/storages/`).
 *
 * Always starts empty with no seeded mock data.
 */
export class HybridRuleDocStore implements RuleDocStore {
  private readonly storageMode: 'auto' | 'firestore' | 'local'
  private readonly gcpProjectId?: string
  private readonly firestoreDatabase?: string
  private readonly tokenProvider: AccessTokenProvider
  private readonly fetchImpl?: typeof fetch
  private readonly firestoreTimeoutMs?: number

  private readonly localBackend: LocalRuleDocBackend
  private firestoreBackend: FirestoreRuleDocBackend | null = null
  private backendKind: RuleStoreBackendKind = 'local'
  private initialized = false
  private readonly listeners = new Set<() => void>()

  constructor(options: HybridRuleDocStoreOptions = {}) {
    const cfg = options.config ?? {}
    this.storageMode = cfg.storageMode ?? 'auto'
    this.gcpProjectId =
      cfg.gcpProjectId?.trim() ||
      process.env.GCP_PROJECT_ID?.trim() ||
      process.env.GOOGLE_CLOUD_PROJECT?.trim() ||
      undefined
    this.firestoreDatabase =
      cfg.firestoreDatabase?.trim() ||
      process.env.FIRESTORE_DATABASE?.trim() ||
      '(default)'
    this.tokenProvider =
      options.tokenProvider ??
      new AccessTokenProvider({ fetchImpl: options.fetchImpl })
    this.fetchImpl = options.fetchImpl
    this.firestoreTimeoutMs = options.firestoreTimeoutMs

    this.localBackend = new LocalRuleDocBackend({
      storageDomain: options.storageDomain,
      filePath: options.filePath,
      dshHome: options.dshHome,
    })
  }

  async init(): Promise<void> {
    if (this.initialized) return

    if (this.storageMode !== 'local' && this.gcpProjectId) {
      const candidate = new FirestoreRuleDocBackend({
        projectId: this.gcpProjectId,
        database: this.firestoreDatabase,
        tokenProvider: this.tokenProvider,
        fetchImpl: this.fetchImpl,
        timeoutMs: this.firestoreTimeoutMs,
      })

      try {
        await candidate.probe()
        this.firestoreBackend = candidate
        this.backendKind = 'firestore'
        this.initialized = true
        return
      } catch (err) {
        if (this.storageMode === 'firestore' && !shouldFallbackFromFirestore(err)) {
          throw err
        }
        // Automatically fall back to local backend (e.g., HTTP 403 SERVICE_DISABLED, 404, network error).
      }
    }

    await this.localBackend.init()
    this.firestoreBackend = null
    this.backendKind = 'local'
    this.initialized = true
  }

  async close(): Promise<void> {
    if (!this.initialized) return
    this.initialized = false
    this.firestoreBackend = null
    return this.localBackend.close()
  }

  getBackendKind(): RuleStoreBackendKind {
    return this.backendKind
  }

  private async ensureInitialized(): Promise<void> {
    if (!this.initialized) {
      await this.init()
    }
  }

  private async fallbackToLocal(): Promise<void> {
    this.firestoreBackend = null
    this.backendKind = 'local'
    await this.localBackend.init()
  }

  private emitChange(): void {
    for (const listener of this.listeners) {
      try {
        listener()
      } catch {
        // Isolate listener failures so other subscribers still receive updates.
      }
    }
  }

  async listDocs(filter?: {
    targetLang?: string
    sourceLang?: string
    enabledOnly?: boolean
  }): Promise<RuleDocument[]> {
    await this.ensureInitialized()
    let docs: RuleDocument[]
    if (this.firestoreBackend) {
      try {
        docs = await this.firestoreBackend.listAll()
      } catch (err) {
        if (!shouldFallbackFromFirestore(err)) throw err
        await this.fallbackToLocal()
        docs = await this.localBackend.listAll()
      }
    } else {
      docs = await this.localBackend.listAll()
    }
    return applyDocFilter(docs, filter)
  }

  async listSummaries(filter?: {
    targetLang?: string
    sourceLang?: string
  }): Promise<RuleDocSummary[]> {
    const docs = await this.listDocs(filter)
    return docs.map(toRuleDocSummary)
  }

  async getDoc(id: string): Promise<RuleDocument | null> {
    await this.ensureInitialized()
    if (this.firestoreBackend) {
      try {
        return await this.firestoreBackend.get(id)
      } catch (err) {
        if (!shouldFallbackFromFirestore(err)) throw err
        await this.fallbackToLocal()
      }
    }
    return this.localBackend.get(id)
  }

  async upsertDoc(doc: RuleDocument): Promise<RuleDocument> {
    await this.ensureInitialized()
    const validated = RuleDocumentSchema.parse(doc)

    if (this.firestoreBackend) {
      try {
        await this.firestoreBackend.put(validated)
        this.emitChange()
        return validated
      } catch (err) {
        if (!shouldFallbackFromFirestore(err)) throw err
        await this.fallbackToLocal()
      }
    }

    await this.localBackend.put(validated)
    this.emitChange()
    return validated
  }

  async setEnabled(
    id: string,
    enabled: boolean,
    actorEmail: string,
  ): Promise<RuleDocument | null> {
    await this.ensureInitialized()
    const existing = await this.getDoc(id)
    if (!existing) return null

    const updated = RuleDocumentSchema.parse({
      ...existing,
      enabled,
      updatedBy: actorEmail.trim() || existing.updatedBy,
      updatedAt: new Date().toISOString(),
    })

    return this.upsertDoc(updated)
  }

  async deleteDoc(id: string): Promise<boolean> {
    await this.ensureInitialized()
    let deleted: boolean
    if (this.firestoreBackend) {
      try {
        deleted = await this.firestoreBackend.delete(id)
      } catch (err) {
        if (!shouldFallbackFromFirestore(err)) throw err
        await this.fallbackToLocal()
        deleted = await this.localBackend.delete(id)
      }
    } else {
      deleted = await this.localBackend.delete(id)
    }

    if (deleted) {
      this.emitChange()
    }
    return deleted
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
}
