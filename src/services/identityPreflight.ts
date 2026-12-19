import {
  getCanonicalIdentityCanary,
  type CanonicalIdentityCanary,
} from '@/services/canonicalIdentityCanaryApi'
import {
  firstCanonicalIdentityReadinessBlocker,
  getCanonicalIdentityReadiness,
  type CanonicalIdentityReadiness,
} from '@/services/canonicalIdentityReadinessApi'

export type IdentityPreflightResult =
  | { status: 'ready' }
  | { status: 'blocked'; code: string }

type ReadinessFetcher = (
  accessToken: string,
  signal?: AbortSignal,
) => Promise<CanonicalIdentityReadiness>

type CanaryFetcher = (
  accessToken: string,
  signal?: AbortSignal,
) => Promise<CanonicalIdentityCanary>

type IdentityPreflightDependencies = {
  getReadiness?: ReadinessFetcher
  getCanary?: CanaryFetcher
}

/**
 * Read-only startup certification for the CTG One -> Privy identity boundary.
 *
 * Readiness and canary are independent authenticated GET contracts. Starting
 * both requests together removes one network round trip from the normal wallet
 * bootstrap without caching, weakening, or skipping either security check.
 *
 * Promise.allSettled is deliberate: the historical fail-closed precedence is
 * preserved. A readiness error/blocker is evaluated before the canary result,
 * exactly as in the former sequential implementation. This means a concurrent
 * canary failure can never mask a more authoritative readiness blocker.
 */
export async function runCanonicalIdentityPreflight(
  accessToken: string,
  signal?: AbortSignal,
  dependencies: IdentityPreflightDependencies = {},
): Promise<IdentityPreflightResult> {
  const getReadiness = dependencies.getReadiness ?? getCanonicalIdentityReadiness
  const getCanary = dependencies.getCanary ?? getCanonicalIdentityCanary

  const [readinessResult, canaryResult] = await Promise.allSettled([
    getReadiness(accessToken, signal),
    getCanary(accessToken, signal),
  ])

  if (readinessResult.status === 'rejected') {
    throw readinessResult.reason
  }

  const blocker = firstCanonicalIdentityReadinessBlocker(readinessResult.value)
  if (blocker) {
    return { status: 'blocked', code: blocker }
  }

  if (canaryResult.status === 'rejected') {
    throw canaryResult.reason
  }

  const canary = canaryResult.value
  if (!canary.eligible) {
    return {
      status: 'blocked',
      code: 'IDENTITY_CONVERGENCE_CANARY_ADMIN_ONLY',
    }
  }

  if (canary.state === 'conflict') {
    return { status: 'blocked', code: canary.code }
  }

  return { status: 'ready' }
}
