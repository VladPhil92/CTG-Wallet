import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { post } = vi.hoisted(() => ({ post: vi.fn() }))

vi.mock('axios', () => ({
  default: { create: () => ({ post }) },
}))

import type { SwapQuote } from '@/types'
import { executeSwap, getSwapQuote } from '../swapService'

/**
 * Swap quotes are read-only and come from CTG One. The client must refuse to
 * ask without a canonical session, refuse any quote that is stale or does not
 * match what it asked for, and must never execute a swap on its own.
 */
const TOKEN = 'access-token'
const NOW = new Date('2026-12-22T12:00:00Z').getTime()

const quote = (overrides: Partial<SwapQuote> = {}): SwapQuote => ({
  fromAsset: 'USDC',
  toAsset: 'POL',
  fromAmount: '100',
  toAmount: '120',
  exchangeRate: 1.2,
  priceImpact: 0.1,
  slippage: 0.5,
  fee: 0.3,
  route: ['USDC', 'POL'],
  provider: 'QuickSwap',
  expiresAt: NOW + 30_000,
  ...overrides,
})

const envelope = (q: unknown = quote(), contractVersion = 'ctg-wallet-swap-quote-v1') => ({
  data: { contractVersion, quote: q },
})

const ask = (amount = '100', slippage?: number) =>
  getSwapQuote(TOKEN, 'USDC', 'POL', amount, slippage)

beforeEach(() => {
  post.mockReset()
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('getSwapQuote: before any request', () => {
  it('fails closed for the legacy callers that carry no CTG One token', async () => {
    await expect((getSwapQuote as (...args: unknown[]) => Promise<unknown>)('USDC', 'POL', '100')).rejects.toThrow(
      'CANONICAL_SWAP_AUTH_REQUIRED',
    )
    await expect((getSwapQuote as (...args: unknown[]) => Promise<unknown>)('USDC', 'POL', '100', 0.5)).rejects.toThrow(
      'CANONICAL_SWAP_AUTH_REQUIRED',
    )
    expect(post).not.toHaveBeenCalled()
  })

  it('requires a non-empty access token', async () => {
    await expect(getSwapQuote('', 'USDC', 'POL', '100')).rejects.toThrow('CANONICAL_SWAP_AUTH_REQUIRED')
    expect(post).not.toHaveBeenCalled()
  })

  it('rejects a swap of an asset for itself', async () => {
    await expect(getSwapQuote(TOKEN, 'USDC', 'USDC', '100')).rejects.toThrow('CANONICAL_SWAP_ASSET_PAIR_INVALID')
    expect(post).not.toHaveBeenCalled()
  })

  it.each([['0'], ['-1'], ['abc'], ['']])('rejects the amount %j', async (amount) => {
    await expect(ask(amount)).rejects.toThrow('CANONICAL_SWAP_AMOUNT_INVALID')
    expect(post).not.toHaveBeenCalled()
  })

  it.each([[-0.1], [5.01], [Number.NaN], [Number.POSITIVE_INFINITY]])('rejects slippage %s', async (slippage) => {
    await expect(ask('100', slippage)).rejects.toThrow('CANONICAL_SWAP_SLIPPAGE_INVALID')
    expect(post).not.toHaveBeenCalled()
  })
})

describe('getSwapQuote: the request', () => {
  it('posts the versioned request with the bearer token and a default slippage of 0.5', async () => {
    post.mockResolvedValue(envelope())
    expect(await ask()).toEqual(quote())

    const [path, body, config] = post.mock.calls[0] as [string, unknown, { headers: Record<string, string> }]
    expect(path).toBe('/api/wallet/swap/quote')
    expect(body).toEqual({
      contractVersion: 'ctg-wallet-swap-quote-v1',
      fromAsset: 'USDC',
      toAsset: 'POL',
      amount: '100',
      slippage: 0.5,
    })
    expect(config.headers.Authorization).toBe(`Bearer ${TOKEN}`)
  })

  it('accepts the slippage limits 0 and 5', async () => {
    post.mockResolvedValue(envelope(quote({ slippage: 0 })))
    await expect(ask('100', 0)).resolves.toBeDefined()
    post.mockResolvedValue(envelope(quote({ slippage: 5 })))
    await expect(ask('100', 5)).resolves.toBeDefined()
  })

  it('propagates a transport failure', async () => {
    post.mockRejectedValue(new Error('502 bad gateway'))
    await expect(ask()).rejects.toThrow('502 bad gateway')
  })
})

describe('getSwapQuote: the response', () => {
  it.each([
    ['a null body', { data: null }],
    ['a non-object body', { data: 'x' }],
  ])('rejects %s', async (_label, response) => {
    post.mockResolvedValue(response)
    await expect(ask()).rejects.toThrow('CANONICAL_SWAP_QUOTE_INVALID_RESPONSE')
  })

  it('rejects an unknown contract version', async () => {
    post.mockResolvedValue(envelope(quote(), 'ctg-wallet-swap-quote-v0'))
    await expect(ask()).rejects.toThrow('CANONICAL_SWAP_QUOTE_CONTRACT_MISMATCH')
  })

  it.each([
    ['a non-positive exchange rate', { exchangeRate: 0 }],
    ['a negative price impact', { priceImpact: -1 }],
    ['a negative slippage', { slippage: -1 }],
    ['a negative fee', { fee: -0.1 }],
    ['a non-finite fee', { fee: Number.NaN }],
    ['a non-string route item', { route: ['USDC', 5 as unknown as string] }],
    ['an unknown provider', { provider: 'Sushi' as unknown as SwapQuote['provider'] }],
    ['a missing expiry', { expiresAt: undefined as unknown as number }],
    ['a numeric toAmount', { toAmount: 120 as unknown as string }],
  ])('rejects a quote with %s', async (_label, patch) => {
    post.mockResolvedValue(envelope(quote(patch)))
    await expect(ask()).rejects.toThrow('CANONICAL_SWAP_QUOTE_CONTRACT_MISMATCH')
  })

  it('rejects a malformed quote object', async () => {
    post.mockResolvedValue(envelope(null))
    await expect(ask()).rejects.toThrow('CANONICAL_SWAP_QUOTE_CONTRACT_MISMATCH')
  })

  it('rejects an expired quote, including one that expires right now', async () => {
    post.mockResolvedValue(envelope(quote({ expiresAt: NOW - 1 })))
    await expect(ask()).rejects.toThrow('CANONICAL_SWAP_QUOTE_EXPIRED')
    post.mockResolvedValue(envelope(quote({ expiresAt: NOW })))
    await expect(ask()).rejects.toThrow('CANONICAL_SWAP_QUOTE_EXPIRED')
  })

  it.each([
    ['a different source asset', { fromAsset: 'USDT' as const }],
    ['a different destination asset', { toAsset: 'CTG' as const }],
    ['a different amount', { fromAmount: '101' }],
  ])('rejects a quote for %s than the one requested', async (_label, patch) => {
    post.mockResolvedValue(envelope(quote(patch)))
    await expect(ask()).rejects.toThrow('CANONICAL_SWAP_QUOTE_REQUEST_MISMATCH')
  })
})

describe('executeSwap', () => {
  it('is disabled: a quote never authorizes signing or broadcasting', async () => {
    await expect(executeSwap({} as never, quote(), 'USDC')).rejects.toThrow(
      'LEGACY_SWAP_EXECUTION_DISABLED_PENDING_CANONICAL_INTENT',
    )
  })
})
