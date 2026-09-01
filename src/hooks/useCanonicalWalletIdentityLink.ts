import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getIdentityToken,
  useIdentityToken,
  useLinkJwtAccount,
  useLogin,
  usePrivy,
  useUser,
} from '@privy-io/react-auth'
import { useCanonicalAuth } from '@/providers/CanonicalAuthProvider'
import { bootstrapCanonicalLegacyWalletIdentity } from '@/services/canonicalLegacyWalletClaimApi'
import {
  armLegacyIdentityCheckpoint,
  clearLegacyIdentityCheckpoint,
  hasValidLegacyIdentityCheckpoint,
} from '@/services/legacyIdentityContinuity'
import {
  CanonicalWalletApiError,
  linkCanonicalWalletIdentity,
  type CanonicalWalletIdentityLinkMode,
} from '@/services/canonicalWalletApi'
import { CANONICAL_WALLET_QUERY_KEY } from './useCanonicalWalletOverview'

const LEGACY_PRIVY_LOGIN_TIMEOUT_MS = 5 * 60 * 1000
const PRIVY_CUSTOM_AUTH_LINK_TIMEOUT_MS = 20 * 1000
const IDENTITY_TOKEN_CONVERGENCE_TIMEOUT_MS = 30 * 1000
const IDENTITY_TOKEN_REFRESH_INTERVAL_MS = 750
const EVM_ADDRESS = /^0x[0-9a-fA-F]{40}$/

type LegacyLoginCompletion = {
  privyUserId: string
  isNewUser: boolean
}

type PendingLegacyLogin = {
  resolve: (value: LegacyLoginCompletion) => void
  reject: (error: Error) => void
  timeoutId: ReturnType<typeof setTimeout>
}

type CustomAuthRelationshipState = 'missing' | 'matched' | 'conflict'
type HistoricalWalletPreservationState = 'pending' | 'preserved' | 'mismatch'

type HistoricalProviderSnapshot = {
  user: unknown
  privyUserId: string
  walletAddress: string
}

export type CanonicalWalletIdentityLinkPhase =
  | 'idle'
  | 'authenticating_privy'
  | 'linking_custom_auth'
  | 'refreshing_privy_identity'
  | 'persisting_canonical_identity'
  | 'refreshing_canonical_read_model'
  | 'complete'

const PHASE_LABELS: Record<CanonicalWalletIdentityLinkPhase, string> = {
  idle: 'Vincular wallet existente',
  authenticating_privy: 'Verificando cuenta con Privy…',
  linking_custom_auth: 'Vinculando identidad CTG One…',
  refreshing_privy_identity: 'Actualizando identidad segura…',
  persisting_canonical_identity: 'Registrando wallet canónica…',
  refreshing_canonical_read_model: 'Comprobando paridad Web ↔ PWA…',
  complete: 'Wallet vinculada correctamente',
}

function wait(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms))
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, timeoutCode: string): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | null = null
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(timeoutCode)), timeoutMs)
  })

  try {
    return await Promise.race([promise, timeout])
  } finally {
    if (timeoutId) clearTimeout(timeoutId)
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const segments = token.trim().split('.')
    if (segments.length !== 3 || !segments[1]) return null

    const normalized = segments[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=')
    const binary = atob(padded)
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    const payload = JSON.parse(new TextDecoder().decode(bytes)) as unknown
    return asRecord(payload)
  } catch {
    return null
  }
}

function readCustomAuthRelationshipState(
  user: unknown,
  canonicalUserId: string,
): CustomAuthRelationshipState {
  const record = asRecord(user)
  if (!record || !Array.isArray(record.linkedAccounts)) return 'missing'

  const customAuthAccounts = record.linkedAccounts
    .map(asRecord)
    .filter((account): account is Record<string, unknown> => account?.type === 'custom_auth')

  if (customAuthAccounts.length === 0) return 'missing'
  if (customAuthAccounts.length !== 1) return 'conflict'

  const customUserId = customAuthAccounts[0].customUserId ?? customAuthAccounts[0].custom_user_id
  return customUserId === canonicalUserId ? 'matched' : 'conflict'
}

/**
 * Return the embedded Privy EVM addresses carried by a Privy user object.
 *
 * This is deliberately strict. A legacy merge may change the Privy principal id,
 * but it is accepted only when the exact embedded wallet authenticated before the
 * merge is still present afterwards. That preserves the asset-bearing address as
 * the invariant instead of assuming Privy's account-merge operation keeps `user.id`.
 */
function readEmbeddedPrivyEvmAddresses(user: unknown): string[] {
  const record = asRecord(user)
  if (!record || !Array.isArray(record.linkedAccounts)) return []

  const addresses = new Set<string>()
  for (const rawAccount of record.linkedAccounts) {
    const account = asRecord(rawAccount)
    if (!account || account.type !== 'wallet') continue

    const address = typeof account.address === 'string' ? account.address.trim().toLowerCase() : ''
    if (!EVM_ADDRESS.test(address)) continue

    const chainType = account.chainType ?? account.chain_type
    if (typeof chainType === 'string' && !['ethereum', 'evm'].includes(chainType.toLowerCase())) continue

    const walletClientType = account.walletClientType ?? account.wallet_client_type
    if (typeof walletClientType === 'string' && walletClientType.toLowerCase() !== 'privy') continue

    addresses.add(address)
  }

  return [...addresses]
}

function requireSingleHistoricalWallet(user: unknown): string {
  const addresses = readEmbeddedPrivyEvmAddresses(user)
  if (addresses.length === 0) {
    throw new CanonicalWalletApiError('LEGACY_EMBEDDED_WALLET_NOT_FOUND', 409)
  }
  if (addresses.length !== 1) {
    throw new CanonicalWalletApiError('LEGACY_EMBEDDED_WALLET_AMBIGUOUS', 409)
  }
  return addresses[0]
}

function historicalWalletPreservationState(
  user: unknown,
  historicalWalletAddress: string,
): HistoricalWalletPreservationState {
  const addresses = readEmbeddedPrivyEvmAddresses(user)
  if (addresses.length === 0) return 'pending'
  return addresses.includes(historicalWalletAddress) ? 'preserved' : 'mismatch'
}

/**
 * Client-side sequencing check only. This never establishes authority: CTG One
 * still verifies the ES256 signature, issuer, audience, token age, custom-auth
 * relationship and embedded wallet server-side before persisting identity.
 */
function identityTokenContainsCanonicalRelationship(
  token: string,
  canonicalUserId: string,
  expectedPrivyUserId: string,
): boolean {
  const payload = decodeJwtPayload(token)
  if (!payload || payload.sub !== expectedPrivyUserId || typeof payload.linked_accounts !== 'string') {
    return false
  }

  try {
    const linkedAccounts = JSON.parse(payload.linked_accounts) as unknown
    if (!Array.isArray(linkedAccounts)) return false

    const customUserIds = linkedAccounts
      .map(asRecord)
      .filter((account): account is Record<string, unknown> => account?.type === 'custom_auth')
      .map((account) => account.custom_user_id ?? account.customUserId)
      .filter((value): value is string => typeof value === 'string')

    return customUserIds.length === 1 && customUserIds[0] === canonicalUserId
  } catch {
    return false
  }
}

function readUserId(user: unknown): string | null {
  const record = asRecord(user)
  return record && typeof record.id === 'string' && record.id ? record.id : null
}

/**
 * Explicit trusted identity-link mutation for CTG One Wallet.
 *
 * New identities continue to require an already-derived Privy custom-auth
 * session. Legacy preservation is different: before a canonical identity exists
 * we deliberately authenticate the historical Privy account with signup disabled,
 * attach the CTG One JWT to that account, tolerate Privy's legitimate account-merge
 * principal transition only when the historical embedded wallet is preserved, then
 * refresh the signed identity token and let CTG One derive/persist wallet evidence.
 */
export function useCanonicalWalletIdentityLink() {
  const canonical = useCanonicalAuth()
  const {
    ready: privyReady,
    authenticated: privyAuthenticated,
    logout,
  } = usePrivy()
  const { identityToken } = useIdentityToken()
  const { refreshUser } = useUser()
  const { linkWithCustomJwt } = useLinkJwtAccount()
  const queryClient = useQueryClient()
  const pendingLegacyLoginRef = useRef<PendingLegacyLogin | null>(null)
  const [phase, setPhase] = useState<CanonicalWalletIdentityLinkPhase>('idle')

  const settleLegacyLogin = (result: { value?: LegacyLoginCompletion; error?: Error }) => {
    const pending = pendingLegacyLoginRef.current
    if (!pending) return

    clearTimeout(pending.timeoutId)
    pendingLegacyLoginRef.current = null
    if (result.error) pending.reject(result.error)
    else if (result.value) pending.resolve(result.value)
  }

  const { login } = useLogin({
    onComplete: ({ user, isNewUser }) => {
      settleLegacyLogin({
        value: {
          privyUserId: user.id,
          isNewUser,
        },
      })
    },
    onError: () => {
      clearLegacyIdentityCheckpoint()
      settleLegacyLogin({
        error: new CanonicalWalletApiError('LEGACY_PRIVY_LOGIN_FAILED', 401),
      })
    },
  })

  const featureEnabled =
    import.meta.env.VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED === 'true' &&
    import.meta.env.VITE_PRIVY_JWT_AUTH_ENABLED === 'true'

  const authenticateHistoricalPrivyIdentity = async (
    canonicalUserId: string,
  ): Promise<LegacyLoginCompletion> => {
    if (pendingLegacyLoginRef.current) {
      throw new CanonicalWalletApiError('LEGACY_PRIVY_LOGIN_IN_PROGRESS', 409)
    }

    const completion = new Promise<LegacyLoginCompletion>((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        if (!pendingLegacyLoginRef.current) return
        pendingLegacyLoginRef.current = null
        reject(new CanonicalWalletApiError('LEGACY_PRIVY_LOGIN_TIMEOUT', 408))
      }, LEGACY_PRIVY_LOGIN_TIMEOUT_MS)

      pendingLegacyLoginRef.current = { resolve, reject, timeoutId }
    })

    // Persist only a privacy-safe, short-lived sequencing checkpoint. If Privy
    // remounts the React tree immediately after OTP, the next render can continue
    // the same explicit ceremony instead of logging out and forcing another OTP.
    await armLegacyIdentityCheckpoint(canonicalUserId)

    try {
      login({
        loginMethods: ['email', 'google', 'apple', 'wallet'],
        disableSignup: true,
      })
    } catch {
      clearLegacyIdentityCheckpoint()
      settleLegacyLogin({
        error: new CanonicalWalletApiError('LEGACY_PRIVY_LOGIN_FAILED', 401),
      })
    }

    return completion
  }

  const resolveHistoricalProviderSnapshot = async (
    initialUser?: unknown,
  ): Promise<HistoricalProviderSnapshot> => {
    const deadline = Date.now() + IDENTITY_TOKEN_CONVERGENCE_TIMEOUT_MS
    let currentUser = initialUser
    let refreshFailed = false

    while (Date.now() <= deadline) {
      if (currentUser) {
        const privyUserId = readUserId(currentUser)
        const addresses = readEmbeddedPrivyEvmAddresses(currentUser)
        if (addresses.length > 1) {
          throw new CanonicalWalletApiError('LEGACY_EMBEDDED_WALLET_AMBIGUOUS', 409)
        }
        if (privyUserId && addresses.length === 1) {
          return {
            user: currentUser,
            privyUserId,
            walletAddress: requireSingleHistoricalWallet(currentUser),
          }
        }
      }

      const remaining = deadline - Date.now()
      if (remaining <= 0) break
      await wait(Math.min(IDENTITY_TOKEN_REFRESH_INTERVAL_MS, remaining))
      try {
        currentUser = await refreshUser()
      } catch {
        refreshFailed = true
      }
    }

    throw new CanonicalWalletApiError(
      refreshFailed ? 'PRIVY_IDENTITY_REFRESH_FAILED' : 'LEGACY_EMBEDDED_WALLET_NOT_FOUND',
      409,
    )
  }

  const getConvergedIdentityToken = async (
    canonicalUserId: string,
    expectedPrivyUserId: string,
    historicalWalletAddress: string,
  ): Promise<string> => {
    const deadline = Date.now() + IDENTITY_TOKEN_CONVERGENCE_TIMEOUT_MS
    let refreshFailed = false

    while (Date.now() <= deadline) {
      try {
        const refreshedUser = await refreshUser()
        const refreshedUserId = readUserId(refreshedUser)
        const preservation = historicalWalletPreservationState(refreshedUser, historicalWalletAddress)
        if (preservation === 'mismatch') {
          throw new CanonicalWalletApiError('LEGACY_WALLET_MISMATCH', 409)
        }

        const relationship = readCustomAuthRelationshipState(refreshedUser, canonicalUserId)
        if (relationship === 'conflict') {
          throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
        }

        if (
          preservation === 'preserved' &&
          refreshedUserId === expectedPrivyUserId &&
          relationship === 'matched'
        ) {
          const candidate = await getIdentityToken()
          if (
            candidate &&
            identityTokenContainsCanonicalRelationship(
              candidate,
              canonicalUserId,
              expectedPrivyUserId,
            )
          ) {
            return candidate
          }
        }
      } catch (error) {
        if (error instanceof CanonicalWalletApiError) throw error
        refreshFailed = true
      }

      const remaining = deadline - Date.now()
      if (remaining <= 0) break
      await wait(Math.min(IDENTITY_TOKEN_REFRESH_INTERVAL_MS, remaining))
    }

    throw new CanonicalWalletApiError(
      refreshFailed ? 'PRIVY_IDENTITY_REFRESH_FAILED' : 'PRIVY_IDENTITY_RELATIONSHIP_PENDING',
      409,
    )
  }

  /**
   * `linkWithCustomJwt` is headless, but a provider-side account merge can still
   * outlive the SDK promise that initiated it. Poll the authenticated provider
   * state after a rejection/timeout and accept recovery only when the historical
   * embedded wallet is preserved and the exact CTG One custom-auth UUID is linked.
   */
  const recoverCustomAuthRelationship = async (
    canonicalUserId: string,
    historicalWalletAddress: string,
  ): Promise<string> => {
    const deadline = Date.now() + IDENTITY_TOKEN_CONVERGENCE_TIMEOUT_MS
    let refreshFailed = false

    while (Date.now() <= deadline) {
      try {
        const recoveredUser = await refreshUser()
        const recoveredUserId = readUserId(recoveredUser)
        const preservation = historicalWalletPreservationState(recoveredUser, historicalWalletAddress)
        if (preservation === 'mismatch') {
          throw new CanonicalWalletApiError('LEGACY_WALLET_MISMATCH', 409)
        }

        const relationship = readCustomAuthRelationshipState(recoveredUser, canonicalUserId)
        if (relationship === 'conflict') {
          throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
        }
        if (recoveredUserId && preservation === 'preserved' && relationship === 'matched') {
          return recoveredUserId
        }
      } catch (error) {
        if (error instanceof CanonicalWalletApiError) throw error
        refreshFailed = true
      }

      const remaining = deadline - Date.now()
      if (remaining <= 0) break
      await wait(Math.min(IDENTITY_TOKEN_REFRESH_INTERVAL_MS, remaining))
    }

    throw new CanonicalWalletApiError(
      refreshFailed ? 'PRIVY_IDENTITY_REFRESH_FAILED' : 'PRIVY_CUSTOM_AUTH_LINK_FAILED',
      409,
    )
  }

  /**
   * A previous Verify-account ceremony may already have linked the CTG One UUID
   * even if the browser remounted before `legacy-bootstrap` completed. Do not
   * destroy that proven partial success by logging out and forcing another OTP.
   * A matched provider relationship is resumed to completion here; a still-
   * missing relationship is continued by the caller only when the short-lived
   * explicit-login checkpoint proves this browser initiated the ceremony.
   */
  const resumeAuthenticatedLegacySession = async (
    canonicalUserId: string,
    accessToken: string,
  ): Promise<boolean> => {
    if (!privyAuthenticated) return false

    let currentUser
    try {
      currentUser = await refreshUser()
    } catch {
      return false
    }

    const currentUserId = readUserId(currentUser)
    if (!currentUserId) return false

    const relationship = readCustomAuthRelationshipState(currentUser, canonicalUserId)
    if (relationship === 'conflict') {
      clearLegacyIdentityCheckpoint()
      await logout()
      throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
    }
    if (relationship !== 'matched') return false

    const snapshot = await resolveHistoricalProviderSnapshot(currentUser)
    setPhase('refreshing_privy_identity')
    const refreshedIdentityToken = await getConvergedIdentityToken(
      canonicalUserId,
      snapshot.privyUserId,
      snapshot.walletAddress,
    )

    setPhase('persisting_canonical_identity')
    await bootstrapCanonicalLegacyWalletIdentity(accessToken, refreshedIdentityToken)
    clearLegacyIdentityCheckpoint()
    return true
  }

  const mutation = useMutation({
    mutationFn: async (linkMode: CanonicalWalletIdentityLinkMode) => {
      if (!featureEnabled) {
        throw new CanonicalWalletApiError('WALLET_IDENTITY_LINK_DISABLED', 503)
      }
      if (!canonical.isAuthenticated || !canonical.user) {
        throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)
      }
      if (!privyReady) {
        throw new CanonicalWalletApiError('PRIVY_SESSION_REQUIRED', 401)
      }

      const accessToken = await canonical.getAccessToken()
      if (!accessToken) {
        throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)
      }

      if (linkMode === 'legacy_preserve') {
        // First recover a provider-side merge that already completed. If the
        // relationship is still missing after an OTP-triggered remount, continue
        // from the short-lived checkpoint rather than throwing away the verified
        // Privy session and forcing the user back through OTP.
        let historicalUser: unknown | null = null
        let legacyLogin: LegacyLoginCompletion | null = null

        if (privyAuthenticated) {
          const resumed = await resumeAuthenticatedLegacySession(
            canonical.user.id,
            accessToken,
          )
          if (resumed) return

          const continuityValid = await hasValidLegacyIdentityCheckpoint(canonical.user.id)
          if (continuityValid) {
            try {
              historicalUser = await refreshUser()
            } catch {
              historicalUser = null
            }
          }

          if (!historicalUser) {
            clearLegacyIdentityCheckpoint()
            await logout()
          }
        }

        if (!historicalUser) {
          setPhase('authenticating_privy')
          legacyLogin = await authenticateHistoricalPrivyIdentity(canonical.user.id)
          if (legacyLogin.isNewUser) {
            clearLegacyIdentityCheckpoint()
            await logout()
            throw new CanonicalWalletApiError('LEGACY_PRIVY_IDENTITY_NOT_FOUND', 409)
          }

          try {
            historicalUser = await refreshUser()
          } catch {
            throw new CanonicalWalletApiError('PRIVY_IDENTITY_REFRESH_FAILED', 409)
          }
        }

        const snapshot = await resolveHistoricalProviderSnapshot(historicalUser)
        if (legacyLogin && snapshot.privyUserId !== legacyLogin.privyUserId) {
          clearLegacyIdentityCheckpoint()
          await logout()
          throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
        }

        const historicalUserId = snapshot.privyUserId
        const historicalWalletAddress = snapshot.walletAddress
        const existingRelationship = readCustomAuthRelationshipState(snapshot.user, canonical.user.id)
        if (existingRelationship === 'conflict') {
          clearLegacyIdentityCheckpoint()
          await logout()
          throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
        }

        let convergedPrivyUserId = historicalUserId

        if (existingRelationship === 'missing') {
          setPhase('linking_custom_auth')
          try {
            const { user: linkedUser } = await withTimeout(
              linkWithCustomJwt(accessToken),
              PRIVY_CUSTOM_AUTH_LINK_TIMEOUT_MS,
              'PRIVY_CUSTOM_AUTH_LINK_TIMEOUT',
            )
            const linkedUserId = readUserId(linkedUser)
            const preservation = historicalWalletPreservationState(linkedUser, historicalWalletAddress)
            if (preservation === 'mismatch') {
              clearLegacyIdentityCheckpoint()
              throw new CanonicalWalletApiError('LEGACY_WALLET_MISMATCH', 409)
            }

            // Privy may resolve a pre-existing custom-auth principal by merging
            // accounts after the user presses "Verify account". A changed user id
            // is not itself a conflict; the historical embedded wallet must remain.
            const linkedRelationship = readCustomAuthRelationshipState(linkedUser, canonical.user.id)
            if (linkedRelationship === 'conflict') {
              clearLegacyIdentityCheckpoint()
              await logout()
              throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
            }

            if (linkedUserId && preservation === 'preserved' && linkedRelationship === 'matched') {
              convergedPrivyUserId = linkedUserId
            } else {
              convergedPrivyUserId = await recoverCustomAuthRelationship(
                canonical.user.id,
                historicalWalletAddress,
              )
            }
          } catch (error) {
            if (error instanceof CanonicalWalletApiError) throw error

            // A provider merge may commit after the SDK promise rejects, times
            // out or temporarily returns incomplete linked-account state. Recover
            // from fresh provider state instead of restarting the OTP ceremony.
            convergedPrivyUserId = await recoverCustomAuthRelationship(
              canonical.user.id,
              historicalWalletAddress,
            )
          }
        }

        setPhase('refreshing_privy_identity')
        const refreshedIdentityToken = await getConvergedIdentityToken(
          canonical.user.id,
          convergedPrivyUserId,
          historicalWalletAddress,
        )

        setPhase('persisting_canonical_identity')
        await bootstrapCanonicalLegacyWalletIdentity(
          accessToken,
          refreshedIdentityToken,
        )
        clearLegacyIdentityCheckpoint()
        return
      }

      if (!privyAuthenticated) {
        throw new CanonicalWalletApiError('PRIVY_SESSION_REQUIRED', 401)
      }
      if (!identityToken) {
        throw new CanonicalWalletApiError('PRIVY_IDENTITY_TOKEN_REQUIRED', 401)
      }

      await linkCanonicalWalletIdentity(
        accessToken,
        identityToken,
        linkMode,
      )
    },
    retry: false,
    onSuccess: async () => {
      setPhase('refreshing_canonical_read_model')
      await queryClient.invalidateQueries({ queryKey: CANONICAL_WALLET_QUERY_KEY })
      await queryClient.refetchQueries({ queryKey: CANONICAL_WALLET_QUERY_KEY })
      setPhase('complete')
    },
    onError: () => {
      // Preserve a successfully authenticated/partially merged Privy session and
      // continuity checkpoint so an explicit retry can resume safely instead of
      // blindly forcing OTP. Hard identity conflicts clear the checkpoint above.
      setPhase('idle')
    },
  })

  return {
    ...mutation,
    featureEnabled,
    phase,
    progressLabel: PHASE_LABELS[phase],
    canLink:
      featureEnabled &&
      canonical.isAuthenticated &&
      privyReady,
  }
}
