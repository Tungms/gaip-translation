import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseTextRuleDocument } from '../src/rules/index.ts'
import {
  AccessTokenProvider,
  HybridRuleDocStore,
  type StorageDomainFacilityLike,
  type StorageDomainHandleLike,
  type StorageKvTableLike,
} from '../src/storage/index.ts'

function createSampleDoc(overrides?: {
  id?: string
  title?: string
  targetLang?: string
  sourceLang?: string
  role?: 'rule' | 'reference'
  enabled?: boolean
  markdown?: string
}) {
  return parseTextRuleDocument(
    overrides?.markdown ??
      `## 1. Quy ước\nGiữ nguyên tên thương hiệu.\n\n## 2. Glossary\n| Tiếng Việt | Tiếng Anh |\n| --- | --- |\n| Cầu Vàng | Golden Bridge |`,
    {
      id: overrides?.id ?? 'doc-1',
      title: overrides?.title ?? 'Guide Việt-Anh',
      fileName: 'guide-vi-en.md',
      sourceLang: overrides?.sourceLang ?? 'vi',
      targetLang: overrides?.targetLang ?? 'en',
      role: overrides?.role ?? 'rule',
      enabled: overrides?.enabled ?? true,
      actorEmail: 'admin@sungroup.com.vn',
    },
  )
}

function createMockStorageDomain(): {
  facility: StorageDomainFacilityLike
  getOpenCount: () => number
  getCloseCount: () => number
} {
  const tables = new Map<string, Map<string, unknown>>()
  let isOpen = false
  let openCount = 0
  let closeCount = 0

  const facility: StorageDomainFacilityLike = {
    async open(spec) {
      if (isOpen) {
        throw new Error(`DomainError [already-open]: ${spec.name}`)
      }
      isOpen = true
      openCount++

      const handle: StorageDomainHandleLike = {
        name: spec.name,
        table<V = unknown>(name: string): StorageKvTableLike<V> {
          let map = tables.get(name)
          if (!map) {
            map = new Map<string, unknown>()
            tables.set(name, map)
          }
          return {
            get: (k) => map!.get(k) as V | undefined,
            entries: () => map!.entries() as IterableIterator<[string, V]>,
            keys: () => map!.keys(),
            get size() {
              return map!.size
            },
            async put(k, v) {
              map!.set(k, v)
            },
            async delete(k) {
              return map!.delete(k)
            },
            async deleteMany(keys) {
              let count = 0
              for (const k of keys) {
                if (map!.delete(k)) count++
              }
              return count
            },
          }
        },
        async close() {
          isOpen = false
          closeCount++
        },
      }
      return handle
    },
  }

  return {
    facility,
    getOpenCount: () => openCount,
    getCloseCount: () => closeCount,
  }
}

describe('HybridRuleDocStore', () => {
  const tempDirs: string[] = []

  afterEach(async () => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!
      await rm(dir, { recursive: true, force: true })
    }
  })

  async function makeTempFilePath(): Promise<string> {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'gaip-rule-docs-'))
    tempDirs.push(dir)
    return path.join(dir, 'storages', 'gaip_translation_rules', 'rule-docs.json')
  }

  it('starts completely empty and supports full CRUD, replace preserving ID, and onChange', async () => {
    const filePath = await makeTempFilePath()
    const store = new HybridRuleDocStore({
      config: { storageMode: 'local' },
      filePath,
    })

    await store.init()
    expect(store.getBackendKind()).toBe('local')
    expect(await store.listDocs()).toEqual([])
    expect(await store.listSummaries()).toEqual([])

    let changeEvents = 0
    const unsub = store.onChange(() => {
      changeEvents++
    })

    const doc1 = createSampleDoc({ id: 'doc-vi-en', title: 'Guide V1' })
    await store.upsertDoc(doc1)
    expect(changeEvents).toBe(1)

    const fetched = await store.getDoc('doc-vi-en')
    expect(fetched?.title).toBe('Guide V1')

    // Replace preserving ID
    const doc1V2 = createSampleDoc({ id: 'doc-vi-en', title: 'Guide V2' })
    await store.upsertDoc(doc1V2)
    expect(changeEvents).toBe(2)

    const summaries = await store.listSummaries({ targetLang: 'en' })
    expect(summaries).toHaveLength(1)
    expect(summaries[0]).toMatchObject({
      id: 'doc-vi-en',
      title: 'Guide V2',
      enabled: true,
      termsCount: 1,
    })

    // Toggle enabled
    const toggled = await store.setEnabled('doc-vi-en', false, 'lead@sungroup.com.vn')
    expect(toggled?.enabled).toBe(false)
    expect(toggled?.updatedBy).toBe('lead@sungroup.com.vn')
    expect(changeEvents).toBe(3)
    expect(await store.listDocs({ enabledOnly: true })).toEqual([])

    // Delete
    expect(await store.deleteDoc('doc-vi-en')).toBe(true)
    expect(changeEvents).toBe(4)
    expect(await store.deleteDoc('doc-vi-en')).toBe(false)
    expect(changeEvents).toBe(4)

    unsub()
    await store.upsertDoc(createSampleDoc({ id: 'doc-after-unsub' }))
    expect(changeEvents).toBe(4)

    // Verify persistence across restart
    await store.close()
    const reloaded = new HybridRuleDocStore({
      config: { storageMode: 'local' },
      filePath,
    })
    await reloaded.init()
    expect((await reloaded.getDoc('doc-after-unsub'))?.id).toBe('doc-after-unsub')
    await reloaded.close()
  })

  it('falls back cleanly to Local when Firestore returns HTTP 403 SERVICE_DISABLED', async () => {
    const filePath = await makeTempFilePath()
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 403,
            status: 'PERMISSION_DENIED',
            message: 'Cloud Firestore API has not been used (SERVICE_DISABLED)',
          },
        }),
        { status: 403 },
      ),
    )

    const store = new HybridRuleDocStore({
      config: {
        storageMode: 'auto',
        gcpProjectId: 'sgr-hack-agentcore',
      },
      filePath,
      tokenProvider: new AccessTokenProvider({ envToken: 'fake-token' }),
      fetchImpl: fetchMock,
    })

    await store.init()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(store.getBackendKind()).toBe('local')

    const saved = await store.upsertDoc(createSampleDoc({ id: 'doc-fallback' }))
    expect(saved.id).toBe('doc-fallback')
    expect((await store.getDoc('doc-fallback'))?.id).toBe('doc-fallback')
    await store.close()
  })

  it('falls back to Local when an oversized document exceeds the 850 KB Firestore limit', async () => {
    const filePath = await makeTempFilePath()
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ documents: [] }), { status: 200 }),
    )

    const store = new HybridRuleDocStore({
      config: {
        storageMode: 'auto',
        gcpProjectId: 'sgr-hack-agentcore',
      },
      filePath,
      tokenProvider: new AccessTokenProvider({ envToken: 'fake-token' }),
      fetchImpl: fetchMock,
    })

    await store.init()
    expect(store.getBackendKind()).toBe('firestore')

    const hugeMarkdown = `# Oversized Guide\n\n${'A'.repeat(900 * 1024)}`
    const hugeDoc = createSampleDoc({ id: 'doc-huge', markdown: hugeMarkdown })
    await store.upsertDoc(hugeDoc)

    expect(store.getBackendKind()).toBe('local')
    expect((await store.getDoc('doc-huge'))?.totalChars).toBe(hugeMarkdown.length)
    await store.close()
  })

  it('survives 3x hot-reload init -> close -> init without DomainError [already-open]', async () => {
    const mockDomain = createMockStorageDomain()
    const store = new HybridRuleDocStore({
      config: { storageMode: 'local' },
      storageDomain: mockDomain.facility,
    })

    for (let cycle = 1; cycle <= 3; cycle++) {
      await store.init()
      expect(store.getBackendKind()).toBe('local')
      await store.upsertDoc(createSampleDoc({ id: `doc-cycle-${cycle}` }))
      const docs = await store.listDocs()
      expect(docs).toHaveLength(cycle)
      await store.close()
    }

    expect(mockDomain.getOpenCount()).toBe(3)
    expect(mockDomain.getCloseCount()).toBe(3)
  })
})
