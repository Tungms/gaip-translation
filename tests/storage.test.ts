import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  AccessTokenProvider,
  FIRESTORE_AUDIT_COLLECTION,
  FIRESTORE_RULES_COLLECTION,
  HybridRuleStore,
  type FirestoreDocument,
  type StorageDomainFacilityLike,
  type StorageDomainHandleLike,
  type StorageKvTableLike,
} from '../src/storage/index.ts'

/**
 * In-memory mock of Firestore REST v1 supporting list, get, patch, and delete
 * for `gaip_translation_rules` and `gaip_translation_audit`.
 */
function createMockFirestoreFetch(projectId: string) {
  const collections = new Map<string, Map<string, FirestoreDocument>>([
    [FIRESTORE_RULES_COLLECTION, new Map()],
    [FIRESTORE_AUDIT_COLLECTION, new Map()],
  ])

  const prefix = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/`

  const fetchImpl: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.toString()
    const method = (init?.method ?? 'GET').toUpperCase()

    if (!url.startsWith(prefix)) {
      return new Response('Unexpected URL', { status: 404 })
    }

    const relative = url.slice(prefix.length)
    const [pathPart] = relative.split('?')
    const segments = pathPart.split('/').map((s) => decodeURIComponent(s))
    const colName = segments[0]
    const docId = segments[1]

    const col = collections.get(colName)
    if (!col) {
      return new Response(JSON.stringify({ error: { message: 'Unknown collection' } }), {
        status: 404,
      })
    }

    if (method === 'GET' && !docId) {
      return new Response(
        JSON.stringify({
          documents: Array.from(col.values()),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }

    if (method === 'GET' && docId) {
      const doc = col.get(docId)
      if (!doc) {
        return new Response(JSON.stringify({ error: { code: 404, message: 'NOT_FOUND' } }), {
          status: 404,
        })
      }
      return new Response(JSON.stringify(doc), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    if (method === 'PATCH' && docId) {
      const body = JSON.parse(String(init?.body ?? '{}')) as FirestoreDocument
      const stored: FirestoreDocument = {
        name: `projects/${projectId}/databases/(default)/documents/${colName}/${docId}`,
        fields: body.fields ?? {},
      }
      col.set(docId, stored)
      return new Response(JSON.stringify(stored), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    if (method === 'DELETE' && docId) {
      col.delete(docId)
      return new Response('{}', {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    return new Response('Method Not Allowed', { status: 405 })
  }

  return { fetchImpl, collections }
}

/**
 * Strict mock of `@deepseek-ai/dsh-storage-domain` enforcing single-open per domain name
 * (`DomainError [already-open]`) and async `close()`.
 */
function createStrictMockStorageDomain() {
  const persistedTables = new Map<string, Map<string, unknown>>()
  const openDomains = new Set<string>()
  let closeCalls = 0

  const facility: StorageDomainFacilityLike = {
    async open(spec) {
      if (openDomains.has(spec.name)) {
        const err = new Error(`Domain "${spec.name}" is already open`)
        err.name = 'DomainError'
        throw err
      }
      openDomains.add(spec.name)

      for (const tableName of Object.keys(spec.tables)) {
        const key = `${spec.name}:${tableName}`
        if (!persistedTables.has(key)) {
          persistedTables.set(key, new Map())
        }
      }

      const handle: StorageDomainHandleLike = {
        name: spec.name,
        table<V>(name: string): StorageKvTableLike<V> {
          const store = persistedTables.get(`${spec.name}:${name}`) as Map<string, V>
          return {
            get: (k) => store.get(k),
            entries: () => new Map(store).entries(),
            keys: () => new Map(store).keys(),
            get size() {
              return store.size
            },
            async put(k, v) {
              store.set(k, v)
            },
            async delete(k) {
              return store.delete(k)
            },
            async deleteMany(keys) {
              let count = 0
              for (const k of keys) {
                if (store.delete(k)) count += 1
              }
              return count
            },
          }
        },
        async close() {
          // Simulate asynchronous unit release to verify caller awaits close().
          await Promise.resolve()
          closeCalls += 1
          openDomains.delete(spec.name)
        },
      }

      return handle
    },
  }

  return {
    facility,
    getCloseCalls: () => closeCalls,
    isOpen: (name: string) => openDomains.has(name),
  }
}

describe('AccessTokenProvider', () => {
  it('returns explicit envToken without calling metadata server', async () => {
    const fetchSpy = vi.fn()
    const provider = new AccessTokenProvider({
      envToken: 'test-token-123',
      fetchImpl: fetchSpy as unknown as typeof fetch,
    })

    expect(await provider.getToken()).toBe('test-token-123')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('fetches from metadata server with Metadata-Flavor header and caches minus 60s', async () => {
    let nowMs = 1_000_000
    let callCount = 0

    const fetchImpl: typeof fetch = async (_url, init) => {
      callCount += 1
      const headers = init?.headers as Record<string, string>
      expect(headers['Metadata-Flavor']).toBe('Google')
      return new Response(
        JSON.stringify({ access_token: `tok-${callCount}`, expires_in: 120 }),
        { status: 200 },
      )
    }

    const provider = new AccessTokenProvider({
      envToken: '',
      fetchImpl,
      now: () => nowMs,
    })

    expect(await provider.getToken()).toBe('tok-1')
    nowMs += 30_000 // still within 60s cached window
    expect(await provider.getToken()).toBe('tok-1')
    expect(callCount).toBe(1)

    nowMs += 35_000 // past 60s buffer -> refresh
    expect(await provider.getToken()).toBe('tok-2')
    expect(callCount).toBe(2)
  })
})

describe('HybridRuleStore with Mock Firestore REST v1', () => {
  it('performs full CRUD, context management, glossary import, audit log, and onChange callbacks', async () => {
    const projectId = 'sgr-hack-agentcore'
    const { fetchImpl } = createMockFirestoreFetch(projectId)
    const tokenProvider = new AccessTokenProvider({ envToken: 'mock-adc-token' })

    const store = new HybridRuleStore({
      config: { storageMode: 'auto', gcpProjectId: projectId },
      tokenProvider,
      fetchImpl,
    })

    const onChangeSpy = vi.fn()
    const unsub = store.onChange(onChangeSpy)

    await store.init()
    expect(store.getBackendKind()).toBe('firestore')

    // Seeded defaults: en & vi
    const seeded = await store.listLanguages()
    expect(seeded.map((r) => r.langCode)).toEqual(['en', 'vi'])

    // Create new language: ko
    const created = await store.upsertLanguage(
      {
        langCode: 'Korean',
        displayName: 'Tiếng Hàn (한국어)',
        enabled: true,
        styleGuidelines: ['Dùng kính ngữ lịch sự chuẩn mực.'],
        formattingRules: [],
        doNotUse: [],
        glossary: [
          {
            id: 'ko-1',
            source: 'Sun Group',
            target: 'Sun Group',
            keepOriginal: true,
            caseSensitive: true,
          },
        ],
        examples: [],
        contexts: [],
        updatedBy: 'ignored',
        updatedAt: 'ignored',
      },
      'editor@sungroup.com.vn',
    )
    expect(created.langCode).toBe('ko')
    expect(created.updatedBy).toBe('editor@sungroup.com.vn')
    expect((await store.getLanguage('ko'))?.displayName).toBe('Tiếng Hàn (한국어)')

    // Upsert Tier 2 context
    const withCtx = await store.upsertContext(
      'ko',
      {
        id: 'tourism',
        name: 'Du lịch Hàn Quốc',
        triggerKeywords: ['du lịch', 'tour'],
        extraStyleGuidelines: ['Tôn vinh trải nghiệm nghỉ dưỡng biển đảo.'],
        extraFormattingRules: [],
        glossaryOverrides: [],
        doNotUseOverrides: [],
        examples: [],
        updatedBy: 'ignored',
        updatedAt: 'ignored',
      },
      'lead@sungroup.com.vn',
    )
    expect(withCtx.contexts).toHaveLength(1)
    expect(withCtx.contexts[0].id).toBe('tourism')

    // Import glossary into Tier 2 context
    const importStats = await store.importGlossary(
      'ko',
      'tourism',
      [
        {
          id: 'imp-1',
          source: 'Cầu Hôn',
          target: '키스 브리지',
          keepOriginal: false,
          caseSensitive: false,
        },
      ],
      'merge',
      'editor@sungroup.com.vn',
    )
    expect(importStats).toEqual({ added: 1, updated: 0, skipped: 0, total: 1 })

    // Delete Tier 2 context
    const afterDelCtx = await store.deleteContext('ko', 'tourism', 'lead@sungroup.com.vn')
    expect(afterDelCtx?.contexts).toHaveLength(0)

    // Delete language
    expect(await store.deleteLanguage('ko', 'admin@sungroup.com.vn')).toBe(true)
    expect(await store.getLanguage('ko')).toBeNull()

    // Audit log recorded all 5 write operations, newest first
    const audit = await store.listAudit(10)
    expect(audit).toHaveLength(5)
    expect(audit.map((a) => a.action)).toContain('create')
    expect(audit.map((a) => a.action)).toContain('import')
    expect(audit.map((a) => a.action)).toContain('delete')

    // onChange fired 5 times, and stops after unsub()
    expect(onChangeSpy).toHaveBeenCalledTimes(5)
    unsub()
    await store.deleteLanguage('vi', 'admin@sungroup.com.vn')
    expect(onChangeSpy).toHaveBeenCalledTimes(5)

    await store.close()
  })
})

describe('HybridRuleStore automatic fallback to local storage', () => {
  it('falls back cleanly to local storage when Firestore returns HTTP 403 SERVICE_DISABLED', async () => {
    const mockDomain = createStrictMockStorageDomain()
    const warnings: string[] = []

    const fetch403: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          error: {
            code: 403,
            status: 'PERMISSION_DENIED',
            message: 'Cloud Firestore API has not been used in project before or it is disabled (SERVICE_DISABLED).',
          },
        }),
        { status: 403 },
      )

    const store = new HybridRuleStore({
      config: { storageMode: 'auto', gcpProjectId: 'sgr-hack-agentcore' },
      storageDomain: mockDomain.facility,
      tokenProvider: new AccessTokenProvider({ envToken: 'valid-token' }),
      fetchImpl: fetch403,
      logger: { warn: (msg) => warnings.push(msg) },
    })

    await store.init()
    expect(store.getBackendKind()).toBe('local')
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain('HTTP 403')

    const langs = await store.listLanguages()
    expect(langs.map((l) => l.langCode)).toEqual(['en', 'vi'])

    await store.close()
  })

  it('falls back cleanly to local storage when Metadata Server is unreachable', async () => {
    const mockDomain = createStrictMockStorageDomain()
    const warnings: string[] = []

    const failingFetch: typeof fetch = async () => {
      throw new Error('connect ECONNREFUSED 169.254.169.254:80')
    }

    const store = new HybridRuleStore({
      config: { storageMode: 'auto', gcpProjectId: 'sgr-hack-agentcore' },
      storageDomain: mockDomain.facility,
      tokenProvider: new AccessTokenProvider({
        envToken: '',
        fetchImpl: failingFetch,
      }),
      fetchImpl: failingFetch,
      logger: { warn: (msg) => warnings.push(msg) },
    })

    await store.init()
    expect(store.getBackendKind()).toBe('local')
    expect(warnings).toHaveLength(1)
    expect(await store.getLanguage('en')).not.toBeNull()

    await store.close()
  })
})

describe('HybridRuleStore hot-reload lifecycle & file fallback', () => {
  const tempDirs: string[] = []

  afterEach(async () => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('supports init() -> close() -> init() repeated 3 times without DomainError [already-open]', async () => {
    const mockDomain = createStrictMockStorageDomain()

    for (let cycle = 1; cycle <= 3; cycle++) {
      const store = new HybridRuleStore({
        config: { storageMode: 'local' },
        storageDomain: mockDomain.facility,
      })

      await store.init()
      expect(mockDomain.isOpen('gaip_translation_rules')).toBe(true)

      const en = await store.getLanguage('en')
      expect(en).not.toBeNull()
      await store.upsertLanguage(
        {
          ...en!,
          displayName: `Tiếng Anh v${cycle}`,
        },
        `user${cycle}@sungroup.com.vn`,
      )

      await store.close()
      expect(mockDomain.isOpen('gaip_translation_rules')).toBe(false)
    }

    expect(mockDomain.getCloseCalls()).toBe(3)

    // Verify persisted state survived all 3 hot-reload cycles
    const verifyStore = new HybridRuleStore({
      config: { storageMode: 'local' },
      storageDomain: mockDomain.facility,
    })
    await verifyStore.init()
    expect((await verifyStore.getLanguage('en'))?.displayName).toBe('Tiếng Anh v3')
    expect((await verifyStore.listAudit(10)).length).toBe(3)
    await verifyStore.close()
  })

  it('persists to JSON file fallback when ctx.storage.domain is absent', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'gaip-trans-test-'))
    tempDirs.push(tmpDir)
    const stateFile = path.join(tmpDir, 'state.json')

    const store1 = new HybridRuleStore({
      config: { storageMode: 'local' },
      localFilePath: stateFile,
    })
    await store1.init()
    await store1.importGlossary(
      'vi',
      undefined,
      [
        {
          id: 'vi-new',
          source: 'Kiss Bridge',
          target: 'Cầu Hôn',
          keepOriginal: false,
          caseSensitive: false,
        },
      ],
      'merge',
      'local-user',
    )
    await store1.close()

    const store2 = new HybridRuleStore({
      config: { storageMode: 'local' },
      localFilePath: stateFile,
    })
    await store2.init()
    const viRule = await store2.getLanguage('vi')
    expect(viRule?.glossary.some((g) => g.source === 'Kiss Bridge')).toBe(true)
    expect((await store2.listAudit(10)).length).toBe(1)
    await store2.close()
  })
})
