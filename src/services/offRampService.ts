/**
 * Off-Ramp Service — Transak Integration
 * Transak supports PSE (Colombia), bank transfers, and 100+ countries.
 * Docs: https://docs.transak.com
 *
 * For Colombia specifically:
 *   - PSE (Pagos Seguros en Línea) — instant bank debit
 *   - Bancolombia, Davivienda, BBVA, Nequi
 *   - Currencies: COP, USD
 */

import axios from 'axios'
import type { AssetSymbol, FiatCurrency, OffRampQuote, BankAccount } from '@/types'
import { ASSETS, FEES } from '@/constants'

const TRANSAK_URL = import.meta.env.VITE_TRANSAK_URL    ?? 'https://staging-global.transak.com'
const TRANSAK_KEY = import.meta.env.VITE_TRANSAK_API_KEY ?? ''

// ── FIAT RATES ─────────────────────────────────────────────
// ExchangeRate-API — free tier, updates daily
export async function fetchFiatRates(): Promise<Record<FiatCurrency, number>> {
  try {
    const url = import.meta.env.VITE_EXCHANGE_RATE_API_URL
    if (!url) throw new Error('No exchange rate API configured')
    const { data } = await axios.get(url, { timeout: 8000 })
    return {
      COP: data.conversion_rates.COP ?? 4180,
      USD: 1,
      EUR: data.conversion_rates.EUR ?? 0.924,
      MXN: data.conversion_rates.MXN ?? 17.2,
    }
  } catch {
    // Fallback rates — refresh daily in production via cron
    return { COP: 4180, USD: 1, EUR: 0.924, MXN: 17.2 }
  }
}

// ── QUOTE CALCULATION ──────────────────────────────────────
export function calculateOffRampQuote(
  asset:        AssetSymbol,
  assetAmount:  string,
  fiatCurrency: FiatCurrency,
  assetPriceUSD: number,
  fiatRate:     number,
): OffRampQuote {
  const amount     = parseFloat(assetAmount)
  const usdValue   = amount * assetPriceUSD
  const gross      = usdValue * fiatRate
  const platformFee = usdValue * FEES.offRamp
  const networkFee  = FEES.offRampFlat
  const partnerFee  = usdValue * 0.002       // Transak ~0.2%
  const totalFee    = (platformFee + networkFee + partnerFee) * fiatRate
  const net         = Math.max(0, gross - totalFee)

  return {
    asset,
    assetAmount,
    fiatCurrency,
    fiatAmount:   Math.round(net),
    exchangeRate: assetPriceUSD * fiatRate,
    fee:          Math.round(totalFee),
    feeBreakdown: {
      platformFee: Math.round(platformFee * fiatRate),
      networkFee:  Math.round(networkFee  * fiatRate),
      partnerFee:  Math.round(partnerFee  * fiatRate),
    },
    estimatedArrival: fiatCurrency === 'COP' ? '1–2 días hábiles (PSE)' : '1–3 días hábiles',
    provider:    'Transak',
    quoteId:     `Q-${Date.now()}-${Math.random().toString(36).slice(2,8).toUpperCase()}`,
    expiresAt:   Date.now() + 120_000, // 2 min
  }
}

// ── TRANSAK WIDGET URL ─────────────────────────────────────
// Opens Transak's KYC-compliant payment flow in a WebView / iframe
export function buildTransakOffRampUrl(params: {
  walletAddress:  string
  cryptoCurrency: AssetSymbol
  fiatCurrency:   FiatCurrency
  cryptoAmount:   string
  network:        'polygon'
  email?:         string
}): string {
  const query = new URLSearchParams({
    apiKey:         TRANSAK_KEY,
    defaultCryptoCurrency: params.cryptoCurrency,
    walletAddress:  params.walletAddress,
    fiatCurrency:   params.fiatCurrency,
    cryptoAmount:   params.cryptoAmount,
    network:        params.network,
    productsAvailed: 'SELL',
    ...(params.email ? { email: params.email } : {}),
  })
  return `${TRANSAK_URL}?${query.toString()}`
}

// ── BANK ACCOUNT MANAGEMENT ────────────────────────────────
// In production these are stored in your backend, not client-side
export async function fetchBankAccounts(userId: string): Promise<BankAccount[]> {
  const API = import.meta.env.VITE_API_BASE_URL
  if (!API) return MOCK_BANKS
  try {
    const { data } = await axios.get(`${API}/users/${userId}/bank-accounts`, {
      headers: { 'x-api-key': import.meta.env.VITE_API_KEY },
    })
    return data.data
  } catch {
    return MOCK_BANKS
  }
}

export async function addBankAccount(
  userId:  string,
  account: Omit<BankAccount, 'id' | 'isVerified'>
): Promise<BankAccount> {
  const API = import.meta.env.VITE_API_BASE_URL
  if (!API) throw new Error('Backend not configured')
  const { data } = await axios.post(
    `${API}/users/${userId}/bank-accounts`,
    account,
    { headers: { 'x-api-key': import.meta.env.VITE_API_KEY } }
  )
  return data.data
}

// ── MOCK DATA (dev only) ───────────────────────────────────
const MOCK_BANKS: BankAccount[] = [
  { id:'b1', name:'Bancolombia', last4:'4521', accountType:'savings',  currency:'COP', isVerified:true,  isDefault:true  },
  { id:'b2', name:'Davivienda',  last4:'8834', accountType:'checking', currency:'COP', isVerified:false, isDefault:false },
  { id:'b3', name:'Wise USD',    last4:'2291', accountType:'digital',  currency:'USD', isVerified:true,  isDefault:false },
]
