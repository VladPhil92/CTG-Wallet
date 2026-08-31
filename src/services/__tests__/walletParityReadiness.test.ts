import { describe, expect, it } from 'vitest'
import {
  buildWalletParityReadiness,
  type WalletParityReadinessInput,
} from '@/services/walletParityReadiness'
import type { CanonicalWalletOverview } from '@/services/canonicalWalletOverview'

const canonicalAddress = '0x1111111111111111111111111111111111111111'

function overview(overrides: Partial<CanonicalWalletOverview> = {}): CanonicalWalletOverview {
  return {
    version: 'ctg-wallet-overview-v2',
    asOf: '2026-08-31T18:00:00.000Z',
    user: {
      id: '11111111-1111-4111-8111-111111111111',
      kycStatus: 'verified',
    },
    balance: {
      accountId: 'wallet-account-1',
      currency: 'COP',
      availableBalanceCents: 0,
      authority: 'double_entry_ledger',
      journalPostingEnabled: false,
      updatedAt: '2026-08-31T18:00:00.000Z',
    },
    identity: {
      provider: 'privy',
      status: 'verified',
      linkMode: 'legacy_preserve',
      linkedAt: '2026-08-31T18:00:00.000Z',
      verifiedAt: '2026-08-31T18:00:00.000Z',
    },
    externalAccounts: [
      {
        id: 'privy-evm-1',
        provider: 'privy',
        chainFamily: 'evm',
        accountKind: 'embedded',
        address: canonicalAddress,
        status: 'verified',
        isPrimary: true,
        legacyPreserved: true,
        verifiedAt: '2026-08-31T18:00:00.000Z',
      },
    ],
    blockchain: {
      network: 'polygon',
      chainId: 137,
      accountAddress: canonicalAddress,
      status: 'available',
      reason: null,
      positions: [],
      asOf: '2026-08-31T18:00:00.000Z',
    },
    activity: [],
    capabilities: {
      copBalanceRead: true,
      walletIdentityRead: true,
      activityRead: true,
      journalPosting: false,
      moneyMovement: false,
      blockchainBalances: true,
      investmentPositions: false,
      copTopUp: false,
    },
    ...overrides,
  }
}

function input(overrides: Partial<WalletParityReadinessInput> = {}): WalletParityReadinessInput {
  return {
    canonicalAuthenticated: true,
    hasLocalPin: true,
    isLocalWalletLocked: false,
    overviewState: 'ready',
    overview: overview(),
    privyReady: true,
    privyAuthenticated: true,
    embeddedPrivyWalletAddresses: [canonicalAddress],
    identityLinkFeatureEnabled: false,
    ...overrides,
  }
}

describe('wallet parity readiness', () => {
  it('certifies read and identity parity without enabling legacy linking', () => {
    const result = buildWalletParityReadiness(input())

    expect(result.readParityReady).toBe(true)
    expect(result.identityParityReady).toBe(true)
    expect(result.legacyLinkAttemptEligible).toBe(false)
    expect(result.blockingCodes).toEqual([])
    expect(result.checks.find(check => check.key === 'legacy_link_rollout')?.status).toBe('pending')
  })

  it('fails closed when the active embedded Privy wallet does not match CTG One', () => {
    const result = buildWalletParityReadiness(input({
      embeddedPrivyWalletAddresses: ['0x2222222222222222222222222222222222222222'],
    }))

    expect(result.readParityReady).toBe(true)
    expect(result.identityParityReady).toBe(false)
    expect(result.blockingCodes).toContain('embedded_wallet_parity')
  })

  it('fails closed when more than one embedded Privy wallet is active', () => {
    const result = buildWalletParityReadiness(input({
      embeddedPrivyWalletAddresses: [
        canonicalAddress,
        '0x2222222222222222222222222222222222222222',
      ],
    }))

    expect(result.identityParityReady).toBe(false)
    expect(result.blockingCodes).toContain('embedded_wallet_parity')
  })

  it('does not certify canonical reads before the local PIN boundary is unlocked', () => {
    const result = buildWalletParityReadiness(input({ isLocalWalletLocked: true }))

    expect(result.readParityReady).toBe(false)
    expect(result.identityParityReady).toBe(false)
    expect(result.blockingCodes).toContain('device_unlock')
  })

  it('marks a pending legacy identity as eligible only when the explicit rollout gate is enabled', () => {
    const pendingOverview = overview({
      identity: {
        provider: 'privy',
        status: 'pending',
        linkMode: 'legacy_preserve',
        linkedAt: null,
        verifiedAt: null,
      },
      externalAccounts: [],
    })

    const disabled = buildWalletParityReadiness(input({
      overview: pendingOverview,
      identityLinkFeatureEnabled: false,
      embeddedPrivyWalletAddresses: [canonicalAddress],
    }))
    const enabled = buildWalletParityReadiness(input({
      overview: pendingOverview,
      identityLinkFeatureEnabled: true,
      embeddedPrivyWalletAddresses: [canonicalAddress],
    }))

    expect(disabled.legacyLinkAttemptEligible).toBe(false)
    expect(enabled.legacyLinkAttemptEligible).toBe(true)
    expect(enabled.identityParityReady).toBe(false)
  })

  it('never treats a missing canonical session or read model as ready', () => {
    const result = buildWalletParityReadiness(input({
      canonicalAuthenticated: false,
      overviewState: 'idle',
      overview: null,
      privyAuthenticated: false,
      embeddedPrivyWalletAddresses: [],
    }))

    expect(result.readParityReady).toBe(false)
    expect(result.identityParityReady).toBe(false)
    expect(result.legacyLinkAttemptEligible).toBe(false)
    expect(result.blockingCodes).toContain('canonical_session')
  })
})
