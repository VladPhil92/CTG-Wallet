/**
 * Blockchain Service
 * Handles all on-chain interactions via ethers.js v6.
 * Reads balances, sends transactions, watches events.
 */

import { ethers, BrowserProvider, JsonRpcProvider, Contract, parseUnits, formatUnits } from 'ethers'
import { ASSETS, ASSET_SYMBOLS, POLYGON_CONFIG, POLYGON_ADDRESS_REGEX } from '@/constants'
import type { AssetSymbol, Transaction, TxStatus } from '@/types'

// Minimal ERC-20 ABI (only what we need)
const ERC20_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'function transfer(address to, uint256 amount) returns (bool)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'event Transfer(address indexed from, address indexed to, uint256 value)',
]

// ── PROVIDER ───────────────────────────────────────────────
let provider: JsonRpcProvider | BrowserProvider | null = null

export function getProvider(): JsonRpcProvider {
  if (!provider) {
    provider = new JsonRpcProvider(POLYGON_CONFIG.rpcUrl)
  }
  return provider as JsonRpcProvider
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

// ── BALANCE FETCHING ───────────────────────────────────────
export async function fetchTokenBalance(
  walletAddress: string,
  symbol: AssetSymbol
): Promise<string> {
  const asset    = ASSETS[symbol]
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

export async function fetchAllBalances(
  walletAddress: string
): Promise<Record<AssetSymbol, string>> {
  const results = await Promise.allSettled(
    ASSET_SYMBOLS.map(sym => fetchTokenBalance(walletAddress, sym))
  )

  return Object.fromEntries(
    ASSET_SYMBOLS.map((sym, i) => [
      sym,
      results[i].status === 'fulfilled' ? results[i].value : '0',
    ])
  ) as Record<AssetSymbol, string>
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
export async function estimateGas(symbol: AssetSymbol, amount: string, to: string): Promise<string> {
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
