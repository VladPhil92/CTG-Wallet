import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { get } = vi.hoisted(() => ({ get: vi.fn() }))

vi.mock('axios', () => ({
  default: { create: () => ({ get }) },
}))

import { ASSETS, ASSET_SYMBOLS } from '@/constants'
import { fetchPriceChange, fetchPriceHistory, fetchPrices, getCachedPrice } from '../priceService'

/**
 * Prices are presentation estimates, never ledger authority. They must stay
 * finite and non-negative whatever a public endpoint returns, and a missing
 * price must read as unknown rather than as a made-up value.
 */
const priced = ASSET_SYMBOLS.filter(symbol => ASSETS[symbol].coingeckoId)

beforeEach(() => {
  get.mockReset()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('fetchPrices', () => {
  it('requests only assets that have a CoinGecko id, in USD with 24h change', async () => {
    get.mockResolvedValue({ data: {} })
    await fetchPrices()

    const [path, options] = get.mock.calls[0] as [string, { params: Record<string, unknown> }]
    expect(path).toBe('/simple/price')
    expect(options.params.vs_currencies).toBe('usd')
    expect(options.params.include_24hr_change).toBe(true)
    const ids = String(options.params.ids).split(',')
    expect(ids).toEqual(priced.map(symbol => ASSETS[symbol].coingeckoId))
    expect(ids).not.toContain('')
  })

  it('maps each asset to its USD price and zeroes anything missing or unmapped', async () => {
    const data: Record<string, { usd: number }> = {}
    for (const symbol of priced) data[ASSETS[symbol].coingeckoId] = { usd: 2 }
    get.mockResolvedValue({ data })

    const prices = await fetchPrices()
    for (const symbol of ASSET_SYMBOLS) {
      expect(prices[symbol]).toBe(ASSETS[symbol].coingeckoId ? 2 : 0)
    }
  })

  it.each([
    ['negative', -5],
    ['NaN', Number.NaN],
    ['infinite', Number.POSITIVE_INFINITY],
    ['non-numeric', 'abc'],
  ])('replaces a %s price with zero', async (_label, usd) => {
    const data: Record<string, { usd: unknown }> = {}
    for (const symbol of priced) data[ASSETS[symbol].coingeckoId] = { usd }
    get.mockResolvedValue({ data })

    const prices = await fetchPrices()
    expect(Object.values(prices).every(value => value === 0)).toBe(true)
  })

  it('propagates a transport failure instead of inventing prices', async () => {
    get.mockRejectedValue(new Error('429 rate limited'))
    await expect(fetchPrices()).rejects.toThrow('429 rate limited')
  })
})

describe('getCachedPrice', () => {
  it('returns a fresh price, expires it after one minute and reports unknown assets as null', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-22T12:00:00Z'))
    const [first] = priced
    get.mockResolvedValue({ data: { [ASSETS[first].coingeckoId]: { usd: 3.5 } } })
    await fetchPrices()

    expect(getCachedPrice(first)).toBe(3.5)
    vi.advanceTimersByTime(60_000)
    expect(getCachedPrice(first)).toBe(3.5)
    vi.advanceTimersByTime(1)
    expect(getCachedPrice(first)).toBeNull()
  })

  it('keeps a successful zero (an unmapped or missing price) distinct from no data', async () => {
    get.mockResolvedValue({ data: {} })
    await fetchPrices()
    expect(getCachedPrice(priced[0])).toBe(0)
  })
})

describe('fetchPriceHistory', () => {
  const symbol = priced[0]

  it('returns no history for an asset without a CoinGecko id, without a request', async () => {
    const unmapped = ASSET_SYMBOLS.find(item => !ASSETS[item].coingeckoId)
    expect(unmapped).toBeDefined()
    expect(await fetchPriceHistory(unmapped!)).toEqual([])
    expect(get).not.toHaveBeenCalled()
  })

  it('uses hourly resolution up to a week and daily beyond', async () => {
    get.mockResolvedValue({ data: { prices: [] } })
    await fetchPriceHistory(symbol, 7)
    await fetchPriceHistory(symbol, 30)

    const calls = get.mock.calls as Array<[string, { params: { interval: string; days: number } }]>
    expect(calls[0][0]).toBe(`/coins/${ASSETS[symbol].coingeckoId}/market_chart`)
    expect(calls[0][1].params).toMatchObject({ days: 7, interval: 'hourly' })
    expect(calls[1][1].params).toMatchObject({ days: 30, interval: 'daily' })
  })

  it('keeps only finite, non-negative points', async () => {
    get.mockResolvedValue({
      data: {
        prices: [
          [1, 10],
          [2, -1],
          [3, Number.NaN],
          [Number.POSITIVE_INFINITY, 5],
          [4, 0],
        ],
      },
    })
    expect(await fetchPriceHistory(symbol)).toEqual([
      { timestamp: 1, price: 10 },
      { timestamp: 4, price: 0 },
    ])
  })

  it('returns an empty list when the payload has no price array', async () => {
    get.mockResolvedValue({ data: {} })
    expect(await fetchPriceHistory(symbol)).toEqual([])
    get.mockResolvedValue({ data: { prices: 'nope' } })
    expect(await fetchPriceHistory(symbol)).toEqual([])
  })
})

describe('fetchPriceChange', () => {
  const symbol = priced[0]
  const id = ASSETS[symbol].coingeckoId

  it('returns the 24h change, and zero when missing or not finite', async () => {
    get.mockResolvedValueOnce({ data: { [id]: { usd_24h_change: -3.25 } } })
    expect(await fetchPriceChange(symbol)).toBe(-3.25)
    get.mockResolvedValueOnce({ data: { [id]: {} } })
    expect(await fetchPriceChange(symbol)).toBe(0)
    get.mockResolvedValueOnce({ data: { [id]: { usd_24h_change: 'x' } } })
    expect(await fetchPriceChange(symbol)).toBe(0)
  })

  it('returns zero for an unmapped asset without a request', async () => {
    const unmapped = ASSET_SYMBOLS.find(item => !ASSETS[item].coingeckoId)!
    expect(await fetchPriceChange(unmapped)).toBe(0)
    expect(get).not.toHaveBeenCalled()
  })
})
