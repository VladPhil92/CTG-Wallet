import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  firstCanonicalIdentityReadinessBlocker,
  getCanonicalIdentityReadiness,
} from './canonicalIdentityReadinessApi'

const readyPayload = {
  version: 'ctg-wallet-identity-readiness-v1',
  ready: true,
  checks: {
    canonicalSession: { ready: true, code: 'CANONICAL_SESSION_READY' },
    supabaseJwt: {
      ready: true,
      code: 'SUPABASE_ASYMMETRIC_JWKS_READY',
      algorithms: ['RS256'],
    },
    privyVerifier: { ready: true, code: 'PRIVY_IDENTITY_VERIFIER_READY' },
    privyRegistry: { ready: true, code: 'PRIVY_USER_REGISTRY_READY' },
    storage: { ready: true, code: 'IDENTITY_STORAGE_UNLINKED', state: 'unlinked' },
  },
} as const

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('canonical identity readiness handshake', () => {
  it('accepts the authenticated readiness contract without exposing identity provenance', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(readyPayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const readiness = await getCanonicalIdentityReadiness(' canonical-token ')

    expect(readiness.ready).toBe(true)
    expect(readiness.checks.supabaseJwt.algorithms).toEqual(['RS256'])
    expect(readiness.checks.privyRegistry.code).toBe('PRIVY_USER_REGISTRY_READY')
    expect(firstCanonicalIdentityReadinessBlocker(readiness)).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: 'GET',
      credentials: 'omit',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        Authorization: 'Bearer canonical-token',
      },
    })
  })

  it('returns the first server blocker before another Privy ceremony', async () => {
    const blockedPayload = {
      ...readyPayload,
      ready: false,
      checks: {
        ...readyPayload.checks,
        supabaseJwt: {
          ready: false,
          code: 'SUPABASE_ASYMMETRIC_JWKS_REQUIRED',
          algorithms: [],
        },
      },
    }

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify(blockedPayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ))

    const readiness = await getCanonicalIdentityReadiness('canonical-token')
    expect(readiness.ready).toBe(false)
    expect(firstCanonicalIdentityReadinessBlocker(readiness)).toBe('SUPABASE_ASYMMETRIC_JWKS_REQUIRED')
  })

  it('blocks before OTP when the Privy user registry is not server-ready', async () => {
    const blockedPayload = {
      ...readyPayload,
      ready: false,
      checks: {
        ...readyPayload.checks,
        privyRegistry: {
          ready: false,
          code: 'PRIVY_USER_REGISTRY_NOT_CONFIGURED',
        },
      },
    }

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify(blockedPayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ))

    const readiness = await getCanonicalIdentityReadiness('canonical-token')
    expect(readiness.ready).toBe(false)
    expect(firstCanonicalIdentityReadinessBlocker(readiness)).toBe('PRIVY_USER_REGISTRY_NOT_CONFIGURED')
  })

  it('fails closed when aggregate readiness contradicts a child blocker', async () => {
    const inconsistentPayload = {
      ...readyPayload,
      ready: true,
      checks: {
        ...readyPayload.checks,
        privyVerifier: {
          ready: false,
          code: 'PRIVY_VERIFICATION_KEY_INCOMPATIBLE',
        },
      },
    }

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify(inconsistentPayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ))

    await expect(getCanonicalIdentityReadiness('canonical-token')).rejects.toMatchObject({
      code: 'IDENTITY_READINESS_CONTRACT_VIOLATION',
      status: 502,
    })
  })

  it('fails closed on an incompatible server contract', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ version: 'unknown', ready: true, checks: {} }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ))

    await expect(getCanonicalIdentityReadiness('canonical-token')).rejects.toMatchObject({
      code: 'IDENTITY_READINESS_CONTRACT_VIOLATION',
      status: 502,
    })
  })
})
