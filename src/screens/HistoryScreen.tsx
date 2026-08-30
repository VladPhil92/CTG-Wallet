import { useState } from 'react'
import { format, formatDistanceToNow } from 'date-fns'
import { es } from 'date-fns/locale'
import toast from 'react-hot-toast'

import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import { ScreenHeader } from '@/components/ui/primitives'
import { T, fs } from '@/components/ui/tokens'
import { groupBy, fmtDateGroup } from '@/utils'
import type { CanonicalWalletActivityItem } from '@/services/canonicalWalletOverview'

interface Props { onBack: () => void }

type FilterType = 'all' | CanonicalWalletActivityItem['source']

const FILTER_LABELS: Record<FilterType, string> = {
  all: 'Todos',
  legacy_transaction: 'Movimientos',
  wallet_intent: 'Intenciones',
}

const KIND_LABELS: Record<string, string> = {
  deposit: 'Depósito',
  topup: 'Recarga',
  wallet_topup: 'Recarga',
  onramp: 'Depósito',
  receive: 'Recibido',
  reward: 'Recompensa',
  withdrawal: 'Retiro',
  withdraw: 'Retiro',
  offramp: 'Retiro a banco',
  send: 'Enviado',
  transfer: 'Transferencia',
  swap: 'Swap',
  buy: 'Compra',
  sell: 'Venta',
}

function humanize(value: string) {
  const cleaned = value.trim().replace(/[_-]+/g, ' ')
  if (!cleaned) return 'Actividad'
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
}

function activityKindLabel(kind: string) {
  return KIND_LABELS[kind.toLowerCase()] ?? humanize(kind)
}

function sourceLabel(source: CanonicalWalletActivityItem['source']) {
  return source === 'legacy_transaction' ? 'Movimiento conciliado' : 'Intento Wallet V2'
}

function statusMeta(status: string) {
  const normalized = status.toLowerCase()
  if (['approved', 'reconciled', 'confirmed', 'completed', 'settled', 'success'].includes(normalized)) {
    return { label: humanize(status), color: T.green }
  }
  if (['pending', 'submitted', 'processing', 'review', 'under_review', 'created'].includes(normalized)) {
    return { label: humanize(status), color: T.gold }
  }
  if (['failed', 'rejected', 'cancelled', 'canceled', 'expired'].includes(normalized)) {
    return { label: humanize(status), color: T.red }
  }
  return { label: humanize(status), color: T.w40 }
}

function activityDirection(kind: string) {
  const normalized = kind.toLowerCase()
  if (['deposit', 'topup', 'wallet_topup', 'onramp', 'receive', 'reward'].includes(normalized)) {
    return { icon: '↓', sign: '+', color: T.green }
  }
  if (['withdrawal', 'withdraw', 'offramp', 'send', 'sell'].includes(normalized)) {
    return { icon: '↑', sign: '−', color: T.red }
  }
  if (['swap', 'transfer', 'buy'].includes(normalized)) {
    return { icon: '⇄', sign: '', color: T.teal }
  }
  return { icon: '•', sign: '', color: T.gold }
}

function formatMoney(cents: number | null, currency: string) {
  if (cents === null) return 'Monto no declarado'
  try {
    return new Intl.NumberFormat(currency === 'COP' ? 'es-CO' : 'en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: currency === 'COP' ? 0 : 2,
      maximumFractionDigits: currency === 'COP' ? 0 : 2,
    }).format(cents / 100)
  } catch {
    return `${(cents / 100).toLocaleString('es-CO')} ${currency}`
  }
}

function parsedDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function relativeDate(value: string) {
  const date = parsedDate(value)
  if (!date) return 'Fecha no disponible'
  return formatDistanceToNow(date, { addSuffix: true, locale: es })
}

function absoluteDate(value: string | null) {
  if (!value) return '—'
  const date = parsedDate(value)
  if (!date) return '—'
  return format(date, 'yyyy-MM-dd HH:mm')
}

function csvCell(value: string | number | null) {
  const text = value === null ? '' : String(value)
  return `"${text.replace(/"/g, '""')}"`
}

function exportCanonicalCSV(activity: CanonicalWalletActivityItem[]) {
  if (activity.length === 0) {
    toast.error('Sin actividad canónica para exportar')
    return
  }

  const header = ['Fecha', 'Fuente', 'Tipo', 'Canal', 'Estado', 'Moneda', 'Monto', 'Referencia', 'Liquidada']
  const rows = activity.map((item) => [
    absoluteDate(item.occurredAt),
    item.source,
    item.kind,
    item.rail,
    item.status,
    item.currency,
    item.amountCents === null ? '' : (item.amountCents / 100).toFixed(2),
    item.reference,
    absoluteDate(item.settledAt),
  ].map(csvCell).join(','))

  const csv = [header.map(csvCell).join(','), ...rows].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `ctg-one-wallet-actividad-${format(new Date(), 'yyyyMMdd')}.csv`
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
  toast.success('Actividad canónica exportada')
}

function ActivityDetail({ item }: { item: CanonicalWalletActivityItem }) {
  return (
    <div style={{ padding: '12px 0 4px', borderTop: `1px solid ${T.w04}`, marginTop: 10 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
        <DetailRow label="Fuente" value={sourceLabel(item.source)} />
        <DetailRow label="Canal" value={item.rail ? humanize(item.rail) : '—'} />
        <DetailRow label="Referencia" value={item.reference ?? '—'} mono={Boolean(item.reference)} />
        <DetailRow label="Registrada" value={absoluteDate(item.occurredAt)} />
        <DetailRow label="Liquidada" value={absoluteDate(item.settledAt)} />
      </div>
    </div>
  )
}

function DetailRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}>
      <span style={{ fontSize: fs.xs, color: T.w40 }}>{label}</span>
      <span style={{
        fontSize: fs.xs,
        color: T.w60,
        textAlign: 'right',
        overflowWrap: 'anywhere',
        fontFamily: mono ? 'monospace' : 'inherit',
      }}>
        {value}
      </span>
    </div>
  )
}

export default function HistoryScreen({ onBack }: Props) {
  const canonical = useCanonicalWalletOverview()
  const activity = canonical.data?.activity ?? []

  const [filter, setFilter] = useState<FilterType>('all')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  const filtered = activity
    .filter(item => filter === 'all' || item.source === filter)
    .filter(item => {
      const q = search.trim().toLowerCase()
      if (!q) return true
      return [
        item.kind,
        item.rail ?? '',
        item.status,
        item.currency,
        item.reference ?? '',
        sourceLabel(item.source),
      ].some(value => value.toLowerCase().includes(q))
    })

  const grouped = groupBy(filtered, item => {
    const date = parsedDate(item.occurredAt)
    return date ? fmtDateGroup(date.getTime()) : 'Sin fecha'
  })
  const groupOrder = ['Hoy', 'Ayer', 'Esta semana', 'Este mes']
  const dateKeys = [
    ...groupOrder.filter(key => key in grouped),
    ...Object.keys(grouped).filter(key => !groupOrder.includes(key)),
  ]

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <ScreenHeader
        title="Actividad CTG One"
        onBack={onBack}
        right={
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              onClick={() => exportCanonicalCSV(filtered)}
              disabled={canonical.isLoading || canonical.isError || filtered.length === 0}
              style={{
                background: T.w04,
                border: `1px solid ${T.brd}`,
                borderRadius: 20,
                padding: '4px 10px',
                cursor: filtered.length > 0 ? 'pointer' : 'not-allowed',
                fontSize: fs.xs,
                fontWeight: 700,
                color: T.w40,
                opacity: filtered.length > 0 ? 1 : 0.45,
              }}
              title="Exportar actividad canónica a CSV"
            >
              CSV
            </button>
            <button
              onClick={() => window.print()}
              style={{ background: T.w04, border: `1px solid ${T.brd}`, borderRadius: 20, padding: '4px 10px', cursor: 'pointer', fontSize: fs.xs, fontWeight: 700, color: T.w40 }}
              title="Imprimir / guardar PDF"
            >
              🖨️
            </button>
          </div>
        }
      />

      <div style={{ margin: '10px 20px 0', padding: '10px 12px', borderRadius: 12, border: `1px solid ${T.gold}28`, background: `${T.gold}0D` }}>
        <p style={{ margin: 0, fontSize: fs.xs, color: T.w40, lineHeight: 1.55 }}>
          Fuente financiera: Wallet V2 de CTG One. Esta vista no mezcla el historial local del dispositivo como sustituto del registro canónico.
        </p>
      </div>

      {canonical.isError && (
        <p role="alert" style={{ margin: '10px 20px 0', color: T.red, fontSize: fs.xs, lineHeight: 1.5 }}>
          No fue posible validar la actividad con CTG One. El historial local permanece oculto para evitar presentar datos no autoritativos.
        </p>
      )}

      <div style={{ padding: '10px 20px 0', position: 'relative' }}>
        <svg
          width={13} height={13} viewBox="0 0 24 24" fill="none"
          stroke={T.w25} strokeWidth={2} strokeLinecap="round"
          style={{ position: 'absolute', left: 33, top: '50%', transform: 'translateY(-50%)' }}
        >
          <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
        </svg>
        <input
          value={search}
          onChange={event => setSearch(event.target.value)}
          placeholder="Buscar tipo, canal, estado o referencia..."
          disabled={canonical.isLoading || canonical.isError}
          style={{
            width: '100%', padding: '9px 12px 9px 32px',
            background: T.bg3, border: `1px solid ${T.brd}`,
            borderRadius: 20, fontSize: fs.xs, color: T.w,
            outline: 'none', boxSizing: 'border-box' as const,
            fontFamily: 'inherit',
            opacity: canonical.isError ? 0.5 : 1,
          }}
        />
        {search && (
          <button
            onClick={() => setSearch('')}
            style={{ position: 'absolute', right: 28, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: T.w25, fontSize: 14, padding: 0 }}
          >×</button>
        )}
      </div>

      <div style={{ display: 'flex', gap: 6, padding: '10px 20px 0', overflowX: 'auto' }}>
        {(Object.keys(FILTER_LABELS) as FilterType[]).map(value => (
          <button
            key={value}
            onClick={() => setFilter(value)}
            disabled={canonical.isLoading || canonical.isError}
            style={{
              flexShrink: 0,
              padding: '6px 14px', borderRadius: 20,
              border: `1px solid ${filter === value ? T.gold : T.brd}`,
              background: filter === value ? `${T.gold}15` : 'transparent',
              color: filter === value ? T.gold : T.w40,
              fontSize: fs.xs, fontWeight: filter === value ? 700 : 400,
              cursor: canonical.isError ? 'not-allowed' : 'pointer', fontFamily: 'inherit',
              opacity: canonical.isError ? 0.5 : 1,
            }}
          >
            {FILTER_LABELS[value]}
          </button>
        ))}
      </div>

      <p style={{ fontSize: fs.xs, color: T.w25, margin: '8px 20px 4px' }}>
        {canonical.isLoading ? 'Sincronizando actividad…' : `${filtered.length} registro${filtered.length === 1 ? '' : 's'} canónico${filtered.length === 1 ? '' : 's'}`}
      </p>

      <div style={{ flex: 1, overflowY: 'auto', padding: '0 20px 20px' }}>
        {!canonical.isLoading && !canonical.isError && filtered.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 260, gap: 12 }}>
            <div style={{ fontSize: 40 }}>📋</div>
            <p style={{ fontSize: fs.base, color: T.w40, margin: 0 }}>Sin actividad canónica</p>
            <p style={{ fontSize: fs.xs, color: T.w25, margin: 0, textAlign: 'center' }}>
              {filter === 'all'
                ? 'CTG One todavía no reporta movimientos para esta cuenta.'
                : `No hay registros en “${FILTER_LABELS[filter]}”.`}
            </p>
          </div>
        ) : (
          dateKeys.map(dateKey => {
            const group = grouped[dateKey] ?? []
            return (
              <div key={dateKey}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 0 6px', borderBottom: `1px solid ${T.brd}`, marginBottom: 2 }}>
                  <span style={{ fontSize: fs.xs, fontWeight: 700, color: T.w40, textTransform: 'uppercase', letterSpacing: '0.1em' }}>{dateKey}</span>
                  <span style={{ fontSize: fs.xs, color: T.w25 }}>{group.length} registro{group.length === 1 ? '' : 's'}</span>
                </div>

                {group.map(item => {
                  const key = `${item.source}:${item.id}`
                  const direction = activityDirection(item.kind)
                  const status = statusMeta(item.status)
                  const isExpanded = expanded === key

                  return (
                    <div
                      key={key}
                      onClick={() => setExpanded(isExpanded ? null : key)}
                      style={{ padding: '13px 0', borderBottom: `1px solid ${T.w04}`, cursor: 'pointer' }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={{
                          width: 38, height: 38, borderRadius: '50%', flexShrink: 0,
                          background: `${direction.color}15`, border: `1px solid ${direction.color}30`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: 16, color: direction.color, fontWeight: 700,
                        }}>
                          {direction.icon}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 3 }}>
                            <span style={{ fontSize: fs.sm, fontWeight: 600, color: T.w }}>{activityKindLabel(item.kind)}</span>
                            <span style={{ fontSize: fs.sm, fontWeight: 650, color: direction.color, textAlign: 'right' }}>
                              {item.amountCents === null ? '—' : `${direction.sign}${formatMoney(item.amountCents, item.currency)}`}
                            </span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                            <span style={{ fontSize: fs.xs, color: T.w40 }}>{relativeDate(item.occurredAt)}</span>
                            <span style={{
                              fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 20,
                              background: `${status.color}15`, color: status.color, border: `1px solid ${status.color}30`,
                              textTransform: 'uppercase', letterSpacing: '0.06em',
                            }}>
                              {status.label}
                            </span>
                          </div>
                        </div>
                        <svg
                          width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={T.w25} strokeWidth={2}
                          strokeLinecap="round" strokeLinejoin="round"
                          style={{ transform: isExpanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}
                        >
                          <polyline points="6 9 12 15 18 9" />
                        </svg>
                      </div>
                      {isExpanded && <ActivityDetail item={item} />}
                    </div>
                  )
                })}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
