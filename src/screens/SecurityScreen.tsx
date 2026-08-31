import { useState, useEffect, type ReactNode } from 'react'
import { useWalletStore } from '@/store/walletStore'
import { ScreenHeader, Button, InfoBox } from '@/components/ui/primitives'
import { T, fs, br } from '@/components/ui/tokens'
import {
  hasPin, setPin, verifyPin,
  isBiometricSupported, hasBiometricCredential,
  registerBiometric, clearBiometricCredential,
} from '@/services/securityService'
import { useCanonicalAuth, type TotpEnrollment } from '@/providers/CanonicalAuthProvider'
import { PASSWORD_MIN_LENGTH, validateAccountPassword } from '@/security/passwordPolicy'
import { AuthTurnstile, isAuthTurnstileConfigured } from '@/security/AuthTurnstile'
import toast from 'react-hot-toast'

interface Props { onBack: () => void }

type PinMode = null | 'change_verify_old' | 'change_new' | 'change_confirm'
type AccountMode = null | 'change_password' | 'mfa_enroll' | 'mfa_disable'

type SettingRowProps = {
  label: string
  sub?: string
  right?: ReactNode
  onPress?: () => void
}

function SettingRow({ label, sub, right, onPress }: SettingRowProps) {
  return (
    <div onClick={onPress} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:16, padding:'14px 0', borderBottom:`1px solid ${T.w04}`, cursor:onPress ? 'pointer' : 'default' }}>
      <div style={{ minWidth:0 }}>
        <p style={{ fontSize:fs.base, color:T.w, margin:0 }}>{label}</p>
        {sub && <p style={{ fontSize:10, color:T.w40, margin:'2px 0 0', lineHeight:1.45 }}>{sub}</p>}
      </div>
      {right ?? (onPress && <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={T.w25} strokeWidth={2} strokeLinecap="round"><path d="M9 18l6-6-6-6"/></svg>)}
    </div>
  )
}

const accountInputStyle: React.CSSProperties = {
  width:'100%',
  boxSizing:'border-box',
  padding:'14px 16px',
  borderRadius:12,
  border:`1px solid ${T.brd}`,
  background:T.bg3,
  color:T.w,
  outline:'none',
  fontSize:14,
  marginBottom:14,
}

export default function SecurityScreen({ onBack }: Props) {
  const user = useWalletStore(s => s.user)
  const userId = user?.id ?? null
  const {
    accountSecurityLoading,
    currentAal,
    nextAal,
    mfaFactors,
    changePassword,
    enrollTotp,
    verifyTotpEnrollment,
    challengeMfa,
    unenrollTotp,
    signOutOtherSessions,
    refreshAccountSecurity,
  } = useCanonicalAuth()

  const verifiedTotp = mfaFactors.find((factor) => factor.status === 'verified') ?? null
  const [biometricSupported, setBiometricSupported] = useState(false)
  const [biometricEnabled, setBiometricEnabled] = useState(() => userId ? hasBiometricCredential(userId) : false)
  const [pinMode, setPinMode] = useState<PinMode>(null)
  const [pinInput, setPinInput] = useState('')
  const [newPin, setNewPin] = useState('')
  const [pinErr, setPinErr] = useState('')
  const [loading, setLoading] = useState(false)
  const [accountMode, setAccountMode] = useState<AccountMode>(null)
  const [accountError, setAccountError] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [mfaCode, setMfaCode] = useState('')
  const [totpEnrollment, setTotpEnrollment] = useState<TotpEnrollment | null>(null)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaResetKey, setCaptchaResetKey] = useState(0)

  useEffect(() => {
    let active = true
    void isBiometricSupported().then((supported) => { if (active) setBiometricSupported(supported) })
    void Promise.resolve(userId ? hasBiometricCredential(userId) : false).then((enabled) => { if (active) setBiometricEnabled(enabled) })
    void refreshAccountSecurity().catch(() => {})
    return () => { active = false }
  }, [refreshAccountSecurity, userId])

  const resetAccountForm = () => {
    setAccountMode(null)
    setAccountError('')
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')
    setMfaCode('')
    setTotpEnrollment(null)
    setCaptchaToken(null)
  }

  const handleToggleBiometric = async () => {
    if (!userId) {
      toast.error('No hay una identidad CTG One válida para configurar biometría.')
      return
    }
    if (biometricEnabled) {
      clearBiometricCredential(userId)
      setBiometricEnabled(false)
      toast('Biometría local desactivada')
    } else {
      setLoading(true)
      const ok = await registerBiometric(userId, user?.displayName ?? 'Usuario CTG One')
      setLoading(false)
      if (ok) {
        setBiometricEnabled(true)
        toast.success('Biometría local activada correctamente')
      } else {
        toast.error('No se pudo activar la biometría. Asegúrate de estar en HTTPS y tener un autenticador de plataforma.')
      }
    }
  }

  const handlePinSubmit = async () => {
    setPinErr('')
    if (pinMode === 'change_verify_old') {
      const valid = await verifyPin(pinInput)
      if (!valid) { setPinErr('PIN incorrecto'); setPinInput(''); return }
      setPinInput(''); setPinMode('change_new')
    } else if (pinMode === 'change_new') {
      if (pinInput.length !== 4) { setPinErr('El PIN debe tener exactamente 4 dígitos'); return }
      setNewPin(pinInput); setPinInput(''); setPinMode('change_confirm')
    } else if (pinMode === 'change_confirm') {
      if (pinInput !== newPin) { setPinErr('Los PIN no coinciden'); setPinInput(''); return }
      await setPin(pinInput)
      toast.success('PIN actualizado correctamente')
      setPinMode(null); setPinInput(''); setNewPin('')
    }
  }

  const handlePasswordChange = async () => {
    setAccountError('')
    const policy = validateAccountPassword(newPassword)
    if (!policy.valid) {
      setAccountError(policy.message ?? 'La nueva contraseña no cumple la política de seguridad.')
      return
    }
    if (newPassword !== confirmPassword) {
      setAccountError('Las contraseñas no coinciden.')
      return
    }
    if (isAuthTurnstileConfigured && !captchaToken) {
      setAccountError('Completa la verificación anti-abuso antes de cambiar la contraseña.')
      return
    }
    setLoading(true)
    try {
      await changePassword(currentPassword, newPassword, captchaToken ?? undefined)
      toast.success('Contraseña actualizada. Las demás sesiones fueron cerradas.')
      resetAccountForm()
    } catch {
      setCaptchaToken(null)
      setCaptchaResetKey((current) => current + 1)
      setAccountError('No fue posible cambiar la contraseña. Verifica la contraseña actual e inténtalo nuevamente.')
    } finally {
      setLoading(false)
    }
  }

  const startMfaEnrollment = async () => {
    setAccountError('')
    setLoading(true)
    try {
      const enrollment = await enrollTotp()
      setTotpEnrollment(enrollment)
      setAccountMode('mfa_enroll')
    } catch {
      toast.error('No fue posible iniciar la configuración del segundo factor.')
    } finally {
      setLoading(false)
    }
  }

  const cancelMfaEnrollment = async () => {
    if (totpEnrollment) {
      try { await unenrollTotp(totpEnrollment.factorId) } catch { /* best-effort cleanup of unverified factor */ }
    }
    resetAccountForm()
  }

  const handleMfaEnrollmentVerification = async () => {
    if (!totpEnrollment || mfaCode.length !== 6) return
    setAccountError('')
    setLoading(true)
    try {
      await verifyTotpEnrollment(totpEnrollment.factorId, mfaCode)
      toast.success('Verificación en dos pasos activada. La cuenta ahora exige AAL2.')
      resetAccountForm()
    } catch {
      setMfaCode('')
      setAccountError('Código inválido o vencido. Usa el código actual de tu aplicación autenticadora.')
    } finally {
      setLoading(false)
    }
  }

  const handleMfaDisable = async () => {
    if (!verifiedTotp || mfaCode.length !== 6) return
    setAccountError('')
    setLoading(true)
    try {
      await challengeMfa(verifiedTotp.id, mfaCode)
      await unenrollTotp(verifiedTotp.id)
      await signOutOtherSessions()
      toast.success('Segundo factor desactivado. Las demás sesiones fueron cerradas.')
      resetAccountForm()
    } catch {
      setMfaCode('')
      setAccountError('No fue posible desactivar el segundo factor. Verifica el código e inténtalo nuevamente.')
    } finally {
      setLoading(false)
    }
  }

  const handleSignOutOthers = async () => {
    setLoading(true)
    try {
      await signOutOtherSessions()
      toast.success('Las demás sesiones de CTG One fueron cerradas.')
    } catch {
      toast.error('No fue posible cerrar las demás sesiones en este momento.')
    } finally {
      setLoading(false)
    }
  }

  if (accountMode === 'change_password') {
    return (
      <div style={{ flex:1, display:'flex', flexDirection:'column' }}>
        <ScreenHeader title="Cambiar contraseña" onBack={resetAccountForm}/>
        <div style={{ flex:1, overflowY:'auto', padding:'28px 24px' }}>
          <p style={{ color:T.w40, fontSize:12, lineHeight:1.6, margin:'0 0 20px' }}>
            Confirma tu contraseña actual. Al cambiarla, CTG One revocará las demás sesiones activas.
          </p>
          <label style={{ color:T.w60, fontSize:12, marginBottom:7, display:'block' }}>Contraseña actual</label>
          <input type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} disabled={loading} style={accountInputStyle}/>
          <label style={{ color:T.w60, fontSize:12, marginBottom:7, display:'block' }}>Nueva contraseña</label>
          <input type="password" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} disabled={loading} style={accountInputStyle}/>
          <p style={{ color:T.w25, fontSize:10, lineHeight:1.5, margin:'-5px 0 14px' }}>
            Mínimo {PASSWORD_MIN_LENGTH} caracteres y al menos tres tipos entre mayúsculas, minúsculas, números y símbolos.
          </p>
          <label style={{ color:T.w60, fontSize:12, marginBottom:7, display:'block' }}>Confirmar nueva contraseña</label>
          <input type="password" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} disabled={loading} style={accountInputStyle}/>
          <AuthTurnstile action="ctg_wallet_password_change" onTokenChange={setCaptchaToken} resetKey={captchaResetKey} />
          {accountError && <p role="alert" style={{ color:T.red, fontSize:11, lineHeight:1.5, margin:'0 0 14px' }}>{accountError}</p>}
          <Button label={loading ? 'Actualizando...' : 'Actualizar contraseña'} onClick={handlePasswordChange} disabled={loading || !currentPassword || !newPassword || !confirmPassword || (isAuthTurnstileConfigured && !captchaToken)}/>
        </div>
      </div>
    )
  }

  if (accountMode === 'mfa_enroll' && totpEnrollment) {
    return (
      <div style={{ flex:1, display:'flex', flexDirection:'column' }}>
        <ScreenHeader title="Activar 2FA" onBack={() => { void cancelMfaEnrollment() }}/>
        <div style={{ flex:1, overflowY:'auto', padding:'22px 24px' }}>
          <p style={{ color:T.w40, fontSize:12, lineHeight:1.6, margin:'0 0 16px' }}>
            Escanea este código con una aplicación TOTP como Google Authenticator, Microsoft Authenticator, 1Password o Authy. El secreto sólo se muestra durante esta configuración.
          </p>
          <div style={{ background:'#fff', borderRadius:14, padding:12, width:196, height:196, margin:'0 auto 14px', display:'flex', alignItems:'center', justifyContent:'center' }}>
            <img src={totpEnrollment.qrCode} alt="Código QR para configurar TOTP" style={{ maxWidth:'100%', maxHeight:'100%' }}/>
          </div>
          <p style={{ color:T.w40, fontSize:10, textAlign:'center', margin:'0 0 6px' }}>Clave manual temporal</p>
          <p style={{ color:T.w, fontSize:11, textAlign:'center', overflowWrap:'anywhere', fontFamily:'monospace', padding:'9px 10px', background:T.bg3, border:`1px solid ${T.brd}`, borderRadius:10, margin:'0 0 18px' }}>{totpEnrollment.secret}</p>
          <label style={{ color:T.w60, fontSize:12, marginBottom:7, display:'block' }}>Código de 6 dígitos</label>
          <input type="text" inputMode="numeric" autoComplete="one-time-code" value={mfaCode} onChange={(event) => setMfaCode(event.target.value.replace(/\D/g, '').slice(0, 6))} disabled={loading} style={{ ...accountInputStyle, textAlign:'center', fontSize:22, letterSpacing:'0.3em' }}/>
          {accountError && <p role="alert" style={{ color:T.red, fontSize:11, lineHeight:1.5, margin:'0 0 14px' }}>{accountError}</p>}
          <Button label={loading ? 'Verificando...' : 'Verificar y activar 2FA'} onClick={handleMfaEnrollmentVerification} disabled={loading || mfaCode.length !== 6}/>
        </div>
      </div>
    )
  }

  if (accountMode === 'mfa_disable' && verifiedTotp) {
    return (
      <div style={{ flex:1, display:'flex', flexDirection:'column' }}>
        <ScreenHeader title="Desactivar 2FA" onBack={resetAccountForm}/>
        <div style={{ flex:1, padding:'28px 24px' }}>
          <InfoBox color={T.amber}>Desactivar el segundo factor reduce la protección contra robo de contraseña. Debes confirmar un código TOTP fresco para continuar.</InfoBox>
          <label style={{ color:T.w60, fontSize:12, margin:'20px 0 7px', display:'block' }}>Código de 6 dígitos</label>
          <input type="text" inputMode="numeric" autoComplete="one-time-code" value={mfaCode} onChange={(event) => setMfaCode(event.target.value.replace(/\D/g, '').slice(0, 6))} disabled={loading} style={{ ...accountInputStyle, textAlign:'center', fontSize:22, letterSpacing:'0.3em' }}/>
          {accountError && <p role="alert" style={{ color:T.red, fontSize:11, lineHeight:1.5, margin:'0 0 14px' }}>{accountError}</p>}
          <Button label={loading ? 'Verificando...' : 'Confirmar y desactivar 2FA'} onClick={handleMfaDisable} disabled={loading || mfaCode.length !== 6} variant="danger"/>
        </div>
      </div>
    )
  }

  if (pinMode) {
    const titles: Record<NonNullable<PinMode>, string> = {
      change_verify_old: 'Ingresa tu PIN actual',
      change_new: 'Nuevo PIN (4 dígitos)',
      change_confirm: 'Confirma el nuevo PIN',
    }
    return (
      <div style={{ flex:1, display:'flex', flexDirection:'column' }}>
        <ScreenHeader title="Cambiar PIN" onBack={() => { setPinMode(null); setPinInput(''); setPinErr('') }}/>
        <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'0 32px' }}>
          <div style={{ width:52, height:52, borderRadius:'50%', background:T.goldD, border:`1px solid ${T.brdA}`, display:'flex', alignItems:'center', justifyContent:'center', marginBottom:20 }}>
            <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={T.gold} strokeWidth={1.5} strokeLinecap="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          </div>
          <p style={{ fontSize:16, fontWeight:600, color:T.w, margin:'0 0 6px', textAlign:'center' }}>{titles[pinMode]}</p>
          {pinErr && <p style={{ fontSize:fs.xs, color:T.red, margin:'0 0 12px' }}>{pinErr}</p>}
          <input type="password" inputMode="numeric" value={pinInput} onChange={e => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="••••" autoFocus style={{ width:'100%', padding:'16px', textAlign:'center', background:T.bg3, border:`1px solid ${pinErr ? T.red : T.brd}`, borderRadius:br.md, fontSize:28, letterSpacing:'0.3em', color:T.w, outline:'none', fontFamily:'inherit', marginBottom:16 }}/>
          <Button label="Continuar" onClick={handlePinSubmit} disabled={pinInput.length !== 4}/>
        </div>
      </div>
    )
  }

  const aalLabel = accountSecurityLoading
    ? 'Verificando...'
    : currentAal === 'aal2'
      ? 'AAL2 · segundo factor verificado'
      : nextAal === 'aal2'
        ? 'AAL1 · requiere segundo factor'
        : 'AAL1 · contraseña'

  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column' }}>
      <ScreenHeader title="Seguridad" onBack={onBack}/>
      <div style={{ flex:1, overflowY:'auto', padding:'16px 20px' }}>
        <p style={{ fontSize:fs.xs, fontWeight:700, color:T.w40, textTransform:'uppercase', letterSpacing:'0.1em', margin:'0 0 8px' }}>Seguridad de cuenta</p>
        <div style={{ background:T.bg3, borderRadius:14, padding:'4px 16px', border:`1px solid ${T.brd}`, marginBottom:16 }}>
          <SettingRow label="Nivel de sesión" sub={aalLabel} right={<span style={{ fontSize:fs.xs, color:currentAal === 'aal2' ? T.green : T.gold, fontWeight:700 }}>{currentAal?.toUpperCase() ?? '—'}</span>}/>
          <SettingRow label="Verificación en dos pasos (TOTP)" sub={verifiedTotp ? 'Activa · requerida al iniciar una nueva sesión' : 'Inactiva · recomendable para proteger la cuenta'} onPress={loading ? undefined : verifiedTotp ? () => setAccountMode('mfa_disable') : () => { void startMfaEnrollment() }}/>
          <SettingRow label="Cambiar contraseña" sub={`Requiere la contraseña actual · mínimo ${PASSWORD_MIN_LENGTH} caracteres · 3 clases`} onPress={loading ? undefined : () => setAccountMode('change_password')}/>
          <SettingRow label="Cerrar otras sesiones" sub="Revoca sesiones activas en otros navegadores y dispositivos" onPress={loading ? undefined : () => { void handleSignOutOthers() }}/>
        </div>
        <InfoBox color={verifiedTotp ? T.green : T.amber}>
          {verifiedTotp
            ? 'Tu cuenta tiene un segundo factor TOTP. CTG Wallet exige una sesión AAL2 antes de montar la wallet o sincronizar Privy.'
            : 'Activa la verificación en dos pasos para que una contraseña robada no sea suficiente para abrir CTG Wallet.'}
        </InfoBox>

        <p style={{ fontSize:fs.xs, fontWeight:700, color:T.w40, textTransform:'uppercase', letterSpacing:'0.1em', margin:'16px 0 8px' }}>Biometría local</p>
        <div style={{ background:T.bg3, borderRadius:14, padding:'4px 16px', border:`1px solid ${T.brd}`, marginBottom:16 }}>
          <SettingRow label="Huella / Face ID" sub={!userId ? 'Requiere una identidad CTG One válida' : biometricSupported ? (biometricEnabled ? 'Activado para desbloqueo local · no reemplaza 2FA de cuenta' : 'Disponible para desbloqueo local') : 'No disponible en este dispositivo/navegador'} right={<div style={{ width:44, height:26, borderRadius:13, background:biometricEnabled ? T.green : T.w15, position:'relative', cursor:biometricSupported && userId ? 'pointer' : 'default', transition:'background 0.2s' }}><div style={{ position:'absolute', top:3, left:biometricEnabled ? 21 : 3, width:20, height:20, borderRadius:'50%', background:'#fff', transition:'left 0.2s' }}/></div>} onPress={biometricSupported && userId && !loading ? handleToggleBiometric : undefined}/>
        </div>
        {!biometricSupported && <InfoBox color={T.amber}>La biometría local requiere HTTPS y un autenticador de plataforma (Android con huella, iPhone con Face ID, Windows Hello).</InfoBox>}

        <p style={{ fontSize:fs.xs, fontWeight:700, color:T.w40, textTransform:'uppercase', letterSpacing:'0.1em', margin:'16px 0 8px' }}>PIN de acceso</p>
        <div style={{ background:T.bg3, borderRadius:14, padding:'4px 16px', border:`1px solid ${T.brd}`, marginBottom:16 }}>
          <SettingRow label="Cambiar PIN" sub={hasPin() ? 'PIN local configurado · 4 dígitos exactos' : 'Sin PIN configurado'} onPress={() => setPinMode(hasPin() ? 'change_verify_old' : 'change_new')}/>
          <SettingRow label="Auto-bloqueo" sub="5 minutos de inactividad" right={<span style={{ fontSize:fs.xs, color:T.gold, fontWeight:600 }}>5 min</span>}/>
        </div>

        <div style={{ background:T.bg3, borderRadius:14, padding:'12px 16px', border:`1px solid ${T.brd}`, marginBottom:16 }}>
          <p style={{ fontSize:fs.xs, fontWeight:700, color:T.w40, textTransform:'uppercase', letterSpacing:'0.08em', margin:'0 0 8px' }}>Tecnología de seguridad</p>
          {[
            'Contraseña y recuperación administradas por la identidad canónica de Supabase',
            'Turnstile disponible para login, recuperación y reautenticación cuando el Auth server lo exige',
            'TOTP MFA con elevación de sesión a AAL2 antes de acceder a la wallet',
            'Claves privadas fuera del almacenamiento local de la app',
            'PIN local derivado con PBKDF2-SHA256 + salt único por dispositivo',
            'WebAuthn reservado al desbloqueo biométrico local',
            'Wallet embebida y firma criptográfica administradas mediante Privy',
          ].map((item, i) => <div key={i} style={{ display:'flex', alignItems:'center', gap:8, padding:'5px 0' }}><svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={T.green} strokeWidth={2.5} strokeLinecap="round"><path d="M20 6 9 17l-5-5"/></svg><span style={{ fontSize:10, color:T.w60 }}>{item}</span></div>)}
        </div>
      </div>
    </div>
  )
}
