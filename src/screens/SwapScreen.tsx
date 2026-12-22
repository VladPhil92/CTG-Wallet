import { useState } from 'react'
import { formatUnits } from 'ethers'
import { useWalletStore } from '@/store/walletStore'
import { AssetIcon } from '@/components/ui/AssetIcon'
import { AppHeader } from '@/components/ui/AppHeader'
import { InfoBox, Row } from '@/components/ui/primitives'
import { WalletGlyph } from '@/components/ui/WalletGlyph'
import { AssetSelectModal } from '@/components/ui/AssetSelectModal'
import { T } from '@/components/ui/tokens'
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

      <div style={{ flex:1, minWidth:0, overflowY:'auto', overflowX:'hidden' }}>
        <main className="ctg-home" style={{ maxWidth:640 }}>
          <AppHeader onNavigate={onNavigate} />
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:12, marginBottom:16 }}>
            <h1 className="ctg-title" style={{ margin:0 }}>Swap</h1>
            <span className="ctg-pill">Solo consulta</span>
          </div>

          {overview.isLoading && (
            <InfoBox color={T.mint}>Sincronizando saldos canónicos antes de cotizar…</InfoBox>
          )}
          {overview.error && (
            <InfoBox color={T.red}>No fue posible validar los saldos con CTG One. La cotización queda bloqueada y no se usan saldos locales como fallback.</InfoBox>
          )}
          {!overview.isLoading && !overview.error && !fromBalance && (
            <InfoBox color={T.red}>CTG One no reporta un balance Polygon canónico para {fromSym}. Selecciona un activo disponible en el portafolio verificado.</InfoBox>
          )}

          <section className="ctg-panel" style={{ marginTop:12, padding:'18px 18px 16px' }}>
            <div className="ctg-section-header" style={{ marginBottom:12 }}>
              <h2 style={{ margin:0, fontSize:24 }}>Entregas</h2>
              <span className="ctg-muted" style={{ fontSize:15, textAlign:'right', overflowWrap:'anywhere' }}>
                Disponible {fromBalance ? fmtCrypto(maxBalanceText, ASSETS[fromSym].decimals) : '—'} {fromSym}
              </span>
            </div>
            <div style={{ display:'flex', alignItems:'center', gap:12, minWidth:0 }}>
              <button
                type="button"
                onClick={() => setShowFromModal(true)}
                disabled={canonicalSourceSymbols.length === 0}
                aria-label={`Activo a entregar: ${fromSym}`}
                className="ctg-assetpick"
              >
                <AssetIcon symbol={fromSym} size={40}/>
                <span>{fromSym}</span>
                <WalletGlyph name="chevronDown" size={18}/>
              </button>
              <input
                value={amount}
                inputMode="decimal"
                aria-label={`Cantidad de ${fromSym} a cotizar`}
                onChange={e => setAmount(e.target.value.replace(',', '.').replace(/[^0-9.]/g,''))}
                placeholder="0,00"
                disabled={!fromBalance || overview.isLoading || Boolean(overview.error)}
                className="ctg-amount"
                style={{ opacity:fromBalance ? 1 : 0.5 }}
              />
            </div>
            <hr style={{ border:0, borderTop:'1px solid rgba(157,185,204,0.16)', margin:'14px 0' }}/>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(4, minmax(0, 1fr))', gap:10 }}>
              {[['25 %', 25], ['50 %', 50], ['75 %', 75], ['Máx.', 0]].map(([label, percent]) => (
                <button
                  type="button"
                  key={label}
                  disabled={!fromBalance}
                  onClick={() => percent === 0 ? setAmount(maxBalanceText) : setBalanceFraction(Number(percent))}
                  className="ctg-chip"
                >
                  {label}
                </button>
              ))}
            </div>
            {numAmt > 0 && fromP > 0 && <p className="ctg-muted" style={{ margin:'10px 0 0', textAlign:'right', overflowWrap:'anywhere' }}>≈ {fmtUSD(numAmt * fromP)} · precio indicativo</p>}
            {amount && fromBalance && !amountWithinCanonicalBalance && <p style={{ fontSize:13, color:T.red, margin:'8px 0 0', textAlign:'right' }}>La cantidad excede el balance canónico o no tiene un formato válido.</p>}
          </section>

          <div style={{ display:'flex', justifyContent:'center', margin:'-20px 0', position:'relative', zIndex:2 }}>
            <button type="button" disabled={!toBalance} onClick={flip} aria-label="Invertir activos" title={toBalance ? 'Invertir activos' : 'El activo de destino aún no tiene balance canónico para usarse como origen'} className="ctg-flipbtn">
              <WalletGlyph name="swap" size={26}/>
            </button>
          </div>

          <section className="ctg-panel" style={{ padding:'18px 18px 16px' }}>
            <div className="ctg-section-header" style={{ marginBottom:12 }}>
              <h2 style={{ margin:0, fontSize:24 }}>Recibirías</h2>
            </div>
            <div style={{ display:'flex', alignItems:'center', gap:12, minWidth:0 }}>
              <button
                type="button"
                onClick={() => setShowToModal(true)}
                aria-label={`Activo a recibir: ${toSym}`}
                className="ctg-assetpick"
              >
                <AssetIcon symbol={toSym} size={40}/>
                <span>{toSym}</span>
                <WalletGlyph name="chevronDown" size={18}/>
              </button>
              <p className="ctg-amount" style={{ margin:0, color:toAmt > 0 ? T.w : T.w25, overflowWrap:'anywhere' }}>
                {toAmt > 0 ? fmtCrypto(toAmt, ASSETS[toSym].decimals) : '0,00'}
              </p>
            </div>
            {toAmt > 0 && <p className="ctg-muted" style={{ margin:'10px 0 0', textAlign:'right', overflowWrap:'anywhere' }}>≈ {fmtUSD(toAmt * toP)} · precio indicativo · slippage ilustrativo {SLIPPAGE}%</p>}
          </section>

          <section className="ctg-panel" style={{ marginTop:14, padding:'4px 18px' }}>
            <div className="ctg-row">
              <span className="ctg-row-title" style={{ fontSize:18 }}>Red</span>
              <span className="ctg-row-main" style={{ fontSize:18, fontWeight:700 }}><AssetIcon symbol="POL" size={34}/><span>Polygon</span></span>
            </div>
            <div className="ctg-row">
              <span className="ctg-row-title" style={{ fontSize:18 }}>Tipo de cambio</span>
              <span className="ctg-muted" style={{ fontSize:18, textAlign:'right', overflowWrap:'anywhere' }}>
                {rate > 0 ? `1 ${fromSym} = ${rate >= 1 ? rate.toFixed(4) : rate.toFixed(6)} ${toSym}` : 'Sin cotización'}
              </span>
            </div>
          </section>

          <p className="ctg-note" style={{ marginTop:14 }}>
            <WalletGlyph name="info" size={28}/>
            <span>Por ahora solo puedes consultar. Tu saldo se mantiene igual.</span>
          </p>

          {quoteValid && (
            <section className="ctg-panel" style={{ marginTop:14, padding:'8px 18px' }}>
              <Row label="Estado" value="Quote-only · no ejecución"/>
              <Row label="Autoridad saldo" value="CTG One · Polygon"/>
              <Row label="Autoridad precio" value="Indicativa · cliente"/>
              <Row label="Ruta" value={`${fromSym} → ${toSym}`}/>
              <Row label="Mínimo ilustrativo" value={`${fmtCrypto(toAmt * 0.995, ASSETS[toSym].decimals)} ${toSym}`}/>
            </section>
          )}

          <button type="button" className="ctg-primary" disabled style={{ marginTop:18 }}>
            <WalletGlyph name="lock" size={24}/>
            Intercambio no disponible
          </button>
        </main>
      </div>
    </div>
  )
}
