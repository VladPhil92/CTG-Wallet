import { CTG_ONE_POLYGON_CHAIN_ID, getCanonicalWalletCanaryPreflightUrl } from '@/config/ctgOne'
import { CanonicalWalletApiError } from '@/services/canonicalWalletApi'
import { getCanonicalWalletBuildCommitSha } from '@/services/walletCanaryClientProvenance'

export const WALLET_CANARY_PREFLIGHT_VERSION = 'ctg-wallet-canary-preflight-v1' as const

type CanaryPreflightStatus = 'blocked' | 'ready_for_activation' | 'ready_for_canary_execution'

type CanaryPreflightResponse = {
  version: typeof WALLET_CANARY_PREFLIGHT_VERSION
  status: CanaryPreflightStatus
  readyForActivation: boolean
  readyForCanaryExecution: boolean
  executionMode: 'disabled' | 'canary'
  checks: {
    schemaCompatible: boolean
    canaryUserConfigured: boolean
    canaryGuardrailsConfigured: boolean
    reviewedClientCommit: boolean
    verifiedPrimaryPrivyWallet: boolean
    polygonRpcHealthy: boolean
    polygonChainId: number | null
    nativeGasBalanceAvailable: boolean
    minConfirmations: number | null
    observedBlockNumber: number | null
  }
  blockers: string[]
  nextAction: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function readApiError(response: Response): Promise<CanonicalWalletApiError> {
  let code = 'WALLET_CANARY_PREFLIGHT_FAILED'
  try {
    const body = await response.json() as { error?: unknown; blocker?: unknown }
    if (typeof body.error === 'string' && body.error) code = body.error
    else if (typeof body.blocker === 'string' && body.blocker) code = body.blocker
  } catch {
    // Preserve fail-closed fallback when the upstream body is not JSON.
  }
  return new CanonicalWalletApiError(code, response.status)
}

function parseChecks(value: unknown): CanaryPreflightResponse['checks'] {
  if (!isRecord(value)) throw new CanonicalWalletApiError('WALLET_CANARY_PREFLIGHT_CONTRACT_VIOLATION', 502)

  const minConfirmations = value.minConfirmations
  const observedBlockNumber = value.observedBlockNumber
  const polygonChainId = value.polygonChainId

  if (
    typeof value.schemaCompatible !== 'boolean'
    || typeof value.canaryUserConfigured !== 'boolean'
    || typeof value.canaryGuardrailsConfigured !== 'boolean'
    || typeof value.reviewedClientCommit !== 'boolean'
    || typeof value.verifiedPrimaryPrivyWallet !== 'boolean'
    || typeof value.polygonRpcHealthy !== 'boolean'
    || typeof value.nativeGasBalanceAvailable !== 'boolean'
    || (polygonChainId !== null && (!Number.isSafeInteger(polygonChainId) || Number(polygonChainId) <= 0))
    || (minConfirmations !== null && (!Number.isSafeInteger(minConfirmations) || Number(minConfirmations) < 1 || Number(minConfirmations) > 256))
    || (observedBlockNumber !== null && (!Number.isSafeInteger(observedBlockNumber) || Number(observedBlockNumber) < 1))
  ) {
    throw new CanonicalWalletApiError('WALLET_CANARY_PREFLIGHT_CONTRACT_VIOLATION', 502)
  }

  return {
    schemaCompatible: value.schemaCompatible,
    canaryUserConfigured: value.canaryUserConfigured,
    canaryGuardrailsConfigured: value.canaryGuardrailsConfigured,
    reviewedClientCommit: value.reviewedClientCommit,
    verifiedPrimaryPrivyWallet: value.verifiedPrimaryPrivyWallet,
    polygonRpcHealthy: value.polygonRpcHealthy,
    polygonChainId: polygonChainId as number | null,
    nativeGasBalanceAvailable: value.nativeGasBalanceAvailable,
    minConfirmations: minConfirmations as number | null,
    observedBlockNumber: observedBlockNumber as number | null,
  }
}

async function fetchCanonicalWalletCanaryPreflight(
  accessToken: string,
  signal?: AbortSignal,
): Promise<CanaryPreflightResponse> {
  const token = accessToken.trim()
  if (!token) throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)
  const clientCommitSha = getCanonicalWalletBuildCommitSha()

  const response = await fetch(getCanonicalWalletCanaryPreflightUrl(), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      version: WALLET_CANARY_PREFLIGHT_VERSION,
      clientCommitSha,
    }),
    cache: 'no-store',
    credentials: 'omit',
    signal,
  })

  if (!response.ok) throw await readApiError(response)

  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new CanonicalWalletApiError('WALLET_CANARY_PREFLIGHT_CONTRACT_VIOLATION', 502)
  }

  if (
    !isRecord(body)
    || body.version !== WALLET_CANARY_PREFLIGHT_VERSION
    || !['blocked', 'ready_for_activation', 'ready_for_canary_execution'].includes(String(body.status))
    || typeof body.readyForActivation !== 'boolean'
    || typeof body.readyForCanaryExecution !== 'boolean'
    || (body.executionMode !== 'disabled' && body.executionMode !== 'canary')
    || !Array.isArray(body.blockers)
    || body.blockers.some((value) => typeof value !== 'string')
    || typeof body.nextAction !== 'string'
  ) {
    throw new CanonicalWalletApiError('WALLET_CANARY_PREFLIGHT_CONTRACT_VIOLATION', 502)
  }

  return {
    version: WALLET_CANARY_PREFLIGHT_VERSION,
    status: body.status as CanaryPreflightStatus,
    readyForActivation: body.readyForActivation,
    readyForCanaryExecution: body.readyForCanaryExecution,
    executionMode: body.executionMode,
    checks: parseChecks(body.checks),
    blockers: body.blockers as string[],
    nextAction: body.nextAction,
  }
}

function assertSharedCanaryPrerequisites(parsed: CanaryPreflightResponse) {
  const checks = parsed.checks
  if (
    !checks.schemaCompatible
    || !checks.canaryUserConfigured
    || !checks.canaryGuardrailsConfigured
    || !checks.reviewedClientCommit
    || !checks.verifiedPrimaryPrivyWallet
    || !checks.polygonRpcHealthy
    || checks.polygonChainId !== CTG_ONE_POLYGON_CHAIN_ID
    || !checks.nativeGasBalanceAvailable
    || checks.minConfirmations === null
    || checks.observedBlockNumber === null
    || parsed.blockers.length !== 0
  ) {
    throw new CanonicalWalletApiError('WALLET_CANARY_PREFLIGHT_NOT_READY', 409)
  }
}

/**
 * Canary builds must pass authenticated infrastructure/identity/client readiness
 * plus server-certified exposure guardrails before the first Privy EIP-1193
 * provider is obtained. In the staging step, either a fully prepared disabled
 * server (`ready_for_activation`) or an active canary (`ready_for_canary_execution`)
 * is acceptable; neither state grants signing by itself.
 */
export async function assertCanonicalWalletCanaryReadyForProviderAccess(
  accessToken: string,
  signal?: AbortSignal,
): Promise<CanaryPreflightResponse> {
  const parsed = await fetchCanonicalWalletCanaryPreflight(accessToken, signal)
  assertSharedCanaryPrerequisites(parsed)

  const activationReady = parsed.status === 'ready_for_activation'
    && parsed.readyForActivation
    && !parsed.readyForCanaryExecution
    && parsed.executionMode === 'disabled'
  const executionReady = parsed.status === 'ready_for_canary_execution'
    && !parsed.readyForActivation
    && parsed.readyForCanaryExecution
    && parsed.executionMode === 'canary'

  if (!activationReady && !executionReady) {
    throw new CanonicalWalletApiError('WALLET_CANARY_PROVIDER_PREFLIGHT_NOT_READY', 409)
  }

  return parsed
}

/**
 * Final execution preflight: immediately before authorization replay/signing,
 * CTG One must report the same shared prerequisites, active canary mode and
 * server-certified exposure guardrails.
 */
export async function assertCanonicalWalletCanaryReadyForExecution(
  accessToken: string,
  signal?: AbortSignal,
): Promise<CanaryPreflightResponse> {
  const parsed = await fetchCanonicalWalletCanaryPreflight(accessToken, signal)
  assertSharedCanaryPrerequisites(parsed)

  if (
    parsed.status !== 'ready_for_canary_execution'
    || parsed.readyForActivation
    || !parsed.readyForCanaryExecution
    || parsed.executionMode !== 'canary'
  ) {
    throw new CanonicalWalletApiError('WALLET_CANARY_PREFLIGHT_NOT_READY', 409)
  }

  return parsed
}
