import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * `ctgEcosystemService` is a read-only reader of the CTG One contracts on Polygon (token,
 * rewards, staking, booking, accounting). It sends no transaction. What is worth proving is
 * the arithmetic and labelling it applies to raw contract values (decimals, basis points,
 * enum labels), that a missing record reads as "none", and that one failing contract does not
 * blank the whole dashboard.
 *
 * ethers returns uint8 and uint256 as bigint, so the fakes use bigint exactly like the chain.
 */
const { fakes, constructed } = vi.hoisted(() => ({
  fakes: new Map<string, Record<string, ReturnType<typeof import('vitest').vi.fn>>>(),
  constructed: [] as Array<{ address: string; abi: readonly string[] }>,
}))

vi.mock('ethers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('ethers')>()
  class FakeContract {
    constructor(address: string, abi: readonly string[]) {
      constructed.push({ address, abi })
      return new Proxy({}, {
        get: (_target, method: string) => fakes.get(address)?.[method],
      })
    }
  }
  return { ...actual, Contract: FakeContract }
})

vi.mock('../blockchainService', () => ({ getProvider: () => ({}) }))

import { CTG_ECOSYSTEM } from '@/constants'
import * as svc from '../ctgEcosystemService'

const ADDRESS = '0x1111111111111111111111111111111111111111'
const WEI = (n: number) => BigInt(n) * 10n ** 18n

function on(contract: keyof typeof CTG_ECOSYSTEM, methods: Record<string, unknown>) {
  const table: Record<string, ReturnType<typeof vi.fn>> = {}
  for (const [name, value] of Object.entries(methods)) {
    table[name] = typeof value === 'function' ? (value as ReturnType<typeof vi.fn>) : vi.fn().mockResolvedValue(value)
  }
  fakes.set(CTG_ECOSYSTEM[contract], table)
  return table
}

beforeEach(() => {
  fakes.clear()
})

describe('labels', () => {
  it.each([
    [0, 'BRONZE'], [1, 'SILVER'], [2, 'GOLD'], [3, 'PLATINUM'], [4, 'DIAMOND'], [5, 'UNKNOWN'], [-1, 'UNKNOWN'],
  ])('membership tier %i is %s', (n, label) => expect(svc.tierLabel(n)).toBe(label))

  it.each([
    [0, 'NONE'], [3, 'GOLD'], [5, 'DIAMOND'], [6, 'UNKNOWN'],
  ])('staking benefit tier %i is %s', (n, label) => expect(svc.benefitTierLabel(n)).toBe(label))

  it.each([
    [0, 'FLEXIBLE'], [4, 'LOCKED_365'], [6, 'SEASONAL'], [7, 'UNKNOWN'],
  ])('pool type %i is %s', (n, label) => expect(svc.poolTypeLabel(n)).toBe(label))

  it.each([
    [0, 'PENDING'], [3, 'COMPLETED'], [7, 'RESOLVED'], [8, 'UNKNOWN'],
  ])('booking status %i is %s', (n, label) => expect(svc.bookingStatusLabel(n)).toBe(label))

  it.each([
    [0, 'FLIGHT'], [1, 'HOTEL'], [7, 'TRANSPORT'], [8, 'UNKNOWN'],
  ])('service type %i is %s', (n, label) => expect(svc.serviceTypeLabel(n)).toBe(label))

  it('accepts the bigint a real contract returns, not only a number', () => {
    expect(svc.tierLabel(2n as unknown as number)).toBe('GOLD')
    expect(svc.poolTypeLabel(1n as unknown as number)).toBe('LOCKED_30')
  })
})

describe('contract wiring', () => {
  // The service keeps one lazy instance per contract at module level. Load a fresh copy so this
  // never depends on which test happened to touch a contract first.
  async function freshService() {
    vi.resetModules()
    constructed.length = 0
    return import('../ctgEcosystemService')
  }

  it('builds a contract only when it is first used, once, and reuses it', async () => {
    const fresh = await freshService()
    on('token', { balanceOf: WEI(1), totalSupply: WEI(10) })

    expect(constructed).toHaveLength(0)

    await fresh.getCTGBalance(ADDRESS)
    await fresh.getCTGTotalSupply()
    await fresh.getCTGBalance(ADDRESS)

    expect(constructed.map(c => c.address)).toEqual([CTG_ECOSYSTEM.token])
    expect(constructed[0].abi.length).toBeGreaterThan(0)
  })

  it('points each of the five contracts at its own address', async () => {
    const fresh = await freshService()
    on('token', { totalSupply: 0n })
    on('rewards', { referrals: { referrer: ADDRESS, referralCount: 0n, totalEarned: 0n, lastReferralDate: 0n } })
    on('staking', { totalValueLocked: 0n, totalRewardsDistributed: 0n, totalUniqueStakers: 0n })
    on('booking', { getUserBookings: [] })
    on('accounting', { globalMetrics: { volume24h: 0n, volume7d: 0n, volume30d: 0n, volumeTotal: 0n,
      transactionCount24h: 0n, transactionCount7d: 0n, transactionCount30d: 0n, transactionCountTotal: 0n } })

    await fresh.getCTGTotalSupply()
    await fresh.getReferralInfo(ADDRESS)
    await fresh.getStakingGlobalStats()
    await fresh.getUserBookingIds(ADDRESS)
    await fresh.getGlobalMetrics()

    expect(constructed.map(c => c.address).sort()).toEqual([
      CTG_ECOSYSTEM.token, CTG_ECOSYSTEM.rewards, CTG_ECOSYSTEM.staking, CTG_ECOSYSTEM.booking, CTG_ECOSYSTEM.accounting,
    ].sort())
    expect(constructed.every(c => c.abi.length > 0)).toBe(true)
  })
})

describe('token', () => {
  it('formats balance and total supply with 18 decimals', async () => {
    on('token', { balanceOf: WEI(5) + 5n * 10n ** 17n, totalSupply: WEI(1000) })

    expect(await svc.getCTGBalance(ADDRESS)).toBe('5.5')
    expect(await svc.getCTGTotalSupply()).toBe('1000.0')
  })

  it('asks the contract about the address it was given', async () => {
    const t = on('token', { balanceOf: 0n })
    await svc.getCTGBalance(ADDRESS)
    expect(t.balanceOf).toHaveBeenCalledWith(ADDRESS)
  })

  it('turns the fee from basis points into a percentage', async () => {
    on('token', { feesEnabled: true, transferFeePercentage: 250n, feeRecipient: ADDRESS })

    expect(await svc.getTokenFeeConfig()).toEqual({ feesEnabled: true, feePercentage: 2.5, feeRecipient: ADDRESS })
  })

  it('formats a transfer fee with 18 decimals', async () => {
    const t = on('token', { calculateFee: 25n * 10n ** 16n })
    expect(await svc.calculateTransferFee(WEI(1))).toBe('0.25')
    expect(t.calculateFee).toHaveBeenCalledWith(WEI(1))
  })

  it('reports blacklist and whitelist status', async () => {
    on('token', { blacklisted: true, whitelisted: false })
    expect(await svc.getAccountStatus(ADDRESS)).toEqual({ isBlacklisted: true, isWhitelisted: false })
  })

  it('reads whether the token is paused', async () => {
    on('token', { paused: true })
    expect(await svc.isTokenPaused()).toBe(true)
  })

  describe('vesting', () => {
    it('reads "no schedule" as null instead of an empty schedule', async () => {
      on('token', { vestingSchedules: { totalAmount: 0n }, getReleasableAmount: 0n })
      expect(await svc.getVestingInfo(ADDRESS)).toBeNull()
    })

    it('formats amounts with 18 decimals and times as plain numbers', async () => {
      on('token', {
        vestingSchedules: { totalAmount: WEI(100), releasedAmount: WEI(40), startTime: 1_700_000_000n, duration: 31_536_000n, cliffDuration: 2_592_000n },
        getReleasableAmount: WEI(10),
      })

      expect(await svc.getVestingInfo(ADDRESS)).toEqual({
        totalAmount: '100.0', releasedAmount: '40.0', releasableNow: '10.0',
        startTime: 1_700_000_000, duration: 31_536_000, cliffDuration: 2_592_000,
      })
    })
  })

  describe('version', () => {
    it('returns the version the contract reports', async () => {
      on('token', { version: '4.0.0' })
      expect(await svc.getTokenVersion()).toBe('4.0.0')
    })

    it('falls back to 3.0.0 when the contract has no version() (V3)', async () => {
      on('token', { version: vi.fn().mockRejectedValue(new Error('call revert exception')) })
      expect(await svc.getTokenVersion()).toBe('3.0.0')
    })
  })
})

describe('rewards', () => {
  it('maps the member profile and labels the tier', async () => {
    on('rewards', {
      getMemberProfile: {
        totalPoints: 1n, availablePoints: 2n, lifetimePoints: 3n, tier: 3n, tierExpiryDate: 4n,
        lastActivityDate: 5n, joinDate: 6n, totalBookings: 7n, totalSpent: 8n, isVIP: true,
      },
    })

    const p = await svc.getMemberProfile(ADDRESS)
    expect(p.tierLabel).toBe('PLATINUM')
    expect(p).toMatchObject({ totalPoints: 1n, availablePoints: 2n, lifetimePoints: 3n, isVIP: true, totalBookings: 7n })
  })

  it('returns the catalog of redeemable rewards untouched', async () => {
    const catalog = [{ id: 1n }, { id: 2n }]
    on('rewards', { getAvailableRewards: catalog })
    expect(await svc.getAvailableRewards(ADDRESS)).toBe(catalog)
  })

  it('maps referral info', async () => {
    on('rewards', { referrals: { referrer: ADDRESS, referralCount: 3n, totalEarned: 9n, lastReferralDate: 11n } })
    expect(await svc.getReferralInfo(ADDRESS)).toEqual({ referrer: ADDRESS, referralCount: 3n, totalEarned: 9n, lastReferralDate: 11n })
  })

  it('previews booking points and defaults to no partner (zero address)', async () => {
    const t = on('rewards', { calculatePointsForBooking: 420n })

    expect(await svc.calculateBookingPoints(ADDRESS, WEI(2), 1)).toBe(420n)
    expect(t.calculatePointsForBooking).toHaveBeenCalledWith(ADDRESS, WEI(2), 1, '0x0000000000000000000000000000000000000000')
  })

  it('passes an explicit partner through', async () => {
    const t = on('rewards', { calculatePointsForBooking: 1n })
    const partner = '0x2222222222222222222222222222222222222222'
    await svc.calculateBookingPoints(ADDRESS, 1n, 0, partner)
    expect(t.calculatePointsForBooking).toHaveBeenCalledWith(ADDRESS, 1n, 0, partner)
  })

  it('reads one tier config', async () => {
    const t = on('rewards', { tierThresholds: 5000n, tierMultipliers: 150n, tierCashbackRates: 200n })

    expect(await svc.getTierConfig(2)).toEqual({ threshold: 5000n, multiplier: 150n, cashbackRate: 200n })
    expect(t.tierThresholds).toHaveBeenCalledWith(2)
  })

  it('reads all five tiers, in order, converting 100 to 1x and 1%', async () => {
    on('rewards', {
      tierThresholds: vi.fn((t: number) => Promise.resolve(BigInt(t) * 1000n)),
      tierMultipliers: vi.fn((t: number) => Promise.resolve(100n + BigInt(t) * 25n)),
      tierCashbackRates: vi.fn((t: number) => Promise.resolve(100n + BigInt(t) * 50n)),
    })

    const tiers = await svc.getAllTierConfigs()

    expect(tiers.map(t => t.tier)).toEqual(['BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'DIAMOND'])
    expect(tiers[0]).toEqual({ tier: 'BRONZE', threshold: '0', multiplier: 1, cashbackRate: 1 })
    expect(tiers[4]).toEqual({ tier: 'DIAMOND', threshold: '4000', multiplier: 2, cashbackRate: 3 })
  })
})

describe('staking', () => {
  const info = {
    totalStaked: 1n, totalRewardsEarned: 2n, totalRewardsClaimed: 3n, currentTier: 5n,
    stakingStartDate: 4n, lastActionDate: 5n, activeStakeIds: [7n, 8n],
  }

  it('maps the user staking info and labels the tier', async () => {
    on('staking', { getUserInfo: info })

    expect(await svc.getUserStakingInfo(ADDRESS)).toEqual({ ...info, tierLabel: 'DIAMOND' })
  })

  it('reads one stake and its pending rewards', async () => {
    const stake = { amount: 1n }
    const t = on('staking', { getStakeInfo: stake, calculateRewards: 3n * 10n ** 17n })

    expect(await svc.getStakeDetails(ADDRESS, 9n)).toBe(stake)
    expect(await svc.getStakeRewards(ADDRESS, 9n)).toBe('0.3')
    expect(t.getStakeInfo).toHaveBeenCalledWith(ADDRESS, 9n)
    expect(t.calculateRewards).toHaveBeenCalledWith(ADDRESS, 9n)
  })

  it('formats total pending rewards with 18 decimals', async () => {
    on('staking', { getTotalRewards: WEI(12) })
    expect(await svc.getTotalPendingRewards(ADDRESS)).toBe('12.0')
  })

  it('returns travel benefits untouched and converts the discount from basis points', async () => {
    const benefits = { discountPercentage: 500n }
    on('staking', { getTravelBenefits: benefits, getDiscountPercentage: 1250n })

    expect(await svc.getUserTravelBenefits(ADDRESS)).toBe(benefits)
    expect(await svc.getUserDiscount(ADDRESS)).toBe(12.5)
  })

  describe('pools', () => {
    const pool = (over: Record<string, unknown> = {}) => ({ poolType: 1n, baseAPY: 800n, bonusAPY: 250n, isActive: true, ...over })

    it('adds base and bonus APY and converts both from basis points', async () => {
      on('staking', { getPool: pool() })

      expect(await svc.getPoolDetails(3n)).toMatchObject({ poolTypeLabel: 'LOCKED_30', baseAPYPercent: 8, totalAPYPercent: 10.5 })
    })

    it('lists active pool ids', async () => {
      on('staking', { getActivePools: [1n, 2n] })
      expect(await svc.getActivePoolIds()).toEqual([1n, 2n])
    })

    it('returns only active pools, each tagged with its id', async () => {
      on('staking', {
        getActivePools: [1n, 2n, 3n],
        getPool: vi.fn((id: bigint) => Promise.resolve(pool({ isActive: id !== 2n }))),
      })

      const pools = await svc.getAllActivePools()

      expect(pools.map(p => p.poolId)).toEqual([1n, 3n])
      expect(pools.every(p => p.isActive)).toBe(true)
    })

    it('returns an empty list when no pool is active', async () => {
      on('staking', { getActivePools: [] })
      expect(await svc.getAllActivePools()).toEqual([])
    })
  })

  it('formats global staking stats', async () => {
    on('staking', { totalValueLocked: WEI(500), totalRewardsDistributed: WEI(25), totalUniqueStakers: 42n })

    expect(await svc.getStakingGlobalStats()).toEqual({ totalValueLocked: '500.0', totalRewardsDistributed: '25.0', totalUniqueStakers: 42n })
  })
})

describe('booking', () => {
  const booking = (over: Record<string, unknown> = {}) => ({ bookingId: 1n, status: 3n, serviceType: 1n, amount: 15n * 10n ** 17n, ...over })

  it('labels a booking and formats its amount', async () => {
    on('booking', { getBooking: booking() })

    expect(await svc.getBooking(1n)).toMatchObject({ bookingId: 1n, statusLabel: 'COMPLETED', serviceTypeLabel: 'HOTEL', amountFormatted: '1.5' })
  })

  it('lists the booking ids of a traveler', async () => {
    const t = on('booking', { getUserBookings: [4n, 9n] })
    expect(await svc.getUserBookingIds(ADDRESS)).toEqual([4n, 9n])
    expect(t.getUserBookings).toHaveBeenCalledWith(ADDRESS)
  })

  it('loads every booking of a traveler with its details', async () => {
    on('booking', {
      getUserBookings: [1n, 2n],
      getBooking: vi.fn((id: bigint) => Promise.resolve(booking({ bookingId: id, status: id }))),
    })

    const all = await svc.getUserBookings(ADDRESS)

    expect(all.map(b => b.statusLabel)).toEqual(['CONFIRMED', 'IN_PROGRESS'])
  })

  it('returns the service provider untouched', async () => {
    const provider = { name: 'Hotel' }
    on('booking', { getServiceProvider: provider })
    expect(await svc.getServiceProvider(ADDRESS)).toBe(provider)
  })

  it('formats global booking stats and converts the commission from basis points', async () => {
    on('booking', { totalBookings: 12n, totalEscrowValue: WEI(7), platformCommission: 350n })

    expect(await svc.getBookingGlobalStats()).toEqual({ totalBookings: 12n, totalEscrowValue: '7.0', platformCommission: 3.5 })
  })
})

describe('accounting', () => {
  it('reads the account summary from the contract result (balance, USD value, PnL)', async () => {
    const balance = {
      totalReceived: WEI(10), totalSent: WEI(4), totalFeesPaid: WEI(1), totalRewardsEarned: WEI(2),
      totalStaked: WEI(3), totalBurned: 0n,
    }
    on('accounting', { getAccountSummary: [balance, 12_345_678_900n, -5n] })

    expect(await svc.getAccountSummary(ADDRESS)).toEqual({
      totalReceived: '10.0', totalSent: '4.0', totalFeesPaid: '1.0', totalRewardsEarned: '2.0',
      totalStaked: '3.0', totalBurned: '0.0',
      currentValueUSD: '123.456789', // 8 decimal precision, not 18
      totalPnL: -5n,
    })
  })

  it('formats global volume with 8 decimals and keeps transaction counts as they are', async () => {
    on('accounting', {
      globalMetrics: {
        volume24h: 150_000_000n, volume7d: 1_000_000_000n, volume30d: 0n, volumeTotal: 12_345_678n,
        transactionCount24h: 1n, transactionCount7d: 2n, transactionCount30d: 3n, transactionCountTotal: 4n,
      },
    })

    expect(await svc.getGlobalMetrics()).toEqual({
      volume24h: '1.5', volume7d: '10.0', volume30d: '0.0', volumeTotal: '0.12345678',
      txCount24h: 1n, txCount7d: 2n, txCount30d: 3n, txCountTotal: 4n,
    })
  })
})

describe('ecosystem overview', () => {
  function healthy() {
    on('token', {
      balanceOf: WEI(3), feesEnabled: false, transferFeePercentage: 0n, feeRecipient: ADDRESS,
      blacklisted: false, whitelisted: true, version: '4.0.0', paused: false,
    })
    on('rewards', {
      getMemberProfile: { tier: 1n, totalPoints: 0n },
      referrals: { referrer: ADDRESS, referralCount: 0n, totalEarned: 0n, lastReferralDate: 0n },
    })
    on('staking', {
      getUserInfo: { currentTier: 2n }, getTotalRewards: WEI(1), getTravelBenefits: { discountPercentage: 1n },
      totalValueLocked: WEI(9), totalRewardsDistributed: WEI(1), totalUniqueStakers: 5n,
    })
    on('booking', { getUserBookings: [1n, 2n, 3n, 4n, 5n, 6n, 7n] })
  }

  it('returns every section when all contracts answer', async () => {
    healthy()

    const o = await svc.getEcosystemOverview(ADDRESS)

    expect(o.token).toMatchObject({ balance: '3.0', version: '4.0.0', paused: false })
    expect(o.rewards?.profile.tierLabel).toBe('SILVER')
    expect(o.staking?.info.tierLabel).toBe('SILVER') // benefit tiers start at NONE, so 2 is SILVER
    expect(o.staking?.globalStats.totalUniqueStakers).toBe(5n)
  })

  it('counts every booking but lists only the five most recent ids', async () => {
    healthy()

    const o = await svc.getEcosystemOverview(ADDRESS)

    expect(o.booking).toEqual({ bookingCount: 7, recentBookingIds: [3n, 4n, 5n, 6n, 7n] })
  })

  it('shows a failing contract as null without blanking the others', async () => {
    healthy()
    on('staking', { getUserInfo: vi.fn().mockRejectedValue(new Error('rpc down')) })

    const o = await svc.getEcosystemOverview(ADDRESS)

    expect(o.staking).toBeNull()
    expect(o.token).not.toBeNull()
    expect(o.rewards).not.toBeNull()
    expect(o.booking).not.toBeNull()
  })

  it('returns all sections as null when nothing answers, instead of throwing', async () => {
    const o = await svc.getEcosystemOverview(ADDRESS)

    expect(o).toEqual({ token: null, rewards: null, staking: null, booking: null })
  })
})
