import { afterEach, describe, expect, it, vi } from 'vitest'
import { getCanonicalIdentityCanary } from './canonicalIdentityCanaryApi'

const readyPayload = {
  version: 'ctg-wallet-identity-convergence-canary-v1',
  eligible: true,
  canConverge: true,
  certified: false,
  state: 'ready_to_converge',
  code: 'IDENTITY_CONVERGENCE_CANARY_READY',
  checks: {
    adminCanary: true,
    identityLink: false,
    externalAccount: false,
    legacyEvidence: false,
    auditEvidence: false,
  },
} as const

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('canonical identity convergence canary', () => {
  it('accepts the bounded admin canary contract before Privy authentication', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(readyPayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const canary = await getCanonicalIdentityCanary(' canonical-token ')

    expect(canary.state).toBe('ready_to_converge')
    expect(canary.eligible).toBe(true)
    expect(canary.canConverge).toBe(true)
    expect(canary.certified).toBe(false)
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

  it('accepts the only resumable pre-OTP shape: pending legacy evidence without persisted identity', async () => {
    const resumable = {
      ...readyPayload,
      code: 'IDENTITY_CONVERGENCE_CANARY_RESUMABLE',
      checks: {
        adminCanary: true,
        identityLink: false,
        externalAccount: false,
        legacyEvidence: true,
        auditEvidence: false,
      },
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify(resumable), { status: 200 }),
    ))

    const canary = await getCanonicalIdentityCanary('canonical-token')
    expect(canary.state).toBe('ready_to_converge')
    expect(canary.code).toBe('IDENTITY_CONVERGENCE_CANARY_RESUMABLE')
    expect(canary.checks.legacyEvidence).toBe(true)
  })

  it('accepts a fully certified convergence without identity authority material', async () => {
    const certified = {
      ...readyPayload,
      canConverge: false,
      certified: true,
      state: 'converged',
      code: 'IDENTITY_CONVERGENCE_CANARY_CERTIFIED',
      checks: {
        adminCanary: true,
        identityLink: true,
        externalAccount: true,
        legacyEvidence: true,
        auditEvidence: true,
      },
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify(certified), { status: 200 }),
    ))

    const canary = await getCanonicalIdentityCanary('canonical-token')
    expect(canary.certified).toBe(true)
    expect(canary.state).toBe('converged')
  })

  it('accepts a non-eligible caller as a deliberate pre-OTP block', async () => {
    const notEligible = {
      ...readyPayload,
      eligible: false,
      canConverge: false,
      state: 'not_eligible',
      code: 'IDENTITY_CONVERGENCE_CANARY_ADMIN_ONLY',
      checks: {
        adminCanary: false,
        identityLink: false,
        externalAccount: false,
        legacyEvidence: false,
        auditEvidence: false,
      },
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify(notEligible), { status: 200 }),
    ))

    const canary = await getCanonicalIdentityCanary('canonical-token')
    expect(canary.eligible).toBe(false)
    expect(canary.state).toBe('not_eligible')
  })

  it('fails closed if the server contract exposes an unexpected authority field', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        ...readyPayload,
        walletAddress: '0x0000000000000000000000000000000000000000',
      }), { status: 200 }),
    ))

    await expect(getCanonicalIdentityCanary('canonical-token')).rejects.toMatchObject({
      code: 'IDENTITY_CONVERGENCE_CANARY_CONTRACT_VIOLATION',
      status: 502,
    })
  })

  it('fails closed when canary booleans contradict the reported state', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        ...readyPayload,
        certified: true,
      }), { status: 200 }),
    ))

    await expect(getCanonicalIdentityCanary('canonical-token')).rejects.toMatchObject({
      code: 'IDENTITY_CONVERGENCE_CANARY_CONTRACT_VIOLATION',
      status: 502,
    })
  })

  it('fails closed when a nominally ready canary carries any persisted identity evidence', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        ...readyPayload,
        checks: {
          ...readyPayload.checks,
          identityLink: true,
        },
      }), { status: 200 }),
    ))

    await expect(getCanonicalIdentityCanary('canonical-token')).rejects.toMatchObject({
      code: 'IDENTITY_CONVERGENCE_CANARY_CONTRACT_VIOLATION',
      status: 502,
    })
  })

  it('fails closed when a ready shape uses the wrong state code', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        ...readyPayload,
        code: 'IDENTITY_CONVERGENCE_CANARY_PARTIAL',
      }), { status: 200 }),
    ))

    await expect(getCanonicalIdentityCanary('canonical-token')).rejects.toMatchObject({
      code: 'IDENTITY_CONVERGENCE_CANARY_CONTRACT_VIOLATION',
      status: 502,
    })
  })
})
