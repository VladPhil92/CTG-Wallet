import {
  BrowserProvider,
  Interface,
  type Eip1193Provider,
  type TransactionRequest,
} from 'ethers'

import { ASSETS, POLYGON_CHAIN_ID } from '@/constants'
import { assertCanonicalWalletAddress } from '@/services/canonicalIdentity'
import type { CanonicalWalletIntent } from '@/services/walletIntentContract'
import type { AssetSymbol } from '@/types'

export const WALLET_SEND_SIMULATION_VERSION = 'ctg-wallet-simulation-v1' as const

const ERC20_TRANSFER = new Interface([
  'function transfer(address to, uint256 amount) returns (bool)',
])
const SUPPORTED_ASSETS = new Set<AssetSymbol>(['POL', 'CTG', 'USDC', 'USDT'])
const EVM_ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/
const BASE_UNITS_RE = /^[1-9][0-9]*$/

export class WalletSendPreflightError extends Error {
  constructor(public readonly code: string) {
    super(code)
    this.name = 'WalletSendPreflightError'
  }
}

export interface WalletSendSimulationPlan {
  version: typeof WALLET_SEND_SIMULATION_VERSION
  intentId: string
  canonicalUserId: string
  chainId: typeof POLYGON_CHAIN_ID
  from: string
  to: string
  assetSymbol: AssetSymbol
  amountBaseUnits: string
  transaction: {
    to: string
    value: string
    data: string
  }
}

export interface WalletSendSimulationEvidence extends WalletSendSimulationPlan {
  blockNumber: number
  estimatedGas: string
  quotedMaxFeePerGas: string
  requiredNativeReserve: string
  observedNativeBalance: string
  callResult: string
}

export interface WalletSendPreflightResult {
  evidence: WalletSendSimulationEvidence
  simulationDigestSha256: string
}

function requireCryptoSendIntent(intent: CanonicalWalletIntent) {
  if (
    intent.kind !== 'crypto_send'
    || intent.status !== 'created'
    || intent.rail !== 'polygon'
    || intent.chainId !== POLYGON_CHAIN_ID
    || intent.assetSymbol === null
    || intent.amountBaseUnits === null
    || intent.destinationAddress === null
    || intent.txHash !== null
    || intent.externalReference !== null
    || intent.settledAt !== null
  ) {
    throw new WalletSendPreflightError('PREFLIGHT_INTENT_NOT_SIMULATABLE')
  }

  if (!SUPPORTED_ASSETS.has(intent.assetSymbol as AssetSymbol)) {
    throw new WalletSendPreflightError('PREFLIGHT_ASSET_UNSUPPORTED')
  }
  if (!BASE_UNITS_RE.test(intent.amountBaseUnits) || intent.amountBaseUnits.length > 78) {
    throw new WalletSendPreflightError('PREFLIGHT_AMOUNT_INVALID')
  }
  if (!EVM_ADDRESS_RE.test(intent.destinationAddress)) {
    throw new WalletSendPreflightError('PREFLIGHT_DESTINATION_INVALID')
  }

  return {
    assetSymbol: intent.assetSymbol as AssetSymbol,
    amountBaseUnits: intent.amountBaseUnits,
    destinationAddress: intent.destinationAddress.toLowerCase(),
  }
}

/**
 * Pure transaction preparation. This function creates no signer and performs
 * no RPC mutation. It binds the exact immutable intent payload to the verified
 * canonical Privy wallet address.
 */
export function buildWalletSendSimulationPlan(
  intent: CanonicalWalletIntent,
  canonicalWalletAddress: string,
  embeddedWalletAddress: string,
): WalletSendSimulationPlan {
  const shape = requireCryptoSendIntent(intent)
  assertCanonicalWalletAddress(embeddedWalletAddress, canonicalWalletAddress)

  const from = canonicalWalletAddress.trim().toLowerCase()
  if (!EVM_ADDRESS_RE.test(from)) {
    throw new WalletSendPreflightError('PREFLIGHT_SIGNER_ADDRESS_INVALID')
  }

  const amount = BigInt(shape.amountBaseUnits)
  const asset = ASSETS[shape.assetSymbol]
  if (asset.chainId !== 'polygon') {
    throw new WalletSendPreflightError('PREFLIGHT_ASSET_CHAIN_INVALID')
  }

  if (shape.assetSymbol === 'POL') {
    return {
      version: WALLET_SEND_SIMULATION_VERSION,
      intentId: intent.id,
      canonicalUserId: intent.canonicalUserId,
      chainId: POLYGON_CHAIN_ID,
      from,
      to: shape.destinationAddress,
      assetSymbol: shape.assetSymbol,
      amountBaseUnits: shape.amountBaseUnits,
      transaction: {
        to: shape.destinationAddress,
        value: amount.toString(),
        data: '0x',
      },
    }
  }

  const contractAddress = asset.contractAddress.trim().toLowerCase()
  if (!EVM_ADDRESS_RE.test(contractAddress)) {
    throw new WalletSendPreflightError('PREFLIGHT_TOKEN_CONTRACT_INVALID')
  }

  return {
    version: WALLET_SEND_SIMULATION_VERSION,
    intentId: intent.id,
    canonicalUserId: intent.canonicalUserId,
    chainId: POLYGON_CHAIN_ID,
    from,
    to: shape.destinationAddress,
    assetSymbol: shape.assetSymbol,
    amountBaseUnits: shape.amountBaseUnits,
    transaction: {
      to: contractAddress,
      value: '0',
      data: ERC20_TRANSFER.encodeFunctionData('transfer', [shape.destinationAddress, amount]),
    },
  }
}

function toTransactionRequest(plan: WalletSendSimulationPlan): TransactionRequest {
  return {
    from: plan.from,
    to: plan.transaction.to,
    value: BigInt(plan.transaction.value),
    data: plan.transaction.data,
  }
}

function canonicalSimulationJson(evidence: WalletSendSimulationEvidence): string {
  // Property order is deliberately explicit. Do not replace this with arbitrary
  // object serialization without a contract-version bump.
  return JSON.stringify({
    version: evidence.version,
    intentId: evidence.intentId,
    canonicalUserId: evidence.canonicalUserId,
    chainId: evidence.chainId,
    from: evidence.from,
    to: evidence.to,
    assetSymbol: evidence.assetSymbol,
    amountBaseUnits: evidence.amountBaseUnits,
    transaction: {
      to: evidence.transaction.to,
      value: evidence.transaction.value,
      data: evidence.transaction.data,
    },
    blockNumber: evidence.blockNumber,
    estimatedGas: evidence.estimatedGas,
    quotedMaxFeePerGas: evidence.quotedMaxFeePerGas,
    requiredNativeReserve: evidence.requiredNativeReserve,
    observedNativeBalance: evidence.observedNativeBalance,
    callResult: evidence.callResult,
  })
}

async function sha256Hex(value: string): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new WalletSendPreflightError('PREFLIGHT_CRYPTO_UNAVAILABLE')
  }
  const bytes = new TextEncoder().encode(value)
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

/**
 * Executes read-only Polygon simulation against the exact transaction that may
 * later be signed. It intentionally never obtains an ethers Signer and never
 * calls eth_sendTransaction / sendTransaction.
 */
export async function simulateCanonicalWalletSend(
  eip1193Provider: Eip1193Provider,
  intent: CanonicalWalletIntent,
  canonicalWalletAddress: string,
  embeddedWalletAddress: string,
): Promise<WalletSendPreflightResult> {
  const plan = buildWalletSendSimulationPlan(intent, canonicalWalletAddress, embeddedWalletAddress)
  const provider = new BrowserProvider(eip1193Provider)
  const network = await provider.getNetwork()

  if (network.chainId !== BigInt(POLYGON_CHAIN_ID)) {
    throw new WalletSendPreflightError('PREFLIGHT_CHAIN_MISMATCH')
  }

  const tx = toTransactionRequest(plan)
  let callResult: string
  let estimatedGas: bigint
  let nativeBalance: bigint
  let blockNumber: number
  let maxFeePerGas: bigint

  try {
    ;[callResult, estimatedGas, nativeBalance, blockNumber] = await Promise.all([
      provider.call(tx),
      provider.estimateGas(tx),
      provider.getBalance(plan.from),
      provider.getBlockNumber(),
    ])
    const feeData = await provider.getFeeData()
    maxFeePerGas = feeData.maxFeePerGas ?? feeData.gasPrice ?? 0n
  } catch {
    throw new WalletSendPreflightError('PREFLIGHT_RPC_SIMULATION_FAILED')
  }

  if (estimatedGas <= 0n || !Number.isSafeInteger(blockNumber) || blockNumber <= 0) {
    throw new WalletSendPreflightError('PREFLIGHT_RPC_RESPONSE_INVALID')
  }
  if (maxFeePerGas <= 0n) {
    throw new WalletSendPreflightError('PREFLIGHT_FEE_QUOTE_INVALID')
  }

  if (plan.assetSymbol !== 'POL') {
    try {
      const [ok] = ERC20_TRANSFER.decodeFunctionResult('transfer', callResult)
      if (ok !== true) throw new Error('ERC20 transfer returned false')
    } catch {
      throw new WalletSendPreflightError('PREFLIGHT_TOKEN_CALL_REJECTED')
    }
  }

  const networkFeeReserve = estimatedGas * maxFeePerGas
  const nativeValue = BigInt(plan.transaction.value)
  const requiredNativeReserve = networkFeeReserve + nativeValue
  if (nativeBalance < requiredNativeReserve) {
    throw new WalletSendPreflightError('PREFLIGHT_NATIVE_BALANCE_INSUFFICIENT')
  }

  const evidence: WalletSendSimulationEvidence = {
    ...plan,
    blockNumber,
    estimatedGas: estimatedGas.toString(),
    quotedMaxFeePerGas: maxFeePerGas.toString(),
    requiredNativeReserve: requiredNativeReserve.toString(),
    observedNativeBalance: nativeBalance.toString(),
    callResult,
  }

  return {
    evidence,
    simulationDigestSha256: await sha256Hex(canonicalSimulationJson(evidence)),
  }
}
