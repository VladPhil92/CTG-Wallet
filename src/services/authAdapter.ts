/**
 * CTG One Wallet authentication adapter.
 *
 * Canonical identity is Supabase/CTG One. Privy remains a wallet custody and
 * signing provider synchronized from the canonical JWT when enabled.
 */

import { useCallback, useMemo } from 'react'
import { usePrivy, useWallets } from '@privy-io/react-auth'
import type { BrowserProvider, Signer } from 'ethers'
import { useCanonicalAuth } from '@/providers/CanonicalAuthProvider'
import type { WalletUser } from '@/types'

export { usePrivy, useWallets }

export interface AuthState {
  isAuthenticated: boolean
  isLoading: boolean
  user: WalletUser | null
  walletAddress: string | null
  signInWithPassword: (email: string, password: string, captchaToken?: string) => Promise<void>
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

/**
 * Legacy compatibility hook.
 *
 * Direct provider/signer access used to be exposed here. That would allow a
 * caller to bypass the canonical durable-intent lifecycle and its same-hash
 * registration/reconciliation controls. The compatibility surface therefore
 * fails closed. Return types are intentionally preserved so old imports still
 * typecheck while every runtime call is blocked.
 */
export function useWalletSigner() {
  const getEthersProvider = useCallback(async (): Promise<BrowserProvider> => {
    throw new Error('LEGACY_WALLET_SIGNER_DISABLED_USE_CANONICAL_SEND')
  }, [])

  const getSigner = useCallback(async (): Promise<Signer> => {
    throw new Error('LEGACY_WALLET_SIGNER_DISABLED_USE_CANONICAL_SEND')
  }, [])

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
