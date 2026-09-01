import { getCanonicalWalletLegacyBootstrapUrl } from '@/config/ctgOne'
import { CanonicalWalletApiError } from '@/services/canonicalWalletApi'

async function readApiError(response: Response): Promise<CanonicalWalletApiError> {
  let code = 'LEGACY_WALLET_CLAIM_FAILED'
  try {
    const body = await response.json() as { error?: unknown }
    if (typeof body.error === 'string' && body.error) code = body.error
  } catch {
    // Keep bounded fallback code for non-JSON upstream failures.
  }
  return new CanonicalWalletApiError(code, response.status)
}

/**
 * Finalize a legacy identity claim using signed identity evidence only.
 *
 * No wallet address, Privy user id, digest or migration provenance is accepted
 * from this client. CTG One derives all of those values from the verified
 * Privy identity token and persists the canonical link server-side.
 */
export async function bootstrapCanonicalLegacyWalletIdentity(
  accessToken: string,
  privyIdentityToken: string,
  signal?: AbortSignal,
): Promise<void> {
  const canonicalToken = accessToken.trim()
  const identityToken = privyIdentityToken.trim()
  if (!canonicalToken) throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)
  if (!identityToken) throw new CanonicalWalletApiError('PRIVY_IDENTITY_TOKEN_REQUIRED', 401)

  const response = await fetch(getCanonicalWalletLegacyBootstrapUrl(), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${canonicalToken}`,
      'Content-Type': 'application/json',
      'Privy-ID-Token': identityToken,
    },
    body: JSON.stringify({}),
    cache: 'no-store',
    credentials: 'omit',
    signal,
  })

  if (!response.ok) throw await readApiError(response)

  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new CanonicalWalletApiError('LEGACY_WALLET_CLAIM_CONTRACT_VIOLATION', 502)
  }

  if (
    typeof body !== 'object' ||
    body === null ||
    !('ok' in body) ||
    body.ok !== true ||
    !('legacyPreserved' in body) ||
    body.legacyPreserved !== true
  ) {
    throw new CanonicalWalletApiError('LEGACY_WALLET_CLAIM_CONTRACT_VIOLATION', 502)
  }
}
