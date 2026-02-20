import React from 'react'
import { T, br, fs } from './tokens'
import { Badge } from './primitives'
import { ASSETS } from '@/constants'
import type { AssetSymbol, Transaction, FiatCurrency } from '@/types'
import { fmtCrypto, fmtFiat, fmtDate, txLabel, txSign } from '@/utils'

// ── ASSET ICON ─────────────────────────────────────────────
const CTG_LOGO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAMAAABg3Am1AAAAIGNIUk0AAHomAACAhAAA+gAAAIDoAAB1MAAA6mAAADqYAAAXcJy6UTwAAAEsUExURQAAAP/uZv/dZv/dVe7MZt27Vcy7VcyqVe67Ve7MVf/MVd3MVbuZRLuZM7uIM7uIIsyZRMyqRN27RO7MRP/MRO67RMyZIt2ZIt2qIt2qM8yIIt2qRP/ud6qIIruIEbt3Ebt3IsyqM+6qM+6qIsyIEcyZM//dd6p3It27Zt3MZplmIt2ZM8yqZu7dd93Md92qVcy7Zt27M5l3Iu67MwAAAIhmIu7Md7uqRJlmEap3EapmEe7dZndEEd27d5lVAKpmAIhVAP/dRP/MZohmEYhEAJlmAKqIM8yIM4hVEcyZVXdVEWZEAFUzAHdEAEQiALuZVTMiEYhVImYzAP///5l3MzMiImYiAKp3M0QRAKqIRFUiALuZIjMRAP+7RDMAAJl3Ef//dyIAABEAAGZVIjtzCNkAAAABdFJOUwBA5thmAAAAAWJLR0QAiAUdSAAAAOd0SU1FB+oCEQ0BD2gSTl0AAAQySURBVBjTYmBgZGJmYWVj5+Dk4ubh5eMXEBQSFhEVE5eQlJKWkZWTV1BUUlZRVVPX0NTS1tHV0zcwNDI2MTUzt7C0sraxtbN3cHRydnF1c/fw9PL28fXzDwgMCg4JDQuPiIyKjomNi09ITEpOSU1Lz8jMys7JzcsvKCwqLiktK6+orKquqW2ob2hobWvv6Ozq7unt6x8YHBoeGZ2YnJ6anV9YXFpeWd3Y3Nre2T84NDwyOjY+MTk1PTM7N7+wuLS8srq2vrG5tb2zu7d/cHh0fHJ6dn5xeXV9c3t3f/AAAAAAABsA/P/GDuEAAAAASUVORK5CYII='

export const AssetIcon: React.FC<{ symbol: AssetSymbol; size?: number }> = ({ symbol, size = 36 }) => {
  const asset = ASSETS[symbol]
  const glyphs: Partial<Record<AssetSymbol, string>> = {
    USDC: '$', USDT: '$', POL: '⬡', WETH: 'Ξ', WBTC: '₿',
  }

  if (symbol === 'CTG') {
    return (
      <div style={{ width:size, height:size, borderRadius:'50%', overflow:'hidden', flexShrink:0, border:`1.5px solid ${T.gold}30` }}>
        <img src={CTG_LOGO} alt="CTG" style={{ width:'100%', height:'100%' }}/>
      </div>
    )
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
  const statusColors: Record<string, string> = { pending:T.amber, confirmed:T.green, failed:T.red }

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

// ── NAV BAR ────────────────────────────────────────────────
type TabId = 'home' | 'portfolio' | 'swap' | 'offramp' | 'profile'

const NAV_ITEMS: Array<{ id: TabId; label: string; path: string }> = [
  { id:'home',      label:'Inicio',     path:'M3 9 12 2l9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' },
  { id:'portfolio', label:'Portafolio', path:'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z' },
  { id:'swap',      label:'Swap',       path:'M7 16V4m0 12-3-3m3 3 3-3M17 8v12m0-12 3 3m-3-3-3 3' },
  { id:'offramp',   label:'A Banco',    path:'M12 2v10M12 12l-4 4m4-4 4 4M4 18h16' },
  { id:'profile',   label:'Perfil',     path:'M20 21a8 8 0 0 0-16 0M12 8a4 4 0 1 0 0-8 4 4 0 0 0 0 8z' },
]

interface NavBarProps { active: TabId; onNavigate: (id: TabId) => void; unreadCount?: number }

export const NavBar: React.FC<NavBarProps> = ({ active, onNavigate, unreadCount = 0 }) => (
  <div style={{ display:'flex', justifyContent:'space-around', padding:'10px 0 24px', background:T.bg1, borderTop:`1px solid ${T.brd}`, flexShrink:0 }}>
    {NAV_ITEMS.map(item => {
      const isActive = active === item.id
      return (
        <button
          key={item.id}
          onClick={() => onNavigate(item.id)}
          style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:3, background:'none', border:'none', cursor:'pointer', padding:'4px 8px', position:'relative' }}
        >
          {item.id === 'profile' && unreadCount > 0 && (
            <div style={{ position:'absolute', top:2, right:4, width:14, height:14, borderRadius:'50%', background:T.red, border:`2px solid ${T.bg1}`, display:'flex', alignItems:'center', justifyContent:'center' }}>
              <span style={{ fontSize:7, fontWeight:700, color:'white' }}>{unreadCount > 9 ? '9+' : unreadCount}</span>
            </div>
          )}
          <svg width={20} height={20} viewBox="0 0 24 24" fill="none"
            stroke={isActive ? T.gold : T.w15} strokeWidth={1.5}
            strokeLinecap="round" strokeLinejoin="round">
            <path d={item.path}/>
          </svg>
          <span style={{ fontSize: fs.xs, fontWeight:700, color:isActive?T.gold:T.w15, letterSpacing:'0.06em', textTransform:'uppercase' }}>
            {item.label}
          </span>
        </button>
      )
    })}
  </div>
)

export type { TabId }
