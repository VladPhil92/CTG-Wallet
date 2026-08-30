import {
  getCanonicalWalletIdentityLinkUrl,
  getCanonicalWalletOverviewUrl,
  getCtgOneCopTopUpUrl,
} from '@/config/ctgOne'
import {
  loadCanonicalWalletOverview,
  type CanonicalWalletOverview,
} from '@/services/canonicalWalletOverview'

export class CanonicalWalletApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
  ) {
    super(code)
    this.name = 'CanonicalWalletApiError'
  }
}

async function readApiError(response: Response, fallbackCode: string): Promise<CanonicalWalletApiError> {
  let code = fallbackCode
  try {
    const body = await response.json() as { error?: unknown }
    if (typeof body.error === 'string' && body.error) code = body.error
  } catch {
    // Preserve the generic error code when the upstream response is not JSON.
  }
  return new CanonicalWalletApiError(code, response.status)
}

export async function fetchCanonicalWalletOverview(
  accessToken: string,
  signal?: AbortSignal,
): Promise<CanonicalWalletOverview> {
  const token = accessToken.trim()
  if (!token) throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)

  return loadCanonicalWalletOverview(async () => {
    const response = await fetch(getCanonicalWalletOverviewUrl(), {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      cache: 'no-store',
      credentials: 'omit',
      signal,
    })

    if (!response.ok) throw await readApiError(response, 'WALLET_READ_UNAVAILABLE')
    return response.json()
  })
}

export type CanonicalWalletIdentityLinkMode = 'new' | 'legacy_preserve'

/**
 * Submit only authentication evidence and an explicit link mode. Wallet/EVM
 * addresses are intentionally never accepted from this client boundary; the
 * CTG One server derives the embedded address from the verified Privy identity
 * token and re-checks trusted legacy migration evidence before persisting.
 *
 * A successful POST is not signing authority. Callers must refetch the canonical
 * Wallet V2 overview and wait for a verified primary Privy EVM account before
 * enabling blockchain signing.
 */
export async function linkCanonicalWalletIdentity(
  accessToken: string,
  privyIdentityToken: string,
  linkMode: CanonicalWalletIdentityLinkMode,
  signal?: AbortSignal,
): Promise<void> {
  const canonicalToken = accessToken.trim()
  const identityToken = privyIdentityToken.trim()

  if (!canonicalToken) {
    throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)
  }
  if (!identityToken) {
    throw new CanonicalWalletApiError('PRIVY_IDENTITY_TOKEN_REQUIRED', 401)
  }
  if (linkMode !== 'new' && linkMode !== 'legacy_preserve') {
    throw new CanonicalWalletApiError('INVALID_WALLET_IDENTITY_LINK_MODE', 400)
  }

  const response = await fetch(getCanonicalWalletIdentityLinkUrl(), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${canonicalToken}`,
      'Content-Type': 'application/json',
      'Privy-ID-Token': identityToken,
    },
    body: JSON.stringify({ linkMode }),
    cache: 'no-store',
    credentials: 'omit',
    signal,
  })

  if (!response.ok) throw await readApiError(response, 'WALLET_IDENTITY_LINK_FAILED')

  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new CanonicalWalletApiError('WALLET_IDENTITY_LINK_CONTRACT_VIOLATION', 502)
  }

  if (typeof body !== 'object' || body === null || (body as { ok?: unknown }).ok !== true) {
    throw new CanonicalWalletApiError('WALLET_IDENTITY_LINK_CONTRACT_VIOLATION', 502)
  }
}

export function getCanonicalCopTopUpHandoffUrl(overview: CanonicalWalletOverview): string | null {
  if (!overview.capabilities.copTopUp || !overview.copTopUp) return null
  if (overview.user.kycStatus !== 'verified') return null
  return getCtgOneCopTopUpUrl(overview.copTopUp.path)
}
