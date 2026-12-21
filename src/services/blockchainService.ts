/**
 * Blockchain Service
 * Handles read-only on-chain interactions via ethers.js v6.
 * Authoritative signing/broadcast is isolated in walletSendExecution.ts.
 */

import { ethers, JsonRpcProvider, Contract, formatUnits } from 'ethers'
import type { BrowserProvider } from 'ethers'
import { ASSETS, POLYGON_CONFIG, POLYGON_ADDRESS_REGEX, CHAIN_ASSETS, ETHEREUM_RPC_URL, BNB_RPC_URL } from '@/constants'
import type { AssetSymbol, TxStatus, ChainId } from '@/types'

// Minimal read-only ERC-20 ABI.
const ERC20_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'event Transfer(address indexed from, address indexed to, uint256 value)',
]

// ── PROVIDER ────────────────────────────────────────────────
let provider: JsonRpcProvider | null = null

export function getProvider(): JsonRpcProvider {
  if (!provider) {
    provider = new JsonRpcProvider(POLYGON_CONFIG.rpcUrl)
  }
  return provider
}

// Phase 3: per-chain provider cache
const chainProviders: Partial<Record<ChainId, JsonRpcProvider>> = {}

export function getProviderForChain(chainId: ChainId): JsonRpcProvider {
  if (!chainProviders[chainId]) {
    const urls: Partial<Record<ChainId, string>> = {
      polygon:  POLYGON_CONFIG.rpcUrl,
      ethereum: ETHEREUM_RPC_URL,
      bnb:      BNB_RPC_URL,
    }
    const url = urls[chainId]
    if (!url) throw new Error(`No RPC URL configured for chain: ${chainId}`)
    chainProviders[chainId] = new JsonRpcProvider(url)
  }
  return chainProviders[chainId]!
}

/**
 * Deprecated compatibility export. Browser wallet providers can expose signing
 * primitives, so they are not available outside the canonical reviewed send
 * executor. The return type is preserved for old imports, but runtime access is
 * always blocked. Use getProvider()/getProviderForChain() for read-only RPC.
 */
export async function getBrowserProvider(): Promise<BrowserProvider> {
  throw new Error('LEGACY_BROWSER_PROVIDER_DISABLED_USE_CANONICAL_SEND')
}

// ── ADDRESS VALIDATION ─────────────────────────────────────
export function isValidPolygonAddress(address: string): boolean {
  return POLYGON_ADDRESS_REGEX.test(address)
}

export function shortenAddress(address: string, chars = 4): string {
  if (!address) return ''
  return `${address.slice(0, chars + 2)}...${address.slice(-chars)}`
}

// ── BALANCE FETCHING ────────────────────────────────────────────────
export async function fetchTokenBalance(
  walletAddress: string,
  symbol: AssetSymbol
): Promise<string> {
  const asset = ASSETS[symbol]
  if (asset.chainId !== 'polygon') return '0'
  const provider = getProvider()

  // An RPC failure must surface as an error. Returning "0" would make an
  // outage indistinguishable from a genuinely empty balance.
  if (symbol === 'POL') {
    const bal = await provider.getBalance(walletAddress)
    return formatUnits(bal, 18)
  }

  const contract = new Contract(asset.contractAddress, ERC20_ABI, provider)
  const balance = await contract.balanceOf(walletAddress)
  return formatUnits(balance, asset.decimals)
}

/**
 * Phase 3: fetch only Polygon assets; ETH/BNB/BTC handled by their own services.
 *
 * Returns only the assets whose read succeeded. A failed read is omitted, never
 * reported as "0", so callers keep the last known value. Rejects when every read
 * failed so the caller sees an outage instead of an empty wallet.
 */
export async function fetchAllBalances(
  walletAddress: string
): Promise<Partial<Record<AssetSymbol, string>>> {
  const polygonAssets = CHAIN_ASSETS.polygon
  const results = await Promise.allSettled(
    polygonAssets.map(sym => fetchTokenBalance(walletAddress, sym))
  )
  const balances: Partial<Record<AssetSymbol, string>> = {}
  polygonAssets.forEach((sym, i) => {
    const result = results[i]
    if (result.status === 'fulfilled') balances[sym] = result.value
    else console.error(`[blockchain] Error fetching ${sym} balance:`, result.reason)
  })
  if (Object.keys(balances).length === 0) {
    throw new Error('Polygon balance reads failed for every asset')
  }
  return balances
}

/** Phase 3: fetch native balance on Ethereum or BSC using the EVM address */
export async function fetchEvmBalance(
  walletAddress: string,
  chainId: 'ethereum' | 'bnb'
): Promise<string> {
  // Rejects on RPC failure; "0" is reserved for a genuinely empty balance.
  const p = getProviderForChain(chainId)
  const bal = await p.getBalance(walletAddress)
  return formatUnits(bal, 18)
}

// ── LEGACY SEND TOKEN ──────────────────────────────────────
/**
 * Deprecated compatibility export. Direct token broadcasting from this service
 * bypassed CTG One durable intents, server authorization and same-hash
 * reconciliation. Older callers now fail closed.
 */
export async function sendToken(
  _signer: ethers.Signer,
  _symbol: AssetSymbol,
  _toAddress: string,
  _amount: string
): Promise<string> {
  throw new Error('LEGACY_SEND_DISABLED_USE_CANONICAL_INTENT')
}

// ── TRANSACTION STATUS ─────────────────────────────────────
/** Legacy display helper; CTG One reconciliation is product authority. */
export async function waitForTransaction(
  txHash: string,
  confirmations = 2
): Promise<TxStatus> {
  const provider = getProvider()
  try {
    const receipt = await provider.waitForTransaction(txHash, confirmations, 60_000)
    if (!receipt) return 'failed'
    return receipt.status === 1 ? 'confirmed' : 'failed'
  } catch {
    return 'failed'
  }
}

/** Legacy display helper; CTG One /reconcile remains authoritative. */
export async function getTransactionStatus(txHash: string): Promise<TxStatus> {
  const provider = getProvider()
  try {
    const receipt = await provider.getTransactionReceipt(txHash)
    if (!receipt) return 'pending'
    return receipt.status === 1 ? 'confirmed' : 'failed'
  } catch {
    return 'pending'
  }
}

// ── GAS ESTIMATION ─────────────────────────────────────────
export async function estimateGas(symbol: AssetSymbol, _amount: string, _to: string): Promise<string> {
  const provider = getProvider()
  try {
    const feeData = await provider.getFeeData()
    const gasPrice = feeData.gasPrice ?? 0n
    const gasUnits = symbol === 'POL' ? 21_000n : 65_000n
    const gasCost = gasPrice * gasUnits
    return formatUnits(gasCost, 18)
  } catch {
    return '0.001'
  }
}

// ── WATCH INCOMING TRANSACTIONS ────────────────────────────
export function watchIncomingTransfers(
  walletAddress: string,
  symbol: AssetSymbol,
  onTransfer: (from: string, amount: string, txHash: string) => void
): () => void {
  const asset = ASSETS[symbol]
  const provider = getProvider()
  const contract = new Contract(asset.contractAddress, ERC20_ABI, provider)
  const filter = contract.filters.Transfer(null, walletAddress)

  const listener = (from: string, _to: string, amount: bigint, event: ethers.EventLog) => {
    onTransfer(from, formatUnits(amount, asset.decimals), event.transactionHash)
  }

  contract.on(filter, listener)
  return () => { contract.off(filter, listener) }
}
