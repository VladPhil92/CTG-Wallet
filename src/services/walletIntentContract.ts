export const WALLET_INTENT_CONTRACT_VERSION = 'ctg-wallet-intent-v1' as const

export type WalletIntentKind =
  | 'crypto_send'
  | 'swap'
  | 'cop_deposit'
  | 'cop_withdrawal'
  | 'investment_funding'
  | 'reinvestment'

export type WalletIntentStatus =
  | 'created'
  | 'authorized'
  | 'submitted'
  | 'pending_external'
  | 'confirmed_external'
  | 'reconciled'
  | 'failed'
  | 'cancelled'
  | 'replaced'

export interface CanonicalWalletIntent {
  version: typeof WALLET_INTENT_CONTRACT_VERSION
  id: string
  canonicalUserId: string
  idempotencyKey: string
  kind: WalletIntentKind
  status: WalletIntentStatus
  rail: string | null
  chainId: number | null
  assetSymbol: string | null
  amountBaseUnits: string | null
  amountCents: number | null
  txHash: string | null
  externalReference: string | null
  replacedByReference: string | null
  createdAt: string
  updatedAt: string
  settledAt: string | null
}

export class WalletIntentContractError extends Error {
  constructor(public readonly code: string) {
    super(code)
    this.name = 'WalletIntentContractError'
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const EVM_TX_HASH_RE = /^0x[0-9a-fA-F]{64}$/
const BASE_UNITS_RE = /^(0|[1-9][0-9]*)$/

const TERMINAL_STATUSES = new Set<WalletIntentStatus>([
  'reconciled',
  'failed',
  'cancelled',
])

const ALLOWED_TRANSITIONS: Record<WalletIntentStatus, readonly WalletIntentStatus[]> = {
  created: ['authorized', 'cancelled', 'failed'],
  authorized: ['submitted', 'cancelled', 'failed'],
  submitted: ['pending_external', 'confirmed_external', 'failed', 'cancelled'],
  pending_external: ['confirmed_external', 'failed', 'replaced'],
  confirmed_external: ['reconciled', 'failed', 'replaced'],
  replaced: ['pending_external', 'confirmed_external', 'failed'],
  reconciled: [],
  failed: [],
  cancelled: [],
}

function isIsoDate(value: string): boolean {
  return value.length > 0 && !Number.isNaN(Date.parse(value))
}

function hasExternalReference(intent: CanonicalWalletIntent): boolean {
  return Boolean(intent.txHash || intent.externalReference)
}

function validateAmount(intent: CanonicalWalletIntent): void {
  const hasBaseUnits = intent.amountBaseUnits !== null
  const hasCents = intent.amountCents !== null

  if (!hasBaseUnits && !hasCents) {
    throw new WalletIntentContractError('INTENT_AMOUNT_REQUIRED')
  }

  if (hasBaseUnits && !BASE_UNITS_RE.test(intent.amountBaseUnits as string)) {
    throw new WalletIntentContractError('INTENT_BASE_UNITS_INVALID')
  }

  if (hasCents && (!Number.isSafeInteger(intent.amountCents) || (intent.amountCents as number) < 0)) {
    throw new WalletIntentContractError('INTENT_CENTS_INVALID')
  }
}

/**
 * Validates the transport contract used by CTG-Wallet clients.
 *
 * This function never authorizes money movement and never mutates balances.
 * The CTG One backend remains the authority for intent creation, authorization,
 * reconciliation and ledger facts. The client only validates what it renders or
 * submits at the API boundary.
 */
export function validateCanonicalWalletIntent(intent: CanonicalWalletIntent): CanonicalWalletIntent {
  if (intent.version !== WALLET_INTENT_CONTRACT_VERSION) {
    throw new WalletIntentContractError('INTENT_VERSION_UNSUPPORTED')
  }

  if (!UUID_RE.test(intent.id)) {
    throw new WalletIntentContractError('INTENT_ID_INVALID')
  }

  if (!UUID_RE.test(intent.canonicalUserId)) {
    throw new WalletIntentContractError('INTENT_CANONICAL_USER_INVALID')
  }

  if (intent.idempotencyKey.trim().length < 16 || intent.idempotencyKey.length > 200) {
    throw new WalletIntentContractError('INTENT_IDEMPOTENCY_KEY_INVALID')
  }

  validateAmount(intent)

  if (intent.chainId !== null && (!Number.isSafeInteger(intent.chainId) || intent.chainId <= 0)) {
    throw new WalletIntentContractError('INTENT_CHAIN_ID_INVALID')
  }

  if (intent.txHash !== null && !EVM_TX_HASH_RE.test(intent.txHash)) {
    throw new WalletIntentContractError('INTENT_TX_HASH_INVALID')
  }

  if (!isIsoDate(intent.createdAt) || !isIsoDate(intent.updatedAt)) {
    throw new WalletIntentContractError('INTENT_TIMESTAMP_INVALID')
  }

  if (intent.settledAt !== null && !isIsoDate(intent.settledAt)) {
    throw new WalletIntentContractError('INTENT_SETTLED_AT_INVALID')
  }

  if (
    ['pending_external', 'confirmed_external', 'reconciled', 'replaced'].includes(intent.status) &&
    !hasExternalReference(intent)
  ) {
    throw new WalletIntentContractError('INTENT_EXTERNAL_REFERENCE_REQUIRED')
  }

  if (intent.status === 'reconciled' && intent.settledAt === null) {
    throw new WalletIntentContractError('INTENT_SETTLED_AT_REQUIRED')
  }

  if (intent.status === 'replaced' && !intent.replacedByReference) {
    throw new WalletIntentContractError('INTENT_REPLACEMENT_REFERENCE_REQUIRED')
  }

  return intent
}

export function canTransitionWalletIntent(
  from: WalletIntentStatus,
  to: WalletIntentStatus,
): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to)
}

export function assertWalletIntentTransition(
  from: WalletIntentStatus,
  to: WalletIntentStatus,
): void {
  if (from === to) return
  if (TERMINAL_STATUSES.has(from) || !canTransitionWalletIntent(from, to)) {
    throw new WalletIntentContractError('INTENT_STATUS_TRANSITION_INVALID')
  }
}
