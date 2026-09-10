import { describe, expect, it, vi } from 'vitest'

import type { CanonicalWalletChainReconciliationResult } from '@/services/canonicalWalletApi'
import {
  monitorCanonicalWalletCanaryLifecycle,
  WALLET_CANARY_LIFECYCLE_VERSION,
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
