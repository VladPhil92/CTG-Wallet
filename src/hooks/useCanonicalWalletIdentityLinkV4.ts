import { useMemo } from 'react'
import { CanonicalWalletApiError } from '@/services/canonicalWalletApi'
import {
  useCanonicalWalletIdentityLink as useCanonicalWalletIdentityLinkV3,
} from './useCanonicalWalletIdentityLinkV3'
import type { PrivyRootCauseCategory } from './useCanonicalWalletIdentityLinkV2'

export type { CanonicalWalletIdentityLinkPhase } from './useCanonicalWalletIdentityLink'
export type { PrivyRootCauseCategory } from './useCanonicalWalletIdentityLinkV2'

export type IdentityRetryPolicy =
  | 'safe_resume'
  | 'operator_review'
  | 'reauthenticate'
  | 'hold'

const CUSTOM_AUTH_BOUNDARY_CODES = new Set([
  'PRIVY_CUSTOM_AUTH_LINK_FAILED',
  'PRIVY_CUSTOM_AUTH_LINK_TIMEOUT',
  'PRIVY_CUSTOM_AUTH_LINK_NOT_MATERIALIZED',
  'PRIVY_CUSTOM_AUTH_RELATIONSHIP_NOT_SIGNED',
  'PRIVY_IDENTITY_RELATIONSHIP_PENDING',
])

function errorCode(error: unknown): string | null {
  return typeof error === 'object'
    && error !== null
    && 'code' in error
    && typeof error.code === 'string'
    ? error.code
    : null
}

function resolveRuntimeRootCauseCode(
  baseCode: string | null,
  providerCode: string | null | undefined,
): string | null {
  if (baseCode === 'LEGACY_PROVIDER_IDENTITY_MISMATCH') {
    return 'LEGACY_PROVIDER_IDENTITY_MISMATCH'
  }

  const customAuthBoundaryFailure = Boolean(
    baseCode && CUSTOM_AUTH_BOUNDARY_CODES.has(baseCode),
  )

  if (
    providerCode === 'PRIVY_IDENTITY_OWNERSHIP_CONFLICT'
    && (!baseCode || customAuthBoundaryFailure)
  ) {
    return 'LEGACY_PROVIDER_IDENTITY_MISMATCH'
  }

  // Provider diagnostics may refine only the active custom-auth boundary. A
  // stale Privy SDK error must never overwrite an unrelated CTG One/session
  // failure surfaced by the V3 recovery path.
  if (providerCode && (!baseCode || customAuthBoundaryFailure)) {
    return providerCode
  }

  if (baseCode === 'PRIVY_CUSTOM_AUTH_LINK_FAILED') {
    return 'PRIVY_CUSTOM_AUTH_LINK_NOT_MATERIALIZED'
  }
  if (baseCode === 'PRIVY_IDENTITY_RELATIONSHIP_PENDING') {
    return 'PRIVY_CUSTOM_AUTH_RELATIONSHIP_NOT_SIGNED'
  }

  return baseCode
}

function classifyRootCauseCategory(code: string | null): PrivyRootCauseCategory {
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
    || code === 'PRIVY_CUSTOM_AUTH_PROVIDER_REJECTED'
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
    || code === 'PRIVY_IDENTITY_REFRESH_FAILED'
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

function retryPolicyFor(
  category: PrivyRootCauseCategory,
  code: string | null,
): IdentityRetryPolicy {
  if (!code) return 'safe_resume'
  if (category === 'provider_propagation' || category === 'provider_transport') {
    return 'safe_resume'
  }
  if (category === 'canonical_session') return 'reauthenticate'
  if (category === 'ownership_conflict' || category === 'privy_configuration') {
    return 'operator_review'
  }
  return 'hold'
}

function statusForCode(code: string): number {
  if (
    code === 'CANONICAL_SESSION_REQUIRED'
    || code === 'CANONICAL_SESSION_EXPIRED'
    || code === 'CANONICAL_SESSION_INVALID'
  ) {
    return 401
  }
  if (code === 'PRIVY_CUSTOM_AUTH_PROVIDER_UNAVAILABLE') return 503
  if (code === 'PRIVY_CUSTOM_AUTH_LINK_TIMEOUT') return 504
  return 409
}

/**
 * Runtime parity facade.
 *
 * V3 owns the authenticated-snapshot recovery mutation while V2 owns provider
 * diagnostics. V4 deliberately combines both so the error shown by the active
 * production path, its root-cause classification and its retry policy can never
 * drift apart. No dynamic identity material is logged or returned here.
 */
export function useCanonicalWalletIdentityLink() {
  const base = useCanonicalWalletIdentityLinkV3()
  const effectiveErrorCode = errorCode(base.error)

  const identityRootCauseCode = useMemo(
    () => resolveRuntimeRootCauseCode(
      effectiveErrorCode,
      base.providerDiagnosticCode,
    ),
    [base.providerDiagnosticCode, effectiveErrorCode],
  )
  const identityRootCauseCategory = classifyRootCauseCategory(identityRootCauseCode)
  const identityRetryPolicy = retryPolicyFor(
    identityRootCauseCategory,
    identityRootCauseCode,
  )

  const normalizedError = useMemo(() => {
    if (!identityRootCauseCode) return null
    if (
      base.error instanceof CanonicalWalletApiError
      && base.error.code === identityRootCauseCode
    ) {
      return base.error
    }
    return new CanonicalWalletApiError(
      identityRootCauseCode,
      statusForCode(identityRootCauseCode),
    )
  }, [base.error, identityRootCauseCode])

  return {
    ...base,
    error: normalizedError,
    identityRootCauseCode,
    identityRootCauseCategory,
    identityRetryPolicy,
  }
}
