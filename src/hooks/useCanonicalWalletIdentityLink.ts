import { useCallback, useEffect, useRef, useState } from 'react'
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
import {
  requireFreshCanonicalAccessToken,
  verifyLegacyCanonicalIdentityPostcondition,
} from '@/services/canonicalIdentityConsistency'
import { bootstrapCanonicalLegacyWalletIdentity } from '@/services/canonicalLegacyWalletClaimApi'
import { inspectCanonicalPrivyOwnership } from '@/services/canonicalPrivyOwnershipApi'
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
const PRIVY_AUTHENTICATED_RECOVERY_DELAYS_MS = [0, 1_000, 2_000, 3_000] as const
const PRIVY_IDENTITY_CONVERGENCE_DELAYS_MS = [0, 500, 1_000, 2_000, 4_000] as const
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
  | 'verifying_canonical_identity'
  | 'refreshing_canonical_read_model'
  | 'complete'

const PHASE_LABELS: Record<CanonicalWalletIdentityLinkPhase, string> = {
  idle: 'Vincular wallet existente',
  authenticating_privy: 'Verificando cuenta con Privy…',
  linking_custom_auth: 'Vinculando identidad CTG One…',
  refreshing_privy_identity: 'Actualizando identidad segura…',
  persisting_canonical_identity: 'Registrando wallet canónica…',
  verifying_canonical_identity: 'Verificando persistencia canónica…',
  refreshing_canonical_read_model: 'Comprobando paridad Web ↔ PWA…',
  complete: 'Wallet vinculada correctamente',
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

function wait(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve()
  return new Promise((resolve) => setTimeout(resolve, ms))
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

function snapshotFromUser(user: unknown): HistoricalProviderSnapshot | null {
  const privyUserId = readUserId(user)
  const addresses = readEmbeddedPrivyEvmAddresses(user)
  if (addresses.length > 1) {
    throw new CanonicalWalletApiError('LEGACY_EMBEDDED_WALLET_AMBIGUOUS', 409)
  }
  if (!privyUserId || addresses.length !== 1) return null
  return {
    user,
    privyUserId,
    walletAddress: requireSingleHistoricalWallet(user),
  }
}

function isLinkTimeout(error: unknown): boolean {
  return error instanceof Error && error.message === 'PRIVY_CUSTOM_AUTH_LINK_TIMEOUT'
}

/**
 * Explicit trusted identity-link mutation for CTG One Wallet.
 *
 * The historical embedded wallet is invariant. Transient provider propagation
 * is resumable from a privacy-safe continuity checkpoint; an ownership conflict
 * remains terminal. No recovery path creates or replaces a wallet.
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

  const settleLegacyLogin = useCallback((result: { value?: LegacyLoginCompletion; error?: Error }) => {
    const pending = pendingLegacyLoginRef.current
    if (!pending) return

    clearTimeout(pending.timeoutId)
    pendingLegacyLoginRef.current = null
    if (result.error) pending.reject(result.error)
    else if (result.value) pending.resolve(result.value)
  }, [])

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

  useEffect(() => {
    if (
      phase !== 'authenticating_privy'
      || !privyReady
      || !privyAuthenticated
      || !pendingLegacyLoginRef.current
    ) {
      return
    }

    let cancelled = false

    const recoverAuthenticatedSession = async () => {
      for (const delayMs of PRIVY_AUTHENTICATED_RECOVERY_DELAYS_MS) {
        if (cancelled || !pendingLegacyLoginRef.current) return
        await wait(delayMs)
        if (cancelled || !pendingLegacyLoginRef.current) return

        try {
          const refreshedUser = await refreshUser()
          const snapshot = snapshotFromUser(refreshedUser)
          if (!snapshot) continue

          settleLegacyLogin({
            value: {
              privyUserId: snapshot.privyUserId,
              isNewUser: false,
            },
          })
          return
        } catch (error) {
          if (error instanceof CanonicalWalletApiError) {
            settleLegacyLogin({ error })
            return
          }
        }
      }

      if (!cancelled && pendingLegacyLoginRef.current) {
        settleLegacyLogin({
          error: new CanonicalWalletApiError('PRIVY_IDENTITY_REFRESH_FAILED', 409),
        })
      }
    }

    void recoverAuthenticatedSession()
    return () => {
      cancelled = true
    }
  }, [phase, privyAuthenticated, privyReady, refreshUser, settleLegacyLogin])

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
    if (initialUser) {
      const initialSnapshot = snapshotFromUser(initialUser)
      if (initialSnapshot) return initialSnapshot
    }

    let refreshedUser: unknown
    try {
      refreshedUser = await refreshUser()
    } catch {
      throw new CanonicalWalletApiError('PRIVY_IDENTITY_REFRESH_FAILED', 409)
    }

    const refreshedSnapshot = snapshotFromUser(refreshedUser)
    if (!refreshedSnapshot) {
      throw new CanonicalWalletApiError('LEGACY_EMBEDDED_WALLET_NOT_FOUND', 409)
    }
    return refreshedSnapshot
  }

  const getConvergedIdentityToken = async (
    canonicalUserId: string,
    expectedPrivyUserId: string,
    historicalWalletAddress: string,
  ): Promise<string> => {
    let refreshSucceeded = false

    for (const delayMs of PRIVY_IDENTITY_CONVERGENCE_DELAYS_MS) {
      await wait(delayMs)

      let refreshedUser: unknown
      try {
        refreshedUser = await refreshUser()
        refreshSucceeded = true
      } catch {
        continue
      }

      const refreshedUserId = readUserId(refreshedUser)
      const preservation = historicalWalletPreservationState(refreshedUser, historicalWalletAddress)
      if (preservation === 'mismatch') {
        clearLegacyIdentityCheckpoint()
        throw new CanonicalWalletApiError('LEGACY_WALLET_MISMATCH', 409)
      }

      const relationship = readCustomAuthRelationshipState(refreshedUser, canonicalUserId)
      if (relationship === 'conflict') {
        clearLegacyIdentityCheckpoint()
        throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
      }

      if (
        preservation !== 'preserved'
        || refreshedUserId !== expectedPrivyUserId
        || relationship !== 'matched'
      ) {
        continue
      }

      try {
        const candidate = await getIdentityToken()
        if (
          candidate
          && identityTokenContainsCanonicalRelationship(
            candidate,
            canonicalUserId,
            expectedPrivyUserId,
          )
        ) {
          return candidate
        }
      } catch {
        // Signed relationship can lag the refreshed provider user briefly.
      }
    }

    throw new CanonicalWalletApiError(
      refreshSucceeded
        ? 'PRIVY_IDENTITY_RELATIONSHIP_PENDING'
        : 'PRIVY_IDENTITY_REFRESH_FAILED',
      409,
    )
  }

  const resumeAuthenticatedLegacySession = async (
    canonicalUserId: string,
  ): Promise<boolean> => {
    if (!privyAuthenticated) return false

    let currentUser: unknown
    try {
      currentUser = await refreshUser()
    } catch {
      return false
    }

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
    let accessToken = await requireFreshCanonicalAccessToken(
      canonical.getAccessToken,
      canonicalUserId,
    )
    await bootstrapCanonicalLegacyWalletIdentity(accessToken, refreshedIdentityToken)

    setPhase('verifying_canonical_identity')
    accessToken = await requireFreshCanonicalAccessToken(
      canonical.getAccessToken,
      canonicalUserId,
    )
    await verifyLegacyCanonicalIdentityPostcondition(accessToken, {
      canonicalUserId,
      historicalPrivyUserId: snapshot.privyUserId,
      historicalWalletAddress: snapshot.walletAddress,
    })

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

      const canonicalUserId = canonical.user.id
      await requireFreshCanonicalAccessToken(
        canonical.getAccessToken,
        canonicalUserId,
      )
      let accessToken: string

      if (linkMode === 'legacy_preserve') {
        let historicalUser: unknown | null = null
        let legacyLogin: LegacyLoginCompletion | null = null

        if (privyAuthenticated) {
          const resumed = await resumeAuthenticatedLegacySession(
            canonical.user.id,
          )
          if (resumed) return

          const continuityValid = await hasValidLegacyIdentityCheckpoint(canonical.user.id)
          if (continuityValid) {
            try {
              historicalUser = await refreshUser()
            } catch {
              throw new CanonicalWalletApiError('PRIVY_IDENTITY_REFRESH_FAILED', 409)
            }
            if (!historicalUser) {
              throw new CanonicalWalletApiError('LEGACY_EMBEDDED_WALLET_NOT_FOUND', 409)
            }
          } else {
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

        let ownership
        try {
          accessToken = await requireFreshCanonicalAccessToken(
            canonical.getAccessToken,
            canonicalUserId,
          )
          ownership = await inspectCanonicalPrivyOwnership(
            accessToken,
            snapshot.privyUserId,
            snapshot.walletAddress,
          )
        } catch (error) {
          if (error instanceof CanonicalWalletApiError && error.status === 409) {
            clearLegacyIdentityCheckpoint()
            await logout()
            if (error.code === 'CANONICAL_SESSION_CHANGED') throw error
            throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
          }
          throw error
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

        if (ownership.state === 'ready_to_link' && existingRelationship !== 'matched') {
          setPhase('linking_custom_auth')

          // Renew the bounded continuity window immediately before the provider
          // mutation. If its response is lost or delayed, the next render can
          // re-enter the same ceremony instead of opening another OTP.
          await armLegacyIdentityCheckpoint(canonical.user.id)

          let linkedUser: unknown | null = null
          try {
            accessToken = await requireFreshCanonicalAccessToken(
              canonical.getAccessToken,
              canonicalUserId,
            )
            const result = await withTimeout(
              linkWithCustomJwt(accessToken),
              PRIVY_CUSTOM_AUTH_LINK_TIMEOUT_MS,
              'PRIVY_CUSTOM_AUTH_LINK_TIMEOUT',
            )
            linkedUser = result.user
            await armLegacyIdentityCheckpoint(canonical.user.id)
          } catch (linkError) {
            if (
              linkError instanceof CanonicalWalletApiError
              && (linkError.code === 'CANONICAL_SESSION_CHANGED' || linkError.status === 401)
            ) {
              throw linkError
            }

            // A provider timeout is ambiguous: Privy may have committed the link
            // after the browser stopped waiting. Re-query CTG One before deciding.
            await armLegacyIdentityCheckpoint(canonical.user.id)

            let recoveryOwnership
            try {
              accessToken = await requireFreshCanonicalAccessToken(
                canonical.getAccessToken,
                canonicalUserId,
              )
              recoveryOwnership = await inspectCanonicalPrivyOwnership(
                accessToken,
                historicalUserId,
                historicalWalletAddress,
              )
            } catch (recoveryError) {
              if (recoveryError instanceof CanonicalWalletApiError && recoveryError.status === 409) {
                clearLegacyIdentityCheckpoint()
                await logout()
                if (recoveryError.code === 'CANONICAL_SESSION_CHANGED') throw recoveryError
                throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
              }
              throw recoveryError
            }

            if (recoveryOwnership.state !== 'already_same_principal') {
              throw new CanonicalWalletApiError(
                isLinkTimeout(linkError)
                  ? 'PRIVY_CUSTOM_AUTH_LINK_TIMEOUT'
                  : 'PRIVY_CUSTOM_AUTH_LINK_FAILED',
                409,
              )
            }
          }

          if (linkedUser) {
            const linkedUserId = readUserId(linkedUser)
            const preservation = historicalWalletPreservationState(linkedUser, historicalWalletAddress)
            const linkedRelationship = readCustomAuthRelationshipState(linkedUser, canonical.user.id)

            if (linkedUserId && linkedUserId !== historicalUserId) {
              clearLegacyIdentityCheckpoint()
              await logout()
              throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
            }
            if (preservation === 'mismatch') {
              clearLegacyIdentityCheckpoint()
              await logout()
              throw new CanonicalWalletApiError('LEGACY_WALLET_MISMATCH', 409)
            }
            if (linkedRelationship === 'conflict') {
              clearLegacyIdentityCheckpoint()
              await logout()
              throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
            }

            // Missing linked-account data is treated as propagation pending, not
            // as ownership conflict. The bounded convergence loop below decides.
            convergedPrivyUserId = linkedUserId ?? historicalUserId
          }
        }

        setPhase('refreshing_privy_identity')
        const refreshedIdentityToken = await getConvergedIdentityToken(
          canonical.user.id,
          convergedPrivyUserId,
          historicalWalletAddress,
        )

        setPhase('persisting_canonical_identity')
        accessToken = await requireFreshCanonicalAccessToken(
          canonical.getAccessToken,
          canonicalUserId,
        )
        await bootstrapCanonicalLegacyWalletIdentity(
          accessToken,
          refreshedIdentityToken,
        )

        setPhase('verifying_canonical_identity')
        accessToken = await requireFreshCanonicalAccessToken(
          canonical.getAccessToken,
          canonicalUserId,
        )
        await verifyLegacyCanonicalIdentityPostcondition(accessToken, {
          canonicalUserId,
          historicalPrivyUserId: historicalUserId,
          historicalWalletAddress,
        })

        clearLegacyIdentityCheckpoint()
        return
      }

      if (!privyAuthenticated) {
        throw new CanonicalWalletApiError('PRIVY_SESSION_REQUIRED', 401)
      }
      if (!identityToken) {
        throw new CanonicalWalletApiError('PRIVY_IDENTITY_TOKEN_REQUIRED', 401)
      }

      accessToken = await requireFreshCanonicalAccessToken(
        canonical.getAccessToken,
        canonicalUserId,
      )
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
