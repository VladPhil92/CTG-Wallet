import * as Sentry from '@sentry/react'

import { getCtgOneBaseUrl } from '@/config/ctgOne'

export type WalletObservedStage =
  | 'intent_create'
  | 'provider_preflight'
  | 'authorize'
  | 'execution_revalidation'
  | 'client_provenance'
  | 'broadcast'
  | 'submit'
  | 'reconcile'
  | 'evidence'

const SAFE_ERROR_CODE_RE = /^[A-Z][A-Z0-9_:-]{2,95}$/
let fetchObservabilityInstalled = false

function nowMs(): number {
  return typeof globalThis.performance?.now === 'function'
    ? globalThis.performance.now()
    : Date.now()
}

function safeErrorCode(error: unknown, fallback: string): string {
  const candidate = error instanceof Error ? error.message.trim() : ''
  return SAFE_ERROR_CODE_RE.test(candidate) ? candidate : fallback
}

function recordBreadcrumb(
  stage: WalletObservedStage,
  outcome: 'started' | 'succeeded' | 'failed',
  durationMs?: number,
  statusCode?: number,
  errorCode?: string,
): void {
  Sentry.addBreadcrumb({
    category: 'ctg.wallet.lifecycle',
    message: `${stage}:${outcome}`,
    level: outcome === 'failed' ? 'error' : 'info',
    data: {
      stage,
      outcome,
      ...(durationMs === undefined ? {} : { durationMs: Math.max(0, Math.round(durationMs)) }),
      ...(statusCode === undefined ? {} : { statusCode }),
      ...(errorCode ? { errorCode } : {}),
    },
  })
}

function captureSafeFailure(
  stage: WalletObservedStage,
  errorCode: string,
  statusCode?: number,
): void {
  Sentry.withScope((scope) => {
    scope.setTag('ctg.wallet.operation', 'crypto_send')
    scope.setTag('ctg.wallet.stage', stage)
    scope.setTag('ctg.wallet.error_code', errorCode)
    if (statusCode !== undefined) scope.setTag('ctg.wallet.http_status', String(statusCode))
    Sentry.captureMessage('CTG Wallet lifecycle failure', 'error')
  })
}

function classifyWalletRequest(url: URL, method: string): WalletObservedStage | null {
  const normalizedMethod = method.toUpperCase()

  if (normalizedMethod === 'POST' && url.pathname === '/api/wallet/intents') return 'intent_create'
  if (normalizedMethod === 'POST' && url.pathname === '/api/wallet/canary/preflight') return 'provider_preflight'

  const match = url.pathname.match(/^\/api\/wallet\/intents\/[^/]+\/(authorize|canary-client|submit|reconcile|evidence)$/)
  if (!match) return null

  switch (match[1]) {
    case 'authorize':
      return url.searchParams.get('execution') === 'canary' ? 'execution_revalidation' : 'authorize'
    case 'canary-client':
      return 'client_provenance'
    case 'submit':
      return normalizedMethod === 'POST' ? 'submit' : null
    case 'reconcile':
      return normalizedMethod === 'POST' ? 'reconcile' : null
    case 'evidence':
      return normalizedMethod === 'GET' ? 'evidence' : null
    default:
      return null
  }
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
 * Adds privacy-safe timing and failure telemetry around the reviewed CTG One
 * wallet HTTP boundaries. It never reads request/response bodies or headers and
 * never records dynamic URL segments, user identifiers, financial values or
 * blockchain references.
 */
export function installWalletFetchObservability(): void {
  if (fetchObservabilityInstalled || typeof globalThis.fetch !== 'function') return

  const canonicalOrigin = new URL(getCtgOneBaseUrl()).origin
  const originalFetch = globalThis.fetch.bind(globalThis)

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = requestUrl(input)
    const method = requestMethod(input, init)
    const stage = url?.origin === canonicalOrigin ? classifyWalletRequest(url, method) : null

    if (!stage) return originalFetch(input, init)

    const startedAt = nowMs()
    recordBreadcrumb(stage, 'started')

    return Sentry.startSpan(
      {
        name: `ctg.wallet.${stage}`,
        op: 'ctg.wallet.lifecycle',
        attributes: {
          'ctg.wallet.stage': stage,
          'http.request.method': method.toUpperCase(),
        },
      },
      async (span) => {
        try {
          const response = await originalFetch(input, init)
          const durationMs = nowMs() - startedAt
          span.setAttribute('http.response.status_code', response.status)
          span.setAttribute('ctg.wallet.outcome', response.ok ? 'succeeded' : 'failed')

          if (response.ok) {
            recordBreadcrumb(stage, 'succeeded', durationMs, response.status)
          } else {
            const errorCode = response.status >= 500 ? 'WALLET_UPSTREAM_SERVER_ERROR' : 'WALLET_REQUEST_REJECTED'
            recordBreadcrumb(stage, 'failed', durationMs, response.status, errorCode)
            if (response.status >= 500) captureSafeFailure(stage, errorCode, response.status)
          }

          return response
        } catch (error) {
          const durationMs = nowMs() - startedAt
          const errorCode = safeErrorCode(error, 'WALLET_NETWORK_REQUEST_FAILED')
          span.setAttribute('ctg.wallet.outcome', 'failed')
          span.setAttribute('ctg.wallet.error_code', errorCode)
          recordBreadcrumb(stage, 'failed', durationMs, undefined, errorCode)
          captureSafeFailure(stage, errorCode)
          throw error
        }
      },
    )
  }) as typeof globalThis.fetch

  fetchObservabilityInstalled = true
}

/**
 * Observes a local lifecycle boundary (currently the reviewed Polygon broadcast)
 * without serializing any function arguments or return values.
 */
export async function observeWalletLocalStage<T>(
  stage: WalletObservedStage,
  operation: () => Promise<T>,
  fallbackErrorCode: string,
): Promise<T> {
  const startedAt = nowMs()
  recordBreadcrumb(stage, 'started')

  return Sentry.startSpan(
    {
      name: `ctg.wallet.${stage}`,
      op: 'ctg.wallet.lifecycle',
      attributes: { 'ctg.wallet.stage': stage },
    },
    async (span) => {
      try {
        const result = await operation()
        const durationMs = nowMs() - startedAt
        span.setAttribute('ctg.wallet.outcome', 'succeeded')
        recordBreadcrumb(stage, 'succeeded', durationMs)
        return result
      } catch (error) {
        const durationMs = nowMs() - startedAt
        const errorCode = safeErrorCode(error, fallbackErrorCode)
        span.setAttribute('ctg.wallet.outcome', 'failed')
        span.setAttribute('ctg.wallet.error_code', errorCode)
        recordBreadcrumb(stage, 'failed', durationMs, undefined, errorCode)
        captureSafeFailure(stage, errorCode)
        throw error
      }
    },
  )
}
