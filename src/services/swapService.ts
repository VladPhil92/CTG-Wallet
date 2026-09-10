/**
 * Canonical swap quote client.
 *
 * Provider credentials and routing policy belong behind CTG One. The wallet
 * client never calls a swap aggregator directly and never receives a provider
 * API secret. Execution remains disabled until CTG One exposes the reviewed
 * durable swap-intent + trusted reconciliation lifecycle.
 */

import axios from 'axios'
import type { AssetSymbol, SwapQuote } from '@/types'

const CTG_ONE_BASE_URL = import.meta.env.VITE_CTG_ONE_BASE_URL ?? 'https://ctgone.com'
const SWAP_QUOTE_CONTRACT = 'ctg-wallet-swap-quote-v1' as const
const PROVIDERS: SwapQuote['provider'][] = ['0x', 'QuickSwap', 'Uniswap']

const client = axios.create({
  baseURL: CTG_ONE_BASE_URL,
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json' },
})

interface CanonicalSwapQuoteEnvelope {
  contractVersion: typeof SWAP_QUOTE_CONTRACT
  quote: SwapQuote
}

function isFinitePositive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

function isSwapQuote(value: unknown): value is SwapQuote {
  if (!value || typeof value !== 'object') return false
  const quote = value as Partial<SwapQuote>
  return (
    typeof quote.fromAsset === 'string' &&
    typeof quote.toAsset === 'string' &&
    typeof quote.fromAmount === 'string' &&
    typeof quote.toAmount === 'string' &&
    isFinitePositive(quote.exchangeRate) &&
    typeof quote.priceImpact === 'number' && Number.isFinite(quote.priceImpact) && quote.priceImpact >= 0 &&
    typeof quote.slippage === 'number' && Number.isFinite(quote.slippage) && quote.slippage >= 0 &&
    typeof quote.fee === 'number' && Number.isFinite(quote.fee) && quote.fee >= 0 &&
    Array.isArray(quote.route) && quote.route.every(item => typeof item === 'string') &&
    PROVIDERS.includes(quote.provider as SwapQuote['provider']) &&
    typeof quote.expiresAt === 'number' && Number.isFinite(quote.expiresAt)
  )
}

function parseCanonicalSwapQuote(data: unknown): SwapQuote {
  if (!data || typeof data !== 'object') {
    throw new Error('CANONICAL_SWAP_QUOTE_INVALID_RESPONSE')
  }
  const envelope = data as Partial<CanonicalSwapQuoteEnvelope>
  if (envelope.contractVersion !== SWAP_QUOTE_CONTRACT || !isSwapQuote(envelope.quote)) {
    throw new Error('CANONICAL_SWAP_QUOTE_CONTRACT_MISMATCH')
  }
  if (envelope.quote.expiresAt <= Date.now()) {
    throw new Error('CANONICAL_SWAP_QUOTE_EXPIRED')
  }
  return envelope.quote
}

// Legacy four-argument callers remain type-compatible but fail closed at runtime.
export function getSwapQuote(
  fromSymbol: AssetSymbol,
  toSymbol: AssetSymbol,
  amount: string,
  slippage?: number,
): Promise<SwapQuote>
export function getSwapQuote(
  accessToken: string,
  fromSymbol: AssetSymbol,
  toSymbol: AssetSymbol,
  amount: string,
  slippage?: number,
): Promise<SwapQuote>

/**
 * Request a read-only quote through the authenticated CTG One boundary.
 *
 * The access token proves the canonical CTG One session to the server. CTG One
 * is responsible for provider credentials, token allowlists, quote freshness,
 * routing policy and response normalization. A quote never authorizes signing.
 */
export async function getSwapQuote(
  accessTokenOrFromSymbol: string,
  fromSymbolOrToSymbol: AssetSymbol,
  toSymbolOrAmount: AssetSymbol | string,
  amountOrSlippage: string | number,
  maybeSlippage?: number,
): Promise<SwapQuote> {
  // The pre-canonical hook used a four-argument signature with no CTG One token.
  // Preserve compilation for that dead/legacy surface, but never perform a
  // provider request without canonical authentication.
  if (maybeSlippage === undefined && typeof amountOrSlippage === 'number') {
    throw new Error('CANONICAL_SWAP_AUTH_REQUIRED')
  }

  const accessToken = accessTokenOrFromSymbol
  const fromSymbol = fromSymbolOrToSymbol
  const toSymbol = toSymbolOrAmount as AssetSymbol
  const amount = amountOrSlippage as string
  const slippage = maybeSlippage ?? 0.5

  if (!accessToken) throw new Error('CANONICAL_SWAP_AUTH_REQUIRED')
  if (fromSymbol === toSymbol) throw new Error('CANONICAL_SWAP_ASSET_PAIR_INVALID')

  const numericAmount = Number(amount)
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    throw new Error('CANONICAL_SWAP_AMOUNT_INVALID')
  }
  if (!Number.isFinite(slippage) || slippage < 0 || slippage > 5) {
    throw new Error('CANONICAL_SWAP_SLIPPAGE_INVALID')
  }

  const { data } = await client.post(
    '/api/wallet/swap/quote',
    {
      contractVersion: SWAP_QUOTE_CONTRACT,
      fromAsset: fromSymbol,
      toAsset: toSymbol,
      amount,
      slippage,
    },
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  )

  const quote = parseCanonicalSwapQuote(data)
  if (quote.fromAsset !== fromSymbol || quote.toAsset !== toSymbol || quote.fromAmount !== amount) {
    throw new Error('CANONICAL_SWAP_QUOTE_REQUEST_MISMATCH')
  }
  return quote
}

/**
 * Deprecated compatibility export.
 *
 * Direct provider approval/broadcast would bypass CTG One intent authorization,
 * same-hash registration and trusted reconciliation. Keep execution fail-closed
 * until the canonical swap lifecycle is implemented and separately certified.
 */
export async function executeSwap(
  _signer: import('ethers').Signer,
  _quote: SwapQuote,
  _fromSymbol: AssetSymbol,
): Promise<string> {
  throw new Error('LEGACY_SWAP_EXECUTION_DISABLED_PENDING_CANONICAL_INTENT')
}
