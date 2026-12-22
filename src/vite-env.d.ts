/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CTG_ONE_BASE_URL: string
  readonly VITE_CTG_ONE_SUPABASE_URL: string
  readonly VITE_CTG_ONE_SUPABASE_PUBLISHABLE_KEY: string
  readonly VITE_CTG_ONE_SUPABASE_ANON_KEY?: string
  readonly VITE_CTG_AUTH_TURNSTILE_SITE_KEY?: string
  readonly VITE_PRIVY_APP_ID: string
  readonly VITE_PRIVY_JWT_AUTH_ENABLED: string
  readonly VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED: string
  readonly VITE_CANONICAL_WALLET_CANARY_BUILD: string
  readonly VITE_CANONICAL_WALLET_BROADCAST_ENABLED: string
  readonly VITE_CTG_WALLET_BUILD_COMMIT?: string
  readonly VITE_E2E_PUBLIC_SHELL?: string
  readonly VITE_E2E_PREVIEW_SHELL?: string

  readonly VITE_POLYGON_RPC_URL: string
  readonly VITE_POLYGON_TESTNET_RPC_URL: string
  readonly VITE_CTG_TOKEN_ADDRESS: string
  readonly VITE_ETHEREUM_RPC_URL: string
  readonly VITE_BNB_RPC_URL: string

  // Browser-safe public market-data endpoints only. Authenticated provider
  // credentials must be held by CTG One server routes, never by VITE_*.
  readonly VITE_COINGECKO_API_URL: string
  readonly VITE_EXCHANGE_RATE_API_URL: string
  readonly VITE_WALLETCONNECT_PROJECT_ID: string

  readonly VITE_SENTRY_DSN: string
  readonly VITE_SENTRY_ENVIRONMENT: string
  readonly VITE_APP_NAME: string
  readonly VITE_APP_VERSION: string
  readonly VITE_NETWORK: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
