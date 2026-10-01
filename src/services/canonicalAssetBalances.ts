import { parseUnits } from 'ethers'

import { ASSETS } from '@/constants'
import type {
  CanonicalBlockchainPosition,
  CanonicalWalletOverview,
} from '@/services/canonicalWalletOverview'
import type { AssetSymbol } from '@/types'

const POLYGON_CANONICAL_ASSETS = new Set<AssetSymbol>([
  'POL',
  'CTG',
  'USDC',
  'USDT',
  'WETH',
  'WBTC',
])

export interface CanonicalSpendBalance {
  symbol: AssetSymbol
  formattedBalance: string
  rawBalance: string
  decimals: number
  accountAddress: string
  position: CanonicalBlockchainPosition
}

export function isCanonicalPolygonAsset(symbol: AssetSymbol): boolean {
  return POLYGON_CANONICAL_ASSETS.has(symbol)
}

export function listCanonicalPolygonSymbols(
  overview: CanonicalWalletOverview | null | undefined,
): AssetSymbol[] {
  const positions = overview?.blockchain?.positions ?? []
  const seen = new Set<AssetSymbol>()

  for (const position of positions) {
    const symbol = position.symbol as AssetSymbol
    if (!isCanonicalPolygonAsset(symbol) || seen.has(symbol)) continue
    if (position.decimals !== ASSETS[symbol].decimals) continue
    seen.add(symbol)
  }

  return [...seen]
}

export function resolveCanonicalSpendBalance(
  overview: CanonicalWalletOverview | null | undefined,
  symbol: AssetSymbol,
): CanonicalSpendBalance | null {
  if (!overview?.blockchain || !isCanonicalPolygonAsset(symbol)) return null

  const matches = overview.blockchain.positions.filter((position) => position.symbol === symbol)
  if (matches.length !== 1) return null

  const position = matches[0]
  if (position.decimals !== ASSETS[symbol].decimals) return null
  if (!/^\d+$/.test(position.rawBalance)) return null

  return {
    symbol,
    formattedBalance: position.formattedBalance,
    rawBalance: position.rawBalance,
    decimals: position.decimals,
    accountAddress: position.accountAddress,
    position,
  }
}

export function canonicalAmountWithinBalance(
  amount: string,
  balance: CanonicalSpendBalance | null,
): balance is CanonicalSpendBalance {
  if (!balance || !amount.trim()) return false

  try {
    const requested = parseUnits(amount, balance.decimals)
    const available = BigInt(balance.rawBalance)
    return requested > 0n && requested <= available
  } catch {
    return false
  }
}

export function canonicalBalanceModalRecord(
  overview: CanonicalWalletOverview | null | undefined,
): Record<string, { balance: string; balanceUSD: number } | undefined> {
  const record: Record<string, { balance: string; balanceUSD: number } | undefined> = {}

  for (const symbol of listCanonicalPolygonSymbols(overview)) {
    const balance = resolveCanonicalSpendBalance(overview, symbol)
    if (!balance) continue
    record[symbol] = {
      balance: balance.formattedBalance,
      balanceUSD: 0,
    }
  }

  return record
}
