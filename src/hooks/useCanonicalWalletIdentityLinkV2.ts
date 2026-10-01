import { useEffect, useMemo, useRef } from 'react'
import { useLinkJwtAccount, usePrivy } from '@privy-io/react-auth'
import { useCanonicalAuth } from '@/providers/CanonicalAuthProvider'
import { hasValidLegacyIdentityCheckpoint } from '@/services/legacyIdentityContinuity'
import { CanonicalWalletApiError } from '@/services/canonicalWalletApi'
import {
  installWalletIdentityFetchObservability,
  observeWalletIdentityAutoResume,
  observeWalletIdentityState,
} from '@/services/walletIdentityObservability'
import {
  useCanonicalWalletIdentityLink as useCanonicalWalletIdentityLinkV1,
} from './useCanonicalWalletIdentityLink'

export type { CanonicalWalletIdentityLinkPhase } from './useCanonicalWalletIdentityLink'

export type PrivyRootCauseCategory =
  | 'ownership_conflict'
  | 'privy_configuration'
  | 'provider_propagation'
  | 'provider_transport'
  | 'canonical_session'
  | 'unknown'

type PrivyProviderDiagnosticCode =
  | 'PRIVY_CUSTOM_AUTH_NOT_ENABLED'
  | 'PRIVY_IDENTITY_OWNERSHIP_CONFLICT'
  | 'PRIVY_CUSTOM_AUTH_ISSUER_REJECTED'
  | 'PRIVY_CUSTOM_AUTH_AUDIENCE_REJECTED'
  | 'PRIVY_CUSTOM_AUTH_VERIFICATION_KEY_REJECTED'
  | 'PRIVY_CUSTOM_AUTH_ALGORITHM_REJECTED'
  | 'PRIVY_CUSTOM_AUTH_SUBJECT_REJECTED'
  | 'PRIVY_CUSTOM_AUTH_JWT_EXPIRED'
  | 'PRIVY_CUSTOM_AUTH_JWT_REJECTED'
  | 'PRIVY_CUSTOM_AUTH_PROVIDER_UNAVAILABLE'
  | 'PRIVY_CUSTOM_AUTH_PROVIDER_REJECTED'

function errorCode(error: unknown): string | null {
  return typeof error === 'object'
    && error !== null
    && 'code' in error
    && typeof error.code === 'string'
    ? error.code
    : null
}

function normalizedProviderSignal(state: unknown): string {
  if (!state || typeof state !== 'object') return ''
  const record = state as Record<string, unknown>
  return [record.error, record.errorCode, record.code, record.message]
    .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    .join(' | ')
    .toLowerCase()
}

/**
 * Converts Privy's SDK state into a bounded, privacy-safe machine code. Dynamic
 * provider messages are inspected only in-memory and are never emitted to Sentry.
 * This lets operators distinguish dashboard/JWT configuration faults from an
 * ownership collision without logging email, user id, wallet address or token.
 */
function providerFailureCode(state: unknown): PrivyProviderDiagnosticCode | null {
  if (!state || typeof state !== 'object') return null
  const record = state as Record<string, unknown>
  if (record.status === 'not-enabled') return 'PRIVY_CUSTOM_AUTH_NOT_ENABLED'
  if (record.status !== 'error' && record.status !== 'failed') return null

  const raw = normalizedProviderSignal(state)

  if (
    raw.includes('linked_to_another_user')
    || raw.includes('linked to another user')
    || raw.includes('already linked')
    || raw.includes('another user')
    || raw.includes('ownership conflict')
  ) {
    return 'PRIVY_IDENTITY_OWNERSHIP_CONFLICT'
  }
  if (raw.includes('issuer') || raw.includes(' iss ')) {
    return 'PRIVY_CUSTOM_AUTH_ISSUER_REJECTED'
  }
  if (raw.includes('audience') || raw.includes(' aud ')) {
    return 'PRIVY_CUSTOM_AUTH_AUDIENCE_REJECTED'
  }
  if (
    raw.includes('jwks')
    || raw.includes('verification key')
    || raw.includes('public key')
    || raw.includes('signing key')
    || raw.includes('unknown kid')
    || raw.includes('invalid kid')
  ) {
    return 'PRIVY_CUSTOM_AUTH_VERIFICATION_KEY_REJECTED'
  }
  if (
    raw.includes('algorithm')
    || raw.includes('unsupported alg')
    || raw.includes('invalid alg')
  ) {
    return 'PRIVY_CUSTOM_AUTH_ALGORITHM_REJECTED'
  }
  if (
    raw.includes('subject')
    || raw.includes('custom user id')
    || raw.includes('custom_user_id')
  ) {
    return 'PRIVY_CUSTOM_AUTH_SUBJECT_REJECTED'
  }
  if (raw.includes('expired') || raw.includes('expiration')) {
    return 'PRIVY_CUSTOM_AUTH_JWT_EXPIRED'
  }
  if (
    raw.includes('signature')
    || raw.includes('verify')
    || raw.includes('verification')
    || raw.includes('invalid jwt')
    || raw.includes('invalid token')
    || raw.includes('malformed jwt')
  ) {
    return 'PRIVY_CUSTOM_AUTH_JWT_REJECTED'
  }
  if (
    raw.includes('rate limit')
    || raw.includes('temporarily unavailable')
    || raw.includes('service unavailable')
    || raw.includes('network')
  ) {
    return 'PRIVY_CUSTOM_AUTH_PROVIDER_UNAVAILABLE'
  }

  return 'PRIVY_CUSTOM_AUTH_PROVIDER_REJECTED'
}

function refineIdentityFailure(
  baseCode: string | null,
  providerCode: PrivyProviderDiagnosticCode | null,
): string | null {
  if (
    providerCode === 'PRIVY_IDENTITY_OWNERSHIP_CONFLICT'
    || baseCode === 'LEGACY_PROVIDER_IDENTITY_MISMATCH'
  ) {
    return 'LEGACY_PROVIDER_IDENTITY_MISMATCH'
  }

  const customAuthBoundaryFailure =
    baseCode === 'PRIVY_CUSTOM_AUTH_LINK_FAILED'
    || baseCode === 'PRIVY_CUSTOM_AUTH_LINK_TIMEOUT'
    || baseCode === 'PRIVY_IDENTITY_RELATIONSHIP_PENDING'

  // A concrete SDK rejection refines only the custom-auth boundary. It must not
  // override unrelated canonical/session failures with stale provider state.
  if (providerCode && (!baseCode || customAuthBoundaryFailure)) return providerCode

  if (baseCode === 'PRIVY_CUSTOM_AUTH_LINK_FAILED') {
    return 'PRIVY_CUSTOM_AUTH_LINK_NOT_MATERIALIZED'
  }
  if (baseCode === 'PRIVY_IDENTITY_RELATIONSHIP_PENDING') {
    return 'PRIVY_CUSTOM_AUTH_RELATIONSHIP_NOT_SIGNED'
  }

  return baseCode
}

function rootCauseCategory(code: string | null): PrivyRootCauseCategory {
  if (!code) return 'unknown'
  if (
    code === 'LEGACY_PROVIDER_IDENTITY_MISMATCH'
    || code === 'PRIVY_IDENTITY_OWNERSHIP_CONFLICT'
  ) {
    return 'ownership_conflict'
  }
  if (
    code === 'PRIVY_CUSTOM_AUTH_NOT_ENABLED'
    || code === 'PRIVY_CUSTOM_AUTH_ISSUER_REJECTED'
    || code === 'PRIVY_CUSTOM_AUTH_AUDIENCE_REJECTED'
    || code === 'PRIVY_CUSTOM_AUTH_VERIFICATION_KEY_REJECTED'
    || code === 'PRIVY_CUSTOM_AUTH_ALGORITHM_REJECTED'
    || code === 'PRIVY_CUSTOM_AUTH_SUBJECT_REJECTED'
    || code === 'PRIVY_CUSTOM_AUTH_JWT_EXPIRED'
    || code === 'PRIVY_CUSTOM_AUTH_JWT_REJECTED'
  ) {
    return 'privy_configuration'
  }
  if (
    code === 'PRIVY_CUSTOM_AUTH_LINK_NOT_MATERIALIZED'
    || code === 'PRIVY_CUSTOM_AUTH_RELATIONSHIP_NOT_SIGNED'
    || code === 'PRIVY_IDENTITY_RELATIONSHIP_PENDING'
  ) {
    return 'provider_propagation'
  }
  if (
    code === 'PRIVY_CUSTOM_AUTH_LINK_TIMEOUT'
    || code === 'PRIVY_CUSTOM_AUTH_PROVIDER_UNAVAILABLE'
    || code === 'PRIVY_OWNERSHIP_PREFLIGHT_TIMEOUT'
    || code === 'PRIVY_OWNERSHIP_PREFLIGHT_UNAVAILABLE'
  ) {
    return 'provider_transport'
  }
  if (
    code === 'CANONICAL_SESSION_REQUIRED'
    || code === 'CANONICAL_SESSION_EXPIRED'
    || code === 'CANONICAL_SESSION_INVALID'
    || code === 'CANONICAL_SESSION_CHANGED'
  ) {
    return 'canonical_session'
  }
  return 'unknown'
}

/**
 * Resumable, fail-closed orchestration facade for legacy wallet convergence.
 *
 * V2 is also the diagnostic boundary: it preserves V1's trusted mutation flow
 * while promoting stable Privy SDK failures into privacy-safe root-cause codes.
 * No diagnostic path creates, replaces or reassigns a wallet.
 */
export function useCanonicalWalletIdentityLink() {
  const canonical = useCanonicalAuth()
  const { ready: privyReady, authenticated: privyAuthenticated } = usePrivy()
  const { state: jwtLinkState } = useLinkJwtAccount()
  const base = useCanonicalWalletIdentityLinkV1()
  const {
    error: baseError,
    featureEnabled,
    isPending,
    mutate,
    phase,
  } = base
  const autoResumeAttemptedRef = useRef<string | null>(null)
  const lastObservedStateRef = useRef<string | null>(null)

  const providerDiagnosticCode = useMemo(
    () => providerFailureCode(jwtLinkState),
    [jwtLinkState],
  )

  useEffect(() => {
    installWalletIdentityFetchObservability()
  }, [])

  useEffect(() => {
    const canonicalUserId = canonical.user?.id ?? null
    if (
      !featureEnabled
      || !canonical.isAuthenticated
      || !canonicalUserId
      || !privyReady
      || !privyAuthenticated
      || isPending
      || phase !== 'idle'
      || baseError
      || providerDiagnosticCode
    ) {
      return
    }

    if (autoResumeAttemptedRef.current === canonicalUserId) return

    let cancelled = false
    void hasValidLegacyIdentityCheckpoint(canonicalUserId).then((valid) => {
      if (cancelled || !valid) return

      autoResumeAttemptedRef.current = canonicalUserId
      observeWalletIdentityAutoResume()
      mutate('legacy_preserve')
    })

    return () => {
      cancelled = true
    }
  }, [
    baseError,
    canonical.isAuthenticated,
    canonical.user?.id,
    featureEnabled,
    isPending,
    mutate,
    phase,
    privyAuthenticated,
    privyReady,
    providerDiagnosticCode,
  ])

  const observedError = useMemo(() => {
    const refinedCode = refineIdentityFailure(errorCode(baseError), providerDiagnosticCode)
    if (!refinedCode) return null

    if (baseError instanceof CanonicalWalletApiError && refinedCode === baseError.code) {
      return baseError
    }

    const status = refinedCode === 'CANONICAL_SESSION_REQUIRED'
      || refinedCode === 'CANONICAL_SESSION_EXPIRED'
      || refinedCode === 'CANONICAL_SESSION_INVALID'
      ? 401
      : refinedCode === 'PRIVY_CUSTOM_AUTH_PROVIDER_UNAVAILABLE'
        ? 503
        : refinedCode === 'PRIVY_CUSTOM_AUTH_LINK_TIMEOUT'
          ? 504
          : 409

    return new CanonicalWalletApiError(refinedCode, status)
  }, [baseError, providerDiagnosticCode])

  const identityRootCauseCode = errorCode(observedError)
  const identityRootCauseCategory = rootCauseCategory(identityRootCauseCode)

  useEffect(() => {
    const providerStatus = typeof jwtLinkState.status === 'string'
      ? jwtLinkState.status
      : null
    const stateKey = [
      phase,
      isPending ? 'pending' : 'settled',
      privyReady ? 'privy-ready' : 'privy-not-ready',
      privyAuthenticated ? 'privy-authenticated' : 'privy-not-authenticated',
      providerStatus ?? 'provider-unknown',
      identityRootCauseCode ?? 'no-error',
    ].join('|')

    if (lastObservedStateRef.current === stateKey) return
    lastObservedStateRef.current = stateKey

    observeWalletIdentityState({
      phase,
      isPending,
      privyReady,
      privyAuthenticated,
      providerStatus,
      errorCode: identityRootCauseCode,
    })
  }, [
    identityRootCauseCode,
    isPending,
    jwtLinkState.status,
    phase,
    privyAuthenticated,
    privyReady,
  ])

  return {
    ...base,
    error: observedError,
    providerJwtLinkStatus: jwtLinkState.status,
    providerDiagnosticCode,
    identityRootCauseCode,
    identityRootCauseCategory,
  }
}
