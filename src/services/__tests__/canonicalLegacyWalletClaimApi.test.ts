import { afterEach, describe, expect, it, vi } from 'vitest'
import { bootstrapCanonicalLegacyWalletIdentity } from '../canonicalLegacyWalletClaimApi'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('canonical legacy wallet bootstrap', () => {
  it('submits only signed authentication evidence and an empty body', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      ok: true,
      version: 'ctg-wallet-legacy-claim-v1',
      legacyPreserved: true,
      sourceDigestSha256: 'a'.repeat(64),
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)

    await bootstrapCanonicalLegacyWalletIdentity(' canonical-token ', ' privy-identity-token ')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit
    expect(init).toMatchObject({
      method: 'POST',
      cache: 'no-store',
      credentials: 'omit',
      headers: {
        Accept: 'application/json',
        Authorization: 'Bearer canonical-token',
        'Content-Type': 'application/json',
        'Privy-ID-Token': 'privy-identity-token',
      },
      body: '{}',
    })
    expect(String(init.body)).not.toContain('wallet')
    expect(String(init.body)).not.toContain('privy')
    expect(String(init.body)).not.toContain('address')
  })

  it('rejects missing authentication evidence before any request', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(bootstrapCanonicalLegacyWalletIdentity('', 'identity-token')).rejects.toMatchObject({
      code: 'CANONICAL_SESSION_REQUIRED',
      status: 401,
    })
    await expect(bootstrapCanonicalLegacyWalletIdentity('canonical-token', '')).rejects.toMatchObject({
      code: 'PRIVY_IDENTITY_TOKEN_REQUIRED',
      status: 401,
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('never retries a canonical conflict or rate-limit decision', async () => {
    const conflictFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'WALLET_IDENTITY_CONFLICT' }), { status: 409 }),
    )
    vi.stubGlobal('fetch', conflictFetch)
    await expect(bootstrapCanonicalLegacyWalletIdentity('canonical-token', 'identity-token')).rejects.toMatchObject({
      code: 'WALLET_IDENTITY_CONFLICT',
      status: 409,
    })
    expect(conflictFetch).toHaveBeenCalledTimes(1)

    const rateFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'RATE_LIMITED' }), { status: 429 }),
    )
    vi.stubGlobal('fetch', rateFetch)
    await expect(bootstrapCanonicalLegacyWalletIdentity('canonical-token', 'identity-token')).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      status: 429,
    })
    expect(rateFetch).toHaveBeenCalledTimes(1)
  })

  it('replays one explicit transient server failure against the idempotent boundary', async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'WALLET_IDENTITY_LINK_FAILED' }), { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        ok: true,
        version: 'ctg-wallet-legacy-claim-v1',
        legacyPreserved: true,
      }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    const request = bootstrapCanonicalLegacyWalletIdentity('canonical-token', 'identity-token')
    await vi.advanceTimersByTimeAsync(500)
    await expect(request).resolves.toBeUndefined()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('fails closed on a malformed success contract', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, legacyPreserved: false }), { status: 200 }),
    ))

    await expect(bootstrapCanonicalLegacyWalletIdentity('canonical-token', 'identity-token')).rejects.toMatchObject({
      code: 'LEGACY_WALLET_CLAIM_CONTRACT_VIOLATION',
      status: 502,
    })
  })

  it('times out an ambiguous mutation without automatically replaying it', async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn().mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => (
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'))
        }, { once: true })
      })
    ))
    vi.stubGlobal('fetch', fetchMock)

    const request = bootstrapCanonicalLegacyWalletIdentity('canonical-token', 'identity-token')
    const assertion = expect(request).rejects.toMatchObject({
      code: 'LEGACY_WALLET_CLAIM_TIMEOUT',
      status: 504,
    })
    await vi.advanceTimersByTimeAsync(15_000)
    await assertion
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('maps external cancellation separately from an internal timeout', async () => {
    const controller = new AbortController()
    controller.abort('cancelled')
    vi.stubGlobal('fetch', vi.fn())

    await expect(bootstrapCanonicalLegacyWalletIdentity(
      'canonical-token',
      'identity-token',
      controller.signal,
    )).rejects.toMatchObject({
      code: 'LEGACY_WALLET_CLAIM_ABORTED',
      status: 408,
    })
    expect(fetch).not.toHaveBeenCalled()
  })
})
