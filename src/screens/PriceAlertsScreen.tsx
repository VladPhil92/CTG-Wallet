import { useState } from 'react'
import { useWalletStore } from '@/store/walletStore'
import { AssetIcon } from '@/components/ui/AssetIcon'
import { ScreenHeader, Button } from '@/components/ui/primitives'
import { T, fs, br } from '@/components/ui/tokens'
import { ASSETS, ASSET_SYMBOLS } from '@/constants'
import type { AssetSymbol } from '@/types'
import toast from 'react-hot-toast'

interface Props { onBack: () => void }

export default function PriceAlertsScreen({ onBack }: Props) {
  const priceAlerts    = useWalletStore(s => s.priceAlerts)
  const prices         = useWalletStore(s => s.prices)
  const addPriceAlert  = useWalletStore(s => s.addPriceAlert)
  const removePriceAlert  = useWalletStore(s => s.removePriceAlert)
  const togglePriceAlert  = useWalletStore(s => s.togglePriceAlert)

  const [showForm,    setShowForm]    = useState(false)
  const [formAsset,   setFormAsset]   = useState<AssetSymbol>('CTG')
  const [formCond,    setFormCond]    = useState<'above' | 'below'>('above')
  const [formPrice,   setFormPrice]   = useState('')

  const handleAdd = () => {
    const target = parseFloat(formPrice)
    if (!target || target <= 0) { toast.error('Ingresa un precio válido'); return }
    addPriceAlert({ asset: formAsset, condition: formCond, targetPrice: target, active: true })
    toast.success(`Alerta creada: ${formAsset} ${formCond === 'above' ? 'sobre' : 'bajo'} $${target}`)
    setShowForm(false)
    setFormPrice('')
  }

  const condLabel = (c: 'above' | 'below') => c === 'above' ? '📈 Sube sobre' : '📉 Baja de'

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <ScreenHeader
        title="Alertas de precio"
        onBack={onBack}
        right={
          <button
            onClick={() => setShowForm(s => !s)}
            style={{ background: T.goldD, border: `1px solid ${T.brd}`, borderRadius: 8, padding: '5px 10px', cursor: 'pointer', fontSize: fs.xs, fontWeight: 700, color: T.gold }}
          >
            + Nueva
          </button>
        }
      />

      <div style={{ flex: 1, overflowY: 'auto', padding: '12px 20px 20px' }}>

        {/* Form */}
        {showForm && (
          <div className="slide-up" style={{ background: T.bg3, borderRadius: 16, padding: 16, border: `1px solid ${T.brdA}`, marginBottom: 16 }}>
            <p style={{ fontSize: fs.sm, fontWeight: 700, color: T.gold, margin: '0 0 14px', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Nueva alerta</p>

            {/* Asset */}
            <p style={{ fontSize: fs.xs, color: T.w40, margin: '0 0 6px', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Activo</p>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
              {ASSET_SYMBOLS.map(sym => (
                <button
                  key={sym}
                  onClick={() => setFormAsset(sym)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 6,
                    padding: '7px 10px', borderRadius: 10,
                    border: `1.5px solid ${formAsset === sym ? T.gold : T.brd}`,
                    background: formAsset === sym ? T.goldD : T.w04,
                    cursor: 'pointer',
                  }}
                >
                  <AssetIcon symbol={sym} size={16}/>
                  <span style={{ fontSize: fs.xs, fontWeight: 700, color: formAsset === sym ? T.gold : T.w }}>{sym}</span>
                </button>
              ))}
            </div>

            {/* Condition */}
            <p style={{ fontSize: fs.xs, color: T.w40, margin: '0 0 6px', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Condición</p>
            <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              {(['above', 'below'] as const).map(c => (
                <button
                  key={c}
                  onClick={() => setFormCond(c)}
                  style={{
                    flex: 1, padding: '10px 0', borderRadius: 10,
                    border: `1.5px solid ${formCond === c ? (c === 'above' ? T.green : T.red) : T.brd}`,
                    background: formCond === c ? (c === 'above' ? T.greenD : T.redD) : T.w04,
                    color: formCond === c ? (c === 'above' ? T.green : T.red) : T.w40,
                    fontSize: fs.sm, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
                  }}
                >
                  {condLabel(c)} $
                </button>
              ))}
            </div>

            {/* Price */}
            <p style={{ fontSize: fs.xs, color: T.w40, margin: '0 0 6px', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
              Precio objetivo USD
              {prices[formAsset] && <span style={{ color: T.w25 }}> · Actual: ${prices[formAsset]?.toFixed(4)}</span>}
            </p>
            <div style={{ position: 'relative', marginBottom: 14 }}>
              <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', fontSize: fs.base, color: T.w40 }}>$</span>
              <input
                value={formPrice}
                onChange={e => setFormPrice(e.target.value.replace(/[^0-9.]/g, ''))}
                placeholder="0.00"
                autoFocus
                style={{
                  width: '100%', padding: '12px 14px 12px 28px',
                  background: T.bg4, border: `1px solid ${T.brd}`,
                  borderRadius: br.md, fontSize: 20, fontWeight: 300,
                  color: T.w, outline: 'none', boxSizing: 'border-box' as const,
                  fontFamily: 'inherit',
                }}
              />
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <Button label="Cancelar" onClick={() => { setShowForm(false); setFormPrice('') }} variant="ghost" style={{ flex: '0.4' as unknown as number }}/>
              <Button label="Crear alerta" onClick={handleAdd} style={{ flex: 1 }}/>
            </div>
          </div>
        )}

        {/* Alert list */}
        {priceAlerts.length === 0 && !showForm ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 280, gap: 12 }}>
            <div style={{ fontSize: 44 }}>🔔</div>
            <p style={{ fontSize: fs.base, color: T.w40, margin: 0 }}>Sin alertas configuradas</p>
            <p style={{ fontSize: fs.xs, color: T.w25, margin: 0, textAlign: 'center' }}>
              Crea una alerta para recibir una notificación cuando un activo suba o baje de precio.
            </p>
            <Button label="+ Crear primera alerta" onClick={() => setShowForm(true)} variant="ghost" fullWidth={false} style={{ marginTop: 8 }}/>
          </div>
        ) : (
          priceAlerts.map(alert => {
            const asset   = ASSETS[alert.asset]
            const current = prices[alert.asset] ?? asset.priceUSD ?? 0
            const diff    = current - alert.targetPrice
            const diffPct = alert.targetPrice > 0 ? (diff / alert.targetPrice) * 100 : 0
            const isUp    = alert.condition === 'above'

            return (
              <div
                key={alert.id}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '14px 0', borderBottom: `1px solid ${T.w04}`,
                  opacity: alert.active ? 1 : 0.5,
                }}
              >
                <AssetIcon symbol={alert.asset} size={38}/>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                    <span style={{ fontSize: fs.sm, fontWeight: 700, color: T.w }}>
                      {alert.asset} {isUp ? '📈' : '📉'} ${alert.targetPrice.toLocaleString('en-US', { maximumFractionDigits: 4 })}
                    </span>
                    <span style={{ fontSize: fs.xs, color: isUp ? T.green : T.red, fontWeight: 600 }}>
                      {diffPct > 0 ? '+' : ''}{diffPct.toFixed(1)}%
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <span style={{ fontSize: 10, color: T.w40 }}>
                      {isUp ? 'Alertar si sube sobre' : 'Alertar si baja de'} ${alert.targetPrice.toLocaleString()}
                    </span>
                    {alert.triggered && (
                      <span style={{ fontSize: 9, padding: '2px 6px', borderRadius: 10, background: T.amber + '20', color: T.amber, fontWeight: 700 }}>ACTIVADA</span>
                    )}
                  </div>
                </div>
                {/* Toggle */}
                <button
                  onClick={() => togglePriceAlert(alert.id)}
                  style={{
                    width: 38, height: 22, borderRadius: 11,
                    background: alert.active ? T.green : T.w15,
                    border: 'none', cursor: 'pointer', position: 'relative',
                    flexShrink: 0, transition: 'background 0.2s',
                  }}
                >
                  <div style={{
                    position: 'absolute', top: 2, left: alert.active ? 18 : 2,
                    width: 18, height: 18, borderRadius: '50%',
                    background: '#fff', transition: 'left 0.2s',
                  }}/>
                </button>
                {/* Delete */}
                <button
                  onClick={() => { removePriceAlert(alert.id); toast('Alerta eliminada') }}
                  style={{ background: T.redD, border: 'none', borderRadius: 8, width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
                >
                  <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={T.red} strokeWidth={2} strokeLinecap="round">
                    <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>
                  </svg>
                </button>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
