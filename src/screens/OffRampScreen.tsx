import { AppHeader } from '@/components/ui/AppHeader'
import { BrandMark } from '@/components/ui/BrandMark'
import { WalletGlyph } from '@/components/ui/WalletGlyph'
import { BalanceWave } from '@/components/ui/BalanceCard'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import { resolveWalletCapabilityPolicy } from '@/services/walletCapabilityPolicy'

interface Props { onNavigate: (s: string) => void }

/**
 * Fail-closed bank withdrawal surface.
 *
 * Bank withdrawal is not a canonical CTG One capability yet. This screen is
 * intentionally informational and must never mutate local balances, fabricate
 * hashes, or create confirmed financial activity.
 */
export default function OffRampScreen({ onNavigate }: Props) {
  const overview = useCanonicalWalletOverview()
  const policy = resolveWalletCapabilityPolicy(overview.data)

  return (
    <main className="ctg-home" style={{ maxWidth: 640 }}>
      <AppHeader onNavigate={onNavigate} />
      <h1 className="ctg-title">Retirar a banco</h1>

      <div style={{ position: 'relative', height: 220, margin: '4px 0 12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }} aria-hidden="true">
        <BalanceWave />
        <svg width="190" height="170" viewBox="0 0 190 170" fill="none" style={{ position: 'relative' }} focusable="false">
          <path d="M20 62 95 14l75 48z" fill="#2c8f86" stroke="#62f1da" strokeOpacity=".7" strokeWidth="2" strokeLinejoin="round" />
          <rect x="34" y="72" width="22" height="58" rx="3" fill="#3aa89c" fillOpacity=".85" />
          <rect x="84" y="72" width="22" height="58" rx="3" fill="#3aa89c" fillOpacity=".85" />
          <rect x="134" y="72" width="22" height="58" rx="3" fill="#3aa89c" fillOpacity=".55" />
          <rect x="22" y="136" width="146" height="12" rx="3" fill="#2c8f86" />
          <rect x="8" y="150" width="174" height="14" rx="4" fill="#0f3a52" stroke="#62f1da" strokeOpacity=".3" />
        </svg>
        <BrandMark size={104} className="" />
      </div>

      <section style={{ textAlign: 'center', marginBottom: 18 }}>
        <h2 style={{ margin: '0 0 10px', fontSize: 'clamp(26px, 6vw, 32px)', letterSpacing: '-.02em' }}>Retiros no disponibles</h2>
        <p className="ctg-muted" style={{ fontSize: 18, lineHeight: 1.5 }}>
          Aún no puedes transferir dinero de CTG Wallet a tu cuenta bancaria.
        </p>
      </section>

      <p className="ctg-note">
        <WalletGlyph name="shield" size={30} />
        Tu saldo se mantiene intacto.
      </p>

      <button type="button" className="ctg-primary" style={{ marginTop: 20 }} onClick={() => onNavigate('home')}>
        Volver al inicio
      </button>
      <button type="button" className="ctg-link" style={{ display: 'block', margin: '12px auto 0', fontSize: 17 }}
        onClick={() => onNavigate('portfolio')}>
        Ver mi portafolio ›
      </button>

      <details className="ctg-address" style={{ marginTop: 18, textAlign: 'center' }}>
        <summary>Por qué no está disponible</summary>
        <p className="ctg-muted" style={{ marginTop: 8 }}>{policy.offrampCrypto.reason}</p>
        <p className="ctg-muted" style={{ marginTop: 8 }}>Esta pantalla nunca descuenta saldos ni crea transacciones simuladas.</p>
      </details>
    </main>
  )
}
