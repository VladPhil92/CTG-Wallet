import { describe, expect, it } from 'vitest'

import { ASSETS } from '@/constants'
import type {
  CanonicalWalletIntentAuthorizationResult,
} from '@/services/canonicalWalletApi'
import type { CanonicalWalletOverview } from '@/services/canonicalWalletOverview'
import type { WalletSendPreflightResult } from '@/services/walletSendPreflight'
import {
  assessCanonicalWalletSendExecutionReadiness,
  resolveCanonicalSendAssetBalance,
  WalletSendExecutionReadinessError,
} from '@/services/walletSendExecutionReadiness'
import {
  WALLET_INTENT_CONTRACT_VERSION,
  type CanonicalWalletIntent,
} from '@/services/walletIntentContract'

const canonicalWallet = '0x1111111111111111111111111111111111111111'
const otherWallet = '0x2222222222222222222222222222222222222222'
const destination = '0x3333333333333333333333333333333333333333'

function overview(overrides: Partial<CanonicalWalletOverview> = {}): CanonicalWalletOverview {
  return {
    version: 'ctg-wallet-overview-v2',
    asOf: '2026-09-01T04:30:00.000Z',
    user: { id: '6ce623fc-fb88-4f46-bb93-5306509c1eb1', kycStatus: 'verified' },
    balance: {
      accountId: 'wallet-account-1',
      currency: 'COP',
      availableBalanceCents: 100000,
      authority: 'ctg_ledger_v2',
      journalPostingEnabled: true,
      updatedAt: '2026-09-01T04:30:00.000Z',
    },
    identity: {
      provider: 'privy',
      status: 'verified',
      linkMode: 'legacy_preserve',
      linkedAt: '2026-09-01T04:00:00.000Z',
      verifiedAt: '2026-09-01T04:01:00.000Z',
    },
    externalAccounts: [{
      id: 'privy-evm-1',
      provider: 'privy',
      chainFamily: 'evm',
      accountKind: 'embedded',
      address: canonicalWallet,
      status: 'verified',
      isPrimary: true,
      legacyPreserved: true,
      verifiedAt: '2026-09-01T04:01:00.000Z',
    }],
    blockchain: {
      network: 'polygon',
      chainId: 137,
      accountAddress: canonicalWallet,
      status: 'available',
      reason: null,
      positions: [
        {
          authority: 'blockchain',
          network: 'polygon',
          chainId: 137,
          accountAddress: canonicalWallet,
          assetKind: 'native',
          assetAddress: null,
          symbol: 'POL',
          decimals: 18,
          rawBalance: '5000000000000000000',
          formattedBalance: '5',
        },
        {
          authority: 'blockchain',
          network: 'polygon',
          chainId: 137,
          accountAddress: canonicalWallet,
          assetKind: 'erc20',
          assetAddress: ASSETS.USDC.contractAddress.toLowerCase(),
          symbol: 'USDC',
          decimals: 6,
          rawBalance: '12500000',
          formattedBalance: '12.5',
        },
      ],
      asOf: '2026-09-01T04:30:00.000Z',
    },
    activity: [],
    capabilities: {
      copBalanceRead: true,
      walletIdentityRead: true,
      activityRead: true,
      journalPosting: true,
      moneyMovement: false,
      blockchainBalances: true,
      investmentPositions: false,
      copTopUp: false,
    },
    ...overrides,
  }
}

function intent(overrides: Partial<CanonicalWalletIntent> = {}): CanonicalWalletIntent {
  return {
    version: WALLET_INTENT_CONTRACT_VERSION,
    id: '3ff3bba5-c51d-4bcf-9500-36be07e30ef8',
    canonicalUserId: '6ce623fc-fb88-4f46-bb93-5306509c1eb1',
    idempotencyKey: 'wallet-send-execution-readiness-000001',
    kind: 'crypto_send',
    status: 'authorized',
    rail: 'polygon',
    chainId: 137,
    assetSymbol: 'USDC',
    amountBaseUnits: '1000000',
    amountCents: null,
    destinationAddress: destination,
    txHash: null,
    externalReference: null,
    replacedByReference: null,
    createdAt: '2026-09-01T04:20:00.000Z',
    updatedAt: '2026-09-01T04:21:00.000Z',
    settledAt: null,
    ...overrides,
  }
}

function authorization(overrides: Partial<CanonicalWalletIntentAuthorizationResult> = {}): CanonicalWalletIntentAuthorizationResult {
  return {
    version: 'ctg-wallet-authorization-v1',
    intent: intent(),
    replayed: false,
    authorizedAt: '2026-09-01T04:21:00.000Z',
    authorizedWalletAddress: canonicalWallet,
    simulationDigestSha256: 'a'.repeat(64),
    ...overrides,
  }
}

function preflight(overrides: Partial<WalletSendPreflightResult['evidence']> = {}): WalletSendPreflightResult {
  return {
    evidence: {
      version: 'ctg-wallet-simulation-v1',
      intentId: intent().id,
      canonicalUserId: intent().canonicalUserId,
      chainId: 137,
      from: canonicalWallet,
      to: destination,
      assetSymbol: 'USDC',
      amountBaseUnits: '1000000',
      transaction: {
        to: ASSETS.USDC.contractAddress.toLowerCase(),
        value: '0',
        data: '0xa9059cbb',
      },
      blockNumber: 76000000,
      estimatedGas: '70000',
      quotedMaxFeePerGas: '30000000000',
      requiredNativeReserve: '2100000000000000',
      observedNativeBalance: '5000000000000000000',
      callResult: '0x' + '0'.repeat(63) + '1',
      ...overrides,
    },
    simulationDigestSha256: 'b'.repeat(64),
  }
}

describe('controlled wallet send execution readiness', () => {
  it('certifies an authorized send only when funded canonical balance, wallet and preflight agree', () => {
    const readiness = assessCanonicalWalletSendExecutionReadiness(
      overview(),
      authorization(),
      preflight(),
      [canonicalWallet],
    )

    expect(readiness.state).toBe('ready')
    expect(readiness.executable).toBe(true)
    expect(readiness.code).toBe('SEND_EXECUTION_READY')
    expect(readiness.canonicalRawBalance).toBe('12500000')
    expect(readiness.requestedRawAmount).toBe('1000000')
  })

  it('derives send balance from canonical raw units instead of trusting display text', () => {
    const canonical = overview()
    canonical.blockchain!.positions[1] = {
      ...canonical.blockchain!.positions[1],
      formattedBalance: '999999999',
    }

    const balance = resolveCanonicalSendAssetBalance(canonical, 'USDC')
    expect(balance.rawBalance).toBe('12500000')
    expect(balance.formattedBalance).toBe('12.5')
  })

  it('blocks a token symbol that points to an unreviewed contract', () => {
    const canonical = overview()
    canonical.blockchain!.positions[1] = {
      ...canonical.blockchain!.positions[1],
      assetAddress: '0x4444444444444444444444444444444444444444',
    }

    expect(() => resolveCanonicalSendAssetBalance(canonical, 'USDC')).toThrowError(
      new WalletSendExecutionReadinessError('SEND_EXECUTION_ASSET_REGISTRY_MISMATCH'),
    )
  })

  it('blocks execution when the canonical funded balance is below the authorized amount', () => {
    const readiness = assessCanonicalWalletSendExecutionReadiness(
      overview(),
      authorization({ intent: intent({ amountBaseUnits: '13000000' }) }),
      preflight({ amountBaseUnits: '13000000' }),
      [canonicalWallet],
    )

    expect(readiness.executable).toBe(false)
    expect(readiness.code).toBe('SEND_EXECUTION_BALANCE_INSUFFICIENT')
  })

  it('blocks execution when the active embedded wallet differs from the canonical funded wallet', () => {
    const readiness = assessCanonicalWalletSendExecutionReadiness(
      overview(),
      authorization(),
      preflight(),
      [otherWallet],
    )

    expect(readiness.executable).toBe(false)
    expect(readiness.code).toBe('SEND_EXECUTION_WALLET_MISMATCH')
  })

  it('blocks stale or unrelated preflight evidence even when server authorization exists', () => {
    const readiness = assessCanonicalWalletSendExecutionReadiness(
      overview(),
      authorization(),
      preflight({ amountBaseUnits: '2000000' }),
      [canonicalWallet],
    )

    expect(readiness.executable).toBe(false)
    expect(readiness.code).toBe('SEND_EXECUTION_PREFLIGHT_MISMATCH')
  })

  it('fails closed when more than one embedded Privy wallet is active', () => {
    const readiness = assessCanonicalWalletSendExecutionReadiness(
      overview(),
      authorization(),
      preflight(),
      [canonicalWallet, otherWallet],
    )

    expect(readiness.executable).toBe(false)
    expect(readiness.code).toBe('SEND_EXECUTION_EMBEDDED_WALLET_AMBIGUOUS')
  })
})
