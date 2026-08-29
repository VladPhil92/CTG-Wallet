/**
 * Auth Provider
 *
 * Wraps the app with the real @privy-io/react-auth PrivyProvider.
 * Requires VITE_PRIVY_APP_ID in .env.local.
 */

import { PrivyProvider as PrivyProviderBase } from '@privy-io/react-auth'
import type { ReactNode } from 'react'

// ── Chain configs (used by Privy when connected) ────────────
export const polygonMainnet = {
  id: 137,
  name: 'Polygon',
  network: 'polygon',
  nativeCurrency: { decimals: 18, name: 'POL', symbol: 'POL' },
  rpcUrls: {
    default: { http: [import.meta.env.VITE_POLYGON_RPC_URL || 'https://polygon-rpc.com'] },
    public:  { http: ['https://polygon-rpc.com'] },
  },
  blockExplorers: {
    default: { name: 'PolygonScan', url: 'https://polygonscan.com' },
  },
}

export const polygonAmoy = {
  id: 80002,
  name: 'Polygon Amoy',
  network: 'polygon-amoy',
  nativeCurrency: { decimals: 18, name: 'POL', symbol: 'POL' },
  rpcUrls: {
    default: { http: ['https://rpc-amoy.polygon.technology'] },
    public:  { http: ['https://rpc-amoy.polygon.technology'] },
  },
  blockExplorers: {
    default: { name: 'PolygonScan', url: 'https://amoy.polygonscan.com' },
  },
  testnet: true,
}

// ── Provider ────────────────────────────────────────────────
interface PrivyProviderProps {
  children: ReactNode
}

export function PrivyProvider({ children }: PrivyProviderProps) {
  return (
    <PrivyProviderBase
      appId={import.meta.env.VITE_PRIVY_APP_ID as string}
      config={{
        loginMethods: ['email', 'google', 'apple', 'wallet'],
        appearance: {
          theme: 'dark',
          accentColor: '#00B4A6',
          logo: '/logo-ctg.png',
        },
        defaultChain: polygonMainnet,
        supportedChains: [polygonMainnet, polygonAmoy],
        embeddedWallets: {
          ethereum: { createOnLogin: 'users-without-wallets' },
        },
      }}
    >
      {children}
    </PrivyProviderBase>
  )
}
