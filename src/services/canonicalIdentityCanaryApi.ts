import { getCanonicalWalletIdentityCanaryUrl } from '@/config/ctgOne'
import { CanonicalWalletApiError } from '@/services/canonicalWalletApi'

export const CANONICAL_IDENTITY_CANARY_VERSION =
  'ctg-wallet-identity-convergence-canary-v1' as const

export type CanonicalIdentityCanaryState =
  | 'not_eligible'
  | 'ready_to_converge'
  | 'converged'
  | 'conflict'

export type CanonicalIdentityCanary = {
  version: typeof CANONICAL_IDENTITY_CANARY_VERSION
  eligible: boolean
  canConverge: boolean
  certified: boolean
  state: CanonicalIdentityCanaryState
  code: string
  checks: {
    adminCanary: boolean
    identityLink: boolean
    externalAccount: boolean
    legacyEvidence: boolean
    auditEvidence: boolean
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function hasExactKeys(value: Record<string, unknown>, expected: readonly string[]): boolean {
  const keys = Object.keys(value).sort()
  return keys.length === expected.length && expected.every((key, index) => keys[index] === key)
}

function parseCanary(value: unknown): CanonicalIdentityCanary {
  if (!isRecord(value)) {
    throw new CanonicalWalletApiError('IDENTITY_CONVERGENCE_CANARY_CONTRACT_VIOLATION', 502)
  }

  const topKeys = ['canConverge', 'certified', 'checks', 'code', 'eligible', 'state', 'version'].sort()
  if (!hasExactKeys(value, topKeys)) {
    throw new CanonicalWalletApiError('IDENTITY_CONVERGENCE_CANARY_CONTRACT_VIOLATION', 502)
  }

  if (
    value.version !== CANONICAL_IDENTITY_CANARY_VERSION
    || typeof value.eligible !== 'boolean'
    || typeof value.canConverge !== 'boolean'
    || typeof value.certified !== 'boolean'
    || typeof value.code !== 'string'
    || !['not_eligible', 'ready_to_converge', 'converged', 'conflict'].includes(String(value.state))
    || !isRecord(value.checks)
  ) {
    throw new CanonicalWalletApiError('IDENTITY_CONVERGENCE_CANARY_CONTRACT_VIOLATION', 502)
  }

  const checkKeys = ['adminCanary', 'auditEvidence', 'externalAccount', 'identityLink', 'legacyEvidence'].sort()
  if (!hasExactKeys(value.checks, checkKeys)) {
    throw new CanonicalWalletApiError('IDENTITY_CONVERGENCE_CANARY_CONTRACT_VIOLATION', 502)
  }

  const checks = value.checks
  if (
    typeof checks.adminCanary !== 'boolean'
    || typeof checks.identityLink !== 'boolean'
    || typeof checks.externalAccount !== 'boolean'
    || typeof checks.legacyEvidence !== 'boolean'
    || typeof checks.auditEvidence !== 'boolean'
  ) {
    throw new CanonicalWalletApiError('IDENTITY_CONVERGENCE_CANARY_CONTRACT_VIOLATION', 502)
  }

  const state = value.state as CanonicalIdentityCanaryState
  const semanticsValid =
    (state === 'not_eligible'
      && value.eligible === false
      && value.canConverge === false
      && value.certified === false
      && checks.adminCanary === false)
    || (state === 'ready_to_converge'
      && value.eligible === true
      && value.canConverge === true
      && value.certified === false
      && checks.adminCanary === true)
    || (state === 'converged'
      && value.eligible === true
      && value.canConverge === false
      && value.certified === true
      && Object.values(checks).every(Boolean))
    || (state === 'conflict'
      && value.eligible === true
      && value.canConverge === false
      && value.certified === false
      && checks.adminCanary === true)

  if (!semanticsValid) {
    throw new CanonicalWalletApiError('IDENTITY_CONVERGENCE_CANARY_CONTRACT_VIOLATION', 502)
  }

  return {
    version: CANONICAL_IDENTITY_CANARY_VERSION,
    eligible: value.eligible,
    canConverge: value.canConverge,
    certified: value.certified,
    state,
    code: value.code,
    checks: {
      adminCanary: checks.adminCanary,
      identityLink: checks.identityLink,
      externalAccount: checks.externalAccount,
      legacyEvidence: checks.legacyEvidence,
      auditEvidence: checks.auditEvidence,
    },
  }
}

async function readApiError(response: Response): Promise<CanonicalWalletApiError> {
  let code = 'IDENTITY_CONVERGENCE_CANARY_UNAVAILABLE'
  try {
    const body = await response.json() as { error?: unknown }
    if (typeof body.error === 'string' && body.error) code = body.error
  } catch {
    // Keep bounded fallback for non-JSON upstream failures.
  }
  return new CanonicalWalletApiError(code, response.status)
}

/**
 * Read-only, authenticated pre-OTP canary check. The server contract is limited
 * to state/codes/booleans and deliberately carries no UUID, Privy DID, wallet
 * address, token, database id or migration digest.
 */
export async function getCanonicalIdentityCanary(
  accessToken: string,
  signal?: AbortSignal,
): Promise<CanonicalIdentityCanary> {
  const token = accessToken.trim()
  if (!token) throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)

  const response = await fetch(getCanonicalWalletIdentityCanaryUrl(), {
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
    throw new CanonicalWalletApiError('IDENTITY_CONVERGENCE_CANARY_CONTRACT_VIOLATION', 502)
  }

  return parseCanary(body)
}
