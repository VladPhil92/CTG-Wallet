export const CTG_ONE_WALLET_OVERVIEW_VERSION = 'ctg-wallet-overview-v2' as const
export const CTG_ONE_COP_BALANCE_AUTHORITY = 'legacy_wallets' as const
export const CTG_ONE_POLYGON_CHAIN_ID = 137 as const

const DEFAULT_CTG_ONE_BASE_URL = 'https://ctgone.com'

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
