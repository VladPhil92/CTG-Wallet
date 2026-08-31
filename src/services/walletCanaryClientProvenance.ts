import { getCanonicalWalletIntentCanaryClientUrl } from '@/config/ctgOne'
import { CanonicalWalletApiError } from '@/services/canonicalWalletApi'

export const WALLET_CANARY_CLIENT_VERSION = 'ctg-wallet-canary-client-v1' as const

const GIT_COMMIT_RE = /^[0-9a-f]{40}$/
const BUILD_COMMIT = import.meta.env.VITE_CTG_WALLET_BUILD_COMMIT?.trim().toLowerCase() ?? ''

export interface CanonicalWalletCanaryClientBinding {
  version: typeof WALLET_CANARY_CLIENT_VERSION
  replayed: boolean
  intentId: string
  clientCommitSha: string
  boundAt: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function getCanonicalWalletBuildCommitSha(): string {
  if (!GIT_COMMIT_RE.test(BUILD_COMMIT)) {
    throw new CanonicalWalletApiError('WALLET_CANARY_CLIENT_BUILD_PROVENANCE_REQUIRED', 503)
  }
  return BUILD_COMMIT
}

async function readApiError(response: Response): Promise<CanonicalWalletApiError> {
  let code = 'WALLET_CANARY_CLIENT_BIND_FAILED'
  try {
    const body = await response.json() as { error?: unknown }
    if (typeof body.error === 'string' && body.error) code = body.error
  } catch {
    // Preserve fail-closed fallback for non-JSON upstream responses.
  }
  return new CanonicalWalletApiError(code, response.status)
}

/**
 * Binds the immutable reviewed client commit to an already-authorized intent.
 * The server independently compares this public build SHA with its reviewed
 * WALLET_CANARY_CLIENT_COMMIT_SHA configuration and only persists it while the
 * intent has no external transaction state. This function never obtains a
 * provider/signer and never accepts transaction authority fields.
 */
export async function bindCanonicalWalletCanaryClient(
  accessToken: string,
  intentId: string,
  signal?: AbortSignal,
): Promise<CanonicalWalletCanaryClientBinding> {
  const token = accessToken.trim()
  if (!token) throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)
  const clientCommitSha = getCanonicalWalletBuildCommitSha()

  const response = await fetch(getCanonicalWalletIntentCanaryClientUrl(intentId), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      version: WALLET_CANARY_CLIENT_VERSION,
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
    throw new CanonicalWalletApiError('WALLET_CANARY_CLIENT_CONTRACT_VIOLATION', 502)
  }

  if (
    !isRecord(body)
    || body.version !== WALLET_CANARY_CLIENT_VERSION
    || typeof body.replayed !== 'boolean'
    || body.intentId !== intentId
    || body.clientCommitSha !== clientCommitSha
    || typeof body.boundAt !== 'string'
    || Number.isNaN(Date.parse(body.boundAt))
  ) {
    throw new CanonicalWalletApiError('WALLET_CANARY_CLIENT_CONTRACT_VIOLATION', 502)
  }

  return {
    version: WALLET_CANARY_CLIENT_VERSION,
    replayed: body.replayed,
    intentId,
    clientCommitSha,
    boundAt: body.boundAt,
  }
}
