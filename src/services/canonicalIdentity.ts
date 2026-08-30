const SUPABASE_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const EVM_ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/

export interface CanonicalIdentityInput {
  canonicalCtgUserId: string
  privyUserId: string
  walletAddress: string
  expectedLegacyWalletAddress?: string | null
}

export interface CanonicalIdentityEnvelope {
  canonicalCtgUserId: string
  privyUserId: string
  walletAddress: string
  legacyPreserved: boolean
}

export interface CanonicalWalletAccountCandidate {
  provider: 'privy' | 'external'
  chainFamily: 'evm' | 'bitcoin'
  address: string
  status: 'pending' | 'verified' | 'revoked'
  isPrimary: boolean
  legacyPreserved: boolean
}

export class CanonicalIdentityError extends Error {
  constructor(
    public readonly code:
      | 'INVALID_CANONICAL_USER_ID'
      | 'INVALID_PRIVY_USER_ID'
      | 'INVALID_EVM_ADDRESS'
      | 'INVALID_LEGACY_EVM_ADDRESS'
      | 'LEGACY_WALLET_MISMATCH'
      | 'CANONICAL_WALLET_NOT_LINKED'
      | 'CANONICAL_WALLET_AMBIGUOUS'
      | 'CANONICAL_WALLET_UNAVAILABLE',
    message: string,
  ) {
    super(message)
    this.name = 'CanonicalIdentityError'
  }
}

export function normalizeEvmAddress(address: string): string {
  return address.trim().toLowerCase()
}

export function assertCanonicalWalletAddress(
  activeWalletAddress: string,
  expectedCanonicalWalletAddress: string,
): void {
  const active = activeWalletAddress.trim()
  const expected = expectedCanonicalWalletAddress.trim()

  if (!EVM_ADDRESS_RE.test(active)) {
    throw new CanonicalIdentityError(
      'INVALID_EVM_ADDRESS',
      'A valid active EVM wallet address is required.',
    )
  }

  if (!EVM_ADDRESS_RE.test(expected)) {
    throw new CanonicalIdentityError(
      'INVALID_LEGACY_EVM_ADDRESS',
      'The canonical linked EVM wallet address is invalid.',
    )
  }

  if (normalizeEvmAddress(active) !== normalizeEvmAddress(expected)) {
    throw new CanonicalIdentityError(
      'LEGACY_WALLET_MISMATCH',
      'The active Privy wallet does not match the canonical CTG wallet. Signing must stop for operator review.',
    )
  }
}

export function resolveVerifiedPrimaryPrivyEvmWallet(
  externalAccounts: readonly CanonicalWalletAccountCandidate[],
): CanonicalWalletAccountCandidate {
  const candidates = externalAccounts.filter(account =>
    account.provider === 'privy' &&
    account.chainFamily === 'evm' &&
    account.isPrimary &&
    account.status === 'verified',
  )

  if (candidates.length === 0) {
    throw new CanonicalIdentityError(
      'CANONICAL_WALLET_NOT_LINKED',
      'No verified primary Privy EVM wallet is linked to the canonical CTG identity.',
    )
  }

  if (candidates.length > 1) {
    throw new CanonicalIdentityError(
      'CANONICAL_WALLET_AMBIGUOUS',
      'More than one verified primary Privy EVM wallet is linked to the canonical CTG identity. Signing must stop for operator review.',
    )
  }

  return candidates[0]
}

export function buildCanonicalIdentityEnvelope(
  input: CanonicalIdentityInput,
): CanonicalIdentityEnvelope {
  const canonicalCtgUserId = input.canonicalCtgUserId.trim()
  const privyUserId = input.privyUserId.trim()
  const walletAddress = input.walletAddress.trim()

  if (!SUPABASE_UUID_RE.test(canonicalCtgUserId)) {
    throw new CanonicalIdentityError(
      'INVALID_CANONICAL_USER_ID',
      'A valid canonical CTG/Supabase user UUID is required.',
    )
  }

  if (privyUserId.length < 3) {
    throw new CanonicalIdentityError(
      'INVALID_PRIVY_USER_ID',
      'A valid linked Privy user identifier is required.',
    )
  }

  if (!EVM_ADDRESS_RE.test(walletAddress)) {
    throw new CanonicalIdentityError(
      'INVALID_EVM_ADDRESS',
      'A valid EVM wallet address is required.',
    )
  }

  const expectedLegacy = input.expectedLegacyWalletAddress?.trim() || null

  if (expectedLegacy) {
    assertCanonicalWalletAddress(walletAddress, expectedLegacy)
  }

  return {
    canonicalCtgUserId,
    privyUserId,
    walletAddress,
    legacyPreserved: Boolean(expectedLegacy),
  }
}
