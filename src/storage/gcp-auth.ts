const DEFAULT_METADATA_TOKEN_URL =
  'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token'
const DEFAULT_TIMEOUT_MS = 2500
const TOKEN_REFRESH_BUFFER_SECONDS = 60

export interface AccessTokenProviderOptions {
  /** Optional explicit token override (primarily for tests). */
  envToken?: string
  /** Metadata server token endpoint URL. */
  metadataUrl?: string
  /** Request timeout in milliseconds (default 2500ms). */
  timeoutMs?: number
  /** Injectable fetch implementation for unit tests. */
  fetchImpl?: typeof fetch
  /** Injectable clock in epoch milliseconds for unit tests. */
  now?: () => number
}

interface CachedToken {
  accessToken: string
  expiresAtMs: number
}

/**
 * Zero-dependency GCP access token provider for Cloud Run / GCE environments.
 *
 * Resolution order:
 * 1. Explicit `envToken` option or `process.env.GCP_ACCESS_TOKEN`.
 * 2. Cached Metadata Server token (evicted 60 seconds before expiry).
 * 3. Cloud Run Metadata Server (`Metadata-Flavor: Google`, 2.5s timeout).
 */
export class AccessTokenProvider {
  private readonly envTokenOverride?: string
  private readonly metadataUrl: string
  private readonly timeoutMs: number
  private readonly fetchImpl: typeof fetch
  private readonly now: () => number
  private cached: CachedToken | null = null

  constructor(options: AccessTokenProviderOptions = {}) {
    this.envTokenOverride = options.envToken
    this.metadataUrl = options.metadataUrl ?? DEFAULT_METADATA_TOKEN_URL
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch
    this.now = options.now ?? (() => Date.now())
  }

  /** Clears any cached metadata access token. */
  clearCache(): void {
    this.cached = null
  }

  /**
   * Returns a valid GCP OAuth2 access token, or throws if neither `GCP_ACCESS_TOKEN`
   * nor the GCP Metadata Server is available.
   */
  async getToken(): Promise<string> {
    const envToken = (
      this.envTokenOverride ??
      process.env.GCP_ACCESS_TOKEN ??
      ''
    ).trim()
    if (envToken) {
      return envToken
    }

    const currentMs = this.now()
    if (this.cached && currentMs < this.cached.expiresAtMs) {
      return this.cached.accessToken
    }

    const response = await this.fetchImpl(this.metadataUrl, {
      method: 'GET',
      headers: {
        'Metadata-Flavor': 'Google',
      },
      signal: AbortSignal.timeout(this.timeoutMs),
    })

    if (!response.ok) {
      const body = await response.text().catch(() => '')
      throw new Error(
        `GCP Metadata Server returned HTTP ${response.status}${body ? `: ${body.slice(0, 200)}` : ''}`,
      )
    }

    const payload = (await response.json()) as {
      access_token?: unknown
      expires_in?: unknown
    }

    if (typeof payload.access_token !== 'string' || !payload.access_token.trim()) {
      throw new Error('GCP Metadata Server response missing valid access_token.')
    }

    const expiresInSec =
      typeof payload.expires_in === 'number' && Number.isFinite(payload.expires_in)
        ? payload.expires_in
        : 3600

    const ttlMs = Math.max(0, expiresInSec - TOKEN_REFRESH_BUFFER_SECONDS) * 1000
    this.cached = {
      accessToken: payload.access_token,
      expiresAtMs: currentMs + ttlMs,
    }

    return payload.access_token
  }
}
