import { useState, type FormEvent, type ReactNode } from 'react'
import { T } from '@/components/ui/tokens'
import { PASSWORD_MIN_LENGTH, validateAccountPassword } from '@/security/passwordPolicy'
import { useCanonicalAuth } from './CanonicalAuthProvider'

interface Props {
  children: ReactNode
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '14px 16px',
  borderRadius: 12,
  border: `1px solid ${T.brd}`,
  background: T.bg3,
  color: T.w,
  outline: 'none',
  fontSize: 14,
}

const actionStyle: React.CSSProperties = {
  width: '100%',
  minHeight: 48,
  border: 0,
  borderRadius: 12,
  background: T.gold,
  color: '#050505',
  fontWeight: 700,
  fontSize: 13,
  cursor: 'pointer',
}

function SecurityLoading() {
  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:14, padding:28 }}>
      <span className="spin" style={{ width:30, height:30, border:`2px solid ${T.gold}30`, borderTopColor:T.gold, borderRadius:'50%', display:'inline-block' }}/>
      <p style={{ color:T.w40, fontSize:12, margin:0 }}>Verificando seguridad de la cuenta...</p>
    </div>
  )
}

function SecurityFailure({ onRetry }: { onRetry: () => Promise<void> }) {
  const [retrying, setRetrying] = useState(false)
  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:28 }}>
      <div style={{ width:56, height:56, borderRadius:'50%', background:`${T.red}15`, border:`1px solid ${T.red}55`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:24, marginBottom:18 }}>🛡️</div>
      <h1 style={{ color:T.w, fontSize:18, textAlign:'center', margin:'0 0 8px' }}>Acceso protegido</h1>
      <p style={{ color:T.w40, fontSize:12, lineHeight:1.6, textAlign:'center', margin:'0 0 22px' }}>
        No fue posible verificar el nivel de seguridad de esta sesión. CTG Wallet no habilitará la cuenta hasta completar esa validación.
      </p>
      <button
        type="button"
        disabled={retrying}
        onClick={async () => {
          setRetrying(true)
          try { await onRetry() } finally { setRetrying(false) }
        }}
        style={{ ...actionStyle, opacity:retrying ? 0.55 : 1 }}
      >
        {retrying ? 'Verificando...' : 'Reintentar verificación'}
      </button>
    </div>
  )
}

function PasswordRecoveryGate() {
  const { completePasswordRecovery } = useCanonicalAuth()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return
    setError(null)

    const policy = validateAccountPassword(password)
    if (!policy.valid) {
      setError(policy.message)
      return
    }
    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.')
      return
    }

    setSubmitting(true)
    try {
      await completePasswordRecovery(password)
    } catch {
      setError('No fue posible actualizar la contraseña. Solicita un nuevo enlace de recuperación e inténtalo nuevamente.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={submit} style={{ flex:1, display:'flex', flexDirection:'column', justifyContent:'center', padding:28 }}>
      <div style={{ width:56, height:56, borderRadius:'50%', background:T.goldD, border:`1px solid ${T.brdA}`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:24, margin:'0 auto 18px' }}>🔑</div>
      <h1 style={{ color:T.w, fontSize:18, textAlign:'center', margin:'0 0 8px' }}>Crear nueva contraseña</h1>
      <p style={{ color:T.w40, fontSize:12, lineHeight:1.6, textAlign:'center', margin:'0 0 12px' }}>
        El enlace de recuperación sólo autoriza este cambio. La wallet, Privy y las operaciones financieras permanecen bloqueadas hasta finalizar y volver a iniciar sesión.
      </p>
      <p style={{ color:T.w25, fontSize:10, lineHeight:1.5, textAlign:'center', margin:'0 0 22px' }}>
        Usa al menos {PASSWORD_MIN_LENGTH} caracteres y combina por lo menos tres tipos entre mayúsculas, minúsculas, números y símbolos.
      </p>
      <label htmlFor="ctg-recovery-password" style={{ color:T.w60, fontSize:12, marginBottom:7 }}>Nueva contraseña</label>
      <input
        id="ctg-recovery-password"
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        disabled={submitting}
        required
        minLength={PASSWORD_MIN_LENGTH}
        style={{ ...inputStyle, marginBottom:14 }}
      />
      <label htmlFor="ctg-recovery-password-confirm" style={{ color:T.w60, fontSize:12, marginBottom:7 }}>Confirmar contraseña</label>
      <input
        id="ctg-recovery-password-confirm"
        type="password"
        autoComplete="new-password"
        value={confirmPassword}
        onChange={(event) => setConfirmPassword(event.target.value)}
        disabled={submitting}
        required
        minLength={PASSWORD_MIN_LENGTH}
        style={{ ...inputStyle, marginBottom:14 }}
      />
      {error && <p role="alert" style={{ color:T.red, fontSize:11, lineHeight:1.5, margin:'0 0 14px' }}>{error}</p>}
      <button type="submit" disabled={submitting} style={{ ...actionStyle, opacity:submitting ? 0.55 : 1 }}>
        {submitting ? 'Actualizando...' : 'Actualizar contraseña y cerrar sesiones'}
      </button>
      <p style={{ color:T.w25, fontSize:10, textAlign:'center', lineHeight:1.5, margin:'18px 0 0' }}>
        CTG One no mostrará ni enviará tu contraseña anterior.
      </p>
    </form>
  )
}

function MfaChallengeGate({ factorId }: { factorId: string }) {
  const { challengeMfa } = useCanonicalAuth()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting || code.length !== 6) return
    setError(null)
    setSubmitting(true)
    try {
      await challengeMfa(factorId, code)
      setCode('')
    } catch {
      setCode('')
      setError('Código inválido o vencido. Genera un nuevo código en tu aplicación autenticadora.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={submit} style={{ flex:1, display:'flex', flexDirection:'column', justifyContent:'center', padding:28 }}>
      <div style={{ width:56, height:56, borderRadius:'50%', background:T.goldD, border:`1px solid ${T.brdA}`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:24, margin:'0 auto 18px' }}>🛡️</div>
      <h1 style={{ color:T.w, fontSize:18, textAlign:'center', margin:'0 0 8px' }}>Verificación en dos pasos</h1>
      <p style={{ color:T.w40, fontSize:12, lineHeight:1.6, textAlign:'center', margin:'0 0 22px' }}>
        Esta cuenta requiere un segundo factor. Ingresa el código de 6 dígitos de tu aplicación autenticadora para elevar la sesión a AAL2.
      </p>
      <label htmlFor="ctg-mfa-code" style={{ color:T.w60, fontSize:12, marginBottom:7 }}>Código de autenticación</label>
      <input
        id="ctg-mfa-code"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        value={code}
        onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
        disabled={submitting}
        required
        autoFocus
        style={{ ...inputStyle, textAlign:'center', letterSpacing:'0.3em', fontSize:22, marginBottom:14 }}
      />
      {error && <p role="alert" style={{ color:T.red, fontSize:11, lineHeight:1.5, margin:'0 0 14px' }}>{error}</p>}
      <button type="submit" disabled={submitting || code.length !== 6} style={{ ...actionStyle, opacity:submitting || code.length !== 6 ? 0.55 : 1 }}>
        {submitting ? 'Verificando...' : 'Verificar y continuar'}
      </button>
    </form>
  )
}

export function AccountSecurityBoundary({ children }: Props) {
  const {
    isAuthenticated,
    isPasswordRecovery,
    accountSecurityLoading,
    accountSecurityError,
    currentAal,
    nextAal,
    mfaFactors,
    refreshAccountSecurity,
  } = useCanonicalAuth()

  if (isPasswordRecovery) return <PasswordRecoveryGate />
  if (!isAuthenticated) return <>{children}</>

  // Supabase refreshes access tokens in the background. Re-checking AAL/factors
  // must not unmount the entire wallet after a security snapshot has already
  // been verified, because WalletApp owns the current navigation surface. The
  // first security check remains blocking/fail-closed; later successful token
  // maintenance is non-disruptive and preserves the mounted application.
  const hasVerifiedSecuritySnapshot = currentAal !== null || nextAal !== null || mfaFactors.length > 0
  if (accountSecurityLoading && !hasVerifiedSecuritySnapshot) return <SecurityLoading />
  if (accountSecurityError) return <SecurityFailure onRetry={refreshAccountSecurity} />

  if (nextAal === 'aal2' && currentAal !== 'aal2') {
    const verifiedTotp = mfaFactors.find((factor) => factor.status === 'verified')
    if (!verifiedTotp) return <SecurityFailure onRetry={refreshAccountSecurity} />
    return <MfaChallengeGate factorId={verifiedTotp.id} />
  }

  return <>{children}</>
}
