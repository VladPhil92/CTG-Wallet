import { describe, expect, it } from 'vitest'
import type { CanonicalWalletOverview } from '@/services/canonicalWalletOverview'
import { resolveWalletCapabilityPolicy } from '@/services/walletCapabilityPolicy'

function overview(overrides: Partial<CanonicalWalletOverview> = {}): CanonicalWalletOverview {
  return {
    version: 'ctg-wallet-overview-v2',
    asOf: '2026-08-31T12:00:00.000Z',
    user: { id: '00000000-0000-4000-8000-000000000001', kycStatus: 'verified' },
    balance: {
      accountId: 'wallet-account',
      currency: 'COP',
      availableBalanceCents: 0,
      authority: 'ctg_ledger_v2',
      journalPostingEnabled: true,
      updatedAt: '2026-08-31T12:00:00.000Z',
    },
    identity: {
      provider: 'privy',
      status: 'verified',
      linkMode: 'new',
      linkedAt: '2026-08-31T12:00:00.000Z',
      verifiedAt: '2026-08-31T12:00:00.000Z',
    },
    externalAccounts: [{
      id: 'evm-primary',
      provider: 'privy',
      chainFamily: 'evm',
      accountKind: 'embedded',
      address: '0x1111111111111111111111111111111111111111',
      status: 'verified',
      isPrimary: true,
      legacyPreserved: false,
      verifiedAt: '2026-08-31T12:00:00.000Z',
    }],
    copTopUp: {
      currency: 'COP',
      submissionMode: 'ctg_one_web',
      path: '/dashboard/depositos',
      rails: ['bre_b_qr'],
      requiresKyc: true,
    },
    activity: [],
    capabilities: {
      copBalanceRead: true,
      walletIdentityRead: true,
      activityRead: true,
      journalPosting: true,
      moneyMovement: false,
      blockchainBalances: true,
      investmentPositions: false,
      copTopUp: true,
    },
    ...overrides,
  }
}

describe('resolveWalletCapabilityPolicy', () => {
  it('fails closed without a canonical overview', () => {
    const policy = resolveWalletCapabilityPolicy(undefined)
    expect(policy.sendCrypto.availability).toBe('unavailable')
    expect(policy.receiveCrypto.availability).toBe('unavailable')
    expect(policy.copTopUp.availability).toBe('unavailable')
    expect(policy.offrampCrypto.availability).toBe('unavailable')
    expect(policy.swapCrypto.availability).toBe('read_only')
  })

  it('enables only non-money-movement actions certified by the overview', () => {
    const policy = resolveWalletCapabilityPolicy(overview())
    expect(policy.copTopUp.availability).toBe('enabled')
    expect(policy.receiveCrypto.availability).toBe('enabled')
    expect(policy.sendCrypto.availability).toBe('unavailable')
    expect(policy.buyCrypto.availability).toBe('unavailable')
    expect(policy.offrampCrypto.availability).toBe('unavailable')
  })

  it('exposes crypto send only as a controlled canary surface', () => {
    const policy = resolveWalletCapabilityPolicy(overview(), {
      canaryBuild: true,
      broadcastEnabled: false,
    })
    expect(policy.sendCrypto.availability).toBe('controlled')
    expect(policy.sendCrypto.reason).toContain('broadcast')
  })

  it('closes COP top-up when KYC is not verified', () => {
    const policy = resolveWalletCapabilityPolicy(overview({
      user: { id: '00000000-0000-4000-8000-000000000001', kycStatus: 'pending' },
    }))
    expect(policy.copTopUp.availability).toBe('unavailable')
  })
})
