import toast from 'react-hot-toast'
import { AppHeader, UserGreeting } from '@/components/ui/AppHeader'
import { AssetIcon } from '@/components/ui/AssetIcon'
import { BalanceCard } from '@/components/ui/BalanceCard'
import { WalletGlyph, type WalletGlyphName } from '@/components/ui/WalletGlyph'
import { T } from '@/components/ui/tokens'
import { ASSETS } from '@/constants'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import { resolveVerifiedPrimaryPrivyEvmWallet } from '@/services/canonicalIdentity'
import { buildCopTopUpReadiness } from '@/services/copTopUpReadiness'
import type { AssetSymbol } from '@/types'
import { formatLedgerAmount, shortenAddress } from '@/utils'

interface Props { onNavigate: (s: string) => void }

function formatCents(cents: number, currency: string) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency', currency,
    minimumFractionDigits: currency === 'COP' ? 0 : 2,
    maximumFractionDigits: currency === 'COP' ? 0 : 2,
  }).format(cents / 100)
}

function isAssetSymbol(symbol: string): symbol is AssetSymbol {
  return Object.prototype.hasOwnProperty.call(ASSETS, symbol)
}

export default function HomeScreen({ onNavigate }: Props) {
  const overview = useCanonicalWalletOverview()
  const data = overview.data
  const topUpReadiness = buildCopTopUpReadiness(data ?? null)
  let address: string | null = null
  if (data?.identity?.status === 'verified') {
    try {
      address = resolveVerifiedPrimaryPrivyEvmWallet(data.externalAccounts).address
    } catch {
      // An unresolved identity must never expose an alternative deposit address.
    }
  }

  if (overview.isLoading || overview.error || !data) {
    return (
      <div className="ctg-home">
        <AppHeader onNavigate={onNavigate} />
        <section className="ctg-panel" role="status">
          <h1>{overview.isLoading ? 'Sincronizando billetera' : 'Billetera no disponible'}</h1>
          <p className="ctg-muted">Los saldos se mostrarán cuando CTG One confirme los datos.</p>
          {!overview.isLoading && (
            <button className="ctg-link" type="button" disabled={overview.isFetching}
              onClick={() => { void overview.refetch() }}>Reintentar</button>
          )}
        </section>
      </div>
    )
  }

  const actions: { label: string; icon: WalletGlyphName; run: () => void; disabled?: boolean; hint?: string }[] = [
    { label: 'Recargar', icon: 'plus', disabled: !topUpReadiness.ready,
      hint: !topUpReadiness.ready ? topUpReadiness.checks.find(check => check.status === 'blocked')?.detail : undefined,
      run: () => { if (topUpReadiness.ready && topUpReadiness.handoffUrl) window.location.assign(topUpReadiness.handoffUrl) } },
    { label: 'Recibir', icon: 'receive', disabled: !address, run: () => onNavigate('receive') },
    { label: 'Enviar', icon: 'send', run: () => onNavigate('send') },
    { label: 'Historial', icon: 'history', run: () => onNavigate('history') },
  ]
  const positions = data.blockchain?.positions ?? []

  const copyAddress = async () => {
    if (!address) return
    try {
      await navigator.clipboard.writeText(address)
      toast.success('Dirección copiada')
    } catch {
      toast.error('No se pudo copiar la dirección')
    }
  }

  return (
    <main className="ctg-home">
      <AppHeader onNavigate={onNavigate} />
      <UserGreeting />

      <div className="ctg-home-grid">
        <div>
          <BalanceCard
            label="Saldo disponible"
            amount={formatLedgerAmount(data.balance.availableBalanceCents, data.balance.currency)}
            currency={data.balance.currency}
            caption="Cuenta CTG One"
            extra={(
              <button className="ctg-iconbtn" type="button" style={{ width: 32, height: 32 }}
                aria-label="Sincronizar billetera" disabled={overview.isFetching}
                onClick={() => { void overview.refetch() }}>
                <WalletGlyph name="refresh" size={18} />
              </button>
            )}
          />
          <div className="ctg-actions">
            {actions.map(action => (
              <button className="ctg-action" type="button" key={action.label}
                disabled={action.disabled} title={action.hint}
                onClick={action.run}>
                <span className="ctg-action-circle"><WalletGlyph name={action.icon} size={28} /></span>
                {action.label}
              </button>
            ))}
          </div>
          {!topUpReadiness.ready && <p className="ctg-muted" style={{ marginTop: 8, textAlign: 'center' }}>Recarga pendiente de habilitación.</p>}
        </div>

        <div>
          <section className="ctg-panel">
            <div className="ctg-section-header">
              <h2>Mis activos</h2>
              <button className="ctg-link" type="button" onClick={() => onNavigate('portfolio')}>Ver todos ›</button>
            </div>
            {data.blockchain?.status !== 'available' && (
              <p className="ctg-muted">Estado de red: {data.blockchain?.status ?? 'no disponible'}</p>
            )}
            {positions.length === 0 ? <p className="ctg-muted">No hay posiciones disponibles.</p> : positions.slice(0, 3).map(position => (
              <div className="ctg-row" key={`${position.assetKind}:${position.assetAddress ?? 'native'}`}>
                <div className="ctg-row-main">
                  {isAssetSymbol(position.symbol)
                    ? <AssetIcon symbol={position.symbol} size={44} />
                    : <span style={{ color: T.mint }}>{position.symbol.slice(0, 1)}</span>}
                  <div>
                    <p className="ctg-row-title">{isAssetSymbol(position.symbol) ? ASSETS[position.symbol].name : position.symbol}</p>
                    <p className="ctg-muted">{position.symbol}</p>
                  </div>
                </div>
                <p className="ctg-row-value">{position.formattedBalance} {position.symbol}</p>
              </div>
            ))}
          </section>

          <div className="ctg-addresscard">
            <WalletGlyph name="portfolio" size={28} />
            <div className="ctg-addresscard-text">
              <strong>Mi dirección en Polygon</strong>
              <span>{address ? shortenAddress(address, 4) : 'Sin dirección verificada'}</span>
            </div>
            <button className="ctg-iconbtn" type="button" aria-label="Copiar dirección de Polygon"
              disabled={!address} onClick={() => { void copyAddress() }}>
              <WalletGlyph name="copy" size={22} />
            </button>
          </div>
        </div>

        <section className="ctg-panel" style={{ gridColumn: '1 / -1' }}>
          <div className="ctg-section-header">
            <h2>Actividad reciente</h2>
            <button className="ctg-link" type="button" onClick={() => onNavigate('history')}>Ver historial ›</button>
          </div>
          {data.activity.length === 0 ? <p className="ctg-muted">Aún no tienes movimientos registrados.</p> : data.activity.slice(0, 3).map(item => (
            <div className="ctg-row" key={`${item.source}:${item.id}`}>
              <div>
                <p className="ctg-row-title">{item.kind === 'deposit' ? 'Recarga de cuenta' : item.kind.replaceAll('_', ' ')}</p>
                <p className="ctg-muted">{item.status}</p>
              </div>
              <p className="ctg-row-value">{item.amountCents === null ? '—' : `${item.direction === 'credit' ? '+' : item.direction === 'debit' ? '−' : ''}${formatCents(item.amountCents, item.currency || 'COP')}`}</p>
            </div>
          ))}
        </section>
      </div>
    </main>
  )
}
