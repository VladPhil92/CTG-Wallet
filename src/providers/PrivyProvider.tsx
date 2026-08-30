/**
 * Privy wallet provider.
 *
 * Canonical CTG authentication is owned by Supabase. Privy is subordinate to
 * that identity and is used only for verified wallet custody/signing.
 */

import { PrivyProvider as PrivyProviderBase } from '@privy-io/react-auth'
import type { ReactNode } from 'react'
import { polygonAmoy, polygonMainnet } from './chains'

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
          // Never silently provision a replacement wallet during convergence.
          // Existing wallets are recovered through the verified canonical Privy
          // identity; new wallet creation must be a later explicit flow.
          ethereum: { createOnLogin: 'off' },
        },
      }}
    >
      {children}
    </PrivyProviderBase>
  )
}
