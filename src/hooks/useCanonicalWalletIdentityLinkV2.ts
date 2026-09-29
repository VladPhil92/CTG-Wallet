import { useEffect, useMemo, useRef } from 'react'
import { useLinkJwtAccount, usePrivy } from '@privy-io/react-auth'
import { useCanonicalAuth } from '@/providers/CanonicalAuthProvider'
import { hasValidLegacyIdentityCheckpoint } from '@/services/legacyIdentityContinuity'
import { CanonicalWalletApiError } from '@/services/canonicalWalletApi'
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
 * If the Privy modal authenticates successfully but React/Privy remounts before
 * the original mutation receives `onComplete`, the privacy-safe checkpoint from
 * the explicit ceremony survives in sessionStorage. Once Privy restores that
 * existing authenticated session, this facade resumes `legacy_preserve` exactly
 * once per mounted canonical user. The base hook then verifies the historical
 * embedded wallet and CTG One provider ownership before any custom-auth link.
 *
 * Provider ownership conflicts remain terminal and are never auto-retried.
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

  const providerDiagnosticCode = useMemo(
    () => providerFailureCode(jwtLinkState),
    [jwtLinkState],
  )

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

      // Mark before mutating. A provider/server conflict settles into baseError
      // and providerDiagnosticCode, so this mounted tree cannot create a loop.
      autoResumeAttemptedRef.current = canonicalUserId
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

    // Provider-side custom-auth errors are not retryable from the browser.
    // Collapse them into the existing operator-review gate so the UI cannot
    // offer another OTP/relink action. Keep the sanitized provider code as a
    // separate diagnostic field for observability and future server reconciliation.
    if (providerDiagnosticCode) {
      return new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
    }

    if (
      baseCode === 'PRIVY_CUSTOM_AUTH_LINK_FAILED'
      || baseCode === 'PRIVY_CUSTOM_AUTH_LINK_TIMEOUT'
      || baseCode === 'PRIVY_IDENTITY_RELATIONSHIP_PENDING'
      || baseCode === 'PRIVY_IDENTITY_REFRESH_FAILED'
    ) {
      return new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
    }

    return baseError
  }, [baseError, providerDiagnosticCode])

  return {
    ...base,
    error: observedError,
    providerJwtLinkStatus: jwtLinkState.status,
    providerDiagnosticCode,
  }
}
