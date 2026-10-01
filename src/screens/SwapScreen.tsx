import { useState } from 'react'
import { useWalletStore } from '@/store/walletStore'
import { AssetIcon } from '@/components/ui/AssetIcon'
import { Badge, Button, InfoBox, Row, ScreenHeader } from '@/components/ui/primitives'
import { AssetSelectModal } from '@/components/ui/AssetSelectModal'
import { T, fs } from '@/components/ui/tokens'
import { ASSETS } from '@/constants'
import { fmtCrypto, fmtUSD } from '@/utils'
import type { AssetSymbol } from '@/types'

interface Props { onNavigate: (s: string) => void }

/**
 * Quote-only swap surface.
 *
 * Legacy code used to fabricate a completed swap by mutating local balances and
 * inserting a fake confirmed transaction. That is prohibited now that CTG One
 * owns canonical transaction state. Execution remains closed until swaps have a
 * reviewed server-created intent, authorization, same-hash registration and
 * trusted reconciliation lifecycle of their own.
 */
export default function SwapScreen({ onNavigate }: Props) {
  const balances = useWalletStore(s => s.balances)
  const prices = useWalletStore(s => s.prices)

  const [fromSym, setFromSym] = useState<AssetSymbol>('CTG')
  const [toSym, setToSym] = useState<AssetSymbol>('USDC')
  const [amount, setAmount] = useState('')
  const [showFromModal, setShowFromModal] = useState(false)
  const [showToModal, setShowToModal] = useState(false)
  const SLIPPAGE = 0.5

  const numAmt = Number.parseFloat(amount) || 0
  const maxBal = Number.parseFloat(balances[fromSym]?.balance ?? '0')
  const fromP = prices[fromSym] ?? ASSETS[fromSym].priceUSD
  const toP = prices[toSym] ?? ASSETS[toSym].priceUSD
  const toAmt = numAmt > 0 && toP > 0 ? (numAmt * fromP / toP) * (1 - SLIPPAGE / 100) : 0
  const rate = toP > 0 ? fromP / toP : 0
  const quoteValid = numAmt > 0 && numAmt <= maxBal && fromSym !== toSym && fromP > 0 && toP > 0

  const flip = () => {
    setFromSym(toSym)
    setToSym(fromSym)
    setAmount('')
  }

  return (
    <div style={{ flex:1, minWidth:0, display:'flex', flexDirection:'column', position:'relative', overflow:'hidden' }}>
      {showFromModal && (
        <AssetSelectModal
          title="Seleccionar activo a enviar"
          selected={fromSym}
          balances={balances}
          prices={prices}
          onSelect={sym => {
            setFromSym(sym)
            if (sym === toSym) setToSym(fromSym)
          }}
          onClose={() => setShowFromModal(false)}
        />
      )}
      {showToModal && (
        <AssetSelectModal
          title="Seleccionar activo a recibir"
          selected={toSym}
          balances={balances}
          prices={prices}
          exclude={fromSym}
          onSelect={setToSym}
          onClose={() => setShowToModal(false)}
        />
      )}

      <ScreenHeader title="Swap de Activos" onBack={() => onNavigate('home')}/>

      <div style={{ flex:1, minWidth:0, width:'100%', boxSizing:'border-box', padding:'0 20px', overflowY:'auto', overflowX:'hidden' }}>
        <InfoBox color={T.amber}>
          Swap está en modo de cotización. La ejecución permanecerá deshabilitada hasta que CTG One implemente un durable swap intent con autorización y reconciliación canónica. Ningún balance se modifica desde esta pantalla.
        </InfoBox>

        <div style={{ minWidth:0, background:T.bg3, borderRadius:12, padding:'10px 14px', margin:'14px 0', border:`1px solid ${T.brd}`, display:'flex', gap:12, justifyContent:'space-between', alignItems:'center' }}>
          <span style={{ minWidth:0, flex:'1 1 42%', fontSize:11, color:T.w40, lineHeight:1.35 }}>Tipo de cambio estimado</span>
          <span style={{ minWidth:0, flex:'1 1 58%', fontSize:11, fontWeight:600, color:T.w, textAlign:'right', lineHeight:1.35, overflowWrap:'anywhere' }}>
            {rate > 0 ? `1 ${fromSym} = ${rate >= 1 ? rate.toFixed(4) : rate.toFixed(6)} ${toSym}` : 'Cotización no disponible'}
          </span>
        </div>

        <div style={{ minWidth:0, background:T.bg3, borderRadius:14, padding:16, border:`1px solid ${T.brd}`, marginBottom:8, overflow:'hidden' }}>
          <div style={{ minWidth:0, display:'flex', gap:10, justifyContent:'space-between', marginBottom:10 }}>
            <span style={{ flexShrink:0, fontSize:fs.xs, color:T.w40, fontWeight:700, textTransform:'uppercase', letterSpacing:'0.1em' }}>Envías</span>
            <span style={{ minWidth:0, fontSize:fs.xs, color:T.w40, textAlign:'right', overflowWrap:'anywhere' }}>Disponible: {fmtCrypto(maxBal, ASSETS[fromSym].decimals)} {fromSym}</span>
          </div>
          <div style={{ minWidth:0, display:'flex', alignItems:'center', gap:10 }}>
            <button
              onClick={() => setShowFromModal(true)}
              style={{ display:'flex', alignItems:'center', gap:7, padding:'8px 10px', borderRadius:10, background:T.bg4, border:`1px solid ${T.brd}`, cursor:'pointer', flexShrink:0 }}
            >
              <AssetIcon symbol={fromSym} size={22}/>
              <span style={{ fontSize:12, fontWeight:700, color:T.w }}>{fromSym}</span>
              <svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke={T.w40} strokeWidth={2} strokeLinecap="round"><path d="M6 9l6 6 6-6"/></svg>
            </button>
            <input
              value={amount}
              inputMode="decimal"
              aria-label={`Cantidad de ${fromSym} a cotizar`}
              onChange={e => setAmount(e.target.value.replace(/[^0-9.]/g,''))}
              placeholder="0.00"
              style={{ flex:'1 1 0', minWidth:0, width:0, maxWidth:'100%', boxSizing:'border-box', background:'none', border:'none', fontSize:24, fontWeight:300, color:T.w, outline:'none', textAlign:'right', fontFamily:'inherit' }}
            />
          </div>
          <div style={{ minWidth:0, display:'flex', gap:5, marginTop:10 }}>
            {['25%','50%','75%','MAX'].map(p => (
              <button
                key={p}
                onClick={() => setAmount(p === 'MAX' ? String(maxBal) : String(Number.parseFloat((maxBal * Number.parseInt(p) / 100).toFixed(6))))}
                style={{ minWidth:0, flex:1, padding:'5px 0', borderRadius:7, border:`1px solid ${T.brd}`, background:T.w04, color:T.w40, fontSize:9, fontWeight:700, cursor:'pointer', fontFamily:'inherit' }}
              >
                {p}
              </button>
            ))}
          </div>
          {numAmt > 0 && <p style={{ fontSize:10, color:T.w40, margin:'8px 0 0', textAlign:'right', overflowWrap:'anywhere' }}>≈ {fmtUSD(numAmt * fromP)}</p>}
        </div>

        <div style={{ display:'flex', justifyContent:'center', margin:'4px 0' }}>
          <button onClick={flip} aria-label="Invertir activos" style={{ width:36, height:36, borderRadius:'50%', background:T.bg4, border:`1px solid ${T.brd}`, display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer' }}>
            <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={T.gold} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
              <path d="M7 16V4m0 12-3-3m3 3 3-3M17 8v12m0-12 3 3m-3-3-3 3"/>
            </svg>
          </button>
        </div>

        <div style={{ minWidth:0, background:T.bg3, borderRadius:14, padding:16, border:`1px solid ${T.brd}`, marginBottom:14, overflow:'hidden' }}>
          <div style={{ minWidth:0, display:'flex', flexWrap:'wrap', gap:8, justifyContent:'space-between', alignItems:'center', marginBottom:10 }}>
            <span style={{ minWidth:0, fontSize:fs.xs, color:T.w40, fontWeight:700, textTransform:'uppercase', letterSpacing:'0.1em' }}>Recibirías aprox.</span>
            <div style={{ maxWidth:'100%' }}><Badge label={`Slippage ilustrativo ${SLIPPAGE}%`}/></div>
          </div>
          <div style={{ minWidth:0, display:'flex', alignItems:'center', gap:10 }}>
            <button
              onClick={() => setShowToModal(true)}
              style={{ display:'flex', alignItems:'center', gap:7, padding:'8px 10px', borderRadius:10, background:T.bg4, border:`1px solid ${T.brd}`, cursor:'pointer', flexShrink:0 }}
            >
              <AssetIcon symbol={toSym} size={22}/>
              <span style={{ fontSize:12, fontWeight:700, color:T.w }}>{toSym}</span>
              <svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke={T.w40} strokeWidth={2} strokeLinecap="round"><path d="M6 9l6 6 6-6"/></svg>
            </button>
            <div style={{ minWidth:0, flex:'1 1 0', textAlign:'right', overflow:'hidden' }}>
              <p style={{ minWidth:0, fontSize:24, fontWeight:300, color:toAmt > 0 ? T.w : T.w25, margin:0, overflowWrap:'anywhere' }}>{toAmt > 0 ? fmtCrypto(toAmt, ASSETS[toSym].decimals) : '0.00'}</p>
              {toAmt > 0 && <p style={{ fontSize:10, color:T.w40, margin:'4px 0 0', overflowWrap:'anywhere' }}>≈ {fmtUSD(toAmt * toP)}</p>}
            </div>
          </div>
        </div>

        {quoteValid && (
          <div style={{ minWidth:0, background:T.bg3, borderRadius:12, padding:'12px 14px', marginBottom:2, border:`1px solid ${T.brd}`, overflow:'hidden' }}>
            <Row label="Estado" value="Quote-only · no ejecución"/>
            <Row label="Ruta" value={`${fromSym} → ${toSym}`}/>
            <Row label="Slippage mostrado" value={`${SLIPPAGE}%`}/>
            <Row label="Mínimo ilustrativo" value={`${fmtCrypto(toAmt * 0.995, ASSETS[toSym].decimals)} ${toSym}`}/>
          </div>
        )}

        <Button
          label="Swap en migración canónica"
          disabled
          onClick={() => undefined}
          style={{ marginTop:14 }}
        />
        <div style={{ height:20 }}/>
      </div>
    </div>
  )
}
