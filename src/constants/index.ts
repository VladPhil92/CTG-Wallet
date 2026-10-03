import type { Asset, AssetSymbol, ChainId, ChainConfig } from '@/types'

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

// Phase 3 — multi-chain RPC configs
export const ETHEREUM_RPC_URL = import.meta.env.VITE_ETHEREUM_RPC_URL ?? 'https://cloudflare-eth.com'
export const BNB_RPC_URL      = import.meta.env.VITE_BNB_RPC_URL      ?? 'https://bsc-dataseed.binance.org/'

// ── CHAIN CONFIG MAP (Phase 3) ──────────────────────────────
export const CHAIN_CONFIG: Record<ChainId, ChainConfig> = {
  polygon: {
    name:         'Polygon',
    color:        '#8247E5',
    icon:         '⬡',
    rpcUrl:       import.meta.env.VITE_POLYGON_RPC_URL,
    explorerUrl:  'https://polygonscan.com',
    nativeSymbol: 'POL',
    chainIdNum:   137,
  },
  ethereum: {
    name:         'Ethereum',
    color:        '#627EEA',
    icon:         'Ξ',
    rpcUrl:       ETHEREUM_RPC_URL,
    explorerUrl:  'https://etherscan.io',
    nativeSymbol: 'ETH',
    chainIdNum:   1,
  },
  bnb: {
    name:         'BNB Chain',
    color:        '#F0B90B',
    icon:         '◆',
    rpcUrl:       BNB_RPC_URL,
    explorerUrl:  'https://bscscan.com',
    nativeSymbol: 'BNB',
    chainIdNum:   56,
  },
  bitcoin: {
    name:         'Bitcoin',
    color:        '#F7931A',
    icon:         '₿',
    explorerUrl:  'https://blockstream.info',
    nativeSymbol: 'BTC',
  },
}

// ── ASSET REGISTRY ──────────────────────────────────────────────────
// contractAddress = actual Polygon Mainnet addresses
// Phase 3: ETH/BNB use '0x0' (native), BTC uses '' (Bitcoin network)
export const ASSETS: Record<AssetSymbol, Asset> = {
  CTG: {
    symbol:          'CTG',
    name:            'CTG One',
    color:           '#C9A94E',
    bgColor:         'rgba(201,169,78,0.15)',
    decimals:        18,
    network:         'Polygon',
    chainId:         'polygon',
    contractAddress: '0xe4200d6beD0DB8E720Cbb840c572182676515132',
    coingeckoId:     '', // intentionally blank until CTG is actually mapped by CoinGecko
    isStable:        false,
    phase:           1,
    // No static fiat fallback: CTG must never display an invented market price.
  },
  USDC: {
    symbol:          'USDC',
    name:            'USD Coin',
    color:           '#2775CA',
    bgColor:         'rgba(39,117,202,0.15)',
    decimals:        6,
    network:         'Polygon',
    chainId:         'polygon',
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
    chainId:         'polygon',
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
    chainId:         'polygon',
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
    chainId:         'polygon',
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
    chainId:         'polygon',
    contractAddress: '0x1BFD67037B42Cf73acF2047067bd4F2C47D9BfD6',
    coingeckoId:     'wrapped-bitcoin',
    isStable:        false,
    phase:           2,
    priceUSD:        42000,
  },
  // ── Phase 3: Multi-chain native assets ─────────────────────────────────
  ETH: {
    symbol:          'ETH',
    name:            'Ethereum',
    color:           '#627EEA',
    bgColor:         'rgba(98,126,234,0.15)',
    decimals:        18,
    network:         'Ethereum',
    chainId:         'ethereum',
    contractAddress: '0x0',   // native — no ERC-20 contract
    coingeckoId:     'ethereum',
    isStable:        false,
    phase:           2,
    priceUSD:        3000,
  },
  BNB: {
    symbol:          'BNB',
    name:            'BNB',
    color:           '#F0B90B',
    bgColor:         'rgba(240,185,11,0.15)',
    decimals:        18,
    network:         'BNB Chain',
    chainId:         'bnb',
    contractAddress: '0x0',   // native — no ERC-20 contract
    coingeckoId:     'binancecoin',
    isStable:        false,
    phase:           2,
    priceUSD:        600,
  },
  BTC: {
    symbol:          'BTC',
    name:            'Bitcoin',
    color:           '#F7931A',
    bgColor:         'rgba(247,147,26,0.15)',
    decimals:        8,
    network:         'Bitcoin',
    chainId:         'bitcoin',
    contractAddress: '',      // Bitcoin network — no contract
    coingeckoId:     'bitcoin',
    isStable:        false,
    phase:           2,
    priceUSD:        95000,
  },
}

export const ASSET_SYMBOLS = Object.keys(ASSETS) as AssetSymbol[]

// ── CHAIN ASSET MAP (Phase 3) ─────────────────────────────────────────
// Defines which assets are shown per chain in the wallet UI
export const CHAIN_ASSETS: Record<ChainId, AssetSymbol[]> = {
  polygon:  ['CTG', 'USDC', 'USDT', 'POL', 'WETH', 'WBTC'],
  ethereum: ['ETH'],
  bnb:      ['BNB'],
  bitcoin:  ['BTC'],
}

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

// ── VALIDATION ────────────────────────────────────────────────
export const POLYGON_ADDRESS_REGEX = /^0x[0-9a-fA-F]{40}$/
export const USERNAME_REGEX        = /^@[a-zA-Z0-9._]{3,30}$/
export const MIN_SEND_AMOUNT       = '0.000001'
export const MIN_POL_GAS_RESERVE   = '0.01'   // keep 0.01 POL for gas always
// Phase 3: Bitcoin address validation (P2PKH, P2SH, Bech32)
export const BITCOIN_ADDRESS_REGEX = /^(1[a-km-zA-HJ-NP-Z1-9]{25,34}|3[a-km-zA-HJ-NP-Z1-9]{25,34}|bc1[a-zA-HJ-NP-Z0-9]{6,87})$/
