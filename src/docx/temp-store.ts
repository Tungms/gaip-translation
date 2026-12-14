import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type { TempDocxMetadata, TempDocxStore } from '../types.ts'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000
const DEFAULT_MAX_TOTAL_BYTES = 200 * 1024 * 1024
const DEFAULT_CLEANUP_INTERVAL_MS = 30 * 60 * 1000

export interface FileTempDocxStoreOptions {
  baseDir?: string
  ttlMs?: number
  maxTotalBytes?: number
  cleanupIntervalMs?: number
  now?: () => number
}

function sanitizeStoredFileName(fileName: string): string {
  const base = fileName
    .trim()
    .replace(/^.*[\\/]/, '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 120)

  if (!base) return 'translation.docx'
  return base.toLowerCase().endsWith('.docx') ? base : `${base}.docx`
}

function isValidMetadata(value: unknown): value is TempDocxMetadata {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  return (
    typeof v.id === 'string' &&
    UUID_RE.test(v.id) &&
    typeof v.fileName === 'string' &&
    typeof v.filePath === 'string' &&
    typeof v.createdAt === 'number' &&
    typeof v.expiresAt === 'number' &&
    typeof v.sizeBytes === 'number'
  )
}

/**
 * File-backed temporary `.docx` store with strict UUID validation (anti-path-traversal),
 * TTL expiration, total-size cap eviction, and `.unref()` periodic cleanup timer.
 */
export class FileTempDocxStore implements TempDocxStore {
  readonly baseDir: string
  private readonly ttlMs: number
  private readonly maxTotalBytes: number
  private readonly cleanupIntervalMs: number
  private readonly now: () => number

  constructor(options: FileTempDocxStoreOptions = {}) {
    const defaultRoot = process.env.DSH_HOME || os.tmpdir()
    this.baseDir = path.resolve(
      options.baseDir ?? path.join(defaultRoot, 'storages', 'gaip_translation', 'tmp'),
    )
    this.ttlMs = Math.max(1, options.ttlMs ?? DEFAULT_TTL_MS)
    this.maxTotalBytes = Math.max(1, options.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES)
    this.cleanupIntervalMs = Math.max(1000, options.cleanupIntervalMs ?? DEFAULT_CLEANUP_INTERVAL_MS)
    this.now = options.now ?? (() => Date.now())
  }

  private resolveSafePath(id: string, ext: '.docx' | '.meta.json'): string | null {
    if (!UUID_RE.test(id)) return null
    const resolved = path.resolve(this.baseDir, `${id}${ext}`)
    const prefix = this.baseDir.endsWith(path.sep) ? this.baseDir : `${this.baseDir}${path.sep}`
    if (!resolved.startsWith(prefix)) return null
    return resolved
  }

  private async removeEntryFiles(id: string): Promise<void> {
    const docxPath = this.resolveSafePath(id, '.docx')
    const metaPath = this.resolveSafePath(id, '.meta.json')
    if (docxPath) {
      await fs.unlink(docxPath).catch(() => {})
    }
    if (metaPath) {
      await fs.unlink(metaPath).catch(() => {})
    }
  }

  private async readAllEntries(): Promise<TempDocxMetadata[]> {
    let fileNames: string[]
    try {
      fileNames = await fs.readdir(this.baseDir)
    } catch {
      return []
    }

    const entries: TempDocxMetadata[] = []
    for (const name of fileNames) {
      if (!name.endsWith('.meta.json')) continue
      const id = name.slice(0, -'.meta.json'.length)
      const metaPath = this.resolveSafePath(id, '.meta.json')
      if (!metaPath) continue
      try {
        const raw = await fs.readFile(metaPath, 'utf8')
        const parsed: unknown = JSON.parse(raw)
        if (isValidMetadata(parsed) && parsed.id === id) {
          entries.push(parsed)
        } else {
          await this.removeEntryFiles(id)
        }
      } catch {
        await this.removeEntryFiles(id)
      }
    }

    return entries
  }

  private async enforceSizeCap(protectedId: string): Promise<void> {
    const entries = await this.readAllEntries()
    const currentNow = this.now()
    const active: TempDocxMetadata[] = []

    for (const entry of entries) {
      if (entry.expiresAt <= currentNow && entry.id !== protectedId) {
        await this.removeEntryFiles(entry.id)
      } else {
        active.push(entry)
      }
    }

    let totalBytes = active.reduce((sum, item) => sum + item.sizeBytes, 0)
    if (totalBytes <= this.maxTotalBytes) return

    // Evict oldest entries first, keeping the newly saved entry intact
    active.sort((a, b) => a.createdAt - b.createdAt)
    for (const entry of active) {
      if (totalBytes <= this.maxTotalBytes) break
      if (entry.id === protectedId) continue
      await this.removeEntryFiles(entry.id)
      totalBytes -= entry.sizeBytes
    }
  }

  async save(buffer: Uint8Array, fileName: string): Promise<TempDocxMetadata> {
    await fs.mkdir(this.baseDir, { recursive: true })
    const id = crypto.randomUUID()
    const docxPath = this.resolveSafePath(id, '.docx')
    const metaPath = this.resolveSafePath(id, '.meta.json')
    if (!docxPath || !metaPath) {
      throw new Error('Failed to resolve safe storage path for temporary DOCX.')
    }

    const createdAt = this.now()
    const meta: TempDocxMetadata = {
      id,
      fileName: sanitizeStoredFileName(fileName),
      filePath: docxPath,
      createdAt,
      expiresAt: createdAt + this.ttlMs,
      sizeBytes: buffer.byteLength,
    }

    await fs.writeFile(docxPath, buffer)
    await fs.writeFile(metaPath, JSON.stringify(meta), 'utf8')
    await this.enforceSizeCap(id)

    return meta
  }

  async get(id: string): Promise<{ meta: TempDocxMetadata; buffer: Uint8Array } | null> {
    const docxPath = this.resolveSafePath(id, '.docx')
    const metaPath = this.resolveSafePath(id, '.meta.json')
    if (!docxPath || !metaPath) {
      return null
    }

    let meta: TempDocxMetadata
    try {
      const raw = await fs.readFile(metaPath, 'utf8')
      const parsed: unknown = JSON.parse(raw)
      if (!isValidMetadata(parsed) || parsed.id !== id) {
        return null
      }
      meta = parsed
    } catch {
      return null
    }

    if (meta.expiresAt <= this.now()) {
      await this.removeEntryFiles(id)
      return null
    }

    try {
      const buf = await fs.readFile(docxPath)
      return {
        meta,
        buffer: new Uint8Array(buf),
      }
    } catch {
      return null
    }
  }

  async cleanupExpired(): Promise<number> {
    let fileNames: string[]
    try {
      fileNames = await fs.readdir(this.baseDir)
    } catch {
      return 0
    }

    const currentNow = this.now()
    let removed = 0
    const validMetaIds = new Set<string>()
    const removedIds = new Set<string>()

    for (const name of fileNames) {
      if (!name.endsWith('.meta.json')) continue
      const id = name.slice(0, -'.meta.json'.length)
      const metaPath = this.resolveSafePath(id, '.meta.json')
      if (!metaPath) continue

      try {
        const raw = await fs.readFile(metaPath, 'utf8')
        const parsed: unknown = JSON.parse(raw)
        if (!isValidMetadata(parsed) || parsed.id !== id || parsed.expiresAt <= currentNow) {
          await this.removeEntryFiles(id)
          removedIds.add(id)
          removed += 1
        } else {
          validMetaIds.add(id)
        }
      } catch {
        await this.removeEntryFiles(id)
        removedIds.add(id)
        removed += 1
      }
    }

    // Remove orphaned .docx files with no valid metadata
    for (const name of fileNames) {
      if (!name.endsWith('.docx')) continue
      const id = name.slice(0, -'.docx'.length)
      if (!UUID_RE.test(id) || validMetaIds.has(id) || removedIds.has(id)) continue
      const docxPath = this.resolveSafePath(id, '.docx')
      if (docxPath) {
        await fs.unlink(docxPath).catch(() => {})
        removed += 1
      }
    }

    return removed
  }

  startCleanupTimer(): () => void {
    const timer = setInterval(() => {
      void this.cleanupExpired().catch(() => {})
    }, this.cleanupIntervalMs)
    timer.unref()
    return () => {
      clearInterval(timer)
    }
  }
}
