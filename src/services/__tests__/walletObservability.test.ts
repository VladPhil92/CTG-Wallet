import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'

/**
 * Runtime contract for wallet lifecycle telemetry.
 *
 * The static platform script proves the source text of the observability layer.
 * These tests prove its behaviour: the correlation fingerprint matches CTG One,
 * the fetch wrapper is transparent, and nothing sensitive reaches Sentry.
 */

const INTENT_ID = '123e4567-e89b-42d3-a456-426614174000'
// First 16 hex chars of SHA-256(lowercase UUID). Pinned so an algorithm change
// cannot silently break correlation with the CTG One operational workers.
const INTENT_FINGERPRINT = '320159ebe3219112'
const ORIGIN = 'https://ctgone.com'
const SECRET_TOKEN = 'Bearer super-secret-access-token'

const span = { setAttribute: vi.fn() }
const scope = { setTag: vi.fn() }

vi.mock('@sentry/react', () => ({
  addBreadcrumb: vi.fn(),
  captureMessage: vi.fn(),
  startSpan: vi.fn((_options: unknown, callback: (activeSpan: typeof span) => unknown) => callback(span)),
  withScope: vi.fn((callback: (activeScope: typeof scope) => unknown) => callback(scope)),
}))

type Observability = typeof import('../walletObservability')
type SentryMock = typeof import('@sentry/react')

let observability: Observability
let sentry: SentryMock
let baseFetch: ReturnType<typeof vi.fn>
const originalFetch = globalThis.fetch

/** Everything the layer handed to Sentry, as one searchable string. */
function telemetryDump(): string {
  return JSON.stringify([
    vi.mocked(sentry.addBreadcrumb).mock.calls,
    vi.mocked(sentry.startSpan).mock.calls.map(call => call[0]),
    vi.mocked(sentry.captureMessage).mock.calls,
    span.setAttribute.mock.calls,
    scope.setTag.mock.calls,
  ])
}

type SpanOptions = { name: string; attributes: Record<string, string> }

function spanOptions(index: number): SpanOptions {
  return vi.mocked(sentry.startSpan).mock.calls[index][0] as unknown as SpanOptions
}

function breadcrumbs() {
  return vi.mocked(sentry.addBreadcrumb).mock.calls.map(call => call[0] as {
    message: string
    level: string
    data: Record<string, unknown>
  })
}

beforeEach(async () => {
  vi.resetModules()
  sentry = await import('@sentry/react')
  vi.clearAllMocks()
  baseFetch = vi.fn(async () => new Response('{"secret":"body"}', { status: 200 }))
  globalThis.fetch = baseFetch as unknown as typeof fetch
  observability = await import('../walletObservability')
})

afterEach(() => {
  globalThis.fetch = originalFetch
  vi.unstubAllGlobals()
})

describe('walletIntentFingerprint', () => {
  it('matches the shared CTG One fingerprint (16 hex chars of SHA-256)', async () => {
    expect(await observability.walletIntentFingerprint(INTENT_ID)).toBe(INTENT_FINGERPRINT)
  })

  it('normalises case and surrounding whitespace before hashing', async () => {
    expect(await observability.walletIntentFingerprint(`  ${INTENT_ID.toUpperCase()}\n`)).toBe(INTENT_FINGERPRINT)
  })

  it('returns undefined for anything that is not a UUID', async () => {
    for (const value of ['', 'not-a-uuid', '0x' + 'ab'.repeat(32), `${INTENT_ID}-extra`, '1234']) {
      expect(await observability.walletIntentFingerprint(value)).toBeUndefined()
    }
  })

  it('is best-effort: returns undefined when Web Crypto is unavailable', async () => {
    vi.stubGlobal('crypto', undefined)
    expect(await observability.walletIntentFingerprint(INTENT_ID)).toBeUndefined()
  })

  it('is best-effort: returns undefined when hashing throws', async () => {
    vi.stubGlobal('crypto', { subtle: { digest: vi.fn().mockRejectedValue(new Error('boom')) } })
    expect(await observability.walletIntentFingerprint(INTENT_ID)).toBeUndefined()
  })
})

describe('installWalletFetchObservability', () => {
  function install() {
    observability.installWalletFetchObservability()
    return globalThis.fetch
  }

  it('leaves requests to other origins untouched and unobserved', async () => {
    const fetchSpy = install()
    await fetchSpy(`https://example.com/api/wallet/intents/${INTENT_ID}/authorize`, { method: 'POST' })
    expect(baseFetch).toHaveBeenCalledOnce()
    expect(sentry.startSpan).not.toHaveBeenCalled()
    expect(sentry.addBreadcrumb).not.toHaveBeenCalled()
  })

  it('ignores canonical routes that are not reviewed lifecycle stages', async () => {
    const fetchSpy = install()
    await fetchSpy(`${ORIGIN}/api/wallet/overview`, { method: 'GET' })
    await fetchSpy(`${ORIGIN}/api/wallet/intents/${INTENT_ID}/submit`, { method: 'GET' })
    await fetchSpy(`${ORIGIN}/api/wallet/intents/not-a-uuid/reconcile`, { method: 'POST' })
    expect(baseFetch).toHaveBeenCalledTimes(3)
    expect(sentry.startSpan).not.toHaveBeenCalled()
  })

  it('observes an authorize call with only the fingerprint, never the intent UUID', async () => {
    const fetchSpy = install()
    await fetchSpy(`${ORIGIN}/api/wallet/intents/${INTENT_ID}/authorize`, {
      method: 'POST',
      headers: { Authorization: SECRET_TOKEN },
      body: JSON.stringify({ destination: '0xdeadbeef', amount: '12.5' }),
    })

    const options = spanOptions(0)
    expect(options.name).toBe('ctg.wallet.authorize')
    expect(options.attributes['ctg.wallet.intent_fingerprint']).toBe(INTENT_FINGERPRINT)

    const dump = telemetryDump()
    expect(dump).not.toContain(INTENT_ID)
    expect(dump).not.toContain('super-secret-access-token')
    expect(dump).not.toContain('0xdeadbeef')
    expect(dump).not.toContain('12.5')
    expect(dump).not.toContain('"secret"')

    expect(breadcrumbs().map(crumb => crumb.message)).toEqual(['authorize:started', 'authorize:succeeded'])
    expect(breadcrumbs()[1].data).toMatchObject({ stage: 'authorize', statusCode: 200, intentFingerprint: INTENT_FINGERPRINT })
  })

  it('maps each reviewed route to its stage', async () => {
    const fetchSpy = install()
    const cases: Array<[string, string, string]> = [
      ['POST', '/api/wallet/intents', 'intent_create'],
      ['POST', '/api/wallet/canary/preflight', 'provider_preflight'],
      ['POST', `/api/wallet/intents/${INTENT_ID}/authorize?execution=canary`, 'execution_revalidation'],
      ['POST', `/api/wallet/intents/${INTENT_ID}/canary-client`, 'client_provenance'],
      ['POST', `/api/wallet/intents/${INTENT_ID}/submit`, 'submit'],
      ['POST', `/api/wallet/intents/${INTENT_ID}/reconcile`, 'reconcile'],
      ['GET', `/api/wallet/intents/${INTENT_ID}/evidence`, 'evidence'],
    ]
    for (const [method, path] of cases) await fetchSpy(`${ORIGIN}${path}`, { method })

    const stages = vi.mocked(sentry.startSpan).mock.calls.map(
      (_call, index) => spanOptions(index).attributes['ctg.wallet.stage'],
    )
    expect(stages).toEqual(cases.map(item => item[2]))
  })

  it('intent_create has no fingerprint because response bodies are never read', async () => {
    const fetchSpy = install()
    const response = await fetchSpy(`${ORIGIN}/api/wallet/intents`, { method: 'POST' })

    const options = spanOptions(0)
    expect(options.attributes).not.toHaveProperty('ctg.wallet.intent_fingerprint')
    expect(response.bodyUsed).toBe(false)
  })

  it('is transparent: forwards the original arguments and returns the untouched response', async () => {
    const fetchSpy = install()
    const init = { method: 'POST', headers: { Authorization: SECRET_TOKEN }, body: '{"a":1}' }
    const response = await fetchSpy(`${ORIGIN}/api/wallet/intents/${INTENT_ID}/submit`, init)

    expect(baseFetch).toHaveBeenCalledWith(`${ORIGIN}/api/wallet/intents/${INTENT_ID}/submit`, init)
    expect(response.bodyUsed).toBe(false)
    expect(await response.json()).toEqual({ secret: 'body' })
  })

  it('records a 4xx as a failed breadcrumb without alerting Sentry', async () => {
    baseFetch.mockResolvedValueOnce(new Response('{}', { status: 409 }))
    const fetchSpy = install()
    const response = await fetchSpy(`${ORIGIN}/api/wallet/intents/${INTENT_ID}/submit`, { method: 'POST' })

    expect(response.status).toBe(409)
    expect(breadcrumbs()[1]).toMatchObject({
      level: 'error',
      data: { outcome: 'failed', statusCode: 409, errorCode: 'WALLET_REQUEST_REJECTED' },
    })
    expect(sentry.captureMessage).not.toHaveBeenCalled()
  })

  it('captures a 5xx with safe tags only', async () => {
    baseFetch.mockResolvedValueOnce(new Response('{}', { status: 503 }))
    const fetchSpy = install()
    await fetchSpy(`${ORIGIN}/api/wallet/intents/${INTENT_ID}/reconcile`, { method: 'POST' })

    expect(sentry.captureMessage).toHaveBeenCalledWith('CTG Wallet lifecycle failure', 'error')
    const tags = Object.fromEntries(scope.setTag.mock.calls)
    expect(tags).toEqual({
      'ctg.wallet.operation': 'crypto_send',
      'ctg.wallet.stage': 'reconcile',
      'ctg.wallet.error_code': 'WALLET_UPSTREAM_SERVER_ERROR',
      'ctg.wallet.http_status': '503',
      'ctg.wallet.intent_fingerprint': INTENT_FINGERPRINT,
    })
    expect(telemetryDump()).not.toContain(INTENT_ID)
  })

  it('rethrows network failures unchanged and reports a sanitised code', async () => {
    const failure = new Error('connect to 10.0.0.5 failed for user alice@example.com')
    baseFetch.mockRejectedValueOnce(failure)
    const fetchSpy = install()

    await expect(fetchSpy(`${ORIGIN}/api/wallet/intents/${INTENT_ID}/submit`, { method: 'POST' })).rejects.toBe(failure)

    const tags = Object.fromEntries(scope.setTag.mock.calls)
    expect(tags['ctg.wallet.error_code']).toBe('WALLET_NETWORK_REQUEST_FAILED')
    const dump = telemetryDump()
    expect(dump).not.toContain('alice@example.com')
    expect(dump).not.toContain('10.0.0.5')
  })

  it('keeps an error message only when it is already a safe uppercase code', async () => {
    baseFetch.mockRejectedValueOnce(new Error('PROVIDER_UNAVAILABLE'))
    const fetchSpy = install()
    await expect(fetchSpy(`${ORIGIN}/api/wallet/intents/${INTENT_ID}/submit`, { method: 'POST' })).rejects.toThrow('PROVIDER_UNAVAILABLE')
    expect(Object.fromEntries(scope.setTag.mock.calls)['ctg.wallet.error_code']).toBe('PROVIDER_UNAVAILABLE')
  })

  it('installs only once', async () => {
    observability.installWalletFetchObservability()
    const wrapped = globalThis.fetch
    observability.installWalletFetchObservability()
    expect(globalThis.fetch).toBe(wrapped)
  })

  it('still performs the request when the fingerprint cannot be computed', async () => {
    vi.stubGlobal('crypto', undefined)
    const fetchSpy = install()
    const response = await fetchSpy(`${ORIGIN}/api/wallet/intents/${INTENT_ID}/submit`, { method: 'POST' })

    expect(response.status).toBe(200)
    expect(baseFetch).toHaveBeenCalledOnce()
    const options = spanOptions(0)
    expect(options.attributes).not.toHaveProperty('ctg.wallet.intent_fingerprint')
  })
})

describe('observeWalletLocalStage', () => {
  it('returns the operation result and records timing with the fingerprint only', async () => {
    const result = await observability.observeWalletLocalStage(
      'broadcast',
      async () => ({ hash: '0xabc123', amount: '99' }),
      'WALLET_BROADCAST_FAILED',
      INTENT_ID,
    )

    expect(result).toEqual({ hash: '0xabc123', amount: '99' })
    expect(breadcrumbs().map(crumb => crumb.message)).toEqual(['broadcast:started', 'broadcast:succeeded'])
    expect(breadcrumbs()[1].data).toMatchObject({ stage: 'broadcast', intentFingerprint: INTENT_FINGERPRINT })

    const dump = telemetryDump()
    expect(dump).not.toContain(INTENT_ID)
    expect(dump).not.toContain('0xabc123')
    expect(dump).not.toContain('"99"')
  })

  it('rethrows the original error and reports only the fallback code for unsafe messages', async () => {
    const failure = new Error('signer rejected 0xabc123 for 99 POL')

    await expect(observability.observeWalletLocalStage(
      'broadcast',
      async () => { throw failure },
      'WALLET_BROADCAST_FAILED',
      INTENT_ID,
    )).rejects.toBe(failure)

    const tags = Object.fromEntries(scope.setTag.mock.calls)
    expect(tags).toMatchObject({
      'ctg.wallet.stage': 'broadcast',
      'ctg.wallet.error_code': 'WALLET_BROADCAST_FAILED',
      'ctg.wallet.intent_fingerprint': INTENT_FINGERPRINT,
    })
    const dump = telemetryDump()
    expect(dump).not.toContain('0xabc123')
    expect(dump).not.toContain('99 POL')
  })

  it('works without an intent id', async () => {
    await observability.observeWalletLocalStage('provider_preflight', async () => 'ok', 'WALLET_PREFLIGHT_FAILED')
    expect(breadcrumbs()[0].data).not.toHaveProperty('intentFingerprint')
  })
})

describe('walletTracesSampler', () => {
  it('always keeps send lifecycle spans', () => {
    for (const stage of ['intent_create', 'provider_preflight', 'authorize', 'execution_revalidation', 'client_provenance', 'broadcast', 'submit', 'reconcile', 'evidence']) {
      expect(observability.walletTracesSampler({ name: `ctg.wallet.${stage}` })).toBe(1)
    }
  })

  it('keeps identity and unrelated spans on the default rate to bound volume', () => {
    expect(observability.walletTracesSampler({ name: 'ctg.wallet.identity.overview_refresh' })).toBe(observability.WALLET_DEFAULT_TRACES_SAMPLE_RATE)
    expect(observability.walletTracesSampler({ name: 'GET /dashboard' })).toBe(observability.WALLET_DEFAULT_TRACES_SAMPLE_RATE)
    expect(observability.walletTracesSampler({})).toBe(observability.WALLET_DEFAULT_TRACES_SAMPLE_RATE)
  })

  it('inherits the parent sampling decision so traces are never partial', () => {
    expect(observability.walletTracesSampler({ name: 'ctg.wallet.submit', parentSampled: false })).toBe(0)
    expect(observability.walletTracesSampler({ name: 'GET /dashboard', parentSampled: true })).toBe(1)
  })
})
