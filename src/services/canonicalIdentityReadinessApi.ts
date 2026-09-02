import { getCanonicalWalletIdentityReadinessUrl } from '@/config/ctgOne'
import { CanonicalWalletApiError } from '@/services/canonicalWalletApi'

export const CANONICAL_IDENTITY_READINESS_VERSION = 'ctg-wallet-identity-readiness-v1' as const

export type CanonicalIdentityReadinessCheck = {
  ready: boolean
  code: string
}

export type CanonicalIdentityReadiness = {
  version: typeof CANONICAL_IDENTITY_READINESS_VERSION
  ready: boolean
  checks: {
    canonicalSession: CanonicalIdentityReadinessCheck
    supabaseJwt: CanonicalIdentityReadinessCheck & { algorithms: string[] }
    privyVerifier: CanonicalIdentityReadinessCheck
    privyRegistry: CanonicalIdentityReadinessCheck
    storage: CanonicalIdentityReadinessCheck & {
      state: 'unlinked' | 'legacy_pending' | 'linked' | 'conflict'
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function readCheck(value: unknown): CanonicalIdentityReadinessCheck | null {
  if (!isRecord(value) || typeof value.ready !== 'boolean' || typeof value.code !== 'string') {
    return null
  }
  return { ready: value.ready, code: value.code }
}

function parseReadiness(value: unknown): CanonicalIdentityReadiness {
  if (!isRecord(value) || value.version !== CANONICAL_IDENTITY_READINESS_VERSION || typeof value.ready !== 'boolean') {
    throw new CanonicalWalletApiError('IDENTITY_READINESS_CONTRACT_VIOLATION', 502)
  }

  if (!isRecord(value.checks)) {
    throw new CanonicalWalletApiError('IDENTITY_READINESS_CONTRACT_VIOLATION', 502)
  }

  const canonicalSession = readCheck(value.checks.canonicalSession)
  const supabaseJwtBase = readCheck(value.checks.supabaseJwt)
  const privyVerifier = readCheck(value.checks.privyVerifier)
  const privyRegistry = readCheck(value.checks.privyRegistry)
  const storageBase = readCheck(value.checks.storage)
  const supabaseJwt = isRecord(value.checks.supabaseJwt) ? value.checks.supabaseJwt : null
  const storage = isRecord(value.checks.storage) ? value.checks.storage : null

  if (
    !canonicalSession ||
    !supabaseJwtBase ||
    !privyVerifier ||
    !privyRegistry ||
    !storageBase ||
    !supabaseJwt ||
    !Array.isArray(supabaseJwt.algorithms) ||
    !supabaseJwt.algorithms.every((algorithm) => typeof algorithm === 'string') ||
    !storage ||
    !['unlinked', 'legacy_pending', 'linked', 'conflict'].includes(String(storage.state))
  ) {
    throw new CanonicalWalletApiError('IDENTITY_READINESS_CONTRACT_VIOLATION', 502)
  }

  const checksReady =
    canonicalSession.ready &&
    supabaseJwtBase.ready &&
    privyVerifier.ready &&
    privyRegistry.ready &&
    storageBase.ready

  if (value.ready !== checksReady) {
    throw new CanonicalWalletApiError('IDENTITY_READINESS_CONTRACT_VIOLATION', 502)
  }

  return {
    version: CANONICAL_IDENTITY_READINESS_VERSION,
    ready: checksReady,
    checks: {
      canonicalSession,
      supabaseJwt: {
        ...supabaseJwtBase,
        algorithms: [...supabaseJwt.algorithms] as string[],
      },
      privyVerifier,
      privyRegistry,
      storage: {
        ...storageBase,
        state: storage.state as CanonicalIdentityReadiness['checks']['storage']['state'],
      },
    },
  }
}

async function readApiError(response: Response): Promise<CanonicalWalletApiError> {
  let code = 'IDENTITY_READINESS_UNAVAILABLE'
  try {
    const body = await response.json() as { error?: unknown }
    if (typeof body.error === 'string' && body.error) code = body.error
  } catch {
    // Keep bounded fallback for non-JSON upstream failures.
  }
  return new CanonicalWalletApiError(code, response.status)
}

/**
 * Non-mutating server handshake performed before another Privy ceremony.
 * The response intentionally contains readiness codes only: no wallet address,
 * provider user id, access token, verification key or migration provenance.
 */
export async function getCanonicalIdentityReadiness(
  accessToken: string,
  signal?: AbortSignal,
): Promise<CanonicalIdentityReadiness> {
  const token = accessToken.trim()
  if (!token) throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)

  const response = await fetch(getCanonicalWalletIdentityReadinessUrl(), {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    cache: 'no-store',
    credentials: 'omit',
    signal,
  })

  if (!response.ok) throw await readApiError(response)

  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new CanonicalWalletApiError('IDENTITY_READINESS_CONTRACT_VIOLATION', 502)
  }

  return parseReadiness(body)
}

export function firstCanonicalIdentityReadinessBlocker(
  readiness: CanonicalIdentityReadiness,
): string | null {
  for (const check of [
    readiness.checks.canonicalSession,
    readiness.checks.supabaseJwt,
    readiness.checks.privyVerifier,
    readiness.checks.privyRegistry,
    readiness.checks.storage,
  ]) {
    if (!check.ready) return check.code
  }

  return readiness.ready ? null : 'IDENTITY_READINESS_NOT_READY'
}
