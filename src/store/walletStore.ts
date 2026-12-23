/**
 * CTG One Wallet client UX store.
 *
 * IMPORTANT: this store is never a financial or identity authority. Canonical
 * identity, COP balances, transaction lifecycle and reconciled financial facts
 * come from CTG One; blockchain balances/finality come from trusted chain
 * reads. Zustand is limited to ephemeral presentation state and explicitly
 * non-authoritative user preferences.
 */

import { create } from 'zustand'
import { persist, subscribeWithSelector } from 'zustand/middleware'
import type {
  WalletState, WalletUser, AssetBalance, Transaction,
  FiatCurrency, BankAccount, FiatRate, PricePoint, StakingPosition,
  PriceAlert, ChainId,
} from '@/types'
import type { AssetSymbol } from '@/types'
import { ASSET_SYMBOLS } from '@/constants'

// ── INITIAL STATE ──────────────────────────────────────────
function emptyBalances(): Record<AssetSymbol, AssetBalance> {
  return Object.fromEntries(
    ASSET_SYMBOLS.map(sym => [sym, {
      symbol: sym, balance: '0', balanceUSD: 0, price: 0, priceChange24h: 0,
    }])
  ) as Record<AssetSymbol, AssetBalance>
}

function emptyFiatRates(): Record<FiatCurrency, FiatRate> {
  return {
    COP: { currency: 'COP', rate: 0, updatedAt: 0 },
    USD: { currency: 'USD', rate: 1, updatedAt: 0 },
    EUR: { currency: 'EUR', rate: 0, updatedAt: 0 },
    MXN: { currency: 'MXN', rate: 0, updatedAt: 0 },
  }
}

// ── STORE SHAPE ────────────────────────────────────────────
interface WalletStore extends WalletState {
  // Auth presentation state only — canonical session lives in CTG One/Supabase.
  isLocked:        boolean
  isInitialized:   boolean
  stakingPositions: StakingPosition[]
  notifications:   Notification[]
  unreadCount:     number

  // Actions — Auth
  setUser:       (user: WalletUser | null) => void
  lock:          () => void
  unlock:        () => void
  logout:        () => void

  // Actions — non-authoritative projections populated from canonical reads
  setBalances:   (balances: Record<AssetSymbol, AssetBalance>) => void
  setBalance:    (symbol: AssetSymbol, balance: AssetBalance) => void
  setPrices:     (prices: Record<AssetSymbol, number>) => void
  setPriceHistory: (symbol: AssetSymbol, history: PricePoint[]) => void
  setFiatRates:  (rates: Record<FiatCurrency, FiatRate>) => void
  setCurrency:   (currency: FiatCurrency) => void
  addTransaction:    (tx: Transaction) => void
  updateTransaction: (id: string, updates: Partial<Transaction>) => void
  setTransactions:   (txs: Transaction[]) => void
  setBankAccounts: (accounts: BankAccount[]) => void
  addBankAccount:  (account: BankAccount) => void
  setStakingPositions: (positions: StakingPosition[]) => void
  addNotification:   (n: Notification) => void
  markAllRead:       () => void

  // Price alerts are device-local preferences, never transaction authority.
  priceAlerts:       PriceAlert[]
  addPriceAlert:     (alert: Omit<PriceAlert, 'id' | 'createdAt' | 'triggered'>) => void
  removePriceAlert:  (id: string) => void
  togglePriceAlert:  (id: string) => void
  checkPriceAlerts:  (prices: Record<string, number>) => void

  // Chain selection is a presentation preference only.
  activeChain:    ChainId
  btcAddress:     string | null
  setActiveChain: (chain: ChainId) => void
  setBtcAddress:  (addr: string | null) => void

  // Derived presentation values only.
  totalUSD:  () => number
  totalFiat: () => number
}

interface Notification {
  id:        string
  type:      'tx_confirmed' | 'price_alert' | 'commission' | 'system'
  title:     string
  body:      string
  timestamp: number
  read:      boolean
  txHash?:   string
}

const ALLOWED_FIAT_CURRENCIES: FiatCurrency[] = ['COP', 'USD', 'EUR', 'MXN']
const ALLOWED_CHAINS: ChainId[] = ['polygon', 'ethereum', 'bnb', 'bitcoin']

type PersistedWalletPreferences = Pick<WalletStore, 'currency' | 'priceAlerts' | 'activeChain'>

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)

/**
 * localStorage is untrusted and the alerts are read on every price refresh, so one malformed entry
 * must not break the app. Keep the alerts that are usable (known asset, known condition, finite
 * target), fill in what an older version may have left out, and drop the rest.
 */
function sanitizePriceAlerts(value: unknown): PriceAlert[] {
  if (!Array.isArray(value)) return []
  const alerts: PriceAlert[] = []
  value.forEach((entry, index) => {
    if (!isRecord(entry)) return
    const { asset, condition, targetPrice } = entry
    if (typeof asset !== 'string' || !(ASSET_SYMBOLS as readonly string[]).includes(asset)) return
    if (condition !== 'above' && condition !== 'below') return
    if (typeof targetPrice !== 'number' || !Number.isFinite(targetPrice) || targetPrice <= 0) return
    alerts.push({
      id: typeof entry.id === 'string' && entry.id ? entry.id : `pa_restored_${index}`,
      asset: asset as AssetSymbol,
      condition,
      targetPrice,
      active: entry.active !== false,
      triggered: entry.triggered === true,
      createdAt: typeof entry.createdAt === 'number' && Number.isFinite(entry.createdAt) ? entry.createdAt : 0,
    })
  })
  return alerts
}

function sanitizePersistedPreferences(persistedState: unknown): PersistedWalletPreferences {
  const persisted = persistedState && typeof persistedState === 'object'
    ? persistedState as Partial<WalletStore>
    : {}

  const currency = persisted.currency && ALLOWED_FIAT_CURRENCIES.includes(persisted.currency)
    ? persisted.currency
    : 'COP'
  const activeChain = persisted.activeChain && ALLOWED_CHAINS.includes(persisted.activeChain)
    ? persisted.activeChain
    : 'polygon'

  return {
    currency,
    priceAlerts: sanitizePriceAlerts(persisted.priceAlerts),
    activeChain,
  }
}

// ── STORE ──────────────────────────────────────────────────
export const useWalletStore = create<WalletStore>()(
  subscribeWithSelector(
    persist(
      (set, get) => ({
        user:             null,
        balances:         emptyBalances(),
        prices:           {} as Record<AssetSymbol, number>,
        priceHistory:     {} as Record<AssetSymbol, PricePoint[]>,
        fiatRates:        emptyFiatRates(),
        bankAccounts:     [],
        transactions:     [],
        currency:         'COP',
        isLocked:         true,
        isInitialized:    false,
        stakingPositions: [],
        notifications:    [],
        unreadCount:      0,
        lastSynced:       0,
        priceAlerts:      [],
        activeChain:      'polygon' as ChainId,
        btcAddress:       null,

        // ── Auth ──────────────────────────────────────────
        setUser: (user) => set({ user, isInitialized: true }),
        lock:    () => set({ isLocked: true }),
        unlock:  () => set({ isLocked: false }),
        logout:  () => set({
          user: null,
          isInitialized: false,
          isLocked: true,
          balances: emptyBalances(),
          prices: {} as Record<AssetSymbol, number>,
          priceHistory: {} as Record<AssetSymbol, PricePoint[]>,
          fiatRates: emptyFiatRates(),
          transactions: [],
          bankAccounts: [],
          stakingPositions: [],
          notifications: [],
          unreadCount: 0,
          lastSynced: 0,
          btcAddress: null,
        }),

        // ── Balances / prices (projection only) ──────────
        setBalances: (balances) => set({ balances, lastSynced: Date.now() }),
        setBalance:  (symbol, balance) =>
          set(s => ({ balances: { ...s.balances, [symbol]: balance } })),

        setPrices: (prices) =>
          set(s => ({
            prices,
            balances: Object.fromEntries(
              ASSET_SYMBOLS.map(sym => [sym, {
                ...s.balances[sym],
                price: prices[sym] ?? s.balances[sym].price,
                balanceUSD: parseFloat(s.balances[sym].balance) * (prices[sym] ?? 0),
              }])
            ) as Record<AssetSymbol, AssetBalance>,
          })),

        setPriceHistory: (symbol, history) =>
          set(s => ({ priceHistory: { ...s.priceHistory, [symbol]: history } })),

        // ── Fiat display rates ────────────────────────────
        setFiatRates: (rates) => set({ fiatRates: rates }),
        setCurrency:  (currency) => set({ currency }),

        // ── Transaction projection — never persisted ─────
        addTransaction: (tx) =>
          set(s => ({ transactions: [tx, ...s.transactions].slice(0, 200) })),

        updateTransaction: (id, updates) =>
          set(s => ({
            transactions: s.transactions.map(tx =>
              tx.id === id ? { ...tx, ...updates } : tx
            ),
          })),

        setTransactions: (transactions) => set({ transactions }),

        // ── Bank-account projection — never persisted ────
        setBankAccounts: (bankAccounts) => set({ bankAccounts }),
        addBankAccount:  (account) =>
          set(s => ({ bankAccounts: [...s.bankAccounts, account] })),

        setStakingPositions: (stakingPositions) => set({ stakingPositions }),

        // ── Notifications ─────────────────────────────────
        addNotification: (n) =>
          set(s => ({
            notifications: [n, ...s.notifications].slice(0, 50),
            unreadCount: s.unreadCount + 1,
          })),
        markAllRead: () =>
          set(s => ({
            notifications: s.notifications.map(n => ({ ...n, read: true })),
            unreadCount: 0,
          })),

        setActiveChain: (chain) => set({ activeChain: chain }),
        setBtcAddress:  (addr)  => set({ btcAddress: addr }),

        // ── Price Alerts ───────────────────────────────────
        addPriceAlert: (alert) =>
          set(s => ({
            priceAlerts: [...s.priceAlerts, {
              ...alert,
              id: `pa_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              createdAt: Date.now(),
              triggered: false,
            }],
          })),

        removePriceAlert: (id) =>
          set(s => ({ priceAlerts: s.priceAlerts.filter(a => a.id !== id) })),

        togglePriceAlert: (id) =>
          set(s => ({
            priceAlerts: s.priceAlerts.map(a =>
              a.id === id ? { ...a, active: !a.active } : a
            ),
          })),

        checkPriceAlerts: (prices) =>
          set(s => {
            const triggered: typeof s.notifications = []
            const updated = s.priceAlerts.map(alert => {
              if (!alert.active || alert.triggered) return alert
              const price = prices[alert.asset]
              if (price === undefined) return alert
              const hit =
                (alert.condition === 'above' && price >= alert.targetPrice) ||
                (alert.condition === 'below' && price <= alert.targetPrice)
              if (hit) {
                triggered.push({
                  // The alert id keeps ids unique when several alerts fire in the same millisecond.
                  id: `notif_${Date.now()}_${alert.id}`,
                  type: 'price_alert',
                  title: `⚠️ Alerta de precio: ${alert.asset}`,
                  body: `${alert.asset} ${alert.condition === 'above' ? 'superó' : 'bajó de'} $${alert.targetPrice.toLocaleString()} USD`,
                  timestamp: Date.now(),
                  read: false,
                })
                return { ...alert, triggered: true }
              }
              return alert
            })
            return {
              priceAlerts: updated,
              notifications: [...triggered, ...s.notifications].slice(0, 50),
              unreadCount: s.unreadCount + triggered.length,
            }
          }),

        totalUSD: () => {
          const { balances } = get()
          return Object.values(balances).reduce((sum, asset) => sum + asset.balanceUSD, 0)
        },
        totalFiat: () => {
          const { currency, fiatRates } = get()
          const usd = get().totalUSD()
          if (currency === 'USD') return usd
          const rate = fiatRates[currency]?.rate ?? 0
          return Number.isFinite(rate) && rate > 0 ? usd * rate : 0
        },
      }),
      {
        name: 'ctg-wallet-store',
        version: 2,
        // Persist only device preferences that cannot become financial truth.
        partialize: (state) => ({
          currency: state.currency,
          priceAlerts: state.priceAlerts,
          activeChain: state.activeChain,
        }),
        // Zustand skips custom merge for version-mismatched records unless a
        // migration is supplied. Preserve only the explicit preference allowlist
        // when upgrading legacy records; every financial/identity field is dropped.
        migrate: (persistedState) => sanitizePersistedPreferences(persistedState),
        // Sanitize current-version storage too because localStorage is untrusted.
        merge: (persistedState, currentState) => {
          const persisted = sanitizePersistedPreferences(persistedState)
          return {
            ...currentState,
            ...persisted,
          }
        },
      }
    )
  )
)

// ── SELECTORS ─────────────────────────────────────────────
export const selectUser         = (s: WalletStore) => s.user
export const selectBalances     = (s: WalletStore) => s.balances
export const selectPrices       = (s: WalletStore) => s.prices
export const selectTransactions = (s: WalletStore) => s.transactions
export const selectIsLocked     = (s: WalletStore) => s.isLocked
export const selectCurrency     = (s: WalletStore) => s.currency
export const selectFiatRates    = (s: WalletStore) => s.fiatRates
export const selectTotalFiat    = (s: WalletStore) => s.totalFiat()
