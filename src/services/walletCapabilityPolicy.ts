import type { CanonicalWalletOverview } from '@/services/canonicalWalletOverview'

export type WalletCapabilityId =
  | 'cop_top_up'
  | 'receive_crypto'
  | 'send_crypto'
  | 'swap_crypto'
  | 'offramp_crypto'
  | 'buy_crypto'

export type WalletCapabilityAvailability =
  | 'enabled'
  | 'controlled'
  | 'read_only'
  | 'unavailable'

export interface WalletCapabilityDecision {
  id: WalletCapabilityId
  availability: WalletCapabilityAvailability
  reason: string
}

export interface WalletCapabilityPolicy {
  copTopUp: WalletCapabilityDecision
  receiveCrypto: WalletCapabilityDecision
  sendCrypto: WalletCapabilityDecision
  swapCrypto: WalletCapabilityDecision
  offrampCrypto: WalletCapabilityDecision
  buyCrypto: WalletCapabilityDecision
}

interface CapabilityPolicyOptions {
  canaryBuild?: boolean
  broadcastEnabled?: boolean
}

function hasVerifiedPrimaryEvmAccount(overview: CanonicalWalletOverview | undefined): boolean {
  return Boolean(
    overview?.externalAccounts.some(account =>
      account.chainFamily === 'evm'
      && account.provider === 'privy'
      && account.isPrimary
      && account.status === 'verified',
    ),
  )
}

/**
 * Product-facing capability policy.
 *
 * The CTG One overview contract is the authoritative source for runtime
 * capabilities. Client build flags may narrow access further (for example a
 * controlled crypto-send canary) but must never widen a server capability.
 *
 * Quote-only/read-only surfaces are allowed to explain future functionality,
 * but they must not mutate balances, fabricate confirmed transactions or imply
 * that a financial rail is available when CTG One has not certified it.
 * CTG One is authoritative for product capabilities. Client build flags may
 * narrow access further for a reviewed canary but must never widen a server
 * capability. Read-only surfaces may explain future functionality, but they
 * must not mutate canonical balances, fabricate financial evidence, or imply
 * that an unreviewed rail is production-ready.
 */
export function resolveWalletCapabilityPolicy(
  overview: CanonicalWalletOverview | undefined,
  options: CapabilityPolicyOptions = {},
): WalletCapabilityPolicy {
  const canaryBuild = options.canaryBuild === true
  const broadcastEnabled = options.broadcastEnabled === true
  const verifiedPrimaryEvm = hasVerifiedPrimaryEvmAccount(overview)

  const copTopUpEnabled = Boolean(
    overview?.capabilities.copTopUp
    && overview.copTopUp
    && overview.user.kycStatus === 'verified',
  )

  const receiveEnabled = Boolean(
    overview?.capabilities.walletIdentityRead
    && verifiedPrimaryEvm,
  )

  const sendControlled = Boolean(
    canaryBuild
    && overview
    && verifiedPrimaryEvm,
  )

  return {
    copTopUp: {
      id: 'cop_top_up',
      availability: copTopUpEnabled ? 'enabled' : 'unavailable',
      reason: copTopUpEnabled
        ? 'Recarga COP habilitada por CTG One con KYC, evidencia y conciliación.'
        : 'La recarga COP permanece cerrada hasta que CTG One la publique para esta identidad.',
    },
    receiveCrypto: {
      id: 'receive_crypto',
      availability: receiveEnabled ? 'enabled' : 'unavailable',
      reason: receiveEnabled
        ? 'Dirección EVM primaria verificada por CTG One.'
        ? 'Dirección EVM primaria verificada por CTG One; la superficie de recepción queda restringida a Polygon.'
        : 'Se requiere una dirección EVM primaria verificada por CTG One.',
    },
    sendCrypto: {
      id: 'send_crypto',
      availability: sendControlled ? 'controlled' : 'unavailable',
      reason: sendControlled
        ? broadcastEnabled
          ? 'Canary controlado habilitado; cada envío sigue sujeto a preflight, autorización y guardrails server-side.'
          : 'Canary de preparación habilitado; el broadcast continúa bloqueado por el kill-switch del cliente.'
        : 'El envío crypto público no está habilitado. CTG One mantiene moneyMovement cerrado y el cliente no puede ampliarlo.',
          ? 'Canary controlado habilitado; cada envío sigue sujeto a informed signing, preflight, autorización y guardrails server-side.'
          : 'Canary de preparación habilitado; el broadcast continúa bloqueado por el kill-switch del cliente.'
        : 'El envío crypto público no está habilitado. El cliente no puede ampliar los guardrails server-side de CTG One.',
    },
    swapCrypto: {
      id: 'swap_crypto',
      availability: 'read_only',
      reason: 'Swap disponible únicamente como cotización ilustrativa; no existe todavía un lifecycle canónico ejecutable.',
      reason: 'Swap disponible únicamente como cotización; no existe todavía un lifecycle canónico ejecutable.',
    },
    offrampCrypto: {
      id: 'offramp_crypto',
      availability: 'unavailable',
      reason: 'Retiro a banco no habilitado: no existe un intent, proveedor y reconciliación canónicos certificados por CTG One.',
    },
    buyCrypto: {
      id: 'buy_crypto',
      availability: 'unavailable',
      reason: 'Compra de crypto por tercero no habilitada como capability canónica. Use Recargar Saldo CTG cuando esté disponible.',
    },
  }
}
