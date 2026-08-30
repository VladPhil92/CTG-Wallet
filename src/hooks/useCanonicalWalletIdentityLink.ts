import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useIdentityToken, usePrivy } from '@privy-io/react-auth'
import { useCanonicalAuth } from '@/providers/CanonicalAuthProvider'
import {
  CanonicalWalletApiError,
  linkCanonicalWalletIdentity,
  type CanonicalWalletIdentityLinkMode,
} from '@/services/canonicalWalletApi'
import { CANONICAL_WALLET_QUERY_KEY } from './useCanonicalWalletOverview'

/**
 * Explicit trusted identity-link mutation for CTG One Wallet.
 *
 * This hook never links automatically. The caller must deliberately choose
 * `new` or `legacy_preserve`; a conflict is surfaced for operator review and is
 * never retried with a different mode. The backend remains authoritative for
 * legacy evidence, Privy identity verification and the embedded EVM address.
 */
export function useCanonicalWalletIdentityLink() {
  const canonical = useCanonicalAuth()
  const { ready: privyReady, authenticated: privyAuthenticated } = usePrivy()
  const { identityToken } = useIdentityToken()
  const queryClient = useQueryClient()

  const featureEnabled =
    import.meta.env.VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED === 'true' &&
    import.meta.env.VITE_PRIVY_JWT_AUTH_ENABLED === 'true'

  const mutation = useMutation({
    mutationFn: async (linkMode: CanonicalWalletIdentityLinkMode) => {
      if (!featureEnabled) {
        throw new CanonicalWalletApiError('WALLET_IDENTITY_LINK_DISABLED', 503)
      }
      if (!canonical.isAuthenticated || !canonical.user) {
        throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)
      }
      if (!privyReady || !privyAuthenticated) {
        throw new CanonicalWalletApiError('PRIVY_SESSION_REQUIRED', 401)
      }
      if (!identityToken) {
        throw new CanonicalWalletApiError('PRIVY_IDENTITY_TOKEN_REQUIRED', 401)
      }

      const accessToken = await canonical.getAccessToken()
      if (!accessToken) {
        throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)
      }

      await linkCanonicalWalletIdentity(
        accessToken,
        identityToken,
        linkMode,
      )
    },
    retry: false,
    onSuccess: async () => {
      // The POST response itself never grants signing authority. Refresh the
      // server read model; useWalletSigner still fails closed until that model
      // reports exactly one verified primary Privy EVM account.
      await queryClient.invalidateQueries({ queryKey: CANONICAL_WALLET_QUERY_KEY })
      await queryClient.refetchQueries({ queryKey: CANONICAL_WALLET_QUERY_KEY })
    },
  })

  return {
    ...mutation,
    featureEnabled,
    canLink:
      featureEnabled &&
      canonical.isAuthenticated &&
      privyReady &&
      privyAuthenticated &&
      Boolean(identityToken),
  }
}
