import toast from 'react-hot-toast'
import { AppHeader } from '@/components/ui/AppHeader'
import { AssetIcon } from '@/components/ui/AssetIcon'
import { BalanceCard } from '@/components/ui/BalanceCard'
import { InfoBox } from '@/components/ui/primitives'
import { WalletGlyph } from '@/components/ui/WalletGlyph'
import { T } from '@/components/ui/tokens'
import { ASSETS } from '@/constants'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import type { AssetSymbol } from '@/types'
import { formatLedgerAmount, shortenAddress } from '@/utils'

interface Props { onNavigate: (s: string) => void }

function isAssetSymbol(symbol: string): symbol is AssetSymbol {
  return Object.prototype.hasOwnProperty.call(ASSETS, symbol)
}

function PositionIcon({ symbol }: { symbol: string }) {
  if (isAssetSymbol(symbol)) return <AssetIcon symbol={symbol} size={44} />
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
  const accountAddress = data?.blockchain?.accountAddress ?? null

  const copyAddress = async () => {
    if (!accountAddress) return
    try {
      await navigator.clipboard.writeText(accountAddress)
      toast.success('Dirección copiada')
    } catch {
      toast.error('No se pudo copiar la dirección')
    }
  }

  return (
    <main className="ctg-home">
      <AppHeader onNavigate={onNavigate} />
      <h1 className="ctg-title">Portafolio</h1>

      {overview.isLoading && (
        <InfoBox color={T.mint}>Sincronizando el portafolio canónico con CTG One…</InfoBox>
      )}

      {overview.error && (
        <InfoBox color={T.red}>
          No fue posible leer el portafolio canónico. Los saldos locales permanecen ocultos para evitar mostrar una segunda autoridad financiera.
        </InfoBox>
      )}

      {data && (
        <div className="ctg-home-grid">
          <div>
            <BalanceCard
              label="Saldo CTG One"
              amount={formatLedgerAmount(data.balance.availableBalanceCents, data.balance.currency)}
              currency={data.balance.currency}
              showMark={false}
            />
            <p className="ctg-note" style={{ marginTop: 14 }}>
              <WalletGlyph name="shield" size={24} />
              El saldo en pesos se muestra por separado.
            </p>
          </div>

          <div>
            {blockchainReason && data.blockchain?.status !== 'available' && (
              <div style={{ marginBottom: 12 }}>
                <InfoBox color={data.blockchain?.status === 'degraded' ? T.amber : T.red}>
                  {blockchainReason}
                </InfoBox>
              </div>
            )}

            <section className="ctg-panel">
              <div className="ctg-section-header">
                <h2 style={{ margin: 0, fontSize: 22 }}>Activos digitales</h2>
                <span className="ctg-muted">
                  {data.blockchain?.status === 'available' ? 'Disponible' : 'No disponible'}
                </span>
              </div>
              <div className="ctg-row" style={{ paddingTop: 6 }}>
                <div className="ctg-row-main">
                  <AssetIcon symbol="POL" size={44} />
                  <div>
                    <p className="ctg-row-title">Red Polygon</p>
                    <p className="ctg-muted" style={{ fontVariantNumeric: 'tabular-nums' }}>
                      {accountAddress ? shortenAddress(accountAddress, 4) : 'Sin dirección verificada'}
                    </p>
                  </div>
                </div>
                <button className="ctg-iconbtn" type="button" aria-label="Copiar dirección de Polygon"
                  disabled={!accountAddress} onClick={() => { void copyAddress() }}>
                  <WalletGlyph name="copy" size={22} />
                </button>
              </div>

              {(data.blockchain?.positions ?? []).length === 0 ? (
                <p className="ctg-muted" style={{ marginTop: 10 }}>
                  {data.blockchain?.status === 'not_linked'
                    ? 'No existe una wallet EVM primaria verificada para esta identidad CTG One.'
                    : 'No hay posiciones Polygon disponibles en el read model canónico.'}
                </p>
              ) : (data.blockchain?.positions ?? []).map(position => (
                <div className="ctg-row" key={`${position.assetKind}:${position.assetAddress ?? 'native'}`}>
                  <div className="ctg-row-main">
                    <PositionIcon symbol={position.symbol} />
                    <div>
                      <p className="ctg-row-title">{isAssetSymbol(position.symbol) ? ASSETS[position.symbol].name : position.symbol}</p>
                      <p className="ctg-muted">{position.symbol}</p>
                    </div>
                  </div>
                  <p className="ctg-row-value">{position.formattedBalance} {position.symbol}</p>
                </div>
              ))}
            </section>
          </div>
        </div>
      )}
    </main>
  )
}
