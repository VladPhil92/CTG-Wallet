import {
  assertCanonicalWalletAddress,
  CanonicalIdentityError,
  resolveVerifiedPrimaryPrivyEvmWallet,
} from '@/services/canonicalIdentity'
import type { CanonicalWalletOverview } from '@/services/canonicalWalletOverview'

export type WalletParityCheckStatus = 'pass' | 'pending' | 'blocked'

export type WalletParityCheckKey =
  | 'canonical_session'
  | 'device_unlock'
  | 'canonical_read_model'
  | 'privy_session'
  | 'canonical_identity'
  | 'embedded_wallet_parity'
  | 'legacy_link_rollout'

export interface WalletParityCheck {
  key: WalletParityCheckKey
  label: string
  status: WalletParityCheckStatus
  detail: string
}

export interface WalletParityReadinessInput {
  canonicalAuthenticated: boolean
  hasLocalPin: boolean
  isLocalWalletLocked: boolean
  overviewState: 'idle' | 'pending' | 'ready' | 'error'
  overview: CanonicalWalletOverview | null
  privyReady: boolean
  privyAuthenticated: boolean
  embeddedPrivyWalletAddresses: readonly string[]
  identityLinkFeatureEnabled: boolean
  /**
   * Must be true only after the server-issued CTG One principal-binding proof
   * has been fetched and verified against the active Privy principal and EVM
   * address. Omission is intentionally fail-closed.
   */
  canonicalIdentityProofVerified?: boolean
}

export interface WalletParityReadiness {
  version: 'ctg-wallet-parity-readiness-v1'
  checks: readonly WalletParityCheck[]
  readParityReady: boolean
  identityParityReady: boolean
  legacyLinkAttemptEligible: boolean
  blockingCodes: readonly WalletParityCheckKey[]
}

const pass = (key: WalletParityCheckKey, label: string, detail: string): WalletParityCheck => ({
  key,
  label,
  status: 'pass',
  detail,
})

const pending = (key: WalletParityCheckKey, label: string, detail: string): WalletParityCheck => ({
  key,
  label,
  status: 'pending',
  detail,
})

const blocked = (key: WalletParityCheckKey, label: string, detail: string): WalletParityCheck => ({
  key,
  label,
  status: 'blocked',
  detail,
})

function canonicalIdentityCheck(overview: CanonicalWalletOverview | null): WalletParityCheck {
  const identity = overview?.identity ?? null
  if (!identity) {
    return pending(
      'canonical_identity',
      'Identidad canónica',
      'CTG One todavía no registra una identidad de wallet vinculada.',
    )
  }
  if (identity.status === 'revoked') {
    return blocked(
      'canonical_identity',
      'Identidad canónica',
      'La identidad canónica está revocada y requiere revisión de operador.',
    )
  }
  if (identity.status !== 'verified') {
    return pending(
      'canonical_identity',
      'Identidad canónica',
      'La identidad existe, pero aún no está verificada por CTG One.',
    )
  }
  return pass(
    'canonical_identity',
    'Identidad canónica',
    'CTG One reporta una identidad de wallet verificada.',
  )
}

function embeddedWalletParityCheck(
  overview: CanonicalWalletOverview | null,
  embeddedPrivyWalletAddresses: readonly string[],
): WalletParityCheck {
  if (overview?.identity?.status !== 'verified') {
    return pending(
      'embedded_wallet_parity',
      'Paridad de wallet Privy',
      'La comparación de direcciones espera a que la identidad canónica esté verificada.',
    )
  }

  if (embeddedPrivyWalletAddresses.length === 0) {
    return blocked(
      'embedded_wallet_parity',
      'Paridad de wallet Privy',
      'No hay una wallet EVM embebida de Privy activa para comparar con CTG One.',
    )
  }

  if (embeddedPrivyWalletAddresses.length > 1) {
    return blocked(
      'embedded_wallet_parity',
      'Paridad de wallet Privy',
      'Hay más de una wallet Privy embebida activa; la selección debe revisarse antes de firmar.',
    )
  }

  try {
    const canonicalWallet = resolveVerifiedPrimaryPrivyEvmWallet(overview.externalAccounts)
    assertCanonicalWalletAddress(embeddedPrivyWalletAddresses[0], canonicalWallet.address)
    return pass(
      'embedded_wallet_parity',
      'Paridad de wallet Privy',
      'La wallet Privy activa coincide exactamente con la wallet primaria verificada por CTG One.',
    )
  } catch (error) {
    const code = error instanceof CanonicalIdentityError ? error.code : 'CANONICAL_WALLET_UNAVAILABLE'
    return blocked(
      'embedded_wallet_parity',
      'Paridad de wallet Privy',
      `La comparación determinística de wallet falló (${code}).`,
    )
const pass = (key: WalletParityCheckKey, label: string, detail: string): WalletParityCheck => ({ key, label, status: 'pass', detail })
const pending = (key: WalletParityCheckKey, label: string, detail: string): WalletParityCheck => ({ key, label, status: 'pending', detail })
const blocked = (key: WalletParityCheckKey, label: string, detail: string): WalletParityCheck => ({ key, label, status: 'blocked', detail })

function canonicalIdentityCheck(overview: CanonicalWalletOverview | null): WalletParityCheck {
  const identity = overview?.identity ?? null
  if (!identity) return pending('canonical_identity', 'Identidad canónica', 'CTG One todavía no registra una identidad de wallet vinculada.')
  if (identity.status === 'revoked') return blocked('canonical_identity', 'Identidad canónica', 'La identidad canónica está revocada y requiere revisión de operador.')
  if (identity.status !== 'verified') return pending('canonical_identity', 'Identidad canónica', 'La identidad existe, pero aún no está verificada por CTG One.')
  return pass('canonical_identity', 'Identidad canónica', 'CTG One reporta una identidad de wallet verificada.')
}

function embeddedWalletParityCheck(overview: CanonicalWalletOverview | null, embeddedPrivyWalletAddresses: readonly string[]): WalletParityCheck {
  if (overview?.identity?.status !== 'verified') return pending('embedded_wallet_parity', 'Paridad de wallet Privy', 'La comparación de direcciones espera a que la identidad canónica esté verificada.')
  if (embeddedPrivyWalletAddresses.length === 0) return blocked('embedded_wallet_parity', 'Paridad de wallet Privy', 'No hay una wallet EVM embebida de Privy activa para comparar con CTG One.')
  if (embeddedPrivyWalletAddresses.length > 1) return blocked('embedded_wallet_parity', 'Paridad de wallet Privy', 'Hay más de una wallet Privy embebida activa; la selección debe revisarse antes de firmar.')
  try {
    const canonicalWallet = resolveVerifiedPrimaryPrivyEvmWallet(overview.externalAccounts)
    assertCanonicalWalletAddress(embeddedPrivyWalletAddresses[0], canonicalWallet.address)
    return pass('embedded_wallet_parity', 'Paridad de wallet Privy', 'La wallet Privy activa coincide exactamente con la wallet primaria verificada por CTG One.')
  } catch (error) {
    const code = error instanceof CanonicalIdentityError ? error.code : 'CANONICAL_WALLET_UNAVAILABLE'
    return blocked('embedded_wallet_parity', 'Paridad de wallet Privy', `La comparación determinística de wallet falló (${code}).`)
  }
}

export function buildWalletParityReadiness(input: WalletParityReadinessInput): WalletParityReadiness {
  const checks: WalletParityCheck[] = []

  checks.push(
    input.canonicalAuthenticated
      ? pass('canonical_session', 'Sesión CTG One', 'La sesión canónica está autenticada.')
      : blocked('canonical_session', 'Sesión CTG One', 'Se requiere una sesión CTG One autenticada.'),
  )

  checks.push(
    input.hasLocalPin && !input.isLocalWalletLocked
      ? pass('device_unlock', 'Desbloqueo local', 'El PIN local existe y este dispositivo está desbloqueado.')
      : blocked('device_unlock', 'Desbloqueo local', 'El PIN local debe estar configurado y desbloqueado antes de leer datos financieros.'),
  )

  if (input.overviewState === 'ready' && input.overview) {
    checks.push(pass('canonical_read_model', 'Read model canónico', 'Wallet Overview V2 está cargado desde CTG One.'))
  } else if (input.overviewState === 'error') {
    checks.push(blocked('canonical_read_model', 'Read model canónico', 'CTG One no pudo entregar el Wallet Overview canónico.'))
  } else {
    checks.push(pending('canonical_read_model', 'Read model canónico', 'Wallet Overview V2 aún no está disponible para esta sesión.'))
  }

  checks.push(
    input.privyReady && input.privyAuthenticated
      ? pass('privy_session', 'Sesión Privy', 'La custodia Privy está inicializada y autenticada.')
      : pending('privy_session', 'Sesión Privy', 'La sesión Privy derivada de CTG One todavía no está autenticada.'),
  )

  checks.push(canonicalIdentityCheck(input.overview))
  checks.push(embeddedWalletParityCheck(input.overview, input.embeddedPrivyWalletAddresses))

  checks.push(
    input.identityLinkFeatureEnabled
      ? pass('legacy_link_rollout', 'Rollout de vínculo legacy', 'El boundary explícito de vinculación está habilitado para validación controlada.')
      : pending('legacy_link_rollout', 'Rollout de vínculo legacy', 'El vínculo legacy permanece cerrado intencionalmente hasta contar con evidencia de servidor verificable.'),
  )

  const status = new Map(checks.map(check => [check.key, check.status]))
  const readParityReady =
    status.get('canonical_session') === 'pass' &&
    status.get('device_unlock') === 'pass' &&
    status.get('canonical_read_model') === 'pass'

  checks.push(input.canonicalAuthenticated ? pass('canonical_session', 'Sesión CTG One', 'La sesión canónica está autenticada.') : blocked('canonical_session', 'Sesión CTG One', 'Se requiere una sesión CTG One autenticada.'))
  checks.push(input.hasLocalPin && !input.isLocalWalletLocked ? pass('device_unlock', 'Desbloqueo local', 'El PIN local existe y este dispositivo está desbloqueado.') : blocked('device_unlock', 'Desbloqueo local', 'El PIN local debe estar configurado y desbloqueado antes de leer datos financieros.'))
  if (input.overviewState === 'ready' && input.overview) checks.push(pass('canonical_read_model', 'Read model canónico', 'Wallet Overview V2 está cargado desde CTG One.'))
  else if (input.overviewState === 'error') checks.push(blocked('canonical_read_model', 'Read model canónico', 'CTG One no pudo entregar el Wallet Overview canónico.'))
  else checks.push(pending('canonical_read_model', 'Read model canónico', 'Wallet Overview V2 aún no está disponible para esta sesión.'))
  checks.push(input.privyReady && input.privyAuthenticated ? pass('privy_session', 'Sesión Privy', 'La custodia Privy está inicializada y autenticada.') : pending('privy_session', 'Sesión Privy', 'La sesión Privy derivada de CTG One todavía no está autenticada.'))
  checks.push(canonicalIdentityCheck(input.overview))
  checks.push(embeddedWalletParityCheck(input.overview, input.embeddedPrivyWalletAddresses))
  checks.push(input.identityLinkFeatureEnabled ? pass('legacy_link_rollout', 'Rollout de vínculo legacy', 'El boundary explícito de vinculación está habilitado para validación controlada.') : pending('legacy_link_rollout', 'Rollout de vínculo legacy', 'El vínculo legacy permanece cerrado intencionalmente hasta contar con evidencia de servidor verificable.'))

  const status = new Map(checks.map(check => [check.key, check.status]))
  const readParityReady = status.get('canonical_session') === 'pass' && status.get('device_unlock') === 'pass' && status.get('canonical_read_model') === 'pass'
  const identityParityReady =
    readParityReady &&
    status.get('privy_session') === 'pass' &&
    status.get('canonical_identity') === 'pass' &&
    status.get('embedded_wallet_parity') === 'pass'

    status.get('embedded_wallet_parity') === 'pass' &&
    input.canonicalIdentityProofVerified === true

  const identity = input.overview?.identity ?? null
  const legacyIdentityCanStart =
    identity === null ||
    (identity.status === 'pending' && identity.linkMode === 'legacy_preserve')
  const legacyLinkAttemptEligible =
    readParityReady &&
    status.get('privy_session') === 'pass' &&
    status.get('legacy_link_rollout') === 'pass' &&
    input.overview?.identity?.status === 'pending' &&
    input.overview.identity.linkMode === 'legacy_preserve'
    legacyIdentityCanStart

  return {
    version: 'ctg-wallet-parity-readiness-v1',
    checks,
    readParityReady,
    identityParityReady,
    legacyLinkAttemptEligible,
    blockingCodes: checks
      .filter(check => check.status === 'blocked')
      .map(check => check.key),
    blockingCodes: checks.filter(check => check.status === 'blocked').map(check => check.key),
  }
}
