// ── SEND SCREEN ────────────────────────────────────────────
import React, { useState } from 'react'
import { useWalletStore } from '@/store/walletStore'
import { AssetIcon } from '@/components/ui/AssetIcon'
import { Button, Row, ScreenHeader, InfoBox } from '@/components/ui/primitives'
import { ConfirmTxModal } from '@/components/ui/PinScreen'
import { T, br, fs } from '@/components/ui/tokens'
import { ASSETS, ASSET_SYMBOLS, POLYGON_ADDRESS_REGEX } from '@/constants'
import { verifyPin } from '@/services/securityService'
import { fmtCrypto, generateTxId, isValidAddress } from '@/utils'
import type { AssetSymbol, Transaction } from '@/types'
import toast from 'react-hot-toast'

export const SendScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const balances  = useWalletStore(s => s.balances)
  const prices    = useWalletStore(s => s.prices)
  const addTx     = useWalletStore(s => s.addTransaction)
  const setBalances = useWalletStore(s => s.setBalances)

  const [asset,   setAsset]   = useState<AssetSymbol>('CTG')
  const [to,      setTo]      = useState('')
  const [amount,  setAmount]  = useState('')
  const [showPin, setShowPin] = useState(false)
  const [done,    setDone]    = useState(false)

  const numAmt = parseFloat(amount) || 0
  const maxBal = parseFloat(balances[asset]?.balance ?? '0')
  const priceP = prices[asset] ?? ASSETS[asset].priceUSD
  const addrErr = to.length > 0 && !isValidAddress(to) ? 'Dirección Polygon inválida (debe empezar con 0x y tener 42 caracteres)' : undefined
  const canSend = numAmt > 0 && numAmt <= maxBal && isValidAddress(to)

  const confirm = async (pin: string): Promise<boolean> => {
    const valid = await verifyPin(pin)
    if (!valid) return false
    // In production: call blockchainService.sendToken(signer, asset, to, amount)
    await new Promise(r => setTimeout(r, 1000))
    const newBal = Math.max(0, maxBal - numAmt)
    setBalances({ ...balances, [asset]: { ...balances[asset], balance: String(newBal), balanceUSD: newBal * priceP } })
    addTx({ id: generateTxId(), type:'send', status:'confirmed', hash:'0x'+Math.random().toString(16).slice(2,18), asset, amount, amountUSD: numAmt*priceP, to, fee:'0.001', feeUSD:0, timestamp:Date.now() })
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
      {showPin && <ConfirmTxModal title="Confirmar envío" details={[{ label:'Para', value: to.slice(0,8)+'…'+to.slice(-6) }, { label:'Cantidad', value:`${amount} ${asset}` }, { label:'Fee red', value:'~$0.01 USD' }]} onConfirm={confirm} onCancel={() => setShowPin(false)}/>}
      <ScreenHeader title="Enviar" onBack={onBack}/>
      <div style={{ flex:1, padding:'16px 20px', overflowY:'auto' }}>
        <label style={{ fontSize:fs.xs, fontWeight:700, color:T.w40, textTransform:'uppercase', letterSpacing:'0.1em', display:'block', marginBottom:8 }}>Activo</label>
        <select value={asset} onChange={e => setAsset(e.target.value as AssetSymbol)} style={{ width:'100%', padding:'13px 16px', background:T.bg3, border:`1px solid ${T.brd}`, borderRadius:br.md, fontSize:14, color:T.w, outline:'none', marginBottom:14, fontFamily:'inherit' }}>
          {ASSET_SYMBOLS.map(s => <option key={s} value={s}>{ASSETS[s].name} ({fmtCrypto(balances[s]?.balance ?? '0', ASSETS[s].decimals)} {s})</option>)}
        </select>
        <label style={{ fontSize:fs.xs, fontWeight:700, color:T.w40, textTransform:'uppercase', letterSpacing:'0.1em', display:'block', marginBottom:6 }}>Dirección de destino</label>
        <input value={to} onChange={e => setTo(e.target.value)} placeholder="0x742d35Cc..." style={{ width:'100%', padding:'13px 16px', background:T.bg3, border:`1px solid ${addrErr ? T.red : T.brd}`, borderRadius:br.md, fontSize:13, color:T.w, outline:'none', boxSizing:'border-box' as const, fontFamily:'monospace', marginBottom:4 }}/>
        {addrErr && <p style={{ fontSize:fs.xs, color:T.red, margin:'0 0 10px' }}>{addrErr}</p>}
        {!addrErr && <div style={{ marginBottom:14 }}/>}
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
