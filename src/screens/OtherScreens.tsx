// ── RECEIVE SCREEN ─────────────────────────────────────────
import { useState } from 'react'
import QRCode from 'qrcode.react'
import { useWalletStore } from '@/store/walletStore'
import { AssetIcon } from '@/components/ui/AssetIcon'
import { Button, SectionHeader, ScreenHeader, Divider, Badge } from '@/components/ui/primitives'
import { T, br, fs } from '@/components/ui/tokens'
import { ASSETS, ASSET_SYMBOLS, FIAT_CURRENCIES } from '@/constants'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts'
import { fmtCrypto, fmtUSD, shortenAddress } from '@/utils'
import type { AssetSymbol } from '@/types'
import toast from 'react-hot-toast'
import { LanguageSelector } from '@/components/LanguageSelector'

// ── RECEIVE ────────────────────────────────────────────────
export const ReceiveScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const user     = useWalletStore(s => s.user)
  const [copied, setCopied] = useState(false)
  const addr = user?.address ?? '0x742d35Cc6634C0532925a3b8D4C9E5d4b2C1a8F1'

  const copy = () => {
    navigator.clipboard.writeText(addr)
    setCopied(true)
    toast.success('Dirección copiada')
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column' }}>
      <ScreenHeader title="Recibir" onBack={onBack}/>
      <div style={{ flex:1, padding:'16px 20px', display:'flex', flexDirection:'column', alignItems:'center' }}>
        <p style={{ fontSize: fs.sm, color:T.w40, margin:'0 0 20px', textAlign:'center' }}>Comparte tu dirección Polygon para recibir tokens</p>
        <div style={{ width:200, height:200, background:'white', borderRadius:br.lg, border:`1px solid ${T.brd}`, display:'flex', alignItems:'center', justifyContent:'center', marginBottom:20, padding:10 }}>
          <QRCode value={addr} size={180} bgColor="#ffffff" fgColor="#0D1B2A" level="M" />
        </div>
        <div style={{ background:T.bg3, borderRadius:12, padding:'12px 16px', border:`1px solid ${T.brd}`, width:'100%', marginBottom:14 }}>
          <p style={{ fontSize:9, color:T.w25, margin:'0 0 4px', textTransform:'uppercase', letterSpacing:'0.1em' }}>Tu dirección Polygon (ERC-20)</p>
          <p style={{ fontSize:11, color:T.w60, margin:0, fontFamily:'monospace', wordBreak:'break-all' as const }}>{addr}</p>
        </div>
        <Button label={copied ? '¡Copiado!' : 'Copiar dirección'} onClick={copy} variant={copied ? 'success' : 'gold'}/>
        <Divider margin="16px 0"/>
        <div style={{ background:`${T.amber}10`, borderRadius:12, padding:'10px 14px', border:`1px solid ${T.amber}25`, width:'100%' }}>
          <p style={{ fontSize: fs.xs, color:T.amber, margin:0, lineHeight:1.5 }}>
            ⚠ Solo envía tokens de la red <strong>Polygon</strong> a esta dirección. Enviar desde otras redes puede resultar en pérdida permanente de fondos.
          </p>
        </div>
        <div style={{ marginTop:16, width:'100%' }}>
          <SectionHeader title="Activos compatibles"/>
          <div style={{ display:'flex', gap:8, flexWrap:'wrap' as const }}>
            {ASSET_SYMBOLS.map(sym => (
              <div key={sym} style={{ display:'flex', alignItems:'center', gap:6, padding:'6px 12px', background:T.bg3, borderRadius:20, border:`1px solid ${T.brd}` }}>
                <AssetIcon symbol={sym} size={16}/>
                <span style={{ fontSize:10, fontWeight:600, color:T.w60 }}>{sym}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

// ── PORTFOLIO ──────────────────────────────────────────────
export const PortfolioScreen: React.FC<{ onNavigate: (s:string)=>void }> = ({ onNavigate: _onNavigate }) => {
  const balances   = useWalletStore(s => s.balances)
  const history    = useWalletStore(s => s.priceHistory)
  const currency   = useWalletStore(s => s.currency)
  const fiatRates  = useWalletStore(s => s.fiatRates)
  const totalUSD   = useWalletStore(s => s.totalUSD())
  const totalFiat  = useWalletStore(s => s.totalFiat())

  const [selSym, setSelSym] = useState<AssetSymbol | null>(null)
  const rate    = fiatRates[currency]?.rate ?? 1
  const curFiat = FIAT_CURRENCIES.find(c => c.code === currency)!

  const assetData = ASSET_SYMBOLS.map(sym => ({
    sym, asset: ASSETS[sym],
    bal: parseFloat(balances[sym]?.balance ?? '0'),
    usd: balances[sym]?.balanceUSD ?? 0,
    pct: totalUSD > 0 ? ((balances[sym]?.balanceUSD ?? 0) / totalUSD) * 100 : 0,
  })).filter(a => a.bal > 0).sort((a,b) => b.usd - a.usd)

  const selectedHistory = selSym ? (history[selSym] ?? []) : []

  return (
    <div style={{ flex:1, overflowY:'auto' }}>
      <ScreenHeader title="Portafolio"/>
      <div style={{ padding:'0 20px' }}>
        <div style={{ textAlign:'center', marginBottom:20 }}>
          <p style={{ fontSize:38, fontWeight:200, color:T.w, margin:'0 0 4px', letterSpacing:'-0.04em' }}>{curFiat.symbol}{Math.round(totalFiat).toLocaleString()}</p>
          <p style={{ fontSize:13, color:T.w40, margin:0 }}>{fmtUSD(totalUSD)} USD total</p>
        </div>
        {/* Donut */}
        <div style={{ display:'flex', justifyContent:'center', marginBottom:16 }}>
          <PieChart width={180} height={180}>
            <Pie data={assetData.map(a => ({ name:a.sym, value:a.usd }))} cx={90} cy={90} innerRadius={52} outerRadius={82} paddingAngle={3} dataKey="value"
              onClick={(d: { name: string }) => setSelSym(d.name === selSym ? null : d.name as AssetSymbol)}>
              {assetData.map((a,i) => <Cell key={i} fill={a.asset.color} opacity={selSym && selSym !== a.sym ? 0.3 : 1}/>)}
            </Pie>
          </PieChart>
        </div>
        {assetData.map((a,i) => (
          <div key={i} onClick={() => setSelSym(selSym===a.sym ? null : a.sym)}
            style={{ display:'flex', alignItems:'center', gap:10, padding:'13px 0', borderBottom:`1px solid ${T.w04}`, cursor:'pointer' }}>
            <AssetIcon symbol={a.sym} size={38}/>
            <div style={{ flex:1 }}>
              <div style={{ display:'flex', justifyContent:'space-between' }}>
                <p style={{ fontSize: fs.base, fontWeight:600, color:T.w, margin:0 }}>{a.asset.name}</p>
                <p style={{ fontSize: fs.base, fontWeight:600, color:T.w, margin:0 }}>{curFiat.symbol}{Math.round(a.usd * rate).toLocaleString()}</p>
              </div>
              <div style={{ display:'flex', justifyContent:'space-between', marginTop:4 }}>
                <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                  <div style={{ width:60, height:3, background:T.w08, borderRadius:2 }}>
                    <div style={{ width:`${a.pct}%`, height:'100%', background:a.asset.color, borderRadius:2 }}/>
                  </div>
                  <span style={{ fontSize:9, color:T.w40 }}>{a.pct.toFixed(1)}%</span>
                </div>
                <p style={{ fontSize:10, color:T.w40, margin:0 }}>{fmtCrypto(a.bal, a.asset.decimals)} {a.sym}</p>
              </div>
            </div>
          </div>
        ))}
        {selSym && selectedHistory.length > 0 && (
          <div style={{ marginTop:14, background:T.bg3, borderRadius:14, padding:16, border:`1px solid ${T.brd}` }}>
            <p style={{ fontSize:12, fontWeight:600, color:T.w, margin:'0 0 12px' }}>{ASSETS[selSym].name} — historial</p>
            <ResponsiveContainer width="100%" height={100}>
              <AreaChart data={selectedHistory.slice(-30).map(p => ({ p: p.price }))}>
                <defs><linearGradient id={`ag`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={ASSETS[selSym].color} stopOpacity={0.25}/><stop offset="100%" stopColor={ASSETS[selSym].color} stopOpacity={0}/></linearGradient></defs>
                <XAxis hide/><YAxis hide/>
                <Tooltip formatter={(v: number) => [fmtUSD(v),"Precio"]} contentStyle={{ background:T.bg3, border:`1px solid ${T.brd}`, borderRadius:8, fontSize:11 }}/>
                <Area type="monotone" dataKey="p" stroke={ASSETS[selSym].color} strokeWidth={2} fill="url(#ag)" dot={false}/>
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
        <div style={{ height:20 }}/>
      </div>
    </div>
  )
}
export default PortfolioScreen

// ── SWAP (delegated to SwapScreen.tsx) ────────────────────
export { default as SwapScreen } from './SwapScreen'

// ── PROFILE ────────────────────────────────────────────────
export const ProfileScreen: React.FC<{ onNavigate: (s:string)=>void }> = ({ onNavigate }) => {
  const user       = useWalletStore(s => s.user)
  const balances   = useWalletStore(s => s.balances)
  const currency   = useWalletStore(s => s.currency)
  const totalFiat  = useWalletStore(s => s.totalFiat())
  const lock       = useWalletStore(s => s.lock)
  const unreadCount= useWalletStore(s => s.unreadCount)
  const markAllRead= useWalletStore(s => s.markAllRead)
  const curFiat    = FIAT_CURRENCIES.find(c => c.code === currency)!

  return (
    <div style={{ flex:1, overflowY:'auto' }}>
      <ScreenHeader title="Perfil" right={
        unreadCount > 0
          ? <button onClick={markAllRead} style={{ background:T.redD, border:`1px solid ${T.red}30`, borderRadius:br.full, padding:'3px 8px', cursor:'pointer', fontSize:9, fontWeight:700, color:T.red }}>
              {unreadCount} nuevo{unreadCount>1?'s':''}
            </button>
          : <div style={{ width:30 }}/>
      }/>
      <div style={{ padding:20 }}>
        <div style={{ display:'flex', flexDirection:'column', alignItems:'center', marginBottom:22 }}>
          <div style={{ width:72, height:72, borderRadius:'50%', background:T.goldD, border:`2px solid ${T.gold}`, display:'flex', alignItems:'center', justifyContent:'center', marginBottom:12, fontSize:26 }}>
            {user?.displayName?.split(' ').slice(0,2).map(n=>n[0]).join('') ?? 'JP'}
          </div>
          <p style={{ fontSize:16, fontWeight:700, color:T.w, margin:'0 0 2px' }}>{user?.displayName ?? 'Usuario'}</p>
          <p style={{ fontSize:11, color:T.w40, margin:'0 0 10px' }}>{user?.username ?? '@usuario'} · {user?.ecosystemRole}</p>
          <div style={{ display:'flex', gap:6 }}>
            <Badge label="KYC Verificado" variant="green"/>
            <Badge label={`CTG One · ${user?.ecosystemRole?.split(' ')[0] ?? 'Member'}`}/>
          </div>
        </div>
        {/* Portfolio summary */}
        <div style={{ background:T.bg3, borderRadius:16, padding:16, border:`1px solid ${T.brd}`, marginBottom:14 }}>
          <SectionHeader title="Portafolio Multi-Activo"/>
          {ASSET_SYMBOLS.map(sym => {
            const bal = parseFloat(balances[sym]?.balance ?? '0')
            const usd = (balances[sym]?.balanceUSD ?? 0)
            return (
              <div key={sym} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'8px 0', borderBottom:`1px solid ${T.w04}` }}>
                <div style={{ display:'flex', alignItems:'center', gap:8 }}><AssetIcon symbol={sym} size={22}/><span style={{ fontSize:12, color:T.w60 }}>{sym}</span></div>
                <div style={{ textAlign:'right' }}>
                  <p style={{ fontSize:11, fontWeight:600, color:T.w, margin:0 }}>{fmtCrypto(bal, ASSETS[sym].decimals)}</p>
                  <p style={{ fontSize:9, color:T.w40, margin:0 }}>{fmtUSD(usd)}</p>
                </div>
              </div>
            )
          })}
          <div style={{ paddingTop:12, display:'flex', justifyContent:'space-between' }}>
            <span style={{ fontSize:12, fontWeight:700, color:T.w60 }}>Total</span>
            <span style={{ fontSize:16, fontWeight:700, color:T.gold }}>{curFiat.symbol}{Math.round(totalFiat).toLocaleString()} {currency}</span>
          </div>
        </div>
        {/* Settings */}
        {[
          { label:'Ecosistema CTG One',  sub:'Staking · Rewards · Bookings',       icon:'M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5', screen:'ecosystem' },
          { label:'Seguridad y PIN',      sub:'Biométrico · PIN · Auto-bloqueo',   icon:'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z', screen:'security' },
          { label:'Alertas de precio',    sub:'Notifica cuando sube o baja',        icon:'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9', screen:'alerts' },
          { label:'Cuentas bancarias',    sub:'Gestionar cuentas para retiro',      icon:'M3 21h18M3 10h18m-9-7-9 7h18z', screen:'' },
          { label:'Notificaciones',       sub:'Historial · Confirmaciones',          icon:'M15 17h5l-1.405-1.405A2.032 2.032 0 0 1 18 14.158V11a6.002 6.002 0 0 0-4-5.659V5a2 2 0 1 0-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0a3 3 0 1 1-6 0', screen:'notifications' },
          { label:'Red y configuración',  sub:'Polygon · Testnet · Gas',            icon:'M12 12m-10 0a10 10 0 1 0 20 0a10 10 0 1 0 -20 0', screen:'' },
        ].map((item,i) => (
          <div key={i} onClick={() => item.screen && onNavigate(item.screen)} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'14px 0', borderBottom:`1px solid ${T.w04}`, cursor:'pointer' }}>
            <div style={{ display:'flex', alignItems:'center', gap:12 }}>
              <div style={{ width:38, height:38, borderRadius:'50%', background:T.w04, border:`1px solid ${T.brd}`, display:'flex', alignItems:'center', justifyContent:'center' }}>
                <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={T.gold} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"><path d={item.icon}/></svg>
              </div>
              <div>
                <p style={{ fontSize: fs.base, fontWeight:500, color:T.w, margin:0 }}>{item.label}</p>
                <p style={{ fontSize:10, color:T.w40, margin:'2px 0 0' }}>{item.sub}</p>
              </div>
            </div>
            <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke={T.w15} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6"/></svg>
          </div>
        ))}
        {/* Idioma */}
        <div style={{ background:T.bg3, borderRadius:16, padding:16, border:`1px solid ${T.brd}`, marginBottom:14 }}>
          <p style={{ fontSize:11, fontWeight:700, color:T.w40, textTransform:'uppercase', letterSpacing:'0.1em', margin:'0 0 12px' }}>Idioma / Language</p>
          <LanguageSelector />
        </div>
        <div style={{ marginTop:14 }}>
          <Button label="Bloquear Wallet" onClick={lock} variant="ghost"/>
        </div>
        <p style={{ fontSize:9, color:T.w15, textAlign:'center', marginTop:16 }}>CTG One Wallet v1.0.0 · Polygon Network · {user?.address ? shortenAddress(user.address) : ''}</p>
      </div>
    </div>
  )
}
