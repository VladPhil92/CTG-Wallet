/**
 * Swap Service
 * Uses 0x Protocol API to aggregate best rates across
 * QuickSwap, Uniswap v3, and other Polygon DEXes.
 * Docs: https://0x.org/docs/api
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
  amount:     string,         // human-readable (e.g. "100")
  slippage:   number = 0.5    // percentage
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
      takerAddress:    undefined, // set when user wallet is connected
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
    expiresAt:    Date.now() + 30_000, // quotes expire in 30s
  }
}

// ── EXECUTE SWAP ───────────────────────────────────────────
// NOTE: In production, pass the quote.calldata to a signer.sendTransaction()
// This function returns the tx hash
export async function executeSwap(
  signer:     import('ethers').Signer,
  quote:      SwapQuote,
  fromSymbol: AssetSymbol,
): Promise<string> {
  if (!quote.calldata) throw new Error('Quote has no calldata. Refresh quote.')
  if (Date.now() > quote.expiresAt) throw new Error('Quote expired. Please refresh.')

  // For ERC-20 tokens, approve the 0x Exchange Proxy first
  const EXCHANGE_PROXY = '0xDef1C0ded9bec7F1a1670819833240f027b25EfF'
  const fromAsset      = ASSETS[fromSymbol]

  if (fromSymbol !== 'POL') {
    const { Contract, parseUnits } = await import('ethers')
    const ERC20_ABI = ['function approve(address spender, uint256 amount) returns (bool)']
    const contract  = new Contract(fromAsset.contractAddress, ERC20_ABI, signer)
    const approveTx = await contract.approve(
      EXCHANGE_PROXY,
      parseUnits(quote.fromAmount, fromAsset.decimals)
    )
    await approveTx.wait()
  }

  const tx = await signer.sendTransaction({
    to:    EXCHANGE_PROXY,
    data:  quote.calldata,
    value: fromSymbol === 'POL' ? parseUnits(quote.fromAmount, 18) : 0n,
  })

  return tx.hash
}
