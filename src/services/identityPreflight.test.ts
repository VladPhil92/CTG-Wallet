import { describe, expect, it, vi } from 'vitest'
import type { CanonicalIdentityCanary } from '@/services/canonicalIdentityCanaryApi'
import type { CanonicalIdentityReadiness } from '@/services/canonicalIdentityReadinessApi'
import { runCanonicalIdentityPreflight } from '@/services/identityPreflight'

const readyReadiness: CanonicalIdentityReadiness = {
  version: 'ctg-wallet-identity-readiness-v1',
  ready: true,
  checks: {
    canonicalSession: { ready: true, code: 'CANONICAL_SESSION_READY' },
    supabaseJwt: { ready: true, code: 'SUPABASE_JWT_READY', algorithms: ['ES256'] },
    privyVerifier: { ready: true, code: 'PRIVY_VERIFIER_READY' },
    privyRegistry: { ready: true, code: 'PRIVY_REGISTRY_READY' },
    storage: { ready: true, code: 'IDENTITY_STORAGE_READY', state: 'linked' },
  },
}

const readyCanary: CanonicalIdentityCanary = {
  version: 'ctg-wallet-identity-convergence-canary-v1',
  eligible: true,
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

const nonEligibleCanary: CanonicalIdentityCanary = {
  version: 'ctg-wallet-identity-convergence-canary-v1',
  eligible: false,
  canConverge: false,
  certified: false,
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

const conflictCanary: CanonicalIdentityCanary = {
  version: 'ctg-wallet-identity-convergence-canary-v1',
  eligible: true,
  canConverge: false,
  certified: false,
  state: 'conflict',
  code: 'IDENTITY_CONVERGENCE_CANARY_INCONSISTENT',
  checks: {
    adminCanary: true,
    identityLink: true,
    externalAccount: true,
    legacyEvidence: true,
    auditEvidence: false,
  },
}

describe('runCanonicalIdentityPreflight', () => {
  it('starts readiness and canary GET contracts concurrently', async () => {
    let resolveReadiness!: (value: CanonicalIdentityReadiness) => void
    let resolveCanary!: (value: CanonicalIdentityCanary) => void
    const readinessPromise = new Promise<CanonicalIdentityReadiness>((resolve) => {
      resolveReadiness = resolve
    })
    const canaryPromise = new Promise<CanonicalIdentityCanary>((resolve) => {
      resolveCanary = resolve
    })

    const getReadiness = vi.fn(() => readinessPromise)
    const getCanary = vi.fn(() => canaryPromise)

    const preflight = runCanonicalIdentityPreflight('token', undefined, {
      getReadiness,
      getCanary,
    })

    expect(getReadiness).toHaveBeenCalledTimes(1)
    expect(getCanary).toHaveBeenCalledTimes(1)

    resolveReadiness(readyReadiness)
    resolveCanary(readyCanary)

    await expect(preflight).resolves.toEqual({ status: 'ready' })
  })

  it('preserves readiness blocker precedence even when the parallel canary fails', async () => {
    const blockedReadiness: CanonicalIdentityReadiness = {
      ...readyReadiness,
      ready: false,
      checks: {
        ...readyReadiness.checks,
        storage: {
          ready: false,
          code: 'IDENTITY_STORAGE_INCONSISTENT',
          state: 'conflict',
        },
      },
    }

    const result = await runCanonicalIdentityPreflight('token', undefined, {
      getReadiness: vi.fn(async () => blockedReadiness),
      getCanary: vi.fn(async () => {
        throw new Error('canary unavailable')
      }),
    })

    expect(result).toEqual({
      status: 'blocked',
      code: 'IDENTITY_STORAGE_INCONSISTENT',
    })
  })

  it('fails closed when readiness itself fails', async () => {
    const readinessError = new Error('readiness unavailable')

    await expect(runCanonicalIdentityPreflight('token', undefined, {
      getReadiness: vi.fn(async () => {
        throw readinessError
      }),
      getCanary: vi.fn(async () => readyCanary),
    })).rejects.toBe(readinessError)
  })

  it('blocks a non-eligible canary after readiness passes', async () => {
    const result = await runCanonicalIdentityPreflight('token', undefined, {
      getReadiness: vi.fn(async () => readyReadiness),
      getCanary: vi.fn(async () => nonEligibleCanary),
    })

    expect(result).toEqual({
      status: 'blocked',
      code: 'IDENTITY_CONVERGENCE_CANARY_ADMIN_ONLY',
    })
  })

  it('blocks an eligible canary conflict without changing the returned code', async () => {
    const result = await runCanonicalIdentityPreflight('token', undefined, {
      getReadiness: vi.fn(async () => readyReadiness),
      getCanary: vi.fn(async () => conflictCanary),
    })

    expect(result).toEqual({
      status: 'blocked',
      code: 'IDENTITY_CONVERGENCE_CANARY_INCONSISTENT',
    })
  })
})
