/**
 * Custom Hooks
 * Encapsulate all data-fetching and side effects.
 * Components stay clean — they only call hooks.
 */

import { useEffect, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useWalletStore } from '@/store/walletStore'
import { fetchPrices, fetchPriceHistory } from '@/services/priceService'
import { fetchAllBalances, waitForTransaction, sendToken, fetchEvmBalance } from '@/services/blockchainService'
import { fetchBtcBalance } from '@/services/bitcoinService'
import { fetchFiatRates, calculateOffRampQuote, fetchBankAccounts } from '@/services/offRampService'
import { getSwapQuote } from '@/services/swapService'
import { verifyPin, startAutoLock, hasPin } from '@/services/securityService'
import type { AssetSymbol, FiatCurrency, OffRampQuote, Transaction } from '@/types'
import { CHAIN_ASSETS } from '@/constants'
import toast from 'react-hot-toast'

// ── PRICE POLLING ──────────────────────────────────────────
// Refetches every 30s — respects CoinGecko free tier limits
export function usePrices() {
  const setPrices        = useWalletStore(s => s.setPrices)
  const checkPriceAlerts = useWalletStore(s => s.checkPriceAlerts)

  return useQuery({
    queryKey: ['prices'],
    queryFn: async () => {
      const prices = await fetchPrices()
      setPrices(prices)
      checkPriceAlerts(prices) // ← dispara notificaciones si hay alertas activas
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

// ── BALANCE SYNC (Polygon) ─────────────────────────────────────────
export function useBalanceSync() {
  const user       = useWalletStore(s => s.user)
  const prices     = useWalletStore(s => s.prices)
  const setBalance = useWalletStore(s => s.setBalance)

  return useQuery({
    queryKey: ['balances', user?.address],
    queryFn: async () => {
      if (!user?.address) return null
      const rawBalances = await fetchAllBalances(user.address)
      // Only update Polygon assets — ETH/BNB/BTC handled by their own sync hooks.
      // An asset whose read failed is absent: keep its last known balance instead
      // of overwriting it with a zero that looks real.
      CHAIN_ASSETS.polygon.forEach(sym => {
        const balance = rawBalances[sym]
        if (balance === undefined) return
        setBalance(sym, {
          symbol:         sym,
          balance,
          price:          prices[sym] ?? 0,
          balanceUSD:     parseFloat(balance) * (prices[sym] ?? 0),
          priceChange24h: 0,
        })
      })
      return rawBalances
    },
    enabled:         !!user?.address,
    refetchInterval: 15_000,
    staleTime:       10_000,
  })
}

// ── EVM CHAIN SYNC (Ethereum / BSC) ───────────────────────────────
/** Phase 3: syncs native ETH or BNB balance when user switches to those chains */
export function useEvmChainSync() {
  const user        = useWalletStore(s => s.user)
  const prices      = useWalletStore(s => s.prices)
  const activeChain = useWalletStore(s => s.activeChain)
  const setBalance  = useWalletStore(s => s.setBalance)

  const isEvm = activeChain === 'ethereum' || activeChain === 'bnb'
  const symbol: AssetSymbol = activeChain === 'ethereum' ? 'ETH' : 'BNB'

  return useQuery({
    queryKey: ['evmChainBalance', user?.address, activeChain],
    queryFn: async () => {
      if (!user?.address || !isEvm) return null
      const balance = await fetchEvmBalance(user.address, activeChain as 'ethereum' | 'bnb')
      setBalance(symbol, {
        symbol,
        balance,
        price:          prices[symbol] ?? 0,
        balanceUSD:     parseFloat(balance) * (prices[symbol] ?? 0),
        priceChange24h: 0,
      })
      return { symbol, balance }
    },
    enabled:         !!user?.address && isEvm,
    refetchInterval: 20_000,
    staleTime:       15_000,
  })
}

// ── BITCOIN SYNC ─────────────────────────────────────────────────
/** Phase 3: syncs BTC balance via Blockstream API when a watch address is set */
export function useBtcSync() {
  const btcAddress = useWalletStore(s => s.btcAddress)
  const prices     = useWalletStore(s => s.prices)
  const setBalance = useWalletStore(s => s.setBalance)

  return useQuery({
    queryKey: ['btcBalance', btcAddress],
    queryFn: async () => {
      if (!btcAddress) return null
      const balance = await fetchBtcBalance(btcAddress)
      setBalance('BTC', {
        symbol:         'BTC',
        balance,
        price:          prices['BTC'] ?? 0,
        balanceUSD:     parseFloat(balance) * (prices['BTC'] ?? 0),
        priceChange24h: 0,
      })
      return { symbol: 'BTC', balance }
    },
    enabled:         !!btcAddress,
    refetchInterval: 30_000,
    staleTime:       25_000,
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

// ═══════════════════════════════════════════════════════════════════
//                CTG ECOSYSTEM HOOKS
// ═══════════════════════════════════════════════════════════════════

import {
  getMemberProfile,
  getUserStakingInfo,
  getTotalPendingRewards,
  getUserTravelBenefits,
  getAllActivePools,
  getAllTierConfigs,
  getStakingGlobalStats,
  getUserBookings,
  getEcosystemOverview,
  getTokenVersion,
  isTokenPaused,
} from '@/services/ctgEcosystemService'

// ── REWARDS PROFILE ────────────────────────────────────────
export function useRewardsProfile() {
  const user = useWalletStore(s => s.user)

  return useQuery({
    queryKey: ['ctg-rewards-profile', user?.address],
    queryFn:  () => getMemberProfile(user!.address),
    enabled:  !!user?.address,
    staleTime: 60_000,      // 1 min
    retry:     1,
  })
}

// ── STAKING INFO ───────────────────────────────────────────
export function useStakingInfo() {
  const user = useWalletStore(s => s.user)

  return useQuery({
    queryKey: ['ctg-staking-info', user?.address],
    queryFn: async () => {
      const [info, pendingRewards, benefits] = await Promise.all([
        getUserStakingInfo(user!.address),
        getTotalPendingRewards(user!.address),
        getUserTravelBenefits(user!.address),
      ])
      return { ...info, pendingRewards, benefits }
    },
    enabled:         !!user?.address,
    staleTime:       30_000,
    refetchInterval: 60_000, // rewards accrue over time
    retry:           1,
  })
}

// ── STAKING POOLS ──────────────────────────────────────────
export function useStakingPools() {
  return useQuery({
    queryKey: ['ctg-staking-pools'],
    queryFn:  getAllActivePools,
    staleTime: 5 * 60_000,  // pools don't change often
    retry:     1,
  })
}

// ── STAKING GLOBAL STATS ───────────────────────────────────
export function useStakingStats() {
  return useQuery({
    queryKey: ['ctg-staking-stats'],
    queryFn:  getStakingGlobalStats,
    staleTime: 60_000,
    retry:     1,
  })
}

// ── TIER CONFIGS ───────────────────────────────────────────
export function useTierConfigs() {
  return useQuery({
    queryKey: ['ctg-tier-configs'],
    queryFn:  getAllTierConfigs,
    staleTime: 10 * 60_000, // static config, rarely changes
    retry:     1,
  })
}

// ── USER BOOKINGS ──────────────────────────────────────────
export function useUserBookings() {
  const user = useWalletStore(s => s.user)

  return useQuery({
    queryKey: ['ctg-bookings', user?.address],
    queryFn:  () => getUserBookings(user!.address),
    enabled:  !!user?.address,
    staleTime: 2 * 60_000,
    retry:     1,
  })
}

// ── ECOSYSTEM OVERVIEW (dashboard) ─────────────────────────
export function useEcosystemOverview() {
  const user = useWalletStore(s => s.user)

  return useQuery({
    queryKey: ['ctg-ecosystem-overview', user?.address],
    queryFn:  () => getEcosystemOverview(user!.address),
    enabled:  !!user?.address,
    staleTime: 30_000,
    retry:     1,
  })
}

// ── TOKEN STATUS ───────────────────────────────────────────
export function useTokenStatus() {
  return useQuery({
    queryKey: ['ctg-token-status'],
    queryFn: async () => {
      const [version, paused] = await Promise.all([
        getTokenVersion(),
        isTokenPaused(),
      ])
      return { version, paused }
    },
    staleTime: 5 * 60_000,
    retry:     1,
  })
}

// ── POLLING ORCHESTRATOR ─────────────────────────────────────────────
// Single hook to bootstrap all background data fetching
export function useWalletDataSync() {
  usePrices()
  useFiatRates()
  useBalanceSync()     // Polygon assets
  useEvmChainSync()    // Phase 3: ETH / BNB when active
  useBtcSync()         // Phase 3: BTC when watch address is set
  useAutoLock()
}
