import * as Sentry from '@sentry/react'

import { getCtgOneBaseUrl } from '@/config/ctgOne'

export type WalletIdentityObservedPhase =
  | 'idle'
  | 'authenticating_privy'
  | 'linking_custom_auth'
  | 'refreshing_privy_identity'
  | 'persisting_canonical_identity'
  | 'verifying_canonical_identity'
  | 'refreshing_canonical_read_model'
  | 'complete'

export type WalletIdentityObservedHttpStage =
  | 'provider_ownership'
  | 'identity_link'
  | 'legacy_bootstrap'
  | 'overview_refresh'

type WalletIdentityStateSnapshot = {
  phase: WalletIdentityObservedPhase
  isPending: boolean
  privyReady: boolean
  privyAuthenticated: boolean
  providerStatus?: string | null
  errorCode?: string | null
}

const SAFE_ERROR_CODE_RE = /^[A-Z][A-Z0-9_:-]{2,95}$/
const SAFE_PROVIDER_STATUS_RE = /^[a-z][a-z0-9_-]{0,47}$/i
let identityFetchObservabilityInstalled = false

function nowMs(): number {
  return typeof globalThis.performance?.now === 'function'
    ? globalThis.performance.now()
    : Date.now()
}

function safeErrorCode(value: string | null | undefined): string | undefined {
  const candidate = value?.trim() ?? ''
  return SAFE_ERROR_CODE_RE.test(candidate) ? candidate : undefined
}

function safeProviderStatus(value: string | null | undefined): string | undefined {
  const candidate = value?.trim() ?? ''
  return SAFE_PROVIDER_STATUS_RE.test(candidate) ? candidate : undefined
}

function captureIdentityFailure(
  stage: WalletIdentityObservedPhase | WalletIdentityObservedHttpStage,
  errorCode: string,
  statusCode?: number,
): void {
  Sentry.withScope((scope) => {
    scope.setTag('ctg.wallet.operation', 'identity_convergence')
    scope.setTag('ctg.wallet.identity_stage', stage)
    scope.setTag('ctg.wallet.error_code', errorCode)
    if (statusCode !== undefined) scope.setTag('ctg.wallet.http_status', String(statusCode))
    Sentry.captureMessage(
      'CTG Wallet identity convergence failure',
      statusCode !== undefined && statusCode >= 500 ? 'error' : 'warning',
    )
  })
}

/**
 * Records only coarse identity state: phase, provider readiness/authentication,
 * pending state, sanitized provider status and sanitized error code. It never
 * records canonical/Privy user ids, email, wallet addresses, OTP values, JWTs,
 * access tokens, identity tokens or linked-account payloads.
 */
export function observeWalletIdentityState(snapshot: WalletIdentityStateSnapshot): void {
  const providerStatus = safeProviderStatus(snapshot.providerStatus)
  const errorCode = safeErrorCode(snapshot.errorCode)

  Sentry.addBreadcrumb({
    category: 'ctg.wallet.identity',
    message: errorCode ? `${snapshot.phase}:failed` : `${snapshot.phase}:state`,
    level: errorCode ? 'warning' : 'info',
    data: {
      phase: snapshot.phase,
      isPending: snapshot.isPending,
      privyReady: snapshot.privyReady,
      privyAuthenticated: snapshot.privyAuthenticated,
      ...(providerStatus ? { providerStatus } : {}),
      ...(errorCode ? { errorCode } : {}),
    },
  })

  if (errorCode) captureIdentityFailure(snapshot.phase, errorCode)
}

export function observeWalletIdentityAutoResume(): void {
  Sentry.addBreadcrumb({
    category: 'ctg.wallet.identity',
    message: 'checkpoint:auto_resume',
    level: 'info',
    data: { checkpoint: 'valid', action: 'resume_existing_ceremony' },
  })
}

function classifyIdentityRequest(url: URL, method: string): WalletIdentityObservedHttpStage | null {
  const normalizedMethod = method.toUpperCase()

  if (
    normalizedMethod === 'POST'
    && url.pathname === '/api/wallet/identity/provider-ownership'
  ) {
    return 'provider_ownership'
  }
  if (
    normalizedMethod === 'POST'
    && url.pathname === '/api/wallet/identity/link'
  ) {
    return 'identity_link'
  }
  if (
    normalizedMethod === 'POST'
    && url.pathname === '/api/wallet/identity/legacy-bootstrap'
  ) {
    return 'legacy_bootstrap'
  }
  if (
    normalizedMethod === 'GET'
    && url.pathname === '/api/wallet/overview'
  ) {
    return 'overview_refresh'
  }

  return null
}

function requestMethod(input: RequestInfo | URL, init?: RequestInit): string {
  if (typeof init?.method === 'string' && init.method) return init.method
  return input instanceof Request ? input.method : 'GET'
}

function requestUrl(input: RequestInfo | URL): URL | null {
  const raw = input instanceof Request
    ? input.url
    : input instanceof URL
      ? input.toString()
      : input

  try {
    return new URL(raw, globalThis.location?.origin ?? getCtgOneBaseUrl())
  } catch {
    return null
  }
}

/**
 * Adds metadata-only telemetry around the decisive CTG One identity HTTP
 * boundaries. Request/response bodies and headers are never read, and no dynamic
 * identifier is emitted. This wrapper composes with the existing wallet lifecycle
 * fetch observer and is installed only once per runtime.
 */
export function installWalletIdentityFetchObservability(): void {
  if (identityFetchObservabilityInstalled || typeof globalThis.fetch !== 'function') return

  const canonicalOrigin = new URL(getCtgOneBaseUrl()).origin
  const originalFetch = globalThis.fetch.bind(globalThis)

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = requestUrl(input)
    const method = requestMethod(input, init)
    const stage = url?.origin === canonicalOrigin
      ? classifyIdentityRequest(url, method)
      : null

    if (!stage) return originalFetch(input, init)

    const startedAt = nowMs()
    Sentry.addBreadcrumb({
      category: 'ctg.wallet.identity.http',
      message: `${stage}:started`,
      level: 'info',
      data: { stage, method: method.toUpperCase() },
    })

    return Sentry.startSpan(
      {
        name: `ctg.wallet.identity.${stage}`,
        op: 'ctg.wallet.identity',
        attributes: {
          'ctg.wallet.operation': 'identity_convergence',
          'ctg.wallet.identity_stage': stage,
          'http.request.method': method.toUpperCase(),
        },
      },
      async (span) => {
        try {
          const response = await originalFetch(input, init)
          const durationMs = Math.max(0, Math.round(nowMs() - startedAt))
          span.setAttribute('http.response.status_code', response.status)
          span.setAttribute('ctg.wallet.outcome', response.ok ? 'succeeded' : 'failed')

          const errorCode = response.ok
            ? undefined
            : response.status >= 500
              ? 'IDENTITY_UPSTREAM_SERVER_ERROR'
              : 'IDENTITY_REQUEST_REJECTED'

          Sentry.addBreadcrumb({
            category: 'ctg.wallet.identity.http',
            message: `${stage}:${response.ok ? 'succeeded' : 'failed'}`,
            level: response.ok ? 'info' : 'warning',
            data: {
              stage,
              method: method.toUpperCase(),
              statusCode: response.status,
              durationMs,
              ...(errorCode ? { errorCode } : {}),
            },
          })

          if (errorCode) captureIdentityFailure(stage, errorCode, response.status)
          return response
        } catch (error) {
          const durationMs = Math.max(0, Math.round(nowMs() - startedAt))
          const errorCode = error instanceof Error && SAFE_ERROR_CODE_RE.test(error.message.trim())
            ? error.message.trim()
            : 'IDENTITY_NETWORK_REQUEST_FAILED'

          span.setAttribute('ctg.wallet.outcome', 'failed')
          span.setAttribute('ctg.wallet.error_code', errorCode)
          Sentry.addBreadcrumb({
            category: 'ctg.wallet.identity.http',
            message: `${stage}:failed`,
            level: 'error',
            data: { stage, method: method.toUpperCase(), durationMs, errorCode },
          })
          captureIdentityFailure(stage, errorCode)
          throw error
        }
      },
    )
  }) as typeof globalThis.fetch

  identityFetchObservabilityInstalled = true
}
