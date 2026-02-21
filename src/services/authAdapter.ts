/**
 * Auth Adapter
 * 
 * Provides a unified auth interface that works in two modes:
 * 1. DEMO MODE (current): Mock auth for development without Privy SDK
 * 2. PRIVY MODE (future):  Real Privy SDK — just change the imports below
 * 
 * When @privy-io/react-auth is installed, replace the mock implementations
 * with real Privy imports. The rest of the app won't need any changes.
 * 
 * ┌─────────────────────────────────────────────────┐
 * │  To switch to real Privy:                       │
 * │  1. npm install @privy-io/react-auth viem       │
 * │  2. Uncomment the PRIVY IMPORTS section below   │
 * │  3. Comment out the DEMO MODE section           │
 * │  4. Set VITE_PRIVY_APP_ID in .env.local         │
 * └─────────────────────────────────────────────────┘
 */

import { useState, useCallback, useMemo, type ReactNode } from 'react'
import type { WalletUser } from '@/types'

// ═══════════════════════════════════════════════════════════════
// DEMO MODE — Mock implementations (no SDK required)
// ═══════════════════════════════════════════════════════════════

const DEMO_ADDRESS = '0x742d35Cc6634C0532925a3b844Bc9e7595f2bD68'

/** Mock Privy user shape */
interface MockPrivyUser {
  id: string
  email?: { address: string }
  google?: { name: string; email: string }
  apple?: { email: string }
  createdAt?: string
}

// Persistent demo state (survives re-renders)
let _demoAuthenticated = false
let _demoUser: MockPrivyUser | null = null

/**
 * Demo replacement for usePrivy()
 */
export function usePrivy() {
  const [authenticated, setAuthenticated] = useState(_demoAuthenticated)
  const [user, setUser] = useState<MockPrivyUser | null>(_demoUser)
  const [ready] = useState(true) // Always ready in demo mode

  const login = useCallback(() => {
    _demoAuthenticated = true
    _demoUser = {
      id: 'demo-user-001',
      email: { address: 'demo@ctgone.com' },
      createdAt: new Date().toISOString(),
    }
    setAuthenticated(true)
    setUser(_demoUser)
  }, [])

  const logout = useCallback(async () => {
    _demoAuthenticated = false
    _demoUser = null
    setAuthenticated(false)
    setUser(null)
  }, [])

  const linkWallet = useCallback(() => {
    console.info('[AuthAdapter] linkWallet called in demo mode — no-op')
  }, [])

  return { ready, authenticated, user, login, logout, linkWallet }
}

/** Mock wallet object */
interface MockWallet {
  address: string
  walletClientType: string
  getEthereumProvider: () => Promise<unknown>
}

/**
 * Demo replacement for useWallets()
 */
export function useWallets() {
  const wallets: MockWallet[] = useMemo(() => {
    if (!_demoAuthenticated) return []
    return [{
      address: DEMO_ADDRESS,
      walletClientType: 'privy',
      getEthereumProvider: async () => {
        // In demo mode, return a minimal provider that throws on actual calls
        console.warn('[AuthAdapter] getEthereumProvider in demo mode — use real Privy for transactions')
        return {} as unknown
      },
    }]
  }, [])

  return { wallets }
}

/**
 * Demo replacement for PrivyProvider component
 * Just renders children — no SDK context needed
 */
export function DemoPrivyProvider({ children }: { children: ReactNode }) {
  return children as JSX.Element
}

// ═══════════════════════════════════════════════════════════════
// PRIVY MODE — Uncomment when @privy-io/react-auth is installed
// ═══════════════════════════════════════════════════════════════
// export { usePrivy, useWallets } from '@privy-io/react-auth'
// export { PrivyProvider as RealPrivyProvider } from '@privy-io/react-auth'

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
