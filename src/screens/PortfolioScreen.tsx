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

function blockchainReasonLabel(reason: string | null | undefined): string | null {
  if (!reason) return null
  const labels: Record<string, string> = {
    NO_VERIFIED_EVM_ACCOUNT: 'No existe una wallet EVM primaria verificada.',
    INVALID_VERIFIED_EVM_ACCOUNT: 'La dirección EVM canónica no supera la validación del servidor.',
    RPC_NOT_CONFIGURED: 'CTG One no tiene configurado un proveedor RPC de Polygon.',
    RPC_READ_FAILED: 'El proveedor RPC de Polygon no respondió correctamente.',
    RPC_CHAIN_MISMATCH: 'El RPC configurado no está conectado a Polygon Mainnet (chain 137).',
    CTG_TOKEN_CONFIG_INVALID: 'La configuración del contrato CTG Token es inválida.',
    CTG_TOKEN_READ_FAILED: 'No fue posible leer el balance de CTG Token.',
    TOKEN_READ_PARTIAL_FAILURE: 'Polygon respondió, pero uno o más tokens del portafolio no pudieron leerse.',
  }
  return labels[reason] ?? `Diagnóstico blockchain: ${reason}`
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
  const blockchainReason = blockchainReasonLabel(data?.blockchain?.reason)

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
            <section style={{ textAlign:'left', padding:'18px', marginBottom:16, borderRadius:18, background:'linear-gradient(120deg, #182b2b, #152128)', border:`1px solid ${T.brdA}` }}>
              <p style={{ fontSize:10, color:T.w40, textTransform:'uppercase', letterSpacing:'.14em', margin:'0 0 8px' }}>Saldo CTG One</p>
              <p style={{ fontSize:36, fontWeight:650, color:T.w, margin:0, letterSpacing:'-.04em' }}>
                {formatCents(data.balance.availableBalanceCents, data.balance.currency)}
              </p>
              <p style={{ fontSize:10, color:T.w25, margin:'7px 0 0' }}>Cuenta CTG One · {data.balance.currency}</p>
            </section>

            {blockchainReason && data.blockchain?.status !== 'available' && (
              <InfoBox color={data.blockchain?.status === 'degraded' ? T.gold : T.red}>
                {blockchainReason}
              </InfoBox>
            )}

            <section style={{ border:`1px solid ${T.brd}`, borderRadius:16, background:T.bg2, overflow:'hidden' }}>
              <div style={{ padding:16, borderBottom:`1px solid ${T.brd}` }}>
                <p style={{ margin:0, color:T.w25, fontSize:8, letterSpacing:'.18em', textTransform:'uppercase' }}>Red Polygon</p>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline', gap:12, marginTop:5 }}>
                  <h2 style={{ margin:0, color:T.w, fontSize:17 }}>Activos digitales</h2>
                  <span style={{ color:data.blockchain?.status === 'available' ? T.green : T.w40, fontSize:10 }}>
                    {data.blockchain?.status === 'available' ? 'Disponible' : 'No disponible'}
                  </span>
                </div>
                {data.blockchain?.accountAddress && (
                  <p style={{ margin:'8px 0 0', color:T.w25, fontSize:8, fontFamily:'monospace', overflowWrap:'anywhere' }}>
                    {data.blockchain.accountAddress}
                  </p>
                )}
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
                      <p style={{ fontSize:11, color:T.w40, margin:'3px 0 0' }}>Polygon</p>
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
              El portafolio Polygon canónico consulta POL, CTG, USDC, USDT, WETH y WBTC directamente desde la wallet EVM verificada. No se mezclan saldos locales del navegador ni precios simulados.
            </p>
          </>
        )}
      </div>
    </div>
  )
}
