import { describe, expect, it } from 'vitest'

import { summarizeWalletSendPreflight } from '../walletSendPresentation'
import type { WalletSendPreflightResult } from '../walletSendPreflight'

function preflight(overrides: Partial<WalletSendPreflightResult['evidence']> = {}): WalletSendPreflightResult {
  return {
    simulationDigestSha256: 'a'.repeat(64),
    evidence: {
      version: 'ctg-wallet-simulation-v1',
      intentId: '3ff3bba5-c51d-4bcf-9500-36be07e30ef8',
      canonicalUserId: '6ce623fc-fb88-4f46-bb93-5306509c1eb1',
      chainId: 137,
      from: '0x1111111111111111111111111111111111111111',
      to: '0x2222222222222222222222222222222222222222',
      assetSymbol: 'USDC',
      amountBaseUnits: '1000000',
      transaction: {
        to: '0x3333333333333333333333333333333333333333',
        value: '0',
        data: '0xa9059cbb',
      },
      blockNumber: 77_000_000,
      estimatedGas: '50000',
      quotedMaxFeePerGas: '30000000000',
      requiredNativeReserve: '1500000000000000',
      observedNativeBalance: '10000000000000000',
      callResult: '0x',
      ...overrides,
    },
  }
}

describe('wallet send human-readable safety summary', () => {
  it('formats Polygon gas diagnostics without changing the simulation contract', () => {
    const summary = summarizeWalletSendPreflight(preflight())

    expect(summary).toEqual({
      blockNumber: 77_000_000,
      estimatedGasUnits: '50000',
      maxFeePerGasGwei: '30',
      estimatedNetworkFeePol: '0.0015',
      requiredNativeReservePol: '0.0015',
      observedNativeBalancePol: '0.01',
      nativeHeadroomPol: '0.0085',
      lowNativeReserve: false,
    })
  })

  it('warns when the post-transaction POL headroom is below one additional quoted fee', () => {
    const summary = summarizeWalletSendPreflight(preflight({
      observedNativeBalance: '2000000000000000',
    }))

    expect(summary.nativeHeadroomPol).toBe('0.0005')
    expect(summary.lowNativeReserve).toBe(true)
  })

  it('fails closed if presentation receives evidence that cannot cover the required reserve', () => {
    expect(() => summarizeWalletSendPreflight(preflight({
      observedNativeBalance: '1000000000000000',
    }))).toThrow('PREFLIGHT_PRESENTATION_EVIDENCE_INVALID')
  })
})
