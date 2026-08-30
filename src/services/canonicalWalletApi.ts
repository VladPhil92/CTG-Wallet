import { getCanonicalWalletOverviewUrl, getCtgOneCopTopUpUrl } from '@/config/ctgOne'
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

    if (!response.ok) {
      let code = 'WALLET_READ_UNAVAILABLE'
      try {
        const body = await response.json() as { error?: unknown }
        if (typeof body.error === 'string' && body.error) code = body.error
      } catch {
        // Preserve the generic error code when the upstream response is not JSON.
      }
      throw new CanonicalWalletApiError(code, response.status)
    }

    return response.json()
  })
}

export function getCanonicalCopTopUpHandoffUrl(overview: CanonicalWalletOverview): string | null {
  if (!overview.capabilities.copTopUp || !overview.copTopUp) return null
  if (overview.user.kycStatus !== 'verified') return null
  return getCtgOneCopTopUpUrl(overview.copTopUp.path)
}
