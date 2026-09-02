import { useMemo } from 'react'
import { useLinkJwtAccount } from '@privy-io/react-auth'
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
 * Fail-closed diagnostic facade for canonical wallet identity linking.
 *
 * The previous V2 implementation automatically re-entered `legacy_preserve`
 * after an OTP-triggered React remount. That recovery was safe with respect to
 * wallet authority, but it could repeatedly revisit an unresolved Privy account
 * ownership conflict and produce a user-visible loop.
 *
 * This facade deliberately performs NO automatic mutation. A historical Privy
 * login or custom-auth failure must settle into a terminal, observable state.
 * The only path that may mutate identity is the explicit user-initiated V1
 * ceremony, and server-side CTG One verification remains the authority boundary.
 */
export function useCanonicalWalletIdentityLink() {
  const { state: jwtLinkState } = useLinkJwtAccount()
  const base = useCanonicalWalletIdentityLinkV1()

  const observedError = useMemo(() => {
    const providerCode = providerFailureCode(jwtLinkState)
    const baseCode = errorCode(base.error)

    if (providerCode === 'PRIVY_CUSTOM_AUTH_NOT_ENABLED') {
      return new CanonicalWalletApiError(providerCode, 503)
    }

    if (providerCode === 'PRIVY_IDENTITY_OWNERSHIP_CONFLICT') {
      return new CanonicalWalletApiError(providerCode, 409)
    }

    if (
      providerCode
      && (
        baseCode === 'PRIVY_CUSTOM_AUTH_LINK_FAILED'
        || baseCode === 'PRIVY_CUSTOM_AUTH_LINK_TIMEOUT'
        || baseCode === 'PRIVY_IDENTITY_RELATIONSHIP_PENDING'
        || baseCode === 'PRIVY_IDENTITY_REFRESH_FAILED'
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
