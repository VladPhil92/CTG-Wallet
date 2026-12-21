import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'

/**
 * Runtime privacy contract for identity-convergence telemetry. Only coarse
 * phase/state and sanitised codes may reach Sentry: never ids, emails, tokens,
 * wallet addresses or request/response bodies.
 */

const ORIGIN = 'https://ctgone.com'
const span = { setAttribute: vi.fn() }
const scope = { setTag: vi.fn() }

vi.mock('@sentry/react', () => ({
  addBreadcrumb: vi.fn(),
  captureMessage: vi.fn(),
  startSpan: vi.fn((_options: unknown, callback: (activeSpan: typeof span) => unknown) => callback(span)),
  withScope: vi.fn((callback: (activeScope: typeof scope) => unknown) => callback(scope)),
}))

type Identity = typeof import('../walletIdentityObservability')
type SentryMock = typeof import('@sentry/react')

let identity: Identity
let sentry: SentryMock
let baseFetch: ReturnType<typeof vi.fn>
const originalFetch = globalThis.fetch

function dump(): string {
  return JSON.stringify([
    vi.mocked(sentry.addBreadcrumb).mock.calls,
    vi.mocked(sentry.startSpan).mock.calls.map(call => call[0]),
    vi.mocked(sentry.captureMessage).mock.calls,
    span.setAttribute.mock.calls,
    scope.setTag.mock.calls,
  ])
}

beforeEach(async () => {
  vi.resetModules()
  sentry = await import('@sentry/react')
  vi.clearAllMocks()
  baseFetch = vi.fn(async () => new Response('{"email":"alice@example.com"}', { status: 200 }))
  globalThis.fetch = baseFetch as unknown as typeof fetch
  identity = await import('../walletIdentityObservability')
})

afterEach(() => {
  globalThis.fetch = originalFetch
})

describe('observeWalletIdentityState', () => {
  it('records only coarse state for a healthy phase', () => {
    identity.observeWalletIdentityState({
      phase: 'linking_custom_auth',
      isPending: true,
      privyReady: true,
      privyAuthenticated: false,
      providerStatus: 'ready',
    })

    expect(sentry.addBreadcrumb).toHaveBeenCalledWith({
      category: 'ctg.wallet.identity',
      message: 'linking_custom_auth:state',
      level: 'info',
      data: {
        phase: 'linking_custom_auth',
        isPending: true,
        privyReady: true,
        privyAuthenticated: false,
        providerStatus: 'ready',
      },
    })
    expect(sentry.captureMessage).not.toHaveBeenCalled()
  })

  it('drops an unsafe provider status and an unsafe error code instead of forwarding them', () => {
    identity.observeWalletIdentityState({
      phase: 'complete',
      isPending: false,
      privyReady: true,
      privyAuthenticated: true,
      providerStatus: 'user alice@example.com',
      errorCode: 'failed for alice@example.com',
    })

    const text = dump()
    expect(text).not.toContain('alice@example.com')
    expect(text).not.toContain('providerStatus')
    expect(sentry.captureMessage).not.toHaveBeenCalled()
  })

  it('captures a safe error code as a warning with the identity stage tag', () => {
    identity.observeWalletIdentityState({
      phase: 'verifying_canonical_identity',
      isPending: false,
      privyReady: true,
      privyAuthenticated: true,
      errorCode: 'IDENTITY_MISMATCH',
    })

    expect(sentry.captureMessage).toHaveBeenCalledWith('CTG Wallet identity convergence failure', 'warning')
    expect(Object.fromEntries(scope.setTag.mock.calls)).toEqual({
      'ctg.wallet.operation': 'identity_convergence',
      'ctg.wallet.identity_stage': 'verifying_canonical_identity',
      'ctg.wallet.error_code': 'IDENTITY_MISMATCH',
    })
  })
})

describe('observeWalletIdentityAutoResume', () => {
  it('emits a fixed breadcrumb with no variable data', () => {
    identity.observeWalletIdentityAutoResume()
    expect(sentry.addBreadcrumb).toHaveBeenCalledWith({
      category: 'ctg.wallet.identity',
      message: 'checkpoint:auto_resume',
      level: 'info',
      data: { checkpoint: 'valid', action: 'resume_existing_ceremony' },
    })
  })
})

describe('installWalletIdentityFetchObservability', () => {
  function install() {
    identity.installWalletIdentityFetchObservability()
    return globalThis.fetch
  }

  it('ignores other origins and unreviewed routes', async () => {
    const fetchSpy = install()
    await fetchSpy('https://example.com/api/wallet/identity/link', { method: 'POST' })
    await fetchSpy(`${ORIGIN}/api/wallet/identity/link`, { method: 'GET' })
    await fetchSpy(`${ORIGIN}/api/wallet/something-else`, { method: 'POST' })

    expect(baseFetch).toHaveBeenCalledTimes(3)
    expect(sentry.startSpan).not.toHaveBeenCalled()
  })

  it('maps each reviewed identity boundary to its stage', async () => {
    const fetchSpy = install()
    const cases: Array<[string, string, string]> = [
      ['POST', '/api/wallet/identity/provider-ownership', 'provider_ownership'],
      ['POST', '/api/wallet/identity/link', 'identity_link'],
      ['POST', '/api/wallet/identity/legacy-bootstrap', 'legacy_bootstrap'],
      ['GET', '/api/wallet/overview', 'overview_refresh'],
    ]
    for (const [method, path] of cases) await fetchSpy(`${ORIGIN}${path}`, { method })

    const stages = vi.mocked(sentry.startSpan).mock.calls.map(
      call => (call[0] as unknown as { attributes: Record<string, string> }).attributes['ctg.wallet.identity_stage'],
    )
    expect(stages).toEqual(cases.map(item => item[2]))
  })

  it('is transparent and never reads headers, request bodies or response bodies', async () => {
    const fetchSpy = install()
    const init = {
      method: 'POST',
      headers: { Authorization: 'Bearer secret-jwt-token' },
      body: JSON.stringify({ email: 'alice@example.com', address: '0xwalletaddress' }),
    }
    const response = await fetchSpy(`${ORIGIN}/api/wallet/identity/link`, init)

    expect(baseFetch).toHaveBeenCalledWith(`${ORIGIN}/api/wallet/identity/link`, init)
    expect(response.bodyUsed).toBe(false)

    const text = dump()
    for (const secret of ['secret-jwt-token', 'alice@example.com', '0xwalletaddress']) {
      expect(text).not.toContain(secret)
    }
  })

  it('records a rejected request as a warning with a fixed code', async () => {
    baseFetch.mockResolvedValueOnce(new Response('{}', { status: 403 }))
    const fetchSpy = install()
    await fetchSpy(`${ORIGIN}/api/wallet/identity/link`, { method: 'POST' })

    expect(sentry.captureMessage).toHaveBeenCalledWith('CTG Wallet identity convergence failure', 'warning')
    expect(Object.fromEntries(scope.setTag.mock.calls)).toMatchObject({
      'ctg.wallet.error_code': 'IDENTITY_REQUEST_REJECTED',
      'ctg.wallet.http_status': '403',
    })
  })

  it('escalates a 5xx to an error', async () => {
    baseFetch.mockResolvedValueOnce(new Response('{}', { status: 502 }))
    const fetchSpy = install()
    await fetchSpy(`${ORIGIN}/api/wallet/overview`, { method: 'GET' })

    expect(sentry.captureMessage).toHaveBeenCalledWith('CTG Wallet identity convergence failure', 'error')
    expect(Object.fromEntries(scope.setTag.mock.calls)['ctg.wallet.error_code']).toBe('IDENTITY_UPSTREAM_SERVER_ERROR')
  })

  it('rethrows network failures unchanged and reports a sanitised code', async () => {
    const failure = new Error('socket hang up for alice@example.com')
    baseFetch.mockRejectedValueOnce(failure)
    const fetchSpy = install()

    await expect(fetchSpy(`${ORIGIN}/api/wallet/identity/link`, { method: 'POST' })).rejects.toBe(failure)
    expect(Object.fromEntries(scope.setTag.mock.calls)['ctg.wallet.error_code']).toBe('IDENTITY_NETWORK_REQUEST_FAILED')
    expect(dump()).not.toContain('alice@example.com')
  })

  it('installs only once', () => {
    identity.installWalletIdentityFetchObservability()
    const wrapped = globalThis.fetch
    identity.installWalletIdentityFetchObservability()
    expect(globalThis.fetch).toBe(wrapped)
  })
})
