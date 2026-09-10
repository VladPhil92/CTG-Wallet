/**
 * Public market-data service.
 *
 * This module may use public browser-safe price endpoints only. Secret provider
 * credentials never belong in VITE_* configuration. Prices are presentation
 * estimates and never financial ledger authority.
 */

import axios from 'axios'
import { ASSETS, ASSET_SYMBOLS } from '@/constants'
import type { AssetSymbol, PricePoint } from '@/types'

const BASE_URL = import.meta.env.VITE_COINGECKO_API_URL ?? 'https://api.coingecko.com/api/v3'

const client = axios.create({
  baseURL: BASE_URL,
  timeout: 10_000,
})

// Cache only derived public market data; never cache canonical balances here.
const priceCache: Record<string, { value: number; ts: number }> = {}
const CACHE_TTL = 60_000

// ── CURRENT PRICES ─────────────────────────────────────────
export async function fetchPrices(): Promise<Record<AssetSymbol, number>> {
  const ids = ASSET_SYMBOLS
    .map(symbol => ASSETS[symbol].coingeckoId)
    .filter(Boolean)
    .join(',')

  const { data } = await client.get('/simple/price', {
    params: { ids, vs_currencies: 'usd', include_24hr_change: true },
  })

  const result = {} as Record<AssetSymbol, number>

  for (const symbol of ASSET_SYMBOLS) {
    const id = ASSETS[symbol].coingeckoId
    const price = Number(data[id]?.usd ?? 0)
    const safePrice = Number.isFinite(price) && price >= 0 ? price : 0
    result[symbol] = safePrice
    priceCache[symbol] = { value: safePrice, ts: Date.now() }
  }

  return result
}

// ── PRICE HISTORY ──────────────────────────────────────────
export async function fetchPriceHistory(
  symbol: AssetSymbol,
  days: 7 | 30 | 90 | 180 | 365 = 30,
): Promise<PricePoint[]> {
  const id = ASSETS[symbol].coingeckoId
  if (!id) return []

  const { data } = await client.get(`/coins/${id}/market_chart`, {
    params: { vs_currency: 'usd', days, interval: days <= 7 ? 'hourly' : 'daily' },
  })

  if (!Array.isArray(data?.prices)) return []
  return (data.prices as [number, number][])
    .filter(([timestamp, price]) => Number.isFinite(timestamp) && Number.isFinite(price) && price >= 0)
    .map(([timestamp, price]) => ({ timestamp, price }))
}

// ── 24H CHANGE ─────────────────────────────────────────────
export async function fetchPriceChange(symbol: AssetSymbol): Promise<number> {
  const id = ASSETS[symbol].coingeckoId
  if (!id) return 0

  const { data } = await client.get('/simple/price', {
    params: { ids: id, vs_currencies: 'usd', include_24hr_change: true },
  })
  const change = Number(data[id]?.usd_24h_change ?? 0)
  return Number.isFinite(change) ? change : 0
}

// ── CACHED GETTER ──────────────────────────────────────────
export function getCachedPrice(symbol: AssetSymbol): number | null {
  const cached = priceCache[symbol]
  if (!cached) return null
  if (Date.now() - cached.ts > CACHE_TTL) return null
  return cached.value
}
