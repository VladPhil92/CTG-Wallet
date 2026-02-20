// ============================================================
// CTG WALLET — Core Type Definitions
// All data shapes used across the application
// ============================================================

// ── ASSETS ────────────────────────────────────────────────
export type AssetSymbol = 'CTG' | 'USDC' | 'USDT' | 'POL' | 'WETH' | 'WBTC'

export interface Asset {
  symbol:       AssetSymbol
  name:         string
  color:        string
  bgColor:      string
  decimals:     number
  network:      'Polygon'
  contractAddress: string   // ERC-20 contract address on Polygon
  coingeckoId:  string      // for price feeds
  isStable:     boolean
  phase:        1 | 2       // 1 = launch, 2 = phase 2
  priceUSD?:    number      // optional static price for fallback
}

export interface AssetBalance {
  symbol:    AssetSymbol
  balance:   string         // string to avoid floating point issues (BigNumber)
  balanceUSD: number
  price:     number
  priceChange24h: number
}

export interface PricePoint {
  timestamp: number
  price:     number
}

// ── TRANSACTIONS ───────────────────────────────────────────
export type TxType = 'send' | 'receive' | 'swap' | 'buy' | 'sell' | 'offramp' | 'onramp' | 'reward' | 'stake' | 'unstake'
export type TxStatus = 'pending' | 'confirmed' | 'failed'

export interface Transaction {
  id:          string
  type:        TxType
  status:      TxStatus
  hash:        string          // blockchain tx hash
  asset:       AssetSymbol
  amount:      string          // BigNumber string
  amountUSD:   number
  toAsset?:    AssetSymbol     // for swaps
  toAmount?:   string          // for swaps
  from?:       string          // address or username
  to?:         string          // address or username
  fee:         string          // gas fee in POL
  feeUSD:      number
  timestamp:   number          // unix ms
  blockNumber?: number
  // fiat off-ramp specific
  fiatAmount?:   number
  fiatCurrency?: FiatCurrency
  bankId?:       string
  // ecosystem specific
  description?:  string
  ecosystemUnit?: string
}

// ── FIAT ───────────────────────────────────────────────────
export type FiatCurrency = 'COP' | 'USD' | 'EUR' | 'MXN'

export interface FiatRate {
  currency: FiatCurrency
  rate:     number            // USD → currency
  updatedAt: number
}

export interface BankAccount {
  id:         string
  name:       string          // "Bancolombia"
  last4:      string
  accountType: 'savings' | 'checking' | 'digital'
  currency:   FiatCurrency
  isVerified: boolean
  isDefault:  boolean
}

// ── USER / WALLET ──────────────────────────────────────────
export type KycStatus = 'none' | 'pending' | 'verified' | 'rejected'

export interface WalletUser {
  id:           string
  address:      string        // Polygon address 0x...
  username?:    string        // @handle
  displayName:  string
  avatarUrl?:   string
  kycStatus:    KycStatus
  ecosystemRole?: string      // "CEO", "Asesor Comercial", etc.
  createdAt:    number
}

export interface WalletState {
  user:          WalletUser | null
  balances:      Record<AssetSymbol, AssetBalance>
  prices:        Record<AssetSymbol, number>
  priceHistory:  Record<AssetSymbol, PricePoint[]>
  fiatRates:     Record<FiatCurrency, FiatRate>
  bankAccounts:  BankAccount[]
  transactions:  Transaction[]
  currency:      FiatCurrency  // preferred display currency
  isLocked:      boolean
  lastSynced:    number
}

// ── OFF-RAMP ───────────────────────────────────────────────
export interface OffRampQuote {
  asset:           AssetSymbol
  assetAmount:     string
  fiatCurrency:    FiatCurrency
  fiatAmount:      number
  exchangeRate:    number
  fee:             number
  feeBreakdown: {
    platformFee:  number
    networkFee:   number
    partnerFee:   number
  }
  estimatedArrival: string     // "1-3 business days"
  provider:        string      // "Transak"
  quoteId:         string
  expiresAt:       number      // unix ms
}

// ── SWAP ───────────────────────────────────────────────────
export interface SwapQuote {
  fromAsset:       AssetSymbol
  toAsset:         AssetSymbol
  fromAmount:      string
  toAmount:        string
  exchangeRate:    number
  priceImpact:     number      // percentage
  slippage:        number
  fee:             number      // in fromAsset
  route:           string[]    // ["CTG", "USDC"] via QuickSwap
  provider:        '0x' | 'QuickSwap' | 'Uniswap'
  calldata?:       string      // for 0x protocol
  expiresAt:       number
}

// ── STAKING ────────────────────────────────────────────────
export interface StakingPosition {
  id:             string
  amount:         string
  apy:            number
  lockPeriodDays: number
  startDate:      number
  endDate:        number
  rewards:        string
  status:         'active' | 'unlocked' | 'withdrawn'
}

// ── GOVERNANCE ─────────────────────────────────────────────
export interface Proposal {
  id:           string
  title:        string
  description:  string
  category:     string
  status:       'active' | 'passed' | 'rejected' | 'upcoming'
  votesFor:     number
  votesAgainst: number
  quorum:       number
  deadline:     number
  userVote?:    'for' | 'against' | null
}

// ── API RESPONSES ──────────────────────────────────────────
export interface ApiResponse<T> {
  data:    T
  status:  number
  message: string
}

export interface PaginatedResponse<T> {
  data:     T[]
  page:     number
  pageSize: number
  total:    number
  hasMore:  boolean
}
