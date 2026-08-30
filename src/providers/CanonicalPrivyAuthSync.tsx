import { useSubscribeToJwtAuthWithFlag } from '@privy-io/react-auth'
import { useCanonicalAuth } from './CanonicalAuthProvider'

/**
 * Privy is subordinated to CTG One identity. When JWT-based auth is enabled in
 * the Privy application, the canonical Supabase access token is exchanged by
 * Privy and the resulting Privy user/wallet remains a signing/custody layer.
 *
 * The feature flag keeps rollout fail-closed until the Privy dashboard has been
 * configured to trust the CTG One Supabase issuer/audience. Direct Privy login
 * is intentionally not used by the application anymore.
 */
export function CanonicalPrivyAuthSync() {
  const { isAuthenticated, isLoading, getAccessToken } = useCanonicalAuth()
  const enabled = import.meta.env.VITE_PRIVY_JWT_AUTH_ENABLED === 'true'

  useSubscribeToJwtAuthWithFlag({
    enabled,
    isAuthenticated,
    isLoading,
    getExternalJwt: async () => {
      if (!isAuthenticated) return undefined
      return getAccessToken()
    },
  })

  return null
}
