import { getCanonicalWalletProviderOwnershipUrl } from '@/config/ctgOne'
import { CanonicalWalletApiError } from '@/services/canonicalWalletApi'
import {
  fetchIdentityBoundary,
  IdentityBoundaryFetchError,
} from '@/services/identityBoundaryFetch'

export type CanonicalPrivyOwnershipState =
  | 'ready_to_link'
  | 'already_same_principal'
  | 'ownership_conflict'

export type CanonicalPrivyOwnershipPreflight = {
  state: CanonicalPrivyOwnershipState
  historicalWalletOwnerVerified: true
  conflictingPrincipalHasEmbeddedWallet?: boolean
  conflictingPrincipalLinkedAccountCount?: number
}

const OWNERSHIP_PREFLIGHT_TIMEOUT_MS = 12_000
const OWNERSHIP_PREFLIGHT_RETRY_DELAY_MS = 400
const OWNERSHIP_PREFLIGHT_TRANSIENT_STATUSES = new Set([502, 503, 504])

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

async function readApiError(response: Response): Promise<CanonicalWalletApiError> {
  let code = response.status === 409
    ? 'PRIVY_IDENTITY_OWNERSHIP_CONFLICT'
    : 'PRIVY_OWNERSHIP_PREFLIGHT_UNAVAILABLE'
  try {
    const body = await response.json() as { error?: unknown; state?: unknown }
    if (body.state === 'ownership_conflict') code = 'PRIVY_IDENTITY_OWNERSHIP_CONFLICT'
    else if (typeof body.error === 'string' && body.error) code = body.error
  } catch {
    // Keep bounded fallback for malformed/non-JSON upstream failures.
  }
  return new CanonicalWalletApiError(code, response.status)
}

/**
 * Read-only server ownership inventory. Browser values are lookup coordinates,
 * never authority: CTG One independently asks Privy who owns the address/custom
 * auth id, and final persistence still requires the signed Privy identity token.
 *
 * This decisive boundary is time-bounded. Only pre-mutation transport failures
 * and explicit gateway/service-unavailable responses are replayed once; 4xx
 * ownership/authentication decisions are terminal and never retried.
 */
export async function inspectCanonicalPrivyOwnership(
  accessToken: string,
  historicalPrivyUserId: string,
  historicalWalletAddress: string,
): Promise<CanonicalPrivyOwnershipPreflight> {
  const token = accessToken.trim()
  if (!token) throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)

  let response: Response
  try {
    response = await fetchIdentityBoundary(
      getCanonicalWalletProviderOwnershipUrl(),
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ historicalPrivyUserId, historicalWalletAddress }),
        cache: 'no-store',
        credentials: 'omit',
      },
      {
        timeoutMs: OWNERSHIP_PREFLIGHT_TIMEOUT_MS,
        maxAttempts: 2,
        retryDelayMs: OWNERSHIP_PREFLIGHT_RETRY_DELAY_MS,
        retryStatuses: OWNERSHIP_PREFLIGHT_TRANSIENT_STATUSES,
      },
    )
  } catch (error) {
    if (error instanceof IdentityBoundaryFetchError) {
      throw new CanonicalWalletApiError(
        error.kind === 'timeout'
          ? 'PRIVY_OWNERSHIP_PREFLIGHT_TIMEOUT'
          : 'PRIVY_OWNERSHIP_PREFLIGHT_UNAVAILABLE',
        error.kind === 'timeout' ? 504 : 503,
      )
    }
    throw error
  }

  if (!response.ok) throw await readApiError(response)

  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new CanonicalWalletApiError('PRIVY_OWNERSHIP_PREFLIGHT_CONTRACT_VIOLATION', 502)
  }

  if (
    !isRecord(body)
    || body.ok !== true
    || !['ready_to_link', 'already_same_principal'].includes(String(body.state))
    || body.historicalWalletOwnerVerified !== true
  ) {
    throw new CanonicalWalletApiError('PRIVY_OWNERSHIP_PREFLIGHT_CONTRACT_VIOLATION', 502)
  }

  return {
    state: body.state as Exclude<CanonicalPrivyOwnershipState, 'ownership_conflict'>,
    historicalWalletOwnerVerified: true,
  }
}
