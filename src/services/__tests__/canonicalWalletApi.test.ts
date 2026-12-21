import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CanonicalWalletApiError,
  WALLET_CHAIN_RECONCILIATION_VERSION,
  WALLET_CHAIN_SUBMISSION_VERSION,
  authorizeCanonicalCryptoSendIntent,
  createCanonicalCryptoSendIntent,
  reconcileCanonicalCryptoSendIntent,
  registerCanonicalCryptoSendSubmission,
} from '../canonicalWalletApi'
import { WALLET_INTENT_CONTRACT_VERSION, type CanonicalWalletIntent } from '../walletIntentContract'

/**
 * Money-movement transport contract. Every function here sits between the
 * browser and CTG One's durable intent API. The client must reject anything the
 * server returns that does not match what it asked for, and must never invent a
 * different transaction hash than the one it was given.
 */
const INTENT_ID = '123e4567-e89b-42d3-a456-426614174000'
const USER_ID = '223e4567-e89b-42d3-a456-426614174001'
const KEY = 'idempotency-key-0001'
const WALLET = '0x742d35cc6634c0532925a3b8d4c9e5d4b2c1a8f1'
const DESTINATION = '0x1111111111111111111111111111111111111111'
const TX = `0x${'ab'.repeat(32)}`
const OTHER_TX = `0x${'cd'.repeat(32)}`
const DIGEST = 'f'.repeat(64)
const TOKEN = 'access-token'
const NOW = '2026-12-21T10:00:00.000Z'

const created = (overrides: Partial<CanonicalWalletIntent> = {}): CanonicalWalletIntent => ({
  version: WALLET_INTENT_CONTRACT_VERSION,
  id: INTENT_ID,
  canonicalUserId: USER_ID,
  idempotencyKey: KEY,
  kind: 'crypto_send',
  status: 'created',
  rail: 'polygon',
  chainId: 137,
  assetSymbol: 'POL',
  amountBaseUnits: '1000000000000000000',
  amountCents: null,
  destinationAddress: DESTINATION,
  txHash: null,
  externalReference: null,
  replacedByReference: null,
  createdAt: NOW,
  updatedAt: NOW,
  settledAt: null,
  ...overrides,
})

const authorized = (overrides: Partial<CanonicalWalletIntent> = {}) => created({ status: 'authorized', ...overrides })

const request = {
  idempotencyKey: KEY,
  chainId: 137 as const,
  assetSymbol: 'pol',
  amountBaseUnits: '1000000000000000000',
  destinationAddress: DESTINATION.toUpperCase().replace('0X', '0x'),
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const fetchMock = vi.fn()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

async function codeOf(promise: Promise<unknown>): Promise<{ code: string; status: number }> {
  try {
    await promise
  } catch (error) {
    expect(error).toBeInstanceOf(CanonicalWalletApiError)
    const apiError = error as CanonicalWalletApiError
    return { code: apiError.code, status: apiError.status }
  }
  throw new Error('expected the call to reject')
}

describe('createCanonicalCryptoSendIntent', () => {
  it('requires a session token before any network call', async () => {
    expect(await codeOf(createCanonicalCryptoSendIntent('  ', request))).toEqual({
      code: 'CANONICAL_SESSION_REQUIRED',
      status: 401,
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ['a short idempotency key', { idempotencyKey: 'too-short' }, 'INTENT_IDEMPOTENCY_KEY_INVALID'],
    ['an unsupported chain', { chainId: 1 as unknown as 137 }, 'WALLET_INTENT_CHAIN_UNSUPPORTED'],
    ['an unsupported asset', { assetSymbol: 'DOGE' }, 'WALLET_INTENT_ASSET_UNSUPPORTED'],
    ['a zero amount', { amountBaseUnits: '0' }, 'WALLET_INTENT_AMOUNT_INVALID'],
    ['an amount with leading zeros', { amountBaseUnits: '007' }, 'WALLET_INTENT_AMOUNT_INVALID'],
    ['a decimal amount', { amountBaseUnits: '1.5' }, 'WALLET_INTENT_AMOUNT_INVALID'],
    ['an oversized amount', { amountBaseUnits: '1'.repeat(79) }, 'WALLET_INTENT_AMOUNT_INVALID'],
    ['a malformed destination', { destinationAddress: '0x1234' }, 'WALLET_INTENT_DESTINATION_INVALID'],
  ])('rejects %s before calling CTG One', async (_label, patch, code) => {
    expect(await codeOf(createCanonicalCryptoSendIntent(TOKEN, { ...request, ...patch }))).toEqual({
      code,
      status: 400,
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sends a normalised request with the bearer token and no ambient credentials', async () => {
    fetchMock.mockResolvedValue(json({ replayed: false, intent: created() }))
    const result = await createCanonicalCryptoSendIntent(` ${TOKEN} `, {
      ...request,
      idempotencyKey: `  ${KEY}  `,
    })

    expect(result.replayed).toBe(false)
    expect(result.intent.status).toBe('created')
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toMatch(/\/api\/wallet\/intents$/)
    expect(init.method).toBe('POST')
    expect(init.credentials).toBe('omit')
    expect(init.cache).toBe('no-store')
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN}`)
    expect(JSON.parse(init.body as string)).toEqual({
      version: WALLET_INTENT_CONTRACT_VERSION,
      kind: 'crypto_send',
      idempotencyKey: KEY,
      rail: 'polygon',
      chainId: 137,
      assetSymbol: 'POL',
      amountBaseUnits: '1000000000000000000',
      destinationAddress: DESTINATION,
    })
  })

  it('surfaces the server error code and status', async () => {
    fetchMock.mockResolvedValue(json({ error: 'WALLET_RATE_LIMITED' }, 429))
    expect(await codeOf(createCanonicalCryptoSendIntent(TOKEN, request))).toEqual({
      code: 'WALLET_RATE_LIMITED',
      status: 429,
    })
  })

  it('falls back to a generic code when the error body is not JSON', async () => {
    fetchMock.mockResolvedValue(new Response('<html>bad gateway</html>', { status: 502 }))
    expect(await codeOf(createCanonicalCryptoSendIntent(TOKEN, request))).toEqual({
      code: 'WALLET_INTENT_CREATE_FAILED',
      status: 502,
    })
  })

  it.each([
    ['a different amount', created({ amountBaseUnits: '2000000000000000000' })],
    ['a different destination', created({ destinationAddress: '0x2222222222222222222222222222222222222222' })],
    ['a different asset', created({ assetSymbol: 'USDC' })],
    ['a different idempotency key', created({ idempotencyKey: 'another-key-000001' })],
    ['an already authorized status', created({ status: 'authorized' })],
    ['a transaction hash before any broadcast', created({ txHash: TX })],
    ['a settled timestamp', created({ settledAt: NOW })],
  ])('rejects a response carrying %s', async (_label, intent) => {
    fetchMock.mockResolvedValue(json({ replayed: false, intent }))
    expect(await codeOf(createCanonicalCryptoSendIntent(TOKEN, request))).toEqual({
      code: 'WALLET_INTENT_CREATE_CONTRACT_VIOLATION',
      status: 502,
    })
  })

  it('rejects a malformed or non-JSON success body', async () => {
    fetchMock.mockResolvedValueOnce(new Response('not json', { status: 200 }))
    expect((await codeOf(createCanonicalCryptoSendIntent(TOKEN, request))).code).toBe(
      'WALLET_INTENT_CREATE_CONTRACT_VIOLATION',
    )
    fetchMock.mockResolvedValueOnce(json({ intent: created() }))
    expect((await codeOf(createCanonicalCryptoSendIntent(TOKEN, request))).code).toBe(
      'WALLET_INTENT_CREATE_CONTRACT_VIOLATION',
    )
    fetchMock.mockResolvedValueOnce(json({ replayed: false, intent: { id: 'nope' } }))
    expect((await codeOf(createCanonicalCryptoSendIntent(TOKEN, request))).code).toBe(
      'WALLET_INTENT_CREATE_CONTRACT_VIOLATION',
    )
  })

  it('preserves the replayed flag for an idempotent retry', async () => {
    fetchMock.mockResolvedValue(json({ replayed: true, intent: created() }))
    expect((await createCanonicalCryptoSendIntent(TOKEN, request)).replayed).toBe(true)
  })
})

describe('authorizeCanonicalCryptoSendIntent', () => {
  const okBody = (overrides: Record<string, unknown> = {}) => ({
    version: 'ctg-wallet-authorization-v1',
    replayed: false,
    authorizedAt: NOW,
    authorizedWalletAddress: WALLET,
    simulationDigestSha256: DIGEST,
    intent: authorized(),
    ...overrides,
  })

  it('refuses an intent that is not freshly created, without a network call', async () => {
    expect(await codeOf(authorizeCanonicalCryptoSendIntent(TOKEN, authorized(), WALLET))).toEqual({
      code: 'WALLET_AUTH_INTENT_NOT_CREATED',
      status: 409,
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('refuses a malformed expected wallet and a missing session', async () => {
    expect((await codeOf(authorizeCanonicalCryptoSendIntent(TOKEN, created(), '0xabc'))).code).toBe(
      'WALLET_AUTH_EXPECTED_WALLET_INVALID',
    )
    expect((await codeOf(authorizeCanonicalCryptoSendIntent('', created(), WALLET))).code).toBe(
      'CANONICAL_SESSION_REQUIRED',
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('returns the server evidence normalised to lowercase', async () => {
    fetchMock.mockResolvedValue(
      json(okBody({ authorizedWalletAddress: WALLET.toUpperCase().replace('0X', '0x'), simulationDigestSha256: DIGEST.toUpperCase() })),
    )
    const result = await authorizeCanonicalCryptoSendIntent(TOKEN, created(), WALLET)
    expect(result.authorizedWalletAddress).toBe(WALLET)
    expect(result.simulationDigestSha256).toBe(DIGEST)
    expect(result.intent.status).toBe('authorized')
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toContain(`/api/wallet/intents/${INTENT_ID}/authorize`)
    expect(JSON.parse(init.body as string)).toEqual({ version: 'ctg-wallet-authorization-v1' })
  })

  it.each([
    ['authorised for a different wallet', okBody({ authorizedWalletAddress: DESTINATION })],
    ['a malformed simulation digest', okBody({ simulationDigestSha256: 'zz' })],
    ['an unknown contract version', okBody({ version: 'ctg-wallet-authorization-v0' })],
    ['an invalid authorization time', okBody({ authorizedAt: 'yesterday' })],
    ['a different intent id', okBody({ intent: authorized({ id: '323e4567-e89b-42d3-a456-426614174002' }) })],
    ['a different amount', okBody({ intent: authorized({ amountBaseUnits: '5' }) })],
    ['a different destination', okBody({ intent: authorized({ destinationAddress: WALLET }) })],
    ['an intent that is still created', okBody({ intent: created() })],
    ['a transaction hash already present', okBody({ intent: authorized({ txHash: TX }) })],
  ])('rejects %s', async (_label, body) => {
    fetchMock.mockResolvedValue(json(body))
    expect(await codeOf(authorizeCanonicalCryptoSendIntent(TOKEN, created(), WALLET))).toEqual({
      code: 'WALLET_AUTH_CONTRACT_VIOLATION',
      status: 502,
    })
  })

  it('surfaces a server refusal', async () => {
    fetchMock.mockResolvedValue(json({ error: 'WALLET_SIMULATION_FAILED' }, 422))
    expect(await codeOf(authorizeCanonicalCryptoSendIntent(TOKEN, created(), WALLET))).toEqual({
      code: 'WALLET_SIMULATION_FAILED',
      status: 422,
    })
  })
})

describe('registerCanonicalCryptoSendSubmission', () => {
  const okBody = (overrides: Record<string, unknown> = {}) => ({
    version: WALLET_CHAIN_SUBMISSION_VERSION,
    replayed: false,
    intentId: INTENT_ID,
    status: 'submitted',
    txHash: TX,
    submittedAt: NOW,
    ...overrides,
  })

  it('only registers a hash for an authorized intent', async () => {
    expect(await codeOf(registerCanonicalCryptoSendSubmission(TOKEN, created(), TX))).toEqual({
      code: 'WALLET_CHAIN_INTENT_NOT_AUTHORIZED',
      status: 409,
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects a malformed hash before calling CTG One', async () => {
    expect((await codeOf(registerCanonicalCryptoSendSubmission(TOKEN, authorized(), '0x1234'))).code).toBe(
      'WALLET_CHAIN_TX_HASH_INVALID',
    )
    expect((await codeOf(registerCanonicalCryptoSendSubmission('', authorized(), TX))).code).toBe(
      'CANONICAL_SESSION_REQUIRED',
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('registers exactly the hash it was given, lowercased', async () => {
    fetchMock.mockResolvedValue(json(okBody({ txHash: TX.toUpperCase().replace('0X', '0x') })))
    const result = await registerCanonicalCryptoSendSubmission(TOKEN, authorized(), TX.toUpperCase().replace('0X', '0x'))
    expect(result.txHash).toBe(TX)
    expect(result.status).toBe('submitted')
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toContain(`/api/wallet/intents/${INTENT_ID}/submit`)
    expect(JSON.parse(init.body as string)).toEqual({ version: WALLET_CHAIN_SUBMISSION_VERSION, txHash: TX })
  })

  it('refuses a server reply that names a different hash (same-hash rule)', async () => {
    fetchMock.mockResolvedValue(json(okBody({ txHash: OTHER_TX })))
    expect(await codeOf(registerCanonicalCryptoSendSubmission(TOKEN, authorized(), TX))).toEqual({
      code: 'WALLET_CHAIN_SUBMISSION_CONTRACT_VIOLATION',
      status: 502,
    })
  })

  it.each([
    ['a different intent', okBody({ intentId: '323e4567-e89b-42d3-a456-426614174002' })],
    ['a status other than submitted', okBody({ status: 'pending_external' })],
    ['an unknown version', okBody({ version: 'ctg-wallet-chain-submission-v0' })],
    ['an invalid timestamp', okBody({ submittedAt: 'soon' })],
    ['a missing replayed flag', okBody({ replayed: undefined })],
  ])('rejects %s', async (_label, body) => {
    fetchMock.mockResolvedValue(json(body))
    expect((await codeOf(registerCanonicalCryptoSendSubmission(TOKEN, authorized(), TX))).code).toBe(
      'WALLET_CHAIN_SUBMISSION_CONTRACT_VIOLATION',
    )
  })

  it('lets a failed registration be retried with the same hash', async () => {
    fetchMock.mockResolvedValueOnce(json({ error: 'TEMPORARILY_UNAVAILABLE' }, 503))
    expect((await codeOf(registerCanonicalCryptoSendSubmission(TOKEN, authorized(), TX))).status).toBe(503)
    fetchMock.mockResolvedValueOnce(json(okBody({ replayed: true })))
    const retry = await registerCanonicalCryptoSendSubmission(TOKEN, authorized(), TX)
    expect(retry.replayed).toBe(true)
    const bodies = fetchMock.mock.calls.map(call => JSON.parse((call[1] as RequestInit).body as string).txHash)
    expect(bodies).toEqual([TX, TX])
  })
})

describe('reconcileCanonicalCryptoSendIntent', () => {
  const observation = (overrides: Record<string, unknown> = {}) => ({
    status: 'pending_external',
    blockNumber: null,
    confirmations: null,
    failureCode: null,
    evidenceDigestSha256: DIGEST,
    ...overrides,
  })
  const okBody = (overrides: Record<string, unknown> = {}, obs: Record<string, unknown> = {}) => ({
    version: WALLET_CHAIN_RECONCILIATION_VERSION,
    replayed: false,
    intentId: INTENT_ID,
    status: 'pending_external',
    txHash: TX,
    submittedAt: NOW,
    chainLastCheckedAt: NOW,
    chainObservedAt: null,
    chainConfirmedAt: null,
    chainBlockNumber: null,
    chainConfirmations: null,
    chainFailureCode: null,
    settledAt: null,
    observation: observation(obs),
    ...overrides,
  })

  it('validates the hash and session before calling CTG One', async () => {
    expect((await codeOf(reconcileCanonicalCryptoSendIntent(TOKEN, INTENT_ID, 'nope'))).code).toBe(
      'WALLET_CHAIN_TX_HASH_INVALID',
    )
    expect((await codeOf(reconcileCanonicalCryptoSendIntent('', INTENT_ID, TX))).code).toBe(
      'CANONICAL_SESSION_REQUIRED',
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sends only the contract version; the server derives hash and evidence', async () => {
    fetchMock.mockResolvedValue(json(okBody()))
    const result = await reconcileCanonicalCryptoSendIntent(TOKEN, INTENT_ID, TX)
    expect(result.status).toBe('pending_external')
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toContain(`/api/wallet/intents/${INTENT_ID}/reconcile`)
    expect(JSON.parse(init.body as string)).toEqual({ version: WALLET_CHAIN_RECONCILIATION_VERSION })
  })

  it('accepts a confirmed and a reconciled observation with chain evidence', async () => {
    fetchMock.mockResolvedValue(
      json(
        okBody(
          {
            status: 'reconciled',
            chainObservedAt: NOW,
            chainConfirmedAt: NOW,
            chainBlockNumber: 123,
            chainConfirmations: 14,
            settledAt: NOW,
          },
          { status: 'reconciled', blockNumber: 123, confirmations: 14 },
        ),
      ),
    )
    const result = await reconcileCanonicalCryptoSendIntent(TOKEN, INTENT_ID, TX)
    expect(result.status).toBe('reconciled')
    expect(result.chainConfirmations).toBe(14)
    expect(result.observation.blockNumber).toBe(123)
    expect(result.settledAt).toBe(NOW)
  })

  it('reports a trusted chain failure without hiding its code', async () => {
    fetchMock.mockResolvedValue(
      json(
        okBody(
          { status: 'failed', chainFailureCode: 'TX_REVERTED' },
          { status: 'failed', failureCode: 'TX_REVERTED' },
        ),
      ),
    )
    const result = await reconcileCanonicalCryptoSendIntent(TOKEN, INTENT_ID, TX)
    expect(result.status).toBe('failed')
    expect(result.chainFailureCode).toBe('TX_REVERTED')
  })

  it.each([
    ['a different intent id', okBody({ intentId: '323e4567-e89b-42d3-a456-426614174002' })],
    ['a different transaction hash', okBody({ txHash: OTHER_TX })],
    ['an unknown version', okBody({ version: 'ctg-wallet-chain-reconciliation-v0' })],
    ['a status the client does not know', okBody({ status: 'maybe' })],
    ['a status that disagrees with the observation', okBody({ status: 'reconciled' })],
    ['a malformed evidence digest', okBody({}, { evidenceDigestSha256: 'not-a-digest' })],
    ['a negative confirmation count', okBody({ chainConfirmations: -1 })],
    ['a zero block number', okBody({ chainBlockNumber: 0 })],
    ['a non-integer confirmation count', okBody({ chainConfirmations: 1.5 })],
    ['an invalid settled timestamp', okBody({ settledAt: 'later' })],
    ['a missing nullable field', okBody({ chainFailureCode: undefined })],
    ['a missing observation', okBody({ observation: undefined })],
  ])('rejects %s', async (_label, body) => {
    fetchMock.mockResolvedValue(json(body))
    expect(await codeOf(reconcileCanonicalCryptoSendIntent(TOKEN, INTENT_ID, TX))).toEqual({
      code: 'WALLET_CHAIN_RECONCILIATION_CONTRACT_VIOLATION',
      status: 502,
    })
  })

  it('never rebroadcasts: a transport or server error only throws', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('network down'))
    await expect(reconcileCanonicalCryptoSendIntent(TOKEN, INTENT_ID, TX)).rejects.toThrow('network down')
    fetchMock.mockResolvedValueOnce(json({ error: 'WALLET_RECONCILE_BUSY' }, 409))
    expect(await codeOf(reconcileCanonicalCryptoSendIntent(TOKEN, INTENT_ID, TX))).toEqual({
      code: 'WALLET_RECONCILE_BUSY',
      status: 409,
    })
    // Only reconciliation endpoints were contacted; nothing resembling a broadcast.
    const urls = fetchMock.mock.calls.map(call => String(call[0]))
    expect(urls.every(url => url.endsWith('/reconcile'))).toBe(true)
  })
})
