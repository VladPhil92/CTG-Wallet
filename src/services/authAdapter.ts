/**
 * CTG One Wallet authentication adapter.
 *
 * Canonical identity is Supabase/CTG One. Privy remains a wallet custody and
 * signing provider synchronized from the canonical JWT when enabled.
 */

import { useCallback, useMemo } from 'react'
import { usePrivy, useWallets } from '@privy-io/react-auth'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import { useCanonicalAuth } from '@/providers/CanonicalAuthProvider'
import {
  assertCanonicalWalletAddress,
  CanonicalIdentityError,
  resolveVerifiedPrimaryPrivyEvmWallet,
} from '@/services/canonicalIdentity'
import type { WalletUser } from '@/types'

export { usePrivy, useWallets }

export interface AuthState {
  isAuthenticated: boolean
  isLoading: boolean
  user: WalletUser | null
  walletAddress: string | null
  signInWithPassword: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  linkWallet: () => void
  privyReady: boolean
  privyAuthenticated: boolean
}

/**
 * Primary auth hook — the canonical Supabase user id is the only CTG identity.
 * Privy user ids must never be copied into the app as CTG user ids.
 */
export function useAuth(): AuthState {
  const canonical = useCanonicalAuth()
  const { ready: privyReady, authenticated: privyAuthenticated, linkWallet } = usePrivy()
  const { wallets } = useWallets()

  const embeddedWallet = useMemo(
    () => wallets.find(wallet => wallet.walletClientType === 'privy') ?? null,
    [wallets],
  )

  const user: WalletUser | null = useMemo(() => {
    if (!canonical.isAuthenticated || !canonical.user) return null

    const email = canonical.user.email ?? ''
    const fallbackName = email ? email.split('@')[0] : 'Usuario CTG'
    const profileName = typeof canonical.user.user_metadata?.full_name === 'string'
      ? canonical.user.user_metadata.full_name.trim()
      : ''

    return {
      id: canonical.user.id,
      address: embeddedWallet?.address || '',
      username: email ? `@${email.split('@')[0]}` : '@user',
      displayName: profileName || fallbackName,
      avatarUrl: typeof canonical.user.user_metadata?.avatar_url === 'string'
        ? canonical.user.user_metadata.avatar_url
        : undefined,
      kycStatus: 'none' as const,
      ecosystemRole: 'CTG One Member',
      createdAt: canonical.user.created_at ? new Date(canonical.user.created_at).getTime() : 0,
    }
  }, [canonical.isAuthenticated, canonical.user, embeddedWallet])

  const handleLogout = useCallback(async () => {
    // Canonical sign-out is authoritative. Privy observes this through the JWT
    // sync hook and clears its derived auth state; no independent Privy login
    // lifecycle is allowed to keep the CTG session alive.
    await canonical.signOut()
  }, [canonical])

  return {
    isAuthenticated: canonical.isAuthenticated,
    isLoading: canonical.isLoading,
    user,
    walletAddress: embeddedWallet?.address || null,
    signInWithPassword: canonical.signInWithPassword,
    logout: handleLogout,
    linkWallet,
    privyReady,
    privyAuthenticated,
  }
}

export function useWalletSigner() {
  const { wallets } = useWallets()
  const { isAuthenticated } = useCanonicalAuth()
  const {
    data: canonicalOverview,
    isPending: canonicalOverviewPending,
  } = useCanonicalWalletOverview()

  const getEthersProvider = useCallback(async () => {
    if (!isAuthenticated) throw new Error('Canonical CTG One session required')

    const embeddedWallet = wallets.find(wallet => wallet.walletClientType === 'privy')
    if (!embeddedWallet) {
      throw new CanonicalIdentityError(
        'CANONICAL_WALLET_NOT_LINKED',
        'No Privy embedded wallet is available for the canonical CTG identity.',
      )
    }

    if (!canonicalOverview) {
      throw new CanonicalIdentityError(
        'CANONICAL_WALLET_UNAVAILABLE',
        canonicalOverviewPending
          ? 'Canonical wallet identity verification is still pending.'
          : 'Canonical wallet identity verification is unavailable. Signing remains disabled.',
      )
    }

    const canonicalWallet = resolveVerifiedPrimaryPrivyEvmWallet(
      canonicalOverview.externalAccounts,
    )
    assertCanonicalWalletAddress(embeddedWallet.address, canonicalWallet.address)

    const eip1193Provider = await embeddedWallet.getEthereumProvider()
    const { BrowserProvider } = await import('ethers')
    return new BrowserProvider(eip1193Provider as import('ethers').Eip1193Provider)
  }, [canonicalOverview, canonicalOverviewPending, isAuthenticated, wallets])

  const getSigner = useCallback(async () => {
    const provider = await getEthersProvider()
    return provider.getSigner()
  }, [getEthersProvider])

  return { getEthersProvider, getSigner }
}

export function useOnboardingStatus() {
  const { isAuthenticated, walletAddress } = useAuth()

  return useMemo(() => ({
    needsOnboarding: !isAuthenticated,
    needsWallet: isAuthenticated && !walletAddress,
    needsPin: isAuthenticated && !!walletAddress && !localStorage.getItem('ctg_pin_hash'),
    isComplete: isAuthenticated && !!walletAddress && !!localStorage.getItem('ctg_pin_hash'),
  }), [isAuthenticated, walletAddress])
}
