import { useCallback } from 'react'
import { usePrivy } from '@privy-io/react-auth'
import { useQueryClient } from '@tanstack/react-query'
import { useCanonicalAuth } from '@/providers/CanonicalAuthProvider'
import { signOutOfWallet } from '@/services/walletSignOut'

/** Needs CanonicalAuthProvider, PrivyProvider and QueryClientProvider (the real app tree). */
export function useWalletSignOut() {
  const { signOut, user } = useCanonicalAuth()
  const { logout } = usePrivy()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null

  return useCallback(async () => {
    await signOutOfWallet({
      canonicalSignOut: signOut,
      privyLogout: logout,
      userId,
      queryClient,
    })
  }, [logout, queryClient, signOut, userId])
}
