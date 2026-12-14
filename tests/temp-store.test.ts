import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { FileTempDocxStore } from '../src/docx/index.ts'

const createdDirs: string[] = []

async function createTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gaip-translation-temp-store-'))
  createdDirs.push(dir)
  return dir
}

afterEach(async () => {
  while (createdDirs.length > 0) {
    const dir = createdDirs.pop()
    if (dir) {
      await fs.rm(dir, { recursive: true, force: true })
    }
  }
})

describe('FileTempDocxStore', () => {
  it('saves and retrieves binary .docx payload with metadata', async () => {
    const baseDir = await createTempDir()
    const store = new FileTempDocxStore({ baseDir, ttlMs: 60_000 })
    const payload = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x11, 0x22, 0x33])

    const meta = await store.save(payload, 'report_en.docx')
    expect(meta.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)
    expect(meta.fileName).toBe('report_en.docx')
    expect(meta.sizeBytes).toBe(payload.byteLength)
    expect(meta.expiresAt).toBe(meta.createdAt + 60_000)

    const loaded = await store.get(meta.id)
    expect(loaded).not.toBeNull()
    expect(loaded?.meta.fileName).toBe('report_en.docx')
    expect(loaded?.buffer).toEqual(payload)
  })

  it('returns null for expired entries and cleans them up with cleanupExpired()', async () => {
    const baseDir = await createTempDir()
    let clock = 1_700_000_000_000
    const store = new FileTempDocxStore({
      baseDir,
      ttlMs: 10_000,
      now: () => clock,
    })

    const m1 = await store.save(new Uint8Array([1, 2, 3]), 'a.docx')
    const m2 = await store.save(new Uint8Array([4, 5, 6]), 'b.docx')

    // Advance past TTL
    clock += 15_000

    expect(await store.get(m1.id)).toBeNull()

    const removed = await store.cleanupExpired()
    expect(removed).toBe(1) // m1 already removed on get(), m2 removed here
    expect(await store.get(m2.id)).toBeNull()
  })

  it('rejects path traversal and non-UUID identifiers in get()', async () => {
    const baseDir = await createTempDir()
    const store = new FileTempDocxStore({ baseDir })

    expect(await store.get('../etc/passwd')).toBeNull()
    expect(await store.get('../../secret.docx')).toBeNull()
    expect(await store.get('..\\windows\\system32')).toBeNull()
    expect(await store.get('not-a-uuid')).toBeNull()
    expect(await store.get('00000000-0000-0000-0000-000000000000\0.docx')).toBeNull()
    expect(await store.get('')).toBeNull()
  })

  it('evicts oldest entries when maxTotalBytes is exceeded and supports cleanup timer', async () => {
    const baseDir = await createTempDir()
    let clock = 1_700_000_000_000
    const store = new FileTempDocxStore({
      baseDir,
      maxTotalBytes: 10,
      ttlMs: 60_000,
      now: () => {
        clock += 100
        return clock
      },
    })

    const first = await store.save(new Uint8Array(6), 'first.docx')
    const second = await store.save(new Uint8Array(6), 'second.docx')

    expect(await store.get(first.id)).toBeNull()
    expect(await store.get(second.id)).not.toBeNull()

    const stop = store.startCleanupTimer()
    stop()
  })
})
