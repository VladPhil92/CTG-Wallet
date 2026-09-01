import { resolveVerifiedPrimaryPrivyEvmWallet } from '@/services/canonicalIdentity'
import {
  getCanonicalCopTopUpHandoffUrl,
} from '@/services/canonicalWalletApi'
import type {
  CanonicalCopTopUpRail,
  CanonicalWalletOverview,
} from '@/services/canonicalWalletOverview'

export const COP_TOP_UP_READINESS_VERSION = 'ctg-wallet-cop-topup-readiness-v1' as const

export type CopTopUpReadinessCheckKey =
  | 'canonical_overview'
  | 'kyc'
  | 'canonical_identity'
  | 'primary_wallet'
  | 'cop_topup_capability'
  | 'payment_rails'
  | 'web_handoff'
  | 'pwa_money_boundary'

export type CopTopUpReadinessStatus = 'pass' | 'blocked'

export interface CopTopUpReadinessCheck {
  key: CopTopUpReadinessCheckKey
  label: string
  status: CopTopUpReadinessStatus
  detail: string
}

export interface CopTopUpReadiness {
  version: typeof COP_TOP_UP_READINESS_VERSION
  ready: boolean
  handoffUrl: string | null
  rails: readonly CanonicalCopTopUpRail[]
  checks: readonly CopTopUpReadinessCheck[]
  blockingCodes: readonly CopTopUpReadinessCheckKey[]
}

const pass = (
  key: CopTopUpReadinessCheckKey,
  label: string,
  detail: string,
): CopTopUpReadinessCheck => ({ key, label, status: 'pass', detail })

const blocked = (
  key: CopTopUpReadinessCheckKey,
  label: string,
  detail: string,
): CopTopUpReadinessCheck => ({ key, label, status: 'blocked', detail })

function isCanonicalTopUpHandoffUrl(value: string | null): value is string {
  if (!value) return false
  try {
    const url = new URL(value)
    return (
      url.protocol === 'https:' &&
      url.origin === 'https://ctgone.com' &&
      url.pathname === '/dashboard/depositos' &&
      url.username === '' &&
      url.password === ''
    )
  } catch {
    return false
  }
}

/**
 * Fail-closed preflight for the first controlled COP top-up journey.
 *
 * CTG Wallet never credits money and never uploads payment evidence itself.
 * This gate only permits a handoff to the canonical CTG One Web deposit flow
 * after the authenticated read model, KYC and verified primary Privy wallet all
 * agree. CTG One Web remains the sole submission surface; the server-side
 * two-person verification/reconciliation boundary remains authoritative.
 */
export function buildCopTopUpReadiness(
  overview: CanonicalWalletOverview | null,
): CopTopUpReadiness {
  const checks: CopTopUpReadinessCheck[] = []
  const rails = overview?.copTopUp?.rails ?? []

  if (!overview) {
    checks.push(blocked(
      'canonical_overview',
      'Estado canónico',
      'CTG One debe entregar el Wallet Overview autenticado antes de preparar una recarga.',
    ))
  } else {
    checks.push(pass(
      'canonical_overview',
      'Estado canónico',
      'El saldo y las capacidades provienen del Wallet Overview de CTG One.',
    ))
  }

  checks.push(
    overview?.user.kycStatus === 'verified'
      ? pass('kyc', 'KYC', 'La identidad regulatoria del usuario está verificada.')
      : blocked('kyc', 'KYC', 'La recarga COP exige KYC verificado.'),
  )

  checks.push(
    overview?.identity?.status === 'verified'
      ? pass('canonical_identity', 'Identidad de wallet', 'La identidad canónica de wallet está verificada.')
      : blocked('canonical_identity', 'Identidad de wallet', 'La wallet debe estar vinculada y verificada antes de iniciar una recarga.'),
  )

  let primaryWalletReady = false
  if (overview?.identity?.status === 'verified') {
    try {
      const wallet = resolveVerifiedPrimaryPrivyEvmWallet(overview.externalAccounts)
      primaryWalletReady = wallet.status === 'verified' && wallet.isPrimary
    } catch {
      primaryWalletReady = false
    }
  }
  checks.push(
    primaryWalletReady
      ? pass('primary_wallet', 'Wallet primaria', 'CTG One registra una única wallet Privy EVM primaria y verificada.')
      : blocked('primary_wallet', 'Wallet primaria', 'Se requiere exactamente una wallet Privy EVM primaria verificada.'),
  )

  const capabilityReady = Boolean(overview?.capabilities.copTopUp && overview.copTopUp)
  checks.push(
    capabilityReady
      ? pass('cop_topup_capability', 'Capacidad de recarga', 'CTG One habilitó explícitamente la capacidad de recarga COP para esta cuenta.')
      : blocked('cop_topup_capability', 'Capacidad de recarga', 'CTG One todavía no habilita recarga COP para esta cuenta.'),
  )

  const railsReady = rails.length > 0 && rails.every(rail => rail === 'bank_transfer' || rail === 'bre_b_qr')
  checks.push(
    railsReady
      ? pass('payment_rails', 'Riel de pago', `Rieles disponibles: ${rails.join(', ')}.`)
      : blocked('payment_rails', 'Riel de pago', 'No existe un riel COP canónico disponible para el piloto.'),
  )

  const handoffCandidate = overview ? getCanonicalCopTopUpHandoffUrl(overview) : null
  const handoffReady = isCanonicalTopUpHandoffUrl(handoffCandidate)
  checks.push(
    handoffReady
      ? pass('web_handoff', 'Handoff CTG One Web', 'La recarga se abrirá exclusivamente en https://ctgone.com/dashboard/depositos.')
      : blocked('web_handoff', 'Handoff CTG One Web', 'El destino de recarga no coincide con el origen canónico de CTG One.'),
  )

  const pwaMoneyBoundaryReady = overview?.capabilities.moneyMovement === false
  checks.push(
    pwaMoneyBoundaryReady
      ? pass('pwa_money_boundary', 'Boundary financiero', 'La PWA no puede acreditar dinero; sólo CTG One Web y el backend financiero procesan la recarga.')
      : blocked('pwa_money_boundary', 'Boundary financiero', 'La PWA no debe adquirir autoridad de movimiento de dinero durante este piloto.'),
  )

  const blockingCodes = checks
    .filter(check => check.status === 'blocked')
    .map(check => check.key)

  return {
    version: COP_TOP_UP_READINESS_VERSION,
    ready: blockingCodes.length === 0,
    handoffUrl: blockingCodes.length === 0 ? handoffCandidate : null,
    rails,
    checks,
    blockingCodes,
  }
}
