import { inspectCanonicalPrivyOwnership, type CanonicalPrivyOwnershipPreflight } from '@/services/canonicalPrivyOwnershipApi'
import {
  CanonicalWalletApiError,
  fetchCanonicalWalletOverview,
} from '@/services/canonicalWalletApi'
import type { CanonicalWalletOverview } from '@/services/canonicalWalletOverview'

type CanonicalAccessTokenGetter = () => Promise<string | undefined>

type LegacyIdentityExpectation = {
  canonicalUserId: string
  historicalPrivyUserId: string
  historicalWalletAddress: string
}

const POSTCONDITION_CONVERGENCE_DELAYS_MS = [0, 300, 700, 1_500, 2_500] as const

function wait(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve()
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const segments = token.trim().split('.')
    if (segments.length !== 3 || !segments[1]) return null

    const normalized = segments[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=')
    const binary = atob(padded)
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    return asRecord(JSON.parse(new TextDecoder().decode(bytes)) as unknown)
  } catch {
    return null
  }
}

/**
 * Reacquire the current Supabase access token at every trust boundary and pin
 * the ceremony to the CTG One subject that started it. Decoding `sub` here is
 * only a local continuity guard; CTG One still performs cryptographic token
 * verification server-side on every authenticated request.
 */
export async function requireFreshCanonicalAccessToken(
  getAccessToken: CanonicalAccessTokenGetter,
  expectedCanonicalUserId: string,
): Promise<string> {
  const token = (await getAccessToken())?.trim() ?? ''
  if (!token) {
    throw new CanonicalWalletApiError('CANONICAL_SESSION_EXPIRED', 401)
  }

  const payload = decodeJwtPayload(token)
  if (!payload || typeof payload.sub !== 'string' || !payload.sub) {
    throw new CanonicalWalletApiError('CANONICAL_SESSION_INVALID', 401)
  }
  if (payload.sub !== expectedCanonicalUserId) {
    throw new CanonicalWalletApiError('CANONICAL_SESSION_CHANGED', 409)
  }

  return token
}

export function assertLegacyCanonicalIdentityPostcondition(
  overview: CanonicalWalletOverview,
  ownership: CanonicalPrivyOwnershipPreflight,
  expected: LegacyIdentityExpectation,
): void {
  const expectedWallet = expected.historicalWalletAddress.trim().toLowerCase()

  if (
    ownership.state !== 'already_same_principal'
    || ownership.historicalWalletOwnerVerified !== true
  ) {
    throw new CanonicalWalletApiError('CANONICAL_IDENTITY_POSTCONDITION_FAILED', 409)
  }

  if (overview.user.id !== expected.canonicalUserId) {
    throw new CanonicalWalletApiError('CANONICAL_SESSION_CHANGED', 409)
  }

  if (
    overview.identity?.provider !== 'privy'
    || overview.identity.status !== 'verified'
    || overview.identity.linkMode !== 'legacy_preserve'
  ) {
    throw new CanonicalWalletApiError('CANONICAL_IDENTITY_POSTCONDITION_FAILED', 409)
  }

  const verifiedPrimaryLegacyWallets = overview.externalAccounts.filter((account) => (
    account.provider === 'privy'
    && account.chainFamily === 'evm'
    && account.accountKind === 'embedded'
    && account.status === 'verified'
    && account.isPrimary
    && account.legacyPreserved
  ))

  if (
    verifiedPrimaryLegacyWallets.length !== 1
    || verifiedPrimaryLegacyWallets[0].address.toLowerCase() !== expectedWallet
  ) {
    throw new CanonicalWalletApiError('LEGACY_WALLET_PRESERVATION_FAILED', 409)
  }
}

function isRetryablePostconditionError(error: unknown): boolean {
  return error instanceof CanonicalWalletApiError
    && (
      error.code === 'CANONICAL_IDENTITY_POSTCONDITION_FAILED'
      || error.code === 'LEGACY_WALLET_PRESERVATION_FAILED'
    )
}

/**
 * Bounded read-after-write certification for the legacy convergence ceremony.
 * Success is not inferred from HTTP 200 alone: CTG One must prove that the
 * historical Privy principal owns the expected wallet and its canonical read
 * model must expose that exact wallet as the single verified primary legacy
 * embedded account for the same CTG One user. A short bounded convergence
 * window tolerates normal read-model propagation without hiding conflicts.
 */
export async function verifyLegacyCanonicalIdentityPostcondition(
  accessToken: string,
  expected: LegacyIdentityExpectation,
): Promise<void> {
  let lastError: unknown = new CanonicalWalletApiError(
    'CANONICAL_IDENTITY_POSTCONDITION_FAILED',
    409,
  )

  for (const delayMs of POSTCONDITION_CONVERGENCE_DELAYS_MS) {
    await wait(delayMs)

    try {
      const ownership = await inspectCanonicalPrivyOwnership(
        accessToken,
        expected.historicalPrivyUserId,
        expected.historicalWalletAddress,
      )
      const overview = await fetchCanonicalWalletOverview(accessToken)
      assertLegacyCanonicalIdentityPostcondition(overview, ownership, expected)
      return
    } catch (error) {
      if (!isRetryablePostconditionError(error)) throw error
      lastError = error
    }
  }

  throw lastError
}
