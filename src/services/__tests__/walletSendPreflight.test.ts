import { describe, expect, it } from 'vitest'

import { ASSETS } from '@/constants'
import {
  WalletSendPreflightError,
  buildWalletSendSimulationPlan,
} from '../walletSendPreflight'
import {
  WALLET_INTENT_CONTRACT_VERSION,
  type CanonicalWalletIntent,
} from '../walletIntentContract'

const canonicalWallet = '0x1111111111111111111111111111111111111111'
const destination = '0x2222222222222222222222222222222222222222'

function intent(overrides: Partial<CanonicalWalletIntent> = {}): CanonicalWalletIntent {
  return {
    version: WALLET_INTENT_CONTRACT_VERSION,
    id: '3ff3bba5-c51d-4bcf-9500-36be07e30ef8',
    canonicalUserId: '6ce623fc-fb88-4f46-bb93-5306509c1eb1',
    idempotencyKey: 'wallet-send-preflight-000001',
    kind: 'crypto_send',
    status: 'created',
    rail: 'polygon',
    chainId: 137,
    assetSymbol: 'USDC',
    amountBaseUnits: '1000000',
    amountCents: null,
    destinationAddress: destination,
    txHash: null,
    externalReference: null,
    replacedByReference: null,
    createdAt: '2026-08-30T13:00:00.000Z',
    updatedAt: '2026-08-30T13:00:00.000Z',
    settledAt: null,
    ...overrides,
  }
}

function expectPreflightCode(fn: () => unknown, code: string) {
  try {
    fn()
    throw new Error(`expected ${code}`)
  } catch (error) {
    expect(error).toBeInstanceOf(WalletSendPreflightError)
    expect((error as WalletSendPreflightError).code).toBe(code)
  }
}

describe('wallet send preflight plan', () => {
  it('builds the exact native POL transaction without a signer', () => {
    const plan = buildWalletSendSimulationPlan(
      intent({ assetSymbol: 'POL', amountBaseUnits: '250000000000000000' }),
      canonicalWallet,
      canonicalWallet,
    )

    expect(plan).toMatchObject({
      version: 'ctg-wallet-simulation-v1',
      chainId: 137,
      from: canonicalWallet,
      to: destination,
      assetSymbol: 'POL',
      amountBaseUnits: '250000000000000000',
      transaction: {
        to: destination,
        value: '250000000000000000',
        data: '0x',
      },
    })
  })

  it('encodes an exact USDC transfer against the canonical Polygon contract', () => {
    const plan = buildWalletSendSimulationPlan(intent(), canonicalWallet, canonicalWallet)

    expect(plan.transaction.to).toBe(ASSETS.USDC.contractAddress.toLowerCase())
    expect(plan.transaction.value).toBe('0')
    expect(plan.transaction.data.startsWith('0xa9059cbb')).toBe(true)
    expect(plan.transaction.data.toLowerCase()).toContain(destination.slice(2).toLowerCase().padStart(64, '0'))
    expect(plan.transaction.data.toLowerCase()).toContain(BigInt(1_000_000).toString(16).padStart(64, '0'))
  })

  it('fails closed when the active Privy wallet differs from the canonical wallet', () => {
    expect(() => buildWalletSendSimulationPlan(
      intent(),
      canonicalWallet,
      '0x3333333333333333333333333333333333333333',
    )).toThrow('The active Privy wallet does not match the canonical CTG wallet')
  })

  it('refuses to simulate an intent that is no longer in created state', () => {
    expectPreflightCode(
      () => buildWalletSendSimulationPlan(
        intent({ status: 'authorized' }),
        canonicalWallet,
        canonicalWallet,
      ),
      'PREFLIGHT_INTENT_NOT_SIMULATABLE',
    )
  })

  it('refuses unsupported assets even when the generic intent contract can represent them', () => {
    expectPreflightCode(
      () => buildWalletSendSimulationPlan(
        intent({ assetSymbol: 'WETH' }),
        canonicalWallet,
        canonicalWallet,
      ),
      'PREFLIGHT_ASSET_UNSUPPORTED',
    )
  })
})
