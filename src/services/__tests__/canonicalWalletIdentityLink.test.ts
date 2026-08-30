import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CanonicalWalletApiError,
  linkCanonicalWalletIdentity,
} from '../canonicalWalletApi'

const CANONICAL_TOKEN = 'supabase-access-token'
const PRIVY_IDENTITY_TOKEN = 'privy-identity-token'

function mockFetch(response: Response) {
  const fetchMock = vi.fn().mockResolvedValue(response)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('canonical wallet trusted identity link client', () => {
  it('never submits a browser wallet address and uses both verified auth transports', async () => {
    const fetchMock = mockFetch(new Response(JSON.stringify({ ok: true, identity: {} }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }))

    await linkCanonicalWalletIdentity(
      CANONICAL_TOKEN,
      PRIVY_IDENTITY_TOKEN,
      'legacy_preserve',
    )

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://ctgone.com/api/wallet/identity/link')
    expect(init.method).toBe('POST')
    expect(init.credentials).toBe('omit')
    expect(init.headers).toMatchObject({
      Authorization: `Bearer ${CANONICAL_TOKEN}`,
      'Privy-ID-Token': PRIVY_IDENTITY_TOKEN,
      'Content-Type': 'application/json',
    })

    const body = JSON.parse(String(init.body)) as Record<string, unknown>
    expect(body).toEqual({ linkMode: 'legacy_preserve' })
    expect(body).not.toHaveProperty('walletAddress')
    expect(body).not.toHaveProperty('evmAddress')
    expect(body).not.toHaveProperty('expectedLegacyWalletAddress')
  })

  it('fails locally when either canonical or Privy authentication evidence is missing', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(linkCanonicalWalletIdentity('', PRIVY_IDENTITY_TOKEN, 'new'))
      .rejects.toMatchObject({ code: 'CANONICAL_SESSION_REQUIRED', status: 401 })
    await expect(linkCanonicalWalletIdentity(CANONICAL_TOKEN, '', 'new'))
      .rejects.toMatchObject({ code: 'PRIVY_IDENTITY_TOKEN_REQUIRED', status: 401 })

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('surfaces server conflicts without retrying as a different migration mode', async () => {
    const fetchMock = mockFetch(new Response(JSON.stringify({ error: 'WALLET_IDENTITY_CONFLICT' }), {
      status: 409,
      headers: { 'Content-Type': 'application/json' },
    }))

    await expect(linkCanonicalWalletIdentity(
      CANONICAL_TOKEN,
      PRIVY_IDENTITY_TOKEN,
      'new',
    )).rejects.toMatchObject({
      code: 'WALLET_IDENTITY_CONFLICT',
      status: 409,
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('rejects an unexpected success payload instead of treating it as linking authority', async () => {
    mockFetch(new Response(JSON.stringify({ identity: {} }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }))

    try {
      await linkCanonicalWalletIdentity(
        CANONICAL_TOKEN,
        PRIVY_IDENTITY_TOKEN,
        'legacy_preserve',
      )
      throw new Error('Expected link contract violation')
    } catch (error) {
      expect(error).toBeInstanceOf(CanonicalWalletApiError)
      expect(error).toMatchObject({
        code: 'WALLET_IDENTITY_LINK_CONTRACT_VIOLATION',
        status: 502,
      })
    }
  })
})
