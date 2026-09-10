/**
 * Legacy fiat/off-ramp compatibility service.
 *
 * CTG One does not currently publish a canonical bank-withdrawal/off-ramp
 * capability. This module therefore remains fail-closed: it may fetch public,
 * browser-safe fiat display rates, but it never fabricates withdrawal quotes,
 * bank accounts or provider checkout URLs. Provider credentials and settlement
 * operations belong behind versioned CTG One server boundaries.
 */

import axios from 'axios'
import type { AssetSymbol, FiatCurrency, OffRampQuote, BankAccount } from '@/types'

const UNAVAILABLE_FIAT_RATES: Record<FiatCurrency, number> = {
  COP: 0,
  USD: 1,
  EUR: 0,
  MXN: 0,
}

function positiveRate(value: unknown): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

// ── PUBLIC DISPLAY RATES ───────────────────────────────────
// These values are presentation estimates only and are never settlement truth.
export async function fetchFiatRates(): Promise<Record<FiatCurrency, number>> {
  const url = import.meta.env.VITE_EXCHANGE_RATE_API_URL
  if (!url) return { ...UNAVAILABLE_FIAT_RATES }

  try {
    const { data } = await axios.get(url, { timeout: 8_000 })
    const rates = data?.conversion_rates
    if (!rates || typeof rates !== 'object') return { ...UNAVAILABLE_FIAT_RATES }

    return {
      COP: positiveRate(rates.COP),
      USD: 1,
      EUR: positiveRate(rates.EUR),
      MXN: positiveRate(rates.MXN),
    }
  } catch {
    return { ...UNAVAILABLE_FIAT_RATES }
  }
}

// ── OFF-RAMP EXECUTION BOUNDARY ────────────────────────────
/**
 * Deprecated compatibility export.
 *
 * A client-generated quote would falsely imply executable financial authority.
 * Keep this function unavailable until CTG One publishes a versioned provider
 * quote/intent contract with independent execution evidence and reconciliation.
 */
export function calculateOffRampQuote(
  _asset: AssetSymbol,
  _assetAmount: string,
  _fiatCurrency: FiatCurrency,
  _assetPriceUSD: number,
  _fiatRate: number,
): OffRampQuote {
  throw new Error('LEGACY_OFFRAMP_QUOTE_DISABLED_PENDING_CANONICAL_INTENT')
}

/**
 * Deprecated compatibility export. The client must never compose a provider URL
 * containing settlement credentials. A future handoff URL must be issued by the
 * authenticated CTG One server after capability and KYC checks.
 */
export function buildTransakOffRampUrl(_params: {
  walletAddress: string
  cryptoCurrency: AssetSymbol
  fiatCurrency: FiatCurrency
  cryptoAmount: string
  network: 'polygon'
  email?: string
}): string {
  throw new Error('LEGACY_PROVIDER_OFFRAMP_DISABLED_PENDING_CANONICAL_HANDOFF')
}

// ── BANK ACCOUNT COMPATIBILITY ─────────────────────────────
/**
 * Bank accounts are not sourced from local/mock data. Until CTG One publishes a
 * reviewed canonical read model, return no accounts instead of inventing them.
 */
export async function fetchBankAccounts(_userId: string): Promise<BankAccount[]> {
  return []
}

/**
 * Bank-account mutation is unavailable until a canonical authenticated CTG One
 * endpoint with verification and audit semantics exists.
 */
export async function addBankAccount(
  _userId: string,
  _account: Omit<BankAccount, 'id' | 'isVerified'>,
): Promise<BankAccount> {
  throw new Error('CANONICAL_BANK_ACCOUNT_MUTATION_UNAVAILABLE')
}
