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
  if (raw.includes('already linked') || raw.includes('another user') || raw.includes('conflict')) {
    return 'PRIVY_CUSTOM_AUTH_ACCOUNT_CONFLICT'
  }

  return 'PRIVY_CUSTOM_AUTH_PROVIDER_REJECTED'
}

/**
 * Resumable orchestration facade for the legacy-preservation ceremony.
 *
 * Privy's OTP flow may remount the React tree. The V1 hook deliberately stores
 * only privacy-safe continuity evidence in sessionStorage, but an in-memory
 * mutation cannot survive that remount. This facade turns the existing bounded
 * checkpoint into a one-shot resume trigger once Privy restores the historical
 * authenticated session. Authority still comes exclusively from the signed
 * Privy identity token and CTG One server verification.
 */
export function useCanonicalWalletIdentityLink() {
  const canonical = useCanonicalAuth()
  const { ready: privyReady, authenticated: privyAuthenticated } = usePrivy()
  const { state: jwtLinkState } = useLinkJwtAccount()
  const base = useCanonicalWalletIdentityLinkV1()
  const {
    featureEnabled,
    isPending,
    mutate,
    phase,
  } = base
  const autoResumeAttemptedRef = useRef<string | null>(null)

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
    ) {
      return
    }

    if (autoResumeAttemptedRef.current === canonicalUserId) return

    let cancelled = false
    void hasValidLegacyIdentityCheckpoint(canonicalUserId).then((valid) => {
      if (cancelled || !valid) return

      // Mark before mutating so a failed attempt never creates an automatic loop.
      // The user can still explicitly press Reanudar after inspecting the error.
      autoResumeAttemptedRef.current = canonicalUserId
      mutate('legacy_preserve')
    })

    return () => {
      cancelled = true
    }
  }, [
    canonical.isAuthenticated,
    canonical.user?.id,
    featureEnabled,
    isPending,
    mutate,
    phase,
    privyAuthenticated,
    privyReady,
  ])

  const observedError = useMemo(() => {
    const providerCode = providerFailureCode(jwtLinkState)
    const baseCode = errorCode(base.error)

    if (providerCode === 'PRIVY_CUSTOM_AUTH_NOT_ENABLED') {
      return new CanonicalWalletApiError(providerCode, 503)
    }

    if (
      providerCode
      && (
        baseCode === 'PRIVY_CUSTOM_AUTH_LINK_FAILED'
        || baseCode === 'PRIVY_CUSTOM_AUTH_LINK_TIMEOUT'
        || baseCode === 'PRIVY_IDENTITY_RELATIONSHIP_PENDING'
      )
    ) {
      return new CanonicalWalletApiError(providerCode, 409)
    }

    return base.error
  }, [base.error, jwtLinkState])

  return {
    ...base,
    error: observedError,
    providerJwtLinkStatus: jwtLinkState.status,
  }
}
