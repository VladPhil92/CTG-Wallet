export const CANONICAL_WALLET_OVERVIEW_VERSION = 'ctg-wallet-overview-v2' as const
export const CANONICAL_COP_BALANCE_AUTHORITY = 'legacy_wallets' as const

export interface CanonicalWalletBalance {
  accountId: string
  currency: string
  availableBalanceCents: number
  authority: typeof CANONICAL_COP_BALANCE_AUTHORITY
  journalPostingEnabled: false
  updatedAt: string
}

export interface CanonicalBlockchainPosition {
  authority: 'blockchain'
  network: 'polygon'
  chainId: 137
  accountAddress: string
  assetKind: 'native' | 'erc20'
  assetAddress: string | null
  symbol: string
  decimals: number
  rawBalance: string
  formattedBalance: string
}

export interface CanonicalBlockchainPortfolio {
  network: 'polygon'
  chainId: 137
  accountAddress: string | null
  status: 'not_linked' | 'available' | 'degraded' | 'unavailable'
  reason: string | null
  positions: CanonicalBlockchainPosition[]
  asOf: string
}

export interface CanonicalWalletOverview {
  version: typeof CANONICAL_WALLET_OVERVIEW_VERSION
  asOf: string
  user: {
    id: string
    kycStatus: 'not_submitted' | 'pending' | 'verified' | 'rejected'
  }
  balance: CanonicalWalletBalance
  blockchain?: CanonicalBlockchainPortfolio
  capabilities: {
    copBalanceRead: true
    walletIdentityRead: true
    activityRead: true
    journalPosting: false
    moneyMovement: false
    blockchainBalances: boolean
    investmentPositions: false
  }
}

export class CanonicalWalletOverviewError extends Error {
  constructor(public readonly code: string) {
    super(code)
    this.name = 'CanonicalWalletOverviewError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function requireRecord(value: unknown, code: string): Record<string, unknown> {
  if (!isRecord(value)) throw new CanonicalWalletOverviewError(code)
  return value
}

function requireString(value: unknown, code: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new CanonicalWalletOverviewError(code)
  }
  return value
}

function requireBoolean(value: unknown, code: string): boolean {
  if (typeof value !== 'boolean') throw new CanonicalWalletOverviewError(code)
  return value
}

function requireLiteralBoolean<T extends boolean>(
  value: unknown,
  expected: T,
  code: string,
): T {
  if (value !== expected) throw new CanonicalWalletOverviewError(code)
  return expected
}

function requireSafeInteger(value: unknown, code: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new CanonicalWalletOverviewError(code)
  }
  return value
}

function parseBlockchainPosition(value: unknown): CanonicalBlockchainPosition {
  const row = requireRecord(value, 'BLOCKCHAIN_POSITION_INVALID')
  const assetKind = requireString(row.assetKind, 'BLOCKCHAIN_ASSET_KIND_INVALID')
  if (assetKind !== 'native' && assetKind !== 'erc20') {
    throw new CanonicalWalletOverviewError('BLOCKCHAIN_ASSET_KIND_INVALID')
  }

  if (row.authority !== 'blockchain' || row.network !== 'polygon' || row.chainId !== 137) {
    throw new CanonicalWalletOverviewError('BLOCKCHAIN_AUTHORITY_INVALID')
  }

  const decimals = requireSafeInteger(row.decimals, 'BLOCKCHAIN_DECIMALS_INVALID')
  if (decimals < 0 || decimals > 255) {
    throw new CanonicalWalletOverviewError('BLOCKCHAIN_DECIMALS_INVALID')
  }

  return {
    authority: 'blockchain',
    network: 'polygon',
    chainId: 137,
    accountAddress: requireString(row.accountAddress, 'BLOCKCHAIN_ACCOUNT_INVALID'),
    assetKind,
    assetAddress: row.assetAddress === null ? null : requireString(row.assetAddress, 'BLOCKCHAIN_ASSET_ADDRESS_INVALID'),
    symbol: requireString(row.symbol, 'BLOCKCHAIN_SYMBOL_INVALID'),
    decimals,
    rawBalance: requireString(row.rawBalance, 'BLOCKCHAIN_RAW_BALANCE_INVALID'),
    formattedBalance: requireString(row.formattedBalance, 'BLOCKCHAIN_FORMATTED_BALANCE_INVALID'),
  }
}

function parseBlockchain(value: unknown): CanonicalBlockchainPortfolio | undefined {
  if (value === undefined) return undefined
  const row = requireRecord(value, 'BLOCKCHAIN_PORTFOLIO_INVALID')
  if (row.network !== 'polygon' || row.chainId !== 137) {
    throw new CanonicalWalletOverviewError('BLOCKCHAIN_NETWORK_INVALID')
  }

  const status = requireString(row.status, 'BLOCKCHAIN_STATUS_INVALID')
  if (!['not_linked', 'available', 'degraded', 'unavailable'].includes(status)) {
    throw new CanonicalWalletOverviewError('BLOCKCHAIN_STATUS_INVALID')
  }

  if (!Array.isArray(row.positions)) {
    throw new CanonicalWalletOverviewError('BLOCKCHAIN_POSITIONS_INVALID')
  }

  return {
    network: 'polygon',
    chainId: 137,
    accountAddress: row.accountAddress === null ? null : requireString(row.accountAddress, 'BLOCKCHAIN_ACCOUNT_INVALID'),
    status: status as CanonicalBlockchainPortfolio['status'],
    reason: row.reason === null ? null : requireString(row.reason, 'BLOCKCHAIN_REASON_INVALID'),
    positions: row.positions.map(parseBlockchainPosition),
    asOf: requireString(row.asOf, 'BLOCKCHAIN_AS_OF_INVALID'),
  }
}

/**
 * Parses only the subset of the canonical CTG One wallet contract this legacy
 * client is allowed to trust for display. It deliberately fails closed if the
 * server ever advertises journal posting or money movement through this read
 * contract.
 *
 * The result is an ephemeral read model. Callers must not persist its financial
 * values into Zustand/localStorage as a new source of truth.
 */
export function parseCanonicalWalletOverview(value: unknown): CanonicalWalletOverview {
  const root = requireRecord(value, 'OVERVIEW_INVALID')
  if (root.version !== CANONICAL_WALLET_OVERVIEW_VERSION) {
    throw new CanonicalWalletOverviewError('OVERVIEW_VERSION_UNSUPPORTED')
  }

  const user = requireRecord(root.user, 'USER_INVALID')
  const balance = requireRecord(root.balance, 'BALANCE_INVALID')
  const capabilities = requireRecord(root.capabilities, 'CAPABILITIES_INVALID')

  if (balance.authority !== CANONICAL_COP_BALANCE_AUTHORITY) {
    throw new CanonicalWalletOverviewError('COP_BALANCE_AUTHORITY_INVALID')
  }
  if (balance.journalPostingEnabled !== false) {
    throw new CanonicalWalletOverviewError('JOURNAL_AUTHORITY_UNEXPECTED')
  }
  if (capabilities.journalPosting !== false || capabilities.moneyMovement !== false) {
    throw new CanonicalWalletOverviewError('MONEY_MOVEMENT_CAPABILITY_UNEXPECTED')
  }

  const kycStatus = requireString(user.kycStatus, 'KYC_STATUS_INVALID')
  if (!['not_submitted', 'pending', 'verified', 'rejected'].includes(kycStatus)) {
    throw new CanonicalWalletOverviewError('KYC_STATUS_INVALID')
  }

  return {
    version: CANONICAL_WALLET_OVERVIEW_VERSION,
    asOf: requireString(root.asOf, 'OVERVIEW_AS_OF_INVALID'),
    user: {
      id: requireString(user.id, 'USER_ID_INVALID'),
      kycStatus: kycStatus as CanonicalWalletOverview['user']['kycStatus'],
    },
    balance: {
      accountId: requireString(balance.accountId, 'BALANCE_ACCOUNT_INVALID'),
      currency: requireString(balance.currency, 'BALANCE_CURRENCY_INVALID'),
      availableBalanceCents: requireSafeInteger(balance.availableBalanceCents, 'BALANCE_AMOUNT_INVALID'),
      authority: CANONICAL_COP_BALANCE_AUTHORITY,
      journalPostingEnabled: false,
      updatedAt: requireString(balance.updatedAt, 'BALANCE_UPDATED_AT_INVALID'),
    },
    blockchain: parseBlockchain(root.blockchain),
    capabilities: {
      copBalanceRead: requireLiteralBoolean(capabilities.copBalanceRead, true, 'COP_READ_CAPABILITY_INVALID'),
      walletIdentityRead: requireLiteralBoolean(capabilities.walletIdentityRead, true, 'IDENTITY_READ_CAPABILITY_INVALID'),
      activityRead: requireLiteralBoolean(capabilities.activityRead, true, 'ACTIVITY_READ_CAPABILITY_INVALID'),
      journalPosting: false,
      moneyMovement: false,
      blockchainBalances: requireBoolean(capabilities.blockchainBalances, 'BLOCKCHAIN_READ_CAPABILITY_INVALID'),
      investmentPositions: requireLiteralBoolean(capabilities.investmentPositions, false, 'INVESTMENT_CAPABILITY_INVALID'),
    },
  }
}

/**
 * Transport-neutral loader. The future Supabase/Privy session bridge can inject
 * an authenticated fetcher without coupling canonical parsing to today's Privy
 * login flow or browser cookies.
 */
export async function loadCanonicalWalletOverview(
  loader: () => Promise<unknown>,
): Promise<CanonicalWalletOverview> {
  return parseCanonicalWalletOverview(await loader())
}
