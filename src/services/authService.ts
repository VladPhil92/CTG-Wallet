/**
 * Authentication Service
 * Wraps Privy hooks and provides unified auth interface for CTG Wallet
 */

import { usePrivy, useWallets } from '@privy-io/react-auth'
import { useCallback, useMemo } from 'react'
import type { WalletUser } from '@/types'

// Auth state type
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
 * Hook to manage authentication state with Privy
 */
export function useAuth(): AuthState {
  const { 
    ready, 
    authenticated, 
    user: privyUser, 
    login, 
    logout,
    linkWallet,
  } = usePrivy()
  
  const { wallets } = useWallets()

  // Get the embedded wallet (created by Privy) or first connected wallet
  const primaryWallet = useMemo(() => {
    if (!wallets.length) return null
    // Prefer embedded wallet
    const embedded = wallets.find(w => w.walletClientType === 'privy')
    return embedded || wallets[0]
  }, [wallets])

  // Transform Privy user to our WalletUser type
  const user: WalletUser | null = useMemo(() => {
    if (!authenticated || !privyUser) return null

    // Get email or social account info
    const email = privyUser.email?.address
    const google = privyUser.google
    const apple = privyUser.apple
    
    // Generate display name
    let displayName = 'Usuario CTG'
    if (google?.name) displayName = google.name
    else if (apple?.email) displayName = apple.email.split('@')[0]
    else if (email) displayName = email.split('@')[0]

    // Generate username
    let username = '@user'
    if (email) username = `@${email.split('@')[0]}`
    else if (google?.email) username = `@${google.email.split('@')[0]}`

    return {
      id: privyUser.id,
      address: primaryWallet?.address || '',
      username,
      displayName,
      avatarUrl: undefined, // Avatar from Privy user if available
      kycStatus: 'none', // KYC handled separately
      ecosystemRole: 'CTG One Member',
      createdAt: privyUser.createdAt ? new Date(privyUser.createdAt).getTime() : Date.now(),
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
 * Hook to get embedded wallet signer for transactions
 */
export function useWalletSigner() {
  const { wallets } = useWallets()
  
  const getEthersProvider = useCallback(async () => {
    const embedded = wallets.find(w => w.walletClientType === 'privy')
    const wallet = embedded || wallets[0]
    
    if (!wallet) {
      throw new Error('No wallet connected')
    }

    // Get ethereum provider from Privy wallet and wrap with ethers
    const eip1193Provider = await wallet.getEthereumProvider()
    const { BrowserProvider } = await import('ethers')
    return new BrowserProvider(eip1193Provider)
  }, [wallets])

  const getSigner = useCallback(async () => {
    const provider = await getEthersProvider()
    return provider.getSigner()
  }, [getEthersProvider])

  return { getEthersProvider, getSigner }
}

/**
 * Check if user has completed onboarding
 */
export function useOnboardingStatus() {
  const { isAuthenticated, walletAddress } = useAuth()
  
  return useMemo(() => ({
    needsOnboarding: !isAuthenticated,
    needsWallet: isAuthenticated && !walletAddress,
    needsPin: isAuthenticated && walletAddress && !localStorage.getItem('ctg_pin_hash'),
    isComplete: isAuthenticated && walletAddress && !!localStorage.getItem('ctg_pin_hash'),
  }), [isAuthenticated, walletAddress])
}
