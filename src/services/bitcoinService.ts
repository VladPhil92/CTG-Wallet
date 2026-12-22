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

function netSatoshis(stats: unknown): number {
  const { funded_txo_sum: funded, spent_txo_sum: spent } = (stats ?? {}) as Partial<
    BlockstreamAddress['chain_stats']
  >
  if (typeof funded !== 'number' || typeof spent !== 'number' || !Number.isFinite(funded) || !Number.isFinite(spent)) {
    throw new Error('BTC_BALANCE_RESPONSE_INVALID')
  }
  return funded - spent
}

/**
 * Read the balance of a watch address.
 *
 * Every failure rejects. An explorer outage, an HTTP error or a malformed
 * payload must never be reported as a balance of zero, because callers store
 * the result as the real balance. A rejected read leaves the last known value
 * in place, mirroring the Polygon balance reads.
 */
export async function fetchBtcBalance(address: string): Promise<string> {
  if (!isValidBtcAddress(address)) throw new Error('BTC_ADDRESS_INVALID')

  const res = await fetch(`${BLOCKSTREAM_API}/address/${address.trim()}`)
  if (!res.ok) throw new Error(`Blockstream HTTP ${res.status}`)

  const data = (await res.json()) as Partial<BlockstreamAddress> | null
  const totalSats = netSatoshis(data?.chain_stats) + netSatoshis(data?.mempool_stats)
  if (totalSats < 0) throw new Error('BTC_BALANCE_RESPONSE_INVALID')

  return (totalSats / SATOSHI).toFixed(8)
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
