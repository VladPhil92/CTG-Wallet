/**
 * History Screen
 * Full transaction history with filter by type and expandable detail.
 */

import { useState } from 'react'
import { useWalletStore } from '@/store/walletStore'
import { ScreenHeader } from '@/components/ui/primitives'
import { T, fs } from '@/components/ui/tokens'
import { ASSETS } from '@/constants'
import { fmtCrypto, fmtUSD, shortenAddress } from '@/utils'
import { formatDistanceToNow } from 'date-fns'
import { es } from 'date-fns/locale'
import type { Transaction } from '@/types'

interface Props { onBack: () => void }

type FilterType = 'all' | 'send' | 'receive' | 'swap' | 'offramp'

const FILTER_LABELS: Record<FilterType, string> = {
  all:     'Todos',
  send:    'Enviados',
  receive: 'Recibidos',
  swap:    'Swaps',
  offramp: 'Retiros',
}

const TX_META: Record<string, { icon: string; color: string; label: string }> = {
  send:    { icon: '↑', color: T.red,   label: 'Enviado'  },
  receive: { icon: '↓', color: T.green, label: 'Recibido' },
  swap:    { icon: '⇄', color: T.teal,  label: 'Swap'     },
  offramp: { icon: '🏦', color: T.gold,  label: 'Retiro'   },
}

function StatusBadge({ status }: { status: Transaction['status'] }) {
  const map = {
    confirmed: { label: 'Confirmado', color: T.green },
    pending:   { label: 'Pendiente',  color: T.gold  },
    failed:    { label: 'Fallido',    color: T.red   },
  }
  const s = map[status] ?? map.confirmed
  return (
    <span style={{
      fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 20,
      background: `${s.color}15`, color: s.color, border: `1px solid ${s.color}30`,
      textTransform: 'uppercase', letterSpacing: '0.06em',
    }}>
      {s.label}
    </span>
  )
}

function TxDetail({ tx }: { tx: Transaction }) {
  const meta = TX_META[tx.type] ?? TX_META.send

  return (
    <div style={{ padding: '12px 0 4px', borderTop: `1px solid ${T.w04}`, marginTop: 10 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {tx.hash && (
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ fontSize: fs.xs, color: T.w40 }}>Hash</span>
            <span style={{ fontSize: fs.xs, color: T.w60, fontFamily: 'monospace' }}>{tx.hash.slice(0, 14)}…{tx.hash.slice(-6)}</span>
          </div>
        )}
        {tx.to && (
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ fontSize: fs.xs, color: T.w40 }}>Para</span>
            <span style={{ fontSize: fs.xs, color: T.w60, fontFamily: 'monospace' }}>{shortenAddress(tx.to)}</span>
          </div>
        )}
        {tx.toAsset && (
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ fontSize: fs.xs, color: T.w40 }}>Recibiste</span>
            <span style={{ fontSize: fs.xs, color: T.green, fontWeight: 600 }}>
              {fmtCrypto(tx.toAmount ?? '0', ASSETS[tx.toAsset]?.decimals ?? 18)} {tx.toAsset}
            </span>
          </div>
        )}
        {tx.fiatAmount && (
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ fontSize: fs.xs, color: T.w40 }}>Monto fiat</span>
            <span style={{ fontSize: fs.xs, color: T.w60 }}>{tx.fiatAmount.toLocaleString()} {tx.fiatCurrency}</span>
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ fontSize: fs.xs, color: T.w40 }}>Fee red</span>
          <span style={{ fontSize: fs.xs, color: T.w60 }}>{fmtUSD(tx.feeUSD)}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ fontSize: fs.xs, color: T.w40 }}>Tipo</span>
          <span style={{ fontSize: fs.xs, color: meta.color, fontWeight: 600 }}>{meta.label}</span>
        </div>
      </div>
    </div>
  )
}

export default function HistoryScreen({ onBack }: Props) {
  const transactions = useWalletStore(s => s.transactions)
  const currency     = useWalletStore(s => s.currency)
  const fiatRates    = useWalletStore(s => s.fiatRates)

  const [filter,   setFilter]   = useState<FilterType>('all')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [search,   setSearch]   = useState('')

  const rate = fiatRates[currency]?.rate ?? 1

  const filtered = transactions
    .filter(tx => filter === 'all' || tx.type === filter)
    .filter(tx => {
      if (!search.trim()) return true
      const q = search.toLowerCase()
      return (
        tx.asset.toLowerCase().includes(q) ||
        tx.type.toLowerCase().includes(q) ||
        (tx.description?.toLowerCase().includes(q) ?? false) ||
        (tx.toAsset?.toLowerCase().includes(q) ?? false) ||
        (tx.hash?.toLowerCase().includes(q) ?? false)
      )
    })

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <ScreenHeader title="Historial" onBack={onBack} />

      {/* Search input */}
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
          onChange={e => setSearch(e.target.value)}
          placeholder="Buscar por activo, tipo o hash..."
          style={{
            width: '100%', padding: '9px 12px 9px 32px',
            background: T.bg3, border: `1px solid ${T.brd}`,
            borderRadius: 20, fontSize: fs.xs, color: T.w,
            outline: 'none', boxSizing: 'border-box' as const,
            fontFamily: 'inherit',
          }}
        />
        {search && (
          <button
            onClick={() => setSearch('')}
            style={{ position: 'absolute', right: 28, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: T.w25, fontSize: 14, padding: 0 }}
          >×</button>
        )}
      </div>

      {/* Filter chips */}
      <div style={{ display: 'flex', gap: 6, padding: '10px 20px 0', overflowX: 'auto' }}>
        {(Object.keys(FILTER_LABELS) as FilterType[]).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            style={{
              flexShrink: 0,
              padding: '6px 14px', borderRadius: 20,
              border: `1px solid ${filter === f ? T.gold : T.brd}`,
              background: filter === f ? `${T.gold}15` : 'transparent',
              color: filter === f ? T.gold : T.w40,
              fontSize: fs.xs, fontWeight: filter === f ? 700 : 400,
              cursor: 'pointer', fontFamily: 'inherit',
            }}
          >
            {FILTER_LABELS[f]}
          </button>
        ))}
      </div>

      {/* Count */}
      <p style={{ fontSize: fs.xs, color: T.w25, margin: '8px 20px 4px' }}>
        {filtered.length} transacci{filtered.length === 1 ? 'ón' : 'ones'}
      </p>

      {/* List */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '0 20px 20px' }}>
        {filtered.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 260, gap: 12 }}>
            <div style={{ fontSize: 40 }}>📋</div>
            <p style={{ fontSize: fs.base, color: T.w40, margin: 0 }}>Sin transacciones</p>
            <p style={{ fontSize: fs.xs, color: T.w25, margin: 0 }}>
              {filter === 'all' ? 'Aún no has realizado ninguna operación.' : `No hay transacciones de tipo "${FILTER_LABELS[filter]}".`}
            </p>
          </div>
        ) : (
          filtered.map((tx) => {
            const meta      = TX_META[tx.type] ?? TX_META.send
            const asset     = ASSETS[tx.asset]
            const isExpanded = expanded === tx.id
            const timeAgo   = formatDistanceToNow(new Date(tx.timestamp), { addSuffix: true, locale: es })
            const localVal  = (tx.amountUSD ?? 0) * rate
            const curSymbol = { COP: '$', USD: '$', EUR: '€', MXN: '$' }[currency] ?? '$'

            return (
              <div
                key={tx.id}
                onClick={() => setExpanded(isExpanded ? null : (tx.id ?? null))}
                style={{
                  padding: '14px 0',
                  borderBottom: `1px solid ${T.w04}`,
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  {/* Icon */}
                  <div style={{
                    width: 38, height: 38, borderRadius: '50%', flexShrink: 0,
                    background: `${meta.color}15`, border: `1px solid ${meta.color}30`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 16, color: meta.color, fontWeight: 700,
                  }}>
                    {meta.icon}
                  </div>

                  {/* Info */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 }}>
                      <span style={{ fontSize: fs.sm, fontWeight: 600, color: T.w }}>{meta.label}</span>
                      <span style={{ fontSize: fs.sm, fontWeight: 600, color: meta.color }}>
                        {tx.type === 'receive' ? '+' : '-'}{fmtCrypto(tx.amount, asset?.decimals ?? 18)} {tx.asset}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: fs.xs, color: T.w40 }}>{timeAgo}</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: fs.xs, color: T.w40 }}>{curSymbol}{Math.round(localVal).toLocaleString()}</span>
                        <StatusBadge status={tx.status} />
                      </div>
                    </div>
                  </div>

                  {/* Chevron */}
                  <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={T.w25} strokeWidth={2}
                    strokeLinecap="round" strokeLinejoin="round"
                    style={{ transform: isExpanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }}>
                    <path d="M6 9l6 6 6-6"/>
                  </svg>
                </div>

                {isExpanded && <TxDetail tx={tx} />}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
