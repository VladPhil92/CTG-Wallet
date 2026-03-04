/**
 * Global Wallet Store — Zustand
 * Single source of truth for all wallet state.
 * Persists to localStorage with selective hydration.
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

// ── STORE SHAPE ────────────────────────────────────────────
interface WalletStore extends WalletState {
  // Auth
  isLocked:        boolean
  isInitialized:   boolean
  stakingPositions: StakingPosition[]
  notifications:   Notification[]
  unreadCount:     number

  // Actions — Auth
  setUser:       (user: WalletUser | null) => void
  lock:          () => void
  unlock:        () => void
  logout:        () => void  // Clear all state on sign out

  // Actions — Balances
  setBalances:   (balances: Record<AssetSymbol, AssetBalance>) => void
  setBalance:    (symbol: AssetSymbol, balance: AssetBalance) => void

  // Actions — Prices
  setPrices:     (prices: Record<AssetSymbol, number>) => void
  setPriceHistory: (symbol: AssetSymbol, history: PricePoint[]) => void

  // Actions — Fiat
  setFiatRates:  (rates: Record<FiatCurrency, FiatRate>) => void
  setCurrency:   (currency: FiatCurrency) => void

  // Actions — Transactions
  addTransaction:    (tx: Transaction) => void
  updateTransaction: (id: string, updates: Partial<Transaction>) => void
  setTransactions:   (txs: Transaction[]) => void

  // Actions — Banks
  setBankAccounts: (accounts: BankAccount[]) => void
  addBankAccount:  (account: BankAccount) => void

  // Actions — Staking
  setStakingPositions: (positions: StakingPosition[]) => void

  // Actions — Notifications
  addNotification:   (n: Notification) => void
  markAllRead:       () => void

  // Actions — Price Alerts
  priceAlerts:       PriceAlert[]
  addPriceAlert:     (alert: Omit<PriceAlert, 'id' | 'createdAt' | 'triggered'>) => void
  removePriceAlert:  (id: string) => void
  togglePriceAlert:  (id: string) => void
  checkPriceAlerts:  (prices: Record<string, number>) => void

  // Phase 3 — Multi-chain
  activeChain:    ChainId
  btcAddress:     string | null
  setActiveChain: (chain: ChainId) => void
  setBtcAddress:  (addr: string | null) => void

  // Computed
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

// ── STORE ──────────────────────────────────────────────────
export const useWalletStore = create<WalletStore>()(
  subscribeWithSelector(
    persist(
      (set, get) => ({
        // Initial state
        user:             null,
        balances:         emptyBalances(),
        prices:           {} as Record<AssetSymbol, number>,
        priceHistory:     {} as Record<AssetSymbol, PricePoint[]>,
        fiatRates:        {
          COP: { currency: 'COP', rate: 4180,  updatedAt: 0 },
          USD: { currency: 'USD', rate: 1,      updatedAt: 0 },
          EUR: { currency: 'EUR', rate: 0.924,  updatedAt: 0 },
          MXN: { currency: 'MXN', rate: 17.2,   updatedAt: 0 },
        } as Record<FiatCurrency, FiatRate>,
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
        // Phase 3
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
          transactions: [],
          bankAccounts: [],
          stakingPositions: [],
          notifications: [],
          unreadCount: 0,
          lastSynced: 0,
        }),

        // ── Balances ──────────────────────────────────────
        setBalances: (balances) => set({ balances, lastSynced: Date.now() }),
        setBalance:  (symbol, balance) =>
          set(s => ({ balances: { ...s.balances, [symbol]: balance } })),

        // ── Prices ────────────────────────────────────────
        setPrices: (prices) =>
          set(s => ({
            prices,
            balances: Object.fromEntries(
              ASSET_SYMBOLS.map(sym => [sym, {
                ...s.balances[sym],
                price:      prices[sym] ?? s.balances[sym].price,
                balanceUSD: parseFloat(s.balances[sym].balance) * (prices[sym] ?? 0),
              }])
            ) as Record<AssetSymbol, AssetBalance>,
          })),

        setPriceHistory: (symbol, history) =>
          set(s => ({ priceHistory: { ...s.priceHistory, [symbol]: history } })),

        // ── Fiat ──────────────────────────────────────────
        setFiatRates: (rates) => set({ fiatRates: rates }),
        setCurrency:  (currency) => set({ currency }),

        // ── Transactions ──────────────────────────────────
        addTransaction: (tx) =>
          set(s => ({ transactions: [tx, ...s.transactions].slice(0, 200) })),

        updateTransaction: (id, updates) =>
          set(s => ({
            transactions: s.transactions.map(tx =>
              tx.id === id ? { ...tx, ...updates } : tx
            ),
          })),

        setTransactions: (transactions) => set({ transactions }),

        // ── Banks ─────────────────────────────────────────
        setBankAccounts: (bankAccounts) => set({ bankAccounts }),
        addBankAccount:  (account) =>
          set(s => ({ bankAccounts: [...s.bankAccounts, account] })),

        // ── Staking ───────────────────────────────────────
        setStakingPositions: (stakingPositions) => set({ stakingPositions }),

        // ── Notifications ─────────────────────────────────
        addNotification: (n) =>
          set(s => ({
            notifications: [n, ...s.notifications].slice(0, 50),
            unreadCount:   s.unreadCount + 1,
          })),
        markAllRead: () =>
          set(s => ({
            notifications: s.notifications.map(n => ({ ...n, read: true })),
            unreadCount:   0,
          })),

        // ── Phase 3: Multi-chain ────────────────────────────────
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
                  id:        `notif_${Date.now()}`,
                  type:      'price_alert',
                  title:     `⚠️ Alerta de precio: ${alert.asset}`,
                  body:      `${alert.asset} ${alert.condition === 'above' ? 'superó' : 'bajó de'} $${alert.targetPrice.toLocaleString()} USD`,
                  timestamp: Date.now(),
                  read:      false,
                })
                return { ...alert, triggered: true }
              }
              return alert
            })
            return {
              priceAlerts:   updated,
              notifications: [...triggered, ...s.notifications].slice(0, 50),
              unreadCount:   s.unreadCount + triggered.length,
            }
          }),

        // ── Computed
        totalUSD: () => {
          const { balances } = get()
          return Object.values(balances).reduce((sum, a) => sum + a.balanceUSD, 0)
        },
        totalFiat: () => {
          const { currency, fiatRates } = get()
          const usd  = get().totalUSD()
          const rate = fiatRates[currency]?.rate ?? 1
          return usd * rate
        },
      }),
      {
        name: 'ctg-wallet-store',
        // Only persist non-sensitive, non-real-time data
        partialize: (state) => ({
          user:          state.user,
          currency:      state.currency,
          bankAccounts:  state.bankAccounts,
          transactions:  state.transactions,
          isInitialized: state.isInitialized,
          priceAlerts:   state.priceAlerts,
          // Phase 3
          activeChain:   state.activeChain,
          btcAddress:    state.btcAddress,
        }),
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
