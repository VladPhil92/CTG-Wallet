// ============================================================
// CTG WALLET — Core Type Definitions
// All data shapes used across the application
// ============================================================

// ── ASSETS ────────────────────────────────────────────────
/** Phase 3: supported blockchain networks */
export type ChainId = 'polygon' | 'ethereum' | 'bnb' | 'bitcoin'

export type AssetSymbol = 'CTG' | 'USDC' | 'USDT' | 'POL' | 'WETH' | 'WBTC' | 'ETH' | 'BNB' | 'BTC'

export interface Asset {
  symbol:       AssetSymbol
  name:         string
  color:        string
  bgColor:      string
  decimals:     number
  network:      'Polygon' | 'Ethereum' | 'BNB Chain' | 'Bitcoin'
  chainId:      ChainId        // Phase 3: which chain this asset lives on
  contractAddress: string      // ERC-20 address ('0x0' for native coins, '' for Bitcoin)
  coingeckoId:  string         // for price feeds
  isStable:     boolean
  phase:        1 | 2          // 1 = launch, 2 = phase 2
  priceUSD?:    number         // optional static price for fallback
}

/** Phase 3: chain metadata for NetworkSelector UI */
export interface ChainConfig {
  name:         string
  color:        string
  icon:         string
  rpcUrl?:      string
  explorerUrl:  string
  nativeSymbol: AssetSymbol
  chainIdNum?:  number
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

// ── CTG ECOSYSTEM — REWARDS ────────────────────────────────
export type MembershipTier = 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM' | 'DIAMOND'
export type BookingCategory = 'FLIGHT' | 'HOTEL' | 'CAR_RENTAL' | 'CRUISE' | 'TOUR_PACKAGE' | 'RESTAURANT' | 'ACTIVITY' | 'TRANSPORT'

export interface MemberProfile {
  totalPoints:      bigint
  availablePoints:  bigint
  lifetimePoints:   bigint
  tier:             number   // 0=BRONZE..4=DIAMOND
  tierExpiryDate:   bigint
  lastActivityDate: bigint
  joinDate:         bigint
  totalBookings:    bigint
  totalSpent:       bigint
  isVIP:            boolean
}

export interface RewardItem {
  name:               string
  description:        string
  pointsCost:         bigint
  tokenValue:         bigint
  discountPercentage: bigint
  isActive:           boolean
  availableQuantity:  bigint
  minimumTier:        number
}

export interface ReferralInfo {
  referrer:         string
  referralCount:    bigint
  totalEarned:      bigint
  lastReferralDate: bigint
}

// ── CTG ECOSYSTEM — STAKING ────────────────────────────────
export type StakingPoolType = 'FLEXIBLE' | 'LOCKED_30' | 'LOCKED_90' | 'LOCKED_180' | 'LOCKED_365' | 'DESTINATION' | 'SEASONAL'
export type StakingBenefitTier = 'NONE' | 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM' | 'DIAMOND'

export interface OnChainStakingPool {
  name:         string
  poolType:     number
  totalStaked:  bigint
  capacity:     bigint
  baseAPY:      bigint   // basis points
  bonusAPY:     bigint
  minStake:     bigint
  maxStake:     bigint
  lockDuration: bigint
  isActive:     boolean
  destination:  number
  season:       number
  startTime:    bigint
  endTime:      bigint
}

export interface OnChainStakeInfo {
  amount:             bigint
  startTime:          bigint
  lastRewardTime:     bigint
  lockEndTime:        bigint
  poolId:             bigint
  accumulatedRewards: bigint
  tier:               number
  isActive:           boolean
}

export interface UserStakingInfo {
  totalStaked:          bigint
  totalRewardsEarned:   bigint
  totalRewardsClaimed:  bigint
  currentTier:          number
  stakingStartDate:     bigint
  lastActionDate:       bigint
  activeStakeIds:       bigint[]
}

export interface TravelBenefit {
  discountPercentage:  bigint  // basis points
  cashbackMultiplier:  bigint
  earlyAccessHours:    bigint
  prioritySupport:     boolean
  loungeAccess:        boolean
  freeUpgrades:        boolean
  companionDiscount:   bigint
}

// ── CTG ECOSYSTEM — BOOKING ────────────────────────────────
export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'REFUNDED' | 'DISPUTED' | 'RESOLVED'
export type ServiceType = 'FLIGHT' | 'HOTEL' | 'PACKAGE' | 'CRUISE' | 'CAR_RENTAL' | 'ACTIVITY' | 'RESTAURANT' | 'TRANSPORT'

export interface OnChainBooking {
  bookingId:         bigint
  traveler:          string
  serviceProvider:   string
  amount:            bigint
  escrowAmount:      bigint
  serviceType:       number
  status:            number
  bookingDate:       bigint
  serviceDate:       bigint
  checkInDate:       bigint
  checkOutDate:      bigint
  bookingReference:  string
  refundPolicy:      number
  refundDeadline:    bigint
  cancellationFee:   bigint
  pointsEarned:      boolean
  cashbackIssued:    boolean
}

export interface OnChainServiceProvider {
  name:              string
  providerType:      string
  walletAddress:     string
  totalBookings:     bigint
  completedBookings: bigint
  cancelledBookings: bigint
  disputedBookings:  bigint
  averageRating:     bigint
  isVerified:        boolean
  isActive:          boolean
  commission:        bigint
}

// ── PRICE ALERTS ──────────────────────────────────────────
export interface PriceAlert {
  id:          string
  asset:       AssetSymbol
  condition:   'above' | 'below'
  targetPrice: number
  active:      boolean
  triggered:   boolean
  createdAt:   number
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
