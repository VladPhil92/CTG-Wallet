/**
 * FiatAccountsScreen — Phase 4
 * Banking-style view of the wallet's value per fiat currency.
 * Inspired by Nequi/Daviplata UX — each currency is its own "account".
 */

import { useState } from 'react'
import { useWalletStore } from '@/store/walletStore'
import { ScreenHeader, SectionHeader } from '@/components/ui/primitives'
import { AssetIcon } from '@/components/ui/AssetIcon'
import { T, fs } from '@/components/ui/tokens'
import { ASSETS, FIAT_CURRENCIES } from '@/constants'
import { fmtCrypto } from '@/utils'
import type { FiatCurrency } from '@/types'

interface Props {
  onBack:      () => void
  onNavigate:  (s: string) => void
}

// ── CURRENCY META ──────────────────────────────────────────
const CUR_META: Record<FiatCurrency, { flag: string; color: string; bgGrad: string; symbol: string }> = {
  COP: { flag: '🇨🇴', color: '#F7B731', bgGrad: 'linear-gradient(135deg,#1c1500 0%,#2a1f00 100%)', symbol: '$' },
  USD: { flag: '🇺🇸', color: '#2ED573', bgGrad: 'linear-gradient(135deg,#001a0d 0%,#002a15 100%)', symbol: '$' },
  EUR: { flag: '🇪🇺', color: '#5352ED', bgGrad: 'linear-gradient(135deg,#08082a 0%,#12123a 100%)', symbol: '€' },
  MXN: { flag: '🇲🇽', color: '#FF6B6B', bgGrad: 'linear-gradient(135deg,#1a0500 0%,#2a0b00 100%)', symbol: '$' },
}

// Quick-action button
function ActionBtn({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5,
        background: 'none', border: 'none', cursor: 'pointer', padding: '4px 8px',
      }}
    >
      <div style={{ width: 44, height: 44, borderRadius: '50%', background: T.w04, border: `1px solid ${T.brd}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>
        {icon}
      </div>
      <span style={{ fontSize: fs.xs, color: T.w40, fontWeight: 600 }}>{label}</span>
    </button>
  )
}

export default function FiatAccountsScreen({ onBack, onNavigate }: Props) {
  const balances   = useWalletStore(s => s.balances)
  const fiatRates  = useWalletStore(s => s.fiatRates)
  const totalUSD   = useWalletStore(s => s.totalUSD())
  const currency   = useWalletStore(s => s.currency)
  const setCurrency = useWalletStore(s => s.setCurrency)

  const [expanded, setExpanded] = useState<FiatCurrency | null>(null)

  // Stablecoins
  const usdcBal   = parseFloat(balances['USDC']?.balance ?? '0')
  const usdtBal   = parseFloat(balances['USDT']?.balance ?? '0')
  const stableUSD = usdcBal + usdtBal

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <ScreenHeader title="Mis Cuentas" onBack={onBack} />

      <div style={{ flex: 1, overflowY: 'auto' }}>

        {/* ── Total header ── */}
        <div style={{ padding: '8px 20px 20px', textAlign: 'center' }}>
          <p style={{ fontSize: fs.xs, color: T.w40, textTransform: 'uppercase', letterSpacing: '0.12em', margin: '0 0 6px' }}>
            Portafolio total
          </p>
          <p style={{ fontSize: 38, fontWeight: 200, color: T.w, margin: '0 0 2px', letterSpacing: '-0.03em' }}>
            ${totalUSD.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <span style={{ fontSize: fs.xs, color: T.w40 }}>USD · actualizado ahora</span>
        </div>

        {/* ── Quick actions ── */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: 16, padding: '0 20px 20px', borderBottom: `1px solid ${T.brd}` }}>
          <ActionBtn icon="↑"  label="Enviar"   onClick={() => onNavigate('send')} />
          <ActionBtn icon="↓"  label="Recibir"  onClick={() => onNavigate('receive')} />
          <ActionBtn icon="📋" label="Extracto" onClick={() => onNavigate('history')} />
          <ActionBtn icon="💱" label="Swap"     onClick={() => onNavigate('swap')} />
        </div>

        {/* ── Currency cards ── */}
        <div style={{ padding: '16px 20px 0' }}>
          <SectionHeader title="Equivalente por divisa" />
          {(FIAT_CURRENCIES).map(cur => {
            const meta     = CUR_META[cur.code]
            const rate     = fiatRates[cur.code]?.rate ?? 1
            const amount   = totalUSD * rate
            const isActive = currency === cur.code
            const isExpand = expanded === cur.code

            return (
              <div key={cur.code} style={{ marginBottom: 10 }}>
                {/* Card */}
                <div
                  onClick={() => {
                    setCurrency(cur.code)
                    setExpanded(isExpand ? null : cur.code)
                  }}
                  style={{
                    padding: '16px',
                    background: isActive ? meta.bgGrad : T.bg3,
                    border: `1.5px solid ${isActive ? meta.color + '50' : T.brd}`,
                    borderRadius: isExpand ? '16px 16px 0 0' : 16,
                    cursor: 'pointer',
                    display: 'flex', alignItems: 'center', gap: 14,
                  }}
                >
                  {/* Flag */}
                  <div style={{ fontSize: 30, lineHeight: 1, flexShrink: 0 }}>{meta.flag}</div>

                  {/* Info */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: fs.sm, fontWeight: 700, color: T.w, margin: 0 }}>{cur.name}</p>
                    <p style={{ fontSize: fs.xs, color: T.w40, margin: '2px 0 0' }}>
                      1 USD = {rate.toLocaleString('es-CO')} {cur.code}
                    </p>
                  </div>

                  {/* Amount */}
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <p style={{ fontSize: 20, fontWeight: 600, color: isActive ? meta.color : T.w, margin: 0, letterSpacing: '-0.02em' }}>
                      {meta.symbol}{Math.round(amount).toLocaleString()}
                    </p>
                    <p style={{ fontSize: fs.xs, color: T.w40, margin: '2px 0 0' }}>{cur.code}</p>
                  </div>

                  {/* Chevron */}
                  <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={T.w25} strokeWidth={2} strokeLinecap="round"
                    style={{ flexShrink: 0, transform: isExpand ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}>
                    <path d="M6 9l6 6 6-6"/>
                  </svg>
                </div>

                {/* Expanded detail */}
                {isExpand && (
                  <div style={{
                    background: T.bg3, border: `1px solid ${meta.color}30`,
                    borderTop: 'none', borderRadius: '0 0 16px 16px',
                    padding: '14px 16px 10px',
                  }}>
                    <p style={{ fontSize: fs.xs, fontWeight: 700, color: T.w40, textTransform: 'uppercase', letterSpacing: '0.1em', margin: '0 0 10px' }}>
                      Composición en {cur.code}
                    </p>
                    {(['CTG','USDC','USDT','POL','WETH','WBTC','ETH','BNB','BTC'] as const).map(sym => {
                      const bal = parseFloat(balances[sym]?.balance ?? '0')
                      const usd = balances[sym]?.balanceUSD ?? 0
                      if (usd < 0.01) return null
                      const local = usd * rate
                      return (
                        <div key={sym} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: `1px solid ${T.w04}` }}>
                          <AssetIcon symbol={sym} size={24} />
                          <div style={{ flex: 1 }}>
                            <p style={{ fontSize: fs.sm, color: T.w, margin: 0 }}>{ASSETS[sym].name}</p>
                            <p style={{ fontSize: fs.xs, color: T.w40, margin: 0 }}>{fmtCrypto(bal, ASSETS[sym].decimals)} {sym}</p>
                          </div>
                          <p style={{ fontSize: fs.sm, fontWeight: 600, color: T.w, margin: 0 }}>
                            {meta.symbol}{Math.round(local).toLocaleString()}
                          </p>
                        </div>
                      )
                    })}
                    <p style={{ fontSize: fs.xs, color: T.w25, margin: '10px 0 0', textAlign: 'center' }}>
                      Tasa de cambio actualizada cada hora
                    </p>
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {/* ── Stablecoins as digital cash ── */}
        {stableUSD > 0.01 && (
          <div style={{ padding: '8px 20px 24px' }}>
            <SectionHeader title="Efectivo digital (stablecoins)" />
            <div style={{ background: T.bg3, borderRadius: 16, border: `1px solid ${T.brd}`, overflow: 'hidden' }}>
              {[
                { sym: 'USDC' as const, label: 'USD Coin', color: '#2775CA' },
                { sym: 'USDT' as const, label: 'Tether', color: '#26A17B' },
              ].map(({ sym, label, color }) => {
                const bal = parseFloat(balances[sym]?.balance ?? '0')
                const usd = balances[sym]?.balanceUSD ?? 0
                if (usd < 0.01) return null
                const rate = fiatRates[currency]?.rate ?? 1
                const local = usd * rate
                const meta = CUR_META[currency]
                return (
                  <div key={sym} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', borderBottom: `1px solid ${T.w04}` }}>
                    <AssetIcon symbol={sym} size={34} />
                    <div style={{ flex: 1 }}>
                      <p style={{ fontSize: fs.sm, fontWeight: 600, color: T.w, margin: 0 }}>{label}</p>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                        <div style={{ width: 6, height: 6, borderRadius: '50%', background: color }} />
                        <span style={{ fontSize: fs.xs, color: T.w40 }}>1:1 con el dólar · activo estable</span>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <p style={{ fontSize: fs.base, fontWeight: 600, color: T.w, margin: 0 }}>
                        {fmtCrypto(bal, 2)} {sym}
                      </p>
                      <p style={{ fontSize: fs.xs, color: T.w40, margin: '2px 0 0' }}>
                        {meta.symbol}{Math.round(local).toLocaleString()} {currency}
                      </p>
                    </div>
                  </div>
                )
              })}
              <div style={{ padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: fs.xs, fontWeight: 700, color: T.w40 }}>Total efectivo digital</span>
                <span style={{ fontSize: fs.base, fontWeight: 700, color: T.green }}>
                  ${stableUSD.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                </span>
              </div>
            </div>
          </div>
        )}

        {/* ── Info box ── */}
        <div style={{ margin: '0 20px 32px', padding: '12px 14px', background: `${T.blue}10`, borderRadius: 12, border: `1px solid ${T.blue}25` }}>
          <p style={{ fontSize: fs.xs, color: T.blue, margin: 0, lineHeight: 1.6 }}>
            ℹ Los valores en moneda local son aproximados y se calculan usando tasas de mercado. Los activos se mantienen en blockchain — no son depósitos bancarios regulados.
          </p>
        </div>
      </div>
    </div>
  )
}
