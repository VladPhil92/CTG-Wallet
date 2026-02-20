/**
 * Custom Hooks
 * Encapsulate all data-fetching and side effects.
 * Components stay clean — they only call hooks.
 */

import { useEffect, useCallback, useRef } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useWalletStore } from '@/store/walletStore'
import { fetchPrices, fetchPriceHistory } from '@/services/priceService'
import { fetchAllBalances, waitForTransaction } from '@/services/blockchainService'
import { fetchFiatRates, calculateOffRampQuote, fetchBankAccounts } from '@/services/offRampService'
import { getSwapQuote } from '@/services/swapService'
import { verifyPin, startAutoLock, hasPin } from '@/services/securityService'
import type { AssetSymbol, FiatCurrency, OffRampQuote, SwapQuote, Transaction } from '@/types'
import { ASSET_SYMBOLS } from '@/constants'
import toast from 'react-hot-toast'

// ── PRICE POLLING ──────────────────────────────────────────
// Refetches every 30s — respects CoinGecko free tier limits
export function usePrices() {
  const setPrices = useWalletStore(s => s.setPrices)

  return useQuery({
    queryKey: ['prices'],
    queryFn: async () => {
      const prices = await fetchPrices()
      setPrices(prices)
      return prices
    },
    refetchInterval:           30_000,
    staleTime:                 20_000,
    retry:                     2,
    refetchIntervalInBackground: false,
  })
}

// ── PRICE HISTORY ──────────────────────────────────────────
export function usePriceHistory(symbol: AssetSymbol, days: 7 | 30 | 90 | 180 | 365 = 30) {
  const setPriceHistory = useWalletStore(s => s.setPriceHistory)

  return useQuery({
    queryKey: ['priceHistory', symbol, days],
    queryFn: async () => {
      const history = await fetchPriceHistory(symbol, days)
      setPriceHistory(symbol, history)
      return history
    },
    staleTime: 5 * 60_000, // 5 min — history doesn't change fast
    retry: 1,
  })
}

// ── FIAT RATES ─────────────────────────────────────────────
export function useFiatRates() {
  const setFiatRates = useWalletStore(s => s.setFiatRates)

  return useQuery({
    queryKey: ['fiatRates'],
    queryFn: async () => {
      const rates = await fetchFiatRates()
      const now   = Date.now()
      setFiatRates({
        COP: { currency: 'COP', rate: rates.COP, updatedAt: now },
        USD: { currency: 'USD', rate: 1,          updatedAt: now },
        EUR: { currency: 'EUR', rate: rates.EUR,  updatedAt: now },
        MXN: { currency: 'MXN', rate: rates.MXN,  updatedAt: now },
      })
      return rates
    },
    refetchInterval: 60 * 60_000, // every hour
    staleTime:       55 * 60_000,
  })
}

// ── BALANCE SYNC ───────────────────────────────────────────
export function useBalanceSync() {
  const user      = useWalletStore(s => s.user)
  const prices    = useWalletStore(s => s.prices)
  const setBalances = useWalletStore(s => s.setBalances)

  return useQuery({
    queryKey: ['balances', user?.address],
    queryFn: async () => {
      if (!user?.address) return null
      const rawBalances = await fetchAllBalances(user.address)
      const enriched = Object.fromEntries(
        ASSET_SYMBOLS.map(sym => [sym, {
          symbol:       sym,
          balance:      rawBalances[sym] ?? '0',
          price:        prices[sym] ?? 0,
          balanceUSD:   parseFloat(rawBalances[sym] ?? '0') * (prices[sym] ?? 0),
          priceChange24h: 0,
        }])
      )
      setBalances(enriched as Parameters<typeof setBalances>[0])
      return enriched
    },
    enabled:          !!user?.address,
    refetchInterval:  15_000,
    staleTime:        10_000,
  })
}

// ── BANK ACCOUNTS ──────────────────────────────────────────
export function useBankAccounts() {
  const user          = useWalletStore(s => s.user)
  const setBankAccounts = useWalletStore(s => s.setBankAccounts)

  return useQuery({
    queryKey: ['bankAccounts', user?.id],
    queryFn: async () => {
      if (!user?.id) return []
      const accounts = await fetchBankAccounts(user.id)
      setBankAccounts(accounts)
      return accounts
    },
    enabled:  !!user?.id,
    staleTime: 5 * 60_000,
  })
}

// ── SWAP QUOTE ─────────────────────────────────────────────
export function useSwapQuote(
  fromSym:  AssetSymbol,
  toSym:    AssetSymbol,
  amount:   string,
  slippage: number = 0.5
) {
  const enabled = Boolean(amount && parseFloat(amount) > 0 && fromSym !== toSym)

  return useQuery({
    queryKey: ['swapQuote', fromSym, toSym, amount, slippage],
    queryFn:  () => getSwapQuote(fromSym, toSym, amount, slippage),
    enabled,
    staleTime:       25_000,
    refetchInterval: 20_000, // quotes expire ~30s on 0x
    retry:           1,
  })
}

// ── OFF-RAMP QUOTE ─────────────────────────────────────────
export function useOffRampQuote(
  asset:        AssetSymbol,
  amount:       string,
  fiatCurrency: FiatCurrency
): OffRampQuote | null {
  const prices   = useWalletStore(s => s.prices)
  const fiatRates = useWalletStore(s => s.fiatRates)

  if (!amount || parseFloat(amount) <= 0) return null

  const priceUSD = prices[asset] ?? 0
  const rate     = fiatRates[fiatCurrency]?.rate ?? 1

  return calculateOffRampQuote(asset, amount, fiatCurrency, priceUSD, rate)
}

// ── SEND TRANSACTION ───────────────────────────────────────
export function useSendTransaction() {
  const addTx    = useWalletStore(s => s.addTransaction)
  const updateTx = useWalletStore(s => s.updateTransaction)
  const user     = useWalletStore(s => s.user)
  const qc       = useQueryClient()

  return useMutation({
    mutationFn: async ({
      symbol, to, amount, signer
    }: { symbol: AssetSymbol; to: string; amount: string; signer: import('ethers').Signer }) => {
      const { sendToken } = await import('@/services/blockchainService')
      const hash = await sendToken(signer, symbol, to, amount)
      return hash
    },
    onMutate: ({ symbol, to, amount }) => {
      // Optimistic update — add as pending immediately
      const pendingTx: Transaction = {
        id:        `pending-${Date.now()}`,
        type:      'send',
        status:    'pending',
        hash:      '',
        asset:     symbol,
        amount,
        amountUSD: 0,
        to,
        fee:       '0',
        feeUSD:    0,
        timestamp: Date.now(),
      }
      addTx(pendingTx)
      return { pendingId: pendingTx.id }
    },
    onSuccess: async (hash, _, context) => {
      updateTx(context!.pendingId, { hash, status: 'pending' })
      toast.loading('Confirmando en blockchain...', { id: hash })
      // Wait for confirmation in background
      waitForTransaction(hash).then(status => {
        updateTx(context!.pendingId, { status })
        toast.dismiss(hash)
        if (status === 'confirmed') {
          toast.success('Transacción confirmada ✓')
          qc.invalidateQueries({ queryKey: ['balances', user?.address] })
        } else {
          toast.error('Transacción fallida en la red')
        }
      })
    },
    onError: (error: Error, _, context) => {
      if (context?.pendingId) updateTx(context.pendingId, { status: 'failed' })
      toast.error(error.message ?? 'Error al enviar transacción')
    },
  })
}

// ── PIN AUTH ───────────────────────────────────────────────
export function usePinAuth() {
  const unlock = useWalletStore(s => s.unlock)
  const lock   = useWalletStore(s => s.lock)

  const authenticate = useCallback(async (pin: string): Promise<boolean> => {
    const valid = await verifyPin(pin)
    if (valid) {
      unlock()
      return true
    }
    return false
  }, [unlock])

  return { authenticate, lock, hasPin }
}

// ── AUTO-LOCK ──────────────────────────────────────────────
export function useAutoLock() {
  const lock        = useWalletStore(s => s.lock)
  const isLocked    = useWalletStore(s => s.isLocked)

  useEffect(() => {
    if (!isLocked) {
      startAutoLock(lock)
    }
  }, [isLocked, lock])
}

// ── TOTAL VALUE FORMATTING ─────────────────────────────────
export function useTotalValue() {
  const totalFiat  = useWalletStore(s => s.totalFiat())
  const totalUSD   = useWalletStore(s => s.totalUSD())
  const currency   = useWalletStore(s => s.currency)
  const fiatRates  = useWalletStore(s => s.fiatRates)

  const fmt = useCallback((amount: number, code: FiatCurrency) => {
    const cur = { COP:'es-CO', USD:'en-US', EUR:'de-DE', MXN:'es-MX' }[code]
    const sym = { COP:'$', USD:'$', EUR:'€', MXN:'$' }[code]
    return `${sym}${Math.round(amount).toLocaleString(cur)}`
  }, [])

  return { totalFiat, totalUSD, currency, fiatRates, fmt }
}

// ── POLLING ORCHESTRATOR ───────────────────────────────────
// Single hook to bootstrap all background data fetching
export function useWalletDataSync() {
  usePrices()
  useFiatRates()
  useBalanceSync()
  useAutoLock()
}
