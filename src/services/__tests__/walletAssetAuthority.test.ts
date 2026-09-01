import { describe, expect, it } from 'vitest'
import { ASSETS } from '@/constants'
import type { CanonicalWalletOverview } from '@/services/canonicalWalletOverview'
import {
  assessCanonicalWalletAssetAuthority,
  assertCanonicalWalletAssetOwnership,
} from '@/services/walletAssetAuthority'

const canonicalAddress = '0x1111111111111111111111111111111111111111'
const otherAddress = '0x2222222222222222222222222222222222222222'
const tokenAddress = ASSETS.USDC.contractAddress.toLowerCase()

function overview(overrides: Partial<CanonicalWalletOverview> = {}): CanonicalWalletOverview {
  return {
    version: 'ctg-wallet-overview-v2',
    asOf: '2026-09-01T04:00:00.000Z',
    user: { id: '11111111-1111-4111-8111-111111111111', kycStatus: 'verified' },
    balance: {
      accountId: 'wallet-account-1',
      currency: 'COP',
      availableBalanceCents: 2500000,
      authority: 'ctg_ledger_v2',
      journalPostingEnabled: true,
      updatedAt: '2026-09-01T04:00:00.000Z',
    },
    identity: {
      provider: 'privy',
      status: 'verified',
      linkMode: 'legacy_preserve',
      linkedAt: '2026-09-01T03:00:00.000Z',
      verifiedAt: '2026-09-01T03:05:00.000Z',
    },
    externalAccounts: [{
      id: 'privy-evm-1',
      provider: 'privy',
      chainFamily: 'evm',
      accountKind: 'embedded',
      address: canonicalAddress,
      status: 'verified',
      isPrimary: true,
      legacyPreserved: true,
      verifiedAt: '2026-09-01T03:05:00.000Z',
    }],
    blockchain: {
      network: 'polygon',
      chainId: 137,
      accountAddress: canonicalAddress,
      status: 'available',
      reason: null,
      positions: [
        {
          authority: 'blockchain',
          network: 'polygon',
          chainId: 137,
          accountAddress: canonicalAddress,
          assetKind: 'native',
          assetAddress: null,
          symbol: 'POL',
          decimals: 18,
          rawBalance: '2500000000000000000',
          formattedBalance: '2.5',
        },
        {
          authority: 'blockchain',
          network: 'polygon',
          chainId: 137,
          accountAddress: canonicalAddress,
          assetKind: 'erc20',
          assetAddress: tokenAddress,
          symbol: 'USDC',
          decimals: 6,
          rawBalance: '12500000',
          formattedBalance: '12.5',
        },
      ],
      asOf: '2026-09-01T04:00:00.000Z',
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
      copTopUp: false,
    },
    ...overrides,
  }
}

describe('funded wallet asset authority', () => {
  it('certifies an available canonical portfolio belonging to the verified primary Privy wallet', () => {
    const assessment = assessCanonicalWalletAssetAuthority(overview())
    expect(assessment.state).toBe('ready')
    expect(assessment.executable).toBe(true)
    expect(assessment.canonicalWalletAddress).toBe(canonicalAddress)
    expect(assessment.positionCount).toBe(2)
    expect(assessment.nonZeroPositionCount).toBe(2)
  })

  it('blocks a portfolio projected for a different wallet', () => {
    const assessment = assessCanonicalWalletAssetAuthority(overview({
      blockchain: {
        ...overview().blockchain!,
        accountAddress: otherAddress,
      },
    }))
    expect(assessment.state).toBe('blocked')
    expect(assessment.code).toBe('ASSET_AUTHORITY_ACCOUNT_MISMATCH')
    expect(() => assertCanonicalWalletAssetOwnership(overview({
      blockchain: {
        ...overview().blockchain!,
        accountAddress: otherAddress,
      },
    }))).toThrow('ASSET_AUTHORITY_ACCOUNT_MISMATCH')
  })

  it('blocks a position attributed to a different wallet even when the portfolio account matches', () => {
    const base = overview()
    const assessment = assessCanonicalWalletAssetAuthority(overview({
      blockchain: {
        ...base.blockchain!,
        positions: [
          { ...base.blockchain!.positions[0], accountAddress: otherAddress },
        ],
      },
    }))
    expect(assessment.state).toBe('blocked')
    expect(assessment.code).toBe('ASSET_AUTHORITY_POSITION_ACCOUNT_MISMATCH')
  })

  it('blocks a controlled token symbol when it points to an unreviewed Polygon contract', () => {
    const base = overview()
    const assessment = assessCanonicalWalletAssetAuthority(overview({
      blockchain: {
        ...base.blockchain!,
        positions: base.blockchain!.positions.map(position =>
          position.symbol === 'USDC'
            ? { ...position, assetAddress: '0x3333333333333333333333333333333333333333' }
            : position,
        ),
      },
    }))
    expect(assessment.state).toBe('blocked')
    expect(assessment.code).toBe('ASSET_AUTHORITY_SUPPORTED_ASSET_REGISTRY_MISMATCH')
  })

  it('keeps execution read-only when Polygon data is degraded without inventing another balance authority', () => {
    const assessment = assessCanonicalWalletAssetAuthority(overview({
      blockchain: {
        ...overview().blockchain!,
        status: 'degraded',
        reason: 'RPC_DEGRADED',
      },
    }))
    expect(assessment.state).toBe('read_only')
    expect(assessment.executable).toBe(false)
    expect(assessment.code).toBe('ASSET_AUTHORITY_PORTFOLIO_NOT_AVAILABLE')
  })

  it('does not require a funded balance in order to preserve the same wallet identity', () => {
    const base = overview()
    const assessment = assessCanonicalWalletAssetAuthority(overview({
      blockchain: {
        ...base.blockchain!,
        positions: base.blockchain!.positions.map(position => ({
          ...position,
          rawBalance: '0',
          formattedBalance: '0',
        })),
      },
    }))
    expect(assessment.state).toBe('ready')
    expect(assessment.nonZeroPositionCount).toBe(0)
  })

  it('blocks duplicated asset authority rows and malformed raw balances', () => {
    const base = overview()
    const duplicated = assessCanonicalWalletAssetAuthority(overview({
      blockchain: {
        ...base.blockchain!,
        positions: [base.blockchain!.positions[0], { ...base.blockchain!.positions[0] }],
      },
    }))
    expect(duplicated.code).toBe('ASSET_AUTHORITY_POSITION_DUPLICATED')

    const malformed = assessCanonicalWalletAssetAuthority(overview({
      blockchain: {
        ...base.blockchain!,
        positions: [{ ...base.blockchain!.positions[0], rawBalance: '-1' }],
      },
    }))
    expect(malformed.code).toBe('ASSET_AUTHORITY_POSITION_SHAPE_INVALID')
  })
})
