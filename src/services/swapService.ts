/**
 * Swap Service
 * Uses 0x Protocol API for read-only quote discovery.
 *
 * Swap execution is intentionally disabled until swaps are migrated to the same
 * canonical CTG One durable-intent + trusted reconciliation architecture used by
 * Polygon sends.
 */

import axios from 'axios'
import { parseUnits } from 'ethers'
import { ASSETS } from '@/constants'
import type { AssetSymbol, SwapQuote } from '@/types'

const BASE_URL = import.meta.env.VITE_ZEROEX_API_URL ?? 'https://polygon.api.0x.org'
const API_KEY  = import.meta.env.VITE_ZEROEX_API_KEY ?? ''

const client = axios.create({
  baseURL: BASE_URL,
  headers: { '0x-api-key': API_KEY },
  timeout: 15_000,
})

// ── GET SWAP QUOTE ─────────────────────────────────────────
export async function getSwapQuote(
  fromSymbol: AssetSymbol,
  toSymbol:   AssetSymbol,
  amount:     string,
  slippage:   number = 0.5
): Promise<SwapQuote> {
  const fromAsset  = ASSETS[fromSymbol]
  const toAsset    = ASSETS[toSymbol]
  const sellAmount = parseUnits(amount, fromAsset.decimals).toString()

  const { data } = await client.get('/swap/v1/quote', {
    params: {
      sellToken:       fromAsset.contractAddress,
      buyToken:        toAsset.contractAddress,
      sellAmount,
      slippagePercentage: slippage / 100,
      takerAddress:    undefined,
    },
  })

  const fromAmount = Number(amount)
  const toAmount   = Number(data.buyAmount) / 10 ** toAsset.decimals
  const rate       = toAmount / fromAmount

  return {
    fromAsset:    fromSymbol,
    toAsset:      toSymbol,
    fromAmount:   amount,
    toAmount:     toAmount.toFixed(toAsset.decimals),
    exchangeRate: rate,
    priceImpact:  parseFloat(data.estimatedPriceImpact ?? '0'),
    slippage,
    fee:          Number(data.fees?.zeroExFee?.amount ?? 0) / 10 ** fromAsset.decimals,
    route:        data.sources?.filter((s: { proportion: string }) => parseFloat(s.proportion) > 0)
                              .map((s: { name: string }) => s.name) ?? [fromSymbol, toSymbol],
    provider:     '0x',
    calldata:     data.data,
    expiresAt:    Date.now() + 30_000,
  }
}

// ── LEGACY EXECUTE SWAP ────────────────────────────────────
/**
 * Deprecated compatibility export.
 *
 * Direct 0x approval/broadcast would bypass CTG One intent authorization,
 * same-hash registration and trusted reconciliation. The symbol remains only so
 * any legacy caller fails closed while the future canonical swap lifecycle is
 * developed separately.
 */
export async function executeSwap(
  _signer: import('ethers').Signer,
  _quote: SwapQuote,
  _fromSymbol: AssetSymbol,
): Promise<string> {
  throw new Error('LEGACY_SWAP_EXECUTION_DISABLED_PENDING_CANONICAL_INTENT')
}
