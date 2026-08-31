import type { CanonicalWalletIntentAuthorizationResult } from '@/services/canonicalWalletApi'
import { parseCanonicalWalletIntent } from '@/services/walletIntentContract'

const STORAGE_KEY = 'ctg_wallet_pending_submission_v1'
const RECOVERY_VERSION = 'ctg-wallet-submission-recovery-v1' as const
const TX_HASH_RE = /^0x[0-9a-f]{64}$/
const EVM_ADDRESS_RE = /^0x[0-9a-f]{40}$/
const SHA256_RE = /^[0-9a-f]{64}$/

export interface PendingWalletSubmissionRecovery {
  version: typeof RECOVERY_VERSION
  txHash: string
  savedAt: string
  authorization: CanonicalWalletIntentAuthorizationResult
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function loadPendingWalletSubmissionRecovery(): PendingWalletSubmissionRecovery | null {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY)
    if (!raw) return null
    const value: unknown = JSON.parse(raw)
    if (!isRecord(value) || value.version !== RECOVERY_VERSION) return null
    if (typeof value.txHash !== 'string' || !TX_HASH_RE.test(value.txHash.toLowerCase())) return null
    if (typeof value.savedAt !== 'string' || Number.isNaN(Date.parse(value.savedAt))) return null
    if (!isRecord(value.authorization)) return null

    const authorization = value.authorization
    if (
      authorization.version !== 'ctg-wallet-authorization-v1'
      || typeof authorization.replayed !== 'boolean'
      || typeof authorization.authorizedAt !== 'string'
      || Number.isNaN(Date.parse(authorization.authorizedAt))
      || typeof authorization.authorizedWalletAddress !== 'string'
      || !EVM_ADDRESS_RE.test(authorization.authorizedWalletAddress.toLowerCase())
      || typeof authorization.simulationDigestSha256 !== 'string'
      || !SHA256_RE.test(authorization.simulationDigestSha256.toLowerCase())
    ) return null

    const intent = parseCanonicalWalletIntent(authorization.intent)
    if (intent.status !== 'authorized' || intent.kind !== 'crypto_send' || intent.txHash !== null) return null

    return {
      version: RECOVERY_VERSION,
      txHash: value.txHash.toLowerCase(),
      savedAt: value.savedAt,
      authorization: {
        version: 'ctg-wallet-authorization-v1',
        replayed: authorization.replayed,
        authorizedAt: authorization.authorizedAt,
        authorizedWalletAddress: authorization.authorizedWalletAddress.toLowerCase(),
        simulationDigestSha256: authorization.simulationDigestSha256.toLowerCase(),
        intent,
      },
    }
  } catch {
    return null
  }
}

export function persistPendingWalletSubmissionRecovery(
  authorization: CanonicalWalletIntentAuthorizationResult,
  txHashInput: string,
): void {
  const txHash = txHashInput.trim().toLowerCase()
  if (!TX_HASH_RE.test(txHash)) throw new Error('WALLET_SUBMISSION_RECOVERY_HASH_INVALID')
  const record: PendingWalletSubmissionRecovery = {
    version: RECOVERY_VERSION,
    txHash,
    savedAt: new Date().toISOString(),
    authorization,
  }
  globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(record))
}

export function clearPendingWalletSubmissionRecovery(): void {
  try {
    globalThis.localStorage?.removeItem(STORAGE_KEY)
  } catch {
    // Recovery persistence is UX-only. The server remains authoritative.
  }
}
