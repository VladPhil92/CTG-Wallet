import { describe, expect, it } from 'vitest'
import type { CanonicalWalletOverview } from '@/services/canonicalWalletOverview'
import { buildCopTopUpReadiness } from '@/services/copTopUpReadiness'

const overview: CanonicalWalletOverview = {
  version: 'ctg-wallet-overview-v2',
  asOf: '2026-09-01T02:40:00.000Z',
  user: {
    id: '10000000-0000-4000-8000-000000000001',
    kycStatus: 'verified',
  },
  balance: {
    accountId: 'cop-ledger-account',
    currency: 'COP',
    availableBalanceCents: 0,
    authority: 'ctg_ledger_v2',
    journalPostingEnabled: true,
    updatedAt: '2026-09-01T02:40:00.000Z',
  },
  identity: {
    provider: 'privy',
    status: 'verified',
    linkMode: 'legacy_preserve',
    linkedAt: '2026-09-01T02:30:00.000Z',
    verifiedAt: '2026-09-01T02:31:00.000Z',
  },
  externalAccounts: [
    {
      id: 'wallet-account-1',
      provider: 'privy',
      chainFamily: 'evm',
      accountKind: 'embedded',
      address: '0x1111111111111111111111111111111111111111',
      status: 'verified',
      isPrimary: true,
      legacyPreserved: true,
      verifiedAt: '2026-09-01T02:31:00.000Z',
    },
  ],
  copTopUp: {
    currency: 'COP',
    submissionMode: 'ctg_one_web',
    path: '/dashboard/depositos',
    rails: ['bank_transfer', 'bre_b_qr'],
    requiresKyc: true,
  },
  activity: [],
  capabilities: {
    copBalanceRead: true,
    walletIdentityRead: true,
    activityRead: true,
    journalPosting: true,
    moneyMovement: false,
    blockchainBalances: false,
    investmentPositions: false,
    copTopUp: true,
  },
}

describe('buildCopTopUpReadiness', () => {
  it('permits only the canonical CTG One Web handoff when every prerequisite is verified', () => {
    const readiness = buildCopTopUpReadiness(overview)

    expect(readiness.ready).toBe(true)
    expect(readiness.blockingCodes).toEqual([])
    expect(readiness.handoffUrl).toBe('https://ctgone.com/dashboard/depositos')
    expect(readiness.rails).toEqual(['bank_transfer', 'bre_b_qr'])
  })

  it('fails closed when KYC is not verified', () => {
    const readiness = buildCopTopUpReadiness({
      ...overview,
      user: { ...overview.user, kycStatus: 'pending' },
    })

    expect(readiness.ready).toBe(false)
    expect(readiness.handoffUrl).toBeNull()
    expect(readiness.blockingCodes).toContain('kyc')
  })

  it('fails closed when the canonical wallet identity is missing', () => {
    const readiness = buildCopTopUpReadiness({
      ...overview,
      identity: null,
    })

    expect(readiness.ready).toBe(false)
    expect(readiness.blockingCodes).toContain('canonical_identity')
    expect(readiness.blockingCodes).toContain('primary_wallet')
  })

  it('fails closed when more than one primary embedded Privy wallet exists', () => {
    const primary = overview.externalAccounts[0]!
    const readiness = buildCopTopUpReadiness({
      ...overview,
      externalAccounts: [
        ...overview.externalAccounts,
        {
          ...primary,
          id: 'wallet-account-2',
          address: '0x2222222222222222222222222222222222222222',
        },
      ],
    })

    expect(readiness.ready).toBe(false)
    expect(readiness.blockingCodes).toContain('primary_wallet')
  })

  it('does not let the PWA become a money-movement authority', () => {
    const unsafeOverview = {
      ...overview,
      capabilities: { ...overview.capabilities, moneyMovement: true },
    } as unknown as CanonicalWalletOverview
    const readiness = buildCopTopUpReadiness(unsafeOverview)

    expect(readiness.ready).toBe(false)
    expect(readiness.handoffUrl).toBeNull()
    expect(readiness.blockingCodes).toContain('pwa_money_boundary')
  })
})
