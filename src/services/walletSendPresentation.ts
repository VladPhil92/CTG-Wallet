import { formatUnits } from 'ethers'

import type { WalletSendPreflightResult } from '@/services/walletSendPreflight'

export interface WalletSendSafetySummary {
  blockNumber: number
  estimatedGasUnits: string
  maxFeePerGasGwei: string
  estimatedNetworkFeePol: string
  requiredNativeReservePol: string
  observedNativeBalancePol: string
  nativeHeadroomPol: string
  lowNativeReserve: boolean
}

function compactDecimal(value: string, maxFractionDigits: number): string {
  const [whole, fraction = ''] = value.split('.')
  const compactFraction = fraction.slice(0, maxFractionDigits).replace(/0+$/, '')
  return compactFraction ? `${whole}.${compactFraction}` : whole
}

/**
 * Converts read-only Polygon simulation evidence into display-only diagnostics.
 * This summary is never authorization evidence and must never be submitted to
 * CTG One as a replacement for its independent trusted simulation.
 */
export function summarizeWalletSendPreflight(
  result: WalletSendPreflightResult,
): WalletSendSafetySummary {
  const evidence = result.evidence
  const estimatedGas = BigInt(evidence.estimatedGas)
  const maxFeePerGas = BigInt(evidence.quotedMaxFeePerGas)
  const requiredNativeReserve = BigInt(evidence.requiredNativeReserve)
  const observedNativeBalance = BigInt(evidence.observedNativeBalance)

  if (
    estimatedGas <= 0n
    || maxFeePerGas <= 0n
    || requiredNativeReserve < 0n
    || observedNativeBalance < requiredNativeReserve
  ) {
    throw new Error('PREFLIGHT_PRESENTATION_EVIDENCE_INVALID')
  }

  const estimatedNetworkFee = estimatedGas * maxFeePerGas
  const nativeHeadroom = observedNativeBalance - requiredNativeReserve

  return {
    blockNumber: evidence.blockNumber,
    estimatedGasUnits: estimatedGas.toString(),
    maxFeePerGasGwei: compactDecimal(formatUnits(maxFeePerGas, 9), 4),
    estimatedNetworkFeePol: compactDecimal(formatUnits(estimatedNetworkFee, 18), 8),
    requiredNativeReservePol: compactDecimal(formatUnits(requiredNativeReserve, 18), 8),
    observedNativeBalancePol: compactDecimal(formatUnits(observedNativeBalance, 18), 8),
    nativeHeadroomPol: compactDecimal(formatUnits(nativeHeadroom, 18), 8),
    // Warn when completing this transaction would leave less native POL than
    // one additional transaction at the currently quoted worst-case fee.
    lowNativeReserve: nativeHeadroom < estimatedNetworkFee,
  }
}
