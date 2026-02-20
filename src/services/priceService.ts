/**
 * Price Service
 * Fetches live prices from CoinGecko.
 * In production: replace with Chainlink oracles for on-chain reliability.
 */

import axios from 'axios'
import { ASSETS, ASSET_SYMBOLS } from '@/constants'
import type { AssetSymbol, PricePoint } from '@/types'

const BASE_URL = import.meta.env.VITE_COINGECKO_API_URL ?? 'https://api.coingecko.com/api/v3'
const API_KEY  = import.meta.env.VITE_COINGECKO_API_KEY ?? ''

const client = axios.create({
  baseURL: BASE_URL,
  headers: API_KEY ? { 'x-cg-demo-api-key': API_KEY } : {},
  timeout: 10_000,
})

// Cache to avoid hammering the API (free tier: 30 req/min)
const priceCache: Record<string, { value: number; ts: number }> = {}
const CACHE_TTL = 60_000 // 1 minute

// ── CURRENT PRICES ─────────────────────────────────────────
export async function fetchPrices(): Promise<Record<AssetSymbol, number>> {
  const ids = ASSET_SYMBOLS
    .map(s => ASSETS[s].coingeckoId)
    .filter(Boolean)
    .join(',')

  const { data } = await client.get('/simple/price', {
    params: { ids, vs_currencies: 'usd', include_24hr_change: true },
  })

  const result = {} as Record<AssetSymbol, number>

  for (const symbol of ASSET_SYMBOLS) {
    const id    = ASSETS[symbol].coingeckoId
    const price = data[id]?.usd ?? 0
    result[symbol] = price
    priceCache[symbol] = { value: price, ts: Date.now() }
  }

  return result
}

// ── PRICE HISTORY ──────────────────────────────────────────
export async function fetchPriceHistory(
  symbol: AssetSymbol,
  days: 7 | 30 | 90 | 180 | 365 = 30
): Promise<PricePoint[]> {
  const id = ASSETS[symbol].coingeckoId
  if (!id) return []

  const { data } = await client.get(`/coins/${id}/market_chart`, {
    params: { vs_currency: 'usd', days, interval: days <= 7 ? 'hourly' : 'daily' },
  })

  return (data.prices as [number, number][]).map(([timestamp, price]) => ({
    timestamp,
    price,
  }))
}

// ── 24H CHANGE ─────────────────────────────────────────────
export async function fetchPriceChange(symbol: AssetSymbol): Promise<number> {
  const id = ASSETS[symbol].coingeckoId
  if (!id) return 0

  const { data } = await client.get('/simple/price', {
    params: { ids: id, vs_currencies: 'usd', include_24hr_change: true },
  })

  return data[id]?.usd_24h_change ?? 0
}

// ── CACHED GETTER ──────────────────────────────────────────
export function getCachedPrice(symbol: AssetSymbol): number | null {
  const cached = priceCache[symbol]
  if (!cached) return null
  if (Date.now() - cached.ts > CACHE_TTL) return null
  return cached.value
}
