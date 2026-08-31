import { useQuery } from '@tanstack/react-query'
import { useCanonicalAuth } from '@/providers/CanonicalAuthProvider'
import { fetchCanonicalWalletOverview } from '@/services/canonicalWalletApi'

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
 * Security-sensitive callers may temporarily defer this query (for example
 * while the local PIN boundary is locked) without weakening canonical auth.
 */
export function useCanonicalWalletOverview(options: CanonicalWalletOverviewOptions = {}) {
  const { isAuthenticated, user, getAccessToken } = useCanonicalAuth()

  return useQuery({
    queryKey: [...CANONICAL_WALLET_QUERY_KEY, user?.id ?? null],
    queryFn: async ({ signal }) => {
      const token = await getAccessToken()
      if (!token) throw new Error('Canonical CTG One session required')
      return fetchCanonicalWalletOverview(token, signal)
    },
    enabled: isAuthenticated && Boolean(user?.id) && (options.enabled ?? true),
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
