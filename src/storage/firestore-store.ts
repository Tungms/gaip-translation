import {
  LanguageRuleSetSchema,
  RuleAuditEntrySchema,
  type LanguageRuleSet,
  type RuleAuditEntry,
} from '../types.ts'
import type { AccessTokenProvider } from './gcp-auth.ts'

export const FIRESTORE_RULES_COLLECTION = 'gaip_translation_rules' as const
export const FIRESTORE_AUDIT_COLLECTION = 'gaip_translation_audit' as const

export type FirestoreValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { stringValue: string }
  | { timestampValue: string }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } }

export interface FirestoreDocument {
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

export interface FirestoreStoreOptions {
  projectId: string
  database?: string
  tokenProvider: AccessTokenProvider
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

/**
 * Converts a plain JSON-compatible JavaScript value into a Firestore REST v1 `Value`.
 */
export function toFirestoreValue(value: unknown): FirestoreValue {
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

/**
 * Converts a Firestore REST v1 `Value` back into a plain JavaScript value.
 */
export function fromFirestoreValue(value: FirestoreValue): unknown {
  if ('nullValue' in value) return null
  if ('booleanValue' in value) return value.booleanValue
  if ('integerValue' in value) return Number(value.integerValue)
  if ('doubleValue' in value) return value.doubleValue
  if ('stringValue' in value) return value.stringValue
  if ('timestampValue' in value) return value.timestampValue
  if ('arrayValue' in value) {
    return (value.arrayValue.values ?? []).map((item) => fromFirestoreValue(item))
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

/**
 * Converts a plain record into Firestore document `fields`.
 */
export function toFirestoreFields(
  record: object,
): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {}
  for (const [k, v] of Object.entries(record)) {
    if (v !== undefined) {
      fields[k] = toFirestoreValue(v)
    }
  }
  return fields
}

/**
 * Converts a Firestore REST v1 document into a plain record.
 */
export function fromFirestoreDocument(
  doc: FirestoreDocument,
): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(doc.fields ?? {})) {
    result[k] = fromFirestoreValue(v)
  }
  return result
}

/**
 * Firestore REST v1 persistence adapter for `gaip_translation_rules` and `gaip_translation_audit`.
 */
export class FirestoreRuleBackend {
  private readonly baseUrl: string
  private readonly tokenProvider: AccessTokenProvider
  private readonly fetchImpl: typeof fetch
  private readonly timeoutMs: number

  constructor(options: FirestoreStoreOptions) {
    const database = options.database?.trim() || '(default)'
    this.baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(options.projectId)}/databases/${encodeURIComponent(database)}/documents`
    this.tokenProvider = options.tokenProvider
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch
    this.timeoutMs = options.timeoutMs ?? 10_000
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

  /**
   * Probes Firestore availability with a lightweight 1-document collection list call.
   * Throws `FirestoreHttpError` (e.g., HTTP 403 SERVICE_DISABLED or HTTP 404) when unavailable.
   */
  async probe(): Promise<void> {
    const url = `${this.baseUrl}/${FIRESTORE_RULES_COLLECTION}?pageSize=1`
    await this.request<unknown>(url, { method: 'GET' })
  }

  private async listCollectionDocs(
    collection: string,
  ): Promise<FirestoreDocument[]> {
    const docs: FirestoreDocument[] = []
    let pageToken: string | undefined

    do {
      const params = new URLSearchParams({ pageSize: '500' })
      if (pageToken) params.set('pageToken', pageToken)
      const url = `${this.baseUrl}/${collection}?${params.toString()}`
      const res = await this.request<{
        documents?: FirestoreDocument[]
        nextPageToken?: string
      }>(url, { method: 'GET' })

      if (res.documents) {
        docs.push(...res.documents)
      }
      pageToken = res.nextPageToken
    } while (pageToken)

    return docs
  }

  async listLanguages(): Promise<LanguageRuleSet[]> {
    const docs = await this.listCollectionDocs(FIRESTORE_RULES_COLLECTION)
    const result: LanguageRuleSet[] = []
    for (const doc of docs) {
      const parsed = LanguageRuleSetSchema.safeParse(fromFirestoreDocument(doc))
      if (parsed.success) {
        result.push(parsed.data)
      }
    }
    return result.sort((a, b) => a.langCode.localeCompare(b.langCode))
  }

  async getLanguage(langCode: string): Promise<LanguageRuleSet | null> {
    const url = `${this.baseUrl}/${FIRESTORE_RULES_COLLECTION}/${encodeURIComponent(langCode)}`
    try {
      const doc = await this.request<FirestoreDocument>(url, { method: 'GET' })
      const parsed = LanguageRuleSetSchema.safeParse(fromFirestoreDocument(doc))
      return parsed.success ? parsed.data : null
    } catch (err) {
      if (err instanceof FirestoreHttpError && err.status === 404) {
        return null
      }
      throw err
    }
  }

  async putLanguage(ruleSet: LanguageRuleSet): Promise<void> {
    const url = `${this.baseUrl}/${FIRESTORE_RULES_COLLECTION}/${encodeURIComponent(ruleSet.langCode)}`
    await this.request<FirestoreDocument>(url, {
      method: 'PATCH',
      body: JSON.stringify({
        fields: toFirestoreFields(ruleSet),
      }),
    })
  }

  async deleteLanguage(langCode: string): Promise<boolean> {
    const existing = await this.getLanguage(langCode)
    if (!existing) return false

    const url = `${this.baseUrl}/${FIRESTORE_RULES_COLLECTION}/${encodeURIComponent(langCode)}`
    await this.request<unknown>(url, { method: 'DELETE' })
    return true
  }

  async listAudit(limit?: number): Promise<RuleAuditEntry[]> {
    const docs = await this.listCollectionDocs(FIRESTORE_AUDIT_COLLECTION)
    const entries: RuleAuditEntry[] = []
    for (const doc of docs) {
      const parsed = RuleAuditEntrySchema.safeParse(fromFirestoreDocument(doc))
      if (parsed.success) {
        entries.push(parsed.data)
      }
    }
    entries.sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    return limit !== undefined ? entries.slice(0, Math.max(0, limit)) : entries
  }

  async putAudit(entry: RuleAuditEntry, maxEntries: number): Promise<void> {
    const url = `${this.baseUrl}/${FIRESTORE_AUDIT_COLLECTION}/${encodeURIComponent(entry.id)}`
    await this.request<FirestoreDocument>(url, {
      method: 'PATCH',
      body: JSON.stringify({
        fields: toFirestoreFields(entry),
      }),
    })

    if (maxEntries > 0) {
      const all = await this.listAudit()
      if (all.length > maxEntries) {
        const overflow = all.slice(maxEntries)
        for (const old of overflow) {
          const delUrl = `${this.baseUrl}/${FIRESTORE_AUDIT_COLLECTION}/${encodeURIComponent(old.id)}`
          await this.request<unknown>(delUrl, { method: 'DELETE' })
        }
      }
    }
  }

  async close(): Promise<void> {
    // Stateless HTTP client — nothing to tear down.
  }
}
