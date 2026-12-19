/** Official Grammarly Writing Score API integration. Credentials remain on the host. */
const SCORES = 'https://api.grammarly.com/ecosystem/api/v2/scores'
const TOKEN = 'https://auth.grammarly.com/v4/api/oauth2/token'

export class GrammarlyError extends Error {
  constructor(readonly code: string) { super(code) }
}

export interface GrammarlyCredentials { clientId: string; clientSecret: string }

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new GrammarlyError('PROVIDER_ERROR')
  return value as Record<string, unknown>
}

async function json(response: Response): Promise<Record<string, unknown>> {
  if (!response.ok) throw new GrammarlyError(response.status === 401 || response.status === 403 ? 'PROVIDER_ACCESS' : 'PROVIDER_ERROR')
  try { return object(await response.json()) } catch { throw new GrammarlyError('PROVIDER_ERROR') }
}

/** Submit one explicitly requested document and wait for its provider score. */
export async function scoreWithGrammarly(
  credentials: GrammarlyCredentials,
  document: Uint8Array,
  filename: 'translation.txt' | 'translation.docx',
  signal: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<number> {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(90000)])
  const tokenData = await json(await fetchImpl(TOKEN, {
    method: 'POST', redirect: 'error', signal: deadline,
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: credentials.clientId, client_secret: credentials.clientSecret, scope: 'scores-api:read, scores-api:write' }),
  }))
  if (typeof tokenData.access_token !== 'string' || !tokenData.access_token) throw new GrammarlyError('PROVIDER_ERROR')
  const headers = { authorization: `Bearer ${tokenData.access_token}`, accept: 'application/json', 'user-agent': 'GAIP translation' }
  const created = await json(await fetchImpl(SCORES, {
    method: 'POST', redirect: 'error', signal: deadline,
    headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ filename }),
  }))
  if (typeof created.score_request_id !== 'string' || !/^[a-zA-Z0-9-]{1,100}$/.test(created.score_request_id) || typeof created.file_upload_url !== 'string') throw new GrammarlyError('PROVIDER_ERROR')
  const upload = new URL(created.file_upload_url)
  if (upload.protocol !== 'https:' || upload.username || upload.password || upload.port || !/^prod-writingscore-file-upload\.s3(?:-external-1|[.-][a-z0-9-]+)?\.amazonaws\.com$/.test(upload.hostname)) throw new GrammarlyError('PROVIDER_ERROR')
  const response = await fetchImpl(upload, { method: 'PUT', redirect: 'error', signal: deadline, body: Buffer.from(document) })
  if (!response.ok) throw new GrammarlyError('PROVIDER_ERROR')
  for (;;) {
    const result = await json(await fetchImpl(`${SCORES}/${encodeURIComponent(created.score_request_id)}`, { headers, redirect: 'error', signal: deadline }))
    if (result.status === 'COMPLETED') {
      if (result.score === null) throw new GrammarlyError('NO_SCORE')
      const score = object(result.score).general_score
      if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 1) throw new GrammarlyError('PROVIDER_ERROR')
      return score
    }
    if (result.status !== 'PENDING') throw new GrammarlyError('PROVIDER_ERROR')
    await new Promise<void>((resolve, reject) => {
      if (deadline.aborted) return reject(new GrammarlyError('TIMEOUT'))
      const timer = setTimeout(() => { deadline.removeEventListener('abort', abort); resolve() }, 2000)
      function abort() { clearTimeout(timer); reject(new GrammarlyError('TIMEOUT')) }
      deadline.addEventListener('abort', abort, { once: true })
    })
  }
}
