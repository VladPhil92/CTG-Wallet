import { describe, expect, it } from 'vitest'

import {
  CanonicalWalletOverviewError,
  loadCanonicalWalletOverview,
  parseCanonicalWalletOverview,
} from '../canonicalWalletOverview'

const baseOverview = {
  version: 'ctg-wallet-overview-v2',
  asOf: '2026-08-30T06:15:00.000Z',
  user: {
    id: '6ce623fc-fb88-4f46-bb93-5306509c1eb1',
    kycStatus: 'verified',
  },
  balance: {
    accountId: '8eb5862b-ebbd-4aa6-8d60-6a678d6b6eb8',
    currency: 'COP',
    availableBalanceCents: 125000,
    authority: 'legacy_wallets',
    journalPostingEnabled: false,
    updatedAt: '2026-08-30T06:14:00.000Z',
  },
  blockchain: {
    network: 'polygon',
    chainId: 137,
    accountAddress: '0x1111111111111111111111111111111111111111',
    status: 'available',
    reason: null,
    positions: [
      {
        authority: 'blockchain',
        network: 'polygon',
        chainId: 137,
        accountAddress: '0x1111111111111111111111111111111111111111',
        assetKind: 'native',
        assetAddress: null,
        symbol: 'POL',
        decimals: 18,
        rawBalance: '1000000000000000000',
        formattedBalance: '1',
      },
      {
        authority: 'blockchain',
        network: 'polygon',
        chainId: 137,
        accountAddress: '0x1111111111111111111111111111111111111111',
        assetKind: 'erc20',
        assetAddress: '0x2222222222222222222222222222222222222222',
        symbol: 'CTG',
        decimals: 18,
        rawBalance: '25000000000000000000',
        formattedBalance: '25',
      },
    ],
    asOf: '2026-08-30T06:15:00.000Z',
  },
  capabilities: {
    copBalanceRead: true,
    walletIdentityRead: true,
    activityRead: true,
    journalPosting: false,
    moneyMovement: false,
    blockchainBalances: true,
    investmentPositions: false,
  },
}

function expectCode(fn: () => unknown, code: string) {
  try {
    fn()
    throw new Error(`expected ${code}`)
  } catch (error) {
    expect(error).toBeInstanceOf(CanonicalWalletOverviewError)
    expect((error as CanonicalWalletOverviewError).code).toBe(code)
  }
}

describe('canonical CTG One wallet overview contract', () => {
  it('parses canonical COP and Polygon display positions', () => {
    const parsed = parseCanonicalWalletOverview(baseOverview)

    expect(parsed.version).toBe('ctg-wallet-overview-v2')
    expect(parsed.user.id).toBe(baseOverview.user.id)
    expect(parsed.balance.authority).toBe('legacy_wallets')
    expect(parsed.balance.availableBalanceCents).toBe(125000)
    expect(parsed.capabilities.moneyMovement).toBe(false)
    expect(parsed.blockchain?.network).toBe('polygon')
    expect(parsed.blockchain?.positions.map(position => position.symbol)).toEqual(['POL', 'CTG'])
    expect(parsed.blockchain?.positions.every(position => position.authority === 'blockchain')).toBe(true)
  })

  it('fails closed on an unsupported overview version', () => {
    expectCode(
      () => parseCanonicalWalletOverview({ ...baseOverview, version: 'ctg-wallet-overview-v3' }),
      'OVERVIEW_VERSION_UNSUPPORTED',
    )
  })

  it('fails closed if the COP authority changes unexpectedly', () => {
    expectCode(
      () => parseCanonicalWalletOverview({
        ...baseOverview,
        balance: { ...baseOverview.balance, authority: 'wallet_v2_journal' },
      }),
      'COP_BALANCE_AUTHORITY_INVALID',
    )
  })

  it('fails closed if journal authority is advertised', () => {
    expectCode(
      () => parseCanonicalWalletOverview({
        ...baseOverview,
        balance: { ...baseOverview.balance, journalPostingEnabled: true },
      }),
      'JOURNAL_AUTHORITY_UNEXPECTED',
    )
  })

  it('fails closed if money movement is enabled through the read contract', () => {
    expectCode(
      () => parseCanonicalWalletOverview({
        ...baseOverview,
        capabilities: { ...baseOverview.capabilities, moneyMovement: true },
      }),
      'MONEY_MOVEMENT_CAPABILITY_UNEXPECTED',
    )
  })

  it('enforces positive read capabilities and disabled investment positions', () => {
    expectCode(
      () => parseCanonicalWalletOverview({
        ...baseOverview,
        capabilities: { ...baseOverview.capabilities, copBalanceRead: false },
      }),
      'COP_READ_CAPABILITY_INVALID',
    )

    expectCode(
      () => parseCanonicalWalletOverview({
        ...baseOverview,
        capabilities: { ...baseOverview.capabilities, investmentPositions: true },
      }),
      'INVESTMENT_CAPABILITY_INVALID',
    )
  })

  it('accepts an overview without blockchain data during staged rollout', () => {
    const { blockchain: _blockchain, ...withoutBlockchain } = baseOverview
    const parsed = parseCanonicalWalletOverview({
      ...withoutBlockchain,
      capabilities: { ...withoutBlockchain.capabilities, blockchainBalances: false },
    })

    expect(parsed.blockchain).toBeUndefined()
    expect(parsed.capabilities.blockchainBalances).toBe(false)
  })

  it('loads and validates a response through an injected authenticated transport', async () => {
    const parsed = await loadCanonicalWalletOverview(async () => baseOverview)
    expect(parsed.user.id).toBe(baseOverview.user.id)
    expect(parsed.blockchain?.positions).toHaveLength(2)
  })
})
