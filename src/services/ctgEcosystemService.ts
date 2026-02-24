/**
 * CTG Ecosystem Service
 * Read-only integration with the CTG One smart contracts on Polygon Mainnet.
 *
 * Contracts covered:
 *  - CTGOneV3/V4  (token: balance, fees, vesting, whitelist/blacklist status)
 *  - CTGRewards   (loyalty: member profile, rewards catalog, referrals)
 *  - CTGStaking   (staking: pools, positions, rewards, travel benefits)
 *  - CTGBooking   (bookings: escrow, disputes, service providers)
 *  - CTGAccounting(accounting: balances summary, volume metrics)
 *
 * All functions are view/read-only — no signer required.
 * Write operations (stake, redeem, book) will be added in Phase 4
 * once Privy auth provides a real signer.
 */

import { Contract, formatUnits } from 'ethers'
import { getProvider } from './blockchainService'
import { CTG_ECOSYSTEM } from '@/constants'
import type {
  MemberProfile,
  RewardItem,
  ReferralInfo,
  OnChainStakingPool,
  OnChainStakeInfo,
  UserStakingInfo,
  TravelBenefit,
  OnChainBooking,
  OnChainServiceProvider,
} from '@/types'

// ═══════════════════════════════════════════════════════════════════
//                    MINIMAL ABIs (view functions only)
// ═══════════════════════════════════════════════════════════════════

const CTG_TOKEN_ABI = [
  // ERC-20 basics
  'function balanceOf(address owner) view returns (uint256)',
  'function totalSupply() view returns (uint256)',
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function allowance(address owner, address spender) view returns (uint256)',
  // Fee mechanism
  'function calculateFee(uint256 amount) view returns (uint256)',
  'function transferFeePercentage() view returns (uint96)',
  'function feesEnabled() view returns (bool)',
  'function feeRecipient() view returns (address)',
  // Anti-whale
  'function maxTransactionAmount() view returns (uint128)',
  'function maxWalletAmount() view returns (uint128)',
  'function antiWhaleEnabled() view returns (bool)',
  // Blacklist / whitelist
  'function blacklisted(address account) view returns (bool)',
  'function whitelisted(address account) view returns (bool)',
  'function blacklistEnabled() view returns (bool)',
  // Vesting
  'function vestingSchedules(address beneficiary) view returns (uint128 totalAmount, uint128 releasedAmount, uint64 startTime, uint64 duration, uint64 cliffDuration)',
  'function getReleasableAmount(address beneficiary) view returns (uint256)',
  // V4 extras (safe to call on V3 — will just revert, caught by try/catch)
  'function version() view returns (string)',
  'function pendingAdmin() view returns (address)',
  'function blockUpgradeWhenPaused() view returns (bool)',
  // Pause state
  'function paused() view returns (bool)',
]

const CTG_REWARDS_ABI = [
  // Member data
  'function getMemberProfile(address member) view returns (tuple(uint256 totalPoints, uint256 availablePoints, uint256 lifetimePoints, uint8 tier, uint256 tierExpiryDate, uint256 lastActivityDate, uint256 joinDate, uint256 totalBookings, uint256 totalSpent, bool isVIP))',
  'function getAvailableRewards(address member) view returns (tuple(string name, string description, uint256 pointsCost, uint256 tokenValue, uint256 discountPercentage, bool isActive, uint256 availableQuantity, uint8 minimumTier)[])',
  'function calculatePointsForBooking(address member, uint256 amount, uint8 category, address partner) view returns (uint256)',
  // Referral
  'function referrals(address) view returns (address referrer, uint256 referralCount, uint256 totalEarned, uint256 lastReferralDate)',
  // Tier config
  'function tierThresholds(uint8 tier) view returns (uint256)',
  'function tierMultipliers(uint8 tier) view returns (uint256)',
  'function tierCashbackRates(uint8 tier) view returns (uint256)',
  // Points config
  'function basePointsPerToken() view returns (uint256)',
  'function welcomeBonusPoints() view returns (uint256)',
  'function referralBonusPoints() view returns (uint256)',
  // Rewards catalog
  'function rewardsCatalog(uint256 index) view returns (string name, string description, uint256 pointsCost, uint256 tokenValue, uint256 discountPercentage, bool isActive, uint256 availableQuantity, uint8 minimumTier)',
]

const CTG_STAKING_ABI = [
  // User info
  'function getUserInfo(address user) view returns (tuple(uint256 totalStaked, uint256 totalRewardsEarned, uint256 totalRewardsClaimed, uint8 currentTier, uint256 stakingStartDate, uint256 lastActionDate, uint256[] activeStakeIds))',
  'function getStakeInfo(address user, uint256 stakeId) view returns (tuple(uint256 amount, uint256 startTime, uint256 lastRewardTime, uint256 lockEndTime, uint256 poolId, uint256 accumulatedRewards, uint8 tier, bool isActive))',
  'function getUserStakes(address user) view returns (uint256[])',
  'function getActiveStakes(address user) view returns (uint256[])',
  'function getUserTier(address user) view returns (uint8)',
  'function calculateRewards(address user, uint256 stakeId) view returns (uint256)',
  'function getTotalRewards(address user) view returns (uint256)',
  'function getTravelBenefits(address user) view returns (tuple(uint256 discountPercentage, uint256 cashbackMultiplier, uint256 earlyAccessHours, bool prioritySupport, bool loungeAccess, bool freeUpgrades, uint256 companionDiscount))',
  'function getDiscountPercentage(address user) view returns (uint256)',
  // Pool info
  'function getPool(uint256 poolId) view returns (tuple(string name, uint8 poolType, uint256 totalStaked, uint256 capacity, uint256 baseAPY, uint256 bonusAPY, uint256 minStake, uint256 maxStake, uint256 lockDuration, bool isActive, uint8 destination, uint8 season, uint256 startTime, uint256 endTime))',
  'function getActivePools() view returns (uint256[])',
  // Global stats
  'function totalValueLocked() view returns (uint256)',
  'function totalRewardsDistributed() view returns (uint256)',
  'function totalUniqueStakers() view returns (uint256)',
  // Tier config
  'function tierThresholds(uint8 tier) view returns (uint256)',
  'function tierBenefits(uint8 tier) view returns (uint256 discountPercentage, uint256 cashbackMultiplier, uint256 earlyAccessHours, bool prioritySupport, bool loungeAccess, bool freeUpgrades, uint256 companionDiscount)',
]

const CTG_BOOKING_ABI = [
  // Booking data
  'function getBooking(uint256 bookingId) view returns (tuple(uint256 bookingId, address traveler, address serviceProvider, uint256 amount, uint256 escrowAmount, uint8 serviceType, uint8 status, uint256 bookingDate, uint256 serviceDate, uint256 checkInDate, uint256 checkOutDate, string bookingReference, uint8 refundPolicy, uint256 refundDeadline, uint256 cancellationFee, bool pointsEarned, bool cashbackIssued))',
  'function getUserBookings(address user) view returns (uint256[])',
  'function getProviderBookings(address provider) view returns (uint256[])',
  'function getPaymentSplits(uint256 bookingId) view returns (tuple(address recipient, uint256 percentage, uint256 amount, bool isPaid, string description)[])',
  'function getDispute(uint256 bookingId) view returns (tuple(uint256 bookingId, address initiator, uint8 reason, string description, uint256 proposedResolution, uint256 createdAt, uint256 resolvedAt, bool isResolved, address resolver, string resolution))',
  'function getServiceProvider(address provider) view returns (tuple(string name, string providerType, address walletAddress, uint256 totalBookings, uint256 completedBookings, uint256 cancelledBookings, uint256 disputedBookings, uint256 averageRating, bool isVerified, bool isActive, uint256 commission))',
  'function calculateRefundAmount(uint256 bookingId) view returns (uint256)',
  // Global stats
  'function totalBookings() view returns (uint256)',
  'function totalEscrowValue() view returns (uint256)',
  'function platformCommission() view returns (uint256)',
]

const CTG_ACCOUNTING_ABI = [
  'function getAccountSummary(address account) view returns (tuple(uint256 totalReceived, uint256 totalSent, uint256 totalFeesPaid, uint256 totalRewardsEarned, uint256 totalStaked, uint256 totalBurned, uint256 currentBalance, uint256 avgBuyPrice, uint256 avgSellPrice, uint256 realizedPnL, uint256 unrealizedPnL), uint256 currentValueUSD, int256 totalPnL)',
  'function getTransactionHistory(address account, uint256 offset, uint256 limit) view returns (tuple(uint256 id, address from, address to, uint256 amount, uint256 exchangeRate, uint8 currency, uint256 valueInCurrency, uint8 txType, uint256 timestamp, uint256 blockNumber, bytes32 txHash, string memo, bool isTaxable, uint256 gasUsed, uint256 gasPriceGwei)[])',
  'function globalMetrics() view returns (uint256 volume24h, uint256 volume7d, uint256 volume30d, uint256 volumeTotal, uint256 transactionCount24h, uint256 transactionCount7d, uint256 transactionCount30d, uint256 transactionCountTotal)',
  'function currentRates(uint8 currency) view returns (uint256 rate, uint256 timestamp, address oracle, bool isValid)',
]

// ═══════════════════════════════════════════════════════════════════
//                    CONTRACT INSTANCES (lazy)
// ═══════════════════════════════════════════════════════════════════

let _token: Contract | null = null
let _rewards: Contract | null = null
let _staking: Contract | null = null
let _booking: Contract | null = null
let _accounting: Contract | null = null

function getTokenContract(): Contract {
  if (!_token) _token = new Contract(CTG_ECOSYSTEM.token, CTG_TOKEN_ABI, getProvider())
  return _token
}

function getRewardsContract(): Contract {
  if (!_rewards) _rewards = new Contract(CTG_ECOSYSTEM.rewards, CTG_REWARDS_ABI, getProvider())
  return _rewards
}

function getStakingContract(): Contract {
  if (!_staking) _staking = new Contract(CTG_ECOSYSTEM.staking, CTG_STAKING_ABI, getProvider())
  return _staking
}

function getBookingContract(): Contract {
  if (!_booking) _booking = new Contract(CTG_ECOSYSTEM.booking, CTG_BOOKING_ABI, getProvider())
  return _booking
}

function getAccountingContract(): Contract {
  if (!_accounting) _accounting = new Contract(CTG_ECOSYSTEM.accounting, CTG_ACCOUNTING_ABI, getProvider())
  return _accounting
}

// ═══════════════════════════════════════════════════════════════════
//                    CTG TOKEN — Read Functions
// ═══════════════════════════════════════════════════════════════════

/** Get CTG balance formatted (18 decimals) */
export async function getCTGBalance(address: string): Promise<string> {
  const contract = getTokenContract()
  const bal = await contract.balanceOf(address)
  return formatUnits(bal, 18)
}

/** Get total supply formatted */
export async function getCTGTotalSupply(): Promise<string> {
  const contract = getTokenContract()
  const supply = await contract.totalSupply()
  return formatUnits(supply, 18)
}

/** Check if fees are enabled and get current fee % */
export async function getTokenFeeConfig(): Promise<{
  feesEnabled: boolean
  feePercentage: number
  feeRecipient: string
}> {
  const contract = getTokenContract()
  const [enabled, pct, recipient] = await Promise.all([
    contract.feesEnabled(),
    contract.transferFeePercentage(),
    contract.feeRecipient(),
  ])
  return {
    feesEnabled: enabled,
    feePercentage: Number(pct) / 100, // basis points → %
    feeRecipient: recipient,
  }
}

/** Calculate fee for a given amount (in wei) */
export async function calculateTransferFee(amountWei: bigint): Promise<string> {
  const contract = getTokenContract()
  const fee = await contract.calculateFee(amountWei)
  return formatUnits(fee, 18)
}

/** Check blacklist/whitelist status */
export async function getAccountStatus(address: string): Promise<{
  isBlacklisted: boolean
  isWhitelisted: boolean
}> {
  const contract = getTokenContract()
  const [bl, wl] = await Promise.all([
    contract.blacklisted(address),
    contract.whitelisted(address),
  ])
  return { isBlacklisted: bl, isWhitelisted: wl }
}

/** Get vesting schedule for a beneficiary */
export async function getVestingInfo(beneficiary: string): Promise<{
  totalAmount: string
  releasedAmount: string
  releasableNow: string
  startTime: number
  duration: number
  cliffDuration: number
} | null> {
  const contract = getTokenContract()
  const [schedule, releasable] = await Promise.all([
    contract.vestingSchedules(beneficiary),
    contract.getReleasableAmount(beneficiary),
  ])
  if (schedule.totalAmount === 0n) return null
  return {
    totalAmount:    formatUnits(schedule.totalAmount, 18),
    releasedAmount: formatUnits(schedule.releasedAmount, 18),
    releasableNow:  formatUnits(releasable, 18),
    startTime:      Number(schedule.startTime),
    duration:       Number(schedule.duration),
    cliffDuration:  Number(schedule.cliffDuration),
  }
}

/** Check if token is paused */
export async function isTokenPaused(): Promise<boolean> {
  const contract = getTokenContract()
  return contract.paused()
}

/** Try to get contract version (V4 returns "4.0.0", V3 will throw) */
export async function getTokenVersion(): Promise<string> {
  try {
    const contract = getTokenContract()
    return await contract.version()
  } catch {
    return '3.0.0' // V3 doesn't have version()
  }
}

// ═══════════════════════════════════════════════════════════════════
//                    CTG REWARDS — Read Functions
// ═══════════════════════════════════════════════════════════════════

/** Tier number → label */
const MEMBERSHIP_TIER_LABELS = ['BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'DIAMOND'] as const

export function tierLabel(tierNum: number): string {
  return MEMBERSHIP_TIER_LABELS[tierNum] ?? 'UNKNOWN'
}

/** Get member loyalty profile */
export async function getMemberProfile(address: string): Promise<MemberProfile & { tierLabel: string }> {
  const contract = getRewardsContract()
  const p = await contract.getMemberProfile(address)
  return {
    totalPoints:      p.totalPoints,
    availablePoints:  p.availablePoints,
    lifetimePoints:   p.lifetimePoints,
    tier:             p.tier,
    tierExpiryDate:   p.tierExpiryDate,
    lastActivityDate: p.lastActivityDate,
    joinDate:         p.joinDate,
    totalBookings:    p.totalBookings,
    totalSpent:       p.totalSpent,
    isVIP:            p.isVIP,
    tierLabel:        tierLabel(p.tier),
  }
}

/** Get rewards available to redeem for a member */
export async function getAvailableRewards(address: string): Promise<RewardItem[]> {
  const contract = getRewardsContract()
  const rewards: RewardItem[] = await contract.getAvailableRewards(address)
  return rewards
}

/** Get referral info for a member */
export async function getReferralInfo(address: string): Promise<ReferralInfo> {
  const contract = getRewardsContract()
  const r = await contract.referrals(address)
  return {
    referrer:         r.referrer,
    referralCount:    r.referralCount,
    totalEarned:      r.totalEarned,
    lastReferralDate: r.lastReferralDate,
  }
}

/** Calculate how many points a booking would earn */
export async function calculateBookingPoints(
  member: string,
  amountWei: bigint,
  category: number,
  partner: string = '0x0000000000000000000000000000000000000000'
): Promise<bigint> {
  const contract = getRewardsContract()
  return contract.calculatePointsForBooking(member, amountWei, category, partner)
}

/** Get tier configuration (thresholds, multipliers, cashback rates) */
export async function getTierConfig(tierNum: number): Promise<{
  threshold: bigint
  multiplier: bigint
  cashbackRate: bigint
}> {
  const contract = getRewardsContract()
  const [threshold, multiplier, cashbackRate] = await Promise.all([
    contract.tierThresholds(tierNum),
    contract.tierMultipliers(tierNum),
    contract.tierCashbackRates(tierNum),
  ])
  return { threshold, multiplier, cashbackRate }
}

/** Get all 5 tier configs at once */
export async function getAllTierConfigs(): Promise<Array<{
  tier: string
  threshold: string
  multiplier: number
  cashbackRate: number
}>> {
  const configs = await Promise.all(
    [0, 1, 2, 3, 4].map(t => getTierConfig(t))
  )
  return configs.map((c, i) => ({
    tier:         tierLabel(i),
    threshold:    formatUnits(c.threshold, 0),
    multiplier:   Number(c.multiplier) / 100,  // 100 = 1x
    cashbackRate: Number(c.cashbackRate) / 100, // 100 = 1%
  }))
}

// ═══════════════════════════════════════════════════════════════════
//                    CTG STAKING — Read Functions
// ═══════════════════════════════════════════════════════════════════

const BENEFIT_TIER_LABELS = ['NONE', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'DIAMOND'] as const
const POOL_TYPE_LABELS = ['FLEXIBLE', 'LOCKED_30', 'LOCKED_90', 'LOCKED_180', 'LOCKED_365', 'DESTINATION', 'SEASONAL'] as const

export function benefitTierLabel(tierNum: number): string {
  return BENEFIT_TIER_LABELS[tierNum] ?? 'UNKNOWN'
}

export function poolTypeLabel(typeNum: number): string {
  return POOL_TYPE_LABELS[typeNum] ?? 'UNKNOWN'
}

/** Get full staking info for a user */
export async function getUserStakingInfo(address: string): Promise<UserStakingInfo & { tierLabel: string }> {
  const contract = getStakingContract()
  const info = await contract.getUserInfo(address)
  return {
    totalStaked:         info.totalStaked,
    totalRewardsEarned:  info.totalRewardsEarned,
    totalRewardsClaimed: info.totalRewardsClaimed,
    currentTier:         info.currentTier,
    stakingStartDate:    info.stakingStartDate,
    lastActionDate:      info.lastActionDate,
    activeStakeIds:      info.activeStakeIds,
    tierLabel:           benefitTierLabel(info.currentTier),
  }
}

/** Get details of a specific stake */
export async function getStakeDetails(address: string, stakeId: bigint): Promise<OnChainStakeInfo> {
  const contract = getStakingContract()
  return contract.getStakeInfo(address, stakeId)
}

/** Get pending rewards for a specific stake */
export async function getStakeRewards(address: string, stakeId: bigint): Promise<string> {
  const contract = getStakingContract()
  const rewards = await contract.calculateRewards(address, stakeId)
  return formatUnits(rewards, 18)
}

/** Get total pending rewards across all active stakes */
export async function getTotalPendingRewards(address: string): Promise<string> {
  const contract = getStakingContract()
  const total = await contract.getTotalRewards(address)
  return formatUnits(total, 18)
}

/** Get user's travel benefits based on staking tier */
export async function getUserTravelBenefits(address: string): Promise<TravelBenefit> {
  const contract = getStakingContract()
  return contract.getTravelBenefits(address)
}

/** Get user's staking discount percentage (basis points) */
export async function getUserDiscount(address: string): Promise<number> {
  const contract = getStakingContract()
  const bps = await contract.getDiscountPercentage(address)
  return Number(bps) / 100 // → percentage
}

/** Get all active staking pool IDs */
export async function getActivePoolIds(): Promise<bigint[]> {
  const contract = getStakingContract()
  return contract.getActivePools()
}

/** Get staking pool details */
export async function getPoolDetails(poolId: bigint): Promise<OnChainStakingPool & {
  poolTypeLabel: string
  baseAPYPercent: number
  totalAPYPercent: number
}> {
  const contract = getStakingContract()
  const p = await contract.getPool(poolId)
  return {
    ...p,
    poolTypeLabel:  poolTypeLabel(p.poolType),
    baseAPYPercent: Number(p.baseAPY) / 100,
    totalAPYPercent: Number(p.baseAPY + p.bonusAPY) / 100,
  }
}

/** Get all active pools with details */
export async function getAllActivePools(): Promise<Array<OnChainStakingPool & {
  poolId: bigint
  poolTypeLabel: string
  baseAPYPercent: number
  totalAPYPercent: number
}>> {
  const poolIds = await getActivePoolIds()
  const pools = await Promise.all(
    poolIds.map(async (id) => {
      const pool = await getPoolDetails(id)
      return { ...pool, poolId: id }
    })
  )
  return pools.filter(p => p.isActive)
}

/** Get global staking stats */
export async function getStakingGlobalStats(): Promise<{
  totalValueLocked: string
  totalRewardsDistributed: string
  totalUniqueStakers: bigint
}> {
  const contract = getStakingContract()
  const [tvl, rewards, stakers] = await Promise.all([
    contract.totalValueLocked(),
    contract.totalRewardsDistributed(),
    contract.totalUniqueStakers(),
  ])
  return {
    totalValueLocked:        formatUnits(tvl, 18),
    totalRewardsDistributed: formatUnits(rewards, 18),
    totalUniqueStakers:      stakers,
  }
}

// ═══════════════════════════════════════════════════════════════════
//                    CTG BOOKING — Read Functions
// ═══════════════════════════════════════════════════════════════════

const BOOKING_STATUS_LABELS = ['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'REFUNDED', 'DISPUTED', 'RESOLVED'] as const
const SERVICE_TYPE_LABELS = ['FLIGHT', 'HOTEL', 'PACKAGE', 'CRUISE', 'CAR_RENTAL', 'ACTIVITY', 'RESTAURANT', 'TRANSPORT'] as const

export function bookingStatusLabel(statusNum: number): string {
  return BOOKING_STATUS_LABELS[statusNum] ?? 'UNKNOWN'
}

export function serviceTypeLabel(typeNum: number): string {
  return SERVICE_TYPE_LABELS[typeNum] ?? 'UNKNOWN'
}

/** Get booking details by ID */
export async function getBooking(bookingId: bigint): Promise<OnChainBooking & {
  statusLabel: string
  serviceTypeLabel: string
  amountFormatted: string
}> {
  const contract = getBookingContract()
  const b = await contract.getBooking(bookingId)
  return {
    ...b,
    statusLabel:      bookingStatusLabel(b.status),
    serviceTypeLabel: serviceTypeLabel(b.serviceType),
    amountFormatted:  formatUnits(b.amount, 18),
  }
}

/** Get all booking IDs for a user (traveler) */
export async function getUserBookingIds(address: string): Promise<bigint[]> {
  const contract = getBookingContract()
  return contract.getUserBookings(address)
}

/** Get all bookings for a user with details */
export async function getUserBookings(address: string): Promise<Array<OnChainBooking & {
  statusLabel: string
  serviceTypeLabel: string
  amountFormatted: string
}>> {
  const ids = await getUserBookingIds(address)
  return Promise.all(ids.map(id => getBooking(id)))
}

/** Get service provider info */
export async function getServiceProvider(address: string): Promise<OnChainServiceProvider> {
  const contract = getBookingContract()
  return contract.getServiceProvider(address)
}

/** Get global booking stats */
export async function getBookingGlobalStats(): Promise<{
  totalBookings: bigint
  totalEscrowValue: string
  platformCommission: number
}> {
  const contract = getBookingContract()
  const [total, escrow, commission] = await Promise.all([
    contract.totalBookings(),
    contract.totalEscrowValue(),
    contract.platformCommission(),
  ])
  return {
    totalBookings:      total,
    totalEscrowValue:   formatUnits(escrow, 18),
    platformCommission: Number(commission) / 100, // basis points → %
  }
}

// ═══════════════════════════════════════════════════════════════════
//                    CTG ACCOUNTING — Read Functions
// ═══════════════════════════════════════════════════════════════════

/** Get account balance summary with PnL */
export async function getAccountSummary(address: string): Promise<{
  totalReceived: string
  totalSent: string
  totalFeesPaid: string
  totalRewardsEarned: string
  totalStaked: string
  totalBurned: string
  currentValueUSD: string
  totalPnL: bigint
}> {
  const contract = getAccountingContract()
  const [balance, valueUSD, pnl] = await contract.getAccountSummary(address)
  return {
    totalReceived:      formatUnits(balance.totalReceived, 18),
    totalSent:          formatUnits(balance.totalSent, 18),
    totalFeesPaid:      formatUnits(balance.totalFeesPaid, 18),
    totalRewardsEarned: formatUnits(balance.totalRewardsEarned, 18),
    totalStaked:        formatUnits(balance.totalStaked, 18),
    totalBurned:        formatUnits(balance.totalBurned, 18),
    currentValueUSD:    formatUnits(valueUSD, 8), // 8 decimal precision
    totalPnL:           pnl,
  }
}

/** Get global volume metrics */
export async function getGlobalMetrics(): Promise<{
  volume24h: string
  volume7d: string
  volume30d: string
  volumeTotal: string
  txCount24h: bigint
  txCount7d: bigint
  txCount30d: bigint
  txCountTotal: bigint
}> {
  const contract = getAccountingContract()
  const m = await contract.globalMetrics()
  return {
    volume24h:    formatUnits(m.volume24h, 8),
    volume7d:     formatUnits(m.volume7d, 8),
    volume30d:    formatUnits(m.volume30d, 8),
    volumeTotal:  formatUnits(m.volumeTotal, 8),
    txCount24h:   m.transactionCount24h,
    txCount7d:    m.transactionCount7d,
    txCount30d:   m.transactionCount30d,
    txCountTotal: m.transactionCountTotal,
  }
}

// ═══════════════════════════════════════════════════════════════════
//                    COMPOSITE / DASHBOARD HELPERS
// ═══════════════════════════════════════════════════════════════════

/**
 * Fetch a full ecosystem overview for a wallet address.
 * Useful for a dashboard screen — fetches everything in parallel.
 * Returns null for sections that error (contract might not be accessible yet).
 */
export async function getEcosystemOverview(address: string) {
  const [token, rewards, staking, booking] = await Promise.allSettled([
    // Token
    Promise.all([
      getCTGBalance(address),
      getTokenFeeConfig(),
      getAccountStatus(address),
      getTokenVersion(),
      isTokenPaused(),
    ]).then(([balance, feeConfig, accountStatus, version, paused]) => ({
      balance,
      feeConfig,
      accountStatus,
      version,
      paused,
    })),

    // Rewards
    Promise.all([
      getMemberProfile(address),
      getReferralInfo(address),
    ]).then(([profile, referral]) => ({
      profile,
      referral,
    })),

    // Staking
    Promise.all([
      getUserStakingInfo(address),
      getTotalPendingRewards(address),
      getUserTravelBenefits(address),
      getStakingGlobalStats(),
    ]).then(([info, pendingRewards, benefits, globalStats]) => ({
      info,
      pendingRewards,
      benefits,
      globalStats,
    })),

    // Booking
    getUserBookingIds(address).then(async (ids) => ({
      bookingCount: ids.length,
      recentBookingIds: ids.slice(-5), // last 5
    })),
  ])

  return {
    token:   token.status   === 'fulfilled' ? token.value   : null,
    rewards: rewards.status === 'fulfilled' ? rewards.value : null,
    staking: staking.status === 'fulfilled' ? staking.value : null,
    booking: booking.status === 'fulfilled' ? booking.value : null,
  }
}
