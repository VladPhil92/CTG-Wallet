import { useSubscribeToJwtAuthWithFlag } from '@privy-io/react-auth'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import { useCanonicalAuth } from './CanonicalAuthProvider'

/**
 * Privy is subordinated to CTG One identity. Once CTG One has a verified
 * canonical wallet identity, the Supabase access token becomes the ongoing
 * authentication source for the same Privy principal/wallet.
 *
 * While identity is still unlinked, automatic custom-JWT synchronization is
 * intentionally disabled. That prevents a canonical JWT from creating or
 * selecting a different Privy principal before an existing historical wallet
 * has completed the explicit legacy-claim ceremony.
 */
export function CanonicalPrivyAuthSync() {
  const { isAuthenticated, isLoading, getAccessToken } = useCanonicalAuth()
  const overview = useCanonicalWalletOverview()
  const featureEnabled = import.meta.env.VITE_PRIVY_JWT_AUTH_ENABLED === 'true'
  const canonicalIdentityVerified = overview.data?.identity?.status === 'verified'
  const enabled = featureEnabled && canonicalIdentityVerified

  useSubscribeToJwtAuthWithFlag({
    enabled,
    isAuthenticated: enabled && isAuthenticated,
    isLoading: isLoading || overview.isPending,
    getExternalJwt: async () => {
      if (!enabled || !isAuthenticated) return undefined
      return getAccessToken()
    },
  })

  return null
}
