import { ASSETS } from '@/constants'
import {
  CanonicalIdentityError,
  resolveVerifiedPrimaryPrivyEvmWallet,
} from '@/services/canonicalIdentity'
import type { CanonicalWalletOverview } from '@/services/canonicalWalletOverview'
import type { AssetSymbol } from '@/types'

const RAW_BALANCE_RE = /^[0-9]+$/
const CONTROLLED_SEND_ASSETS = new Set<AssetSymbol>(['POL', 'CTG', 'USDC', 'USDT'])
const CONTROLLED_ERC20_BY_ADDRESS = new Map<string, AssetSymbol>(
  (['CTG', 'USDC', 'USDT'] as const).map(symbol => [
    ASSETS[symbol].contractAddress.trim().toLowerCase(),
    symbol,
  ]),
)

export type WalletAssetAuthorityState = 'ready' | 'read_only' | 'blocked'

export type WalletAssetAuthorityCode =
  | 'ASSET_AUTHORITY_READY'
  | 'ASSET_AUTHORITY_OVERVIEW_REQUIRED'
  | 'ASSET_AUTHORITY_IDENTITY_NOT_VERIFIED'
  | 'ASSET_AUTHORITY_CANONICAL_WALLET_UNAVAILABLE'
  | 'ASSET_AUTHORITY_BLOCKCHAIN_READ_DISABLED'
  | 'ASSET_AUTHORITY_PORTFOLIO_REQUIRED'
  | 'ASSET_AUTHORITY_ACCOUNT_REQUIRED'
  | 'ASSET_AUTHORITY_ACCOUNT_MISMATCH'
  | 'ASSET_AUTHORITY_POSITION_ACCOUNT_MISMATCH'
  | 'ASSET_AUTHORITY_POSITION_SHAPE_INVALID'
  | 'ASSET_AUTHORITY_POSITION_DUPLICATED'
  | 'ASSET_AUTHORITY_SUPPORTED_ASSET_REGISTRY_MISMATCH'
  | 'ASSET_AUTHORITY_PORTFOLIO_NOT_AVAILABLE'

export interface WalletAssetAuthorityAssessment {
  version: 'ctg-wallet-asset-authority-v1'
  state: WalletAssetAuthorityState
  code: WalletAssetAuthorityCode
  canonicalWalletAddress: string | null
  positionCount: number
  nonZeroPositionCount: number
  executable: boolean
}

function result(
  state: WalletAssetAuthorityState,
  code: WalletAssetAuthorityCode,
  canonicalWalletAddress: string | null = null,
  positionCount = 0,
  nonZeroPositionCount = 0,
): WalletAssetAuthorityAssessment {
  return {
    version: 'ctg-wallet-asset-authority-v1',
    state,
    code,
    canonicalWalletAddress,
    positionCount,
    nonZeroPositionCount,
    executable: state === 'ready',
  }
}

function controlledRegistryMatches(position: CanonicalWalletOverview['blockchain'] extends infer _T
  ? NonNullable<CanonicalWalletOverview['blockchain']>['positions'][number]
  : never): boolean {
  if (position.assetKind === 'native') {
    return position.assetAddress === null
      && position.symbol === 'POL'
      && position.decimals === ASSETS.POL.decimals
  }

  const address = position.assetAddress?.trim().toLowerCase() ?? ''
  const symbol = position.symbol as AssetSymbol
  const controlledBySymbol = CONTROLLED_SEND_ASSETS.has(symbol)
  const controlledByAddress = CONTROLLED_ERC20_BY_ADDRESS.get(address)

  if (!controlledBySymbol && !controlledByAddress) return true
  if (!controlledByAddress || controlledByAddress !== symbol) return false

  const registry = ASSETS[symbol]
  return position.assetKind === 'erc20'
    && registry.chainId === 'polygon'
    && registry.contractAddress.trim().toLowerCase() === address
    && registry.decimals === position.decimals
}

/**
 * Certifies that CTG One's blockchain portfolio belongs to the exact verified
 * primary Privy EVM wallet before any money-movement capability may become
 * executable.
 *
 * This boundary is intentionally independent of balance size: a funded wallet
 * and a zero-balance wallet are protected by the same identity invariant. A
 * degraded or temporarily incomplete projection may keep read surfaces
 * available, but execution stays closed. Deterministic account/position
 * mismatches are blocked because they could otherwise expose or operate on
 * assets belonging to a different wallet.
 *
 * Controlled send assets add a second invariant: POL must be the canonical
 * native Polygon position, while CTG/USDC/USDT must match the exact reviewed
 * contract address and decimals from the client registry. A token symbol alone
 * is never accepted as execution authority for a funded wallet.
 */
export function assessCanonicalWalletAssetAuthority(
  overview: CanonicalWalletOverview | null | undefined,
): WalletAssetAuthorityAssessment {
  if (!overview) {
    return result('read_only', 'ASSET_AUTHORITY_OVERVIEW_REQUIRED')
  }

  if (overview.identity?.status !== 'verified') {
    return result('read_only', 'ASSET_AUTHORITY_IDENTITY_NOT_VERIFIED')
  }

  let canonicalWalletAddress: string
  try {
    canonicalWalletAddress = resolveVerifiedPrimaryPrivyEvmWallet(
      overview.externalAccounts,
    ).address.trim().toLowerCase()
  } catch (error) {
    const blocked = error instanceof CanonicalIdentityError
    return result(
      blocked ? 'blocked' : 'read_only',
      'ASSET_AUTHORITY_CANONICAL_WALLET_UNAVAILABLE',
    )
  }

  if (!overview.capabilities.blockchainBalances) {
    return result(
      'read_only',
      'ASSET_AUTHORITY_BLOCKCHAIN_READ_DISABLED',
      canonicalWalletAddress,
    )
  }

  const portfolio = overview.blockchain
  if (!portfolio) {
    return result(
      'read_only',
      'ASSET_AUTHORITY_PORTFOLIO_REQUIRED',
      canonicalWalletAddress,
    )
  }

  if (!portfolio.accountAddress) {
    return result(
      'read_only',
      'ASSET_AUTHORITY_ACCOUNT_REQUIRED',
      canonicalWalletAddress,
      portfolio.positions.length,
    )
  }

  if (portfolio.accountAddress.trim().toLowerCase() !== canonicalWalletAddress) {
    return result(
      'blocked',
      'ASSET_AUTHORITY_ACCOUNT_MISMATCH',
      canonicalWalletAddress,
      portfolio.positions.length,
    )
  }

  const seenAssets = new Set<string>()
  let nonZeroPositionCount = 0

  for (const position of portfolio.positions) {
    if (position.accountAddress.trim().toLowerCase() !== canonicalWalletAddress) {
      return result(
        'blocked',
        'ASSET_AUTHORITY_POSITION_ACCOUNT_MISMATCH',
        canonicalWalletAddress,
        portfolio.positions.length,
        nonZeroPositionCount,
      )
    }

    const nativeShapeValid = position.assetKind === 'native' && position.assetAddress === null
    const erc20ShapeValid = position.assetKind === 'erc20' && position.assetAddress !== null
    if ((!nativeShapeValid && !erc20ShapeValid) || !RAW_BALANCE_RE.test(position.rawBalance)) {
      return result(
        'blocked',
        'ASSET_AUTHORITY_POSITION_SHAPE_INVALID',
        canonicalWalletAddress,
        portfolio.positions.length,
        nonZeroPositionCount,
      )
    }

    if (!controlledRegistryMatches(position)) {
      return result(
        'blocked',
        'ASSET_AUTHORITY_SUPPORTED_ASSET_REGISTRY_MISMATCH',
        canonicalWalletAddress,
        portfolio.positions.length,
        nonZeroPositionCount,
      )
    }

    const assetKey = position.assetKind === 'native'
      ? 'native'
      : `erc20:${position.assetAddress!.trim().toLowerCase()}`
    if (seenAssets.has(assetKey)) {
      return result(
        'blocked',
        'ASSET_AUTHORITY_POSITION_DUPLICATED',
        canonicalWalletAddress,
        portfolio.positions.length,
        nonZeroPositionCount,
      )
    }
    seenAssets.add(assetKey)

    if (BigInt(position.rawBalance) > 0n) nonZeroPositionCount += 1
  }

  if (portfolio.status !== 'available') {
    return result(
      'read_only',
      'ASSET_AUTHORITY_PORTFOLIO_NOT_AVAILABLE',
      canonicalWalletAddress,
      portfolio.positions.length,
      nonZeroPositionCount,
    )
  }

  return result(
    'ready',
    'ASSET_AUTHORITY_READY',
    canonicalWalletAddress,
    portfolio.positions.length,
    nonZeroPositionCount,
  )
}

/**
 * Read-model invariant used at the canonical query boundary. Transient
 * blockchain incompleteness/degradation remains readable, but deterministic
 * wallet/account inconsistencies are rejected before financial screens receive
 * the overview.
 */
export function assertCanonicalWalletAssetOwnership(
  overview: CanonicalWalletOverview,
): WalletAssetAuthorityAssessment {
  const assessment = assessCanonicalWalletAssetAuthority(overview)
  if (assessment.state === 'blocked') {
    throw new Error(assessment.code)
  }
  return assessment
}
