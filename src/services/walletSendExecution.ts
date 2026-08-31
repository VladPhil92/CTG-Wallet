import {
  BrowserProvider,
  Interface,
  type Eip1193Provider,
  type TransactionRequest,
} from 'ethers'

import { ASSETS, POLYGON_CHAIN_ID } from '@/constants'
import type { CanonicalWalletIntentAuthorizationResult } from '@/services/canonicalWalletApi'
import { assertCanonicalWalletAddress } from '@/services/canonicalIdentity'
import { observeWalletLocalStage } from '@/services/walletObservability'
import type { AssetSymbol } from '@/types'

const ERC20_TRANSFER = new Interface([
  'function transfer(address to, uint256 amount) returns (bool)',
])
const EVM_ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/
const TX_HASH_RE = /^0x[0-9a-fA-F]{64}$/
const BASE_UNITS_RE = /^[1-9][0-9]*$/
const SUPPORTED_ASSETS = new Set<AssetSymbol>(['POL', 'CTG', 'USDC', 'USDT'])

export class WalletSendExecutionError extends Error {
  constructor(public readonly code: string) {
    super(code)
    this.name = 'WalletSendExecutionError'
  }
}

function buildAuthorizedTransaction(
  authorization: CanonicalWalletIntentAuthorizationResult,
): TransactionRequest {
  const intent = authorization.intent
  if (
    intent.status !== 'authorized'
    || intent.kind !== 'crypto_send'
    || intent.rail !== 'polygon'
    || intent.chainId !== POLYGON_CHAIN_ID
    || intent.assetSymbol === null
    || intent.amountBaseUnits === null
    || intent.destinationAddress === null
    || intent.txHash !== null
    || intent.externalReference !== null
    || intent.settledAt !== null
  ) {
    throw new WalletSendExecutionError('BROADCAST_INTENT_NOT_AUTHORIZED')
  }

  const assetSymbol = intent.assetSymbol as AssetSymbol
  if (!SUPPORTED_ASSETS.has(assetSymbol)) throw new WalletSendExecutionError('BROADCAST_ASSET_UNSUPPORTED')
  if (!BASE_UNITS_RE.test(intent.amountBaseUnits) || intent.amountBaseUnits.length > 78) {
    throw new WalletSendExecutionError('BROADCAST_AMOUNT_INVALID')
  }
  const destination = intent.destinationAddress.trim().toLowerCase()
  if (!EVM_ADDRESS_RE.test(destination)) throw new WalletSendExecutionError('BROADCAST_DESTINATION_INVALID')

  const amount = BigInt(intent.amountBaseUnits)
  if (assetSymbol === 'POL') {
    return { to: destination, value: amount, data: '0x' }
  }

  const contract = ASSETS[assetSymbol].contractAddress.trim().toLowerCase()
  if (!EVM_ADDRESS_RE.test(contract)) throw new WalletSendExecutionError('BROADCAST_TOKEN_CONTRACT_INVALID')
  return {
    to: contract,
    value: 0n,
    data: ERC20_TRANSFER.encodeFunctionData('transfer', [destination, amount]),
  }
}

/**
 * The only reviewed client function allowed to obtain an ethers Signer and
 * broadcast a canonical Wallet V1 crypto-send. Callers must gate this function
 * behind VITE_CANONICAL_WALLET_BROADCAST_ENABLED and must never call it while a
 * previous tx hash is awaiting CTG One registration.
 *
 * Observability wraps this boundary without serializing transaction arguments,
 * wallet addresses, returned hashes or provider payloads. The durable intent ID
 * is converted to the shared correlation fingerprint before telemetry emission.
 */
export async function broadcastCanonicalWalletSend(
  eip1193Provider: Eip1193Provider,
  authorization: CanonicalWalletIntentAuthorizationResult,
  canonicalWalletAddress: string,
  embeddedWalletAddress: string,
): Promise<string> {
  return observeWalletLocalStage('broadcast', async () => {
    const authorizedWallet = authorization.authorizedWalletAddress.trim().toLowerCase()
    assertCanonicalWalletAddress(embeddedWalletAddress, canonicalWalletAddress)
    assertCanonicalWalletAddress(authorizedWallet, canonicalWalletAddress)

    const provider = new BrowserProvider(eip1193Provider)
    const network = await provider.getNetwork()
    if (network.chainId !== BigInt(POLYGON_CHAIN_ID)) {
      throw new WalletSendExecutionError('BROADCAST_CHAIN_MISMATCH')
    }

    const signer = await provider.getSigner()
    const signerAddress = (await signer.getAddress()).toLowerCase()
    assertCanonicalWalletAddress(signerAddress, canonicalWalletAddress)

    const transaction = buildAuthorizedTransaction(authorization)
    let response
    try {
      response = await signer.sendTransaction(transaction)
    } catch {
      throw new WalletSendExecutionError('BROADCAST_WALLET_REJECTED_OR_FAILED')
    }

    const hash = response.hash?.trim().toLowerCase() ?? ''
    const responseFrom = response.from?.trim().toLowerCase() ?? ''
    if (!TX_HASH_RE.test(hash)) throw new WalletSendExecutionError('BROADCAST_TX_HASH_INVALID')
    if (responseFrom && responseFrom !== signerAddress) {
      throw new WalletSendExecutionError('BROADCAST_SIGNER_RESPONSE_MISMATCH')
    }

    // Do not wait for confirmation here. The hash must be registered with CTG One
    // immediately; finality and reconciliation belong to later server phases.
    return hash
  }, 'WALLET_BROADCAST_FAILED', authorization.intent.id)
}
