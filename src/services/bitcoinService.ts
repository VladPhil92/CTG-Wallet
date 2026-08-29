/**
 * Bitcoin Service — Phase 3
 * Read-only Bitcoin support via Blockstream.info public API.
 * Supports balance lookup and recent transactions.
 * Sending BTC is out of scope (requires key management outside EVM wallets).
 */

import { BITCOIN_ADDRESS_REGEX } from '@/constants'

const BLOCKSTREAM_API = 'https://blockstream.info/api'
const SATOSHI = 1e8  // satoshis per BTC

// ── ADDRESS VALIDATION ─────────────────────────────────────
export function isValidBtcAddress(address: string): boolean {
  return BITCOIN_ADDRESS_REGEX.test(address.trim())
}

// ── BALANCE ────────────────────────────────────────────────
interface BlockstreamAddress {
  address: string
  chain_stats: {
    funded_txo_sum: number
    spent_txo_sum:  number
    tx_count:       number
  }
  mempool_stats: {
    funded_txo_sum: number
    spent_txo_sum:  number
    tx_count:       number
  }
}

export async function fetchBtcBalance(address: string): Promise<string> {
  if (!isValidBtcAddress(address)) {
    console.warn('[bitcoin] Invalid BTC address:', address)
    return '0'
  }
  try {
    const res = await fetch(`${BLOCKSTREAM_API}/address/${address.trim()}`)
    if (!res.ok) throw new Error(`Blockstream HTTP ${res.status}`)
    const data: BlockstreamAddress = await res.json()
    const confirmed  = data.chain_stats.funded_txo_sum  - data.chain_stats.spent_txo_sum
    const unconfirmed = data.mempool_stats.funded_txo_sum - data.mempool_stats.spent_txo_sum
    const totalSats  = confirmed + unconfirmed
    return (totalSats / SATOSHI).toFixed(8)
  } catch (err) {
    console.error('[bitcoin] Error fetching BTC balance:', err)
    return '0'
  }
}

// ── TRANSACTIONS ───────────────────────────────────────────
export interface BtcTx {
  txid:        string
  status: {
    confirmed:  boolean
    block_time: number | null
  }
  vin:  Array<{ prevout: { scriptpubkey_address?: string; value: number } | null }>
  vout: Array<{ scriptpubkey_address?: string; value: number }>
  fee:  number
}

export async function fetchBtcTransactions(address: string): Promise<BtcTx[]> {
  if (!isValidBtcAddress(address)) return []
  try {
    const res = await fetch(`${BLOCKSTREAM_API}/address/${address.trim()}/txs`)
    if (!res.ok) throw new Error(`Blockstream HTTP ${res.status}`)
    return await res.json() as BtcTx[]
  } catch (err) {
    console.error('[bitcoin] Error fetching BTC transactions:', err)
    return []
  }
}

/**
 * Derive the net amount (in BTC) for a given address in a transaction.
 * Positive = received, negative = sent.
 */
export function btcTxNetAmount(tx: BtcTx, address: string): number {
  const received = tx.vout
    .filter(o => o.scriptpubkey_address === address)
    .reduce((s, o) => s + o.value, 0)
  const sent = tx.vin
    .filter(i => i.prevout?.scriptpubkey_address === address)
    .reduce((s, i) => s + (i.prevout?.value ?? 0), 0)
  return (received - sent) / SATOSHI
}
