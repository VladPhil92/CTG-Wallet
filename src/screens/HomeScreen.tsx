import { AssetIcon } from '@/components/ui/AssetIcon'
import { WalletGlyph, type WalletGlyphName } from '@/components/ui/WalletGlyph'
import { T } from '@/components/ui/tokens'
import { ASSETS } from '@/constants'
import { getCtgOneBaseUrl } from '@/config/ctgOne'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import { resolveVerifiedPrimaryPrivyEvmWallet } from '@/services/canonicalIdentity'
import { buildCopTopUpReadiness } from '@/services/copTopUpReadiness'
import type { AssetSymbol } from '@/types'
import { shortenAddress } from '@/utils'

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

  return (
    <main className="ctg-home">
      <header className="ctg-home-header">
        <div>
          <p className="ctg-eyebrow">CTG Wallet</p>
          <h1>Mi billetera</h1>
        </div>
        <button className="ctg-link" type="button" aria-label="Sincronizar billetera"
          disabled={overview.isFetching} onClick={() => { void overview.refetch() }}>
          <WalletGlyph name="refresh" size={18} />
        </button>
      </header>

      <div className="ctg-home-grid">
        <section className="ctg-balance" aria-label="Saldo de cuenta">
          <p className="ctg-balance-label">Saldo disponible · {data.balance.currency}</p>
          <p className="ctg-balance-value">{formatCents(data.balance.availableBalanceCents, data.balance.currency)}</p>
          <p className="ctg-muted">Cuenta CTG One</p>
          <div className="ctg-actions">
            {actions.map(action => (
              <button className="ctg-action" type="button" key={action.label}
                disabled={action.disabled} title={action.hint}
                onClick={action.run}>
                <WalletGlyph name={action.icon} />{action.label}
              </button>
            ))}
          </div>
          {!topUpReadiness.ready && <p className="ctg-muted" style={{ marginTop: 12 }}>Recarga pendiente de habilitación.</p>}
          {data.user.kycStatus !== 'verified' && (
            <a className="ctg-link" href={`${getCtgOneBaseUrl()}/dashboard/kyc`}
              style={{ display: 'inline-block', marginTop: 8 }}>
              Verificar identidad en CTG One
            </a>
          )}
          <details className="ctg-address">
            <summary>Dirección de recepción Polygon</summary>
            <p style={{ marginTop: 8, overflowWrap: 'anywhere' }}>{address ? shortenAddress(address, 10) : 'Sin dirección verificada'}</p>
          </details>
        </section>

        <section className="ctg-panel">
          <div className="ctg-section-header">
            <div><p className="ctg-eyebrow">Polygon</p><h2>Activos digitales</h2></div>
            <button className="ctg-link" type="button" onClick={() => onNavigate('portfolio')}>Ver todos</button>
          </div>
          {data.blockchain?.status !== 'available' && (
            <p className="ctg-muted">Estado de red: {data.blockchain?.status ?? 'no disponible'}</p>
          )}
          {positions.length === 0 ? <p className="ctg-muted">No hay posiciones disponibles.</p> : positions.slice(0, 4).map(position => (
            <div className="ctg-row" key={`${position.assetKind}:${position.assetAddress ?? 'native'}`}>
              <div className="ctg-row-main">
                {isAssetSymbol(position.symbol)
                  ? <AssetIcon symbol={position.symbol} size={34} />
                  : <span style={{ color: T.gold }}>{position.symbol.slice(0, 1)}</span>}
                <div><p className="ctg-row-title">{position.symbol}</p><p className="ctg-muted">Polygon</p></div>
              </div>
              <p className="ctg-row-value">{position.formattedBalance}</p>
            </div>
          ))}
        </section>

        <section className="ctg-panel" style={{ gridColumn: '1 / -1' }}>
          <div className="ctg-section-header">
            <h2>Actividad reciente</h2>
            <button className="ctg-link" type="button" onClick={() => onNavigate('history')}>Ver historial</button>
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
