import { useState } from 'react'
import { formatUnits } from 'ethers'
import { useWalletStore } from '@/store/walletStore'
import { AssetIcon } from '@/components/ui/AssetIcon'
import { Badge, Button, InfoBox, Row, ScreenHeader } from '@/components/ui/primitives'
import { AssetSelectModal } from '@/components/ui/AssetSelectModal'
import { T, fs } from '@/components/ui/tokens'
import { ASSETS } from '@/constants'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import {
  canonicalAmountWithinBalance,
  canonicalBalanceModalRecord,
  listCanonicalPolygonSymbols,
  resolveCanonicalSpendBalance,
} from '@/services/canonicalAssetBalances'
import { fmtCrypto, fmtUSD } from '@/utils'
import type { AssetSymbol } from '@/types'

interface Props { onNavigate: (s: string) => void }

const POLYGON_SWAP_ASSETS: readonly AssetSymbol[] = ['CTG', 'USDC', 'USDT', 'POL', 'WETH', 'WBTC']

/**
 * Quote-only swap surface.
 *
 * Spendable balances come only from the canonical CTG One Polygon read model.
 * Local price cache remains display-only until the server-side quote engine
 * lands; it can never make an otherwise unavailable balance spendable.
 */
export default function SwapScreen({ onNavigate }: Props) {
  const prices = useWalletStore(s => s.prices)
  const overview = useCanonicalWalletOverview()

  const [fromSym, setFromSym] = useState<AssetSymbol>('CTG')
  const [toSym, setToSym] = useState<AssetSymbol>('USDC')
  const [amount, setAmount] = useState('')
  const [showFromModal, setShowFromModal] = useState(false)
  const [showToModal, setShowToModal] = useState(false)
  const SLIPPAGE = 0.5

  const canonicalBalances = canonicalBalanceModalRecord(overview.data)
  const canonicalSourceSymbols = listCanonicalPolygonSymbols(overview.data)
  const fromBalance = resolveCanonicalSpendBalance(overview.data, fromSym)
  const toBalance = resolveCanonicalSpendBalance(overview.data, toSym)
  const maxBalanceText = fromBalance?.formattedBalance ?? '0'

  const numAmt = Number.parseFloat(amount) || 0
  const fromP = prices[fromSym] ?? ASSETS[fromSym].priceUSD ?? 0
  const toP = prices[toSym] ?? ASSETS[toSym].priceUSD ?? 0
  const toAmt = numAmt > 0 && toP > 0 ? (numAmt * fromP / toP) * (1 - SLIPPAGE / 100) : 0
  const rate = toP > 0 ? fromP / toP : 0
  const amountWithinCanonicalBalance = canonicalAmountWithinBalance(amount, fromBalance)
  const quoteValid = amountWithinCanonicalBalance && fromSym !== toSym && fromP > 0 && toP > 0

  const setBalanceFraction = (percent: number) => {
    if (!fromBalance) return
    const raw = BigInt(fromBalance.rawBalance)
    const fraction = raw * BigInt(percent) / 100n
    setAmount(formatUnits(fraction, fromBalance.decimals))
  }

  const flip = () => {
    if (!toBalance) return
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
          balances={canonicalBalances}
          prices={prices}
          allowedSymbols={canonicalSourceSymbols}
          onSelect={sym => {
            setFromSym(sym)
            setAmount('')
            if (sym === toSym) {
              const replacement = POLYGON_SWAP_ASSETS.find(candidate => candidate !== sym) ?? 'USDC'
              setToSym(replacement)
            }
          }}
          onClose={() => setShowFromModal(false)}
        />
      )}
      {showToModal && (
        <AssetSelectModal
          title="Seleccionar activo a recibir"
          selected={toSym}
          balances={canonicalBalances}
          prices={prices}
          allowedSymbols={POLYGON_SWAP_ASSETS}
          exclude={fromSym}
          onSelect={setToSym}
          onClose={() => setShowToModal(false)}
        />
      )}

      <ScreenHeader title="Swap de Activos" onBack={() => onNavigate('home')}/>

      <div style={{ flex:1, minWidth:0, width:'100%', boxSizing:'border-box', padding:'0 20px', overflowY:'auto', overflowX:'hidden' }}>
        <InfoBox color={T.amber}>
          Swap sigue en modo de cotización. El saldo disponible se lee exclusivamente de CTG One/Polygon; los precios continúan siendo indicativos hasta desplegar el Quote Engine server-side. Ningún balance se modifica desde esta pantalla.
        </InfoBox>

        {overview.isLoading && (
          <InfoBox color={T.gold}>Sincronizando saldos canónicos antes de cotizar…</InfoBox>
        )}
        {overview.error && (
          <InfoBox color={T.red}>No fue posible validar los saldos con CTG One. La cotización queda bloqueada y no se usan saldos locales como fallback.</InfoBox>
        )}
        {!overview.isLoading && !overview.error && !fromBalance && (
          <InfoBox color={T.red}>CTG One no reporta un balance Polygon canónico para {fromSym}. Selecciona un activo disponible en el portafolio verificado.</InfoBox>
        )}

        <div style={{ minWidth:0, background:T.bg3, borderRadius:12, padding:'10px 14px', margin:'14px 0', border:`1px solid ${T.brd}`, display:'flex', gap:12, justifyContent:'space-between', alignItems:'center' }}>
          <span style={{ minWidth:0, flex:'1 1 42%', fontSize:11, color:T.w40, lineHeight:1.35 }}>Tipo de cambio indicativo</span>
          <span style={{ minWidth:0, flex:'1 1 58%', fontSize:11, fontWeight:600, color:T.w, textAlign:'right', lineHeight:1.35, overflowWrap:'anywhere' }}>
            {rate > 0 ? `1 ${fromSym} = ${rate >= 1 ? rate.toFixed(4) : rate.toFixed(6)} ${toSym}` : 'Cotización no disponible'}
          </span>
        </div>

        <div style={{ minWidth:0, background:T.bg3, borderRadius:14, padding:16, border:`1px solid ${T.brd}`, marginBottom:8, overflow:'hidden' }}>
          <div style={{ minWidth:0, display:'flex', gap:10, justifyContent:'space-between', marginBottom:10 }}>
            <span style={{ flexShrink:0, fontSize:fs.xs, color:T.w40, fontWeight:700, textTransform:'uppercase', letterSpacing:'0.1em' }}>Envías</span>
            <span style={{ minWidth:0, fontSize:fs.xs, color:T.w40, textAlign:'right', overflowWrap:'anywhere' }}>Disponible canónico: {fromBalance ? fmtCrypto(maxBalanceText, ASSETS[fromSym].decimals) : '—'} {fromSym}</span>
          </div>
          <div style={{ minWidth:0, display:'flex', alignItems:'center', gap:10 }}>
            <button
              onClick={() => setShowFromModal(true)}
              disabled={canonicalSourceSymbols.length === 0}
              style={{ display:'flex', alignItems:'center', gap:7, padding:'8px 10px', borderRadius:10, background:T.bg4, border:`1px solid ${T.brd}`, cursor:canonicalSourceSymbols.length > 0 ? 'pointer' : 'not-allowed', flexShrink:0, opacity:canonicalSourceSymbols.length > 0 ? 1 : 0.5 }}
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
              disabled={!fromBalance || overview.isLoading || Boolean(overview.error)}
              style={{ flex:'1 1 0', minWidth:0, width:0, maxWidth:'100%', boxSizing:'border-box', background:'none', border:'none', fontSize:24, fontWeight:300, color:T.w, outline:'none', textAlign:'right', fontFamily:'inherit', opacity:fromBalance ? 1 : 0.5 }}
            />
          </div>
          <div style={{ minWidth:0, display:'flex', gap:5, marginTop:10 }}>
            {['25%','50%','75%','MAX'].map(p => (
              <button
                key={p}
                disabled={!fromBalance}
                onClick={() => p === 'MAX' ? setAmount(maxBalanceText) : setBalanceFraction(Number.parseInt(p))}
                style={{ minWidth:0, flex:1, padding:'5px 0', borderRadius:7, border:`1px solid ${T.brd}`, background:T.w04, color:T.w40, fontSize:9, fontWeight:700, cursor:fromBalance ? 'pointer' : 'not-allowed', fontFamily:'inherit', opacity:fromBalance ? 1 : 0.45 }}
              >
                {p}
              </button>
            ))}
          </div>
          {numAmt > 0 && fromP > 0 && <p style={{ fontSize:10, color:T.w40, margin:'8px 0 0', textAlign:'right', overflowWrap:'anywhere' }}>≈ {fmtUSD(numAmt * fromP)} · precio indicativo</p>}
          {amount && fromBalance && !amountWithinCanonicalBalance && <p style={{ fontSize:10, color:T.red, margin:'8px 0 0', textAlign:'right' }}>La cantidad excede el balance canónico o no tiene un formato válido.</p>}
        </div>

        <div style={{ display:'flex', justifyContent:'center', margin:'4px 0' }}>
          <button disabled={!toBalance} onClick={flip} aria-label="Invertir activos" title={toBalance ? 'Invertir activos' : 'El activo de destino aún no tiene balance canónico para usarse como origen'} style={{ width:36, height:36, borderRadius:'50%', background:T.bg4, border:`1px solid ${T.brd}`, display:'flex', alignItems:'center', justifyContent:'center', cursor:toBalance ? 'pointer' : 'not-allowed', opacity:toBalance ? 1 : 0.45 }}>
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
              {toAmt > 0 && <p style={{ fontSize:10, color:T.w40, margin:'4px 0 0', overflowWrap:'anywhere' }}>≈ {fmtUSD(toAmt * toP)} · precio indicativo</p>}
            </div>
          </div>
        </div>

        {quoteValid && (
          <div style={{ minWidth:0, background:T.bg3, borderRadius:12, padding:'12px 14px', marginBottom:2, border:`1px solid ${T.brd}`, overflow:'hidden' }}>
            <Row label="Estado" value="Quote-only · no ejecución"/>
            <Row label="Autoridad saldo" value="CTG One · Polygon"/>
            <Row label="Autoridad precio" value="Indicativa · cliente"/>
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
