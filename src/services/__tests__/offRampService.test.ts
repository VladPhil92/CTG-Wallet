import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { get } = vi.hoisted(() => ({ get: vi.fn() }))

vi.mock('axios', () => ({
  default: { get, create: () => ({ get }) },
}))

import {
  addBankAccount,
  buildTransakOffRampUrl,
  calculateOffRampQuote,
  fetchBankAccounts,
  fetchFiatRates,
} from '../offRampService'

/**
 * CTG One publishes no bank-withdrawal capability yet, so this legacy module
 * must stay fail-closed: it may show public display rates, but it must never
 * fabricate a quote, a bank account or a provider checkout URL.
 */
const UNAVAILABLE = { COP: 0, USD: 1, EUR: 0, MXN: 0 }

beforeEach(() => {
  get.mockReset()
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('fetchFiatRates', () => {
  it('reports every non-USD rate as unavailable when no rate endpoint is configured', async () => {
    vi.stubEnv('VITE_EXCHANGE_RATE_API_URL', '')
    expect(await fetchFiatRates()).toEqual(UNAVAILABLE)
    expect(get).not.toHaveBeenCalled()
  })

  it('reads the configured endpoint with a bounded timeout and keeps USD fixed at 1', async () => {
    vi.stubEnv('VITE_EXCHANGE_RATE_API_URL', 'https://rates.example.test/latest')
    get.mockResolvedValue({ data: { conversion_rates: { COP: 4100.5, EUR: 0.92, MXN: 17.1, USD: 99 } } })

    expect(await fetchFiatRates()).toEqual({ COP: 4100.5, USD: 1, EUR: 0.92, MXN: 17.1 })
    expect(get).toHaveBeenCalledWith('https://rates.example.test/latest', { timeout: 8_000 })
  })

  it.each([
    ['zero', 0],
    ['negative', -2],
    ['NaN', Number.NaN],
    ['non-numeric', 'abc'],
    ['missing', undefined],
  ])('treats a %s rate as unavailable, not as a usable price', async (_label, rate) => {
    vi.stubEnv('VITE_EXCHANGE_RATE_API_URL', 'https://rates.example.test/latest')
    get.mockResolvedValue({ data: { conversion_rates: { COP: rate, EUR: 0.9, MXN: rate } } })

    expect(await fetchFiatRates()).toEqual({ COP: 0, USD: 1, EUR: 0.9, MXN: 0 })
  })

  it.each([
    ['no conversion_rates', { data: {} }],
    ['a non-object conversion_rates', { data: { conversion_rates: 'x' } }],
    ['a null body', { data: null }],
  ])('falls back to unavailable rates on %s', async (_label, response) => {
    vi.stubEnv('VITE_EXCHANGE_RATE_API_URL', 'https://rates.example.test/latest')
    get.mockResolvedValue(response)
    expect(await fetchFiatRates()).toEqual(UNAVAILABLE)
  })

  it('falls back to unavailable rates when the request fails', async () => {
    vi.stubEnv('VITE_EXCHANGE_RATE_API_URL', 'https://rates.example.test/latest')
    get.mockRejectedValue(new Error('timeout'))
    expect(await fetchFiatRates()).toEqual(UNAVAILABLE)
  })

  it('returns a fresh object each time so callers cannot corrupt the fallback', async () => {
    vi.stubEnv('VITE_EXCHANGE_RATE_API_URL', '')
    const first = await fetchFiatRates()
    first.COP = 123
    expect((await fetchFiatRates()).COP).toBe(0)
  })
})

describe('fail-closed off-ramp boundary', () => {
  it('never fabricates a withdrawal quote', () => {
    expect(() => calculateOffRampQuote('USDC', '100', 'USD', 1, 1)).toThrow(
      'LEGACY_OFFRAMP_QUOTE_DISABLED_PENDING_CANONICAL_INTENT',
    )
  })

  it('never composes a provider checkout URL on the client', () => {
    expect(() =>
      buildTransakOffRampUrl({
        walletAddress: '0x1111111111111111111111111111111111111111',
        cryptoCurrency: 'USDC',
        fiatCurrency: 'USD',
        cryptoAmount: '100',
        network: 'polygon',
      }),
    ).toThrow('LEGACY_PROVIDER_OFFRAMP_DISABLED_PENDING_CANONICAL_HANDOFF')
  })

  it('invents no bank accounts and refuses to create one', async () => {
    expect(await fetchBankAccounts('user-1')).toEqual([])
    await expect(
      addBankAccount('user-1', {
        bankName: 'Bank',
        accountNumber: '123',
        accountType: 'savings',
        currency: 'USD',
      } as never),
    ).rejects.toThrow('CANONICAL_BANK_ACCOUNT_MUTATION_UNAVAILABLE')
  })
})
