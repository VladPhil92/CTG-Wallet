/**
 * Welcome / canonical sign-in surface.
 *
 * CTG One Supabase email+password is the primary identity flow. Privy no longer
 * owns login; it is synchronized from the canonical JWT after authentication.
 */

import React, { useState } from 'react'
import { T, fs } from '@/components/ui/tokens'
import { Button } from '@/components/ui/primitives'
import { useAuth } from '@/services/authService'

interface Props {
  onComplete: () => void
}

interface WelcomeViewProps {
  onGetStarted: () => void
  isLoading?: boolean
}

export function WelcomeView({ onGetStarted, isLoading = false }: WelcomeViewProps) {
  return (
    <div style={{
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      padding: '40px 24px',
      background: `linear-gradient(180deg, ${T.bg} 0%, ${T.bg1} 100%)`,
    }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <img src="/logo-ctg.png" alt="CTG One" style={{ width: 120, height: 120, objectFit: 'contain', marginBottom: 24, filter: `drop-shadow(0 0 24px ${T.gold}60)` }} />
        <h1 style={{ fontSize: 28, fontWeight: 700, color: T.w, margin: '0 0 8px', textAlign: 'center' }}>CTG Wallet</h1>
        <p style={{ fontSize: fs.base, color: T.w40, margin: '0 0 32px', textAlign: 'center', maxWidth: 280, lineHeight: 1.5 }}>
          Tu billetera del ecosistema CTG One
        </p>
        <div style={{ width: '100%', maxWidth: 300 }}>
          {[
            { icon: '🔐', text: 'Una sola identidad CTG One' },
            { icon: '💳', text: 'Saldo COP y recargas canónicas' },
            { icon: '🔗', text: 'Wallet Privy vinculada para firma' },
            { icon: '🪙', text: 'Activos Polygon desde fuente canónica' },
          ].map((feature, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: i < 3 ? `1px solid ${T.w04}` : 'none' }}>
              <span style={{ fontSize: 20 }}>{feature.icon}</span>
              <span style={{ fontSize: fs.sm, color: T.w60 }}>{feature.text}</span>
            </div>
          ))}
        </div>
      </div>
      <div style={{ paddingTop: 20 }}>
        <Button label={isLoading ? 'Cargando...' : 'Iniciar sesión'} onClick={onGetStarted} disabled={isLoading} style={{ marginBottom: 12 }} />
        <p style={{ fontSize: fs.xs, color: T.w25, textAlign: 'center', margin: '16px 0 0', lineHeight: 1.5 }}>
          Usa la misma cuenta de <a href="https://ctgone.com/iniciar-sesion" style={{ color: T.gold, textDecoration: 'none' }}>ctgone.com</a>.
        </p>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 16, flexWrap: 'wrap', marginTop: 12, fontSize: fs.xs }}>
          <a href="https://ctgone.com/terms" style={{ color: T.w40, textDecoration: 'none' }}>Términos de Servicio</a>
          <a href="https://ctgone.com/privacy" style={{ color: T.w40, textDecoration: 'none' }}>Política de Privacidad</a>
        </div>
      </div>
    </div>
  )
}

function CanonicalLoginForm({ onBack }: { onBack: () => void }) {
  const { signInWithPassword, isLoading } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (submitting) return
    setError(null)
    setSubmitting(true)
    try {
      await signInWithPassword(email, password)
    } catch {
      setError('No fue posible iniciar sesión. Verifica tus credenciales de CTG One.')
    } finally {
      setSubmitting(false)
    }
  }

  const inputStyle: React.CSSProperties = {
    width: '100%',
    boxSizing: 'border-box',
    borderRadius: 12,
    border: `1px solid ${T.brd}`,
    background: T.bg2,
    color: T.w,
    padding: '13px 14px',
    outline: 'none',
    fontSize: 14,
  }

  return (
    <form onSubmit={submit} style={{ flex: 1, padding: '48px 24px 28px', display: 'flex', flexDirection: 'column', background: T.bg }}>
      <button type="button" onClick={onBack} style={{ alignSelf: 'flex-start', color: T.w40, background: 'transparent', border: 0, padding: '0 0 24px', cursor: 'pointer' }}>← Volver</button>
      <img src="/logo-ctg.png" alt="CTG One" style={{ width: 64, height: 64, objectFit: 'contain', marginBottom: 18 }} />
      <h1 style={{ color: T.w, fontSize: 24, margin: '0 0 6px' }}>Iniciar sesión</h1>
      <p style={{ color: T.w40, fontSize: 13, margin: '0 0 28px', lineHeight: 1.5 }}>Accede con tu cuenta canónica de CTG One.</p>

      <label style={{ color: T.w60, fontSize: 12, marginBottom: 7 }}>Correo electrónico</label>
      <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" required style={{ ...inputStyle, marginBottom: 16 }} />
      <label style={{ color: T.w60, fontSize: 12, marginBottom: 7 }}>Contraseña</label>
      <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" autoComplete="current-password" required style={{ ...inputStyle, marginBottom: 14 }} />

      {error && <p role="alert" style={{ color: T.red, fontSize: 12, lineHeight: 1.5, margin: '0 0 14px' }}>{error}</p>}
      <Button label={(submitting || isLoading) ? 'Validando...' : 'Entrar a CTG Wallet'} onClick={() => {}} disabled={submitting || isLoading} />

      <p style={{ color: T.w25, fontSize: 11, lineHeight: 1.5, textAlign: 'center', marginTop: 22 }}>
        La identidad se valida con CTG One. Privy se utiliza únicamente para la wallet y la firma criptográfica.
      </p>
    </form>
  )
}

export default function WelcomeScreen({ onComplete: _onComplete }: Props) {
  const { isLoading } = useAuth()
  const [showLogin, setShowLogin] = useState(false)

  if (showLogin) return <CanonicalLoginForm onBack={() => setShowLogin(false)} />
  return <WelcomeView onGetStarted={() => setShowLogin(true)} isLoading={isLoading} />
}
