/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_POLYGON_RPC_URL: string
  readonly VITE_POLYGON_TESTNET_RPC_URL: string
  readonly VITE_CTG_TOKEN_ADDRESS: string
  readonly VITE_COINGECKO_API_URL: string
  readonly VITE_COINGECKO_API_KEY: string
  readonly VITE_TRANSAK_API_KEY: string
  readonly VITE_TRANSAK_ENV: string
  readonly VITE_TRANSAK_URL: string
  readonly VITE_ZEROEX_API_URL: string
  readonly VITE_ZEROEX_API_KEY: string
  readonly VITE_EXCHANGE_RATE_API_URL: string
  readonly VITE_API_BASE_URL: string
  readonly VITE_API_KEY: string
  readonly VITE_WALLETCONNECT_PROJECT_ID: string
  readonly VITE_APP_NAME: string
  readonly VITE_APP_VERSION: string
  readonly VITE_NETWORK: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
