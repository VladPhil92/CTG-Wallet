/**
 * Blockchain Service
 * Handles all on-chain interactions via ethers.js v6.
 * Reads balances, sends transactions, watches events.
 */

import { ethers, BrowserProvider, JsonRpcProvider, Contract, parseUnits, formatUnits } from 'ethers'
import { ASSETS, ASSET_SYMBOLS, POLYGON_CONFIG, POLYGON_ADDRESS_REGEX, CHAIN_ASSETS, ETHEREUM_RPC_URL, BNB_RPC_URL } from '@/constants'
import type { AssetSymbol, TxStatus, ChainId } from '@/types'

// Minimal ERC-20 ABI (only what we need)
const ERC20_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'function transfer(address to, uint256 amount) returns (bool)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'event Transfer(address indexed from, address indexed to, uint256 value)',
]

// ── PROVIDER ────────────────────────────────────────────────
let provider: JsonRpcProvider | BrowserProvider | null = null

export function getProvider(): JsonRpcProvider {
  if (!provider) {
    provider = new JsonRpcProvider(POLYGON_CONFIG.rpcUrl)
  }
  return provider as JsonRpcProvider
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

// For browser wallets (MetaMask, WalletConnect)
export async function getBrowserProvider(): Promise<BrowserProvider> {
  if (typeof window.ethereum === 'undefined') {
    throw new Error('No wallet detected. Please install MetaMask or use WalletConnect.')
  }
  return new BrowserProvider(window.ethereum)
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
  const asset    = ASSETS[symbol]
  // Only handle Polygon assets in this function
  if (asset.chainId !== 'polygon') return '0'
  const provider = getProvider()

  try {
    // Native POL
    if (symbol === 'POL') {
      const bal = await provider.getBalance(walletAddress)
      return formatUnits(bal, 18)
    }

    const contract = new Contract(asset.contractAddress, ERC20_ABI, provider)
    const balance  = await contract.balanceOf(walletAddress)
    return formatUnits(balance, asset.decimals)
  } catch (err) {
    console.error(`[blockchain] Error fetching ${symbol} balance:`, err)
    return '0'
  }
}

/** Phase 3: fetch only Polygon assets; ETH/BNB/BTC handled by their own services */
export async function fetchAllBalances(
  walletAddress: string
): Promise<Record<AssetSymbol, string>> {
  const polygonAssets = CHAIN_ASSETS.polygon
  const results = await Promise.allSettled(
    polygonAssets.map(sym => fetchTokenBalance(walletAddress, sym))
  )
  // Initialise all symbols to '0', then fill Polygon results
  const balances = Object.fromEntries(
    ASSET_SYMBOLS.map(sym => [sym, '0'])
  ) as Record<AssetSymbol, string>
  polygonAssets.forEach((sym, i) => {
    balances[sym] = results[i].status === 'fulfilled' ? (results[i] as PromiseFulfilledResult<string>).value : '0'
  })
  return balances
}

/** Phase 3: fetch native balance on Ethereum or BSC using the EVM address */
export async function fetchEvmBalance(
  walletAddress: string,
  chainId: 'ethereum' | 'bnb'
): Promise<string> {
  try {
    const p = getProviderForChain(chainId)
    const bal = await p.getBalance(walletAddress)
    return formatUnits(bal, 18)
  } catch (err) {
    console.error(`[blockchain] Error fetching ${chainId} native balance:`, err)
    return '0'
  }
}

// ── SEND TOKEN ─────────────────────────────────────────────
export async function sendToken(
  signer:     ethers.Signer,
  symbol:     AssetSymbol,
  toAddress:  string,
  amount:     string
): Promise<string> {
  if (!isValidPolygonAddress(toAddress)) {
    throw new Error('Dirección de destino inválida.')
  }

  const asset  = ASSETS[symbol]
  const parsed = parseUnits(amount, asset.decimals)

  if (symbol === 'POL') {
    const tx = await signer.sendTransaction({ to: toAddress, value: parsed })
    return tx.hash
  }

  const contract = new Contract(asset.contractAddress, ERC20_ABI, signer)
  const tx       = await contract.transfer(toAddress, parsed)
  return tx.hash
}

// ── TRANSACTION STATUS ─────────────────────────────────────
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
    const gasUnits = symbol === 'POL' ? 21_000n : 65_000n // approx ERC20 transfer
    const gasCost  = gasPrice * gasUnits
    return formatUnits(gasCost, 18)
  } catch {
    return '0.001' // fallback estimate in POL
  }
}

// ── WATCH INCOMING TRANSACTIONS ────────────────────────────
export function watchIncomingTransfers(
  walletAddress: string,
  symbol:        AssetSymbol,
  onTransfer:    (from: string, amount: string, txHash: string) => void
): () => void {
  const asset    = ASSETS[symbol]
  const provider = getProvider()
  const contract = new Contract(asset.contractAddress, ERC20_ABI, provider)

  const filter = contract.filters.Transfer(null, walletAddress)

  const listener = (from: string, _to: string, amount: bigint, event: ethers.EventLog) => {
    onTransfer(from, formatUnits(amount, asset.decimals), event.transactionHash)
  }

  contract.on(filter, listener)

  return () => { contract.off(filter, listener) }
}

// Augment window for MetaMask
declare global {
  interface Window {
    ethereum?: ethers.Eip1193Provider
  }
}
