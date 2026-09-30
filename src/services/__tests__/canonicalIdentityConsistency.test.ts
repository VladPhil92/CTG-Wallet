import { describe, expect, it } from 'vitest'
import {
  assertLegacyCanonicalIdentityPostcondition,
  requireFreshCanonicalAccessToken,
} from '../canonicalIdentityConsistency'
import type { CanonicalWalletOverview } from '../canonicalWalletOverview'

const CANONICAL_USER_ID = '11111111-2222-3333-4444-555555555555'
const OTHER_USER_ID = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'
const WALLET = '0x1111111111111111111111111111111111111111'

function tokenFor(subject: string) {
  const header = btoa(JSON.stringify({ alg: 'none', typ: 'JWT' }))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
  const payload = btoa(JSON.stringify({ sub: subject }))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
  return `${header}.${payload}.signature`
}

function canonicalOverview(address = WALLET): CanonicalWalletOverview {
  return {
    version: 'ctg-wallet-overview-v2',
    asOf: '2026-09-30T17:00:00.000Z',
    user: {
      id: CANONICAL_USER_ID,
      kycStatus: 'verified',
    },
    balance: {
      accountId: 'cop-account',
      currency: 'COP',
      availableBalanceCents: 0,
      authority: 'ctg_ledger_v2',
      journalPostingEnabled: false,
      updatedAt: '2026-09-30T17:00:00.000Z',
    },
    identity: {
      provider: 'privy',
      status: 'verified',
      linkMode: 'legacy_preserve',
      linkedAt: '2026-09-30T17:00:00.000Z',
      verifiedAt: '2026-09-30T17:00:00.000Z',
    },
    externalAccounts: [{
      id: 'wallet-account',
      provider: 'privy',
      chainFamily: 'evm',
      accountKind: 'embedded',
      address,
      status: 'verified',
      isPrimary: true,
      legacyPreserved: true,
      verifiedAt: '2026-09-30T17:00:00.000Z',
    }],
    activity: [],
    capabilities: {
      copBalanceRead: true,
      walletIdentityRead: true,
      activityRead: true,
      journalPosting: false,
      moneyMovement: false,
      blockchainBalances: false,
      investmentPositions: false,
      copTopUp: false,
    },
  }
}

describe('canonical identity final consistency boundary', () => {
  it('accepts a newly reacquired token only when its subject is pinned to the ceremony user', async () => {
    const token = tokenFor(CANONICAL_USER_ID)
    await expect(requireFreshCanonicalAccessToken(async () => token, CANONICAL_USER_ID))
      .resolves.toBe(token)
  })

  it('fails closed when the CTG One session disappears or changes user during the ceremony', async () => {
    await expect(requireFreshCanonicalAccessToken(async () => undefined, CANONICAL_USER_ID))
      .rejects.toMatchObject({ code: 'CANONICAL_SESSION_EXPIRED', status: 401 })

    await expect(requireFreshCanonicalAccessToken(async () => tokenFor(OTHER_USER_ID), CANONICAL_USER_ID))
      .rejects.toMatchObject({ code: 'CANONICAL_SESSION_CHANGED', status: 409 })
  })

  it('requires server ownership and the exact historical wallet in the canonical read model', () => {
    expect(() => assertLegacyCanonicalIdentityPostcondition(
      canonicalOverview(),
      {
        state: 'already_same_principal',
        historicalWalletOwnerVerified: true,
      },
      {
        canonicalUserId: CANONICAL_USER_ID,
        historicalPrivyUserId: 'did:privy:historical',
        historicalWalletAddress: WALLET,
      },
    )).not.toThrow()

    expect(() => assertLegacyCanonicalIdentityPostcondition(
      canonicalOverview('0x2222222222222222222222222222222222222222'),
      {
        state: 'already_same_principal',
        historicalWalletOwnerVerified: true,
      },
      {
        canonicalUserId: CANONICAL_USER_ID,
        historicalPrivyUserId: 'did:privy:historical',
        historicalWalletAddress: WALLET,
      },
    )).toThrowError(expect.objectContaining({
      code: 'LEGACY_WALLET_PRESERVATION_FAILED',
      status: 409,
    }))
  })
})
