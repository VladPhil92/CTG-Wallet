import { parseCopAccountRead, type CopAccountRead } from './copAccountRead'
import { parseFinancialIntegration, type FinancialIntegration } from './financialIntegration'
import {
  CTG_ONE_POLYGON_CHAIN_ID,
  CTG_ONE_WALLET_OVERVIEW_VERSION,
  isSupportedCtgOneCopBalanceAuthority,
  type CtgOneCopBalanceAuthority,
} from '@/config/ctgOne'

export const CANONICAL_WALLET_OVERVIEW_VERSION = CTG_ONE_WALLET_OVERVIEW_VERSION

const EVM_ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/

export interface CanonicalWalletBalance {
  accountId: string
  currency: string
  availableBalanceCents: number
  authority: CtgOneCopBalanceAuthority
  journalPostingEnabled: boolean
  updatedAt: string
}

export interface CanonicalWalletIdentity {
  provider: 'privy'
  status: 'pending' | 'verified' | 'revoked'
  linkMode: 'new' | 'legacy_preserve'
  linkedAt: string | null
  verifiedAt: string | null
}

export interface CanonicalExternalAccount {
  id: string
  provider: 'privy' | 'external'
  chainFamily: 'evm' | 'bitcoin'
  accountKind: 'embedded' | 'external' | 'watch_only'
  address: string
  status: 'pending' | 'verified' | 'revoked'
  isPrimary: boolean
  legacyPreserved: boolean
  verifiedAt: string | null
}

export interface CanonicalBlockchainPosition {
  authority: 'blockchain'
  network: 'polygon'
  chainId: typeof CTG_ONE_POLYGON_CHAIN_ID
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
  chainId: typeof CTG_ONE_POLYGON_CHAIN_ID
  accountAddress: string | null
  status: 'not_linked' | 'available' | 'degraded' | 'unavailable'
  reason: string | null
  positions: CanonicalBlockchainPosition[]
  asOf: string
}

export type CanonicalWalletActivitySource = 'legacy_transaction' | 'wallet_intent' | 'ledger_entry'
export type CanonicalWalletActivityDirection = 'credit' | 'debit' | null

export interface CanonicalWalletActivityItem {
  id: string
  source: CanonicalWalletActivitySource
  kind: string
  rail: string | null
  status: string
  currency: string
  amountCents: number | null
  direction: CanonicalWalletActivityDirection
  reference: string | null
  occurredAt: string
  settledAt: string | null
}

export type CanonicalCopTopUpRail = 'bank_transfer' | 'bre_b_qr'

export interface CanonicalCopTopUpAction {
  currency: 'COP'
  submissionMode: 'ctg_one_web'
  path: '/dashboard/depositos'
  rails: CanonicalCopTopUpRail[]
  requiresKyc: true
}

export interface CanonicalWalletOverview {
  version: typeof CANONICAL_WALLET_OVERVIEW_VERSION
  asOf: string
  user: {
    id: string
    kycStatus: 'not_submitted' | 'pending' | 'verified' | 'rejected'
  }
  balance: CanonicalWalletBalance
  identity: CanonicalWalletIdentity | null
  externalAccounts: CanonicalExternalAccount[]
  blockchain?: CanonicalBlockchainPortfolio
  copTopUp?: CanonicalCopTopUpAction
  activity: CanonicalWalletActivityItem[]
  financialIntegration?: FinancialIntegration
  copAccount?: CopAccountRead
  capabilities: {
    copBalanceRead: true
    walletIdentityRead: true
    activityRead: true
    journalPosting: boolean
    moneyMovement: false
    blockchainBalances: boolean
    investmentPositions: false
    copTopUp: boolean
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

function nullableString(value: unknown, code: string): string | null {
  return value === null ? null : requireString(value, code)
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

function requireNonNegativeSafeInteger(value: unknown, code: string): number {
  const parsed = requireSafeInteger(value, code)
  if (parsed < 0) throw new CanonicalWalletOverviewError(code)
  return parsed
}

function nullableNonNegativeSafeInteger(value: unknown, code: string): number | null {
  return value === null ? null : requireNonNegativeSafeInteger(value, code)
}

function requireOneOf<T extends string>(value: unknown, allowed: readonly T[], code: string): T {
  const parsed = requireString(value, code)
  if (!allowed.includes(parsed as T)) throw new CanonicalWalletOverviewError(code)
  return parsed as T
}

function requireEvmAddress(value: unknown, code: string): string {
  const address = requireString(value, code)
  if (!EVM_ADDRESS_RE.test(address)) throw new CanonicalWalletOverviewError(code)
  return address.toLowerCase()
}

function parseIdentity(value: unknown): CanonicalWalletIdentity | null {
  if (value === null) return null
  const row = requireRecord(value, 'IDENTITY_INVALID')
  if (row.provider !== 'privy') throw new CanonicalWalletOverviewError('IDENTITY_PROVIDER_INVALID')

  return {
    provider: 'privy',
    status: requireOneOf(row.status, ['pending', 'verified', 'revoked'] as const, 'IDENTITY_STATUS_INVALID'),
    linkMode: requireOneOf(row.linkMode, ['new', 'legacy_preserve'] as const, 'IDENTITY_LINK_MODE_INVALID'),
    linkedAt: nullableString(row.linkedAt, 'IDENTITY_LINKED_AT_INVALID'),
    verifiedAt: nullableString(row.verifiedAt, 'IDENTITY_VERIFIED_AT_INVALID'),
  }
}

function parseExternalAccount(value: unknown): CanonicalExternalAccount {
  const row = requireRecord(value, 'EXTERNAL_ACCOUNT_INVALID')
  const chainFamily = requireOneOf(row.chainFamily, ['evm', 'bitcoin'] as const, 'EXTERNAL_ACCOUNT_CHAIN_INVALID')
  const rawAddress = requireString(row.address, 'EXTERNAL_ACCOUNT_ADDRESS_INVALID')
  if (chainFamily === 'evm' && !EVM_ADDRESS_RE.test(rawAddress)) {
    throw new CanonicalWalletOverviewError('EXTERNAL_ACCOUNT_ADDRESS_INVALID')
  }

  return {
    id: requireString(row.id, 'EXTERNAL_ACCOUNT_ID_INVALID'),
    provider: requireOneOf(row.provider, ['privy', 'external'] as const, 'EXTERNAL_ACCOUNT_PROVIDER_INVALID'),
    chainFamily,
    accountKind: requireOneOf(row.accountKind, ['embedded', 'external', 'watch_only'] as const, 'EXTERNAL_ACCOUNT_KIND_INVALID'),
    address: chainFamily === 'evm' ? rawAddress.toLowerCase() : rawAddress,
    status: requireOneOf(row.status, ['pending', 'verified', 'revoked'] as const, 'EXTERNAL_ACCOUNT_STATUS_INVALID'),
    isPrimary: requireBoolean(row.isPrimary, 'EXTERNAL_ACCOUNT_PRIMARY_INVALID'),
    legacyPreserved: requireBoolean(row.legacyPreserved, 'EXTERNAL_ACCOUNT_LEGACY_INVALID'),
    verifiedAt: nullableString(row.verifiedAt, 'EXTERNAL_ACCOUNT_VERIFIED_AT_INVALID'),
  }
}

function parseBlockchainPosition(value: unknown): CanonicalBlockchainPosition {
  const row = requireRecord(value, 'BLOCKCHAIN_POSITION_INVALID')
  const assetKind = requireString(row.assetKind, 'BLOCKCHAIN_ASSET_KIND_INVALID')
  if (assetKind !== 'native' && assetKind !== 'erc20') {
    throw new CanonicalWalletOverviewError('BLOCKCHAIN_ASSET_KIND_INVALID')
  }

  if (
    row.authority !== 'blockchain' ||
    row.network !== 'polygon' ||
    row.chainId !== CTG_ONE_POLYGON_CHAIN_ID
  ) {
    throw new CanonicalWalletOverviewError('BLOCKCHAIN_AUTHORITY_INVALID')
  }

  const decimals = requireSafeInteger(row.decimals, 'BLOCKCHAIN_DECIMALS_INVALID')
  if (decimals < 0 || decimals > 255) {
    throw new CanonicalWalletOverviewError('BLOCKCHAIN_DECIMALS_INVALID')
  }

  const accountAddress = requireEvmAddress(row.accountAddress, 'BLOCKCHAIN_ACCOUNT_INVALID')
  const assetAddress = row.assetAddress === null
    ? null
    : requireEvmAddress(row.assetAddress, 'BLOCKCHAIN_ASSET_ADDRESS_INVALID')

  return {
    authority: 'blockchain',
    network: 'polygon',
    chainId: CTG_ONE_POLYGON_CHAIN_ID,
    accountAddress,
    assetKind,
    assetAddress,
    symbol: requireString(row.symbol, 'BLOCKCHAIN_SYMBOL_INVALID'),
    decimals,
    rawBalance: requireString(row.rawBalance, 'BLOCKCHAIN_RAW_BALANCE_INVALID'),
    formattedBalance: requireString(row.formattedBalance, 'BLOCKCHAIN_FORMATTED_BALANCE_INVALID'),
  }
}

function parseBlockchain(value: unknown): CanonicalBlockchainPortfolio | undefined {
  if (value === undefined) return undefined
  const row = requireRecord(value, 'BLOCKCHAIN_PORTFOLIO_INVALID')
  if (row.network !== 'polygon' || row.chainId !== CTG_ONE_POLYGON_CHAIN_ID) {
    throw new CanonicalWalletOverviewError('BLOCKCHAIN_NETWORK_INVALID')
  }

  const status = requireString(row.status, 'BLOCKCHAIN_STATUS_INVALID')
  if (!['not_linked', 'available', 'degraded', 'unavailable'].includes(status)) {
    throw new CanonicalWalletOverviewError('BLOCKCHAIN_STATUS_INVALID')
  }
  if (!Array.isArray(row.positions)) {
    throw new CanonicalWalletOverviewError('BLOCKCHAIN_POSITIONS_INVALID')
  }

  const accountAddress = row.accountAddress === null
    ? null
    : requireEvmAddress(row.accountAddress, 'BLOCKCHAIN_ACCOUNT_INVALID')
  const positions = row.positions.map(parseBlockchainPosition)
  if (accountAddress && positions.some((position) => position.accountAddress !== accountAddress)) {
    throw new CanonicalWalletOverviewError('BLOCKCHAIN_ACCOUNT_MISMATCH')
  }

  return {
    network: 'polygon',
    chainId: CTG_ONE_POLYGON_CHAIN_ID,
    accountAddress,
    status: status as CanonicalBlockchainPortfolio['status'],
    reason: row.reason === null ? null : requireString(row.reason, 'BLOCKCHAIN_REASON_INVALID'),
    positions,
    asOf: requireString(row.asOf, 'BLOCKCHAIN_AS_OF_INVALID'),
  }
}

function parseCopTopUp(value: unknown, enabled: boolean): CanonicalCopTopUpAction | undefined {
  if (!enabled) {
    if (value !== undefined) throw new CanonicalWalletOverviewError('COP_TOP_UP_CAPABILITY_MISMATCH')
    return undefined
  }

  const row = requireRecord(value, 'COP_TOP_UP_ACTION_REQUIRED')
  if (
    row.currency !== 'COP' ||
    row.submissionMode !== 'ctg_one_web' ||
    row.path !== '/dashboard/depositos' ||
    row.requiresKyc !== true
  ) {
    throw new CanonicalWalletOverviewError('COP_TOP_UP_ACTION_INVALID')
  }
  if (!Array.isArray(row.rails) || row.rails.length === 0) {
    throw new CanonicalWalletOverviewError('COP_TOP_UP_RAILS_INVALID')
  }

  const rails = row.rails.map((rail) =>
    requireOneOf(rail, ['bank_transfer', 'bre_b_qr'] as const, 'COP_TOP_UP_RAIL_INVALID'),
  )
  if (new Set(rails).size !== rails.length) {
    throw new CanonicalWalletOverviewError('COP_TOP_UP_RAILS_DUPLICATED')
  }

  return {
    currency: 'COP',
    submissionMode: 'ctg_one_web',
    path: '/dashboard/depositos',
    rails,
    requiresKyc: true,
  }
}

function parseActivityItem(value: unknown): CanonicalWalletActivityItem {
  const row = requireRecord(value, 'ACTIVITY_ITEM_INVALID')
  const source = requireOneOf(
    row.source,
    ['legacy_transaction', 'wallet_intent', 'ledger_entry'] as const,
    'ACTIVITY_SOURCE_INVALID',
  )
  const direction = row.direction === undefined || row.direction === null
    ? null
    : requireOneOf(row.direction, ['credit', 'debit'] as const, 'ACTIVITY_DIRECTION_INVALID')
  if (source === 'ledger_entry' && direction === null) {
    throw new CanonicalWalletOverviewError('LEDGER_ACTIVITY_DIRECTION_REQUIRED')
  }

  return {
    id: requireString(row.id, 'ACTIVITY_ID_INVALID'),
    source,
    kind: requireString(row.kind, 'ACTIVITY_KIND_INVALID'),
    rail: nullableString(row.rail, 'ACTIVITY_RAIL_INVALID'),
    status: requireString(row.status, 'ACTIVITY_STATUS_INVALID'),
    currency: requireString(row.currency, 'ACTIVITY_CURRENCY_INVALID'),
    amountCents: nullableNonNegativeSafeInteger(row.amountCents, 'ACTIVITY_AMOUNT_INVALID'),
    direction,
    reference: nullableString(row.reference, 'ACTIVITY_REFERENCE_INVALID'),
    occurredAt: requireString(row.occurredAt, 'ACTIVITY_OCCURRED_AT_INVALID'),
    settledAt: nullableString(row.settledAt, 'ACTIVITY_SETTLED_AT_INVALID'),
  }
}

/**
 * Parses the display-safe subset of the canonical CTG One wallet contract.
 * Financial values remain ephemeral read data in this client: they must not be
 * copied into Zustand/localStorage as a new source of truth.
 *
 * During the controlled ledger cutover the client accepts both the legacy
 * compatibility authority and `ctg_ledger_v2`. The journal flag must match the
 * declared authority exactly, so a partial server rollout fails closed.
 */
export function parseCanonicalWalletOverview(value: unknown): CanonicalWalletOverview {
  const root = requireRecord(value, 'OVERVIEW_INVALID')
  if (root.version !== CANONICAL_WALLET_OVERVIEW_VERSION) {
    throw new CanonicalWalletOverviewError('OVERVIEW_VERSION_UNSUPPORTED')
  }

  const user = requireRecord(root.user, 'USER_INVALID')
  const balance = requireRecord(root.balance, 'BALANCE_INVALID')
  const capabilities = requireRecord(root.capabilities, 'CAPABILITIES_INVALID')

  if (!isSupportedCtgOneCopBalanceAuthority(balance.authority)) {
    throw new CanonicalWalletOverviewError('COP_BALANCE_AUTHORITY_INVALID')
  }
  const balanceAuthority = balance.authority
  const journalPostingEnabled = requireBoolean(
    balance.journalPostingEnabled,
    'JOURNAL_AUTHORITY_INVALID',
  )
  const expectedJournalPosting = balanceAuthority === 'ctg_ledger_v2'
  if (journalPostingEnabled !== expectedJournalPosting) {
    throw new CanonicalWalletOverviewError('JOURNAL_AUTHORITY_MISMATCH')
  }
  if (requireBoolean(capabilities.journalPosting, 'JOURNAL_CAPABILITY_INVALID') !== expectedJournalPosting) {
    throw new CanonicalWalletOverviewError('JOURNAL_CAPABILITY_MISMATCH')
  }
  requireLiteralBoolean(capabilities.moneyMovement, false, 'MONEY_MOVEMENT_CAPABILITY_UNEXPECTED')

  const kycStatus = requireString(user.kycStatus, 'KYC_STATUS_INVALID')
  if (!['not_submitted', 'pending', 'verified', 'rejected'].includes(kycStatus)) {
    throw new CanonicalWalletOverviewError('KYC_STATUS_INVALID')
  }

  if (!Array.isArray(root.externalAccounts)) {
    throw new CanonicalWalletOverviewError('EXTERNAL_ACCOUNTS_INVALID')
  }
  if (!Array.isArray(root.activity)) {
    throw new CanonicalWalletOverviewError('ACTIVITY_INVALID')
  }

  const copTopUpEnabled = capabilities.copTopUp === undefined
    ? false
    : requireBoolean(capabilities.copTopUp, 'COP_TOP_UP_CAPABILITY_INVALID')
  const copTopUp = parseCopTopUp(root.copTopUp, copTopUpEnabled)

  if (copTopUpEnabled && kycStatus !== 'verified') {
    throw new CanonicalWalletOverviewError('COP_TOP_UP_KYC_MISMATCH')
  }

  const ownerId = requireString(user.id, 'USER_ID_INVALID')
  const extension = parseFinancialIntegration(root.financialIntegration, ownerId)
  const copAccount = balanceAuthority === 'ctg_ledger_v2' && balance.currency === 'COP'
    ? parseCopAccountRead(root.copAccount, { ownerId, asOf: requireString(root.asOf, 'OVERVIEW_AS_OF_INVALID'), availableCents: requireNonNegativeSafeInteger(balance.availableBalanceCents, 'BALANCE_AMOUNT_INVALID') })
    : null
  return {
    ...(extension ? { financialIntegration: extension } : {}),
    ...(copAccount ? { copAccount } : {}),
    version: CANONICAL_WALLET_OVERVIEW_VERSION,
    asOf: requireString(root.asOf, 'OVERVIEW_AS_OF_INVALID'),
    user: {
      id: requireString(user.id, 'USER_ID_INVALID'),
      kycStatus: kycStatus as CanonicalWalletOverview['user']['kycStatus'],
    },
    balance: {
      accountId: requireString(balance.accountId, 'BALANCE_ACCOUNT_INVALID'),
      currency: requireString(balance.currency, 'BALANCE_CURRENCY_INVALID'),
      availableBalanceCents: requireNonNegativeSafeInteger(balance.availableBalanceCents, 'BALANCE_AMOUNT_INVALID'),
      authority: balanceAuthority,
      journalPostingEnabled,
      updatedAt: requireString(balance.updatedAt, 'BALANCE_UPDATED_AT_INVALID'),
    },
    identity: parseIdentity(root.identity),
    externalAccounts: root.externalAccounts.map(parseExternalAccount),
    blockchain: parseBlockchain(root.blockchain),
    ...(copTopUp ? { copTopUp } : {}),
    activity: root.activity.map(parseActivityItem),
    capabilities: {
      copBalanceRead: requireLiteralBoolean(capabilities.copBalanceRead, true, 'COP_READ_CAPABILITY_INVALID'),
      walletIdentityRead: requireLiteralBoolean(capabilities.walletIdentityRead, true, 'IDENTITY_READ_CAPABILITY_INVALID'),
      activityRead: requireLiteralBoolean(capabilities.activityRead, true, 'ACTIVITY_READ_CAPABILITY_INVALID'),
      journalPosting: expectedJournalPosting,
      moneyMovement: false,
      blockchainBalances: requireBoolean(capabilities.blockchainBalances, 'BLOCKCHAIN_READ_CAPABILITY_INVALID'),
      investmentPositions: requireLiteralBoolean(capabilities.investmentPositions, false, 'INVESTMENT_CAPABILITY_INVALID'),
      copTopUp: copTopUpEnabled,
    },
  }
}

/**
 * Transport-neutral loader. Canonical auth can inject an authenticated fetcher
 * without coupling validation to browser cookies or local wallet state.
 */
export async function loadCanonicalWalletOverview(
  loader: () => Promise<unknown>,
): Promise<CanonicalWalletOverview> {
  return parseCanonicalWalletOverview(await loader())
}
