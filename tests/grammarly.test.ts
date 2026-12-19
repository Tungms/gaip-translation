import { describe, expect, it, vi } from 'vitest'
import { scoreWithGrammarly } from '../src/api/grammarly.ts'

const credentials = { clientId: 'test-id', clientSecret: 'test-secret' }
const signal = new AbortController().signal
const upload = 'https://prod-writingscore-file-upload.s3-external-1.amazonaws.com/document?signature=test'
const json = (value: unknown) => Response.json(value)

describe('Grammarly Writing Score', () => {
  it('uses the official OAuth, submission, upload and score flow without leaking the token to upload', async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(json({ access_token: 'token' }))
      .mockResolvedValueOnce(json({ score_request_id: 'request-1', file_upload_url: upload }))
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(json({ status: 'COMPLETED', score: { general_score: 0.86 } }))
    const bytes = new TextEncoder().encode('translation')
    expect(await scoreWithGrammarly(credentials, bytes, 'translation.txt', signal, fetchMock)).toBe(0.86)
    expect(fetchMock.mock.calls[0][0]).toBe('https://auth.grammarly.com/v4/api/oauth2/token')
    expect(fetchMock.mock.calls[1][0]).toBe('https://api.grammarly.com/ecosystem/api/v2/scores')
    expect(fetchMock.mock.calls[2][0].toString()).toBe(upload)
    expect(fetchMock.mock.calls[2][1]?.headers).toBeUndefined()
    expect(fetchMock.mock.calls[2][1]?.body).toEqual(Buffer.from(bytes))
    expect(fetchMock.mock.calls[3][0]).toBe('https://api.grammarly.com/ecosystem/api/v2/scores/request-1')
  })

  it('refuses a provider upload URL outside the documented S3 endpoint', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(json({ access_token: 'token' })).mockResolvedValueOnce(json({ score_request_id: 'request-1', file_upload_url: 'https://localhost/secret' }))
    await expect(scoreWithGrammarly(credentials, new Uint8Array(), 'translation.txt', signal, fetchMock)).rejects.toMatchObject({ code: 'PROVIDER_ERROR' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('reports a missing provider score instead of inventing one', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(json({ access_token: 'token' })).mockResolvedValueOnce(json({ score_request_id: 'request-1', file_upload_url: upload })).mockResolvedValueOnce(new Response(null, { status: 200 })).mockResolvedValueOnce(json({ status: 'COMPLETED', score: null }))
    await expect(scoreWithGrammarly(credentials, new Uint8Array(), 'translation.txt', signal, fetchMock)).rejects.toMatchObject({ code: 'NO_SCORE' })
  })
})
