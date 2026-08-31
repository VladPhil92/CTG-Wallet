import { getCanonicalWalletIntentEvidenceUrl } from '@/config/ctgOne'

export const WALLET_CANARY_EVIDENCE_VERSION = 'ctg-wallet-canary-evidence-v1' as const

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const EVM_ADDRESS_RE = /^0x[0-9a-f]{40}$/
const TX_HASH_RE = /^0x[0-9a-f]{64}$/
const SHA256_RE = /^[0-9a-f]{64}$/
const BASE_UNITS_RE = /^[1-9][0-9]*$/
const FAILURE_CODE_RE = /^WALLET_CHAIN_[A-Z0-9_]+$/
const SUPPORTED_ASSETS = new Set(['POL', 'CTG', 'USDC', 'USDT'])
const SUPPORTED_STATUSES = new Set([
  'authorized',
  'submitted',
  'pending_external',
  'confirmed_external',
  'reconciled',
  'failed',
])
const SUBMITTED_STATUSES = new Set([
  'submitted',
  'pending_external',
  'confirmed_external',
  'reconciled',
  'failed',
])

export type WalletCanaryEvidenceStatus =
  | 'authorized'
  | 'submitted'
  | 'pending_external'
  | 'confirmed_external'
  | 'reconciled'
  | 'failed'

export interface CanonicalWalletCanaryEvidence {
  version: typeof WALLET_CANARY_EVIDENCE_VERSION
  deployment: {
    provider: 'render' | 'unknown'
    commit: string | null
    branch: string | null
    repository: string | null
    expectedDatabaseMigration: string
  }
  schema: {
    compatible: boolean
    observedMigrationCount: number | null
    observedLatestMigrationName: string | null
  }
  intent: {
    id: string
    status: WalletCanaryEvidenceStatus
    kind: 'crypto_send'
    rail: 'polygon'
    chainId: 137
    assetSymbol: 'POL' | 'CTG' | 'USDC' | 'USDT'
    amountBaseUnits: string
    destinationAddress: string
    createdAt: string
    authorizedAt: string
    simulationDigestSha256: string
  }
  submission: {
    txHash: string
    submittedAt: string
  } | null
  reconciliation: {
    lastCheckedAt: string | null
    observedAt: string | null
    confirmedAt: string | null
    blockNumber: number | null
    confirmations: number | null
    evidenceDigestSha256: string | null
    failureCode: string | null
    settledAt: string | null
    terminal: boolean
  }
  bundleDigestSha256: string
  generatedAt: string
}

export class WalletCanaryEvidenceClientError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
  ) {
    super(code)
    this.name = 'WalletCanaryEvidenceClientError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value))
}

function nullableTimestamp(value: unknown): value is string | null {
  return value === null || isTimestamp(value)
}

function nullableSafeInteger(value: unknown, positive = false): value is number | null {
  if (value === null) return true
  return typeof value === 'number'
    && Number.isSafeInteger(value)
    && (positive ? value > 0 : value >= 0)
}

function nullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

function assertRecord(value: unknown, code: string): Record<string, unknown> {
  if (!isRecord(value)) throw new WalletCanaryEvidenceClientError(code, 502)
  return value
}

function parseEvidence(value: unknown): CanonicalWalletCanaryEvidence {
  const body = assertRecord(value, 'WALLET_CANARY_EVIDENCE_CONTRACT_VIOLATION')
  const deployment = assertRecord(body.deployment, 'WALLET_CANARY_EVIDENCE_CONTRACT_VIOLATION')
  const schema = assertRecord(body.schema, 'WALLET_CANARY_EVIDENCE_CONTRACT_VIOLATION')
  const intent = assertRecord(body.intent, 'WALLET_CANARY_EVIDENCE_CONTRACT_VIOLATION')
  const reconciliation = assertRecord(body.reconciliation, 'WALLET_CANARY_EVIDENCE_CONTRACT_VIOLATION')

  const status = typeof intent.status === 'string' ? intent.status : ''
  const assetSymbol = typeof intent.assetSymbol === 'string' ? intent.assetSymbol : ''
  const destinationAddress = typeof intent.destinationAddress === 'string'
    ? intent.destinationAddress.toLowerCase()
    : ''
  const simulationDigest = typeof intent.simulationDigestSha256 === 'string'
    ? intent.simulationDigestSha256.toLowerCase()
    : ''
  const bundleDigest = typeof body.bundleDigestSha256 === 'string'
    ? body.bundleDigestSha256.toLowerCase()
    : ''
  const reconciliationDigest = typeof reconciliation.evidenceDigestSha256 === 'string'
    ? reconciliation.evidenceDigestSha256.toLowerCase()
    : reconciliation.evidenceDigestSha256
  const failureCode = typeof reconciliation.failureCode === 'string'
    ? reconciliation.failureCode
    : reconciliation.failureCode

  if (
    body.version !== WALLET_CANARY_EVIDENCE_VERSION
    || (deployment.provider !== 'render' && deployment.provider !== 'unknown')
    || !nullableString(deployment.commit)
    || !nullableString(deployment.branch)
    || !nullableString(deployment.repository)
    || typeof deployment.expectedDatabaseMigration !== 'string'
    || !deployment.expectedDatabaseMigration
    || typeof schema.compatible !== 'boolean'
    || !nullableSafeInteger(schema.observedMigrationCount)
    || !nullableString(schema.observedLatestMigrationName)
    || typeof intent.id !== 'string'
    || !UUID_RE.test(intent.id)
    || !SUPPORTED_STATUSES.has(status)
    || intent.kind !== 'crypto_send'
    || intent.rail !== 'polygon'
    || intent.chainId !== 137
    || !SUPPORTED_ASSETS.has(assetSymbol)
    || typeof intent.amountBaseUnits !== 'string'
    || !BASE_UNITS_RE.test(intent.amountBaseUnits)
    || intent.amountBaseUnits.length > 78
    || !EVM_ADDRESS_RE.test(destinationAddress)
    || !isTimestamp(intent.createdAt)
    || !isTimestamp(intent.authorizedAt)
    || !SHA256_RE.test(simulationDigest)
    || !nullableTimestamp(reconciliation.lastCheckedAt)
    || !nullableTimestamp(reconciliation.observedAt)
    || !nullableTimestamp(reconciliation.confirmedAt)
    || !nullableSafeInteger(reconciliation.blockNumber, true)
    || !nullableSafeInteger(reconciliation.confirmations)
    || !(reconciliationDigest === null || (typeof reconciliationDigest === 'string' && SHA256_RE.test(reconciliationDigest)))
    || !(failureCode === null || (typeof failureCode === 'string' && FAILURE_CODE_RE.test(failureCode)))
    || !nullableTimestamp(reconciliation.settledAt)
    || typeof reconciliation.terminal !== 'boolean'
    || !SHA256_RE.test(bundleDigest)
    || !isTimestamp(body.generatedAt)
  ) {
    throw new WalletCanaryEvidenceClientError('WALLET_CANARY_EVIDENCE_CONTRACT_VIOLATION', 502)
  }

  let submission: CanonicalWalletCanaryEvidence['submission'] = null
  if (body.submission !== null) {
    const rawSubmission = assertRecord(body.submission, 'WALLET_CANARY_EVIDENCE_CONTRACT_VIOLATION')
    const txHash = typeof rawSubmission.txHash === 'string' ? rawSubmission.txHash.toLowerCase() : ''
    if (!TX_HASH_RE.test(txHash) || !isTimestamp(rawSubmission.submittedAt)) {
      throw new WalletCanaryEvidenceClientError('WALLET_CANARY_EVIDENCE_CONTRACT_VIOLATION', 502)
    }
    submission = { txHash, submittedAt: rawSubmission.submittedAt }
  }

  if (SUBMITTED_STATUSES.has(status) !== Boolean(submission)) {
    throw new WalletCanaryEvidenceClientError('WALLET_CANARY_EVIDENCE_CONTRACT_VIOLATION', 502)
  }
  const expectedTerminal = status === 'reconciled' || status === 'failed'
  if (reconciliation.terminal !== expectedTerminal) {
    throw new WalletCanaryEvidenceClientError('WALLET_CANARY_EVIDENCE_CONTRACT_VIOLATION', 502)
  }
  if (status === 'reconciled' && (
    reconciliation.settledAt === null
    || reconciliation.confirmedAt === null
    || reconciliationDigest === null
  )) {
    throw new WalletCanaryEvidenceClientError('WALLET_CANARY_EVIDENCE_CONTRACT_VIOLATION', 502)
  }
  if (status === 'failed' && failureCode === null) {
    throw new WalletCanaryEvidenceClientError('WALLET_CANARY_EVIDENCE_CONTRACT_VIOLATION', 502)
  }

  return {
    version: WALLET_CANARY_EVIDENCE_VERSION,
    deployment: {
      provider: deployment.provider,
      commit: deployment.commit,
      branch: deployment.branch,
      repository: deployment.repository,
      expectedDatabaseMigration: deployment.expectedDatabaseMigration,
    },
    schema: {
      compatible: schema.compatible,
      observedMigrationCount: schema.observedMigrationCount,
      observedLatestMigrationName: schema.observedLatestMigrationName,
    },
    intent: {
      id: intent.id,
      status: status as WalletCanaryEvidenceStatus,
      kind: 'crypto_send',
      rail: 'polygon',
      chainId: 137,
      assetSymbol: assetSymbol as CanonicalWalletCanaryEvidence['intent']['assetSymbol'],
      amountBaseUnits: intent.amountBaseUnits,
      destinationAddress,
      createdAt: intent.createdAt,
      authorizedAt: intent.authorizedAt,
      simulationDigestSha256: simulationDigest,
    },
    submission,
    reconciliation: {
      lastCheckedAt: reconciliation.lastCheckedAt,
      observedAt: reconciliation.observedAt,
      confirmedAt: reconciliation.confirmedAt,
      blockNumber: reconciliation.blockNumber,
      confirmations: reconciliation.confirmations,
      evidenceDigestSha256: reconciliationDigest,
      failureCode,
      settledAt: reconciliation.settledAt,
      terminal: reconciliation.terminal,
    },
    bundleDigestSha256: bundleDigest,
    generatedAt: body.generatedAt,
  }
}

async function readError(response: Response): Promise<WalletCanaryEvidenceClientError> {
  let code = 'WALLET_CANARY_EVIDENCE_UNAVAILABLE'
  try {
    const body = await response.json() as { error?: unknown }
    if (typeof body.error === 'string' && body.error) code = body.error
  } catch {
    // Preserve the fail-closed generic code for a non-JSON upstream response.
  }
  return new WalletCanaryEvidenceClientError(code, response.status)
}

/**
 * Reads a sanitized server-generated evidence bundle. The client supplies only
 * its canonical session token and durable intent id. No wallet address, hash,
 * chain outcome or reconciliation evidence can be supplied through this path.
 */
export async function fetchCanonicalWalletCanaryEvidence(
  accessToken: string,
  intentId: string,
  signal?: AbortSignal,
): Promise<CanonicalWalletCanaryEvidence> {
  const token = accessToken.trim()
  if (!token) throw new WalletCanaryEvidenceClientError('CANONICAL_SESSION_REQUIRED', 401)

  const response = await fetch(getCanonicalWalletIntentEvidenceUrl(intentId), {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    cache: 'no-store',
    credentials: 'omit',
    signal,
  })

  if (!response.ok) throw await readError(response)

  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new WalletCanaryEvidenceClientError('WALLET_CANARY_EVIDENCE_CONTRACT_VIOLATION', 502)
  }

  return parseEvidence(body)
}
