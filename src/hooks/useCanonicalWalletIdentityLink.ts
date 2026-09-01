import { useRef } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getIdentityToken,
  useIdentityToken,
  useLinkJwtAccount,
  useLogin,
  usePrivy,
  useUser,
} from '@privy-io/react-auth'
import { useCanonicalAuth } from '@/providers/CanonicalAuthProvider'
import { bootstrapCanonicalLegacyWalletIdentity } from '@/services/canonicalLegacyWalletClaimApi'
import {
  CanonicalWalletApiError,
  linkCanonicalWalletIdentity,
  type CanonicalWalletIdentityLinkMode,
} from '@/services/canonicalWalletApi'
import { CANONICAL_WALLET_QUERY_KEY } from './useCanonicalWalletOverview'

/**
 * Explicit trusted identity-link mutation for CTG One Wallet.
 *
 * New identities continue to require an already-derived Privy custom-auth
 * session. Legacy preservation is different: before a canonical identity exists
 * we deliberately authenticate the historical Privy account with signup disabled,
 * attach the CTG One JWT to that same principal via useLinkJwtAccount, refresh
 * Privy's signed identity token, and let CTG One derive/persist the wallet evidence.
 * The browser never submits a wallet address or provider principal as authority.
 */
export function useCanonicalWalletIdentityLink() {
  const canonical = useCanonicalAuth()
  const {
    ready: privyReady,
    authenticated: privyAuthenticated,
    logout,
  } = usePrivy()
  const { identityToken } = useIdentityToken()
  const { refreshUser } = useUser()
  const { linkWithCustomJwt } = useLinkJwtAccount()
  const queryClient = useQueryClient()
  const legacyLoginRequestedRef = useRef(false)
  const legacyLoginWasNewUserRef = useRef<boolean | null>(null)

  const { login } = useLogin({
    onComplete: ({ isNewUser }) => {
      if (!legacyLoginRequestedRef.current) return
      legacyLoginWasNewUserRef.current = isNewUser
    },
  })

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
      if (!privyReady) {
        throw new CanonicalWalletApiError('PRIVY_SESSION_REQUIRED', 401)
      }

      const accessToken = await canonical.getAccessToken()
      if (!accessToken) {
        throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)
      }

      if (linkMode === 'legacy_preserve') {
        // Never let a stale/custom-auth session become historical provenance.
        // The legacy account must be re-authenticated explicitly and signup is
        // disabled so this ceremony cannot create a replacement Privy identity.
        if (privyAuthenticated) await logout()
        legacyLoginRequestedRef.current = true
        legacyLoginWasNewUserRef.current = null
        try {
          await login({
            loginMethods: ['email', 'google', 'apple', 'wallet'],
            disableSignup: true,
          })
        } finally {
          legacyLoginRequestedRef.current = false
        }

        if (legacyLoginWasNewUserRef.current === true) {
          await logout()
          throw new CanonicalWalletApiError('LEGACY_PRIVY_IDENTITY_NOT_FOUND', 409)
        }

        // Attach the canonical CTG One UUID to the authenticated historical
        // Privy principal. Privy verifies the Supabase JWT server-side.
        await linkWithCustomJwt(accessToken)
        await refreshUser()

        // Linking user data issues a refreshed identity token. Ask the SDK for
        // the current token rather than using a pre-link render snapshot.
        const refreshedIdentityToken = await getIdentityToken()
        if (!refreshedIdentityToken) {
          throw new CanonicalWalletApiError('PRIVY_IDENTITY_TOKEN_REQUIRED', 401)
        }

        await bootstrapCanonicalLegacyWalletIdentity(
          accessToken,
          refreshedIdentityToken,
        )
        return
      }

      if (!privyAuthenticated) {
        throw new CanonicalWalletApiError('PRIVY_SESSION_REQUIRED', 401)
      }
      if (!identityToken) {
        throw new CanonicalWalletApiError('PRIVY_IDENTITY_TOKEN_REQUIRED', 401)
      }

      await linkCanonicalWalletIdentity(
        accessToken,
        identityToken,
        linkMode,
      )
    },
    retry: false,
    onSuccess: async () => {
      // The mutation response itself never grants signing authority. Refresh the
      // server read model; useWalletSigner still fails closed until that model
      // reports exactly one verified primary Privy EVM account.
      await queryClient.invalidateQueries({ queryKey: CANONICAL_WALLET_QUERY_KEY })
      await queryClient.refetchQueries({ queryKey: CANONICAL_WALLET_QUERY_KEY })
    },
  })

  return {
    ...mutation,
    featureEnabled,
    // Legacy claim can begin before a Privy session exists. The one-time login,
    // JWT linkage and identity-token bootstrap all occur inside the explicit
    // mutation after the user presses the existing confirmation button.
    canLink:
      featureEnabled &&
      canonical.isAuthenticated &&
      privyReady,
  }
}
