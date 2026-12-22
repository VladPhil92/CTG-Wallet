import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  btcTxNetAmount,
  fetchBtcBalance,
  fetchBtcTransactions,
  isValidBtcAddress,
  type BtcTx,
} from '../bitcoinService'

/**
 * Read-only Bitcoin support through a public explorer. Sending BTC is out of
 * scope. These tests pin address validation, the satoshi arithmetic and the
 * net-amount derivation used to label received and sent transactions.
 */
const LEGACY = '1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2'
const P2SH = '3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy'
const BECH32 = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq'

const fetchMock = vi.fn()

const respond = (body: unknown, ok = true, status = 200) =>
  Promise.resolve({ ok, status, json: () => Promise.resolve(body) })

const stats = (funded: number, spent: number) => ({ funded_txo_sum: funded, spent_txo_sum: spent, tx_count: 1 })

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('isValidBtcAddress', () => {
  it.each([[LEGACY], [P2SH], [BECH32], [`  ${LEGACY}  `]])('accepts %j', (address) => {
    expect(isValidBtcAddress(address)).toBe(true)
  })

  it.each([
    ['an EVM address', '0x1111111111111111111111111111111111111111'],
    ['an empty string', ''],
    ['a too-short legacy address', '1abc'],
    ['an address with an excluded character (0)', '1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN0'],
    ['a testnet prefix', 'tb1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq'],
  ])('rejects %s', (_label, address) => {
    expect(isValidBtcAddress(address)).toBe(false)
  })
})

describe('fetchBtcBalance', () => {
  it('sums confirmed and unconfirmed satoshis and formats eight decimals', async () => {
    fetchMock.mockReturnValue(respond({ chain_stats: stats(150_000_000, 50_000_000), mempool_stats: stats(2_500, 0) }))
    expect(await fetchBtcBalance(` ${LEGACY} `)).toBe('1.00002500')
    expect(fetchMock).toHaveBeenCalledWith(`https://blockstream.info/api/address/${LEGACY}`)
  })

  it('subtracts unconfirmed spends', async () => {
    fetchMock.mockReturnValue(respond({ chain_stats: stats(100_000_000, 0), mempool_stats: stats(0, 100_000_000) }))
    expect(await fetchBtcBalance(LEGACY)).toBe('0.00000000')
  })

  it('does not call the explorer for an invalid address', async () => {
    expect(await fetchBtcBalance('not-an-address')).toBe('0')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  // KNOWN LIMITATION, pinned on purpose: an explorer failure is reported as a
  // zero balance, and useBtcBalance stores it as the real balance. This is the
  // same failure mode that was fixed for Polygon balances. Changing it must
  // update this test together with the hook.
  it('currently reports an explorer failure as a zero balance', async () => {
    fetchMock.mockReturnValue(respond({}, false, 503))
    expect(await fetchBtcBalance(LEGACY)).toBe('0')
    fetchMock.mockRejectedValue(new Error('network down'))
    expect(await fetchBtcBalance(LEGACY)).toBe('0')
  })
})

describe('fetchBtcTransactions', () => {
  it('returns the explorer list for a valid address', async () => {
    const txs: BtcTx[] = [{ txid: 'a', status: { confirmed: true, block_time: 1 }, vin: [], vout: [], fee: 10 }]
    fetchMock.mockReturnValue(respond(txs))
    expect(await fetchBtcTransactions(LEGACY)).toEqual(txs)
    expect(fetchMock).toHaveBeenCalledWith(`https://blockstream.info/api/address/${LEGACY}/txs`)
  })

  it('returns an empty list for an invalid address without a request, and on failure', async () => {
    expect(await fetchBtcTransactions('nope')).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
    fetchMock.mockReturnValue(respond([], false, 500))
    expect(await fetchBtcTransactions(LEGACY)).toEqual([])
    fetchMock.mockRejectedValue(new Error('offline'))
    expect(await fetchBtcTransactions(LEGACY)).toEqual([])
  })
})

describe('btcTxNetAmount', () => {
  const tx = (vin: BtcTx['vin'], vout: BtcTx['vout']): BtcTx => ({
    txid: 'abc',
    status: { confirmed: true, block_time: 1 },
    vin,
    vout,
    fee: 0,
  })

  it('is positive for an incoming payment', () => {
    const received = tx(
      [{ prevout: { scriptpubkey_address: P2SH, value: 200_000_000 } }],
      [{ scriptpubkey_address: LEGACY, value: 150_000_000 }, { scriptpubkey_address: P2SH, value: 49_000_000 }],
    )
    expect(btcTxNetAmount(received, LEGACY)).toBe(1.5)
  })

  it('is negative for a payment out, net of the change returned to the address', () => {
    const sent = tx(
      [{ prevout: { scriptpubkey_address: LEGACY, value: 300_000_000 } }],
      [{ scriptpubkey_address: P2SH, value: 100_000_000 }, { scriptpubkey_address: LEGACY, value: 199_000_000 }],
    )
    expect(btcTxNetAmount(sent, LEGACY)).toBe(-1.01)
  })

  it('ignores inputs with no prevout and outputs without an address', () => {
    const odd = tx([{ prevout: null }], [{ value: 5_000_000 }])
    expect(btcTxNetAmount(odd, LEGACY)).toBe(0)
  })
})
