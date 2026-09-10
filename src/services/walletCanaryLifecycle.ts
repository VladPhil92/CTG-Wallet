import type {
  CanonicalWalletChainReconciliationResult,
  CanonicalWalletChainStatus,
} from '@/services/canonicalWalletApi'

export const WALLET_CANARY_LIFECYCLE_VERSION = 'ctg-wallet-canary-lifecycle-v1' as const

/**
 * A deliberately small polling budget for the post-submission canary lifecycle.
 * The first reconciliation happens immediately; later attempts back off. The
 * monitor never signs, broadcasts, replaces or submits a transaction.
 */
export const WALLET_CANARY_RECONCILIATION_DELAYS_MS = [
  0,
  3_000,
  5_000,
  8_000,
  13_000,
  21_000,
  30_000,
] as const

export type WalletCanaryLifecycleState = 'terminal' | 'exhausted' | 'aborted' | 'error'

export interface WalletCanaryLifecycleOutcome {
  version: typeof WALLET_CANARY_LIFECYCLE_VERSION
  state: WalletCanaryLifecycleState
  attempts: number
  lastResult: CanonicalWalletChainReconciliationResult | null
  error: unknown | null
}

export interface WalletCanaryLifecycleMonitorOptions {
  reconcile: (signal?: AbortSignal) => Promise<CanonicalWalletChainReconciliationResult>
  signal?: AbortSignal
  onUpdate?: (result: CanonicalWalletChainReconciliationResult, attempt: number) => void | Promise<void>
  delaysMs?: readonly number[]
  sleep?: (delayMs: number, signal?: AbortSignal) => Promise<void>
}

export function isTerminalWalletCanaryStatus(status: CanonicalWalletChainStatus | null | undefined): boolean {
  return status === 'reconciled' || status === 'failed'
}

async function defaultSleep(delayMs: number, signal?: AbortSignal): Promise<void> {
  if (delayMs <= 0 || signal?.aborted) return

  await new Promise<void>((resolve) => {
    const timer = globalThis.setTimeout(finish, delayMs)

    function finish() {
      signal?.removeEventListener('abort', finish)
      globalThis.clearTimeout(timer)
      resolve()
    }

    signal?.addEventListener('abort', finish, { once: true })
  })
}

/**
 * Observe one already-registered Polygon transaction until CTG One reports a
 * terminal state or the bounded budget is exhausted. The caller supplies the
 * reconciliation transport, which must remain bound to the same intent + hash.
 *
 * This monitor intentionally owns no signer/provider access and contains no
 * recovery path that can create a second transaction. A transport/contract
 * failure stops monitoring and returns control to the manual same-hash fallback.
 */
export async function monitorCanonicalWalletCanaryLifecycle(
  options: WalletCanaryLifecycleMonitorOptions,
): Promise<WalletCanaryLifecycleOutcome> {
  const delays = options.delaysMs ?? WALLET_CANARY_RECONCILIATION_DELAYS_MS
  const sleep = options.sleep ?? defaultSleep
  let attempts = 0
  let lastResult: CanonicalWalletChainReconciliationResult | null = null

  if (delays.length === 0) {
    return {
      version: WALLET_CANARY_LIFECYCLE_VERSION,
      state: 'exhausted',
      attempts,
      lastResult,
      error: null,
    }
  }

  for (const delayMs of delays) {
    if (options.signal?.aborted) {
      return {
        version: WALLET_CANARY_LIFECYCLE_VERSION,
        state: 'aborted',
        attempts,
        lastResult,
        error: null,
      }
    }

    if (!Number.isFinite(delayMs) || delayMs < 0) {
      return {
        version: WALLET_CANARY_LIFECYCLE_VERSION,
        state: 'error',
        attempts,
        lastResult,
        error: new Error('WALLET_CANARY_LIFECYCLE_DELAY_INVALID'),
      }
    }

    await sleep(delayMs, options.signal)
    if (options.signal?.aborted) {
      return {
        version: WALLET_CANARY_LIFECYCLE_VERSION,
        state: 'aborted',
        attempts,
        lastResult,
        error: null,
      }
    }

    try {
      lastResult = await options.reconcile(options.signal)
      attempts += 1
      await options.onUpdate?.(lastResult, attempts)
    } catch (error) {
      return {
        version: WALLET_CANARY_LIFECYCLE_VERSION,
        state: 'error',
        attempts,
        lastResult,
        error,
      }
    }

    if (isTerminalWalletCanaryStatus(lastResult.status)) {
      return {
        version: WALLET_CANARY_LIFECYCLE_VERSION,
        state: 'terminal',
        attempts,
        lastResult,
        error: null,
      }
    }
  }

  return {
    version: WALLET_CANARY_LIFECYCLE_VERSION,
    state: 'exhausted',
    attempts,
    lastResult,
    error: null,
  }
}
