import { describe, expect, it } from 'vitest'
import {
  buildCanonicalIdentityEnvelope,
  CanonicalIdentityError,
  normalizeEvmAddress,
} from '../canonicalIdentity'

const CTG_USER_ID = '123e4567-e89b-42d3-a456-426614174000'
const PRIVY_USER_ID = 'did:privy:legacy-user-001'
const LEGACY_WALLET = '0x742d35Cc6634C0532925a3b8D4C9E5d4b2C1a8F1'

function expectCanonicalError(
  fn: () => unknown,
  code: CanonicalIdentityError['code'],
) {
  try {
    fn()
    throw new Error(`Expected CanonicalIdentityError(${code})`)
  } catch (error) {
    expect(error).toBeInstanceOf(CanonicalIdentityError)
    expect((error as CanonicalIdentityError).code).toBe(code)
  }
}

describe('canonicalIdentity convergence guard', () => {
  it('keeps canonical CTG identity separate from the Privy provider identity', () => {
    const identity = buildCanonicalIdentityEnvelope({
      canonicalCtgUserId: CTG_USER_ID,
      privyUserId: PRIVY_USER_ID,
      walletAddress: LEGACY_WALLET,
    })

    expect(identity.canonicalCtgUserId).toBe(CTG_USER_ID)
    expect(identity.privyUserId).toBe(PRIVY_USER_ID)
    expect(identity.canonicalCtgUserId).not.toBe(identity.privyUserId)
    expect(identity.legacyPreserved).toBe(false)
  })

  it('preserves a legacy EVM wallet when the address only differs by case', () => {
    const identity = buildCanonicalIdentityEnvelope({
      canonicalCtgUserId: CTG_USER_ID,
      privyUserId: PRIVY_USER_ID,
      walletAddress: LEGACY_WALLET.toLowerCase(),
      expectedLegacyWalletAddress: LEGACY_WALLET,
    })

    expect(identity.walletAddress).toBe(LEGACY_WALLET.toLowerCase())
    expect(identity.legacyPreserved).toBe(true)
    expect(normalizeEvmAddress(identity.walletAddress)).toBe(normalizeEvmAddress(LEGACY_WALLET))
  })

  it('fails closed when Privy returns a different wallet than the recorded legacy wallet', () => {
    expectCanonicalError(() => buildCanonicalIdentityEnvelope({
      canonicalCtgUserId: CTG_USER_ID,
      privyUserId: PRIVY_USER_ID,
      walletAddress: '0x1111111111111111111111111111111111111111',
      expectedLegacyWalletAddress: LEGACY_WALLET,
    }), 'LEGACY_WALLET_MISMATCH')
  })

  it('rejects a missing/non-UUID canonical CTG user identifier', () => {
    expectCanonicalError(() => buildCanonicalIdentityEnvelope({
      canonicalCtgUserId: PRIVY_USER_ID,
      privyUserId: PRIVY_USER_ID,
      walletAddress: LEGACY_WALLET,
    }), 'INVALID_CANONICAL_USER_ID')
  })

  it('rejects a missing Privy provider identity', () => {
    expectCanonicalError(() => buildCanonicalIdentityEnvelope({
      canonicalCtgUserId: CTG_USER_ID,
      privyUserId: '',
      walletAddress: LEGACY_WALLET,
    }), 'INVALID_PRIVY_USER_ID')
  })

  it('rejects invalid current and legacy EVM addresses', () => {
    expectCanonicalError(() => buildCanonicalIdentityEnvelope({
      canonicalCtgUserId: CTG_USER_ID,
      privyUserId: PRIVY_USER_ID,
      walletAddress: '0x1234',
    }), 'INVALID_EVM_ADDRESS')

    expectCanonicalError(() => buildCanonicalIdentityEnvelope({
      canonicalCtgUserId: CTG_USER_ID,
      privyUserId: PRIVY_USER_ID,
      walletAddress: LEGACY_WALLET,
      expectedLegacyWalletAddress: 'not-an-address',
    }), 'INVALID_LEGACY_EVM_ADDRESS')
  })
})
