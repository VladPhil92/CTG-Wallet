import { afterEach, describe, expect, it, vi } from 'vitest'
import { inspectCanonicalPrivyOwnership } from '../canonicalPrivyOwnershipApi'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('canonical Privy ownership preflight', () => {
  it('accepts only a verified ready-to-link server contract', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      ok: true,
      state: 'ready_to_link',
      historicalWalletOwnerVerified: true,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(inspectCanonicalPrivyOwnership(
      ' canonical-token ',
      'did:privy:historical',
      '0x1111111111111111111111111111111111111111',
    )).resolves.toEqual({
      state: 'ready_to_link',
      historicalWalletOwnerVerified: true,
    })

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
      },
    })
    expect(JSON.parse(String(init.body))).toEqual({
      historicalPrivyUserId: 'did:privy:historical',
      historicalWalletAddress: '0x1111111111111111111111111111111111111111',
    })
  })

  it('treats a 409 ownership conflict as terminal and never retries it', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      ok: false,
      state: 'ownership_conflict',
    }), { status: 409, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(inspectCanonicalPrivyOwnership(
      'canonical-token',
      'did:privy:historical',
      '0x1111111111111111111111111111111111111111',
    )).rejects.toMatchObject({
      code: 'PRIVY_IDENTITY_OWNERSHIP_CONFLICT',
      status: 409,
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('retries one explicit transient server failure before succeeding', async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'PRIVY_USER_REGISTRY_UNAVAILABLE' }), { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        ok: true,
        state: 'already_same_principal',
        historicalWalletOwnerVerified: true,
      }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    const request = inspectCanonicalPrivyOwnership(
      'canonical-token',
      'did:privy:historical',
      '0x1111111111111111111111111111111111111111',
    )
    await vi.advanceTimersByTimeAsync(400)

    await expect(request).resolves.toEqual({
      state: 'already_same_principal',
      historicalWalletOwnerVerified: true,
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('fails closed on a malformed successful response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, state: 'ready_to_link' }), { status: 200 }),
    ))

    await expect(inspectCanonicalPrivyOwnership(
      'canonical-token',
      'did:privy:historical',
      '0x1111111111111111111111111111111111111111',
    )).rejects.toMatchObject({
      code: 'PRIVY_OWNERSHIP_PREFLIGHT_CONTRACT_VIOLATION',
      status: 502,
    })
  })

  it('terminates a hung preflight with a deterministic timeout error', async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn().mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => (
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'))
        }, { once: true })
      })
    ))
    vi.stubGlobal('fetch', fetchMock)

    const request = inspectCanonicalPrivyOwnership(
      'canonical-token',
      'did:privy:historical',
      '0x1111111111111111111111111111111111111111',
    )
    const assertion = expect(request).rejects.toMatchObject({
      code: 'PRIVY_OWNERSHIP_PREFLIGHT_TIMEOUT',
      status: 504,
    })
    await vi.advanceTimersByTimeAsync(12_000)
    await assertion
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
