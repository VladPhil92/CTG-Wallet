import { getCanonicalWalletIntentEvidenceUrl } from '@/config/ctgOne'

export const WALLET_CANARY_EVIDENCE_VERSION = 'ctg-wallet-canary-evidence-v1' as const

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const EVM_ADDRESS_RE = /^0x[0-9a-f]{40}$/
const TX_HASH_RE = /^0x[0-9a-f]{64}$/
const SHA256_RE = /^[0-9a-f]{64}$/
const GIT_COMMIT_RE = /^[0-9a-f]{40}$/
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
const OBSERVATION_STATUSES = new Set([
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
const BUILD_COMMIT = (import.meta.env.VITE_CTG_WALLET_BUILD_COMMIT?.trim().toLowerCase() ?? '')

export type WalletCanaryEvidenceStatus =
  | 'authorized'
  | 'submitted'
  | 'pending_external'
  | 'confirmed_external'
  | 'reconciled'
  | 'failed'

export interface CanonicalWalletCanaryEvidenceObservation {
  sequence: number
  status: 'pending_external' | 'confirmed_external' | 'reconciled' | 'failed'
  checkedAt: string
  chainObserved: boolean
  blockNumber: number | null
  confirmations: number | null
  evidenceDigestSha256: string
  failureCode: string | null
}

export interface CanonicalWalletCanaryEvidence {
  version: typeof WALLET_CANARY_EVIDENCE_VERSION
  deployment: {
    provider: 'render' | 'unknown'
    commit: string | null
    branch: string | null
    repository: string | null
    expectedDatabaseMigration: string
  }
  clientArtifact: {
    repository: 'VladPhil92/CTG-Wallet'
    commit: string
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
    observations: CanonicalWalletCanaryEvidenceObservation[]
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

function requireBuildCommit(): string {
  if (!GIT_COMMIT_RE.test(BUILD_COMMIT)) {
    throw new WalletCanaryEvidenceClientError('WALLET_CANARY_EVIDENCE_BUILD_PROVENANCE_REQUIRED', 503)
  }
  return BUILD_COMMIT
}

function parseObservation(value: unknown): CanonicalWalletCanaryEvidenceObservation {
  const observation = assertRecord(value, 'WALLET_CANARY_EVIDENCE_CONTRACT_VIOLATION')
  const status = typeof observation.status === 'string' ? observation.status : ''
  const digest = typeof observation.evidenceDigestSha256 === 'string'
    ? observation.evidenceDigestSha256.toLowerCase()
    : ''
  const failureCode = typeof observation.failureCode === 'string'
    ? observation.failureCode
    : observation.failureCode

  if (
    typeof observation.sequence !== 'number'
    || !Number.isSafeInteger(observation.sequence)
    || observation.sequence <= 0
    || !OBSERVATION_STATUSES.has(status)
    || !isTimestamp(observation.checkedAt)
    || typeof observation.chainObserved !== 'boolean'
    || !nullableSafeInteger(observation.blockNumber, true)
    || !nullableSafeInteger(observation.confirmations)
    || !SHA256_RE.test(digest)
    || !(failureCode === null || (typeof failureCode === 'string' && FAILURE_CODE_RE.test(failureCode)))
  ) {
    throw new WalletCanaryEvidenceClientError('WALLET_CANARY_EVIDENCE_CONTRACT_VIOLATION', 502)
  }

  if ((status === 'confirmed_external' || status === 'reconciled') && (
    !observation.chainObserved
    || observation.blockNumber === null
    || observation.confirmations === null
    || observation.confirmations < 1
    || failureCode !== null
  )) {
    throw new WalletCanaryEvidenceClientError('WALLET_CANARY_EVIDENCE_CONTRACT_VIOLATION', 502)
  }
  if ((status === 'failed') !== Boolean(failureCode)) {
    throw new WalletCanaryEvidenceClientError('WALLET_CANARY_EVIDENCE_CONTRACT_VIOLATION', 502)
  }

  return {
    sequence: observation.sequence,
    status: status as CanonicalWalletCanaryEvidenceObservation['status'],
    checkedAt: observation.checkedAt,
    chainObserved: observation.chainObserved,
    blockNumber: observation.blockNumber,
    confirmations: observation.confirmations,
    evidenceDigestSha256: digest,
    failureCode: failureCode as string | null,
  }
}

function parseEvidence(value: unknown): CanonicalWalletCanaryEvidence {
  const body = assertRecord(value, 'WALLET_CANARY_EVIDENCE_CONTRACT_VIOLATION')
  const deployment = assertRecord(body.deployment, 'WALLET_CANARY_EVIDENCE_CONTRACT_VIOLATION')
  const clientArtifact = assertRecord(body.clientArtifact, 'WALLET_CANARY_EVIDENCE_CONTRACT_VIOLATION')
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
  const clientCommit = typeof clientArtifact.commit === 'string'
    ? clientArtifact.commit.toLowerCase()
    : ''

  if (
    body.version !== WALLET_CANARY_EVIDENCE_VERSION
    || (deployment.provider !== 'render' && deployment.provider !== 'unknown')
    || !nullableString(deployment.commit)
    || !nullableString(deployment.branch)
    || !nullableString(deployment.repository)
    || typeof deployment.expectedDatabaseMigration !== 'string'
    || !deployment.expectedDatabaseMigration
    || clientArtifact.repository !== 'VladPhil92/CTG-Wallet'
    || !GIT_COMMIT_RE.test(clientCommit)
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
    || !Array.isArray(reconciliation.observations)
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

  const observations = reconciliation.observations.map(parseObservation)
  for (let index = 1; index < observations.length; index += 1) {
    if (observations[index].sequence <= observations[index - 1].sequence) {
      throw new WalletCanaryEvidenceClientError('WALLET_CANARY_EVIDENCE_CONTRACT_VIOLATION', 502)
    }
  }

  if (SUBMITTED_STATUSES.has(status) !== Boolean(submission)) {
    throw new WalletCanaryEvidenceClientError('WALLET_CANARY_EVIDENCE_CONTRACT_VIOLATION', 502)
  }
  if (OBSERVATION_STATUSES.has(status) && observations.length === 0) {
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
    clientArtifact: {
      repository: 'VladPhil92/CTG-Wallet',
      commit: clientCommit,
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
      evidenceDigestSha256: reconciliationDigest as string | null,
      failureCode: failureCode as string | null,
      settledAt: reconciliation.settledAt,
      terminal: reconciliation.terminal,
      observations,
    },
    bundleDigestSha256: bundleDigest,
    generatedAt: body.generatedAt,
  }
}

function canonicalPayload(evidence: CanonicalWalletCanaryEvidence) {
  return {
    version: evidence.version,
    deployment: evidence.deployment,
    clientArtifact: evidence.clientArtifact,
    schema: evidence.schema,
    intent: evidence.intent,
    submission: evidence.submission,
    reconciliation: evidence.reconciliation,
  }
}

async function sha256Hex(value: string): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new WalletCanaryEvidenceClientError('WALLET_CANARY_EVIDENCE_DIGEST_UNAVAILABLE', 503)
  }
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('')
}

async function verifyEvidence(evidence: CanonicalWalletCanaryEvidence, buildCommit: string) {
  if (evidence.clientArtifact.commit !== buildCommit) {
    throw new WalletCanaryEvidenceClientError('WALLET_CANARY_EVIDENCE_CLIENT_COMMIT_MISMATCH', 409)
  }
  const digest = await sha256Hex(JSON.stringify(canonicalPayload(evidence)))
  if (digest !== evidence.bundleDigestSha256) {
    throw new WalletCanaryEvidenceClientError('WALLET_CANARY_EVIDENCE_DIGEST_MISMATCH', 502)
  }
  return evidence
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
 * Reads a sanitized server-generated evidence bundle. The public client-build
 * commit comes from the reviewed bundle itself and is independently checked by
 * CTG One against server-side WALLET_CANARY_CLIENT_COMMIT. No signer address,
 * tx hash, chain outcome or reconciliation evidence can be supplied here.
 */
export async function fetchCanonicalWalletCanaryEvidence(
  accessToken: string,
  intentId: string,
  signal?: AbortSignal,
): Promise<CanonicalWalletCanaryEvidence> {
  const token = accessToken.trim()
  if (!token) throw new WalletCanaryEvidenceClientError('CANONICAL_SESSION_REQUIRED', 401)
  const buildCommit = requireBuildCommit()

  const response = await fetch(getCanonicalWalletIntentEvidenceUrl(intentId), {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      'X-CTG-Wallet-Build-Commit': buildCommit,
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

  return verifyEvidence(parseEvidence(body), buildCommit)
}
