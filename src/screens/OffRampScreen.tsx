import { useState, useMemo } from 'react'
import { useWalletStore } from '@/store/walletStore'
import { AssetIcon } from '@/components/ui/AssetIcon'
import { Button, Badge, Row, StepIndicator, ScreenHeader, InfoBox } from '@/components/ui/primitives'
import { ConfirmTxModal } from '@/components/ui/PinScreen'
import { T, br, fs } from '@/components/ui/tokens'
import { ASSETS, ASSET_SYMBOLS, FIAT_CURRENCIES } from '@/constants'
import { calculateOffRampQuote } from '@/services/offRampService'
import { verifyPin } from '@/services/securityService'
import { fmtCrypto, generateTxId } from '@/utils'
import type { AssetSymbol, FiatCurrency, BankAccount, Transaction } from '@/types'
import toast from 'react-hot-toast'

interface Props { onNavigate: (s: string) => void }

type Step = 1 | 2 | 3

// Brand colors for each bank
const BANK_CONFIG: Record<string, { color: string; initials: string }> = {
  Bancolombia:  { color: '#F9B000', initials: 'BC' },
  Davivienda:   { color: '#C8202B', initials: 'DV' },
  'Wise USD':   { color: '#9EE04A', initials: 'WI' },
  Nequi:        { color: '#5000FA', initials: 'NQ' },
  BBVA:         { color: '#004BB8', initials: 'BB' },
  'Banco de Bogotá': { color: '#003F8C', initials: 'BB' },
}

export default function OffRampScreen({ onNavigate }: Props) {
  const balances     = useWalletStore(s => s.balances)
  const prices       = useWalletStore(s => s.prices)
  const fiatRates    = useWalletStore(s => s.fiatRates)
  const bankAccounts = useWalletStore(s => s.bankAccounts)
  const currency     = useWalletStore(s => s.currency)
  const addTx        = useWalletStore(s => s.addTransaction)
  const setBalances  = useWalletStore(s => s.setBalances)

  const [step,       setStep]      = useState<Step>(1)
  const [asset,      setAsset]     = useState<AssetSymbol>('USDC')
  const [amount,     setAmount]    = useState('')
  const [fiatCur,    setFiatCur]   = useState<FiatCurrency>(currency)
  const [bankId,     setBankId]    = useState<string>(bankAccounts[0]?.id ?? 'b1')
  const [showPin,    setShowPin]   = useState(false)
  const [done,       setDone]      = useState(false)
  const [loading,    setLoading]   = useState(false)
  const [showFees,   setShowFees]  = useState(false)

  const numAmt  = parseFloat(amount) || 0
  const maxBal  = parseFloat(balances[asset]?.balance ?? '0')
  const priceP  = prices[asset] ?? ASSETS[asset].priceUSD
  const fiatRt  = fiatRates[fiatCur]?.rate ?? 1

  const quote = useMemo(() => {
    if (numAmt <= 0) return null
    return calculateOffRampQuote(asset, amount, fiatCur, priceP, fiatRt)
  }, [asset, amount, fiatCur, priceP, fiatRt, numAmt])

  const bank = bankAccounts.find(b => b.id === bankId) ?? {
    id:'b1', name:'Bancolombia', last4:'4521', accountType:'savings' as const, currency:'COP' as FiatCurrency, isVerified:true, isDefault:true,
  }
  const canProceed1 = numAmt > 0 && numAmt <= maxBal
  const curFiat = FIAT_CURRENCIES.find(c => c.code === fiatCur)!

  // Mock banks if store empty
  const displayBanks: BankAccount[] = bankAccounts.length > 0 ? bankAccounts : [
    { id:'b1', name:'Bancolombia', last4:'4521', accountType:'savings',  currency:'COP', isVerified:true,  isDefault:true  },
    { id:'b2', name:'Davivienda',  last4:'8834', accountType:'checking', currency:'COP', isVerified:false, isDefault:false },
    { id:'b3', name:'Wise USD',    last4:'2291', accountType:'digital',  currency:'USD', isVerified:true,  isDefault:false },
  ]

  const confirmWithdrawal = async (pin: string): Promise<boolean> => {
    const valid = await verifyPin(pin)
    if (!valid) return false

    setLoading(true)
    // Simulate network call (replace with Transak SDK call)
    await new Promise(r => setTimeout(r, 1500))

    // Deduct balance
    const newBal = Math.max(0, maxBal - numAmt)
    setBalances({
      ...balances,
      [asset]: { ...balances[asset], balance: String(newBal), balanceUSD: newBal * priceP },
    })

    // Record transaction
    const tx: Transaction = {
      id:          generateTxId(),
      type:        'offramp',
      status:      'confirmed',
      hash:        '0x' + Math.random().toString(16).slice(2, 18) + Math.random().toString(16).slice(2, 18),
      asset,
      amount:      amount,
      amountUSD:   numAmt * priceP,
      fee:         '0.001',
      feeUSD:      0.001 * (prices['POL'] ?? 0.41),
      timestamp:   Date.now(),
      fiatAmount:  quote?.fiatAmount,
      fiatCurrency: fiatCur,
      bankId,
      description: `Retiro → ${bank.name} ****${bank.last4}`,
    }
    addTx(tx)

    setLoading(false)
    setShowPin(false)
    setDone(true)
    toast.success('Retiro iniciado correctamente')
    return true
  }

  if (done && quote) return (
    <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:36 }}>
      <div style={{ width:72, height:72, borderRadius:'50%', background:T.greenD, display:'flex', alignItems:'center', justifyContent:'center', marginBottom:20, boxShadow:`0 0 40px rgba(74,222,128,0.15)` }}>
        <svg width={34} height={34} viewBox="0 0 24 24" fill="none" stroke={T.green} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 21h18M3 10h18m-9-7-9 7h18z"/><path d="M5 10v8m4-8v8m6-8v8m4-8v8"/>
        </svg>
      </div>
      <p style={{ fontSize:20, fontWeight:600, color:T.w, margin:'0 0 6px', textAlign:'center' }}>Retiro iniciado</p>
      <p style={{ fontSize:14, color:T.green, fontWeight:700, margin:'0 0 6px' }}>
        {curFiat.symbol}{quote.fiatAmount.toLocaleString()} {fiatCur}
      </p>
      <p style={{ fontSize:12, color:T.w40, margin:'0 0 4px', textAlign:'center' }}>{bank.name} ****{bank.last4}</p>
      <p style={{ fontSize:11, color:T.w25, margin:'0 0 24px', textAlign:'center' }}>Tiempo estimado: {quote.estimatedArrival}</p>
      <div style={{ background:T.bg3, borderRadius:12, padding:'10px 20px', border:`1px solid ${T.brd}`, marginBottom:28 }}>
        <p style={{ fontSize:9, color:T.w40, margin:0, textAlign:'center', textTransform:'uppercase', letterSpacing:'0.08em' }}>Proveedor de pago: Transak · ID: {quote.quoteId}</p>
      </div>
      <Button label="Volver al inicio" onClick={() => onNavigate('home')} variant="ghost" fullWidth={false} style={{ padding:'12px 36px' }}/>
    </div>
  )

  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column', position:'relative' }}>
      {showPin && quote && (
        <ConfirmTxModal
          title="Confirmar retiro a banco"
          details={[
            { label:'Enviás',    value:`${fmtCrypto(amount, ASSETS[asset].decimals)} ${asset}` },
            { label:'Recibes',   value:`${curFiat.symbol}${quote.fiatAmount.toLocaleString()} ${fiatCur}` },
            { label:'Fee total', value:`${curFiat.symbol}${quote.fee.toLocaleString()} ${fiatCur}` },
            { label:'Banco',     value:`${bank.name} ****${bank.last4}` },
            { label:'Tiempo',    value:quote.estimatedArrival },
          ]}
          onConfirm={confirmWithdrawal}
          onCancel={() => setShowPin(false)}
        />
      )}

      <ScreenHeader title="Retirar a Banco" onBack={() => onNavigate('home')}/>
      <StepIndicator steps={3} current={step}/>

      <div style={{ flex:1, padding:'0 20px', overflowY:'auto' }}>

        {/* ── STEP 1: Asset + Amount ── */}
        {step === 1 && (
          <div className="fade-in">
            <p style={{ fontSize: fs.base, fontWeight:600, color:T.w, margin:'0 0 16px' }}>¿Qué quieres convertir?</p>

            <label style={{ fontSize: fs.xs, fontWeight:700, color:T.w40, textTransform:'uppercase', letterSpacing:'0.1em', display:'block', marginBottom:8 }}>Activo</label>
            <div style={{ display:'flex', gap:8, marginBottom:16, flexWrap:'wrap' }}>
              {ASSET_SYMBOLS.map(sym => {
                const bal = parseFloat(balances[sym]?.balance ?? '0')
                if (bal === 0) return null
                return (
                  <button key={sym} onClick={() => setAsset(sym)} style={{
                    display:'flex', alignItems:'center', gap:7, padding:'10px 14px', borderRadius:12,
                    border:`1.5px solid ${asset===sym ? T.gold : T.brd}`,
                    background: asset===sym ? T.goldD : T.w04, cursor:'pointer',
                  }}>
                    <AssetIcon symbol={sym} size={22}/>
                    <div style={{ textAlign:'left' }}>
                      <p style={{ fontSize:11, fontWeight:700, color:asset===sym?T.gold:T.w, margin:0 }}>{sym}</p>
                      <p style={{ fontSize:9, color:T.w40, margin:0 }}>{fmtCrypto(bal, ASSETS[sym].decimals)}</p>
                    </div>
                  </button>
                )
              })}
            </div>

            <label style={{ fontSize: fs.xs, fontWeight:700, color:T.w40, textTransform:'uppercase', letterSpacing:'0.1em', display:'block', marginBottom:6 }}>Cantidad</label>
            <div style={{ position:'relative', marginBottom:8 }}>
              <input
                value={amount}
                onChange={e => setAmount(e.target.value.replace(/[^0-9.]/g, ''))}
                placeholder="0.00"
                style={{ width:'100%', padding:'15px 60px 15px 16px', background:T.bg3, border:`1px solid ${T.brd}`, borderRadius:br.md, fontSize:24, fontWeight:300, color:T.w, outline:'none', boxSizing:'border-box' as const, fontFamily:'inherit' }}
              />
              <span style={{ position:'absolute', right:16, top:'50%', transform:'translateY(-50%)', fontSize: fs.base, fontWeight:700, color:T.gold }}>{asset}</span>
            </div>

            <div style={{ display:'flex', gap:5, marginBottom:14 }}>
              {['25%','50%','75%','MAX'].map(p => (
                <button key={p} onClick={() => {
                  const v = p === 'MAX' ? maxBal : maxBal * parseInt(p) / 100
                  setAmount(parseFloat(v.toFixed(ASSETS[asset].decimals)).toString())
                }} style={{ flex:1, padding:'6px 0', borderRadius:8, border:`1px solid ${T.brd}`, background:T.w04, color:T.w40, fontSize:9, fontWeight:700, cursor:'pointer', fontFamily:'inherit' }}>{p}</button>
              ))}
            </div>

            {numAmt > 0 && (
              <div style={{ background:T.bg3, borderRadius:12, padding:'12px 14px', marginBottom:14, border:`1px solid ${T.brd}` }}>
                <Row label="Valor estimado" value={`$${(numAmt * priceP).toLocaleString('en-US', { minimumFractionDigits:2, maximumFractionDigits:2 })} USD`} bold/>
                <Row label="Precio actual" value={`$${priceP.toLocaleString('en-US', { minimumFractionDigits:2 })} / ${asset}`}/>
                {numAmt > maxBal && (
                  <p style={{ fontSize:10, color:T.red, margin:'8px 0 0' }}>⚠ Saldo insuficiente ({fmtCrypto(maxBal, ASSETS[asset].decimals)} {asset} disponible)</p>
                )}
              </div>
            )}

            <Button label="Continuar" disabled={!canProceed1} onClick={() => setStep(2)}/>
          </div>
        )}

        {/* ── STEP 2: Currency ── */}
        {step === 2 && (
          <div className="fade-in">
            <p style={{ fontSize: fs.base, fontWeight:600, color:T.w, margin:'0 0 16px' }}>¿En qué moneda recibes?</p>
            <div style={{ display:'flex', flexDirection:'column', gap:8, marginBottom:16 }}>
              {FIAT_CURRENCIES.map(c => {
                const q = calculateOffRampQuote(asset, amount, c.code, priceP, fiatRates[c.code]?.rate ?? 1)
                return (
                  <button key={c.code} onClick={() => setFiatCur(c.code)} style={{
                    display:'flex', justifyContent:'space-between', alignItems:'center', padding:'14px 16px', borderRadius:14,
                    border:`1.5px solid ${fiatCur===c.code ? T.gold : T.brd}`,
                    background: fiatCur===c.code ? T.goldD : T.w04, cursor:'pointer',
                  }}>
                    <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                      <span style={{ fontSize:22 }}>{c.flag}</span>
                      <div style={{ textAlign:'left' }}>
                        <p style={{ fontSize: fs.base, fontWeight:600, color:fiatCur===c.code?T.gold:T.w, margin:0 }}>{c.code}</p>
                        <p style={{ fontSize:10, color:T.w40, margin:0 }}>{c.name}</p>
                      </div>
                    </div>
                    <div style={{ textAlign:'right' }}>
                      <p style={{ fontSize:13, fontWeight:600, color:T.w, margin:0 }}>{c.symbol}{q.fiatAmount.toLocaleString()}</p>
                      <p style={{ fontSize:9, color:T.w40, margin:'2px 0 0' }}>TRM: {(fiatRates[c.code]?.rate ?? 1).toLocaleString(undefined, { maximumFractionDigits:2 })}</p>
                    </div>
                  </button>
                )
              })}
            </div>
            <div style={{ display:'flex', gap:8 }}>
              <Button label="Atrás" onClick={() => setStep(1)} variant="ghost" style={{ flex:'0.4' as unknown as number }}/>
              <Button label="Continuar" onClick={() => setStep(3)} style={{ flex:1 }}/>
            </div>
          </div>
        )}

        {/* ── STEP 3: Bank + Summary ── */}
        {step === 3 && quote && (
          <div className="fade-in">
            <p style={{ fontSize: fs.base, fontWeight:600, color:T.w, margin:'0 0 16px' }}>¿A qué cuenta bancaria?</p>

            <div style={{ display:'flex', flexDirection:'column', gap:8, marginBottom:16 }}>
              {displayBanks.map(b => {
                const cfg = BANK_CONFIG[b.name] ?? { color: T.gold, initials: b.name.slice(0,2).toUpperCase() }
                return (
                  <button key={b.id} onClick={() => setBankId(b.id)} style={{
                    display:'flex', justifyContent:'space-between', alignItems:'center', padding:'14px 16px', borderRadius:14,
                    border:`1.5px solid ${bankId===b.id ? T.gold : T.brd}`,
                    background: bankId===b.id ? T.goldD : T.w04, cursor:'pointer',
                  }}>
                    <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                      {/* Colored bank logo */}
                      <div style={{ width:38, height:38, borderRadius:10, background:cfg.color, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                        <span style={{ fontSize:11, fontWeight:800, color:'#fff', letterSpacing:'-0.02em' }}>{cfg.initials}</span>
                      </div>
                      <div style={{ textAlign:'left' }}>
                        <p style={{ fontSize:12, fontWeight:600, color:bankId===b.id?T.gold:T.w, margin:0 }}>{b.name} ****{b.last4}</p>
                        <p style={{ fontSize:10, color:T.w40, margin:0 }}>{b.accountType} · {b.currency}</p>
                      </div>
                    </div>
                    <Badge label={b.isVerified ? 'Verificada' : 'Pendiente'} variant={b.isVerified ? 'green' : 'gold'}/>
                  </button>
                )
              })}
              <button style={{ padding:'12px 0', borderRadius:14, border:`1px dashed ${T.brd}`, background:'transparent', color:T.w40, fontSize:12, fontWeight:600, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', gap:6, fontFamily:'inherit' }}>
                + Agregar cuenta bancaria
              </button>
            </div>

            {/* Summary */}
            <div style={{ background:T.bg3, borderRadius:14, padding:16, border:`1px solid ${T.brdA}`, marginBottom:12 }}>
              <p style={{ fontSize:11, fontWeight:700, color:T.w60, textTransform:'uppercase', letterSpacing:'0.1em', margin:'0 0 12px' }}>Resumen del retiro</p>

              {/* Key info always visible */}
              <Row label="Envías" value={`${fmtCrypto(amount, ASSETS[asset].decimals)} ${asset}`}/>
              <Row label="Cuenta" value={`${bank.name} ****${bank.last4}`}/>
              <Row label="Tiempo" value={quote.estimatedArrival}/>

              {/* Total fee collapsed */}
              <button
                onClick={() => setShowFees(!showFees)}
                style={{ width:'100%', display:'flex', justifyContent:'space-between', alignItems:'center', padding:'8px 0', background:'none', border:'none', borderTop:`1px solid ${T.w04}`, cursor:'pointer', marginTop:4 }}
              >
                <span style={{ fontSize: fs.xs, color:T.w40 }}>Fee total</span>
                <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                  <span style={{ fontSize: fs.xs, fontWeight:600, color:T.red }}>-{curFiat.symbol}{quote.fee.toLocaleString()} {fiatCur}</span>
                  <svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke={T.w25} strokeWidth={2} strokeLinecap="round"
                    style={{ transform: showFees ? 'rotate(180deg)' : 'none', transition:'transform 0.2s' }}>
                    <path d="M6 9l6 6 6-6"/>
                  </svg>
                </div>
              </button>

              {/* Fee detail — collapsed by default */}
              {showFees && (
                <div style={{ paddingLeft:8, borderLeft:`2px solid ${T.w08}`, marginBottom:4 }}>
                  <Row label="TRM aplicada" value={`${fiatRt.toLocaleString(undefined, { maximumFractionDigits:2 })} ${fiatCur}/USD`}/>
                  <Row label={`Fee plataforma (${(quote.feeBreakdown.platformFee / quote.fiatAmount * 100).toFixed(1)}%)`} value={`-${curFiat.symbol}${quote.feeBreakdown.platformFee.toLocaleString()}`} color={T.red}/>
                  <Row label="Fee red (Polygon)" value={`-${curFiat.symbol}${quote.feeBreakdown.networkFee.toLocaleString()}`} color={T.red}/>
                  <Row label="Fee proveedor (Transak)" value={`-${curFiat.symbol}${quote.feeBreakdown.partnerFee.toLocaleString()}`} color={T.red}/>
                </div>
              )}

              {/* Net amount — always prominent */}
              <div style={{ paddingTop:12, display:'flex', justifyContent:'space-between', alignItems:'center', borderTop:`1px solid ${T.w08}` }}>
                <span style={{ fontSize: fs.base, fontWeight:700, color:T.w60 }}>Recibes</span>
                <div style={{ textAlign:'right' }}>
                  <p style={{ fontSize:20, fontWeight:600, color:T.green, margin:0 }}>{curFiat.symbol}{quote.fiatAmount.toLocaleString()}</p>
                  <p style={{ fontSize:10, color:T.w40, margin:0 }}>{fiatCur} · {quote.estimatedArrival}</p>
                </div>
              </div>
            </div>

            <InfoBox color={T.blue}>
              El tipo de cambio se fija al momento de confirmar. Las fluctuaciones posteriores no afectan el monto a recibir. Operado por Transak — regulado en Colombia.
            </InfoBox>

            <div style={{ display:'flex', gap:8, marginTop:14 }}>
              <Button label="Atrás" onClick={() => setStep(2)} variant="ghost" style={{ flex:'0.4' as unknown as number }}/>
              <Button label="Retirar con PIN" onClick={() => setShowPin(true)} loading={loading} style={{ flex:1 }}/>
            </div>
          </div>
        )}
        <div style={{ height:20 }}/>
      </div>
    </div>
  )
}
