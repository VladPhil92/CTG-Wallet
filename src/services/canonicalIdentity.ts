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

export class CanonicalIdentityError extends Error {
  constructor(
    public readonly code:
      | 'INVALID_CANONICAL_USER_ID'
      | 'INVALID_PRIVY_USER_ID'
      | 'INVALID_EVM_ADDRESS'
      | 'INVALID_LEGACY_EVM_ADDRESS'
      | 'LEGACY_WALLET_MISMATCH',
    message: string,
  ) {
    super(message)
    this.name = 'CanonicalIdentityError'
  }
}

export function normalizeEvmAddress(address: string): string {
  return address.trim().toLowerCase()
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

  if (expectedLegacy && !EVM_ADDRESS_RE.test(expectedLegacy)) {
    throw new CanonicalIdentityError(
      'INVALID_LEGACY_EVM_ADDRESS',
      'The expected legacy wallet address is invalid.',
    )
  }

  if (
    expectedLegacy &&
    normalizeEvmAddress(expectedLegacy) !== normalizeEvmAddress(walletAddress)
  ) {
    throw new CanonicalIdentityError(
      'LEGACY_WALLET_MISMATCH',
      'The active wallet does not match the recorded legacy CTG wallet. Migration must stop for operator review.',
    )
  }

  return {
    canonicalCtgUserId,
    privyUserId,
    walletAddress,
    legacyPreserved: Boolean(expectedLegacy),
  }
}
