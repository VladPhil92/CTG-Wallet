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

function errorCode(error: unknown): string | null {
  return typeof error === 'object'
    && error !== null
    && 'code' in error
    && typeof error.code === 'string'
    ? error.code
    : null
}

function providerFailureCode(state: unknown): string | null {
  if (!state || typeof state !== 'object') return null
  const record = state as Record<string, unknown>
  if (record.status === 'not-enabled') return 'PRIVY_CUSTOM_AUTH_NOT_ENABLED'
  if (record.status !== 'error') return null

  const raw = [record.error, record.errorCode, record.code, record.message]
    .find((value): value is string => typeof value === 'string' && value.trim().length > 0)
    ?.toLowerCase() ?? ''

  if (
    raw.includes('linked_to_another_user')
    || raw.includes('linked to another user')
    || raw.includes('already linked')
    || raw.includes('another user')
    || raw.includes('conflict')
  ) {
    return 'PRIVY_IDENTITY_OWNERSHIP_CONFLICT'
  }
  if (raw.includes('audience') || raw.includes('aud')) {
    return 'PRIVY_CUSTOM_AUTH_AUDIENCE_REJECTED'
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
  ) {
    return 'PRIVY_CUSTOM_AUTH_JWT_REJECTED'
  }

  return 'PRIVY_CUSTOM_AUTH_PROVIDER_REJECTED'
}

/**
 * Resumable, fail-closed orchestration facade for legacy wallet convergence.
 *
 * Provider ownership conflict is the only provider-side diagnostic promoted to
 * the terminal operator-review gate. Timeout, refresh and propagation failures
 * remain resumable so a valid continuity checkpoint can continue the existing
 * authenticated Privy ceremony without asking for another OTP.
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
    const baseCode = errorCode(baseError)

    if (
      providerDiagnosticCode === 'PRIVY_IDENTITY_OWNERSHIP_CONFLICT'
      || baseCode === 'LEGACY_PROVIDER_IDENTITY_MISMATCH'
    ) {
      return new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
    }

    // Preserve the base hook's resumable convergence codes. The gate already
    // presents these as “Reanudar sin reiniciar el OTP”.
    if (baseError) return baseError

    if (providerDiagnosticCode) {
      return new CanonicalWalletApiError(providerDiagnosticCode, 409)
    }

    return null
  }, [baseError, providerDiagnosticCode])

  useEffect(() => {
    const observedErrorCode = errorCode(observedError)
    const providerStatus = typeof jwtLinkState.status === 'string'
      ? jwtLinkState.status
      : null
    const stateKey = [
      phase,
      isPending ? 'pending' : 'settled',
      privyReady ? 'privy-ready' : 'privy-not-ready',
      privyAuthenticated ? 'privy-authenticated' : 'privy-not-authenticated',
      providerStatus ?? 'provider-unknown',
      observedErrorCode ?? 'no-error',
    ].join('|')

    if (lastObservedStateRef.current === stateKey) return
    lastObservedStateRef.current = stateKey

    observeWalletIdentityState({
      phase,
      isPending,
      privyReady,
      privyAuthenticated,
      providerStatus,
      errorCode: observedErrorCode,
    })
  }, [
    isPending,
    jwtLinkState.status,
    observedError,
    phase,
    privyAuthenticated,
    privyReady,
  ])

  return {
    ...base,
    error: observedError,
    providerJwtLinkStatus: jwtLinkState.status,
    providerDiagnosticCode,
  }
}
