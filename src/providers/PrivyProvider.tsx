/**
 * Auth Provider
 *
 * Wraps the app with the real @privy-io/react-auth PrivyProvider.
 * Requires VITE_PRIVY_APP_ID in .env.local.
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
          ethereum: { createOnLogin: 'users-without-wallets' },
        },
      }}
    >
      {children}
    </PrivyProviderBase>
  )
}
