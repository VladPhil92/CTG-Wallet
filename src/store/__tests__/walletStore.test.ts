import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ASSET_SYMBOLS } from '@/constants'
import type { AssetBalance, BankAccount, Transaction } from '@/types'
import { selectCurrency, selectIsLocked, selectTotalFiat, selectUser, useWalletStore } from '../walletStore'

/**
 * The wallet store is presentation state, never a financial or identity authority. What matters
 * here is the boundary: only three device preferences may reach localStorage, whatever else the
 * store holds, and whatever localStorage holds when it is read back is untrusted. The rest is the
 * arithmetic and bookkeeping the screens rely on.
 */
const STORAGE_KEY = 'ctg-wallet-store'
const INITIAL = useWalletStore.getInitialState()

const get = () => useWalletStore.getState()
const stored = () => {
  const raw = localStorage.getItem(STORAGE_KEY)
  return raw ? (JSON.parse(raw) as { state: Record<string, unknown>; version: number }) : null
}
const balance = (symbol: string, amount: string, price = 0): AssetBalance =>
  ({ symbol, balance: amount, balanceUSD: 0, price, priceChange24h: 0 }) as AssetBalance
const tx = (id: string, extra: Record<string, unknown> = {}) => ({ id, status: 'pending', ...extra }) as unknown as Transaction
const account = (id: string) => ({ id }) as unknown as BankAccount
const note = (id: string) => ({ id, type: 'system' as const, title: id, body: '', timestamp: 1, read: false })
const alertInput = (asset: string, condition: 'above' | 'below', targetPrice: number, active = true) =>
  ({ asset, condition, targetPrice, active }) as never

beforeEach(() => {
  localStorage.clear()
  useWalletStore.setState(INITIAL, true)
  localStorage.clear()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('initial state', () => {
  it('starts locked, uninitialised and without a user', () => {
    expect(get()).toMatchObject({ isLocked: true, isInitialized: false, user: null, lastSynced: 0 })
  })

  it('starts with a zero balance for every supported asset', () => {
    expect(Object.keys(get().balances).sort()).toEqual([...ASSET_SYMBOLS].sort())
    for (const symbol of ASSET_SYMBOLS) {
      expect(get().balances[symbol]).toEqual({ symbol, balance: '0', balanceUSD: 0, price: 0, priceChange24h: 0 })
    }
  })

  it('defaults to COP on Polygon, with no display rate until one is loaded', () => {
    expect(get().currency).toBe('COP')
    expect(get().activeChain).toBe('polygon')
    expect(get().fiatRates.USD.rate).toBe(1)
    expect(get().fiatRates.COP.rate).toBe(0)
  })
})

describe('auth presentation state', () => {
  it('setUser marks the store initialised, and unlock/lock toggle the lock', () => {
    get().setUser({ id: 'u1' } as never)
    get().unlock()
    expect(get()).toMatchObject({ isInitialized: true, isLocked: false })
    expect(selectUser(get())).toEqual({ id: 'u1' })

    get().lock()
    expect(selectIsLocked(get())).toBe(true)
  })

  it('logout wipes every session projection and locks the wallet', () => {
    get().setUser({ id: 'u1' } as never)
    get().unlock()
    get().setBalances({ ...get().balances, BTC: balance('BTC', '2', 100) } as never)
    get().setPrices({ BTC: 100 } as never)
    get().setPriceHistory('BTC' as never, [{ t: 1, p: 1 }] as never)
    get().setFiatRates({ ...get().fiatRates, COP: { currency: 'COP', rate: 4000, updatedAt: 5 } })
    get().addTransaction(tx('t1'))
    get().setBankAccounts([account('b1')])
    get().setStakingPositions([{ id: 's1' }] as never)
    get().addNotification(note('n1'))
    get().setBtcAddress('bc1qexample')

    get().logout()

    const s = get()
    expect(s).toMatchObject({ user: null, isInitialized: false, isLocked: true, lastSynced: 0, btcAddress: null, unreadCount: 0 })
    expect(s.transactions).toEqual([])
    expect(s.bankAccounts).toEqual([])
    expect(s.stakingPositions).toEqual([])
    expect(s.notifications).toEqual([])
    expect(s.prices).toEqual({})
    expect(s.priceHistory).toEqual({})
    expect(s.fiatRates.COP.rate).toBe(0)
    expect(s.totalUSD()).toBe(0)
    for (const symbol of ASSET_SYMBOLS) expect(s.balances[symbol].balance).toBe('0')
  })

  it('logout keeps device preferences: currency, price alerts and chain', () => {
    get().setCurrency('EUR')
    get().setActiveChain('ethereum')
    get().addPriceAlert(alertInput('BTC', 'above', 100))

    get().logout()

    expect(get().currency).toBe('EUR')
    expect(get().activeChain).toBe('ethereum')
    expect(get().priceAlerts).toHaveLength(1)
  })
})

describe('what reaches localStorage', () => {
  it('persists exactly the three preferences, however much else the store holds', () => {
    get().setUser({ id: 'u1', email: 'someone@example.com' } as never)
    get().setBalances({ ...get().balances, BTC: balance('BTC', '9', 1) } as never)
    get().addTransaction(tx('t1'))
    get().setBankAccounts([account('b1')])
    get().addNotification(note('n1'))
    get().setBtcAddress('bc1qexample')
    get().setCurrency('MXN')
    get().setActiveChain('bnb')
    get().addPriceAlert(alertInput('ETH', 'below', 50))

    const saved = stored()

    expect(saved?.version).toBe(2)
    expect(Object.keys(saved?.state ?? {}).sort()).toEqual(['activeChain', 'currency', 'priceAlerts'])
    expect(saved?.state).toMatchObject({ currency: 'MXN', activeChain: 'bnb' })
  })

  it('never writes a balance, user, address or transaction anywhere in the stored text', () => {
    get().setUser({ id: 'u1', email: 'someone@example.com' } as never)
    get().setBalances({ ...get().balances, BTC: balance('BTC', '123456.789') } as never)
    get().addTransaction(tx('t-secret-id'))
    get().setBtcAddress('bc1q-secret-address')
    get().setCurrency('USD')

    const raw = localStorage.getItem(STORAGE_KEY) ?? ''

    for (const secret of ['someone@example.com', '123456.789', 't-secret-id', 'bc1q-secret-address', 'balances', 'transactions', 'user']) {
      expect(raw).not.toContain(secret)
    }
  })
})

describe('reading localStorage back (untrusted input)', () => {
  const seed = (state: unknown, version = 2) =>
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ state, version }))

  it('restores valid preferences', async () => {
    seed({ currency: 'EUR', activeChain: 'bitcoin', priceAlerts: [] })
    await useWalletStore.persist.rehydrate()
    expect(get()).toMatchObject({ currency: 'EUR', activeChain: 'bitcoin' })
  })

  it.each([['AUD'], [''], [42], [null], ['cop']])('falls back to COP for the invalid currency %j', async (currency) => {
    seed({ currency, activeChain: 'polygon', priceAlerts: [] })
    await useWalletStore.persist.rehydrate()
    expect(get().currency).toBe('COP')
  })

  it.each([['solana'], [''], [7], [null], ['Polygon']])('falls back to polygon for the invalid chain %j', async (activeChain) => {
    seed({ currency: 'USD', activeChain, priceAlerts: [] })
    await useWalletStore.persist.rehydrate()
    expect(get().activeChain).toBe('polygon')
  })

  it.each([['text'], [{}], [7], [null]])('falls back to no alerts when priceAlerts is %j', async (priceAlerts) => {
    seed({ currency: 'USD', activeChain: 'polygon', priceAlerts })
    await useWalletStore.persist.rehydrate()
    expect(get().priceAlerts).toEqual([])
  })

  describe('stored price alerts', () => {
    const validAlert = { id: 'pa_1', asset: 'BTC', condition: 'above', targetPrice: 100, active: true, triggered: false, createdAt: 5 }

    it('keeps a well-formed alert exactly as it was saved', async () => {
      seed({ currency: 'USD', activeChain: 'polygon', priceAlerts: [validAlert] })
      await useWalletStore.persist.rehydrate()
      expect(get().priceAlerts).toEqual([validAlert])
    })

    it.each([
      ['null', null], ['a number', 5], ['text', 'x'], ['a list', []],
      ['an unknown asset', { ...validAlert, asset: 'DOGE' }],
      ['an asset that is not text', { ...validAlert, asset: 7 }],
      ['an unknown condition', { ...validAlert, condition: 'equal' }],
      ['a target of zero', { ...validAlert, targetPrice: 0 }],
      ['a negative target', { ...validAlert, targetPrice: -1 }],
      ['a target sent as text', { ...validAlert, targetPrice: '100' }],
      ['a target saved as null (what JSON makes of NaN or Infinity)', { ...validAlert, targetPrice: null }],
    ])('drops an alert that is %s, without throwing', async (_label, entry) => {
      seed({ currency: 'USD', activeChain: 'polygon', priceAlerts: [entry, validAlert] })
      await useWalletStore.persist.rehydrate()

      expect(get().priceAlerts).toEqual([validAlert])
      expect(() => get().checkPriceAlerts({ BTC: 1_000 })).not.toThrow()
    })

    it('drops an alert whose target is Infinity, which JSON.parse produces from the text 1e999', async () => {
      // JSON.stringify can never write this, so the stored text is written by hand.
      localStorage.setItem(STORAGE_KEY, '{"state":{"currency":"USD","activeChain":"polygon","priceAlerts":'
        + '[{"id":"x","asset":"BTC","condition":"above","targetPrice":1e999,"active":true,"triggered":false,"createdAt":1}]},"version":2}')
      await useWalletStore.persist.rehydrate()

      expect(get().priceAlerts).toEqual([])
    })

    it('keeps the price refresh working when every stored alert is corrupt', async () => {
      seed({ currency: 'USD', activeChain: 'polygon', priceAlerts: [null, 5, 'x', { asset: 'BTC' }] })
      await useWalletStore.persist.rehydrate()

      expect(get().priceAlerts).toEqual([])
      expect(() => get().checkPriceAlerts({ BTC: 1_000 })).not.toThrow()
    })

    it('fills in what an older version left out instead of losing the alert', async () => {
      seed({ currency: 'USD', activeChain: 'polygon', priceAlerts: [{ asset: 'ETH', condition: 'below', targetPrice: 50 }] })
      await useWalletStore.persist.rehydrate()

      expect(get().priceAlerts).toEqual([
        { id: 'pa_restored_0', asset: 'ETH', condition: 'below', targetPrice: 50, active: true, triggered: false, createdAt: 0 },
      ])
    })

    it('does not trust the flags: only an explicit false pauses and only an explicit true marks it fired', async () => {
      seed({ currency: 'USD', activeChain: 'polygon', priceAlerts: [
        { ...validAlert, id: 'a', active: false, triggered: true },
        { ...validAlert, id: 'b', active: 'no', triggered: 'yes' },
      ] })
      await useWalletStore.persist.rehydrate()

      expect(get().priceAlerts.map(a => [a.active, a.triggered])).toEqual([[false, true], [true, false]])
    })

    it('drops the extra fields an alert may have been saved with', async () => {
      seed({ currency: 'USD', activeChain: 'polygon', priceAlerts: [{ ...validAlert, balance: '999', user: { id: 'x' } }] })
      await useWalletStore.persist.rehydrate()
      expect(Object.keys(get().priceAlerts[0]).sort()).toEqual(['active', 'asset', 'condition', 'createdAt', 'id', 'targetPrice', 'triggered'])
    })
  })

  it('ignores any financial or identity field injected into storage', async () => {
    seed({
      currency: 'USD', activeChain: 'polygon', priceAlerts: [],
      user: { id: 'attacker' }, isLocked: false, isInitialized: true,
      balances: { BTC: balance('BTC', '999999') }, transactions: [tx('forged')], btcAddress: 'bc1qforged',
    })
    await useWalletStore.persist.rehydrate()

    const s = get()
    expect(s.user).toBeNull()
    expect(s.isLocked).toBe(true)
    expect(s.isInitialized).toBe(false)
    expect(s.transactions).toEqual([])
    expect(s.btcAddress).toBeNull()
    expect(s.balances.BTC.balance).toBe('0')
  })

  it('migrates an old (version 1) record keeping only the preference allowlist', async () => {
    seed({ currency: 'EUR', activeChain: 'ethereum', priceAlerts: [], user: { id: 'old' }, balances: { BTC: balance('BTC', '5') } }, 1)
    await useWalletStore.persist.rehydrate()

    expect(get()).toMatchObject({ currency: 'EUR', activeChain: 'ethereum', user: null })
    expect(get().balances.BTC.balance).toBe('0')
  })

  it.each([['not json at all'], ['null'], ['[]'], ['"text"']])('does not break on corrupt storage %j', async (raw) => {
    localStorage.setItem(STORAGE_KEY, raw)
    await expect(useWalletStore.persist.rehydrate()).resolves.not.toThrow()
    expect(get().currency).toBe('COP')
    expect(get().isLocked).toBe(true)
  })
})

describe('balances and prices', () => {
  it('setBalances replaces the projection and stamps lastSynced', () => {
    vi.useFakeTimers()
    vi.setSystemTime(5_000)
    get().setBalances({ ...get().balances, BTC: balance('BTC', '1') } as never)
    expect(get().lastSynced).toBe(5_000)
    expect(get().balances.BTC.balance).toBe('1')
  })

  it('setBalance changes one asset and leaves the rest', () => {
    get().setBalance('ETH' as never, balance('ETH', '3'))
    expect(get().balances.ETH.balance).toBe('3')
    expect(get().balances.BTC.balance).toBe('0')
  })

  it('setPrices recomputes each asset value as balance times price', () => {
    get().setBalances({ ...get().balances, BTC: balance('BTC', '2.5'), ETH: balance('ETH', '10') } as never)

    get().setPrices({ BTC: 40_000, ETH: 2_000 } as never)

    expect(get().balances.BTC).toMatchObject({ price: 40_000, balanceUSD: 100_000 })
    expect(get().balances.ETH).toMatchObject({ price: 2_000, balanceUSD: 20_000 })
    expect(get().prices).toEqual({ BTC: 40_000, ETH: 2_000 })
    expect(get().totalUSD()).toBe(120_000)
  })

  it('an asset with no price is valued at zero, not at a stale number', () => {
    get().setBalances({ ...get().balances, BTC: { ...balance('BTC', '2', 10), balanceUSD: 20 } } as never)
    get().setPrices({ ETH: 1 } as never)
    expect(get().balances.BTC.balanceUSD).toBe(0)
  })

  it('stores price history per symbol', () => {
    get().setPriceHistory('BTC' as never, [{ t: 1, p: 1 }] as never)
    get().setPriceHistory('ETH' as never, [{ t: 2, p: 2 }] as never)
    expect(Object.keys(get().priceHistory).sort()).toEqual(['BTC', 'ETH'])
  })
})

describe('total in the display currency', () => {
  beforeEach(() => {
    get().setBalances({ ...get().balances, BTC: balance('BTC', '1') } as never)
    get().setPrices({ BTC: 1_000 } as never)
  })

  it('is the USD total when the display currency is USD', () => {
    get().setCurrency('USD')
    expect(get().totalFiat()).toBe(1_000)
  })

  it('is the USD total whatever the USD rate entry says', () => {
    get().setCurrency('USD')
    get().setFiatRates({ ...get().fiatRates, USD: { currency: 'USD', rate: 0, updatedAt: 1 } })
    expect(get().totalFiat()).toBe(1_000)
  })

  it('multiplies by the loaded rate for another currency', () => {
    get().setFiatRates({ ...get().fiatRates, COP: { currency: 'COP', rate: 4_000, updatedAt: 1 } })
    expect(get().totalFiat()).toBe(4_000_000)
    expect(selectCurrency(get())).toBe('COP')
    expect(selectTotalFiat(get())).toBe(4_000_000)
  })

  it.each([[0], [-4000], [Number.NaN], [Number.POSITIVE_INFINITY]])('shows 0 rather than a made-up amount when the rate is %s', (rate) => {
    get().setFiatRates({ ...get().fiatRates, COP: { currency: 'COP', rate, updatedAt: 1 } })
    expect(get().totalFiat()).toBe(0)
  })

  it('shows 0 for a currency with no rate entry', () => {
    get().setFiatRates({} as never)
    expect(get().totalFiat()).toBe(0)
  })
})

describe('transactions and bank accounts (projections)', () => {
  it('puts the newest transaction first', () => {
    get().addTransaction(tx('a'))
    get().addTransaction(tx('b'))
    expect(get().transactions.map(t => t.id)).toEqual(['b', 'a'])
  })

  it('keeps at most 200 transactions, dropping the oldest', () => {
    for (let i = 0; i < 205; i++) get().addTransaction(tx(`t${i}`))
    expect(get().transactions).toHaveLength(200)
    expect(get().transactions[0].id).toBe('t204')
    expect(get().transactions.at(-1)?.id).toBe('t5')
  })

  it('updates only the transaction with that id', () => {
    get().setTransactions([tx('a'), tx('b')])
    get().updateTransaction('b', { status: 'confirmed' } as never)
    expect(get().transactions.map(t => (t as unknown as { status: string }).status)).toEqual(['pending', 'confirmed'])
  })

  it('ignores an update for an unknown id', () => {
    get().setTransactions([tx('a')])
    get().updateTransaction('zzz', { status: 'confirmed' } as never)
    expect(get().transactions).toEqual([tx('a')])
  })

  it('sets and appends bank accounts', () => {
    get().setBankAccounts([account('b1')])
    get().addBankAccount(account('b2'))
    expect(get().bankAccounts.map(b => b.id)).toEqual(['b1', 'b2'])
  })
})

describe('notifications', () => {
  it('counts unread, newest first, and marks all read', () => {
    get().addNotification(note('a'))
    get().addNotification(note('b'))
    expect(get().notifications.map(n => n.id)).toEqual(['b', 'a'])
    expect(get().unreadCount).toBe(2)

    get().markAllRead()

    expect(get().unreadCount).toBe(0)
    expect(get().notifications.every(n => n.read)).toBe(true)
  })

  it('keeps at most 50 notifications', () => {
    for (let i = 0; i < 55; i++) get().addNotification(note(`n${i}`))
    expect(get().notifications).toHaveLength(50)
    expect(get().notifications[0].id).toBe('n54')
  })
})

describe('price alerts', () => {
  it('creates an active alert with an id, a timestamp and not yet triggered', () => {
    vi.useFakeTimers()
    vi.setSystemTime(7_000)
    get().addPriceAlert(alertInput('BTC', 'above', 100))

    expect(get().priceAlerts[0]).toMatchObject({
      asset: 'BTC', condition: 'above', targetPrice: 100, active: true, triggered: false, createdAt: 7_000,
    })
    expect(get().priceAlerts[0].id).toMatch(/^pa_7000_/)
  })

  it('gives different ids to alerts created in the same millisecond', () => {
    vi.useFakeTimers()
    vi.setSystemTime(7_000)
    let n = 0
    vi.spyOn(Math, 'random').mockImplementation(() => (n++ % 1000) / 1000 + 0.0005)
    for (let i = 0; i < 20; i++) get().addPriceAlert(alertInput('BTC', 'above', 100 + i))
    expect(new Set(get().priceAlerts.map(a => a.id)).size).toBe(20)
  })

  it('removes and toggles an alert by id', () => {
    get().addPriceAlert(alertInput('BTC', 'above', 100))
    get().addPriceAlert(alertInput('ETH', 'below', 50))
    const [first, second] = get().priceAlerts

    get().togglePriceAlert(first.id)
    expect(get().priceAlerts[0].active).toBe(false)
    expect(get().priceAlerts[1].active).toBe(true)

    get().removePriceAlert(second.id)
    expect(get().priceAlerts.map(a => a.id)).toEqual([first.id])
  })

  describe('checking against prices', () => {
    it('fires an "above" alert at or over the target, once', () => {
      get().addPriceAlert(alertInput('BTC', 'above', 100))

      get().checkPriceAlerts({ BTC: 99 })
      expect(get().notifications).toHaveLength(0)

      get().checkPriceAlerts({ BTC: 100 })
      expect(get().priceAlerts[0].triggered).toBe(true)
      expect(get().notifications).toHaveLength(1)
      expect(get().unreadCount).toBe(1)
      expect(get().notifications[0]).toMatchObject({ type: 'price_alert', read: false })
      expect(get().notifications[0].title).toContain('BTC')
      expect(get().notifications[0].body).toContain('superó')

      get().checkPriceAlerts({ BTC: 500 })
      expect(get().notifications).toHaveLength(1)
    })

    it('fires a "below" alert at or under the target', () => {
      get().addPriceAlert(alertInput('ETH', 'below', 50))

      get().checkPriceAlerts({ ETH: 51 })
      expect(get().notifications).toHaveLength(0)

      get().checkPriceAlerts({ ETH: 50 })
      expect(get().notifications[0].body).toContain('bajó de')
    })

    it('does not fire an inactive alert', () => {
      get().addPriceAlert(alertInput('BTC', 'above', 100, false))
      get().checkPriceAlerts({ BTC: 1_000 })
      expect(get().notifications).toHaveLength(0)
      expect(get().priceAlerts[0].triggered).toBe(false)
    })

    it('does not fire when there is no price for the asset', () => {
      get().addPriceAlert(alertInput('BTC', 'above', 100))
      get().checkPriceAlerts({ ETH: 1_000 })
      expect(get().notifications).toHaveLength(0)
      expect(get().priceAlerts[0].triggered).toBe(false)
    })

    it('fires only the alerts that match and keeps the others pending', () => {
      get().addPriceAlert(alertInput('BTC', 'above', 100))
      get().addPriceAlert(alertInput('ETH', 'above', 1_000_000))

      get().checkPriceAlerts({ BTC: 200, ETH: 2 })

      expect(get().priceAlerts.map(a => a.triggered)).toEqual([true, false])
      expect(get().notifications).toHaveLength(1)
    })

    it('gives every notification its own id when several alerts fire in the same millisecond', () => {
      vi.useFakeTimers()
      vi.setSystemTime(1_000_000)
      get().addPriceAlert(alertInput('BTC', 'above', 10))
      get().addPriceAlert(alertInput('ETH', 'above', 10))
      get().addPriceAlert(alertInput('SOL', 'above', 10))

      get().checkPriceAlerts({ BTC: 20, ETH: 20, SOL: 20 })

      const ids = get().notifications.map(n => n.id)
      expect(ids).toHaveLength(3)
      expect(new Set(ids).size).toBe(3)
    })

    it('adds to the existing notifications and keeps the 50 limit', () => {
      for (let i = 0; i < 50; i++) get().addNotification(note(`n${i}`))
      get().addPriceAlert(alertInput('BTC', 'above', 1))

      get().checkPriceAlerts({ BTC: 2 })

      expect(get().notifications).toHaveLength(50)
      expect(get().notifications[0].type).toBe('price_alert')
      expect(get().unreadCount).toBe(51)
    })
  })
})

describe('chain and Bitcoin address', () => {
  it('stores the chain and the Bitcoin address', () => {
    get().setActiveChain('bitcoin')
    get().setBtcAddress('bc1qexample')
    expect(get()).toMatchObject({ activeChain: 'bitcoin', btcAddress: 'bc1qexample' })

    get().setBtcAddress(null)
    expect(get().btcAddress).toBeNull()
  })
})
