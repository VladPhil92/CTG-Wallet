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
  destinationAddress: string | null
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
const EVM_ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/
const BASE_UNITS_RE = /^[1-9][0-9]*$/
const ASSET_SYMBOL_RE = /^[A-Z0-9]{2,12}$/
const INTENT_KINDS = new Set<WalletIntentKind>([
  'crypto_send',
  'swap',
  'cop_deposit',
  'cop_withdrawal',
  'investment_funding',
  'reinvestment',
])
const INTENT_STATUSES = new Set<WalletIntentStatus>([
  'created',
  'authorized',
  'submitted',
  'pending_external',
  'confirmed_external',
  'reconciled',
  'failed',
  'cancelled',
  'replaced',
])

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function requireString(value: unknown, code: string): string {
  if (typeof value !== 'string' || value.length === 0) throw new WalletIntentContractError(code)
  return value
}

function nullableString(value: unknown, code: string): string | null {
  return value === null ? null : requireString(value, code)
}

function nullableNumber(value: unknown, code: string): number | null {
  if (value === null) return null
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) throw new WalletIntentContractError(code)
  return value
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

  if (
    hasBaseUnits
    && (
      (intent.amountBaseUnits as string).length > 78
      || !BASE_UNITS_RE.test(intent.amountBaseUnits as string)
    )
  ) {
    throw new WalletIntentContractError('INTENT_BASE_UNITS_INVALID')
  }

  if (hasCents && (!Number.isSafeInteger(intent.amountCents) || (intent.amountCents as number) <= 0)) {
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

  if (intent.idempotencyKey.trim().length < 16 || intent.idempotencyKey.length > 128) {
    throw new WalletIntentContractError('INTENT_IDEMPOTENCY_KEY_INVALID')
  }

  validateAmount(intent)

  if (intent.chainId !== null && (!Number.isSafeInteger(intent.chainId) || intent.chainId <= 0)) {
    throw new WalletIntentContractError('INTENT_CHAIN_ID_INVALID')
  }

  if (intent.assetSymbol !== null && !ASSET_SYMBOL_RE.test(intent.assetSymbol)) {
    throw new WalletIntentContractError('INTENT_ASSET_SYMBOL_INVALID')
  }

  if (intent.destinationAddress !== null && !EVM_ADDRESS_RE.test(intent.destinationAddress)) {
    throw new WalletIntentContractError('INTENT_DESTINATION_INVALID')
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

  if (intent.kind === 'crypto_send') {
    if (
      intent.rail === null
      || intent.chainId === null
      || intent.assetSymbol === null
      || intent.amountBaseUnits === null
      || intent.destinationAddress === null
    ) {
      throw new WalletIntentContractError('INTENT_CRYPTO_SEND_SHAPE_INVALID')
    }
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

/**
 * Parses an untrusted server response before it reaches signing or UI code.
 * Runtime kind/status checks are intentional; TypeScript types alone are not a
 * trust boundary for financial transport data.
 */
export function parseCanonicalWalletIntent(value: unknown): CanonicalWalletIntent {
  if (!isRecord(value)) throw new WalletIntentContractError('INTENT_RESPONSE_INVALID')
  if (value.version !== WALLET_INTENT_CONTRACT_VERSION) {
    throw new WalletIntentContractError('INTENT_VERSION_UNSUPPORTED')
  }

  const kind = requireString(value.kind, 'INTENT_KIND_INVALID')
  if (!INTENT_KINDS.has(kind as WalletIntentKind)) {
    throw new WalletIntentContractError('INTENT_KIND_INVALID')
  }

  const status = requireString(value.status, 'INTENT_STATUS_INVALID')
  if (!INTENT_STATUSES.has(status as WalletIntentStatus)) {
    throw new WalletIntentContractError('INTENT_STATUS_INVALID')
  }

  const intent: CanonicalWalletIntent = {
    version: WALLET_INTENT_CONTRACT_VERSION,
    id: requireString(value.id, 'INTENT_ID_INVALID'),
    canonicalUserId: requireString(value.canonicalUserId, 'INTENT_CANONICAL_USER_INVALID'),
    idempotencyKey: requireString(value.idempotencyKey, 'INTENT_IDEMPOTENCY_KEY_INVALID'),
    kind: kind as WalletIntentKind,
    status: status as WalletIntentStatus,
    rail: nullableString(value.rail, 'INTENT_RAIL_INVALID'),
    chainId: nullableNumber(value.chainId, 'INTENT_CHAIN_ID_INVALID'),
    assetSymbol: nullableString(value.assetSymbol, 'INTENT_ASSET_SYMBOL_INVALID'),
    amountBaseUnits: nullableString(value.amountBaseUnits, 'INTENT_BASE_UNITS_INVALID'),
    amountCents: nullableNumber(value.amountCents, 'INTENT_CENTS_INVALID'),
    destinationAddress: nullableString(value.destinationAddress, 'INTENT_DESTINATION_INVALID'),
    txHash: nullableString(value.txHash, 'INTENT_TX_HASH_INVALID'),
    externalReference: nullableString(value.externalReference, 'INTENT_EXTERNAL_REFERENCE_INVALID'),
    replacedByReference: nullableString(value.replacedByReference, 'INTENT_REPLACEMENT_REFERENCE_INVALID'),
    createdAt: requireString(value.createdAt, 'INTENT_TIMESTAMP_INVALID'),
    updatedAt: requireString(value.updatedAt, 'INTENT_TIMESTAMP_INVALID'),
    settledAt: nullableString(value.settledAt, 'INTENT_SETTLED_AT_INVALID'),
  }

  return validateCanonicalWalletIntent(intent)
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
