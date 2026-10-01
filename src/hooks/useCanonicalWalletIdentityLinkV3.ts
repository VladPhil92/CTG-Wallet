import { useCallback, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { getIdentityToken, useLinkJwtAccount, usePrivy } from '@privy-io/react-auth'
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
} from '@/services/legacyIdentityContinuity'
import {
  CanonicalWalletApiError,
  type CanonicalWalletIdentityLinkMode,
} from '@/services/canonicalWalletApi'
import { CANONICAL_WALLET_QUERY_KEY } from './useCanonicalWalletOverview'
import { useCanonicalWalletIdentityLink as useCanonicalWalletIdentityLinkV2 } from './useCanonicalWalletIdentityLinkV2'
import type { CanonicalWalletIdentityLinkPhase } from './useCanonicalWalletIdentityLink'

export type { CanonicalWalletIdentityLinkPhase } from './useCanonicalWalletIdentityLink'

const EVM_ADDRESS = /^0x[0-9a-fA-F]{40}$/
const TOKEN_DELAYS_MS = [0, 400, 800, 1_600, 3_000] as const
const CUSTOM_AUTH_LINK_TIMEOUT_MS = 20_000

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

function wait(ms: number): Promise<void> {
  return ms <= 0 ? Promise.resolve() : new Promise(resolve => setTimeout(resolve, ms))
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | null = null
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(
      () => reject(new CanonicalWalletApiError('PRIVY_CUSTOM_AUTH_LINK_TIMEOUT', 408)),
      timeoutMs,
    )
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
    const padded = normalized.padEnd(normalized.length + ((4 - normalized.length % 4) % 4), '=')
    const binary = atob(padded)
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0))
    return asRecord(JSON.parse(new TextDecoder().decode(bytes)))
  } catch {
    return null
  }
}

function readUserId(user: unknown): string | null {
  const record = asRecord(user)
  return record && typeof record.id === 'string' && record.id ? record.id : null
}

function readEmbeddedWallets(user: unknown): string[] {
  const record = asRecord(user)
  if (!record || !Array.isArray(record.linkedAccounts)) return []
  const addresses = new Set<string>()
  for (const raw of record.linkedAccounts) {
    const account = asRecord(raw)
    if (!account || account.type !== 'wallet') continue
    const address = typeof account.address === 'string' ? account.address.trim().toLowerCase() : ''
    if (!EVM_ADDRESS.test(address)) continue
    const chainType = account.chainType ?? account.chain_type
    if (typeof chainType === 'string' && !['ethereum', 'evm'].includes(chainType.toLowerCase())) continue
    const clientType = account.walletClientType ?? account.wallet_client_type
    if (typeof clientType === 'string' && clientType.toLowerCase() !== 'privy') continue
    addresses.add(address)
  }
  return [...addresses]
}

function customAuthState(user: unknown, canonicalUserId: string): 'missing' | 'matched' | 'conflict' {
  const record = asRecord(user)
  if (!record || !Array.isArray(record.linkedAccounts)) return 'missing'
  const accounts = record.linkedAccounts
    .map(asRecord)
    .filter((account): account is Record<string, unknown> => account?.type === 'custom_auth')
  if (accounts.length === 0) return 'missing'
  if (accounts.length !== 1) return 'conflict'
  const customUserId = accounts[0].customUserId ?? accounts[0].custom_user_id
  return customUserId === canonicalUserId ? 'matched' : 'conflict'
}

function tokenMatches(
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
    const customIds = linkedAccounts
      .map(asRecord)
      .filter((account): account is Record<string, unknown> => account?.type === 'custom_auth')
      .map(account => account.custom_user_id ?? account.customUserId)
      .filter((value): value is string => typeof value === 'string')
    return customIds.length === 1 && customIds[0] === canonicalUserId
  } catch {
    return false
  }
}

function errorCode(error: unknown): string | null {
  return typeof error === 'object'
    && error !== null
    && 'code' in error
    && typeof error.code === 'string'
    ? error.code
    : null
}

/**
 * Recovery facade for the specific state where Privy already reports an
 * authenticated historical user but its legacy refresh path is unavailable.
 * The active provider snapshot is not trusted as authority: CTG One independently
 * proves ownership, the signed Privy identity token must bind the same custom-auth
 * subject, and final canonical persistence is verified read-after-write.
 */
export function useCanonicalWalletIdentityLink() {
  const base = useCanonicalWalletIdentityLinkV2()
  const canonical = useCanonicalAuth()
  const { authenticated: privyAuthenticated, user: activePrivyUser, logout } = usePrivy()
  const { linkWithCustomJwt } = useLinkJwtAccount()
  const queryClient = useQueryClient()
  const [recoveryPending, setRecoveryPending] = useState(false)
  const [recoveryError, setRecoveryError] = useState<Error | null>(null)
  const [recoveryPhase, setRecoveryPhase] = useState<CanonicalWalletIdentityLinkPhase>('idle')

  const recoverFromAuthenticatedSnapshot = useCallback(async () => {
    if (!canonical.isAuthenticated || !canonical.user) {
      throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)
    }
    if (!privyAuthenticated || !activePrivyUser) {
      throw new CanonicalWalletApiError('PRIVY_SESSION_REQUIRED', 401)
    }

    const canonicalUserId = canonical.user.id
    const historicalPrivyUserId = readUserId(activePrivyUser)
    const wallets = readEmbeddedWallets(activePrivyUser)
    if (!historicalPrivyUserId || wallets.length === 0) {
      throw new CanonicalWalletApiError('LEGACY_EMBEDDED_WALLET_NOT_FOUND', 409)
    }
    if (wallets.length !== 1) {
      throw new CanonicalWalletApiError('LEGACY_EMBEDDED_WALLET_AMBIGUOUS', 409)
    }
    const historicalWalletAddress = wallets[0]

    let relationship = customAuthState(activePrivyUser, canonicalUserId)
    if (relationship === 'conflict') {
      clearLegacyIdentityCheckpoint()
      await logout()
      throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
    }

    await armLegacyIdentityCheckpoint(canonicalUserId)
    let accessToken = await requireFreshCanonicalAccessToken(
      canonical.getAccessToken,
      canonicalUserId,
    )
    const ownership = await inspectCanonicalPrivyOwnership(
      accessToken,
      historicalPrivyUserId,
      historicalWalletAddress,
    )

    let providerUser: unknown = activePrivyUser
    if (ownership.state === 'ready_to_link' && relationship !== 'matched') {
      setRecoveryPhase('linking_custom_auth')
      accessToken = await requireFreshCanonicalAccessToken(
        canonical.getAccessToken,
        canonicalUserId,
      )
      const linked = await withTimeout(
        linkWithCustomJwt(accessToken),
        CUSTOM_AUTH_LINK_TIMEOUT_MS,
      )
      providerUser = linked.user
      const linkedUserId = readUserId(providerUser)
      const linkedWallets = readEmbeddedWallets(providerUser)
      relationship = customAuthState(providerUser, canonicalUserId)
      if (linkedUserId !== historicalPrivyUserId) {
        clearLegacyIdentityCheckpoint()
        await logout()
        throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
      }
      if (linkedWallets.length !== 1 || linkedWallets[0] !== historicalWalletAddress) {
        clearLegacyIdentityCheckpoint()
        await logout()
        throw new CanonicalWalletApiError('LEGACY_WALLET_MISMATCH', 409)
      }
      if (relationship === 'conflict') {
        clearLegacyIdentityCheckpoint()
        await logout()
        throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
      }
    }

    setRecoveryPhase('refreshing_privy_identity')
    let identityToken: string | null = null
    for (const delayMs of TOKEN_DELAYS_MS) {
      await wait(delayMs)
      try {
        const candidate = await getIdentityToken()
        if (candidate && tokenMatches(candidate, canonicalUserId, historicalPrivyUserId)) {
          identityToken = candidate
          break
        }
      } catch {
        // Identity-token propagation may lag the provider mutation briefly.
      }
    }
    if (!identityToken) {
      throw new CanonicalWalletApiError('PRIVY_IDENTITY_RELATIONSHIP_PENDING', 409)
    }

    setRecoveryPhase('persisting_canonical_identity')
    accessToken = await requireFreshCanonicalAccessToken(
      canonical.getAccessToken,
      canonicalUserId,
    )
    await bootstrapCanonicalLegacyWalletIdentity(accessToken, identityToken)

    setRecoveryPhase('verifying_canonical_identity')
    accessToken = await requireFreshCanonicalAccessToken(
      canonical.getAccessToken,
      canonicalUserId,
    )
    await verifyLegacyCanonicalIdentityPostcondition(accessToken, {
      canonicalUserId,
      historicalPrivyUserId,
      historicalWalletAddress,
    })

    clearLegacyIdentityCheckpoint()
    setRecoveryPhase('refreshing_canonical_read_model')
    await queryClient.invalidateQueries({ queryKey: CANONICAL_WALLET_QUERY_KEY })
    await queryClient.refetchQueries({ queryKey: CANONICAL_WALLET_QUERY_KEY })
    setRecoveryPhase('complete')
  }, [
    activePrivyUser,
    canonical.getAccessToken,
    canonical.isAuthenticated,
    canonical.user,
    linkWithCustomJwt,
    logout,
    privyAuthenticated,
    queryClient,
  ])

  const canUseSnapshotRecovery = Boolean(
    base.featureEnabled
    && privyAuthenticated
    && activePrivyUser
    && readUserId(activePrivyUser)
    && readEmbeddedWallets(activePrivyUser).length === 1,
  )

  const mutate = useCallback((linkMode: CanonicalWalletIdentityLinkMode) => {
    if (linkMode !== 'legacy_preserve' || !canUseSnapshotRecovery || recoveryPending) {
      base.mutate(linkMode)
      return
    }

    base.reset()
    setRecoveryError(null)
    setRecoveryPending(true)
    setRecoveryPhase('refreshing_privy_identity')
    void recoverFromAuthenticatedSnapshot()
      .catch((error: unknown) => {
        setRecoveryPhase('idle')
        setRecoveryError(
          error instanceof Error
            ? error
            : new CanonicalWalletApiError('PRIVY_IDENTITY_REFRESH_FAILED', 409),
        )
      })
      .finally(() => setRecoveryPending(false))
  }, [base, canUseSnapshotRecovery, recoverFromAuthenticatedSnapshot, recoveryPending])

  const reset = useCallback(() => {
    setRecoveryError(null)
    setRecoveryPending(false)
    setRecoveryPhase('idle')
    base.reset()
  }, [base])

  const effectivePhase = recoveryPending || recoveryPhase === 'complete'
    ? recoveryPhase
    : base.phase
  const effectiveError = recoveryError ?? base.error

  return {
    ...base,
    mutate,
    reset,
    error: effectiveError,
    isPending: recoveryPending || base.isPending,
    phase: effectivePhase,
    progressLabel: PHASE_LABELS[effectivePhase],
    canLink: base.canLink && !recoveryPending,
    snapshotRecoveryAvailable: canUseSnapshotRecovery,
    previousErrorCode: errorCode(base.error),
  }
}
