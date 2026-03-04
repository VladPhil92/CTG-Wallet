import { useState } from 'react'
import { AreaChart, Area, ResponsiveContainer } from 'recharts'
import { useWalletStore } from '@/store/walletStore'
import { AssetIcon, TxRow } from '@/components/ui/AssetIcon'
import { SectionHeader, PctChange } from '@/components/ui/primitives'
import { T, fs } from '@/components/ui/tokens'
import { ASSETS, ASSET_SYMBOLS } from '@/constants'
import { fmtFiat, fmtCrypto, shortenAddress } from '@/utils'

interface Props { onNavigate: (s: string) => void }

export default function HomeScreen({ onNavigate }: Props) {
  const user        = useWalletStore(s => s.user)
  const balances    = useWalletStore(s => s.balances)
  const prices      = useWalletStore(s => s.prices)
  const history     = useWalletStore(s => s.priceHistory)
  const transactions= useWalletStore(s => s.transactions)
  const currency    = useWalletStore(s => s.currency)
  const fiatRates   = useWalletStore(s => s.fiatRates)
  const totalFiat   = useWalletStore(s => s.totalFiat())
  const totalUSD    = useWalletStore(s => s.totalUSD())
  const setCurrency = useWalletStore(s => s.setCurrency)
  const unreadCount = useWalletStore(s => s.unreadCount)

  const [showBal, setShowBal] = useState(true)

  const rate         = fiatRates[currency]?.rate ?? 1
  const ctgHistory   = history['CTG']?.slice(-12) ?? []
  const ctgChange    = prices['CTG'] && ASSETS.CTG.priceUSD
    ? ((prices['CTG'] - ASSETS.CTG.priceUSD) / ASSETS.CTG.priceUSD) * 100
    : 0

  const FIAT_ORDER = ['COP','USD','EUR','MXN'] as const
  const curIdx     = FIAT_ORDER.indexOf(currency as typeof FIAT_ORDER[number])
  const nextCur    = FIAT_ORDER[(curIdx + 1) % FIAT_ORDER.length]
  const curSymbol  = { COP:'$', USD:'$', EUR:'€', MXN:'$' }[currency]

  const recentTxs = transactions.slice(0, 4)

  return (
    <div style={{ flex:1, overflowY:'auto' }}>
      {/* Top bar */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'14px 20px 0' }}>
        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
          <div style={{ width:34, height:34, borderRadius:'50%', overflow:'hidden', border:`1.5px solid ${T.goldD}`, background:T.bg3 }}>
            <AssetIcon symbol="CTG" size={34}/>
          </div>
          <div>
            <p style={{ fontSize:13, fontWeight:700, color:T.w, margin:0 }}>CTG Wallet</p>
            <div style={{ display:'flex', alignItems:'center', gap:4 }}>
              <div style={{ width:5, height:5, borderRadius:'50%', background:T.green, boxShadow:`0 0 6px ${T.green}` }}/>
              <span style={{ fontSize:9, color:T.green, fontWeight:600 }}>Polygon · {ASSET_SYMBOLS.length} activos</span>
            </div>
          </div>
        </div>
        <div style={{ display:'flex', gap:6 }}>
          <button
            onClick={() => onNavigate('notifications')}
            style={{ background:T.w04, border:`1px solid ${T.brd}`, borderRadius:'50%', width:34, height:34, display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer', position:'relative' }}
          >
            <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={T.w40} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>
            </svg>
            {unreadCount > 0 && (
              <div style={{ position:'absolute', top:5, right:5, width:8, height:8, borderRadius:'50%', background:T.red, border:`2px solid ${T.bg}` }}/>
            )}
          </button>
        </div>
      </div>

      {/* Address pill — visible near top */}
      {user?.address && (
        <div style={{ display:'flex', alignItems:'center', gap:8, padding:'8px 20px 0' }}>
          <div style={{ flex:1, display:'flex', alignItems:'center', gap:8, padding:'8px 12px', background:T.bg3, borderRadius:20, border:`1px solid ${T.brd}` }}>
            <div style={{ width:6, height:6, borderRadius:'50%', background:T.green, flexShrink:0 }}/>
            <span style={{ fontSize:10, color:T.w40, fontFamily:'monospace', flex:1 }}>{shortenAddress(user.address, 8)}</span>
            <button
              onClick={() => { navigator.clipboard.writeText(user.address) }}
              style={{ background:'none', border:'none', cursor:'pointer', padding:0, display:'flex', alignItems:'center' }}
            >
              <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={T.w40} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Balance */}
      <div style={{ padding:'16px 20px 0', textAlign:'center' }}>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:8, marginBottom:6 }}>
          <span style={{ fontSize:11, color:T.w40, fontWeight:500, textTransform:'uppercase', letterSpacing:'0.14em' }}>Portafolio Total</span>
          <button onClick={() => setShowBal(!showBal)} style={{ background:'none', border:'none', cursor:'pointer', display:'flex', padding:0 }}>
            <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke={T.w25} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
              {showBal
                ? <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></>
                : <><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></>
              }
            </svg>
          </button>
          <button
            onClick={() => setCurrency(nextCur)}
            style={{ background:T.goldD, border:`1px solid ${T.brd}`, borderRadius:20, padding:'2px 8px', cursor:'pointer' }}
          >
            <span style={{ fontSize:9, fontWeight:700, color:T.gold }}>{currency}</span>
          </button>
        </div>

        <p style={{ fontSize:44, fontWeight:200, color:T.w, margin:'0 0 4px', letterSpacing:'-0.04em', lineHeight:1 }}>
          {showBal ? `${curSymbol}${Math.round(totalFiat).toLocaleString()}` : '••••••'}
        </p>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:8, marginBottom:14 }}>
          <p style={{ fontSize:13, color:T.w40, margin:0 }}>
            {showBal ? `$${totalUSD.toLocaleString('en-US', { minimumFractionDigits:2, maximumFractionDigits:2 })} USD` : '•••••'}
          </p>
          <PctChange value={ctgChange}/>
        </div>

        {/* CTG sparkline */}
        {ctgHistory.length > 0 && (
          <div style={{ height:88, margin:'0 -8px 16px' }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={ctgHistory.map(p => ({ p: p.price }))}>
                <defs>
                  <linearGradient id="hg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={T.gold} stopOpacity={0.2}/>
                    <stop offset="100%" stopColor={T.gold} stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <Area type="monotone" dataKey="p" stroke={T.gold} strokeWidth={1.5} fill="url(#hg)" dot={false}/>
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Quick actions */}
      <div style={{ display:'flex', justifyContent:'center', gap:20, padding:'0 20px 16px' }}>
        {[
          { icon:'M22 2 11 13M22 2 15 22 11 13 2 9z', label:'Enviar',  screen:'send' },
          { icon:'M12 3v12m0 0-4-4m4 4 4-4',          label:'Recibir', screen:'receive' },
          { icon:'M7 16V4m0 12-3-3m3 3 3-3M17 8v12m0-12 3 3m-3-3-3 3', label:'Swap', screen:'swap' },
          { icon:'M12 2v10M12 12l-4 4m4-4 4 4M4 18h16', label:'A Banco', screen:'offramp' },
          { icon:'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 0 0 3-3V8a3 3 0 0 0-3-3H6a3 3 0 0 0-3 3v8a3 3 0 0 0 3 3z', label:'Comprar', screen:'buy' },
        ].map(a => (
          <button key={a.screen} onClick={() => onNavigate(a.screen)} style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:7, background:'none', border:'none', cursor:'pointer' }}>
            <div style={{ width:52, height:52, borderRadius:'50%', background:T.goldD, border:`1px solid ${T.brd}`, display:'flex', alignItems:'center', justifyContent:'center' }}>
              <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={T.gold} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
                <path d={a.icon}/>
              </svg>
            </div>
            <span style={{ fontSize:12, fontWeight:600, color:T.w60, letterSpacing:'0.04em' }}>{a.label}</span>
          </button>
        ))}
      </div>

      <div style={{ height:1, background:T.brd, margin:'0 20px 14px' }}/>

      {/* Asset list */}
      <div style={{ padding:'0 20px' }}>
        <SectionHeader title="Mis Activos" action="Ver todos" onAction={() => onNavigate('portfolio')}/>
        {ASSET_SYMBOLS.slice(0, 4).map(sym => {
          const bal   = balances[sym]
          const asset = ASSETS[sym]
          const localVal = (bal?.balanceUSD ?? 0) * rate
          return (
            <div key={sym} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'12px 0', borderBottom:`1px solid ${T.w04}`, cursor:'pointer' }}>
              <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                <AssetIcon symbol={sym} size={36}/>
                <div>
                  <p style={{ fontSize: fs.base, fontWeight:600, color:T.w, margin:0 }}>{asset.name}</p>
                  <p style={{ fontSize:10, color:T.w40, margin:'2px 0 0' }}>{sym} · {asset.network}</p>
                </div>
              </div>
              <div style={{ textAlign:'right' }}>
                <p style={{ fontSize: fs.base, fontWeight:600, color:T.w, margin:0 }}>
                  {showBal ? `${fmtCrypto(bal?.balance ?? '0', asset.decimals)} ${sym}` : '••••'}
                </p>
                <p style={{ fontSize:10, color:T.w40, margin:'2px 0 0' }}>
                  {showBal ? fmtFiat(localVal, currency) : '•••'}
                </p>
              </div>
            </div>
          )
        })}
      </div>

      {/* Recent transactions */}
      <div style={{ padding:'14px 20px 8px' }}>
        <SectionHeader title="Recientes" action="Ver historial" onAction={() => onNavigate('history')}/>
        {recentTxs.length === 0
          ? <p style={{ fontSize: fs.sm, color:T.w25, textAlign:'center', padding:'20px 0' }}>Sin transacciones aún</p>
          : recentTxs.map((tx, i) => (
              <TxRow key={tx.id ?? i} tx={tx} currency={currency} fiatRate={rate} prices={prices}/>
            ))
        }
      </div>
      <div style={{ height:8 }}/>
    </div>
  )
}
