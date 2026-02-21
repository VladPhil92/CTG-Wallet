import type { Asset, AssetSymbol } from '@/types'

// ── NETWORK ────────────────────────────────────────────────
export const POLYGON_CHAIN_ID = 137
export const POLYGON_TESTNET_CHAIN_ID = 80002 // Amoy testnet

export const POLYGON_CONFIG = {
  chainId:    POLYGON_CHAIN_ID,
  name:       'Polygon',
  rpcUrl:     import.meta.env.VITE_POLYGON_RPC_URL,
  blockExplorer: 'https://polygonscan.com',
  nativeCurrency: { name: 'POL', symbol: 'POL', decimals: 18 },
}

// ── ASSET REGISTRY ─────────────────────────────────────────
// contractAddress = actual Polygon Mainnet addresses
// Replace VITE_CTG_TOKEN_ADDRESS with your deployed contract
export const ASSETS: Record<AssetSymbol, Asset> = {
  CTG: {
    symbol:          'CTG',
    name:            'CTG One',
    color:           '#C9A94E',
    bgColor:         'rgba(201,169,78,0.15)',
    decimals:        18,
    network:         'Polygon',
    contractAddress: '0xe4200d6beD0DB8E720Cbb840c572182676515132', // CTGOneV3 proxy — Polygon Mainnet
    coingeckoId:     'ctg-one-token',
    isStable:        false,
    phase:           1,
    priceUSD:        0.12,  // fallback price — update when listed on CoinGecko
  },
  USDC: {
    symbol:          'USDC',
    name:            'USD Coin',
    color:           '#2775CA',
    bgColor:         'rgba(39,117,202,0.15)',
    decimals:        6,
    network:         'Polygon',
    contractAddress: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174',
    coingeckoId:     'usd-coin',
    isStable:        true,
    phase:           1,
    priceUSD:        1.00,
  },
  USDT: {
    symbol:          'USDT',
    name:            'Tether USD',
    color:           '#26A17B',
    bgColor:         'rgba(38,161,123,0.15)',
    decimals:        6,
    network:         'Polygon',
    contractAddress: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
    coingeckoId:     'tether',
    isStable:        true,
    phase:           1,
    priceUSD:        1.00,
  },
  POL: {
    symbol:          'POL',
    name:            'Polygon',
    color:           '#8247E5',
    bgColor:         'rgba(130,71,229,0.15)',
    decimals:        18,
    network:         'Polygon',
    contractAddress: '0x0000000000000000000000000000000000001010',
    coingeckoId:     'matic-network',
    isStable:        false,
    phase:           1,
    priceUSD:        0.41,
  },
  WETH: {
    symbol:          'WETH',
    name:            'Wrapped Ether',
    color:           '#627EEA',
    bgColor:         'rgba(98,126,234,0.15)',
    decimals:        18,
    network:         'Polygon',
    contractAddress: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619',
    coingeckoId:     'weth',
    isStable:        false,
    phase:           2,
    priceUSD:        2500,
  },
  WBTC: {
    symbol:          'WBTC',
    name:            'Wrapped Bitcoin',
    color:           '#F7931A',
    bgColor:         'rgba(247,147,26,0.15)',
    decimals:        8,
    network:         'Polygon',
    contractAddress: '0x1BFD67037B42Cf73acF2047067bd4F2C47D9BfD6',
    coingeckoId:     'wrapped-bitcoin',
    isStable:        false,
    phase:           2,
    priceUSD:        42000,
  },
}

export const ASSET_SYMBOLS = Object.keys(ASSETS) as AssetSymbol[]

// ── FIAT CURRENCIES ────────────────────────────────────────
export const FIAT_CURRENCIES = [
  { code: 'COP' as const, name: 'Peso Colombiano', symbol: '$', flag: '🇨🇴' },
  { code: 'USD' as const, name: 'Dólar Americano', symbol: '$', flag: '🇺🇸' },
  { code: 'EUR' as const, name: 'Euro',            symbol: '€', flag: '🇪🇺' },
  { code: 'MXN' as const, name: 'Peso Mexicano',   symbol: '$', flag: '🇲🇽' },
]

// ── FEES ───────────────────────────────────────────────────
export const FEES = {
  swap:    0.003,   // 0.3%
  offRamp: 0.008,   // 0.8%
  offRampFlat: 2,   // $2 USD flat
  send:    0,       // only gas (Polygon)
}

// ── STAKING ────────────────────────────────────────────────
// Matches on-chain CTGStaking pools
export const STAKING_TIERS = [
  { days: 0,   apy: 5,  label: 'Flexible' },
  { days: 30,  apy: 8,  label: '30 días' },
  { days: 90,  apy: 14, label: '3 meses' },
  { days: 180, apy: 22, label: '6 meses' },
]

// ── CTG ECOSYSTEM CONTRACTS (Polygon Mainnet) ──────────────
// Deployed 2026-02-12 — see CTG-one-token/deployments/
export const CTG_ECOSYSTEM = {
  token:       '0xe4200d6beD0DB8E720Cbb840c572182676515132', // CTGOneV3 (UUPS proxy)
  rewards:     '0x2A44D82C3C6CdA9859039498669A803e544F0148', // CTGRewards
  accounting:  '0xfc65eAcF3d1226bAe2EeF82eed3981061F332d1B', // CTGAccounting
  staking:     '0x53c6549CC822CfBD1Dc7E31119F78FCe13bd75b8', // CTGStaking
  booking:     '0x8A1190F69b2B232881bf94500B6D12023faDEd4F', // CTGBooking
  timelock:    '0x716C59FC3243085Cb2cb44deB07772F2F9eD336C', // Timelock (48h delay)
  emergency:   '0x4E27cFe6C68E1178F594C1bb641e28026Ac22151', // EmergencyController
  deployer:    '0x0c041D358f98c7059c1635D32a3E4b728cab6534',
} as const

// ── VALIDATION ─────────────────────────────────────────────
export const POLYGON_ADDRESS_REGEX = /^0x[0-9a-fA-F]{40}$/
export const USERNAME_REGEX        = /^@[a-zA-Z0-9._]{3,30}$/
export const MIN_SEND_AMOUNT       = '0.000001'
export const MIN_POL_GAS_RESERVE   = '0.01'   // keep 0.01 POL for gas always
