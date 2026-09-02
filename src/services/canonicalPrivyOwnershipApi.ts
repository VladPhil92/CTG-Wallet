import { getCanonicalWalletProviderOwnershipUrl } from '@/config/ctgOne'
import { CanonicalWalletApiError } from '@/services/canonicalWalletApi'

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
 */
export async function inspectCanonicalPrivyOwnership(
  accessToken: string,
  historicalPrivyUserId: string,
  historicalWalletAddress: string,
): Promise<CanonicalPrivyOwnershipPreflight> {
  const token = accessToken.trim()
  if (!token) throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)

  const response = await fetch(getCanonicalWalletProviderOwnershipUrl(), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ historicalPrivyUserId, historicalWalletAddress }),
    cache: 'no-store',
    credentials: 'omit',
  })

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
