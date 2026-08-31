import {
  CTG_ONE_POLYGON_CHAIN_ID,
  getCanonicalWalletIdentityLinkUrl,
  getCanonicalWalletIntentAuthorizationUrl,
  getCanonicalWalletIntentReconciliationUrl,
  getCanonicalWalletIntentSubmissionUrl,
  getCanonicalWalletIntentsUrl,
  getCanonicalWalletOverviewUrl,
  getCtgOneCopTopUpUrl,
} from '@/config/ctgOne'
import {
  loadCanonicalWalletOverview,
  type CanonicalWalletOverview,
} from '@/services/canonicalWalletOverview'
import {
  WALLET_INTENT_CONTRACT_VERSION,
  parseCanonicalWalletIntent,
  type CanonicalWalletIntent,
} from '@/services/walletIntentContract'

export class CanonicalWalletApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
  ) {
    super(code)
    this.name = 'CanonicalWalletApiError'
  }
}

async function readApiError(response: Response, fallbackCode: string): Promise<CanonicalWalletApiError> {
  let code = fallbackCode
  try {
    const body = await response.json() as { error?: unknown }
    if (typeof body.error === 'string' && body.error) code = body.error
  } catch {
    // Preserve the generic error code when the upstream response is not JSON.
  }
  return new CanonicalWalletApiError(code, response.status)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function nullableString(value: unknown): string | null | undefined {
  if (value === null) return null
  return typeof value === 'string' ? value : undefined
}

function nullableSafeInteger(value: unknown): number | null | undefined {
  if (value === null) return null
  return typeof value === 'number' && Number.isSafeInteger(value) ? value : undefined
}

export async function fetchCanonicalWalletOverview(
  accessToken: string,
  signal?: AbortSignal,
): Promise<CanonicalWalletOverview> {
  const token = accessToken.trim()
  if (!token) throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)

  return loadCanonicalWalletOverview(async () => {
    const response = await fetch(getCanonicalWalletOverviewUrl(), {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      cache: 'no-store',
      credentials: 'omit',
      signal,
    })

    if (!response.ok) throw await readApiError(response, 'WALLET_READ_UNAVAILABLE')
    return response.json()
  })
}

export type CanonicalWalletIdentityLinkMode = 'new' | 'legacy_preserve'

/**
 * Submit only authentication evidence and an explicit link mode. Wallet/EVM
 * addresses are intentionally never accepted from this client boundary; the
 * CTG One server derives the embedded address from the verified Privy identity
 * token and re-checks trusted legacy migration evidence before persisting.
 */
export async function linkCanonicalWalletIdentity(
  accessToken: string,
  privyIdentityToken: string,
  linkMode: CanonicalWalletIdentityLinkMode,
  signal?: AbortSignal,
): Promise<void> {
  const canonicalToken = accessToken.trim()
  const identityToken = privyIdentityToken.trim()

  if (!canonicalToken) throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)
  if (!identityToken) throw new CanonicalWalletApiError('PRIVY_IDENTITY_TOKEN_REQUIRED', 401)
  if (linkMode !== 'new' && linkMode !== 'legacy_preserve') {
    throw new CanonicalWalletApiError('INVALID_WALLET_IDENTITY_LINK_MODE', 400)
  }

  const response = await fetch(getCanonicalWalletIdentityLinkUrl(), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${canonicalToken}`,
      'Content-Type': 'application/json',
      'Privy-ID-Token': identityToken,
    },
    body: JSON.stringify({ linkMode }),
    cache: 'no-store',
    credentials: 'omit',
    signal,
  })

  if (!response.ok) throw await readApiError(response, 'WALLET_IDENTITY_LINK_FAILED')

  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new CanonicalWalletApiError('WALLET_IDENTITY_LINK_CONTRACT_VIOLATION', 502)
  }

  if (!isRecord(body) || body.ok !== true) {
    throw new CanonicalWalletApiError('WALLET_IDENTITY_LINK_CONTRACT_VIOLATION', 502)
  }
}

const SUPPORTED_CRYPTO_SEND_ASSETS = new Set(['POL', 'CTG', 'USDC', 'USDT'])
const EVM_ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/
const TX_HASH_RE = /^0x[0-9a-fA-F]{64}$/
const BASE_UNITS_RE = /^[1-9][0-9]*$/
const SHA256_RE = /^[0-9a-f]{64}$/
const WALLET_AUTHORIZATION_VERSION = 'ctg-wallet-authorization-v1' as const
export const WALLET_CHAIN_SUBMISSION_VERSION = 'ctg-wallet-chain-submission-v1' as const
export const WALLET_CHAIN_RECONCILIATION_VERSION = 'ctg-wallet-chain-reconciliation-v1' as const

export type CanonicalWalletChainStatus =
  | 'pending_external'
  | 'confirmed_external'
  | 'reconciled'
  | 'failed'

export interface CanonicalCryptoSendIntentRequest {
  idempotencyKey: string
  chainId: typeof CTG_ONE_POLYGON_CHAIN_ID
  assetSymbol: string
  amountBaseUnits: string
  destinationAddress: string
}

export interface CanonicalWalletIntentCreationResult {
  intent: CanonicalWalletIntent
  replayed: boolean
}

export interface CanonicalWalletIntentAuthorizationResult {
  version: typeof WALLET_AUTHORIZATION_VERSION
  intent: CanonicalWalletIntent
  replayed: boolean
  authorizedAt: string
  authorizedWalletAddress: string
  simulationDigestSha256: string
}

export interface CanonicalWalletChainSubmissionResult {
  version: typeof WALLET_CHAIN_SUBMISSION_VERSION
  replayed: boolean
  intentId: string
  status: 'submitted'
  txHash: string
  submittedAt: string
}

export interface CanonicalWalletChainReconciliationResult {
  version: typeof WALLET_CHAIN_RECONCILIATION_VERSION
  replayed: boolean
  intentId: string
  status: CanonicalWalletChainStatus
  txHash: string
  submittedAt: string
  chainLastCheckedAt: string | null
  chainObservedAt: string | null
  chainConfirmedAt: string | null
  chainBlockNumber: number | null
  chainConfirmations: number | null
  chainFailureCode: string | null
  settledAt: string | null
  observation: {
    status: CanonicalWalletChainStatus
    blockNumber: number | null
    confirmations: number | null
    failureCode: string | null
    evidenceDigestSha256: string
  }
}

function normalizeCryptoSendIntentRequest(
  input: CanonicalCryptoSendIntentRequest,
): CanonicalCryptoSendIntentRequest {
  const idempotencyKey = input.idempotencyKey.trim()
  if (idempotencyKey.length < 16 || idempotencyKey.length > 128) {
    throw new CanonicalWalletApiError('INTENT_IDEMPOTENCY_KEY_INVALID', 400)
  }
  if (input.chainId !== CTG_ONE_POLYGON_CHAIN_ID) {
    throw new CanonicalWalletApiError('WALLET_INTENT_CHAIN_UNSUPPORTED', 400)
  }

  const assetSymbol = input.assetSymbol.trim().toUpperCase()
  if (!SUPPORTED_CRYPTO_SEND_ASSETS.has(assetSymbol)) {
    throw new CanonicalWalletApiError('WALLET_INTENT_ASSET_UNSUPPORTED', 400)
  }

  const amountBaseUnits = input.amountBaseUnits.trim()
  if (amountBaseUnits.length > 78 || !BASE_UNITS_RE.test(amountBaseUnits)) {
    throw new CanonicalWalletApiError('WALLET_INTENT_AMOUNT_INVALID', 400)
  }

  const destinationAddress = input.destinationAddress.trim().toLowerCase()
  if (!EVM_ADDRESS_RE.test(destinationAddress)) {
    throw new CanonicalWalletApiError('WALLET_INTENT_DESTINATION_INVALID', 400)
  }

  return {
    idempotencyKey,
    chainId: CTG_ONE_POLYGON_CHAIN_ID,
    assetSymbol,
    amountBaseUnits,
    destinationAddress,
  }
}

export async function createCanonicalCryptoSendIntent(
  accessToken: string,
  input: CanonicalCryptoSendIntentRequest,
  signal?: AbortSignal,
): Promise<CanonicalWalletIntentCreationResult> {
  const token = accessToken.trim()
  if (!token) throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)

  const request = normalizeCryptoSendIntentRequest(input)
  const response = await fetch(getCanonicalWalletIntentsUrl(), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      version: WALLET_INTENT_CONTRACT_VERSION,
      kind: 'crypto_send',
      idempotencyKey: request.idempotencyKey,
      rail: 'polygon',
      chainId: request.chainId,
      assetSymbol: request.assetSymbol,
      amountBaseUnits: request.amountBaseUnits,
      destinationAddress: request.destinationAddress,
    }),
    cache: 'no-store',
    credentials: 'omit',
    signal,
  })

  if (!response.ok) throw await readApiError(response, 'WALLET_INTENT_CREATE_FAILED')

  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new CanonicalWalletApiError('WALLET_INTENT_CREATE_CONTRACT_VIOLATION', 502)
  }

  if (!isRecord(body) || typeof body.replayed !== 'boolean') {
    throw new CanonicalWalletApiError('WALLET_INTENT_CREATE_CONTRACT_VIOLATION', 502)
  }

  let intent: CanonicalWalletIntent
  try {
    intent = parseCanonicalWalletIntent(body.intent)
  } catch {
    throw new CanonicalWalletApiError('WALLET_INTENT_CREATE_CONTRACT_VIOLATION', 502)
  }

  if (
    intent.status !== 'created'
    || intent.kind !== 'crypto_send'
    || intent.rail !== 'polygon'
    || intent.chainId !== request.chainId
    || intent.assetSymbol !== request.assetSymbol
    || intent.amountBaseUnits !== request.amountBaseUnits
    || intent.amountCents !== null
    || intent.destinationAddress?.toLowerCase() !== request.destinationAddress
    || intent.idempotencyKey.trim() !== request.idempotencyKey
    || intent.txHash !== null
    || intent.externalReference !== null
    || intent.settledAt !== null
  ) {
    throw new CanonicalWalletApiError('WALLET_INTENT_CREATE_CONTRACT_VIOLATION', 502)
  }

  return { intent, replayed: body.replayed }
}

/**
 * Browser simulation is a user-facing preflight only. CTG One independently
 * derives the verified primary Privy wallet and performs trusted Polygon
 * simulation before persisting server authorization evidence.
 */
export async function authorizeCanonicalCryptoSendIntent(
  accessToken: string,
  createdIntent: CanonicalWalletIntent,
  expectedWalletAddress: string,
  signal?: AbortSignal,
): Promise<CanonicalWalletIntentAuthorizationResult> {
  const token = accessToken.trim()
  if (!token) throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)
  if (createdIntent.status !== 'created' || createdIntent.kind !== 'crypto_send') {
    throw new CanonicalWalletApiError('WALLET_AUTH_INTENT_NOT_CREATED', 409)
  }

  const walletAddress = expectedWalletAddress.trim().toLowerCase()
  if (!EVM_ADDRESS_RE.test(walletAddress)) {
    throw new CanonicalWalletApiError('WALLET_AUTH_EXPECTED_WALLET_INVALID', 400)
  }

  const response = await fetch(getCanonicalWalletIntentAuthorizationUrl(createdIntent.id), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ version: WALLET_AUTHORIZATION_VERSION }),
    cache: 'no-store',
    credentials: 'omit',
    signal,
  })

  if (!response.ok) throw await readApiError(response, 'WALLET_AUTH_FAILED')

  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new CanonicalWalletApiError('WALLET_AUTH_CONTRACT_VIOLATION', 502)
  }

  if (
    !isRecord(body)
    || body.version !== WALLET_AUTHORIZATION_VERSION
    || typeof body.replayed !== 'boolean'
    || typeof body.authorizedAt !== 'string'
    || Number.isNaN(Date.parse(body.authorizedAt))
    || typeof body.authorizedWalletAddress !== 'string'
    || typeof body.simulationDigestSha256 !== 'string'
  ) {
    throw new CanonicalWalletApiError('WALLET_AUTH_CONTRACT_VIOLATION', 502)
  }

  let intent: CanonicalWalletIntent
  try {
    intent = parseCanonicalWalletIntent(body.intent)
  } catch {
    throw new CanonicalWalletApiError('WALLET_AUTH_CONTRACT_VIOLATION', 502)
  }

  const authorizedWalletAddress = body.authorizedWalletAddress.toLowerCase()
  const responseDigest = body.simulationDigestSha256.toLowerCase()
  if (
    authorizedWalletAddress !== walletAddress
    || !SHA256_RE.test(responseDigest)
    || intent.id !== createdIntent.id
    || intent.canonicalUserId !== createdIntent.canonicalUserId
    || intent.status !== 'authorized'
    || intent.kind !== createdIntent.kind
    || intent.rail !== createdIntent.rail
    || intent.chainId !== createdIntent.chainId
    || intent.assetSymbol !== createdIntent.assetSymbol
    || intent.amountBaseUnits !== createdIntent.amountBaseUnits
    || intent.amountCents !== createdIntent.amountCents
    || intent.destinationAddress?.toLowerCase() !== createdIntent.destinationAddress?.toLowerCase()
    || intent.idempotencyKey !== createdIntent.idempotencyKey
    || intent.txHash !== null
    || intent.externalReference !== null
    || intent.settledAt !== null
  ) {
    throw new CanonicalWalletApiError('WALLET_AUTH_CONTRACT_VIOLATION', 502)
  }

  return {
    version: WALLET_AUTHORIZATION_VERSION,
    intent,
    replayed: body.replayed,
    authorizedAt: body.authorizedAt,
    authorizedWalletAddress,
    simulationDigestSha256: responseDigest,
  }
}

/**
 * Durably registers the exact hash returned by the embedded Privy signer.
 * CTG One treats this as an unconfirmed external claim. A failed registration
 * must be retried with the same hash; this client never broadcasts a replacement
 * transaction as recovery behavior.
 */
export async function registerCanonicalCryptoSendSubmission(
  accessToken: string,
  authorizedIntent: CanonicalWalletIntent,
  txHashInput: string,
  signal?: AbortSignal,
): Promise<CanonicalWalletChainSubmissionResult> {
  const token = accessToken.trim()
  if (!token) throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)
  if (authorizedIntent.status !== 'authorized' || authorizedIntent.kind !== 'crypto_send') {
    throw new CanonicalWalletApiError('WALLET_CHAIN_INTENT_NOT_AUTHORIZED', 409)
  }

  const txHash = txHashInput.trim().toLowerCase()
  if (!TX_HASH_RE.test(txHash)) throw new CanonicalWalletApiError('WALLET_CHAIN_TX_HASH_INVALID', 400)

  const response = await fetch(getCanonicalWalletIntentSubmissionUrl(authorizedIntent.id), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ version: WALLET_CHAIN_SUBMISSION_VERSION, txHash }),
    cache: 'no-store',
    credentials: 'omit',
    signal,
  })

  if (!response.ok) throw await readApiError(response, 'WALLET_CHAIN_SUBMISSION_FAILED')

  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new CanonicalWalletApiError('WALLET_CHAIN_SUBMISSION_CONTRACT_VIOLATION', 502)
  }

  if (
    !isRecord(body)
    || body.version !== WALLET_CHAIN_SUBMISSION_VERSION
    || typeof body.replayed !== 'boolean'
    || body.intentId !== authorizedIntent.id
    || body.status !== 'submitted'
    || typeof body.txHash !== 'string'
    || body.txHash.toLowerCase() !== txHash
    || typeof body.submittedAt !== 'string'
    || Number.isNaN(Date.parse(body.submittedAt))
  ) {
    throw new CanonicalWalletApiError('WALLET_CHAIN_SUBMISSION_CONTRACT_VIOLATION', 502)
  }

  return {
    version: WALLET_CHAIN_SUBMISSION_VERSION,
    replayed: body.replayed,
    intentId: authorizedIntent.id,
    status: 'submitted',
    txHash,
    submittedAt: body.submittedAt,
  }
}

const CHAIN_STATUSES = new Set<CanonicalWalletChainStatus>([
  'pending_external',
  'confirmed_external',
  'reconciled',
  'failed',
])

function parseChainStatus(value: unknown): CanonicalWalletChainStatus | null {
  return typeof value === 'string' && CHAIN_STATUSES.has(value as CanonicalWalletChainStatus)
    ? value as CanonicalWalletChainStatus
    : null
}

/**
 * Requests a fresh server-side Polygon observation for an already registered
 * hash. The client supplies only the reconciliation contract version; tx hash,
 * confirmation count, receipt state and evidence digest are all derived by CTG
 * One from canonical intent state and trusted RPC reads.
 */
export async function reconcileCanonicalCryptoSendIntent(
  accessToken: string,
  intentIdInput: string,
  expectedTxHashInput: string,
  signal?: AbortSignal,
): Promise<CanonicalWalletChainReconciliationResult> {
  const token = accessToken.trim()
  if (!token) throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)
  const intentId = intentIdInput.trim()
  const expectedTxHash = expectedTxHashInput.trim().toLowerCase()
  if (!TX_HASH_RE.test(expectedTxHash)) throw new CanonicalWalletApiError('WALLET_CHAIN_TX_HASH_INVALID', 400)

  const response = await fetch(getCanonicalWalletIntentReconciliationUrl(intentId), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ version: WALLET_CHAIN_RECONCILIATION_VERSION }),
    cache: 'no-store',
    credentials: 'omit',
    signal,
  })

  if (!response.ok) throw await readApiError(response, 'WALLET_CHAIN_RECONCILIATION_FAILED')

  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new CanonicalWalletApiError('WALLET_CHAIN_RECONCILIATION_CONTRACT_VIOLATION', 502)
  }

  if (!isRecord(body) || !isRecord(body.observation)) {
    throw new CanonicalWalletApiError('WALLET_CHAIN_RECONCILIATION_CONTRACT_VIOLATION', 502)
  }

  const status = parseChainStatus(body.status)
  const observationStatus = parseChainStatus(body.observation.status)
  const txHash = typeof body.txHash === 'string' ? body.txHash.toLowerCase() : ''
  const evidenceDigest = typeof body.observation.evidenceDigestSha256 === 'string'
    ? body.observation.evidenceDigestSha256.toLowerCase()
    : ''
  const chainLastCheckedAt = nullableString(body.chainLastCheckedAt)
  const chainObservedAt = nullableString(body.chainObservedAt)
  const chainConfirmedAt = nullableString(body.chainConfirmedAt)
  const settledAt = nullableString(body.settledAt)
  const chainFailureCode = nullableString(body.chainFailureCode)
  const observationFailureCode = nullableString(body.observation.failureCode)
  const chainBlockNumber = nullableSafeInteger(body.chainBlockNumber)
  const chainConfirmations = nullableSafeInteger(body.chainConfirmations)
  const observationBlockNumber = nullableSafeInteger(body.observation.blockNumber)
  const observationConfirmations = nullableSafeInteger(body.observation.confirmations)

  const dates = [body.submittedAt, chainLastCheckedAt, chainObservedAt, chainConfirmedAt, settledAt]
  const invalidDate = dates.some(value => value !== null && (typeof value !== 'string' || Number.isNaN(Date.parse(value))))
  const invalidNullable = [
    chainLastCheckedAt,
    chainObservedAt,
    chainConfirmedAt,
    settledAt,
    chainFailureCode,
    observationFailureCode,
    chainBlockNumber,
    chainConfirmations,
    observationBlockNumber,
    observationConfirmations,
  ].some(value => value === undefined)

  if (
    body.version !== WALLET_CHAIN_RECONCILIATION_VERSION
    || typeof body.replayed !== 'boolean'
    || body.intentId !== intentId
    || txHash !== expectedTxHash
    || !status
    || !observationStatus
    || status !== observationStatus
    || typeof body.submittedAt !== 'string'
    || Number.isNaN(Date.parse(body.submittedAt))
    || invalidDate
    || invalidNullable
    || !SHA256_RE.test(evidenceDigest)
    || (chainBlockNumber !== null && chainBlockNumber !== undefined && chainBlockNumber <= 0)
    || (chainConfirmations !== null && chainConfirmations !== undefined && chainConfirmations < 0)
    || (observationBlockNumber !== null && observationBlockNumber !== undefined && observationBlockNumber <= 0)
    || (observationConfirmations !== null && observationConfirmations !== undefined && observationConfirmations < 0)
  ) {
    throw new CanonicalWalletApiError('WALLET_CHAIN_RECONCILIATION_CONTRACT_VIOLATION', 502)
  }

  return {
    version: WALLET_CHAIN_RECONCILIATION_VERSION,
    replayed: body.replayed,
    intentId,
    status,
    txHash,
    submittedAt: body.submittedAt,
    chainLastCheckedAt: chainLastCheckedAt as string | null,
    chainObservedAt: chainObservedAt as string | null,
    chainConfirmedAt: chainConfirmedAt as string | null,
    chainBlockNumber: chainBlockNumber as number | null,
    chainConfirmations: chainConfirmations as number | null,
    chainFailureCode: chainFailureCode as string | null,
    settledAt: settledAt as string | null,
    observation: {
      status: observationStatus,
      blockNumber: observationBlockNumber as number | null,
      confirmations: observationConfirmations as number | null,
      failureCode: observationFailureCode as string | null,
      evidenceDigestSha256: evidenceDigest,
    },
  }
}

export function getCanonicalCopTopUpHandoffUrl(overview: CanonicalWalletOverview): string | null {
  if (!overview.capabilities.copTopUp || !overview.copTopUp) return null
  if (overview.user.kycStatus !== 'verified') return null
  return getCtgOneCopTopUpUrl(overview.copTopUp.path)
}
