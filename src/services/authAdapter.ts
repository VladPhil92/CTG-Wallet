/**
 * Auth Adapter
 *
 * Uses real @privy-io/react-auth SDK.
 * Set VITE_PRIVY_APP_ID in .env.local to configure.
 */

import { useCallback, useMemo } from 'react'
import { usePrivy, useWallets } from '@privy-io/react-auth'
import type { WalletUser } from '@/types'

// ═══════════════════════════════════════════════════════════════
// PRIVY SDK — Real auth hooks (re-exported for uniform interface)
// ═══════════════════════════════════════════════════════════════

export { usePrivy, useWallets }

// ═══════════════════════════════════════════════════════════════
// AUTH HOOKS — Same interface regardless of mode
// ═══════════════════════════════════════════════════════════════

/** Auth state exposed to the app */
export interface AuthState {
  isAuthenticated: boolean
  isLoading: boolean
  user: WalletUser | null
  walletAddress: string | null
  login: () => void
  logout: () => Promise<void>
  linkWallet: () => void
}

/**
 * Primary auth hook — used by App.tsx and screens
 */
export function useAuth(): AuthState {
  const { ready, authenticated, user: privyUser, login, logout, linkWallet } = usePrivy()
  const { wallets } = useWallets()

  const primaryWallet = useMemo(() => {
    if (!wallets.length) return null
    const embedded = wallets.find(w => w.walletClientType === 'privy')
    return embedded || wallets[0]
  }, [wallets])

  const user: WalletUser | null = useMemo(() => {
    if (!authenticated || !privyUser) return null

    const email = privyUser.email?.address
    const google = privyUser.google
    const apple = privyUser.apple

    let displayName = 'Usuario CTG'
    if (google?.name) displayName = google.name
    else if (apple?.email) displayName = apple.email.split('@')[0]
    else if (email) displayName = email.split('@')[0]

    let username = '@user'
    if (email) username = `@${email.split('@')[0]}`
    else if (google?.email) username = `@${google.email.split('@')[0]}`

    return {
      id: privyUser.id,
      address: primaryWallet?.address || '',
      username,
      displayName,
      avatarUrl: undefined,
      kycStatus: 'none' as const,
      ecosystemRole: 'CTG One Member',
      // Legacy records without a provider creation timestamp use the Unix epoch
      // instead of render-time Date.now(), keeping this memo deterministic.
      createdAt: privyUser.createdAt ? new Date(privyUser.createdAt).getTime() : 0,
    }
  }, [authenticated, privyUser, primaryWallet])

  const handleLogout = useCallback(async () => {
    await logout()
  }, [logout])

  return {
    isAuthenticated: authenticated,
    isLoading: !ready,
    user,
    walletAddress: primaryWallet?.address || null,
    login,
    logout: handleLogout,
    linkWallet,
  }
}

/**
 * Get wallet signer for transactions
 */
export function useWalletSigner() {
  const { wallets } = useWallets()

  const getEthersProvider = useCallback(async () => {
    const embedded = wallets.find(w => w.walletClientType === 'privy')
    const wallet = embedded || wallets[0]

    if (!wallet) {
      throw new Error('No wallet connected')
    }

    const eip1193Provider = await wallet.getEthereumProvider()
    const { BrowserProvider } = await import('ethers')
    return new BrowserProvider(eip1193Provider as import('ethers').Eip1193Provider)
  }, [wallets])

  const getSigner = useCallback(async () => {
    const provider = await getEthersProvider()
    return provider.getSigner()
  }, [getEthersProvider])

  return { getEthersProvider, getSigner }
}

/**
 * Check onboarding completion status
 */
export function useOnboardingStatus() {
  const { isAuthenticated, walletAddress } = useAuth()

  return useMemo(() => ({
    needsOnboarding: !isAuthenticated,
    needsWallet: isAuthenticated && !walletAddress,
    needsPin: isAuthenticated && !!walletAddress && !localStorage.getItem('ctg_pin_hash'),
    isComplete: isAuthenticated && !!walletAddress && !!localStorage.getItem('ctg_pin_hash'),
  }), [isAuthenticated, walletAddress])
}
