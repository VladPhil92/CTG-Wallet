/**
 * Privy Provider Configuration
 * Handles authentication and embedded wallet management for CTG Wallet
 * 
 * Privy provides:
 * - Social login (Google, Apple, Email)
 * - Embedded wallets (no browser extension needed)
 * - MPC key management (secure, non-custodial)
 */

import { PrivyProvider as PrivyProviderBase } from '@privy-io/react-auth'
import type { ReactNode } from 'react'

// Polygon Mainnet chain configuration
const polygonMainnet = {
  id: 137,
  name: 'Polygon',
  network: 'polygon',
  nativeCurrency: {
    decimals: 18,
    name: 'POL',
    symbol: 'POL',
  },
  rpcUrls: {
    default: {
      http: [import.meta.env.VITE_POLYGON_RPC_URL || 'https://polygon-rpc.com'],
    },
    public: {
      http: ['https://polygon-rpc.com'],
    },
  },
  blockExplorers: {
    default: { name: 'PolygonScan', url: 'https://polygonscan.com' },
  },
}

// Polygon Amoy testnet (for development)
const polygonAmoy = {
  id: 80002,
  name: 'Polygon Amoy',
  network: 'polygon-amoy',
  nativeCurrency: {
    decimals: 18,
    name: 'POL',
    symbol: 'POL',
  },
  rpcUrls: {
    default: {
      http: ['https://rpc-amoy.polygon.technology'],
    },
    public: {
      http: ['https://rpc-amoy.polygon.technology'],
    },
  },
  blockExplorers: {
    default: { name: 'PolygonScan', url: 'https://amoy.polygonscan.com' },
  },
  testnet: true,
}

interface PrivyProviderProps {
  children: ReactNode
}

export function PrivyProvider({ children }: PrivyProviderProps) {
  const appId = import.meta.env.VITE_PRIVY_APP_ID

  // If no Privy App ID, render children without Privy (for development)
  if (!appId) {
    console.warn('[Privy] No VITE_PRIVY_APP_ID found. Running in demo mode without real authentication.')
    return <>{children}</>
  }

  return (
    <PrivyProviderBase
      appId={appId}
      config={{
        // Appearance
        appearance: {
          theme: 'dark',
          accentColor: '#C9A94E', // CTG Gold
          logo: '/ctg-logo.png',
          showWalletLoginFirst: false,
        },
        // Login methods
        loginMethods: ['email', 'google', 'apple', 'wallet'],
        // Embedded wallet configuration
        embeddedWallets: {
          ethereum: {
            createOnLogin: 'users-without-wallets', // Auto-create for new users
          },
        },
        // Default chain
        defaultChain: polygonMainnet,
        supportedChains: [polygonMainnet, polygonAmoy],
        // Legal
        legal: {
          termsAndConditionsUrl: 'https://ctgone.com/terms',
          privacyPolicyUrl: 'https://ctgone.com/privacy',
        },
        // External wallets (optional - users can also connect MetaMask etc)
        externalWallets: {
          coinbaseWallet: {},
        },
      }}
    >
      {children}
    </PrivyProviderBase>
  )
}

export { polygonMainnet, polygonAmoy }
