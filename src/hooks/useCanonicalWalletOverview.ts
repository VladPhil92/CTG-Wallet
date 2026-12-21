import { useQuery } from '@tanstack/react-query'
import { useCanonicalAuth } from '@/providers/CanonicalAuthProvider'
import { fetchCanonicalWalletOverview } from '@/services/canonicalWalletApi'
import { assertCanonicalWalletAssetOwnership } from '@/services/walletAssetAuthority'
import { hasPin } from '@/services/securityService'
import { useWalletStore } from '@/store/walletStore'

export const CANONICAL_WALLET_QUERY_KEY = ['canonical-wallet-overview'] as const

type CanonicalWalletOverviewOptions = {
  enabled?: boolean
}

/**
 * Canonical CTG One wallet read model.
 *
 * Financial values intentionally live only in React Query memory. Do not copy
 * COP balances, KYC state, capabilities or canonical activity into Zustand or
 * localStorage, because the CTG One server remains the financial authority.
 *
 * The CTG One COP top-up flow is a first-party web handoff. Always revalidate
 * when this client regains focus or connectivity so a completed/reconciled
 * action is reflected immediately instead of waiting for staleTime/interval.
 *
 * The local four-digit PIN is a global device-read boundary for canonical
 * financial data. No caller can opt into overview fetching before a PIN exists
 * and the wallet store reports the device as unlocked. Callers may only narrow
 * this condition further through options.enabled; they cannot override it.
 *
 * Funded-wallet preservation is enforced at this shared query boundary. A
 * transient/degraded blockchain read remains visible as read-only data, but a
 * deterministic disagreement between the verified primary Privy wallet and
 * the blockchain portfolio is rejected before any financial screen receives
 * the overview.
 */
export function useCanonicalWalletOverview(options: CanonicalWalletOverviewOptions = {}) {
  const { isAuthenticated, user, getAccessToken } = useCanonicalAuth()
  const isLocalWalletLocked = useWalletStore((state) => state.isLocked)
  const hasLocalPin = hasPin()
  const localFinancialReadsEnabled = hasLocalPin && !isLocalWalletLocked

  return useQuery({
    queryKey: [...CANONICAL_WALLET_QUERY_KEY, user?.id ?? null],
    queryFn: async ({ signal }) => {
      const token = await getAccessToken()
      if (!token) throw new Error('Canonical CTG One session required')
      const overview = await fetchCanonicalWalletOverview(token, signal)
      if (overview.user.id !== user?.id) throw new Error('Canonical overview owner mismatch')
      assertCanonicalWalletAssetOwnership(overview)
      return overview
    },
    enabled:
      isAuthenticated &&
      Boolean(user?.id) &&
      localFinancialReadsEnabled &&
      (options.enabled ?? true),
    staleTime: 15_000,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: 'always',
    retry: (failureCount, error) => {
      const status = typeof error === 'object' && error && 'status' in error
        ? Number((error as { status?: unknown }).status)
        : 0
      if (status === 401 || status === 409) return false
      return failureCount < 2
    },
  })
}
