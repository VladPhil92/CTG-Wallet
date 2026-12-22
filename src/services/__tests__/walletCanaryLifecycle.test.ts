import { afterEach, describe, expect, it, vi } from 'vitest'

import type { CanonicalWalletChainReconciliationResult } from '@/services/canonicalWalletApi'
import {
  isTerminalWalletCanaryStatus,
  monitorCanonicalWalletCanaryLifecycle,
  WALLET_CANARY_LIFECYCLE_VERSION,
  WALLET_CANARY_RECONCILIATION_DELAYS_MS,
} from '@/services/walletCanaryLifecycle'

const intentId = '3ff3bba5-c51d-4bcf-9500-36be07e30ef8'
const txHash = `0x${'a'.repeat(64)}`

function reconciliation(
  status: CanonicalWalletChainReconciliationResult['status'],
  confirmations: number | null = null,
): CanonicalWalletChainReconciliationResult {
  const terminal = status === 'reconciled' || status === 'failed'
  const failed = status === 'failed'
  return {
    version: 'ctg-wallet-chain-reconciliation-v1',
    replayed: false,
    intentId,
    status,
    txHash,
    submittedAt: '2026-09-10T12:00:00.000Z',
    chainLastCheckedAt: '2026-09-10T12:00:03.000Z',
    chainObservedAt: status === 'pending_external' ? null : '2026-09-10T12:00:03.000Z',
    chainConfirmedAt: status === 'confirmed_external' || status === 'reconciled'
      ? '2026-09-10T12:00:03.000Z'
      : null,
    chainBlockNumber: status === 'pending_external' ? null : 76_000_001,
    chainConfirmations: confirmations,
    chainFailureCode: failed ? 'WALLET_CHAIN_REVERTED' : null,
    settledAt: terminal ? '2026-09-10T12:00:06.000Z' : null,
    observation: {
      status,
      blockNumber: status === 'pending_external' ? null : 76_000_001,
      confirmations,
      failureCode: failed ? 'WALLET_CHAIN_REVERTED' : null,
      evidenceDigestSha256: 'b'.repeat(64),
    },
  }
}

const noWait = async () => undefined

describe('bounded Polygon canary lifecycle monitor', () => {
  it('observes the same registered transaction until reconciliation is terminal', async () => {
    const reconcile = vi.fn()
      .mockResolvedValueOnce(reconciliation('pending_external', 0))
      .mockResolvedValueOnce(reconciliation('confirmed_external', 1))
      .mockResolvedValueOnce(reconciliation('reconciled', 3))
    const onUpdate = vi.fn()

    const outcome = await monitorCanonicalWalletCanaryLifecycle({
      reconcile,
      onUpdate,
      delaysMs: [0, 1, 1, 1],
      sleep: noWait,
    })

    expect(outcome.version).toBe(WALLET_CANARY_LIFECYCLE_VERSION)
    expect(outcome.state).toBe('terminal')
    expect(outcome.attempts).toBe(3)
    expect(outcome.lastResult?.status).toBe('reconciled')
    expect(reconcile).toHaveBeenCalledTimes(3)
    expect(onUpdate).toHaveBeenCalledTimes(3)
  })

  it('treats an on-chain failure as terminal and never continues polling', async () => {
    const reconcile = vi.fn().mockResolvedValue(reconciliation('failed', 0))

    const outcome = await monitorCanonicalWalletCanaryLifecycle({
      reconcile,
      delaysMs: [0, 1, 1],
      sleep: noWait,
    })

    expect(outcome.state).toBe('terminal')
    expect(outcome.attempts).toBe(1)
    expect(outcome.lastResult?.status).toBe('failed')
    expect(reconcile).toHaveBeenCalledTimes(1)
  })

  it('stops at the configured observation budget without creating extra requests', async () => {
    const reconcile = vi.fn().mockResolvedValue(reconciliation('pending_external', 0))

    const outcome = await monitorCanonicalWalletCanaryLifecycle({
      reconcile,
      delaysMs: [0, 1, 1],
      sleep: noWait,
    })

    expect(outcome.state).toBe('exhausted')
    expect(outcome.attempts).toBe(3)
    expect(outcome.lastResult?.status).toBe('pending_external')
    expect(reconcile).toHaveBeenCalledTimes(3)
  })

  it('fails closed on a transport or contract error instead of retrying blindly', async () => {
    const reconcile = vi.fn().mockRejectedValue(new Error('WALLET_CHAIN_RECONCILIATION_CONTRACT_VIOLATION'))

    const outcome = await monitorCanonicalWalletCanaryLifecycle({
      reconcile,
      delaysMs: [0, 1, 1],
      sleep: noWait,
    })

    expect(outcome.state).toBe('error')
    expect(outcome.attempts).toBe(0)
    expect(outcome.error).toBeInstanceOf(Error)
    expect(reconcile).toHaveBeenCalledTimes(1)
  })

  it('honors cancellation before issuing another reconciliation request', async () => {
    const controller = new AbortController()
    controller.abort()
    const reconcile = vi.fn().mockResolvedValue(reconciliation('pending_external', 0))

    const outcome = await monitorCanonicalWalletCanaryLifecycle({
      reconcile,
      signal: controller.signal,
      delaysMs: [0, 1],
      sleep: noWait,
    })

    expect(outcome.state).toBe('aborted')
    expect(outcome.attempts).toBe(0)
    expect(reconcile).not.toHaveBeenCalled()
  })
})

/**
 * The monitor only observes. These tests pin the properties that keep it from
 * ever turning into a second money movement: a bounded budget, a stop on any
 * error, immediate cancellation, and no recovery path that retries blindly.
 */
describe('canary lifecycle monitor: boundaries', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('classifies only reconciled and failed as terminal', () => {
    expect(isTerminalWalletCanaryStatus('reconciled')).toBe(true)
    expect(isTerminalWalletCanaryStatus('failed')).toBe(true)
    expect(isTerminalWalletCanaryStatus('pending_external')).toBe(false)
    // Confirmed on chain is not yet settled in CTG One: keep observing.
    expect(isTerminalWalletCanaryStatus('confirmed_external')).toBe(false)
    expect(isTerminalWalletCanaryStatus(null)).toBe(false)
    expect(isTerminalWalletCanaryStatus(undefined)).toBe(false)
  })

  it('keeps observing through confirmed_external until it reconciles', async () => {
    const reconcile = vi.fn()
      .mockResolvedValueOnce(reconciliation('confirmed_external', 1))
      .mockResolvedValueOnce(reconciliation('confirmed_external', 5))
      .mockResolvedValueOnce(reconciliation('reconciled', 12))

    const outcome = await monitorCanonicalWalletCanaryLifecycle({ reconcile, delaysMs: [0, 1, 1], sleep: noWait })

    expect(outcome.state).toBe('terminal')
    expect(outcome.attempts).toBe(3)
    expect(outcome.lastResult?.chainConfirmations).toBe(12)
  })

  it('has a bounded default budget whose first observation is immediate', () => {
    expect(WALLET_CANARY_RECONCILIATION_DELAYS_MS[0]).toBe(0)
    expect(WALLET_CANARY_RECONCILIATION_DELAYS_MS).toHaveLength(7)
    const total = WALLET_CANARY_RECONCILIATION_DELAYS_MS.reduce<number>((sum, delay) => sum + delay, 0)
    expect(total).toBe(80_000)
    // Backoff never shrinks, so polling cannot speed up under load.
    for (let index = 1; index < WALLET_CANARY_RECONCILIATION_DELAYS_MS.length; index += 1) {
      expect(WALLET_CANARY_RECONCILIATION_DELAYS_MS[index]).toBeGreaterThanOrEqual(
        WALLET_CANARY_RECONCILIATION_DELAYS_MS[index - 1],
      )
    }
  })

  it('does not call the transport at all with an empty budget', async () => {
    const reconcile = vi.fn()
    const outcome = await monitorCanonicalWalletCanaryLifecycle({ reconcile, delaysMs: [], sleep: noWait })
    expect(outcome).toEqual({
      version: WALLET_CANARY_LIFECYCLE_VERSION,
      state: 'exhausted',
      attempts: 0,
      lastResult: null,
      error: null,
    })
    expect(reconcile).not.toHaveBeenCalled()
  })

  it.each([[-1], [Number.NaN], [Number.POSITIVE_INFINITY]])(
    'rejects the invalid delay %s before waiting or reconciling',
    async (delay) => {
      const reconcile = vi.fn()
      const sleep = vi.fn(noWait)
      const outcome = await monitorCanonicalWalletCanaryLifecycle({ reconcile, delaysMs: [delay], sleep })
      expect(outcome.state).toBe('error')
      expect((outcome.error as Error).message).toBe('WALLET_CANARY_LIFECYCLE_DELAY_INVALID')
      expect(outcome.attempts).toBe(0)
      expect(reconcile).not.toHaveBeenCalled()
      expect(sleep).not.toHaveBeenCalled()
    },
  )

  it('keeps the last good observation when a later attempt fails', async () => {
    const reconcile = vi.fn()
      .mockResolvedValueOnce(reconciliation('pending_external', 0))
      .mockRejectedValueOnce(new Error('network down'))

    const outcome = await monitorCanonicalWalletCanaryLifecycle({ reconcile, delaysMs: [0, 1, 1], sleep: noWait })

    expect(outcome.state).toBe('error')
    expect(outcome.attempts).toBe(1)
    expect(outcome.lastResult?.status).toBe('pending_external')
    expect((outcome.error as Error).message).toBe('network down')
    // No third attempt: an error never triggers a blind retry.
    expect(reconcile).toHaveBeenCalledTimes(2)
  })

  it('stops with an error when the update callback throws, after counting the attempt', async () => {
    const reconcile = vi.fn().mockResolvedValue(reconciliation('pending_external', 0))
    const onUpdate = vi.fn().mockRejectedValue(new Error('persist failed'))

    const outcome = await monitorCanonicalWalletCanaryLifecycle({
      reconcile,
      onUpdate,
      delaysMs: [0, 1, 1],
      sleep: noWait,
    })

    expect(outcome.state).toBe('error')
    expect(outcome.attempts).toBe(1)
    expect(outcome.lastResult?.status).toBe('pending_external')
    expect(reconcile).toHaveBeenCalledTimes(1)
  })

  it('reports each attempt number to the update callback and hands the signal to the transport', async () => {
    const controller = new AbortController()
    const reconcile = vi.fn()
      .mockResolvedValueOnce(reconciliation('pending_external', 0))
      .mockResolvedValueOnce(reconciliation('reconciled', 4))
    const onUpdate = vi.fn()

    await monitorCanonicalWalletCanaryLifecycle({
      reconcile,
      onUpdate,
      signal: controller.signal,
      delaysMs: [0, 1, 1],
      sleep: noWait,
    })

    expect(onUpdate.mock.calls.map(call => call[1])).toEqual([1, 2])
    expect(onUpdate.mock.calls[1][0].status).toBe('reconciled')
    expect(reconcile.mock.calls.every(call => call[0] === controller.signal)).toBe(true)
  })

  it('aborts when cancelled during a wait, without issuing the next request', async () => {
    const controller = new AbortController()
    const reconcile = vi.fn().mockResolvedValue(reconciliation('pending_external', 0))
    const sleep = vi.fn(async (delay: number) => {
      if (delay === 1) controller.abort()
    })

    const outcome = await monitorCanonicalWalletCanaryLifecycle({
      reconcile,
      signal: controller.signal,
      delaysMs: [0, 1, 1],
      sleep,
    })

    expect(outcome.state).toBe('aborted')
    expect(outcome.attempts).toBe(1)
    expect(outcome.lastResult?.status).toBe('pending_external')
    expect(reconcile).toHaveBeenCalledTimes(1)
  })

  it('waits the configured delay with the default sleep, skipping the wait for a zero delay', async () => {
    vi.useFakeTimers()
    const reconcile = vi.fn().mockResolvedValue(reconciliation('pending_external', 0))
    const pending = monitorCanonicalWalletCanaryLifecycle({ reconcile, delaysMs: [0, 5_000] })

    await vi.advanceTimersByTimeAsync(0)
    expect(reconcile).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(4_999)
    expect(reconcile).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    const outcome = await pending

    expect(reconcile).toHaveBeenCalledTimes(2)
    expect(outcome.state).toBe('exhausted')
    expect(outcome.attempts).toBe(2)
  })

  it('wakes the default sleep as soon as the signal aborts, without another request', async () => {
    vi.useFakeTimers()
    const controller = new AbortController()
    const reconcile = vi.fn().mockResolvedValue(reconciliation('pending_external', 0))
    const pending = monitorCanonicalWalletCanaryLifecycle({
      reconcile,
      signal: controller.signal,
      delaysMs: [0, 30_000],
    })

    await vi.advanceTimersByTimeAsync(0)
    expect(reconcile).toHaveBeenCalledTimes(1)
    controller.abort()
    const outcome = await pending

    expect(outcome.state).toBe('aborted')
    expect(outcome.attempts).toBe(1)
    expect(reconcile).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })
})
