import { describe, expect, it, vi } from 'vitest'
import {
  IngestError,
  assertSafePublicUrl,
  fetchPublicGoogleDocAsDocx,
  isGoogleDocsUrl,
  parseGoogleDocsUrl,
  safeFetchBuffer,
} from '../src/ingest/index.ts'
import type { DnsLookupFn } from '../src/ingest/index.ts'

const PUBLIC_LOOKUP: DnsLookupFn = async () => [{ address: '142.250.190.46', family: 4 }]

function makeFakeZipBytes(extraPayload = 'fake-docx-content'): Uint8Array<ArrayBuffer> {
  const payload = new TextEncoder().encode(extraPayload)
  const buf = new Uint8Array(4 + payload.byteLength)
  buf[0] = 0x50 // P
  buf[1] = 0x4b // K
  buf[2] = 0x03
  buf[3] = 0x04
  buf.set(payload, 4)
  return buf
}

describe('parseGoogleDocsUrl & isGoogleDocsUrl', () => {
  it('parses all standard Google Docs URL variants', () => {
    const id = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
    const expected = {
      docId: id,
      exportDocxUrl: `https://docs.google.com/document/d/${id}/export?format=docx`,
    }

    expect(parseGoogleDocsUrl(`https://docs.google.com/document/d/${id}/edit?usp=sharing`)).toEqual(
      expected,
    )
    expect(parseGoogleDocsUrl(`https://docs.google.com/document/d/${id}/view`)).toEqual(expected)
    expect(parseGoogleDocsUrl(`https://docs.google.com/document/d/${id}`)).toEqual(expected)
    expect(
      parseGoogleDocsUrl(`https://docs.google.com/document/u/0/d/${id}/edit#heading=h.abc`),
    ).toEqual(expected)
    expect(isGoogleDocsUrl(`https://docs.google.com/document/d/${id}/edit`)).toBe(true)
  })

  it('returns null for non-Google Docs URLs', () => {
    expect(parseGoogleDocsUrl('https://docs.google.com/spreadsheets/d/123456/edit')).toBeNull()
    expect(parseGoogleDocsUrl('https://example.com/document/d/123456/edit')).toBeNull()
    expect(parseGoogleDocsUrl('https://docs.google.com/document/d/e/2PACX-123/pub')).toBeNull()
    expect(parseGoogleDocsUrl('not-a-url')).toBeNull()
    expect(isGoogleDocsUrl('https://example.com/news/post')).toBe(false)
  })
})

describe('fetchPublicGoogleDocAsDocx', () => {
  it('downloads a public Google Doc with ZIP magic bytes and UTF-8 Content-Disposition', async () => {
    const zipBytes = makeFakeZipBytes()
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      expect(String(input)).toBe(
        'https://docs.google.com/document/d/DocPublic_12345/export?format=docx',
      )
      return new Response(zipBytes, {
        status: 200,
        headers: {
          'content-type':
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'content-disposition':
            "attachment; filename=\"fallback.docx\"; filename*=UTF-8''B%C3%A1o%20c%C3%A1o%20Sun%20Group.docx",
        },
      })
    })

    const result = await fetchPublicGoogleDocAsDocx(
      'https://docs.google.com/document/d/DocPublic_12345/edit?usp=sharing',
      { fetchImpl: fetchMock, lookup: PUBLIC_LOOKUP },
    )

    expect(result.docId).toBe('DocPublic_12345')
    expect(result.fileName).toBe('Báo cáo Sun Group.docx')
    expect(result.buffer).toEqual(zipBytes)
  })

  it('falls back to docId-based filename when Content-Disposition is absent', async () => {
    const zipBytes = makeFakeZipBytes()
    const fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response(zipBytes, {
        status: 200,
        headers: { 'content-type': 'application/octet-stream' },
      })
    })

    const result = await fetchPublicGoogleDocAsDocx(
      'https://docs.google.com/document/d/AbCdEfGh123456/view',
      { fetchImpl: fetchMock, lookup: PUBLIC_LOOKUP },
    )

    expect(result.fileName).toBe('google-doc-AbCdEfGh.docx')
  })

  it('rejects private Google Docs returning HTTP 403 with actionable guidance', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response('Forbidden', { status: 403 }))

    await expect(
      fetchPublicGoogleDocAsDocx('https://docs.google.com/document/d/PrivateDoc_01/edit', {
        fetchImpl: fetchMock,
        lookup: PUBLIC_LOOKUP,
      }),
    ).rejects.toMatchObject({
      name: 'IngestError',
      code: 'GDOCS_PRIVATE_OR_UNAVAILABLE',
      recoveryHint: expect.stringContaining('Anyone with the link (Viewer)'),
    })
  })

  it('rejects private Google Docs redirecting to accounts.google.com', async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input)
      if (url.includes('docs.google.com')) {
        return new Response(null, {
          status: 302,
          headers: { location: 'https://accounts.google.com/ServiceLogin?continue=...' },
        })
      }
      return new Response('<html><title>Sign in</title></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      })
    })

    try {
      await fetchPublicGoogleDocAsDocx('https://docs.google.com/document/d/PrivateDoc_02/edit', {
        fetchImpl: fetchMock,
        lookup: PUBLIC_LOOKUP,
      })
      expect.unreachable('should have thrown GDOCS_PRIVATE_OR_UNAVAILABLE')
    } catch (err) {
      expect(err).toBeInstanceOf(IngestError)
      const ingestErr = err as IngestError
      expect(ingestErr.code).toBe('GDOCS_PRIVATE_OR_UNAVAILABLE')
      expect(ingestErr.message).toContain('Anyone with the link (Viewer)')
      expect(ingestErr.message).toContain('Microsoft Word (.docx)')
    }
  })

  it('rejects private Google Docs returning HTTP 200 HTML login page', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response('<!doctype html><html><body>Sign in to Google</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      })
    })

    await expect(
      fetchPublicGoogleDocAsDocx('https://docs.google.com/document/d/PrivateDoc_03/edit', {
        fetchImpl: fetchMock,
        lookup: PUBLIC_LOOKUP,
      }),
    ).rejects.toMatchObject({
      code: 'GDOCS_PRIVATE_OR_UNAVAILABLE',
    })
  })
})

describe('SSRF guard & safeFetchBuffer', () => {
  it('blocks disallowed protocols and internal/metadata hosts or IPs', async () => {
    const blockedUrls = [
      'file:///etc/passwd',
      'ftp://example.com/report.docx',
      'javascript:alert(1)',
      'data:text/html,<h1>hi</h1>',
      'http://localhost:8080/secret',
      'http://sub.localhost/secret',
      'http://printer.local/',
      'http://metadata.google.internal/computeMetadata/v1/',
      'http://127.0.0.1/admin',
      'http://10.0.0.1/internal',
      'http://172.16.0.1/internal',
      'http://192.168.1.10/internal',
      'http://169.254.169.254/latest/meta-data/',
      'http://100.64.0.1/cgnat',
      'http://0.0.0.0/',
      'http://[::1]/',
      'http://[fc00::1]/',
      'http://[fe80::1]/',
      'http://[::ffff:127.0.0.1]/',
      'http://[::ffff:169.254.169.254]/',
    ]

    for (const url of blockedUrls) {
      await expect(assertSafePublicUrl(url, { lookup: PUBLIC_LOOKUP })).rejects.toMatchObject({
        code: 'URL_NOT_ALLOWED',
      })
    }
  })

  it('blocks DNS resolution returning private or link-local IP', async () => {
    const evilLookup: DnsLookupFn = async () => [{ address: '169.254.169.254', family: 4 }]
    await expect(
      assertSafePublicUrl('https://evil.example.com/doc', { lookup: evilLookup }),
    ).rejects.toMatchObject({
      code: 'URL_NOT_ALLOWED',
    })
  })

  it('blocks SSRF bypass via 302 redirect to cloud metadata IP', async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input)
      if (url === 'https://public.example.com/start') {
        return new Response(null, {
          status: 302,
          headers: { location: 'http://169.254.169.254/latest/meta-data/' },
        })
      }
      throw new Error('Should never fetch metadata IP')
    })

    await expect(
      safeFetchBuffer('https://public.example.com/start', {
        fetchImpl: fetchMock,
        lookup: PUBLIC_LOOKUP,
      }),
    ).rejects.toMatchObject({
      code: 'URL_NOT_ALLOWED',
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('enforces maxBytes on both Content-Length and streaming body chunks', async () => {
    const declaredTooLarge = vi.fn<typeof fetch>(async () => {
      return new Response('tiny', {
        status: 200,
        headers: { 'content-length': '2048' },
      })
    })

    await expect(
      safeFetchBuffer('https://public.example.com/big-header', {
        maxBytes: 1024,
        fetchImpl: declaredTooLarge,
        lookup: PUBLIC_LOOKUP,
      }),
    ).rejects.toMatchObject({
      code: 'DOCUMENT_TOO_LARGE',
    })

    const streamedTooLarge = vi.fn<typeof fetch>(async () => {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new Uint8Array(600))
          controller.enqueue(new Uint8Array(600))
          controller.close()
        },
      })
      return new Response(stream, { status: 200 })
    })

    await expect(
      safeFetchBuffer('https://public.example.com/big-stream', {
        maxBytes: 1024,
        fetchImpl: streamedTooLarge,
        lookup: PUBLIC_LOOKUP,
      }),
    ).rejects.toMatchObject({
      code: 'DOCUMENT_TOO_LARGE',
    })
  })
})
