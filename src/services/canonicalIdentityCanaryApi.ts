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

const CONFLICT_CODES = new Set([
  'IDENTITY_CONVERGENCE_CANARY_AMBIGUOUS',
  'IDENTITY_CONVERGENCE_CANARY_EVIDENCE_CONFLICT',
  'IDENTITY_CONVERGENCE_CANARY_PARTIAL',
  'IDENTITY_CONVERGENCE_CANARY_INCONSISTENT',
])

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function hasExactKeys(value: Record<string, unknown>, expected: readonly string[]): boolean {
  const keys = Object.keys(value).sort()
  return keys.length === expected.length && expected.every((key, index) => keys[index] === key)
}

function contractViolation(): never {
  throw new CanonicalWalletApiError('IDENTITY_CONVERGENCE_CANARY_CONTRACT_VIOLATION', 502)
}

function parseCanary(value: unknown): CanonicalIdentityCanary {
  if (!isRecord(value)) contractViolation()

  const topKeys = ['canConverge', 'certified', 'checks', 'code', 'eligible', 'state', 'version'].sort()
  if (!hasExactKeys(value, topKeys)) contractViolation()

  if (
    value.version !== CANONICAL_IDENTITY_CANARY_VERSION
    || typeof value.eligible !== 'boolean'
    || typeof value.canConverge !== 'boolean'
    || typeof value.certified !== 'boolean'
    || typeof value.code !== 'string'
    || !['not_eligible', 'ready_to_converge', 'converged', 'conflict'].includes(String(value.state))
    || !isRecord(value.checks)
  ) {
    contractViolation()
  }

  const checkKeys = ['adminCanary', 'auditEvidence', 'externalAccount', 'identityLink', 'legacyEvidence'].sort()
  if (!hasExactKeys(value.checks, checkKeys)) contractViolation()

  const checks = value.checks
  if (
    typeof checks.adminCanary !== 'boolean'
    || typeof checks.identityLink !== 'boolean'
    || typeof checks.externalAccount !== 'boolean'
    || typeof checks.legacyEvidence !== 'boolean'
    || typeof checks.auditEvidence !== 'boolean'
  ) {
    contractViolation()
  }

  const state = value.state as CanonicalIdentityCanaryState
  const noPersistedEvidence =
    checks.identityLink === false
    && checks.externalAccount === false
    && checks.legacyEvidence === false
    && checks.auditEvidence === false
  const resumableEvidence =
    checks.identityLink === false
    && checks.externalAccount === false
    && checks.legacyEvidence === true
    && checks.auditEvidence === false

  const semanticsValid =
    (state === 'not_eligible'
      && value.code === 'IDENTITY_CONVERGENCE_CANARY_ADMIN_ONLY'
      && value.eligible === false
      && value.canConverge === false
      && value.certified === false
      && checks.adminCanary === false
      && noPersistedEvidence)
    || (state === 'ready_to_converge'
      && value.code === 'IDENTITY_CONVERGENCE_CANARY_READY'
      && value.eligible === true
      && value.canConverge === true
      && value.certified === false
      && checks.adminCanary === true
      && noPersistedEvidence)
    || (state === 'ready_to_converge'
      && value.code === 'IDENTITY_CONVERGENCE_CANARY_RESUMABLE'
      && value.eligible === true
      && value.canConverge === true
      && value.certified === false
      && checks.adminCanary === true
      && resumableEvidence)
    || (state === 'converged'
      && value.code === 'IDENTITY_CONVERGENCE_CANARY_CERTIFIED'
      && value.eligible === true
      && value.canConverge === false
      && value.certified === true
      && Object.values(checks).every(Boolean))
    || (state === 'conflict'
      && CONFLICT_CODES.has(value.code)
      && value.eligible === true
      && value.canConverge === false
      && value.certified === false
      && checks.adminCanary === true)

  if (!semanticsValid) contractViolation()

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
