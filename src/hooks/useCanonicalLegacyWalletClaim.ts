import { useRef, useState } from 'react'
import {
  useIdentityToken,
  useLinkJwtAccount,
  useLogin,
  usePrivy,
  useUser,
  useWallets,
} from '@privy-io/react-auth'
import { useQueryClient } from '@tanstack/react-query'
import { useCanonicalAuth } from '@/providers/CanonicalAuthProvider'
import { bootstrapCanonicalLegacyWalletIdentity } from '@/services/canonicalLegacyWalletClaimApi'
import { CanonicalWalletApiError } from '@/services/canonicalWalletApi'
import { CANONICAL_WALLET_QUERY_KEY } from './useCanonicalWalletOverview'

export type LegacyWalletClaimStage =
  | 'idle'
  | 'authenticating-legacy'
  | 'legacy-authenticated'
  | 'linking-canonical'
  | 'canonical-linked'
  | 'bootstrapping'
  | 'completed'

type ClaimError = Error & { code?: string }

/**
 * One-time migration ceremony for an existing Privy identity.
 *
 * Normal CTG One -> Privy JWT synchronization is deliberately disabled while
 * the canonical wallet identity is absent. This hook first authenticates the
 * historical Privy user with signup disabled, then links the already-issued
 * CTG One JWT to that same Privy principal, refreshes Privy user data/identity
 * token, and finally asks CTG One to derive and persist the legacy evidence.
 */
export function useCanonicalLegacyWalletClaim() {
  const canonical = useCanonicalAuth()
  const { ready: privyReady, authenticated: privyAuthenticated, user, logout } = usePrivy()
  const { wallets } = useWallets()
  const { identityToken } = useIdentityToken()
  const { refreshUser } = useUser()
  const { linkWithCustomJwt, state: jwtLinkState } = useLinkJwtAccount()
  const queryClient = useQueryClient()
  const claimRequestedRef = useRef(false)
  const [stage, setStage] = useState<LegacyWalletClaimStage>('idle')
  const [error, setError] = useState<ClaimError | null>(null)

  const featureEnabled =
    import.meta.env.VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED === 'true' &&
    import.meta.env.VITE_PRIVY_JWT_AUTH_ENABLED === 'true'

  const embeddedPrivyWallets = wallets.filter(wallet => wallet.walletClientType === 'privy')

  const { login } = useLogin({
    onComplete: ({ isNewUser }) => {
      if (!claimRequestedRef.current) return
      if (isNewUser) {
        claimRequestedRef.current = false
        setError(new CanonicalWalletApiError('LEGACY_PRIVY_IDENTITY_NOT_FOUND', 409))
        setStage('idle')
        void logout()
        return
      }
      setStage('legacy-authenticated')
    },
    onError: () => {
      if (!claimRequestedRef.current) return
      claimRequestedRef.current = false
      setError(new CanonicalWalletApiError('LEGACY_PRIVY_AUTH_FAILED', 401))
      setStage('idle')
    },
  })

  const beginClaim = async () => {
    if (!featureEnabled) {
      setError(new CanonicalWalletApiError('WALLET_IDENTITY_LINK_DISABLED', 503))
      return
    }
    if (!canonical.isAuthenticated || !canonical.user) {
      setError(new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401))
      return
    }
    if (!privyReady) {
      setError(new CanonicalWalletApiError('PRIVY_NOT_READY', 503))
      return
    }

    setError(null)
    claimRequestedRef.current = true
    setStage('authenticating-legacy')
    try {
      // A stale/custom-auth Privy session must not silently become migration
      // authority. Start the historical-account ceremony from a clean session.
      if (privyAuthenticated) await logout()
      await login({
        loginMethods: ['email', 'google', 'apple', 'wallet'],
        disableSignup: true,
      })
    } catch {
      claimRequestedRef.current = false
      setError(new CanonicalWalletApiError('LEGACY_PRIVY_AUTH_FAILED', 401))
      setStage('idle')
    }
  }

  const linkCanonicalIdentity = async () => {
    setError(null)
    if (!privyAuthenticated || !user) {
      setError(new CanonicalWalletApiError('PRIVY_SESSION_REQUIRED', 401))
      return
    }
    if (embeddedPrivyWallets.length !== 1) {
      setError(new CanonicalWalletApiError(
        embeddedPrivyWallets.length > 1
          ? 'CANONICAL_WALLET_AMBIGUOUS'
          : 'LEGACY_PRIVY_WALLET_NOT_FOUND',
        409,
      ))
      return
    }

    const accessToken = await canonical.getAccessToken()
    if (!accessToken) {
      setError(new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401))
      return
    }

    setStage('linking-canonical')
    try {
      await linkWithCustomJwt(accessToken)
      await refreshUser()
      claimRequestedRef.current = false
      setStage('canonical-linked')
    } catch {
      setError(new CanonicalWalletApiError(
        jwtLinkState.status === 'not-enabled'
          ? 'PRIVY_CUSTOM_AUTH_NOT_ENABLED'
          : 'PRIVY_CANONICAL_LINK_FAILED',
        409,
      ))
      setStage('legacy-authenticated')
    }
  }

  const finalizeClaim = async () => {
    setError(null)
    if (!identityToken) {
      setError(new CanonicalWalletApiError('PRIVY_IDENTITY_TOKEN_REQUIRED', 401))
      return
    }
    const accessToken = await canonical.getAccessToken()
    if (!accessToken) {
      setError(new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401))
      return
    }

    setStage('bootstrapping')
    try {
      await bootstrapCanonicalLegacyWalletIdentity(accessToken, identityToken)
      await queryClient.invalidateQueries({ queryKey: CANONICAL_WALLET_QUERY_KEY })
      await queryClient.refetchQueries({ queryKey: CANONICAL_WALLET_QUERY_KEY })
      setStage('completed')
    } catch (claimError) {
      setError(claimError instanceof Error ? claimError as ClaimError : new Error('LEGACY_WALLET_CLAIM_FAILED'))
      setStage('canonical-linked')
    }
  }

  const reset = async () => {
    claimRequestedRef.current = false
    setError(null)
    setStage('idle')
    if (privyAuthenticated) await logout()
  }

  return {
    featureEnabled,
    stage,
    error,
    privyReady,
    privyAuthenticated,
    privyUser: user,
    embeddedPrivyWalletCount: embeddedPrivyWallets.length,
    identityTokenReady: Boolean(identityToken),
    jwtLinkStatus: jwtLinkState.status,
    beginClaim,
    linkCanonicalIdentity,
    finalizeClaim,
    reset,
  }
}
