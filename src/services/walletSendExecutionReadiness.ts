import { formatUnits } from 'ethers'

import { ASSETS, POLYGON_CHAIN_ID } from '@/constants'
import type { CanonicalWalletIntentAuthorizationResult } from '@/services/canonicalWalletApi'
import {
  assertCanonicalWalletAddress,
  resolveVerifiedPrimaryPrivyEvmWallet,
} from '@/services/canonicalIdentity'
import type { CanonicalWalletOverview } from '@/services/canonicalWalletOverview'
import { assessCanonicalWalletAssetAuthority } from '@/services/walletAssetAuthority'
import type { WalletSendPreflightResult } from '@/services/walletSendPreflight'
import type { AssetSymbol } from '@/types'

const SUPPORTED_SEND_ASSETS = new Set<AssetSymbol>(['POL', 'CTG', 'USDC', 'USDT'])
const SHA256_RE = /^[0-9a-f]{64}$/

export type WalletSendExecutionReadinessState = 'ready' | 'read_only' | 'blocked'

export type WalletSendExecutionReadinessCode =
  | 'SEND_EXECUTION_READY'
  | 'SEND_EXECUTION_OVERVIEW_REQUIRED'
  | 'SEND_EXECUTION_ASSET_AUTHORITY_NOT_READY'
  | 'SEND_EXECUTION_ASSET_REGISTRY_MISMATCH'
  | 'SEND_EXECUTION_ASSET_UNSUPPORTED'
  | 'SEND_EXECUTION_CANONICAL_WALLET_UNAVAILABLE'
  | 'SEND_EXECUTION_EMBEDDED_WALLET_REQUIRED'
  | 'SEND_EXECUTION_EMBEDDED_WALLET_AMBIGUOUS'
  | 'SEND_EXECUTION_WALLET_MISMATCH'
  | 'SEND_EXECUTION_INTENT_NOT_AUTHORIZED'
  | 'SEND_EXECUTION_CANONICAL_USER_MISMATCH'
  | 'SEND_EXECUTION_PREFLIGHT_REQUIRED'
  | 'SEND_EXECUTION_PREFLIGHT_MISMATCH'
  | 'SEND_EXECUTION_AUTHORIZATION_DIGEST_INVALID'
  | 'SEND_EXECUTION_PREFLIGHT_DIGEST_INVALID'
  | 'SEND_EXECUTION_BALANCE_INSUFFICIENT'

export interface CanonicalSendAssetBalance {
  assetSymbol: AssetSymbol
  rawBalance: string
  formattedBalance: string
  decimals: number
  assetAddress: string | null
}

export interface WalletSendExecutionReadiness {
  version: 'ctg-wallet-send-execution-readiness-v2'
  state: WalletSendExecutionReadinessState
  code: WalletSendExecutionReadinessCode
  executable: boolean
  canonicalWalletAddress: string | null
  assetSymbol: AssetSymbol | null
  canonicalRawBalance: string | null
  requestedRawAmount: string | null
}

export class WalletSendExecutionReadinessError extends Error {
  constructor(public readonly code: WalletSendExecutionReadinessCode) {
    super(code)
    this.name = 'WalletSendExecutionReadinessError'
  }
}

function result(
  state: WalletSendExecutionReadinessState,
  code: WalletSendExecutionReadinessCode,
  canonicalWalletAddress: string | null = null,
  assetSymbol: AssetSymbol | null = null,
  canonicalRawBalance: string | null = null,
  requestedRawAmount: string | null = null,
): WalletSendExecutionReadiness {
  return {
    version: 'ctg-wallet-send-execution-readiness-v2',
    state,
    code,
    executable: state === 'ready',
    canonicalWalletAddress,
    assetSymbol,
    canonicalRawBalance,
    requestedRawAmount,
  }
}

function mapAssetAuthorityCode(code: string): WalletSendExecutionReadinessCode {
  return code === 'ASSET_AUTHORITY_SUPPORTED_ASSET_REGISTRY_MISMATCH'
    ? 'SEND_EXECUTION_ASSET_REGISTRY_MISMATCH'
    : 'SEND_EXECUTION_ASSET_AUTHORITY_NOT_READY'
}

function requireSupportedAsset(value: string | null): AssetSymbol {
  const symbol = (value ?? '').trim().toUpperCase() as AssetSymbol
  if (!SUPPORTED_SEND_ASSETS.has(symbol)) {
    throw new WalletSendExecutionReadinessError('SEND_EXECUTION_ASSET_UNSUPPORTED')
  }
  return symbol
}

/**
 * Resolves spendable display balance only from CTG One's canonical Polygon
 * projection. Zustand/localStorage balances are intentionally not accepted as
 * an execution authority.
 *
 * For ERC-20 assets the position must match the reviewed client registry by
 * symbol, contract and decimals. A token that merely claims to be USDC/USDT/CTG
 * but points to another contract is blocked rather than displayed as spendable.
 */
export function resolveCanonicalSendAssetBalance(
  overview: CanonicalWalletOverview,
  assetSymbol: AssetSymbol,
): CanonicalSendAssetBalance {
  if (!SUPPORTED_SEND_ASSETS.has(assetSymbol)) {
    throw new WalletSendExecutionReadinessError('SEND_EXECUTION_ASSET_UNSUPPORTED')
  }

  const authority = assessCanonicalWalletAssetAuthority(overview)
  if (!authority.executable || !overview.blockchain) {
    throw new WalletSendExecutionReadinessError(mapAssetAuthorityCode(authority.code))
  }

  const registry = ASSETS[assetSymbol]
  const expectedAddress = assetSymbol === 'POL'
    ? null
    : registry.contractAddress.trim().toLowerCase()

  const symbolRows = overview.blockchain.positions.filter(position => position.symbol === assetSymbol)
  const addressRows = assetSymbol === 'POL'
    ? overview.blockchain.positions.filter(position => position.assetKind === 'native')
    : overview.blockchain.positions.filter(position =>
      position.assetKind === 'erc20'
      && position.assetAddress?.trim().toLowerCase() === expectedAddress,
    )

  if (symbolRows.length > 1 || addressRows.length > 1) {
    throw new WalletSendExecutionReadinessError('SEND_EXECUTION_ASSET_REGISTRY_MISMATCH')
  }

  const position = symbolRows[0] ?? addressRows[0] ?? null
  if (!position) {
    return {
      assetSymbol,
      rawBalance: '0',
      formattedBalance: '0',
      decimals: registry.decimals,
      assetAddress: expectedAddress,
    }
  }

  const registryMatches = assetSymbol === 'POL'
    ? position.assetKind === 'native'
      && position.assetAddress === null
      && position.symbol === 'POL'
      && position.decimals === registry.decimals
    : position.assetKind === 'erc20'
      && position.assetAddress?.trim().toLowerCase() === expectedAddress
      && position.symbol === assetSymbol
      && position.decimals === registry.decimals

  if (!registryMatches) {
    throw new WalletSendExecutionReadinessError('SEND_EXECUTION_ASSET_REGISTRY_MISMATCH')
  }

  if (addressRows[0] && symbolRows[0] && addressRows[0] !== symbolRows[0]) {
    throw new WalletSendExecutionReadinessError('SEND_EXECUTION_ASSET_REGISTRY_MISMATCH')
  }

  return {
    assetSymbol,
    rawBalance: position.rawBalance,
    formattedBalance: formatUnits(BigInt(position.rawBalance), registry.decimals),
    decimals: registry.decimals,
    assetAddress: expectedAddress,
  }
}

/**
 * Last client-side fail-closed certificate before the server execution
 * revalidation may proceed. This function does not obtain a provider/signer and
 * cannot broadcast. It binds the authorized intent, the read-only preflight,
 * the exact canonical wallet and the current canonical funded balance.
 */
export function assessCanonicalWalletSendExecutionReadiness(
  overview: CanonicalWalletOverview | null | undefined,
  authorization: CanonicalWalletIntentAuthorizationResult | null | undefined,
  preflight: WalletSendPreflightResult | null | undefined,
  embeddedWalletAddresses: readonly string[],
): WalletSendExecutionReadiness {
  if (!overview) return result('read_only', 'SEND_EXECUTION_OVERVIEW_REQUIRED')

  const assetAuthority = assessCanonicalWalletAssetAuthority(overview)
  if (!assetAuthority.executable) {
    return result(
      assetAuthority.state === 'blocked' ? 'blocked' : 'read_only',
      mapAssetAuthorityCode(assetAuthority.code),
      assetAuthority.canonicalWalletAddress,
    )
  }

  let canonicalWalletAddress: string
  try {
    canonicalWalletAddress = resolveVerifiedPrimaryPrivyEvmWallet(overview.externalAccounts).address.toLowerCase()
  } catch {
    return result('blocked', 'SEND_EXECUTION_CANONICAL_WALLET_UNAVAILABLE')
  }

  if (embeddedWalletAddresses.length === 0) {
    return result('read_only', 'SEND_EXECUTION_EMBEDDED_WALLET_REQUIRED', canonicalWalletAddress)
  }
  if (embeddedWalletAddresses.length !== 1) {
    return result('blocked', 'SEND_EXECUTION_EMBEDDED_WALLET_AMBIGUOUS', canonicalWalletAddress)
  }

  try {
    assertCanonicalWalletAddress(embeddedWalletAddresses[0], canonicalWalletAddress)
  } catch {
    return result('blocked', 'SEND_EXECUTION_WALLET_MISMATCH', canonicalWalletAddress)
  }

  const intent = authorization?.intent
  if (
    !authorization
    || !intent
    || intent.status !== 'authorized'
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
    return result('read_only', 'SEND_EXECUTION_INTENT_NOT_AUTHORIZED', canonicalWalletAddress)
  }

  let assetSymbol: AssetSymbol
  try {
    assetSymbol = requireSupportedAsset(intent.assetSymbol)
  } catch {
    return result('blocked', 'SEND_EXECUTION_ASSET_UNSUPPORTED', canonicalWalletAddress)
  }

  if (overview.user.id !== intent.canonicalUserId) {
    return result('blocked', 'SEND_EXECUTION_CANONICAL_USER_MISMATCH', canonicalWalletAddress, assetSymbol)
  }

  try {
    assertCanonicalWalletAddress(authorization.authorizedWalletAddress, canonicalWalletAddress)
  } catch {
    return result('blocked', 'SEND_EXECUTION_WALLET_MISMATCH', canonicalWalletAddress, assetSymbol)
  }

  if (!SHA256_RE.test(authorization.simulationDigestSha256.toLowerCase())) {
    return result('blocked', 'SEND_EXECUTION_AUTHORIZATION_DIGEST_INVALID', canonicalWalletAddress, assetSymbol)
  }
  if (!preflight) {
    return result('read_only', 'SEND_EXECUTION_PREFLIGHT_REQUIRED', canonicalWalletAddress, assetSymbol)
  }
  if (!SHA256_RE.test(preflight.simulationDigestSha256.toLowerCase())) {
    return result('blocked', 'SEND_EXECUTION_PREFLIGHT_DIGEST_INVALID', canonicalWalletAddress, assetSymbol)
  }

  const evidence = preflight.evidence
  const destination = intent.destinationAddress.toLowerCase()
  if (
    evidence.intentId !== intent.id
    || evidence.canonicalUserId !== intent.canonicalUserId
    || evidence.chainId !== POLYGON_CHAIN_ID
    || evidence.from.toLowerCase() !== canonicalWalletAddress
    || evidence.to.toLowerCase() !== destination
    || evidence.assetSymbol !== assetSymbol
    || evidence.amountBaseUnits !== intent.amountBaseUnits
  ) {
    return result(
      'blocked',
      'SEND_EXECUTION_PREFLIGHT_MISMATCH',
      canonicalWalletAddress,
      assetSymbol,
      null,
      intent.amountBaseUnits,
    )
  }

  let canonicalBalance: CanonicalSendAssetBalance
  try {
    canonicalBalance = resolveCanonicalSendAssetBalance(overview, assetSymbol)
  } catch (error) {
    const code = error instanceof WalletSendExecutionReadinessError
      ? error.code
      : 'SEND_EXECUTION_ASSET_REGISTRY_MISMATCH'
    return result('blocked', code, canonicalWalletAddress, assetSymbol, null, intent.amountBaseUnits)
  }

  if (BigInt(canonicalBalance.rawBalance) < BigInt(intent.amountBaseUnits)) {
    return result(
      'blocked',
      'SEND_EXECUTION_BALANCE_INSUFFICIENT',
      canonicalWalletAddress,
      assetSymbol,
      canonicalBalance.rawBalance,
      intent.amountBaseUnits,
    )
  }

  return result(
    'ready',
    'SEND_EXECUTION_READY',
    canonicalWalletAddress,
    assetSymbol,
    canonicalBalance.rawBalance,
    intent.amountBaseUnits,
  )
}

export function assertCanonicalWalletSendExecutionReady(
  overview: CanonicalWalletOverview | null | undefined,
  authorization: CanonicalWalletIntentAuthorizationResult | null | undefined,
  preflight: WalletSendPreflightResult | null | undefined,
  embeddedWalletAddresses: readonly string[],
): WalletSendExecutionReadiness {
  const readiness = assessCanonicalWalletSendExecutionReadiness(
    overview,
    authorization,
    preflight,
    embeddedWalletAddresses,
  )
  if (!readiness.executable) {
    throw new WalletSendExecutionReadinessError(readiness.code)
  }
  return readiness
}
