import { AssetIcon } from '@/components/ui/AssetIcon'
import { InfoBox, ScreenHeader } from '@/components/ui/primitives'
import { T, fs } from '@/components/ui/tokens'
import { ASSETS } from '@/constants'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import type { AssetSymbol } from '@/types'

interface Props { onNavigate: (s: string) => void }

function formatCents(amountCents: number, currency: string): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency,
    minimumFractionDigits: currency === 'COP' ? 0 : 2,
    maximumFractionDigits: currency === 'COP' ? 0 : 2,
  }).format(amountCents / 100)
}

function isAssetSymbol(symbol: string): symbol is AssetSymbol {
  return Object.prototype.hasOwnProperty.call(ASSETS, symbol)
}

function PositionIcon({ symbol }: { symbol: string }) {
  if (isAssetSymbol(symbol)) return <AssetIcon symbol={symbol} size={38} />
  return (
    <div style={{ width:38, height:38, borderRadius:'50%', border:`1px solid ${T.brd}`, background:T.bg3, display:'flex', alignItems:'center', justifyContent:'center', color:T.w60, fontWeight:700 }}>
      {symbol.slice(0, 1).toUpperCase() || '?'}
    </div>
  )
}

/**
 * Canonical portfolio surface.
 *
 * COP comes only from the CTG One ledger. Polygon positions come only from the
 * server-projected canonical blockchain portfolio. No Zustand/localStorage
 * balance is used as a financial source of truth.
 */
export default function PortfolioScreen({ onNavigate }: Props) {
  const overview = useCanonicalWalletOverview()
  const data = overview.data

  return (
    <div style={{ flex:1, overflowY:'auto' }}>
      <ScreenHeader title="Portafolio" onBack={() => onNavigate('home')}/>
      <div style={{ padding:'0 20px 24px' }}>
        {overview.isLoading && (
          <InfoBox color={T.gold}>Sincronizando el portafolio canónico con CTG One…</InfoBox>
        )}

        {overview.error && (
          <InfoBox color={T.red}>
            No fue posible leer el portafolio canónico. Los saldos locales permanecen ocultos para evitar mostrar una segunda autoridad financiera.
          </InfoBox>
        )}

        {data && (
          <>
            <section style={{ textAlign:'center', padding:'10px 0 18px' }}>
              <p style={{ fontSize:10, color:T.w40, textTransform:'uppercase', letterSpacing:'.14em', margin:'0 0 8px' }}>Saldo CTG One</p>
              <p style={{ fontSize:36, fontWeight:300, color:T.w, margin:0, letterSpacing:'-.04em' }}>
                {formatCents(data.balance.availableBalanceCents, data.balance.currency)}
              </p>
              <p style={{ fontSize:10, color:T.w25, margin:'7px 0 0' }}>Autoridad: {data.balance.authority}</p>
            </section>

            <section style={{ border:`1px solid ${T.brd}`, borderRadius:16, background:T.bg2, overflow:'hidden' }}>
              <div style={{ padding:16, borderBottom:`1px solid ${T.brd}` }}>
                <p style={{ margin:0, color:T.w25, fontSize:8, letterSpacing:'.18em', textTransform:'uppercase' }}>Blockchain · Polygon / 137</p>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline', gap:12, marginTop:5 }}>
                  <h2 style={{ margin:0, color:T.w, fontSize:17 }}>Activos digitales</h2>
                  <span style={{ color:T.w40, fontSize:10 }}>{data.blockchain?.status ?? 'unavailable'}</span>
                </div>
              </div>

              <div style={{ padding:'4px 16px 12px' }}>
                {(data.blockchain?.positions ?? []).length === 0 ? (
                  <p style={{ margin:'14px 0 4px', color:T.w40, fontSize:fs.sm, lineHeight:1.6 }}>
                    {data.blockchain?.status === 'not_linked'
                      ? 'No existe una wallet EVM primaria verificada para esta identidad CTG One.'
                      : 'No hay posiciones Polygon disponibles en el read model canónico.'}
                  </p>
                ) : (data.blockchain?.positions ?? []).map(position => (
                  <div key={`${position.assetKind}:${position.assetAddress ?? 'native'}`} style={{ display:'flex', alignItems:'center', gap:10, padding:'13px 0', borderBottom:`1px solid ${T.brd}` }}>
                    <PositionIcon symbol={position.symbol}/>
                    <div style={{ flex:1, minWidth:0 }}>
                      <p style={{ fontSize:fs.base, fontWeight:600, color:T.w, margin:0 }}>{position.symbol}</p>
                      <p style={{ fontSize:9, color:T.w25, margin:'3px 0 0' }}>Autoridad: blockchain · Polygon</p>
                    </div>
                    <div style={{ textAlign:'right' }}>
                      <p style={{ fontSize:12, fontWeight:700, color:T.gold, margin:0, fontFamily:'monospace' }}>{position.formattedBalance}</p>
                      <p style={{ fontSize:8, color:T.w25, margin:'3px 0 0' }}>{position.assetKind}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <p style={{ margin:'14px 2px 0', color:T.w25, fontSize:9, lineHeight:1.6 }}>
              Este portafolio no calcula un “total” mezclando el ledger COP con precios del navegador. Las autoridades se presentan por separado para evitar doble contabilidad y valores simulados.
            </p>
          </>
        )}
      </div>
    </div>
  )
}
