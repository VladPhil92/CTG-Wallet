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

type WalletObservedRequest = {
  stage: WalletObservedStage
  intentId?: string
}

/** Default trace sampling for everything that is not a money-movement lifecycle span. */
export const WALLET_DEFAULT_TRACES_SAMPLE_RATE = 0.2

/**
 * Trace sampler for Sentry.
 *
 * Send lifecycle spans (`ctg.wallet.<stage>`) are rare, metadata-only and the
 * evidence needed to diagnose a controlled canary, so they are always kept: at
 * the default 20 % rate four out of five `broadcast`/`submit` records would be
 * lost exactly when there are only a handful of transactions.
 *
 * Identity spans (`ctg.wallet.identity.*`) include the frequently refreshed
 * overview read, so they stay on the default rate to bound volume. A sampled
 * parent decision is always inherited so traces are never partially recorded.
 */
export function walletTracesSampler(context: { name?: string; parentSampled?: boolean }): number {
  if (typeof context.parentSampled === 'boolean') return context.parentSampled ? 1 : 0
  const name = context.name ?? ''
  if (name.startsWith('ctg.wallet.') && !name.startsWith('ctg.wallet.identity.')) return 1
  return WALLET_DEFAULT_TRACES_SAMPLE_RATE
}

const SAFE_ERROR_CODE_RE = /^[A-Z][A-Z0-9_:-]{2,95}$/
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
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

/**
 * Cross-runtime operational correlation key shared with CTG One. The raw UUID
 * remains local to the call stack and is never attached to telemetry.
 */
export async function walletIntentFingerprint(intentId: string): Promise<string | undefined> {
  const normalized = intentId.trim().toLowerCase()
  if (!UUID_RE.test(normalized) || !globalThis.crypto?.subtle) return undefined

  try {
    const bytes = new TextEncoder().encode(normalized)
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes)
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 16)
  } catch {
    return undefined
  }
}

function recordBreadcrumb(
  stage: WalletObservedStage,
  outcome: 'started' | 'succeeded' | 'failed',
  durationMs?: number,
  statusCode?: number,
  errorCode?: string,
  intentFingerprint?: string,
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
      ...(intentFingerprint ? { intentFingerprint } : {}),
    },
  })
}

function captureSafeFailure(
  stage: WalletObservedStage,
  errorCode: string,
  statusCode?: number,
  intentFingerprint?: string,
): void {
  Sentry.withScope((scope) => {
    scope.setTag('ctg.wallet.operation', 'crypto_send')
    scope.setTag('ctg.wallet.stage', stage)
    scope.setTag('ctg.wallet.error_code', errorCode)
    if (statusCode !== undefined) scope.setTag('ctg.wallet.http_status', String(statusCode))
    if (intentFingerprint) scope.setTag('ctg.wallet.intent_fingerprint', intentFingerprint)
    Sentry.captureMessage('CTG Wallet lifecycle failure', 'error')
  })
}

function classifyWalletRequest(url: URL, method: string): WalletObservedRequest | null {
  const normalizedMethod = method.toUpperCase()

  if (normalizedMethod === 'POST' && url.pathname === '/api/wallet/intents') {
    return { stage: 'intent_create' }
  }
  if (normalizedMethod === 'POST' && url.pathname === '/api/wallet/canary/preflight') {
    return { stage: 'provider_preflight' }
  }

  const match = url.pathname.match(
    /^\/api\/wallet\/intents\/([^/]+)\/(authorize|canary-client|submit|reconcile|evidence)$/,
  )
  const intentId = match?.[1]
  const action = match?.[2]
  if (!intentId || !action || !UUID_RE.test(intentId)) return null

  switch (action) {
    case 'authorize':
      return {
        stage: url.searchParams.get('execution') === 'canary'
          ? 'execution_revalidation'
          : 'authorize',
        intentId,
      }
    case 'canary-client':
      return { stage: 'client_provenance', intentId }
    case 'submit':
      return normalizedMethod === 'POST' ? { stage: 'submit', intentId } : null
    case 'reconcile':
      return normalizedMethod === 'POST' ? { stage: 'reconcile', intentId } : null
    case 'evidence':
      return normalizedMethod === 'GET' ? { stage: 'evidence', intentId } : null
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
 * never records raw dynamic URL segments, user identifiers, financial values or
 * blockchain references. Dynamic intent routes expose only the shared SHA-256
 * 16-character operational fingerprint.
 */
export function installWalletFetchObservability(): void {
  if (fetchObservabilityInstalled || typeof globalThis.fetch !== 'function') return

  const canonicalOrigin = new URL(getCtgOneBaseUrl()).origin
  const originalFetch = globalThis.fetch.bind(globalThis)

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = requestUrl(input)
    const method = requestMethod(input, init)
    const observed = url?.origin === canonicalOrigin ? classifyWalletRequest(url, method) : null

    if (!observed) return originalFetch(input, init)

    const intentFingerprint = observed.intentId
      ? await walletIntentFingerprint(observed.intentId)
      : undefined
    const startedAt = nowMs()
    recordBreadcrumb(observed.stage, 'started', undefined, undefined, undefined, intentFingerprint)

    return Sentry.startSpan(
      {
        name: `ctg.wallet.${observed.stage}`,
        op: 'ctg.wallet.lifecycle',
        attributes: {
          'ctg.wallet.stage': observed.stage,
          'http.request.method': method.toUpperCase(),
          ...(intentFingerprint ? { 'ctg.wallet.intent_fingerprint': intentFingerprint } : {}),
        },
      },
      async (span) => {
        try {
          const response = await originalFetch(input, init)
          const durationMs = nowMs() - startedAt
          span.setAttribute('http.response.status_code', response.status)
          span.setAttribute('ctg.wallet.outcome', response.ok ? 'succeeded' : 'failed')

          if (response.ok) {
            recordBreadcrumb(
              observed.stage,
              'succeeded',
              durationMs,
              response.status,
              undefined,
              intentFingerprint,
            )
          } else {
            const errorCode = response.status >= 500 ? 'WALLET_UPSTREAM_SERVER_ERROR' : 'WALLET_REQUEST_REJECTED'
            recordBreadcrumb(
              observed.stage,
              'failed',
              durationMs,
              response.status,
              errorCode,
              intentFingerprint,
            )
            if (response.status >= 500) {
              captureSafeFailure(observed.stage, errorCode, response.status, intentFingerprint)
            }
          }

          return response
        } catch (error) {
          const durationMs = nowMs() - startedAt
          const errorCode = safeErrorCode(error, 'WALLET_NETWORK_REQUEST_FAILED')
          span.setAttribute('ctg.wallet.outcome', 'failed')
          span.setAttribute('ctg.wallet.error_code', errorCode)
          recordBreadcrumb(
            observed.stage,
            'failed',
            durationMs,
            undefined,
            errorCode,
            intentFingerprint,
          )
          captureSafeFailure(observed.stage, errorCode, undefined, intentFingerprint)
          throw error
        }
      },
    )
  }) as typeof globalThis.fetch

  fetchObservabilityInstalled = true
}

/**
 * Observes a local lifecycle boundary (currently the reviewed Polygon broadcast)
 * without serializing any function arguments or return values. When a durable
 * intent UUID is available it is converted to the same safe correlation
 * fingerprint used by the CTG One operational workers.
 */
export async function observeWalletLocalStage<T>(
  stage: WalletObservedStage,
  operation: () => Promise<T>,
  fallbackErrorCode: string,
  intentId?: string,
): Promise<T> {
  const intentFingerprint = intentId ? await walletIntentFingerprint(intentId) : undefined
  const startedAt = nowMs()
  recordBreadcrumb(stage, 'started', undefined, undefined, undefined, intentFingerprint)

  return Sentry.startSpan(
    {
      name: `ctg.wallet.${stage}`,
      op: 'ctg.wallet.lifecycle',
      attributes: {
        'ctg.wallet.stage': stage,
        ...(intentFingerprint ? { 'ctg.wallet.intent_fingerprint': intentFingerprint } : {}),
      },
    },
    async (span) => {
      try {
        const result = await operation()
        const durationMs = nowMs() - startedAt
        span.setAttribute('ctg.wallet.outcome', 'succeeded')
        recordBreadcrumb(stage, 'succeeded', durationMs, undefined, undefined, intentFingerprint)
        return result
      } catch (error) {
        const durationMs = nowMs() - startedAt
        const errorCode = safeErrorCode(error, fallbackErrorCode)
        span.setAttribute('ctg.wallet.outcome', 'failed')
        span.setAttribute('ctg.wallet.error_code', errorCode)
        recordBreadcrumb(stage, 'failed', durationMs, undefined, errorCode, intentFingerprint)
        captureSafeFailure(stage, errorCode, undefined, intentFingerprint)
        throw error
      }
    },
  )
}
