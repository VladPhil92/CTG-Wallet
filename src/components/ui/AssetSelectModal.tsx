import { useState, useMemo } from 'react'
import { AssetIcon } from '@/components/ui/AssetIcon'
import { T, fs } from '@/components/ui/tokens'
import { ASSETS, ASSET_SYMBOLS } from '@/constants'
import { fmtCrypto } from '@/utils'
import type { AssetSymbol } from '@/types'

interface Props {
  title: string
  selected: AssetSymbol
  balances: Record<string, { balance: string; balanceUSD: number } | undefined>
  prices: Record<string, number>
  exclude?: AssetSymbol
  allowedSymbols?: readonly AssetSymbol[]
  onSelect: (sym: AssetSymbol) => void
  onClose: () => void
}

export function AssetSelectModal({
  title, selected, balances, prices, exclude, allowedSymbols, onSelect, onClose,
}: Props) {
  const [query, setQuery] = useState('')

  const list = useMemo(() => {
    const q = query.toLowerCase()
    const allowed = allowedSymbols ? new Set(allowedSymbols) : null
    return ASSET_SYMBOLS
      .filter(s => s !== exclude)
      .filter(s => !allowed || allowed.has(s))
      .filter(s =>
        s.toLowerCase().includes(q) ||
        ASSETS[s].name.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        const usdA = balances[a]?.balanceUSD ?? 0
        const usdB = balances[b]?.balanceUSD ?? 0
        return usdB - usdA // mayor balance primero
      })
  }, [query, exclude, balances, allowedSymbols])

  return (
    // Backdrop
    <div
      onClick={onClose}
      style={{
        position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.7)',
        zIndex: 300, display: 'flex', alignItems: 'flex-end',
      }}
    >
      {/* Sheet */}
      <div
        onClick={e => e.stopPropagation()}
        className="slide-up"
        style={{
          width: '100%', background: T.bg2,
          borderRadius: '20px 20px 0 0',
          border: `1px solid ${T.brd}`,
          maxHeight: '75%', display: 'flex', flexDirection: 'column',
        }}
      >
        {/* Header */}
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          padding: '16px 20px 12px',
          borderBottom: `1px solid ${T.w04}`,
        }}>
          <span style={{ fontSize: fs.base, fontWeight: 700, color: T.w }}>{title}</span>
          <button onClick={onClose} style={{
            background: T.w08, border: 'none', borderRadius: '50%',
            width: 28, height: 28, display: 'flex', alignItems: 'center',
            justifyContent: 'center', cursor: 'pointer', color: T.w60, fontSize: 16,
          }}>×</button>
        </div>

        {/* Search */}
        <div style={{ padding: '10px 20px' }}>
          <div style={{ position: 'relative' }}>
            <svg
              width={14} height={14} viewBox="0 0 24 24" fill="none"
              stroke={T.w25} strokeWidth={2} strokeLinecap="round"
              style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }}
            >
              <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
            </svg>
            <input
              autoFocus
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Buscar activo..."
              style={{
                width: '100%', padding: '9px 12px 9px 34px',
                background: T.bg4, border: `1px solid ${T.brd}`,
                borderRadius: 10, fontSize: fs.sm, color: T.w,
                outline: 'none', boxSizing: 'border-box',
                fontFamily: 'inherit',
              }}
            />
          </div>
        </div>

        {/* Asset list */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '0 12px 16px' }}>
          {list.map(sym => {
            const asset   = ASSETS[sym]
            const bal     = balances[sym]
            const price   = prices[sym] ?? asset.priceUSD
            const balance = parseFloat(bal?.balance ?? '0')
            const isSelected = sym === selected

            return (
              <button
                key={sym}
                onClick={() => { onSelect(sym); onClose() }}
                style={{
                  width: '100%', display: 'flex', alignItems: 'center',
                  gap: 12, padding: '12px 10px', borderRadius: 12,
                  background: isSelected ? T.goldD : 'transparent',
                  border: `1px solid ${isSelected ? T.brd : 'transparent'}`,
                  cursor: 'pointer', textAlign: 'left',
                  marginBottom: 2,
                }}
              >
                <AssetIcon symbol={sym} size={38} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: fs.sm, fontWeight: 700, color: isSelected ? T.gold : T.w }}>
                      {sym}
                    </span>
                    <span style={{ fontSize: fs.sm, fontWeight: 600, color: T.w }}>
                      {balance > 0 ? fmtCrypto(String(balance), asset.decimals) : '0'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 2 }}>
                    <span style={{ fontSize: 10, color: T.w40 }}>{asset.name}</span>
                    <span style={{ fontSize: 10, color: T.w40 }}>
                      {bal?.balanceUSD ? `$${bal.balanceUSD.toFixed(2)}` : price ? `$${price.toFixed(2)}` : '—'}
                    </span>
                  </div>
                </div>
                {isSelected && (
                  <svg width={14} height={14} viewBox="0 0 24 24" fill="none"
                    stroke={T.gold} strokeWidth={2.5} strokeLinecap="round">
                    <path d="M20 6 9 17l-5-5"/>
                  </svg>
                )}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
