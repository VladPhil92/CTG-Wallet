import { useState, type ReactNode } from 'react'
import { BrandMark } from './BrandMark'
import { WalletGlyph } from './WalletGlyph'

const WAVE_LINES = Array.from({ length: 16 }, (_, i) => {
  const y = 60 + i * 3.2
  return `M0 ${y + 30} C 90 ${y + 34}, 150 ${y - 8 - i}, 230 ${y + 8} S 340 ${y - 22 - i * 1.4}, 400 ${y - 30 - i * 2}`
})

/** Decorative flowing lines behind the balance. Pure presentation. */
export function BalanceWave() {
  return (
    <svg className="ctg-balance-wave" viewBox="0 0 400 140" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {WAVE_LINES.map((d, i) => <path key={i} d={d} fill="none" stroke="#62f1da" strokeWidth="0.7" strokeOpacity={0.18 + i * 0.03} />)}
    </svg>
  )
}

interface BalanceCardProps {
  label: string
  amount: string
  currency: string
  caption?: string
  showMark?: boolean
  /** Extra controls rendered next to the visibility toggle (e.g. a refresh button). */
  extra?: ReactNode
}

/**
 * Balance card used by Home and Portfolio. The eye only hides the number on
 * screen (local, not persisted); it never changes or stores any financial value.
 */
export function BalanceCard({ label, amount, currency, caption, showMark = true, extra }: BalanceCardProps) {
  const [hidden, setHidden] = useState(false)
  return (
    <section className="ctg-balance" aria-label="Saldo de cuenta">
      <BalanceWave />
      <div className="ctg-balance-copy">
        <p className="ctg-balance-label">
          {label}
          <button type="button" className="ctg-iconbtn" style={{ width: 32, height: 32 }}
            aria-pressed={hidden} aria-label={hidden ? 'Mostrar saldo' : 'Ocultar saldo'}
            onClick={() => setHidden(value => !value)}>
            <WalletGlyph name={hidden ? 'eyeOff' : 'eye'} size={20} />
          </button>
          {extra}
        </p>
        <p className="ctg-balance-value">
          {hidden ? '••••' : amount}<small>{currency}</small>
        </p>
        {caption && <p className="ctg-muted" style={{ fontSize: 16 }}>{caption}</p>}
      </div>
      {showMark && <BrandMark className="ctg-balance-mark" size={132} />}
    </section>
  )
}
