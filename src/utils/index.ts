import { POLYGON_ADDRESS_REGEX, USERNAME_REGEX } from '@/constants'
import type { FiatCurrency, TxType, TxStatus } from '@/types'

// ── NUMBER FORMATTING ──────────────────────────────────────
export function fmtUSD(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style:                 'currency',
    currency:              'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)
}

export function fmtFiat(value: number, currency: FiatCurrency): string {
  const locales: Record<FiatCurrency, string> = {
    COP: 'es-CO', USD: 'en-US', EUR: 'de-DE', MXN: 'es-MX',
  }
  const symbols: Record<FiatCurrency, string> = {
    COP: '$', USD: '$', EUR: '€', MXN: '$',
  }
  return `${symbols[currency]}${Math.round(value).toLocaleString(locales[currency])}`
}

export function fmtCrypto(amount: string | number, decimals = 4): string {
  const n = typeof amount === 'string' ? parseFloat(amount) : amount
  if (isNaN(n)) return '0'
  if (n === 0)  return '0'
  if (n < 0.0001) return n.toExponential(2)
  return n.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  })
}

export function fmtCompact(value: number, currency: FiatCurrency = 'USD'): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`
  if (value >= 1_000)     return `${(value / 1_000).toFixed(1)}K`
  return fmtFiat(value, currency)
}

export function fmtPercent(value: number, showSign = true): string {
  const sign = showSign && value > 0 ? '+' : ''
  return `${sign}${value.toFixed(2)}%`
}

// ── DATE FORMATTING ────────────────────────────────────────
export function fmtDate(timestamp: number): string {
  const d    = new Date(timestamp)
  const now  = new Date()
  const diff = now.getTime() - d.getTime()

  if (diff < 60_000)        return 'Ahora'
  if (diff < 3_600_000)     return `Hace ${Math.floor(diff / 60_000)}m`
  if (diff < 86_400_000)    return `Hace ${Math.floor(diff / 3_600_000)}h`
  if (diff < 2 * 86_400_000) return 'Ayer'

  return d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })
}

export function fmtDateGroup(timestamp: number): string {
  const d    = new Date(timestamp)
  const now  = new Date()
  const diff = Math.floor((now.getTime() - d.getTime()) / 86_400_000)

  if (diff === 0) return 'Hoy'
  if (diff === 1) return 'Ayer'
  if (diff < 7)   return 'Esta semana'
  if (diff < 30)  return 'Este mes'
  return d.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' })
}

// ── ADDRESS VALIDATION ─────────────────────────────────────
export function isValidAddress(input: string): boolean {
  return POLYGON_ADDRESS_REGEX.test(input)
}

export function isValidUsername(input: string): boolean {
  return USERNAME_REGEX.test(input)
}

export function isValidRecipient(input: string): boolean {
  return isValidAddress(input) || isValidUsername(input)
}

/** Locale-formatted ledger amount with the narrow currency symbol, from integer cents. */
export function formatLedgerAmount(cents: number, currency: string): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency', currency, currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: currency === 'COP' ? 0 : 2,
    maximumFractionDigits: currency === 'COP' ? 0 : 2,
  }).format(cents / 100)
}

export function userInitials(displayName: string | undefined | null): string {
  const words = (displayName ?? '').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return 'CT'
  const letters = words.length === 1 ? words[0].slice(0, 2) : `${words[0][0]}${words[1][0]}`
  return letters.toUpperCase()
}

export function shortenAddress(address: string, chars = 4): string {
  if (!address || address.length < 10) return address
  return `${address.slice(0, chars + 2)}…${address.slice(-chars)}`
}

// ── TX HELPERS ─────────────────────────────────────────────
export function txLabel(type: TxType): string {
  const labels: Record<TxType, string> = {
    send:     'Enviado',
    receive:  'Recibido',
    swap:     'Swap',
    buy:      'Compra',
    sell:     'Venta',
    offramp:  'Retiro a banco',
    onramp:   'Depósito',
    reward:   'Recompensa',
    stake:    'Staking',
    unstake:  'Unstaking',
  }
  return labels[type] ?? type
}

export function txStatusLabel(status: TxStatus): string {
  return { pending: 'Pendiente', confirmed: 'Confirmado', failed: 'Fallido' }[status]
}

export function txSign(type: TxType): '+' | '-' | '⇄' {
  if (['receive', 'buy', 'onramp', 'reward', 'unstake'].includes(type)) return '+'
  if (['send', 'sell', 'offramp', 'stake'].includes(type)) return '-'
  return '⇄'
}

// ── MISC ───────────────────────────────────────────────────
export function copyToClipboard(text: string): Promise<void> {
  return navigator.clipboard.writeText(text)
}

export function generateTxId(): string {
  return `tx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function groupBy<T>(arr: T[], key: (item: T) => string): Record<string, T[]> {
  return arr.reduce((groups, item) => {
    const k = key(item)
    return { ...groups, [k]: [...(groups[k] ?? []), item] }
  }, {} as Record<string, T[]>)
}
