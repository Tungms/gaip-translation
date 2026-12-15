import fs from 'node:fs/promises'
import path from 'node:path'
import { unzipSync } from 'fflate'
import {
  DEFAULT_MAX_BYTES,
  fetchPublicGoogleDocAsDocx,
  IngestError,
  type DnsLookupFn,
} from '../ingest/index.ts'
import type {
  RuleDocImportItem,
  RuleDocImportReport,
  RuleDocRole,
  RuleDocSkippedItem,
  RuleDocFailedItem,
  RuleDocStore,
  RuleDocument,
} from '../types.ts'
import {
  parseDocxRuleDocument,
  parseTextRuleDocument,
  RuleDocParseError,
} from './doc-parser.ts'
import { normalizeLangCode } from './lang.ts'
import { parseXlsxRuleDocument } from './xlsx-parser.ts'

export const MAX_ZIP_BYTES = 25 * 1024 * 1024
export const MAX_ZIP_UNCOMPRESSED_BYTES = 50 * 1024 * 1024
export const MAX_PACKAGE_FILES = 100
export const MAX_DIRECTORY_DEPTH = 5

const ZIP_MAGIC_0 = 0x50
const ZIP_MAGIC_1 = 0x4b

export interface RawRuleImportEntry {
  /** Basename stored in RuleDocument.fileName (e.g. `vi-th-guide.md`). */
  fileName: string
  /** Relative or source display path for diagnostics. */
  sourcePath?: string
  buffer?: Uint8Array
  text?: string
}

export interface RuleImportOptions {
  actorEmail: string
  title?: string
  sourceLang?: string
  targetLang?: string
  role?: RuleDocRole
  enabled?: boolean
  replaceId?: string
  replaceExisting?: boolean
  autoDetectLang?: boolean
  includeSkillManifest?: boolean
  signal?: AbortSignal
  fetchImpl?: typeof fetch
  lookup?: DnsLookupFn
}

type RuleFileKind =
  | 'docx'
  | 'xlsx'
  | 'md'
  | 'txt'
  | 'zip'
  | 'legacy_doc'
  | 'legacy_xls'
  | 'unsupported'

export function getRuleFileKind(fileName: string): RuleFileKind {
  const lower = fileName.trim().toLowerCase()
  if (lower.endsWith('.docx')) return 'docx'
  if (lower.endsWith('.xlsx')) return 'xlsx'
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'md'
  if (lower.endsWith('.txt')) return 'txt'
  if (lower.endsWith('.zip')) return 'zip'
  if (lower.endsWith('.doc')) return 'legacy_doc'
  if (lower.endsWith('.xls')) return 'legacy_xls'
  return 'unsupported'
}

export function isOsJunkPath(entryPath: string): boolean {
  const normalized = entryPath.replace(/\\/g, '/')
  const segments = normalized.split('/').filter(Boolean)
  if (segments.length === 0) return true
  for (const seg of segments) {
    if (seg === '__MACOSX') return true
    if (seg === 'node_modules') return true
    if (seg.startsWith('.')) return true
  }
  const base = segments[segments.length - 1].toLowerCase()
  return base === '.ds_store' || base === 'thumbs.db' || base === 'desktop.ini'
}

export function isSkillManifestFileName(fileName: string): boolean {
  return path.posix.basename(fileName.replace(/\\/g, '/')).toLowerCase() === 'skill.md'
}

/**
 * Validates that a ZIP archive member path cannot escape extraction boundaries.
 * Throws `RuleDocParseError('ZIP_PATH_TRAVERSAL', ...)` on absolute paths, drive letters,
 * NUL bytes, or `..` traversal segments.
 */
export function assertSafeArchivePath(rawPath: string): string {
  if (rawPath.includes('\0')) {
    throw new RuleDocParseError(
      'ZIP_PATH_TRAVERSAL',
      `Archive entry contains NUL byte: "${rawPath}"`,
    )
  }
  const unixPath = rawPath.replace(/\\/g, '/')
  if (unixPath.startsWith('/') || /^[a-zA-Z]:/.test(unixPath)) {
    throw new RuleDocParseError(
      'ZIP_PATH_TRAVERSAL',
      `Archive entry uses an absolute path: "${rawPath}"`,
    )
  }
  const segments = unixPath.split('/').filter((s) => s.length > 0 && s !== '.')
  if (segments.some((s) => s === '..')) {
    throw new RuleDocParseError(
      'ZIP_PATH_TRAVERSAL',
      `Archive entry contains path traversal (".."): "${rawPath}"`,
    )
  }
  return segments.join('/')
}

function toImportItem(
  doc: RuleDocument,
  status: 'imported' | 'updated',
): RuleDocImportItem {
  return {
    status,
    docId: doc.id,
    title: doc.title,
    fileName: doc.fileName,
    format: doc.format,
    sourceLang: doc.sourceLang,
    targetLang: doc.targetLang,
    role: doc.role,
    enabled: doc.enabled,
    sectionsCount: doc.sectionsCount,
    tablesCount: doc.tablesCount,
    glossaryCount: doc.indexedTerms.length,
    detectedModes: [...doc.detectedModes],
  }
}

function mapFailure(fileName: string, err: unknown): RuleDocFailedItem {
  if (err instanceof RuleDocParseError) {
    if (err.code === 'LEGACY_DOC_UNSUPPORTED') {
      return {
        fileName,
        errorCode: err.code,
        error: 'Định dạng .doc cũ không được hỗ trợ nạp vào Kho quy tắc.',
        recoveryHint:
          'Hãy mở tệp bằng Microsoft Word hoặc Google Docs, lưu lại dưới dạng .docx rồi tải lên lại.',
      }
    }
    if (err.code === 'LEGACY_XLS_UNSUPPORTED') {
      return {
        fileName,
        errorCode: err.code,
        error: 'Định dạng .xls cũ không được hỗ trợ nạp vào Kho quy tắc.',
        recoveryHint:
          'Hãy mở tệp bằng Microsoft Excel hoặc Google Sheets, lưu lại dưới dạng .xlsx rồi tải lên lại.',
      }
    }
    if (err.code === 'INVALID_XLSX') {
      return {
        fileName,
        errorCode: err.code,
        error: `Tệp .xlsx "${fileName}" không hợp lệ hoặc bị hỏng cấu trúc bảng tính.`,
        recoveryHint:
          'Hãy mở tệp bằng Microsoft Excel / Google Sheets và lưu lại dưới dạng .xlsx chuẩn.',
      }
    }
    if (err.code === 'INVALID_DOCX') {
      return {
        fileName,
        errorCode: err.code,
        error: `Tệp .docx "${fileName}" không hợp lệ hoặc bị hỏng cấu trúc ZIP/OOXML.`,
        recoveryHint:
          'Hãy kiểm tra tệp có mở bình thường trong Microsoft Word hay không rồi lưu lại thành .docx chuẩn.',
      }
    }
    return {
      fileName,
      errorCode: err.code,
      error: err.message,
    }
  }
  if (err instanceof IngestError) {
    return {
      fileName,
      errorCode: err.code,
      error: err.message,
      ...(err.recoveryHint ? { recoveryHint: err.recoveryHint } : {}),
    }
  }
  const nodeErr = err as NodeJS.ErrnoException | undefined
  if (nodeErr?.code === 'ENOENT') {
    return {
      fileName,
      errorCode: 'FILE_NOT_FOUND',
      error: `Không tìm thấy tệp hoặc thư mục "${fileName}".`,
      recoveryHint: 'Hãy kiểm tra lại đường dẫn tệp hoặc kéo thả lại tệp vào khung chat.',
    }
  }
  return {
    fileName,
    errorCode: 'RULE_DOC_IMPORT_FAILED',
    error: err instanceof Error ? err.message : String(err),
  }
}

/**
 * Safely extracts supported rule document entries from a `.zip` archive in memory,
 * enforcing zip-slip path validation, file-count & uncompressed-size limits,
 * OS junk filtering (`__MACOSX`, `.DS_Store`, dotfiles), and default `SKILL.md` skipping.
 */
export function extractRuleEntriesFromZip(
  zipBuffer: Uint8Array,
  opts: { includeSkillManifest?: boolean } = {},
): {
  entries: RawRuleImportEntry[]
  skipped: RuleDocSkippedItem[]
  failed: RuleDocFailedItem[]
} {
  if (zipBuffer.byteLength > MAX_ZIP_BYTES) {
    throw new RuleDocParseError(
      'ZIP_LIMIT_EXCEEDED',
      `Gói .zip vượt quá giới hạn dung lượng 25 MB (${(zipBuffer.byteLength / (1024 * 1024)).toFixed(1)} MB).`,
    )
  }

  if (
    zipBuffer.length < 4 ||
    zipBuffer[0] !== ZIP_MAGIC_0 ||
    zipBuffer[1] !== ZIP_MAGIC_1
  ) {
    throw new RuleDocParseError(
      'INVALID_ZIP',
      'Tệp .zip không hợp lệ hoặc bị hỏng cấu trúc nén.',
    )
  }

  let fileCount = 0
  let estimatedUncompressed = 0
  let traversalError: RuleDocParseError | null = null
  let limitError: RuleDocParseError | null = null

  let unzipped: Record<string, Uint8Array>
  try {
    unzipped = unzipSync(zipBuffer, {
      filter(file) {
        if (traversalError || limitError) return false
        try {
          assertSafeArchivePath(file.name)
        } catch (err) {
          traversalError =
            err instanceof RuleDocParseError
              ? err
              : new RuleDocParseError('ZIP_PATH_TRAVERSAL', String(err))
          return false
        }

        if (file.name.endsWith('/')) return false
        if (isOsJunkPath(file.name)) return false

        fileCount += 1
        if (fileCount > MAX_PACKAGE_FILES) {
          limitError = new RuleDocParseError(
            'ZIP_LIMIT_EXCEEDED',
            `Gói .zip chứa quá nhiều tệp (tối đa ${MAX_PACKAGE_FILES} tệp).`,
          )
          return false
        }

        const origSize = Number.isFinite(file.originalSize) ? file.originalSize : 0
        estimatedUncompressed += origSize
        if (estimatedUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
          limitError = new RuleDocParseError(
            'ZIP_LIMIT_EXCEEDED',
            `Tổng dung lượng sau giải nén vượt quá giới hạn 50 MB.`,
          )
          return false
        }

        return true
      },
    })
  } catch (err) {
    if (traversalError) throw traversalError
    if (limitError) throw limitError
    const detail = err instanceof Error ? err.message : String(err)
    throw new RuleDocParseError(
      'INVALID_ZIP',
      `Không thể giải nén gói .zip: ${detail}`,
    )
  }

  if (traversalError) throw traversalError
  if (limitError) throw limitError

  // Post-decompression total byte check (guards against forged ZIP header sizes)
  let actualTotalBytes = 0
  for (const bytes of Object.values(unzipped)) {
    actualTotalBytes += bytes.byteLength
    if (actualTotalBytes > MAX_ZIP_UNCOMPRESSED_BYTES) {
      throw new RuleDocParseError(
        'ZIP_LIMIT_EXCEEDED',
        'Tổng dung lượng sau giải nén vượt quá giới hạn 50 MB.',
      )
    }
  }

  const candidatePaths = Object.keys(unzipped).sort((a, b) => a.localeCompare(b))
  return classifyCollectedFiles(
    candidatePaths.map((relPath) => ({
      relPath,
      fileName: path.posix.basename(relPath.replace(/\\/g, '/')),
      buffer: unzipped[relPath],
    })),
    opts,
  )
}

function classifyCollectedFiles(
  rawFiles: Array<{ relPath: string; fileName: string; buffer: Uint8Array }>,
  opts: { includeSkillManifest?: boolean },
): {
  entries: RawRuleImportEntry[]
  skipped: RuleDocSkippedItem[]
  failed: RuleDocFailedItem[]
} {
  const supported: Array<{ relPath: string; fileName: string; buffer: Uint8Array; kind: RuleFileKind }> = []
  const skipped: RuleDocSkippedItem[] = []
  const failed: RuleDocFailedItem[] = []

  for (const item of rawFiles) {
    const kind = getRuleFileKind(item.fileName)
    if (kind === 'docx' || kind === 'xlsx' || kind === 'md' || kind === 'txt') {
      supported.push({ ...item, kind })
    } else if (kind === 'legacy_doc') {
      failed.push(
        mapFailure(
          item.fileName,
          new RuleDocParseError('LEGACY_DOC_UNSUPPORTED', 'Legacy .doc file'),
        ),
      )
    } else if (kind === 'legacy_xls') {
      failed.push(
        mapFailure(
          item.fileName,
          new RuleDocParseError('LEGACY_XLS_UNSUPPORTED', 'Legacy .xls file'),
        ),
      )
    } else if (kind === 'zip') {
      skipped.push({
        fileName: item.relPath,
        reason: 'Bỏ qua tệp .zip lồng nhau; hãy nạp trực tiếp tệp .zip đó nếu cần.',
      })
    } else {
      const ext = path.extname(item.fileName) || '(không có phần mở rộng)'
      skipped.push({
        fileName: item.relPath,
        reason: `Định dạng ${ext} không phải tài liệu quy tắc (.docx, .md, .txt, .xlsx).`,
      })
    }
  }

  // Skip SKILL.md by default unless it is the ONLY supported markdown file or explicitly requested
  const includeSkill = opts.includeSkillManifest === true
  const hasNonSkillSupported = supported.some((f) => !isSkillManifestFileName(f.fileName))

  const entries: RawRuleImportEntry[] = []
  const usedFileNames = new Set<string>()

  for (const item of supported) {
    if (!includeSkill && isSkillManifestFileName(item.fileName) && hasNonSkillSupported) {
      skipped.push({
        fileName: item.relPath,
        reason:
          'Bỏ qua tệp mô tả kỹ năng SKILL.md (đặt includeSkillManifest: true nếu muốn nạp).',
      })
      continue
    }

    // Disambiguate rare duplicate basenames in different subdirectories within the same package
    let effectiveFileName = item.fileName
    if (usedFileNames.has(effectiveFileName.toLowerCase())) {
      effectiveFileName = item.relPath.replace(/[\\/]+/g, '__')
    }
    usedFileNames.add(effectiveFileName.toLowerCase())

    entries.push({
      fileName: effectiveFileName,
      sourcePath: item.relPath,
      buffer: item.buffer,
    })
  }

  return { entries, skipped, failed }
}

/**
 * Recursively collects supported rule document files from a local directory,
 * ignoring hidden dotfiles, `__MACOSX`, `node_modules`, and symlinks escaping `rootDir`.
 */
export async function collectRuleEntriesFromDirectory(
  rootDir: string,
  opts: { includeSkillManifest?: boolean } = {},
): Promise<{
  entries: RawRuleImportEntry[]
  skipped: RuleDocSkippedItem[]
  failed: RuleDocFailedItem[]
}> {
  const realRoot = await fs.realpath(rootDir)
  const collected: Array<{ relPath: string; fileName: string; buffer: Uint8Array }> = []
  let totalBytes = 0

  async function walk(currentDir: string, relPrefix: string, depth: number): Promise<void> {
    if (depth > MAX_DIRECTORY_DEPTH) return
    const dirEntries = await fs.readdir(currentDir, { withFileTypes: true })
    dirEntries.sort((a, b) => a.name.localeCompare(b.name))

    for (const entry of dirEntries) {
      const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name
      if (isOsJunkPath(relPath)) continue

      const fullPath = path.join(currentDir, entry.name)
      const realFull = await fs.realpath(fullPath).catch(() => null)
      if (!realFull) continue
      // Prevent symlink traversal outside rootDir
      if (realFull !== realRoot && !realFull.startsWith(`${realRoot}${path.sep}`)) {
        continue
      }

      const stat = await fs.stat(realFull).catch(() => null)
      if (!stat) continue

      if (stat.isDirectory()) {
        await walk(realFull, relPath, depth + 1)
      } else if (stat.isFile()) {
        if (collected.length >= MAX_PACKAGE_FILES) {
          throw new RuleDocParseError(
            'ZIP_LIMIT_EXCEEDED',
            `Thư mục chứa quá nhiều tệp (tối đa ${MAX_PACKAGE_FILES} tệp).`,
          )
        }
        const kind = getRuleFileKind(entry.name)
        if (
          kind === 'docx' ||
          kind === 'xlsx' ||
          kind === 'md' ||
          kind === 'txt' ||
          kind === 'legacy_doc' ||
          kind === 'legacy_xls'
        ) {
          if (stat.size > DEFAULT_MAX_BYTES) {
            throw new RuleDocParseError(
              'ZIP_LIMIT_EXCEEDED',
              `Tệp "${relPath}" vượt quá giới hạn dung lượng 15 MB.`,
            )
          }
          totalBytes += stat.size
          if (totalBytes > MAX_ZIP_UNCOMPRESSED_BYTES) {
            throw new RuleDocParseError(
              'ZIP_LIMIT_EXCEEDED',
              'Tổng dung lượng các tệp trong thư mục vượt quá giới hạn 50 MB.',
            )
          }
          const buf = await fs.readFile(realFull)
          collected.push({
            relPath,
            fileName: entry.name,
            buffer: new Uint8Array(buf),
          })
        } else {
          collected.push({
            relPath,
            fileName: entry.name,
            buffer: new Uint8Array(0),
          })
        }
      }
    }
  }

  await walk(realRoot, '', 0)
  return classifyCollectedFiles(collected, opts)
}

function parseSingleEntry(
  entry: RawRuleImportEntry,
  opts: {
    actorEmail: string
    title?: string
    sourceLang?: string
    targetLang?: string
    role?: RuleDocRole
    id?: string
    enabled?: boolean
  },
): RuleDocument {
  const kind = getRuleFileKind(entry.fileName)

  if (kind === 'legacy_doc') {
    throw new RuleDocParseError(
      'LEGACY_DOC_UNSUPPORTED',
      'Legacy .doc files are not supported.',
    )
  }
  if (kind === 'legacy_xls') {
    throw new RuleDocParseError(
      'LEGACY_XLS_UNSUPPORTED',
      'Legacy .xls files are not supported.',
    )
  }

  if (kind === 'docx') {
    if (!entry.buffer || entry.buffer.byteLength === 0) {
      throw new RuleDocParseError('INVALID_DOCX', 'Empty .docx buffer.')
    }
    if (entry.buffer.byteLength > DEFAULT_MAX_BYTES) {
      throw new IngestError(
        'DOCUMENT_TOO_LARGE',
        `Tệp "${entry.fileName}" vượt quá giới hạn dung lượng 15 MB.`,
        'Hãy nén hình ảnh hoặc tách tài liệu nhỏ hơn 15 MB.',
      )
    }
    return parseDocxRuleDocument(entry.buffer, {
      fileName: entry.fileName,
      title: opts.title,
      sourceLang: opts.sourceLang,
      targetLang: opts.targetLang,
      role: opts.role,
      format: 'docx',
      id: opts.id,
      enabled: opts.enabled,
      actorEmail: opts.actorEmail,
    })
  }

  if (kind === 'xlsx') {
    if (!entry.buffer || entry.buffer.byteLength === 0) {
      throw new RuleDocParseError('INVALID_XLSX', 'Empty .xlsx buffer.')
    }
    if (entry.buffer.byteLength > DEFAULT_MAX_BYTES) {
      throw new IngestError(
        'DOCUMENT_TOO_LARGE',
        `Tệp "${entry.fileName}" vượt quá giới hạn dung lượng 15 MB.`,
        'Hãy tách bảng tính nhỏ hơn 15 MB trước khi nạp.',
      )
    }
    return parseXlsxRuleDocument(entry.buffer, {
      fileName: entry.fileName,
      title: opts.title,
      sourceLang: opts.sourceLang,
      targetLang: opts.targetLang,
      role: opts.role,
      format: 'xlsx',
      id: opts.id,
      enabled: opts.enabled,
      actorEmail: opts.actorEmail,
    })
  }

  // .md or .txt
  const text =
    entry.text !== undefined
      ? entry.text
      : entry.buffer
        ? new TextDecoder('utf-8').decode(entry.buffer)
        : ''
  if (!text.trim()) {
    throw new Error(`Nội dung tệp "${entry.fileName}" đang trống.`)
  }
  const textBytes = Buffer.byteLength(text, 'utf8')
  if (textBytes > DEFAULT_MAX_BYTES) {
    throw new IngestError(
      'DOCUMENT_TOO_LARGE',
      `Tệp "${entry.fileName}" vượt quá giới hạn dung lượng 15 MB.`,
      'Hãy tách tài liệu thành các phần nhỏ hơn 15 MB.',
    )
  }

  return parseTextRuleDocument(text, {
    fileName: entry.fileName,
    title: opts.title,
    sourceLang: opts.sourceLang,
    targetLang: opts.targetLang,
    role: opts.role,
    format: kind === 'txt' ? 'txt' : 'md',
    id: opts.id,
    enabled: opts.enabled,
    actorEmail: opts.actorEmail,
  })
}

function fileStemLower(fileName: string): string {
  return path.posix
    .basename(fileName.replace(/\\/g, '/'))
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
}

/**
 * Parses and upserts a batch of `RawRuleImportEntry` items into `ruleStore`,
 * handling `replaceExisting` exact-filename in-place updates (preserving unrelated docs),
 * auto-detection of language pairs & roles, and duplicate coverage warnings.
 */
export async function importRuleEntriesIntoStore(
  ruleStore: RuleDocStore,
  entries: readonly RawRuleImportEntry[],
  opts: RuleImportOptions,
  preSkipped: readonly RuleDocSkippedItem[] = [],
  preFailed: readonly RuleDocFailedItem[] = [],
): Promise<RuleDocImportReport> {
  const existingDocs = await ruleStore.listDocs()
  const existingByFileName = new Map<string, RuleDocument>()
  for (const doc of existingDocs) {
    existingByFileName.set(doc.fileName.trim().toLowerCase(), doc)
  }

  const imported: RuleDocImportItem[] = []
  const updated: RuleDocImportItem[] = []
  const skipped: RuleDocSkippedItem[] = [...preSkipped]
  const failed: RuleDocFailedItem[] = [...preFailed]
  const warnings: string[] = []
  const warningSet = new Set<string>()
  const addWarning = (msg: string): void => {
    if (!warningSet.has(msg)) {
      warningSet.add(msg)
      warnings.push(msg)
    }
  }

  const replaceExisting = opts.replaceExisting ?? true
  const isMultiEntry = entries.length > 1
  const forceAutoDetect = opts.autoDetectLang === true

  const explicitSource =
    forceAutoDetect || !opts.sourceLang?.trim() ? undefined : opts.sourceLang.trim()
  const explicitTarget =
    forceAutoDetect ||
    !opts.targetLang?.trim() ||
    normalizeLangCode(opts.targetLang) === 'auto'
      ? undefined
      : opts.targetLang.trim()

  const stemGroups = new Map<string, string[]>()

  for (const entry of entries) {
    opts.signal?.throwIfAborted()
    const key = entry.fileName.trim().toLowerCase()

    const stem = fileStemLower(entry.fileName)
    const group = stemGroups.get(stem) ?? []
    group.push(entry.fileName)
    stemGroups.set(stem, group)

    try {
      let existingMatch: RuleDocument | null = null
      if (opts.replaceId && !isMultiEntry) {
        existingMatch = await ruleStore.getDoc(opts.replaceId)
      } else if (replaceExisting) {
        existingMatch = existingByFileName.get(key) ?? null
      }

      const parsedDoc = parseSingleEntry(entry, {
        actorEmail: opts.actorEmail,
        title: isMultiEntry ? undefined : opts.title,
        sourceLang: explicitSource ?? (opts.replaceId && !isMultiEntry ? existingMatch?.sourceLang : undefined),
        targetLang: explicitTarget ?? (opts.replaceId && !isMultiEntry ? existingMatch?.targetLang : undefined),
        role: opts.role ?? (opts.replaceId && !isMultiEntry ? existingMatch?.role : undefined),
        id: existingMatch?.id,
        enabled:
          opts.enabled !== undefined
            ? opts.enabled
            : existingMatch?.enabled ?? true,
      })

      const saved = await ruleStore.upsertDoc(parsedDoc)
      existingByFileName.set(saved.fileName.trim().toLowerCase(), saved)

      if (existingMatch) {
        updated.push(toImportItem(saved, 'updated'))
      } else {
        imported.push(toImportItem(saved, 'imported'))

        // Check if another enabled doc with a DIFFERENT filename already covers the same specific pair
        if (saved.enabled && normalizeLangCode(saved.targetLang) !== 'all') {
          const overlapping = existingDocs.filter(
            (other) =>
              other.id !== saved.id &&
              other.enabled &&
              other.fileName.trim().toLowerCase() !== saved.fileName.trim().toLowerCase() &&
              normalizeLangCode(other.sourceLang) === normalizeLangCode(saved.sourceLang) &&
              normalizeLangCode(other.targetLang) === normalizeLangCode(saved.targetLang),
          )
          if (overlapping.length > 0) {
            const names = overlapping.map((d) => `"${d.fileName}"`).join(', ')
            addWarning(
              `Cặp ngôn ngữ ${saved.sourceLang} → ${saved.targetLang} đã có tài liệu đang bật khác (${names}); cả hai sẽ cùng được áp dụng (có thể tắt bớt bằng công tắc nếu không muốn trùng).`,
            )
          }
        }
      }
    } catch (err) {
      failed.push(mapFailure(entry.sourcePath ?? entry.fileName, err))
    }
  }

  for (const [, files] of stemGroups.entries()) {
    if (files.length >= 2) {
      const sortedNames = [...files].sort().map((n) => `"${n}"`).join(' và ')
      addWarning(
        `Phát hiện nhiều định dạng cùng tên gốc (${sortedNames}) — cả hai đã được nạp riêng theo tên tệp đầy đủ; bạn có thể tắt một bản nếu chỉ muốn dùng một nguồn.`,
      )
    }
  }

  const totalProcessed =
    imported.length + updated.length + skipped.length + failed.length

  return {
    ok: imported.length + updated.length > 0 || (failed.length === 0 && skipped.length > 0),
    imported,
    updated,
    skipped,
    failed,
    warnings,
    totalProcessed,
  }
}

/**
 * Extracts and imports a `.zip` package buffer directly into `ruleStore`.
 */
export async function importZipRulePackage(
  ruleStore: RuleDocStore,
  zipBuffer: Uint8Array,
  opts: RuleImportOptions,
): Promise<RuleDocImportReport> {
  const { entries, skipped, failed } = extractRuleEntriesFromZip(zipBuffer, {
    includeSkillManifest: opts.includeSkillManifest,
  })
  return importRuleEntriesIntoStore(
    ruleStore,
    entries,
    {
      ...opts,
      replaceExisting: opts.replaceExisting ?? true,
    },
    skipped,
    failed,
  )
}

/**
 * Imports one or more host paths (any mix of `.docx`, `.md`, `.txt`, `.xlsx`, `.zip` files
 * or local directories) into `ruleStore`.
 */
export async function importFilePathsIntoRuleStore(
  ruleStore: RuleDocStore,
  inputPaths: readonly string[],
  opts: RuleImportOptions,
): Promise<RuleDocImportReport> {
  const collectedEntries: RawRuleImportEntry[] = []
  const preSkipped: RuleDocSkippedItem[] = []
  const preFailed: RuleDocFailedItem[] = []

  for (const rawPath of inputPaths) {
    const trimmed = rawPath.trim()
    if (!trimmed) continue
    try {
      const stat = await fs.stat(trimmed)
      if (stat.isDirectory()) {
        const dirRes = await collectRuleEntriesFromDirectory(trimmed, {
          includeSkillManifest: opts.includeSkillManifest,
        })
        collectedEntries.push(...dirRes.entries)
        preSkipped.push(...dirRes.skipped)
        preFailed.push(...dirRes.failed)
        continue
      }

      const fileName = path.basename(trimmed)
      const kind = getRuleFileKind(fileName)

      if (kind === 'zip') {
        if (stat.size > MAX_ZIP_BYTES) {
          throw new RuleDocParseError(
            'ZIP_LIMIT_EXCEEDED',
            `Gói .zip "${fileName}" vượt quá giới hạn dung lượng 25 MB.`,
          )
        }
        const buf = new Uint8Array(await fs.readFile(trimmed))
        const zipRes = extractRuleEntriesFromZip(buf, {
          includeSkillManifest: opts.includeSkillManifest,
        })
        collectedEntries.push(...zipRes.entries)
        preSkipped.push(...zipRes.skipped)
        preFailed.push(...zipRes.failed)
        continue
      }

      if (kind === 'legacy_doc') {
        preFailed.push(
          mapFailure(
            fileName,
            new RuleDocParseError('LEGACY_DOC_UNSUPPORTED', 'Legacy .doc file'),
          ),
        )
        continue
      }
      if (kind === 'legacy_xls') {
        preFailed.push(
          mapFailure(
            fileName,
            new RuleDocParseError('LEGACY_XLS_UNSUPPORTED', 'Legacy .xls file'),
          ),
        )
        continue
      }
      if (kind === 'unsupported') {
        const ext = path.extname(fileName) || '(không có phần mở rộng)'
        preSkipped.push({
          fileName,
          reason: `Định dạng ${ext} không được hỗ trợ (.docx, .md, .txt, .xlsx, .zip).`,
        })
        continue
      }

      if (stat.size > DEFAULT_MAX_BYTES) {
        preFailed.push(
          mapFailure(
            fileName,
            new IngestError(
              'DOCUMENT_TOO_LARGE',
              `Tệp "${fileName}" vượt quá giới hạn dung lượng 15 MB.`,
              'Hãy giảm dung lượng hoặc chia nhỏ tệp dưới 15 MB.',
            ),
          ),
        )
        continue
      }

      const buf = new Uint8Array(await fs.readFile(trimmed))
      collectedEntries.push({
        fileName,
        sourcePath: trimmed,
        buffer: buf,
      })
    } catch (err) {
      preFailed.push(mapFailure(trimmed, err))
    }
  }

  return importRuleEntriesIntoStore(
    ruleStore,
    collectedEntries,
    opts,
    preSkipped,
    preFailed,
  )
}

/**
 * Imports a public Google Docs URL into `ruleStore` as a `.docx`-parsed rule document.
 */
export async function importGoogleDocsIntoRuleStore(
  ruleStore: RuleDocStore,
  googleDocsUrl: string,
  opts: RuleImportOptions,
): Promise<RuleDocImportReport> {
  try {
    const fetched = await fetchPublicGoogleDocAsDocx(googleDocsUrl, {
      signal: opts.signal,
      fetchImpl: opts.fetchImpl,
      lookup: opts.lookup,
    })

    const existingDocs = await ruleStore.listDocs()
    const fileName = fetched.fileName
    const replaceExisting = opts.replaceExisting ?? true
    let existingMatch: RuleDocument | null = null
    if (opts.replaceId) {
      existingMatch = await ruleStore.getDoc(opts.replaceId)
    } else if (replaceExisting) {
      existingMatch =
        existingDocs.find(
          (d) =>
            d.sourceUrl === googleDocsUrl ||
            d.fileName.trim().toLowerCase() === fileName.trim().toLowerCase(),
        ) ?? null
    }

    const forceAutoDetect = opts.autoDetectLang === true
    const explicitSource =
      forceAutoDetect || !opts.sourceLang?.trim() ? undefined : opts.sourceLang.trim()
    const explicitTarget =
      forceAutoDetect ||
      !opts.targetLang?.trim() ||
      normalizeLangCode(opts.targetLang) === 'auto'
        ? undefined
        : opts.targetLang.trim()

    const parsedDoc = parseDocxRuleDocument(fetched.buffer, {
      fileName,
      title: opts.title,
      sourceLang: explicitSource ?? (opts.replaceId ? existingMatch?.sourceLang : undefined),
      targetLang: explicitTarget ?? (opts.replaceId ? existingMatch?.targetLang : undefined),
      role: opts.role ?? (opts.replaceId ? existingMatch?.role : undefined),
      format: 'gdocs',
      sourceUrl: googleDocsUrl,
      id: existingMatch?.id,
      enabled:
        opts.enabled !== undefined
          ? opts.enabled
          : existingMatch?.enabled ?? true,
      actorEmail: opts.actorEmail,
    })

    const saved = await ruleStore.upsertDoc(parsedDoc)
    const item = toImportItem(saved, existingMatch ? 'updated' : 'imported')

    return {
      ok: true,
      imported: existingMatch ? [] : [item],
      updated: existingMatch ? [item] : [],
      skipped: [],
      failed: [],
      warnings: [],
      totalProcessed: 1,
    }
  } catch (err) {
    return {
      ok: false,
      imported: [],
      updated: [],
      skipped: [],
      failed: [mapFailure(googleDocsUrl, err)],
      warnings: [],
      totalProcessed: 1,
    }
  }
}

/**
 * Imports inline Markdown/plain text into `ruleStore`.
 */
export async function importInlineTextIntoRuleStore(
  ruleStore: RuleDocStore,
  content: string,
  fileName: string,
  opts: RuleImportOptions,
): Promise<RuleDocImportReport> {
  return importRuleEntriesIntoStore(
    ruleStore,
    [{ fileName, text: content }],
    opts,
  )
}
