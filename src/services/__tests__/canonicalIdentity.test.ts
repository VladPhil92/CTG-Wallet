import { describe, expect, it } from 'vitest'
import {
  assertCanonicalWalletAddress,
  buildCanonicalIdentityEnvelope,
  CanonicalIdentityError,
  normalizeEvmAddress,
  resolveVerifiedPrimaryPrivyEvmWallet,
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

  it('accepts the active signer only when it matches the canonical wallet address', () => {
    expect(() => assertCanonicalWalletAddress(
      LEGACY_WALLET.toLowerCase(),
      LEGACY_WALLET,
    )).not.toThrow()
  })

  it('fails closed when the active signer differs from the canonical wallet address', () => {
    expectCanonicalError(() => assertCanonicalWalletAddress(
      '0x1111111111111111111111111111111111111111',
      LEGACY_WALLET,
    ), 'LEGACY_WALLET_MISMATCH')
  })

  it('resolves exactly one verified primary Privy EVM account', () => {
    const account = resolveVerifiedPrimaryPrivyEvmWallet([
      {
        provider: 'external',
        chainFamily: 'evm',
        address: '0x2222222222222222222222222222222222222222',
        status: 'verified',
        isPrimary: false,
        legacyPreserved: false,
      },
      {
        provider: 'privy',
        chainFamily: 'evm',
        address: LEGACY_WALLET,
        status: 'verified',
        isPrimary: true,
        legacyPreserved: true,
      },
    ])

    expect(account.address).toBe(LEGACY_WALLET)
    expect(account.legacyPreserved).toBe(true)
  })

  it('blocks signing when no verified primary Privy EVM account exists', () => {
    expectCanonicalError(() => resolveVerifiedPrimaryPrivyEvmWallet([
      {
        provider: 'privy',
        chainFamily: 'evm',
        address: LEGACY_WALLET,
        status: 'pending',
        isPrimary: true,
        legacyPreserved: true,
      },
    ]), 'CANONICAL_WALLET_NOT_LINKED')
  })

  it('blocks signing when more than one verified primary Privy EVM account exists', () => {
    expectCanonicalError(() => resolveVerifiedPrimaryPrivyEvmWallet([
      {
        provider: 'privy',
        chainFamily: 'evm',
        address: LEGACY_WALLET,
        status: 'verified',
        isPrimary: true,
        legacyPreserved: true,
      },
      {
        provider: 'privy',
        chainFamily: 'evm',
        address: '0x3333333333333333333333333333333333333333',
        status: 'verified',
        isPrimary: true,
        legacyPreserved: false,
      },
    ]), 'CANONICAL_WALLET_AMBIGUOUS')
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
