import { describe, expect, it } from 'vitest'
import {
  buildWalletParityReadiness,
  type WalletParityReadinessInput,
} from '@/services/walletParityReadiness'
import type { CanonicalWalletOverview } from '@/services/canonicalWalletOverview'

const canonicalAddress = '0x1111111111111111111111111111111111111111'
const otherAddress = '0x2222222222222222222222222222222222222222'

function overview(overrides: Partial<CanonicalWalletOverview> = {}): CanonicalWalletOverview {
  return {
    version: 'ctg-wallet-overview-v2',
    asOf: '2026-09-01T04:00:00.000Z',
    user: { id: '11111111-1111-4111-8111-111111111111', kycStatus: 'verified' },
    balance: { accountId: 'wallet-account-1', currency: 'COP', availableBalanceCents: 2500000, authority: 'ctg_ledger_v2', journalPostingEnabled: true, updatedAt: '2026-09-01T04:00:00.000Z' },
    identity: { provider: 'privy', status: 'verified', linkMode: 'legacy_preserve', linkedAt: '2026-09-01T03:00:00.000Z', verifiedAt: '2026-09-01T03:05:00.000Z' },
    externalAccounts: [{ id: 'privy-evm-1', provider: 'privy', chainFamily: 'evm', accountKind: 'embedded', address: canonicalAddress, status: 'verified', isPrimary: true, legacyPreserved: true, verifiedAt: '2026-09-01T03:05:00.000Z' }],
    blockchain: {
      network: 'polygon',
      chainId: 137,
      accountAddress: canonicalAddress,
      status: 'available',
      reason: null,
      positions: [{
        authority: 'blockchain',
        network: 'polygon',
        chainId: 137,
        accountAddress: canonicalAddress,
        assetKind: 'native',
        assetAddress: null,
        symbol: 'POL',
        decimals: 18,
        rawBalance: '1000000000000000000',
        formattedBalance: '1',
      }],
      asOf: '2026-09-01T04:00:00.000Z',
    },
    activity: [],
    capabilities: { copBalanceRead: true, walletIdentityRead: true, activityRead: true, journalPosting: true, moneyMovement: false, blockchainBalances: true, investmentPositions: false, copTopUp: false },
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
    canonicalIdentityProofVerified: true,
    ...overrides,
  }
}

describe('wallet parity readiness', () => {
  it('certifies read, identity and funded-asset parity only with canonical evidence', () => {
    const result = buildWalletParityReadiness(input())
    expect(result.version).toBe('ctg-wallet-parity-readiness-v2')
    expect(result.readParityReady).toBe(true)
    expect(result.identityParityReady).toBe(true)
    expect(result.fundedAssetParityReady).toBe(true)
    expect(result.operationalParityReady).toBe(true)
    expect(result.legacyLinkAttemptEligible).toBe(false)
    expect(result.blockingCodes).toEqual([])
    expect(result.checks.find(check => check.key === 'funded_asset_authority')?.status).toBe('pass')
  })

  it('fails closed when the canonical identity proof is absent or not verified', () => {
    const omitted = buildWalletParityReadiness(input({ canonicalIdentityProofVerified: undefined }))
    const rejected = buildWalletParityReadiness(input({ canonicalIdentityProofVerified: false }))
    expect(omitted.readParityReady).toBe(true)
    expect(omitted.identityParityReady).toBe(false)
    expect(omitted.fundedAssetParityReady).toBe(true)
    expect(omitted.operationalParityReady).toBe(false)
    expect(rejected.identityParityReady).toBe(false)
  })

  it('fails closed when the active embedded Privy wallet does not match CTG One', () => {
    const result = buildWalletParityReadiness(input({ embeddedPrivyWalletAddresses: [otherAddress] }))
    expect(result.readParityReady).toBe(true)
    expect(result.identityParityReady).toBe(false)
    expect(result.operationalParityReady).toBe(false)
    expect(result.blockingCodes).toContain('embedded_wallet_parity')
  })

  it('blocks operational parity when the canonical blockchain portfolio belongs to another wallet', () => {
    const base = overview()
    const result = buildWalletParityReadiness(input({
      overview: overview({
        blockchain: {
          ...base.blockchain!,
          accountAddress: otherAddress,
        },
      }),
    }))
    expect(result.identityParityReady).toBe(true)
    expect(result.fundedAssetParityReady).toBe(false)
    expect(result.operationalParityReady).toBe(false)
    expect(result.blockingCodes).toContain('funded_asset_authority')
    expect(result.checks.find(check => check.key === 'funded_asset_authority')?.status).toBe('blocked')
  })

  it('keeps degraded blockchain evidence read-only without declaring operational parity', () => {
    const base = overview()
    const result = buildWalletParityReadiness(input({
      overview: overview({
        blockchain: {
          ...base.blockchain!,
          status: 'degraded',
          reason: 'RPC_DEGRADED',
        },
      }),
    }))
    expect(result.identityParityReady).toBe(true)
    expect(result.fundedAssetParityReady).toBe(false)
    expect(result.operationalParityReady).toBe(false)
    expect(result.blockingCodes).not.toContain('funded_asset_authority')
    expect(result.checks.find(check => check.key === 'funded_asset_authority')?.status).toBe('pending')
  })

  it('fails closed when more than one embedded Privy wallet is active', () => {
    const result = buildWalletParityReadiness(input({ embeddedPrivyWalletAddresses: [canonicalAddress, otherAddress] }))
    expect(result.identityParityReady).toBe(false)
    expect(result.operationalParityReady).toBe(false)
    expect(result.blockingCodes).toContain('embedded_wallet_parity')
  })

  it('does not certify canonical reads before the local PIN boundary is unlocked', () => {
    const result = buildWalletParityReadiness(input({ isLocalWalletLocked: true }))
    expect(result.readParityReady).toBe(false)
    expect(result.identityParityReady).toBe(false)
    expect(result.fundedAssetParityReady).toBe(false)
    expect(result.operationalParityReady).toBe(false)
    expect(result.blockingCodes).toContain('device_unlock')
  })

  it('marks a pending legacy identity as eligible only when the explicit rollout gate is enabled', () => {
    const pendingOverview = overview({ identity: { provider: 'privy', status: 'pending', linkMode: 'legacy_preserve', linkedAt: null, verifiedAt: null }, externalAccounts: [] })
    const disabled = buildWalletParityReadiness(input({ overview: pendingOverview, identityLinkFeatureEnabled: false, embeddedPrivyWalletAddresses: [canonicalAddress], canonicalIdentityProofVerified: false }))
    const enabled = buildWalletParityReadiness(input({ overview: pendingOverview, identityLinkFeatureEnabled: true, embeddedPrivyWalletAddresses: [canonicalAddress], canonicalIdentityProofVerified: false }))
    expect(disabled.legacyLinkAttemptEligible).toBe(false)
    expect(enabled.legacyLinkAttemptEligible).toBe(true)
    expect(enabled.identityParityReady).toBe(false)
    expect(enabled.operationalParityReady).toBe(false)
  })

  it('allows the first explicit legacy-preserve attempt when no canonical identity exists yet', () => {
    const unlinkedOverview = overview({ identity: null, externalAccounts: [] })
    const result = buildWalletParityReadiness(input({
      overview: unlinkedOverview,
      identityLinkFeatureEnabled: true,
      embeddedPrivyWalletAddresses: [canonicalAddress],
      canonicalIdentityProofVerified: false,
    }))
    expect(result.readParityReady).toBe(true)
    expect(result.identityParityReady).toBe(false)
    expect(result.fundedAssetParityReady).toBe(false)
    expect(result.operationalParityReady).toBe(false)
    expect(result.legacyLinkAttemptEligible).toBe(true)
  })

  it('never treats a missing canonical session or read model as ready', () => {
    const result = buildWalletParityReadiness(input({ canonicalAuthenticated: false, overviewState: 'idle', overview: null, privyAuthenticated: false, embeddedPrivyWalletAddresses: [], canonicalIdentityProofVerified: false }))
    expect(result.readParityReady).toBe(false)
    expect(result.identityParityReady).toBe(false)
    expect(result.fundedAssetParityReady).toBe(false)
    expect(result.operationalParityReady).toBe(false)
    expect(result.legacyLinkAttemptEligible).toBe(false)
    expect(result.blockingCodes).toContain('canonical_session')
  })
})
