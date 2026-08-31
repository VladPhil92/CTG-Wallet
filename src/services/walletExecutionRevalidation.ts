import { getCanonicalWalletIntentExecutionRevalidationUrl } from '@/config/ctgOne'
import {
  CanonicalWalletApiError,
  type CanonicalWalletIntentAuthorizationResult,
} from '@/services/canonicalWalletApi'
import { assertCanonicalWalletCanaryReadyForExecution } from '@/services/walletCanaryPreflight'
import { parseCanonicalWalletIntent } from '@/services/walletIntentContract'

const WALLET_AUTHORIZATION_VERSION = 'ctg-wallet-authorization-v1' as const
const EVM_ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/
const SHA256_RE = /^[0-9a-f]{64}$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function readApiError(response: Response): Promise<CanonicalWalletApiError> {
  let code = 'WALLET_EXECUTION_REVALIDATION_FAILED'
  try {
    const body = await response.json() as { error?: unknown }
    if (typeof body.error === 'string' && body.error) code = body.error
  } catch {
    // Keep the fail-closed generic code when the response is not JSON.
  }
  return new CanonicalWalletApiError(code, response.status)
}

/**
 * Runs CTG One's read-only canary readiness preflight and then replays the
 * already-durable authorization against the server-only execution gate before
 * the reviewed client obtains a Privy provider/signer.
 *
 * Neither call creates new financial evidence or accepts a client-selected
 * chain outcome. The authorization replay must return the exact same durable
 * evidence or the client refuses to broadcast.
 */
export async function revalidateCanonicalWalletExecution(
  accessToken: string,
  authorization: CanonicalWalletIntentAuthorizationResult,
  expectedWalletAddress: string,
  signal?: AbortSignal,
): Promise<CanonicalWalletIntentAuthorizationResult> {
  const token = accessToken.trim()
  if (!token) throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)

  const original = authorization.intent
  if (original.status !== 'authorized' || original.kind !== 'crypto_send') {
    throw new CanonicalWalletApiError('WALLET_EXECUTION_INTENT_NOT_AUTHORIZED', 409)
  }

  const walletAddress = expectedWalletAddress.trim().toLowerCase()
  if (!EVM_ADDRESS_RE.test(walletAddress)) {
    throw new CanonicalWalletApiError('WALLET_EXECUTION_EXPECTED_WALLET_INVALID', 400)
  }
  if (authorization.authorizedWalletAddress.toLowerCase() !== walletAddress) {
    throw new CanonicalWalletApiError('WALLET_EXECUTION_WALLET_MISMATCH', 409)
  }

  // First server checkpoint: independently verify runtime schema, current
  // canary membership, verified primary Privy identity, Polygon RPC health and
  // native gas availability. This service does not obtain a wallet provider.
  await assertCanonicalWalletCanaryReadyForExecution(token, signal)

  // Second server checkpoint: re-evaluate the current kill-switch/allowlist and
  // require byte-for-byte equivalent durable authorization evidence. A mode
  // change between preflight and this request therefore still fails closed.
  const response = await fetch(getCanonicalWalletIntentExecutionRevalidationUrl(original.id), {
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

  if (!response.ok) throw await readApiError(response)

  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new CanonicalWalletApiError('WALLET_EXECUTION_REVALIDATION_CONTRACT_VIOLATION', 502)
  }

  if (
    !isRecord(body)
    || body.version !== WALLET_AUTHORIZATION_VERSION
    || body.replayed !== true
    || typeof body.authorizedAt !== 'string'
    || typeof body.authorizedWalletAddress !== 'string'
    || typeof body.simulationDigestSha256 !== 'string'
  ) {
    throw new CanonicalWalletApiError('WALLET_EXECUTION_REVALIDATION_CONTRACT_VIOLATION', 502)
  }

  let intent
  try {
    intent = parseCanonicalWalletIntent(body.intent)
  } catch {
    throw new CanonicalWalletApiError('WALLET_EXECUTION_REVALIDATION_CONTRACT_VIOLATION', 502)
  }

  const returnedWallet = body.authorizedWalletAddress.toLowerCase()
  const returnedDigest = body.simulationDigestSha256.toLowerCase()
  const originalDigest = authorization.simulationDigestSha256.toLowerCase()

  if (
    returnedWallet !== walletAddress
    || !SHA256_RE.test(returnedDigest)
    || returnedDigest !== originalDigest
    || body.authorizedAt !== authorization.authorizedAt
    || intent.id !== original.id
    || intent.canonicalUserId !== original.canonicalUserId
    || intent.status !== 'authorized'
    || intent.kind !== original.kind
    || intent.rail !== original.rail
    || intent.chainId !== original.chainId
    || intent.assetSymbol !== original.assetSymbol
    || intent.amountBaseUnits !== original.amountBaseUnits
    || intent.amountCents !== original.amountCents
    || intent.destinationAddress?.toLowerCase() !== original.destinationAddress?.toLowerCase()
    || intent.idempotencyKey !== original.idempotencyKey
    || intent.txHash !== null
    || intent.externalReference !== null
    || intent.settledAt !== null
  ) {
    throw new CanonicalWalletApiError('WALLET_EXECUTION_REVALIDATION_CONTRACT_VIOLATION', 502)
  }

  return {
    version: WALLET_AUTHORIZATION_VERSION,
    intent,
    replayed: true,
    authorizedAt: body.authorizedAt,
    authorizedWalletAddress: returnedWallet,
    simulationDigestSha256: returnedDigest,
  }
}
