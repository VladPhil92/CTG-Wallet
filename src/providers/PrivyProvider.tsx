/**
 * Auth Provider
 * 
 * Uses the authAdapter which supports two modes:
 * - DEMO MODE: Mock auth (current — no @privy-io/react-auth needed)
 * - PRIVY MODE: Real Privy SDK (future — swap imports in authAdapter.ts)
 * 
 * Chain configuration is preserved here for when Privy is connected.
 */

import { DemoPrivyProvider } from '@/services/authAdapter'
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
  // TODO: When @privy-io/react-auth is installed, replace DemoPrivyProvider
  // with real PrivyProviderBase and pass appId + config
  return <DemoPrivyProvider>{children}</DemoPrivyProvider>
}
