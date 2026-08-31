import { useQuery } from '@tanstack/react-query'
import { useCanonicalAuth } from '@/providers/CanonicalAuthProvider'
import {
  fetchCanonicalWalletIdentityProof,
  verifyCanonicalWalletIdentityProof,
  type CanonicalWalletIdentityProofLinkMode,
} from '@/services/canonicalWalletIdentityProof'

export const CANONICAL_WALLET_IDENTITY_PROOF_QUERY_KEY = ['canonical-wallet-identity-proof'] as const

type CanonicalWalletIdentityProofOptions = {
  activePrivyUserId: string | null
  activeWalletAddress: string | null
  canonicalLinkMode: CanonicalWalletIdentityProofLinkMode | null
  canonicalLegacyPreserved: boolean | null
  enabled?: boolean
}

/**
 * Revalidates the active Privy signing principal against the server-derived
 * canonical identity proof. Proof state is kept only in React Query memory and
 * is never persisted to localStorage/Zustand.
 */
export function useCanonicalWalletIdentityProof(options: CanonicalWalletIdentityProofOptions) {
  const canonical = useCanonicalAuth()
  const normalizedWalletAddress = options.activeWalletAddress?.trim().toLowerCase() ?? null

  return useQuery({
    queryKey: [
      ...CANONICAL_WALLET_IDENTITY_PROOF_QUERY_KEY,
      canonical.user?.id ?? null,
      options.activePrivyUserId ?? null,
      normalizedWalletAddress,
      options.canonicalLinkMode,
      options.canonicalLegacyPreserved,
    ],
    queryFn: async ({ signal }) => {
      if (!canonical.user?.id) throw new Error('Canonical CTG One user required')
      if (!options.activePrivyUserId) throw new Error('Active Privy principal required')
      if (!normalizedWalletAddress) throw new Error('Active embedded wallet required')
      if (!options.canonicalLinkMode || options.canonicalLegacyPreserved === null) {
        throw new Error('Canonical wallet identity state required')
      }

      const accessToken = await canonical.getAccessToken()
      if (!accessToken) throw new Error('Canonical CTG One session required')

      const proof = await fetchCanonicalWalletIdentityProof(accessToken, signal)
      return verifyCanonicalWalletIdentityProof(proof, {
        canonicalUserId: canonical.user.id,
        privyUserId: options.activePrivyUserId,
        activeWalletAddress: normalizedWalletAddress,
        canonicalLinkMode: options.canonicalLinkMode,
        canonicalLegacyPreserved: options.canonicalLegacyPreserved,
      })
    },
    enabled:
      canonical.isAuthenticated &&
      Boolean(canonical.user?.id) &&
      Boolean(options.activePrivyUserId) &&
      Boolean(normalizedWalletAddress) &&
      Boolean(options.canonicalLinkMode) &&
      options.canonicalLegacyPreserved !== null &&
      (options.enabled ?? true),
    staleTime: 10_000,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: 'always',
    retry: (failureCount, error) => {
      const status = typeof error === 'object' && error && 'status' in error
        ? Number((error as { status?: unknown }).status)
        : 0
      if (status === 401 || status === 409 || status === 502) return false
      return failureCount < 1
    },
  })
}
