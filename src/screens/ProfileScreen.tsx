import { useEffect, useRef, useState } from 'react'
import { AppHeader } from '@/components/ui/AppHeader'
import { BalanceWave } from '@/components/ui/BalanceCard'
import { BrandMark } from '@/components/ui/BrandMark'
import toast from 'react-hot-toast'
import { WalletGlyph, type WalletGlyphName } from '@/components/ui/WalletGlyph'
import { userInitials } from '@/utils'
import { LanguageSelector } from '@/components/LanguageSelector'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import { useWalletStore } from '@/store/walletStore'

interface Props {
  onNavigate: (s: string) => void
  /** Ends the CTG One session. Omitted where there is no session to end. */
  onSignOut?: () => Promise<void>
}

const KYC_LABELS: Record<string, string> = {
  verified: 'Identidad verificada',
  pending: 'Verificación en revisión',
  rejected: 'Verificación rechazada',
  not_submitted: 'Identidad sin verificar',
}

export default function ProfileScreen({ onNavigate, onSignOut }: Props) {
  const [confirmingSignOut, setConfirmingSignOut] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (confirmingSignOut) cancelRef.current?.focus()
  }, [confirmingSignOut])

  const confirmSignOut = async () => {
    if (!onSignOut || signingOut) return
    setSigningOut(true)
    try {
      await onSignOut()
    } catch {
      toast.error('No se pudo cerrar la sesión. Tu sesión sigue activa; inténtalo de nuevo.')
      setSigningOut(false)
      setConfirmingSignOut(false)
    }
  }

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
      {onSignOut && !confirmingSignOut && (
        <button type="button" className="ctg-lockrow ctg-signoutrow" onClick={() => setConfirmingSignOut(true)}>
          <WalletGlyph name="logout" size={24} />
          Cerrar sesión
        </button>
      )}
      {onSignOut && confirmingSignOut && (
        <section className="ctg-panel ctg-signout" role="alertdialog" aria-labelledby="signout-title" aria-describedby="signout-desc">
          <h2 id="signout-title" className="ctg-signout-title">¿Cerrar sesión?</h2>
          <p id="signout-desc" className="ctg-signout-text">
            Se cerrará tu sesión de CTG One en todos tus dispositivos. Este dispositivo olvidará tu PIN y tu biometría;
            los volverás a configurar al iniciar sesión. Tus fondos no se mueven.
          </p>
          <div className="ctg-signout-actions">
            <button type="button" ref={cancelRef} className="ctg-signout-cancel" onClick={() => setConfirmingSignOut(false)} disabled={signingOut}>
              Cancelar
            </button>
            <button type="button" className="ctg-signout-confirm" onClick={confirmSignOut} disabled={signingOut}>
              {signingOut ? 'Cerrando…' : 'Sí, cerrar sesión'}
            </button>
          </div>
        </section>
      )}
      <p className="ctg-muted" style={{ textAlign: 'center', marginTop: 16, fontSize: 12 }}>CTG One Wallet · Canonical financial surface</p>
    </main>
  )
}
