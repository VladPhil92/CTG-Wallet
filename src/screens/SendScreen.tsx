// ── SEND SCREEN ──────────────────────────────────────────────────
import { useState } from 'react'
import { useWalletStore } from '@/store/walletStore'
import { Button, Row, ScreenHeader, InfoBox } from '@/components/ui/primitives'
import { ConfirmTxModal } from '@/components/ui/PinScreen'
import { AssetSelectModal } from '@/components/ui/AssetSelectModal'
import { T, br, fs } from '@/components/ui/tokens'
import { ASSETS } from '@/constants'
import { verifyPin } from '@/services/securityService'
import { fmtCrypto, generateTxId, isValidAddress } from '@/utils'
import type { AssetSymbol } from '@/types'
import toast from 'react-hot-toast'

// Mock P2P directory (replace with real serverless lookup endpoint)
const P2P_DIRECTORY: Record<string, { address: string; name: string; avatar?: string }> = {
  '+573001234567':   { address: '0xAb8483F64d9C6d1EcF9b849Ae677dD3315835cb2', name: 'Carlos M.' },
  '+573109876543':   { address: '0x5B38Da6a701c568545dCfcB03FcB875f56beddC4', name: 'Ana R.' },
  'juan@ctgone.com': { address: '0x78731D3Ca6b7E34aC0F824c42a7cC18A495cabaB', name: 'Juan P.' },
  'maria@ctgone.com':{ address: '0x617F2E2fD72FD9D5503197092AC168c91465E7f2', name: 'María L.' },
}

// ── RECENT CONTACTS ──────────────────────────────────────────
const CONTACTS_KEY = 'ctg_contacts'
const MAX_CONTACTS = 5

interface RecentContact { query: string; name: string; address: string; lastUsed: number }

function loadContacts(): RecentContact[] {
  try { return JSON.parse(localStorage.getItem(CONTACTS_KEY) ?? '[]') } catch { return [] }
}

function saveContact(contact: RecentContact) {
  const existing = loadContacts().filter(c => c.query !== contact.query)
  const updated  = [{ ...contact, lastUsed: Date.now() }, ...existing].slice(0, MAX_CONTACTS)
  localStorage.setItem(CONTACTS_KEY, JSON.stringify(updated))
}

export const SendScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const balances    = useWalletStore(s => s.balances)
  const prices      = useWalletStore(s => s.prices)
  const addTx       = useWalletStore(s => s.addTransaction)
  const setBalances = useWalletStore(s => s.setBalances)

  const [tab,         setTab]         = useState<'address' | 'p2p'>('address')
  const [asset,       setAsset]       = useState<AssetSymbol>('CTG')
  const [showAsset,   setShowAsset]   = useState(false)
  const [to,          setTo]          = useState('')
  const [p2pQuery,    setP2pQuery]    = useState('')
  const [p2pResult,   setP2pResult]   = useState<{ address: string; name: string } | null | undefined>(undefined)
  const [p2pLooking,  setP2pLooking]  = useState(false)
  const [amount,      setAmount]      = useState('')
  const [showPin,     setShowPin]     = useState(false)
  const [done,        setDone]        = useState(false)
  const [contacts,    setContacts]    = useState<RecentContact[]>(() => loadContacts())

  const resolvedTo = tab === 'p2p' ? (p2pResult?.address ?? '') : to

  const numAmt = parseFloat(amount) || 0
  const maxBal = parseFloat(balances[asset]?.balance ?? '0')
  const priceP = prices[asset] ?? ASSETS[asset].priceUSD
  const addrErr = to.length > 0 && !isValidAddress(to) && tab === 'address' ? 'Dirección Polygon inválida (debe empezar con 0x y tener 42 caracteres)' : undefined
  const canSend = numAmt > 0 && numAmt <= maxBal && isValidAddress(resolvedTo)

  const lookupP2P = async () => {
    if (!p2pQuery.trim()) return
    setP2pLooking(true)
    setP2pResult(undefined)
    await new Promise(r => setTimeout(r, 700)) // simulate network
    const found = P2P_DIRECTORY[p2pQuery.trim()]
    setP2pResult(found ?? null)
    setP2pLooking(false)
  }

  // addTx uses resolvedTo (address tab or P2P lookup)
  const confirmSend = async (pin: string): Promise<boolean> => {
    const valid = await verifyPin(pin)
    if (!valid) return false
    await new Promise(r => setTimeout(r, 1000))
    const newBal = Math.max(0, maxBal - numAmt)
    setBalances({ ...balances, [asset]: { ...balances[asset], balance: String(newBal), balanceUSD: newBal * priceP } })
    addTx({ id: generateTxId(), type:'send', status:'confirmed', hash:'0x'+Math.random().toString(16).slice(2,18), asset, amount, amountUSD: numAmt*priceP, to: resolvedTo, fee:'0.001', feeUSD:0, timestamp:Date.now() })
    // Save P2P contact if used
    if (tab === 'p2p' && p2pResult && p2pQuery.trim()) {
      saveContact({ query: p2pQuery.trim(), name: p2pResult.name, address: p2pResult.address, lastUsed: Date.now() })
      setContacts(loadContacts())
    }
    toast.success('Transacción enviada'); setDone(true); return true
  }

  if (done) return (
    <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:36 }}>
      <div style={{ width:64, height:64, borderRadius:'50%', background:T.greenD, display:'flex', alignItems:'center', justifyContent:'center', marginBottom:16 }}>
        <svg width={30} height={30} viewBox="0 0 24 24" fill="none" stroke={T.green} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
      </div>
      <p style={{ fontSize:18, fontWeight:600, color:T.w, margin:'0 0 4px' }}>Enviado</p>
      <p style={{ fontSize:12, color:T.w40, margin:'0 0 24px', textAlign:'center' }}>{fmtCrypto(amount, ASSETS[asset].decimals)} {asset} · Confirmando en Polygon</p>
      <Button label="Volver" onClick={onBack} variant="ghost" fullWidth={false} style={{ padding:'12px 36px' }}/>
    </div>
  )

  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column', position:'relative' }}>
      {showPin && <ConfirmTxModal title="Confirmar envío" details={[
        { label:'Para', value: tab === 'p2p' && p2pResult ? `${p2pResult.name} (${resolvedTo.slice(0,8)}…)` : resolvedTo.slice(0,8)+'…'+resolvedTo.slice(-6) },
        { label:'Cantidad', value:`${amount} ${asset}` },
        { label:'Fee red', value:'~$0.01 USD' },
      ]} onConfirm={confirmSend} onCancel={() => setShowPin(false)}/> }

      {showAsset && (
        <AssetSelectModal
          title="Seleccionar activo"
          selected={asset}
          balances={balances}
          prices={prices}
          onSelect={setAsset}
          onClose={() => setShowAsset(false)}
        />
      )}

      <ScreenHeader title="Enviar" onBack={onBack}/>
      <div style={{ flex:1, padding:'16px 20px', overflowY:'auto' }}>

        {/* Asset selector */}
        <label style={{ fontSize:fs.xs, fontWeight:700, color:T.w40, textTransform:'uppercase', letterSpacing:'0.1em', display:'block', marginBottom:8 }}>Activo</label>
        <button
          onClick={() => setShowAsset(true)}
          style={{ width:'100%', display:'flex', alignItems:'center', gap:10, padding:'12px 16px', background:T.bg3, border:`1px solid ${T.brd}`, borderRadius:br.md, cursor:'pointer', marginBottom:14 }}
        >
          <img src={`/icons/${asset.toLowerCase()}.png`} onError={e => { (e.target as HTMLImageElement).style.display='none' }} style={{ width:24, height:24, borderRadius:'50%' }} alt=""/>
          <span style={{ flex:1, fontSize:fs.sm, fontWeight:700, color:T.w, textAlign:'left' }}>{ASSETS[asset].name} ({fmtCrypto(balances[asset]?.balance ?? '0', ASSETS[asset].decimals)} {asset})</span>
          <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={T.w40} strokeWidth={2} strokeLinecap="round"><path d="M6 9l6 6 6-6"/></svg>
        </button>

        {/* Tabs: Dirección vs Teléfono/Email */}
        <div style={{ display:'flex', gap:6, marginBottom:14, background:T.bg3, borderRadius:10, padding:4, border:`1px solid ${T.brd}` }}>
          {(['address','p2p'] as const).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              style={{
                flex:1, padding:'8px 0', borderRadius:8, border:'none', cursor:'pointer',
                background: tab === t ? T.goldD : 'transparent',
                color: tab === t ? T.gold : T.w40,
                fontSize:fs.xs, fontWeight: tab === t ? 700 : 400,
                fontFamily:'inherit',
              }}
            >
              {t === 'address' ? '0x Dirección' : '📱 Tel / Email'}
            </button>
          ))}
        </div>

        {/* Address tab */}
        {tab === 'address' && (
          <>
            <label style={{ fontSize:fs.xs, fontWeight:700, color:T.w40, textTransform:'uppercase', letterSpacing:'0.1em', display:'block', marginBottom:6 }}>Dirección Polygon</label>
            <input value={to} onChange={e => setTo(e.target.value)} placeholder="0x742d35Cc..." style={{ width:'100%', padding:'13px 16px', background:T.bg3, border:`1px solid ${addrErr ? T.red : T.brd}`, borderRadius:br.md, fontSize:13, color:T.w, outline:'none', boxSizing:'border-box' as const, fontFamily:'monospace', marginBottom:4 }}/>
            {addrErr && <p style={{ fontSize:fs.xs, color:T.red, margin:'0 0 10px' }}>{addrErr}</p>}
            {!addrErr && <div style={{ marginBottom:14 }}/>}
          </>
        )}

        {/* P2P tab */}
        {tab === 'p2p' && (
          <div style={{ marginBottom:14 }}>
            {/* Recent contacts chips */}
            {contacts.length > 0 && (
              <div style={{ marginBottom:10 }}>
                <p style={{ fontSize:fs.xs, color:T.w25, margin:'0 0 6px', fontWeight:700, textTransform:'uppercase', letterSpacing:'0.1em' }}>Recientes</p>
                <div style={{ display:'flex', gap:6, flexWrap:'wrap' as const }}>
                  {contacts.map(c => (
                    <button
                      key={c.query}
                      onClick={() => {
                        setP2pQuery(c.query)
                        setP2pResult({ address: c.address, name: c.name })
                      }}
                      style={{
                        display:'flex', alignItems:'center', gap:5,
                        padding:'5px 10px',
                        background: p2pQuery===c.query ? T.goldD : T.bg3,
                        border:`1px solid ${p2pQuery===c.query ? T.gold : T.brd}`,
                        borderRadius:20, cursor:'pointer', fontFamily:'inherit',
                      }}
                    >
                      <div style={{ width:18, height:18, borderRadius:'50%', background:T.goldD, border:`1px solid ${T.brd}`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:9, fontWeight:700, color:T.gold }}>
                        {c.name[0]}
                      </div>
                      <span style={{ fontSize:fs.xs, fontWeight:600, color: p2pQuery===c.query ? T.gold : T.w60 }}>{c.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <label style={{ fontSize:fs.xs, fontWeight:700, color:T.w40, textTransform:'uppercase', letterSpacing:'0.1em', display:'block', marginBottom:6 }}>Teléfono o Email</label>
            <div style={{ display:'flex', gap:8 }}>
              <input
                value={p2pQuery}
                onChange={e => { setP2pQuery(e.target.value); setP2pResult(undefined) }}
                placeholder="+57300... o usuario@correo.com"
                style={{ flex:1, padding:'12px 14px', background:T.bg3, border:`1px solid ${T.brd}`, borderRadius:br.md, fontSize:fs.sm, color:T.w, outline:'none', fontFamily:'inherit' }}
                onKeyDown={e => e.key === 'Enter' && lookupP2P()}
              />
              <button
                onClick={lookupP2P}
                disabled={p2pLooking || !p2pQuery.trim()}
                style={{ padding:'0 16px', background:T.goldD, border:`1px solid ${T.brd}`, borderRadius:br.md, cursor:'pointer', fontSize:fs.xs, fontWeight:700, color:T.gold, fontFamily:'inherit' }}
              >
                {p2pLooking ? '⏳' : 'Buscar'}
              </button>
            </div>
            {p2pResult === null && (
              <p style={{ fontSize:fs.xs, color:T.red, margin:'8px 0 0' }}>❌ Usuario no encontrado en CTG One</p>
            )}
            {p2pResult && (
              <div style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 14px', background:T.greenD, borderRadius:10, border:`1px solid ${T.green}30`, marginTop:8 }}>
                <div style={{ width:32, height:32, borderRadius:'50%', background:T.goldD, border:`1px solid ${T.brd}`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:14 }}>👤</div>
                <div>
                  <p style={{ fontSize:fs.sm, fontWeight:700, color:T.green, margin:0 }}>{p2pResult.name}</p>
                  <p style={{ fontSize:10, color:T.w40, margin:0, fontFamily:'monospace' }}>{p2pResult.address.slice(0,10)}…{p2pResult.address.slice(-6)}</p>
                </div>
                <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={T.green} strokeWidth={2.5} strokeLinecap="round" style={{ marginLeft:'auto' }}><path d="M20 6 9 17l-5-5"/></svg>
              </div>
            )}
            <p style={{ fontSize:10, color:T.w25, margin:'8px 0 0', lineHeight:1.5 }}>
              Demo: usa <strong style={{ color:T.w40 }}>+573001234567</strong> o <strong style={{ color:T.w40 }}>juan@ctgone.com</strong>
            </p>
          </div>
        )}

        {/* Amount */}
        <label style={{ fontSize:fs.xs, fontWeight:700, color:T.w40, textTransform:'uppercase', letterSpacing:'0.1em', display:'block', marginBottom:6 }}>Cantidad</label>
        <div style={{ position:'relative', marginBottom:8 }}>
          <input value={amount} onChange={e => setAmount(e.target.value.replace(/[^0-9.]/g,''))} placeholder="0.00" style={{ width:'100%', padding:'13px 60px 13px 16px', background:T.bg3, border:`1px solid ${T.brd}`, borderRadius:br.md, fontSize:22, fontWeight:300, color:T.w, outline:'none', boxSizing:'border-box' as const, fontFamily:'inherit' }}/>
          <span style={{ position:'absolute', right:16, top:'50%', transform:'translateY(-50%)', fontSize:fs.base, fontWeight:700, color:T.gold }}>{asset}</span>
        </div>
        <button onClick={() => setAmount(String(maxBal))} style={{ background:T.goldD, border:`1px solid ${T.brd}`, borderRadius:8, padding:'4px 10px', cursor:'pointer', fontSize:10, fontWeight:700, color:T.gold, marginBottom:14, fontFamily:'inherit' }}>MAX</button>
        {canSend && <div style={{ marginBottom:14 }}><Row label="Valor aproximado" value={`$${(numAmt*priceP).toFixed(2)} USD`}/><Row label="Fee de red" value="~$0.01 USD (Polygon)"/></div>}
        <InfoBox color={T.amber}>Verifica la dirección cuidadosamente. Las transacciones en blockchain son irreversibles.</InfoBox>
        <Button label="Enviar con PIN" disabled={!canSend} onClick={() => setShowPin(true)} style={{ marginTop:14 }}/>
      </div>
    </div>
  )
}
export default SendScreen
