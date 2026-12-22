import { WalletGlyph } from './WalletGlyph'
import React from 'react'
import { T, fs } from './tokens'
import { ASSETS } from '@/constants'
import type { AssetSymbol, Transaction, FiatCurrency } from '@/types'
import { fmtCrypto, fmtFiat, fmtDate, txLabel, txSign } from '@/utils'

// ── ASSET ICON ───────────────────────────────────────────────────
// TrustWallet CDN — logos by contract address or chain info
const TW_POL = 'https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/polygon/assets'
const TW_ETH = 'https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/ethereum'
const TW_BNB = 'https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/smartchain'
const TW_BTC = 'https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/bitcoin'
const TOKEN_LOGOS: Partial<Record<AssetSymbol, string>> = {
  CTG:  '/logo-ctg.png',
  USDC: `${TW_POL}/0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174/logo.png`,
  USDT: `${TW_POL}/0xc2132D05D31c914a87C6611C10748AEb04B58e8F/logo.png`,
  WETH: `${TW_POL}/0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619/logo.png`,
  WBTC: `${TW_POL}/0x1BFD67037B42Cf73acF2047067bd4F2C47D9BfD6/logo.png`,
  POL:  'https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/polygon/info/logo.png',
  // Phase 3: native chain assets
  ETH:  `${TW_ETH}/info/logo.png`,
  BNB:  `${TW_BNB}/info/logo.png`,
  BTC:  `${TW_BTC}/info/logo.png`,
}

export const AssetIcon: React.FC<{ symbol: AssetSymbol; size?: number }> = ({ symbol, size = 36 }) => {
  const asset = ASSETS[symbol]
  const logoUrl = TOKEN_LOGOS[symbol]

  if (symbol === 'CTG' && logoUrl) {
    // Brand rule: the CTG mark is always the solid gold coin, never recoloured or on a dark disc.
    return <img src={logoUrl} alt="CTG" width={size} height={size} style={{ width:size, height:size, objectFit:'contain', flexShrink:0, display:'block' }} />
  }

  if (logoUrl) {
    return (
      <div style={{ width:size, height:size, borderRadius:'50%', overflow:'hidden', flexShrink:0, border:`1.5px solid ${asset.color}30`, background:'#000', display:'flex', alignItems:'center', justifyContent:'center' }}>
        <img
          src={logoUrl}
          alt={symbol}
          style={{ width:'100%', height:'100%', objectFit:'contain' }}
          onError={(e) => {
            // fallback to colored initial if CDN fails
            const el = e.currentTarget
            el.style.display = 'none'
            if (el.parentElement) {
              el.parentElement.style.background = asset.bgColor
              el.parentElement.innerHTML = `<span style="font-size:${size*0.38}px;font-weight:700;color:${asset.color}">${symbol[0]}</span>`
            }
          }}
        />
      </div>
    )
  }

  // Generic fallback (no logo URL)
  const glyphs: Partial<Record<AssetSymbol, string>> = {
    USDC: '$', USDT: '$', POL: '⬡', WETH: 'Ξ', WBTC: '₿',
    ETH: 'Ξ', BNB: '◆', BTC: '₿',
  }
  return (
    <div style={{
      width:size, height:size, borderRadius:'50%', background:asset.bgColor,
      border:`1.5px solid ${asset.color}30`, display:'flex', alignItems:'center',
      justifyContent:'center', flexShrink:0, fontSize:size*0.38, color:asset.color, fontWeight:700,
    }}>
      {glyphs[symbol] ?? symbol[0]}
    </div>
  )
}

// ── TRANSACTION ROW ────────────────────────────────────────
interface TxRowProps {
  tx:       Transaction
  currency: FiatCurrency
  fiatRate: number
  prices:   Partial<Record<AssetSymbol, number>>
  onClick?: () => void
}

const TX_ICONS: Record<string, string> = {
  send:    'M22 2 11 13M22 2 15 22 11 13 2 9z',
  receive: 'M12 3v12m0 0-4-4m4 4 4-4',
  swap:    'M7 16V4m0 12-3-3m3 3 3-3M17 8v12m0-12 3 3m-3-3-3 3',
  offramp: 'M12 2v10M12 12l-4 4m4-4 4 4M4 18h16',
  onramp:  'M12 22v-10M12 12l-4-4m4 4 4-4M4 6h16',
  buy:     'M12 8v8m-4-4h8',
  reward:  'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27z',
  stake:   'M3 3v18h18M7 14l4-4 4 4 5-5',
}
const TX_COLORS: Record<string, string> = {
  send:'#F87171', receive:'#4ADE80', swap:'#2DD4BF',
  offramp:'#60A5FA', onramp:'#4ADE80', buy:'#C9A94E',
  reward:'#E2C97A', stake:'#A78BFA', unstake:'#A78BFA',
}

export const TxRow: React.FC<TxRowProps> = ({ tx, currency, fiatRate, prices, onClick }) => {
  const color    = TX_COLORS[tx.type] ?? T.w40
  const pathD    = TX_ICONS[tx.type]
  const sign     = txSign(tx.type)
  const assetP   = prices[tx.asset] ?? 0
  const fiatVal  = (tx.amountUSD || parseFloat(tx.amount) * assetP) * fiatRate
  // statusColors available for future use: { pending:T.amber, confirmed:T.green, failed:T.red }

  return (
    <div
      onClick={onClick}
      style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'13px 0', borderBottom:`1px solid ${T.w04}`, cursor:onClick?'pointer':'default' }}
    >
      <div style={{ display:'flex', alignItems:'center', gap:10 }}>
        <div style={{ width:40, height:40, borderRadius:'50%', background:`${color}12`, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
          <svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <path d={pathD}/>
          </svg>
        </div>
        <div>
          <div style={{ display:'flex', alignItems:'center', gap:6 }}>
            <p style={{ fontSize: fs.base, fontWeight:500, color:T.w, margin:0 }}>{txLabel(tx.type)}</p>
            {tx.status === 'pending' && <span className="spin" style={{ width:8, height:8, border:`1.5px solid ${T.amber}30`, borderTopColor:T.amber, borderRadius:'50%', display:'inline-block' }}/>}
          </div>
          <p style={{ fontSize: fs.xs, color:T.w40, margin:'3px 0 0' }}>{fmtDate(tx.timestamp)}</p>
        </div>
      </div>
      <div style={{ textAlign:'right' }}>
        <p style={{ fontSize: fs.base, fontWeight:600, color, margin:0 }}>
          {sign}{fmtCrypto(tx.amount)} {tx.asset}
        </p>
        <p style={{ fontSize: fs.xs, color:T.w40, margin:'2px 0 0' }}>{fmtFiat(fiatVal, currency)}</p>
      </div>
    </div>
  )
}

// Navigation for the canonical wallet screens.
type TabId = 'home' | 'portfolio' | 'swap' | 'offramp' | 'profile'

const NAV_ITEMS: Array<{ id: TabId; label: string }> = [
  { id:'home', label:'Inicio' },
  { id:'portfolio', label:'Portafolio' },
  { id:'swap', label:'Swap' },
  { id:'offramp', label:'A banco' },
  { id:'profile', label:'Perfil' },
]

interface NavBarProps { active: TabId; onNavigate: (id: TabId) => void; unreadCount?: number }

export const NavBar: React.FC<NavBarProps> = ({ active, onNavigate, unreadCount = 0 }) => (
  <nav className="ctg-nav" aria-label="Navegación de billetera">
    <div className="ctg-nav-brand"><AssetIcon symbol="CTG" size={32}/><span>CTG Wallet</span></div>
    {NAV_ITEMS.map(item => (
      <button key={item.id} type="button" className="ctg-nav-item"
        aria-current={active === item.id ? 'page' : undefined}
        onClick={() => onNavigate(item.id)}>
        <WalletGlyph name={item.id} size={20}/>
        <span>{item.label}{item.id === 'profile' && unreadCount > 0 ? ` · ${unreadCount}` : ''}</span>
      </button>
    ))}
  </nav>
)

export type { TabId }
