import { AppHeader } from '@/components/ui/AppHeader'
import { BalanceWave } from '@/components/ui/BalanceCard'
import { BrandMark } from '@/components/ui/BrandMark'
import { WalletGlyph, type WalletGlyphName } from '@/components/ui/WalletGlyph'
import { userInitials } from '@/utils'
import { LanguageSelector } from '@/components/LanguageSelector'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import { useWalletStore } from '@/store/walletStore'

interface Props { onNavigate: (s: string) => void }

const KYC_LABELS: Record<string, string> = {
  verified: 'Identidad verificada',
  pending: 'Verificación en revisión',
  rejected: 'Verificación rechazada',
  not_submitted: 'Identidad sin verificar',
}

export default function ProfileScreen({ onNavigate }: Props) {
  const user = useWalletStore(s => s.user)
  const lock = useWalletStore(s => s.lock)
  const canonical = useCanonicalWalletOverview()
  const data = canonical.data
  const kycStatus = data?.user.kycStatus
  const verified = kycStatus === 'verified'

  const settings: { label: string; sub: string; screen: string; icon: WalletGlyphName }[] = [
    { label:'Seguridad y PIN', sub:'Cuenta · MFA · PIN · Biometría', screen:'security', icon:'shield' },
    { label:'Alertas de precio', sub:'Notificaciones de mercado', screen:'alerts', icon:'bell' },
    { label:'Ecosistema CTG One', sub:'Staking · Rewards · Bookings', screen:'ecosystem', icon:'layers' },
    { label:'Cuentas bancarias', sub:'Configuración para futuras capacidades', screen:'fiataccounts', icon:'bank' },
    { label:'Notificaciones', sub:'Eventos y confirmaciones', screen:'notifications', icon:'bell' },
  ]

  return (
    <main className="ctg-home" style={{ maxWidth: 680 }}>
      <AppHeader onNavigate={onNavigate} />
      <h1 className="ctg-title">Mi perfil</h1>

      <section className="ctg-balance" aria-label="Identidad">
        <BalanceWave />
        <div className="ctg-balance-copy" style={{ display: 'flex', gap: 14, alignItems: 'center', maxWidth: '68%' }}>
          <span className="ctg-roundbtn ctg-avatar" style={{ width: 64, height: 64, fontSize: 24, flexShrink: 0, cursor: 'default', borderColor: '#9fe9e1' }} aria-hidden="true">
            {userInitials(user?.displayName)}
          </span>
          <div style={{ minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 21, fontWeight: 700, lineHeight: 1.2, overflowWrap: 'anywhere' }}>{user?.displayName ?? 'Usuario CTG'}</p>
            <p className="ctg-muted" style={{ margin: '4px 0 10px', fontSize: 17, overflowWrap: 'anywhere' }}>{user?.username ?? '@usuario'}</p>
            <span className="ctg-pill" style={verified ? { background: '#62f1da', color: '#03202b' } : undefined}>
              {verified && <WalletGlyph name="shield" size={16} />}
              {kycStatus ? (KYC_LABELS[kycStatus] ?? `Identidad: ${kycStatus}`) : 'Sincronizando'}
            </span>
          </div>
        </div>
        <BrandMark className="ctg-balance-mark" size={132} />
      </section>

      <h2 style={{ margin: '24px 0 12px', fontSize: 30, letterSpacing: '-.02em' }}>Mi cuenta</h2>
      <section className="ctg-panel" style={{ padding: '4px 16px' }}>
        {settings.map(item => (
          <button key={item.screen} type="button" className="ctg-settingrow" onClick={() => onNavigate(item.screen)}>
            <span className="ctg-settingrow-icon"><WalletGlyph name={item.icon} size={26} /></span>
            <span className="ctg-settingrow-text">
              <strong>{item.label}</strong>
              <span>{item.sub}</span>
            </span>
            <WalletGlyph name="chevron" size={22} />
          </button>
        ))}
      </section>

      <section className="ctg-panel" style={{ marginTop: 14 }}>
        <p className="ctg-eyebrow" style={{ textTransform: 'uppercase', letterSpacing: '.1em' }}>Idioma / Language</p>
        <LanguageSelector />
      </section>

      <button type="button" className="ctg-lockrow" onClick={lock}>
        <WalletGlyph name="lock" size={24} />
        Bloquear wallet
      </button>
      <p className="ctg-muted" style={{ textAlign: 'center', marginTop: 16, fontSize: 12 }}>CTG One Wallet · Canonical financial surface</p>
    </main>
  )
}
