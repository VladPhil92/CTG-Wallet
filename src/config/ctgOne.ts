export const CTG_ONE_WALLET_OVERVIEW_VERSION = 'ctg-wallet-overview-v2' as const
export const CTG_ONE_COP_BALANCE_AUTHORITIES = ['legacy_wallets', 'ctg_ledger_v2'] as const
export type CtgOneCopBalanceAuthority = typeof CTG_ONE_COP_BALANCE_AUTHORITIES[number]
export const CTG_ONE_POLYGON_CHAIN_ID = 137 as const
export const CTG_ONE_COP_TOP_UP_PATH = '/dashboard/depositos' as const
export const CTG_ONE_WALLET_IDENTITY_LINK_PATH = '/api/wallet/identity/link' as const
export const CTG_ONE_WALLET_IDENTITY_READINESS_PATH = '/api/wallet/identity/readiness' as const
export const CTG_ONE_WALLET_IDENTITY_CANARY_PATH = '/api/wallet/identity/canary' as const
export const CTG_ONE_WALLET_LEGACY_BOOTSTRAP_PATH = '/api/wallet/identity/legacy-bootstrap' as const
export const CTG_ONE_WALLET_PROVIDER_OWNERSHIP_PATH = '/api/wallet/identity/provider-ownership' as const
export const CTG_ONE_WALLET_INTENTS_PATH = '/api/wallet/intents' as const
export const CTG_ONE_WALLET_CANARY_PREFLIGHT_PATH = '/api/wallet/canary/preflight' as const

const DEFAULT_CTG_ONE_BASE_URL = 'https://ctgone.com'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function isSupportedCtgOneCopBalanceAuthority(value: unknown): value is CtgOneCopBalanceAuthority {
  return typeof value === 'string' && CTG_ONE_COP_BALANCE_AUTHORITIES.includes(value as CtgOneCopBalanceAuthority)
}

export function getCtgOneBaseUrl(): string {
  const configured = import.meta.env.VITE_CTG_ONE_BASE_URL?.trim() || DEFAULT_CTG_ONE_BASE_URL

  let url: URL
  try {
    url = new URL(configured)
  } catch {
    throw new Error('VITE_CTG_ONE_BASE_URL must be an absolute URL')
  }

  if (url.protocol !== 'https:' && !import.meta.env.DEV) {
    throw new Error('CTG One production API origin must use HTTPS')
  }

  return url.toString().replace(/\/$/, '')
}

export function getCanonicalWalletOverviewUrl(): string {
  return `${getCtgOneBaseUrl()}/api/wallet/overview`
}

export function getCanonicalWalletIdentityLinkUrl(): string {
  return `${getCtgOneBaseUrl()}${CTG_ONE_WALLET_IDENTITY_LINK_PATH}`
}

export function getCanonicalWalletIdentityReadinessUrl(): string {
  return `${getCtgOneBaseUrl()}${CTG_ONE_WALLET_IDENTITY_READINESS_PATH}`
}

export function getCanonicalWalletIdentityCanaryUrl(): string {
  return `${getCtgOneBaseUrl()}${CTG_ONE_WALLET_IDENTITY_CANARY_PATH}`
}

export function getCanonicalWalletLegacyBootstrapUrl(): string {
  return `${getCtgOneBaseUrl()}${CTG_ONE_WALLET_LEGACY_BOOTSTRAP_PATH}`
}

export function getCanonicalWalletProviderOwnershipUrl(): string {
  return `${getCtgOneBaseUrl()}${CTG_ONE_WALLET_PROVIDER_OWNERSHIP_PATH}`
}

export function getCanonicalWalletIntentsUrl(): string {
  return `${getCtgOneBaseUrl()}${CTG_ONE_WALLET_INTENTS_PATH}`
}

export function getCanonicalWalletCanaryPreflightUrl(): string {
  return `${getCtgOneBaseUrl()}${CTG_ONE_WALLET_CANARY_PREFLIGHT_PATH}`
}

function requireIntentId(intentId: string): string {
  const normalized = intentId.trim()
  if (!UUID_RE.test(normalized)) throw new Error('Canonical wallet intent id must be a UUID')
  return encodeURIComponent(normalized)
}

export function getCanonicalWalletIntentAuthorizationUrl(intentId: string): string {
  return `${getCtgOneBaseUrl()}${CTG_ONE_WALLET_INTENTS_PATH}/${requireIntentId(intentId)}/authorize`
}

export function getCanonicalWalletIntentExecutionRevalidationUrl(intentId: string): string {
  return `${getCanonicalWalletIntentAuthorizationUrl(intentId)}?execution=canary`
}

export function getCanonicalWalletIntentCanaryClientUrl(intentId: string): string {
  return `${getCtgOneBaseUrl()}${CTG_ONE_WALLET_INTENTS_PATH}/${requireIntentId(intentId)}/canary-client`
}

export function getCanonicalWalletIntentSubmissionUrl(intentId: string): string {
  return `${getCtgOneBaseUrl()}${CTG_ONE_WALLET_INTENTS_PATH}/${requireIntentId(intentId)}/submit`
}

export function getCanonicalWalletIntentReconciliationUrl(intentId: string): string {
  return `${getCtgOneBaseUrl()}${CTG_ONE_WALLET_INTENTS_PATH}/${requireIntentId(intentId)}/reconcile`
}

export function getCanonicalWalletIntentEvidenceUrl(intentId: string): string {
  return `${getCtgOneBaseUrl()}${CTG_ONE_WALLET_INTENTS_PATH}/${requireIntentId(intentId)}/evidence`
}

/**
 * Only canonical CTG One relative paths may be handed off from the wallet.
 * The overview parser independently pins the COP top-up action to this exact
 * path, preventing a server response from turning the client into an open URL
 * redirector.
 */
export function getCtgOneCopTopUpUrl(path: typeof CTG_ONE_COP_TOP_UP_PATH): string {
  if (path !== CTG_ONE_COP_TOP_UP_PATH) {
    throw new Error('Unsupported CTG One COP top-up path')
  }
  return `${getCtgOneBaseUrl()}${path}`
}
