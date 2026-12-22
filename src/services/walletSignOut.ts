import type { QueryClient } from '@tanstack/react-query'
import { clearBiometricCredential, clearPin, stopAutoLock } from '@/services/securityService'
import { useWalletStore } from '@/store/walletStore'

export interface WalletSignOutDeps {
  /** CTG One sign-out. It is the authority: if it fails nothing local is touched. */
  canonicalSignOut: () => Promise<void>
  /** Privy is subordinate to CTG One; ending its session is best effort. */
  privyLogout: () => Promise<void>
  userId: string | null
  queryClient: Pick<QueryClient, 'clear'>
}

export interface WalletSignOutResult {
  /** Local cleanup steps that failed after the CTG One session had already ended. */
  warnings: string[]
}

/**
 * Explicit "Cerrar sesión".
 *
 * Order matters. The canonical session ends first and its failure aborts the
 * whole operation, so the person stays signed in with their PIN and cache
 * intact and can retry. Only after that do we forget everything this device
 * holds for the account: the PIN is device-wide (not per user), so leaving it
 * would force the next person to enter someone else's PIN; the biometric
 * credential is per user; the in-memory financial cache must not outlive the
 * session. Each cleanup step is isolated so one failure cannot skip the rest.
 */
export async function signOutOfWallet(deps: WalletSignOutDeps): Promise<WalletSignOutResult> {
  await deps.canonicalSignOut()

  const warnings: string[] = []
  const attempt = async (label: string, step: () => void | Promise<void>) => {
    try {
      await step()
    } catch {
      warnings.push(label)
    }
  }

  await attempt('auto-lock', () => stopAutoLock())
  await attempt('pin', () => clearPin())
  if (deps.userId) {
    const userId = deps.userId
    await attempt('biometric', () => clearBiometricCredential(userId))
  }
  await attempt('wallet-store', () => useWalletStore.getState().logout())
  await attempt('query-cache', () => deps.queryClient.clear())
  await attempt('privy', () => deps.privyLogout())

  return { warnings }
}
