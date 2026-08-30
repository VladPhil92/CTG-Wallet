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
  identity: {
    provider: 'privy',
    status: 'verified',
    linkMode: 'legacy_preserve',
    linkedAt: '2026-08-30T06:10:00.000Z',
    verifiedAt: '2026-08-30T06:11:00.000Z',
  },
  externalAccounts: [
    {
      id: 'f49951b7-7a2a-40a1-a815-514f56abcb46',
      provider: 'privy',
      chainFamily: 'evm',
      accountKind: 'embedded',
      address: '0x1111111111111111111111111111111111111111',
      status: 'verified',
      isPrimary: true,
      legacyPreserved: true,
      verifiedAt: '2026-08-30T06:11:00.000Z',
    },
  ],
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
  activity: [
    {
      id: 'de629338-ecef-4626-b6db-55657ce65c44',
      source: 'legacy_transaction',
      kind: 'deposit',
      rail: 'bank_transfer',
      status: 'approved',
      currency: 'COP',
      amountCents: 125000,
      direction: null,
      reference: 'BANK-001',
      occurredAt: '2026-08-30T05:00:00.000Z',
      settledAt: '2026-08-30T05:20:00.000Z',
    },
    {
      id: '1504df96-0c15-43bc-a62d-88a0df73f7f1',
      source: 'wallet_intent',
      kind: 'crypto_send',
      rail: null,
      status: 'created',
      currency: 'CTG',
      amountCents: null,
      direction: null,
      reference: null,
      occurredAt: '2026-08-30T05:30:00.000Z',
      settledAt: null,
    },
  ],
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

const ledgerOverview = {
  ...baseOverview,
  balance: {
    ...baseOverview.balance,
    authority: 'ctg_ledger_v2',
    journalPostingEnabled: true,
  },
  activity: [
    {
      id: '11111111-1111-4111-8111-111111111111',
      source: 'ledger_entry',
      kind: 'ledger.topup',
      rail: 'wallet_topup_claim',
      status: 'posted',
      currency: 'COP',
      amountCents: 125000,
      direction: 'credit',
      reference: 'BANK-001',
      occurredAt: '2026-08-30T05:20:00.000Z',
      settledAt: '2026-08-30T05:20:00.000Z',
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      source: 'ledger_entry',
      kind: 'ledger.consumption',
      rail: 'ecosystem_purchase',
      status: 'posted',
      currency: 'COP',
      amountCents: 25000,
      direction: 'debit',
      reference: 'ORDER-001',
      occurredAt: '2026-08-30T05:40:00.000Z',
      settledAt: '2026-08-30T05:40:00.000Z',
    },
  ],
  capabilities: {
    ...baseOverview.capabilities,
    journalPosting: true,
  },
}

const enabledTopUp = {
  currency: 'COP',
  submissionMode: 'ctg_one_web',
  path: '/dashboard/depositos',
  rails: ['bank_transfer', 'bre_b_qr'],
  requiresKyc: true,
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
  it('parses canonical identity, accounts, COP, Polygon and unified activity', () => {
    const parsed = parseCanonicalWalletOverview(baseOverview)

    expect(parsed.version).toBe('ctg-wallet-overview-v2')
    expect(parsed.user.id).toBe(baseOverview.user.id)
    expect(parsed.balance.authority).toBe('legacy_wallets')
    expect(parsed.balance.availableBalanceCents).toBe(125000)
    expect(parsed.identity?.provider).toBe('privy')
    expect(parsed.identity?.linkMode).toBe('legacy_preserve')
    expect(parsed.externalAccounts).toHaveLength(1)
    expect(parsed.externalAccounts[0].legacyPreserved).toBe(true)
    expect(parsed.externalAccounts[0].address).toBe('0x1111111111111111111111111111111111111111')
    expect(parsed.capabilities.moneyMovement).toBe(false)
    expect(parsed.capabilities.copTopUp).toBe(false)
    expect(parsed.copTopUp).toBeUndefined()
    expect(parsed.blockchain?.network).toBe('polygon')
    expect(parsed.blockchain?.positions.map(position => position.symbol)).toEqual(['POL', 'CTG'])
    expect(parsed.blockchain?.positions.every(position => position.authority === 'blockchain')).toBe(true)
    expect(parsed.activity.map(item => item.source)).toEqual(['legacy_transaction', 'wallet_intent'])
    expect(parsed.activity[0].settledAt).toBe(baseOverview.activity[0].settledAt)
    expect(parsed.activity[1].amountCents).toBeNull()
  })

  it('accepts canonical ledger authority only with matching journal state and explicit ledger direction', () => {
    const parsed = parseCanonicalWalletOverview(ledgerOverview)

    expect(parsed.balance.authority).toBe('ctg_ledger_v2')
    expect(parsed.balance.journalPostingEnabled).toBe(true)
    expect(parsed.capabilities.journalPosting).toBe(true)
    expect(parsed.capabilities.moneyMovement).toBe(false)
    expect(parsed.activity.map(item => item.source)).toEqual(['ledger_entry', 'ledger_entry'])
    expect(parsed.activity.map(item => item.direction)).toEqual(['credit', 'debit'])
  })

  it('accepts the additive COP top-up handoff without enabling generic money movement', () => {
    const parsed = parseCanonicalWalletOverview({
      ...baseOverview,
      copTopUp: enabledTopUp,
      capabilities: { ...baseOverview.capabilities, copTopUp: true },
    })

    expect(parsed.capabilities.copTopUp).toBe(true)
    expect(parsed.capabilities.moneyMovement).toBe(false)
    expect(parsed.copTopUp).toEqual(enabledTopUp)
  })

  it('fails closed when COP top-up capability and action disagree', () => {
    expectCode(
      () => parseCanonicalWalletOverview({
        ...baseOverview,
        copTopUp: enabledTopUp,
      }),
      'COP_TOP_UP_CAPABILITY_MISMATCH',
    )

    expectCode(
      () => parseCanonicalWalletOverview({
        ...baseOverview,
        capabilities: { ...baseOverview.capabilities, copTopUp: true },
      }),
      'COP_TOP_UP_ACTION_REQUIRED',
    )
  })

  it('fails closed on unsafe or malformed COP top-up actions', () => {
    for (const [field, value, code] of [
      ['currency', 'USD', 'COP_TOP_UP_ACTION_INVALID'],
      ['submissionMode', 'direct_api', 'COP_TOP_UP_ACTION_INVALID'],
      ['path', 'https://evil.invalid', 'COP_TOP_UP_ACTION_INVALID'],
      ['requiresKyc', false, 'COP_TOP_UP_ACTION_INVALID'],
    ] as const) {
      expectCode(
        () => parseCanonicalWalletOverview({
          ...baseOverview,
          copTopUp: { ...enabledTopUp, [field]: value },
          capabilities: { ...baseOverview.capabilities, copTopUp: true },
        }),
        code,
      )
    }

    expectCode(
      () => parseCanonicalWalletOverview({
        ...baseOverview,
        copTopUp: { ...enabledTopUp, rails: ['pse'] },
        capabilities: { ...baseOverview.capabilities, copTopUp: true },
      }),
      'COP_TOP_UP_RAIL_INVALID',
    )

    expectCode(
      () => parseCanonicalWalletOverview({
        ...baseOverview,
        copTopUp: { ...enabledTopUp, rails: ['bank_transfer', 'bank_transfer'] },
        capabilities: { ...baseOverview.capabilities, copTopUp: true },
      }),
      'COP_TOP_UP_RAILS_DUPLICATED',
    )
  })

  it('requires verified canonical KYC when COP top-up is advertised', () => {
    expectCode(
      () => parseCanonicalWalletOverview({
        ...baseOverview,
        user: { ...baseOverview.user, kycStatus: 'pending' },
        copTopUp: enabledTopUp,
        capabilities: { ...baseOverview.capabilities, copTopUp: true },
      }),
      'COP_TOP_UP_KYC_MISMATCH',
    )
  })

  it('fails closed on an unsupported overview version', () => {
    expectCode(
      () => parseCanonicalWalletOverview({ ...baseOverview, version: 'ctg-wallet-overview-v3' }),
      'OVERVIEW_VERSION_UNSUPPORTED',
    )
  })

  it('fails closed if canonical account or activity containers are missing', () => {
    expectCode(
      () => parseCanonicalWalletOverview({ ...baseOverview, externalAccounts: null }),
      'EXTERNAL_ACCOUNTS_INVALID',
    )
    expectCode(
      () => parseCanonicalWalletOverview({ ...baseOverview, activity: null }),
      'ACTIVITY_INVALID',
    )
  })

  it('fails closed on invalid identity or account state', () => {
    expectCode(
      () => parseCanonicalWalletOverview({
        ...baseOverview,
        identity: { ...baseOverview.identity, provider: 'local' },
      }),
      'IDENTITY_PROVIDER_INVALID',
    )
    expectCode(
      () => parseCanonicalWalletOverview({
        ...baseOverview,
        externalAccounts: [{ ...baseOverview.externalAccounts[0], isPrimary: 'yes' }],
      }),
      'EXTERNAL_ACCOUNT_PRIMARY_INVALID',
    )
    expectCode(
      () => parseCanonicalWalletOverview({
        ...baseOverview,
        externalAccounts: [{ ...baseOverview.externalAccounts[0], address: '0x1234' }],
      }),
      'EXTERNAL_ACCOUNT_ADDRESS_INVALID',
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

  it('fails closed on partial journal cutover or browser money movement', () => {
    expectCode(
      () => parseCanonicalWalletOverview({
        ...baseOverview,
        balance: { ...baseOverview.balance, journalPostingEnabled: true },
      }),
      'JOURNAL_AUTHORITY_MISMATCH',
    )
    expectCode(
      () => parseCanonicalWalletOverview({
        ...ledgerOverview,
        capabilities: { ...ledgerOverview.capabilities, journalPosting: false },
      }),
      'JOURNAL_CAPABILITY_MISMATCH',
    )
    expectCode(
      () => parseCanonicalWalletOverview({
        ...baseOverview,
        capabilities: { ...baseOverview.capabilities, moneyMovement: true },
      }),
      'MONEY_MOVEMENT_CAPABILITY_UNEXPECTED',
    )
  })

  it('requires explicit direction for authoritative ledger activity', () => {
    expectCode(
      () => parseCanonicalWalletOverview({
        ...ledgerOverview,
        activity: [{ ...ledgerOverview.activity[0], direction: null }],
      }),
      'LEDGER_ACTIVITY_DIRECTION_REQUIRED',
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
    const parsed = parseCanonicalWalletOverview({
      ...baseOverview,
      blockchain: undefined,
      capabilities: { ...baseOverview.capabilities, blockchainBalances: false },
    })

    expect(parsed.blockchain).toBeUndefined()
    expect(parsed.capabilities.blockchainBalances).toBe(false)
    expect(parsed.activity).toHaveLength(2)
  })

  it('loads and validates a response through an injected authenticated transport', async () => {
    const parsed = await loadCanonicalWalletOverview(async () => baseOverview)
    expect(parsed.user.id).toBe(baseOverview.user.id)
    expect(parsed.blockchain?.positions).toHaveLength(2)
    expect(parsed.activity).toHaveLength(2)
  })
})
