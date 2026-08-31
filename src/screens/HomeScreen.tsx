import { useMemo, type ReactNode } from 'react'
import type { ReactNode } from 'react'
import { AssetIcon } from '@/components/ui/AssetIcon'
import { T } from '@/components/ui/tokens'
import { ASSETS } from '@/constants'
import { getCtgOneBaseUrl, getCtgOneCopTopUpUrl } from '@/config/ctgOne'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import {
  CanonicalIdentityError,
  resolveVerifiedPrimaryPrivyEvmWallet,
} from '@/services/canonicalIdentity'
import type { CanonicalWalletActivityItem } from '@/services/canonicalWalletOverview'
import type { AssetSymbol } from '@/types'
import { shortenAddress } from '@/utils'

interface Props { onNavigate: (s: string) => void }

function formatCents(amountCents: number, currency: string): string {
  try {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency,
      minimumFractionDigits: currency === 'COP' ? 0 : 2,
      maximumFractionDigits: currency === 'COP' ? 0 : 2,
    }).format(amountCents / 100)
  } catch {
    return `${currency} ${(amountCents / 100).toLocaleString('es-CO')}`
  }
}

function activityLabel(item: CanonicalWalletActivityItem): string {
  if (item.source === 'ledger_entry') return item.kind === 'deposit' ? 'Recarga de cuenta' : item.kind.replaceAll('_', ' ')
  if (item.source === 'wallet_intent') return item.kind.replaceAll('_', ' ')
  if (item.kind === 'deposit') return 'Recarga de cuenta'
  return item.kind.replaceAll('_', ' ')
}

function activityAmount(item: CanonicalWalletActivityItem): string {
  if (item.amountCents === null) return '—'
  const formatted = formatCents(item.amountCents, item.currency || 'COP')
  if (item.direction === 'credit') return `+${formatted}`
  if (item.direction === 'debit') return `−${formatted}`
  return formatted
}

function isAssetSymbol(symbol: string): symbol is AssetSymbol {
  return Object.prototype.hasOwnProperty.call(ASSETS, symbol)
}

function CanonicalAssetIcon({ symbol }: { symbol: string }) {
  if (isAssetSymbol(symbol)) return <AssetIcon symbol={symbol} size={30} />

  return (
    <div style={{
      width: 30,
      height: 30,
      borderRadius: '50%',
      flexShrink: 0,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      border: `1px solid ${T.brd}`,
      background: T.bg3,
      color: T.w60,
      fontSize: 11,
      fontWeight: 700,
    }}>
      {symbol.slice(0, 1).toUpperCase() || '?'}
    </div>
  )
}

function Pill({ children }: { children: ReactNode }) {
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 6,
      border: `1px solid ${T.brd}`,
      borderRadius: 999,
      padding: '5px 9px',
      color: T.w40,
      background: T.bg3,
      fontSize: 9,
      letterSpacing: '.08em',
      textTransform: 'uppercase',
    }}>
      {children}
    </span>
  )
}

function Card({
  eyebrow,
  title,
  value,
  detail,
}: {
  eyebrow: string
  title: string
  value: string
  detail: string
}) {
  return (
    <article style={{
      border: `1px solid ${T.brd}`,
      background: T.bg2,
      borderRadius: 16,
      padding: 16,
    }}>
      <p style={{ margin: 0, color: T.w25, fontSize: 8, letterSpacing: '.18em', textTransform: 'uppercase' }}>
        {eyebrow}
      </p>
      <p style={{ margin: '11px 0 0', color: T.w40, fontSize: 10, textTransform: 'uppercase', letterSpacing: '.12em' }}>
        {title}
      </p>
      <p style={{ margin: '6px 0 0', color: T.w, fontSize: 24, fontWeight: 600, letterSpacing: '-.03em', overflowWrap: 'anywhere' }}>
        {value}
      </p>
      <p style={{ margin: '8px 0 0', color: T.w25, fontSize: 9, lineHeight: 1.5 }}>
        {detail}
      </p>
    </article>
  )
}

export default function HomeScreen({ onNavigate }: Props) {
  const overview = useCanonicalWalletOverview()
  const data = overview.data

  const primaryEvm = useMemo(() => {
    if (!data || data.identity?.status !== 'verified') return null
    return data.externalAccounts.find((account) =>
      account.chainFamily === 'evm' &&
      account.status === 'verified' &&
      account.isPrimary,
    ) ?? null
  }, [data])

  const polygonPositions = data?.blockchain?.positions ?? []
  const canonicalAddress = primaryEvm?.address ?? data?.blockchain?.accountAddress ?? null
  const baseUrl = getCtgOneBaseUrl()

  if (overview.isPending) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <div style={{ textAlign: 'center' }}>
          <span className="spin" style={{ width: 30, height: 30, border: `2px solid ${T.gold}30`, borderTopColor: T.gold, borderRadius: '50%', display: 'inline-block' }} />
          <p style={{ margin: '14px 0 0', color: T.w40, fontSize: 12 }}>Sincronizando CTG One Wallet…</p>
        </div>
      </div>
    )
  }

  if (overview.error || !data) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <div style={{ width: '100%', border: `1px solid ${T.brd}`, borderRadius: 18, padding: 20, background: T.bg2 }}>
          <Pill>Fail closed</Pill>
          <h1 style={{ margin: '16px 0 8px', color: T.w, fontSize: 20 }}>No fue posible leer la billetera canónica</h1>
          <p style={{ margin: 0, color: T.w40, fontSize: 12, lineHeight: 1.6 }}>
            No mostraremos saldos locales ni una wallet alternativa mientras CTG One no responda con el contrato canónico.
          </p>
          <button
            type="button"
            onClick={() => { void overview.refetch() }}
            disabled={overview.isFetching}
            style={{ marginTop: 18, width: '100%', minHeight: 42, borderRadius: 12, border: `1px solid ${T.brdA}`, background: T.goldD, color: T.gold, cursor: 'pointer', fontWeight: 700 }}
          >
            {overview.isFetching ? 'Sincronizando…' : 'Volver a sincronizar'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '14px 18px 28px' }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 36, height: 36, borderRadius: '50%', overflow: 'hidden', border: `1px solid ${T.brdA}` }}>
            <AssetIcon symbol="CTG" size={36} />
          </div>
          <div>
            <p style={{ margin: 0, color: T.w, fontSize: 13, fontWeight: 700 }}>CTG Wallet</p>
            <p style={{ margin: '3px 0 0', color: T.green, fontSize: 9 }}>● CTG One canonical</p>
          </div>
        </div>

function CanonicalAssetIcon({ symbol }: { symbol: string }) {
  if (isAssetSymbol(symbol)) return <AssetIcon symbol={symbol} size={32} />

  return (
    <div style={{
      width: 32,
      height: 32,
      borderRadius: '50%',
      flexShrink: 0,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      border: `1px solid ${T.brd}`,
      background: T.bg3,
      color: T.w60,
      fontSize: 11,
      fontWeight: 700,
    }}>
      {symbol.slice(0, 1).toUpperCase() || '?'}
    </div>
  )
}

function Pill({ children }: { children: ReactNode }) {
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 6,
      border: `1px solid ${T.brd}`,
      borderRadius: 999,
      padding: '5px 9px',
      color: T.w40,
      background: T.bg3,
      fontSize: 9,
      letterSpacing: '.08em',
      textTransform: 'uppercase',
    }}>
      {children}
    </span>
  )
}

function MetricCard({
  eyebrow,
  title,
  value,
  detail,
}: {
  eyebrow: string
  title: string
  value: string
  detail: string
}) {
  return (
    <article style={{
      border: `1px solid ${T.brd}`,
      background: T.bg2,
      borderRadius: 16,
      padding: 16,
      minWidth: 0,
    }}>
      <p style={{ margin: 0, color: T.w25, fontSize: 8, letterSpacing: '.18em', textTransform: 'uppercase' }}>
        {eyebrow}
      </p>
      <p style={{ margin: '11px 0 0', color: T.w40, fontSize: 10, textTransform: 'uppercase', letterSpacing: '.12em' }}>
        {title}
      </p>
      <p style={{ margin: '6px 0 0', color: T.w, fontSize: 24, fontWeight: 600, letterSpacing: '-.03em', overflowWrap: 'anywhere' }}>
        {value}
      </p>
      <p style={{ margin: '8px 0 0', color: T.w25, fontSize: 9, lineHeight: 1.5 }}>
        {detail}
      </p>
    </article>
  )
}

export default function HomeScreen({ onNavigate }: Props) {
  const overview = useCanonicalWalletOverview()
  const data = overview.data
  const baseUrl = getCtgOneBaseUrl()

  let canonicalAddress: string | null = null
  let identityProblem: string | null = null

  if (data?.identity?.status === 'verified') {
    try {
      canonicalAddress = resolveVerifiedPrimaryPrivyEvmWallet(data.externalAccounts).address
    } catch (error) {
      if (error instanceof CanonicalIdentityError) identityProblem = error.code
      else identityProblem = 'CANONICAL_WALLET_UNAVAILABLE'
    }
  }

  const polygonPositions = data?.blockchain?.positions ?? []

  if (overview.isPending) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <div style={{ textAlign: 'center' }}>
          <span className="spin" style={{ width: 30, height: 30, border: `2px solid ${T.gold}30`, borderTopColor: T.gold, borderRadius: '50%', display: 'inline-block' }} />
          <p style={{ margin: '14px 0 0', color: T.w40, fontSize: 12 }}>Sincronizando CTG One Wallet…</p>
        </div>
      </div>
    )
  }

  if (overview.error || !data) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <div style={{ width: '100%', border: `1px solid ${T.brd}`, borderRadius: 18, padding: 20, background: T.bg2 }}>
          <Pill>Fail closed</Pill>
          <h1 style={{ margin: '16px 0 8px', color: T.w, fontSize: 20 }}>No fue posible leer la billetera canónica</h1>
          <p style={{ margin: 0, color: T.w40, fontSize: 12, lineHeight: 1.6 }}>
            No mostraremos saldos locales, direcciones alternativas ni actividad del navegador mientras CTG One no responda con el contrato canónico.
          </p>
          <button
            type="button"
            onClick={() => { void overview.refetch() }}
            disabled={overview.isFetching}
            style={{ marginTop: 18, width: '100%', minHeight: 42, borderRadius: 12, border: `1px solid ${T.brdA}`, background: T.goldD, color: T.gold, cursor: 'pointer', fontWeight: 700 }}
          >
            {overview.isFetching ? 'Sincronizando…' : 'Volver a sincronizar'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '14px 18px 28px' }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 36, height: 36, borderRadius: '50%', overflow: 'hidden', border: `1px solid ${T.brdA}` }}>
            <AssetIcon symbol="CTG" size={36} />
          </div>
          <div>
            <p style={{ margin: 0, color: T.w, fontSize: 13, fontWeight: 700 }}>CTG Wallet</p>
            <p style={{ margin: '3px 0 0', color: T.green, fontSize: 9 }}>● CTG One canonical</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => { void overview.refetch() }}
          disabled={overview.isFetching}
          aria-label="Sincronizar billetera"
          style={{ width: 36, height: 36, borderRadius: '50%', border: `1px solid ${T.brd}`, background: T.bg3, color: T.w60, cursor: 'pointer' }}
        >
          {overview.isFetching ? '…' : '↻'}
        </button>
      </header>

      <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 7 }}>
        <Pill>Ledger: {data.balance.authority}</Pill>
        <Pill>Polygon / 137</Pill>
        <Pill>Contrato: {data.version}</Pill>
      </div>

      <section style={{ marginTop: 14, border: `1px solid ${T.brd}`, background: T.bg3, borderRadius: 16, padding: '10px 12px' }}>

      <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 7 }}>
        <Pill>Ledger: {data.balance.authority}</Pill>
        <Pill>Polygon / 137</Pill>
        <Pill>Contrato: {data.version}</Pill>
      </div>

      <section style={{ marginTop: 14, border: `1px solid ${identityProblem ? T.red : T.brd}`, background: T.bg3, borderRadius: 16, padding: '10px 12px' }}>
        <p style={{ margin: 0, color: T.w25, fontSize: 8, letterSpacing: '.16em', textTransform: 'uppercase' }}>Wallet EVM primaria</p>
        <p style={{ margin: '7px 0 0', color: canonicalAddress ? T.w60 : T.w40, fontFamily: 'monospace', fontSize: 11, overflowWrap: 'anywhere' }}>
          {canonicalAddress ? shortenAddress(canonicalAddress, 10) : 'Aún no vinculada'}
        </p>
        <p style={{ margin: '5px 0 0', color: T.w25, fontSize: 9 }}>
          Privy: {data.identity?.status ?? 'sin vínculo canónico'} · Blockchain: {data.blockchain?.status ?? 'unavailable'}
        <p style={{ margin: '5px 0 0', color: identityProblem ? T.red : T.w25, fontSize: 9 }}>
          Privy: {data.identity?.status ?? 'sin vínculo canónico'} · Blockchain: {data.blockchain?.status ?? 'unavailable'}
          {identityProblem ? ` · ${identityProblem}` : ''}
        </p>
      </section>

      <section style={{ marginTop: 14, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <Card
        <MetricCard
          eyebrow="CTG ledger"
          title="Saldo disponible"
          value={formatCents(data.balance.availableBalanceCents, data.balance.currency)}
          detail={`Autoridad: ${data.balance.authority}`}
        />
        <Card
        <MetricCard
          eyebrow="Polygon / 137"
          title="Activos on-chain"
          value={String(polygonPositions.length)}
          detail={`Estado: ${data.blockchain?.status ?? 'unavailable'}`}
        />
      </section>

      <section style={{ marginTop: 14, border: `1px solid ${T.brd}`, background: T.bg2, borderRadius: 16, overflow: 'hidden' }}>
        <div style={{ padding: 16, borderBottom: `1px solid ${T.brd}` }}>
          <p style={{ margin: 0, color: T.w25, fontSize: 8, letterSpacing: '.18em', textTransform: 'uppercase' }}>Digital assets</p>
          <h2 style={{ margin: '5px 0 0', color: T.w, fontSize: 17 }}>Portfolio Polygon</h2>
          <h2 style={{ margin: '5px 0 0', color: T.w, fontSize: 17 }}>Portafolio Polygon</h2>
        </div>
        <div style={{ padding: '4px 16px 12px' }}>
          {polygonPositions.length === 0 ? (
            <p style={{ margin: '14px 0 4px', color: T.w40, fontSize: 11, lineHeight: 1.6 }}>
              {data.blockchain?.status === 'not_linked'
                ? 'No existe una wallet EVM primaria vinculada a esta identidad CTG One.'
                ? 'No existe una wallet EVM primaria verificada para esta identidad CTG One.'
                : 'No hay posiciones disponibles o la lectura blockchain está degradada.'}
            </p>
          ) : polygonPositions.map((position) => (
            <div
              key={`${position.assetKind}:${position.assetAddress ?? 'native'}`}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, padding: '12px 0', borderBottom: `1px solid ${T.brd}` }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <CanonicalAssetIcon symbol={position.symbol} />
                <div style={{ minWidth: 0 }}>
                  <p style={{ margin: 0, color: T.w, fontSize: 12, fontWeight: 700 }}>{position.symbol}</p>
                  <p style={{ margin: '3px 0 0', color: T.w25, fontSize: 8 }}>Blockchain · Polygon</p>
                </div>
              </div>
              <p style={{ margin: 0, color: T.gold, fontFamily: 'monospace', fontSize: 11, textAlign: 'right' }}>
                {position.formattedBalance}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section style={{ marginTop: 14, border: `1px solid ${T.brd}`, background: T.bg2, borderRadius: 16, overflow: 'hidden' }}>
        <div style={{ padding: 16, borderBottom: `1px solid ${T.brd}` }}>
          <p style={{ margin: 0, color: T.w25, fontSize: 8, letterSpacing: '.18em', textTransform: 'uppercase' }}>Unified history</p>
          <h2 style={{ margin: '5px 0 0', color: T.w, fontSize: 17 }}>Actividad canónica</h2>
        </div>
        <div style={{ padding: '4px 16px 12px' }}>
          {data.activity.length === 0 ? (
            <p style={{ margin: '14px 0 4px', color: T.w40, fontSize: 11 }}>Aún no hay movimientos normalizados.</p>
          ) : data.activity.slice(0, 6).map((item) => (
            <div key={`${item.source}:${item.id}`} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 12, padding: '12px 0', borderBottom: `1px solid ${T.brd}` }}>
              <div style={{ minWidth: 0 }}>
                <p style={{ margin: 0, color: T.w, fontSize: 11, textTransform: 'capitalize' }}>{activityLabel(item)}</p>
                <p style={{ margin: '4px 0 0', color: T.w25, fontSize: 8, lineHeight: 1.5 }}>
                  {item.source} · {item.rail ?? 'internal'} · {item.status}
                </p>
              </div>
              <p style={{ margin: 0, alignSelf: 'center', color: T.gold, fontFamily: 'monospace', fontSize: 10 }}>
                {activityAmount(item)}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section style={{ marginTop: 14, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        <button
          type="button"
          disabled={!data.copTopUp}
          onClick={() => {
            if (data.copTopUp) window.location.assign(getCtgOneCopTopUpUrl(data.copTopUp.path))
          }}
          style={{ minHeight: 64, borderRadius: 14, border: `1px solid ${T.brd}`, background: T.bg2, color: data.copTopUp ? T.w60 : T.w25, cursor: data.copTopUp ? 'pointer' : 'not-allowed', fontSize: 10, padding: 8 }}
        >
          Añadir fondos
        </button>
        <button
          type="button"
          onClick={() => onNavigate('history')}
          style={{ minHeight: 64, borderRadius: 14, border: `1px solid ${T.brd}`, background: T.bg2, color: T.w60, cursor: 'pointer', fontSize: 10, padding: 8 }}
        >
          Historial
        </button>
        <button
          type="button"
          onClick={() => window.location.assign(`${baseUrl}/dashboard/kyc`)}
          style={{ minHeight: 64, borderRadius: 14, border: `1px solid ${T.brd}`, background: T.bg2, color: T.w60, cursor: 'pointer', fontSize: 10, padding: 8 }}
        >
          Identidad
        </button>
      </section>

      {!data.copTopUp && (
        <p style={{ margin: '9px 2px 0', color: T.w25, fontSize: 9, lineHeight: 1.5 }}>
          La recarga COP permanece cerrada hasta que CTG One confirme KYC y habilite el canal canónico.
        </p>
      )}

      <p style={{ margin: '16px 2px 0', color: T.w25, fontSize: 9, lineHeight: 1.6 }}>
        Esta pantalla ya no usa saldos persistidos ni una dirección local como fuente financiera. COP proviene del ledger CTG One y Polygon del overview canónico publicado por ctgone.com.
      <p style={{ margin: '14px 2px 0', color: T.w25, fontSize: 9, lineHeight: 1.55 }}>
        CTG One es la única autoridad de saldo COP, identidad de wallet y actividad normalizada. Polygon se lee únicamente para la cuenta EVM primaria verificada. No se usan saldos persistidos del navegador como libro financiero.
      </p>
    </div>
  )
}
