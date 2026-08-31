import { useState, useEffect, type ReactNode } from 'react'
import { useWalletStore } from '@/store/walletStore'
import { ScreenHeader, Button, InfoBox } from '@/components/ui/primitives'
import { T, fs, br } from '@/components/ui/tokens'
import {
  hasPin, setPin, verifyPin,
  isBiometricSupported, hasBiometricCredential,
  registerBiometric, clearBiometricCredential,
} from '@/services/securityService'
import toast from 'react-hot-toast'

interface Props { onBack: () => void }

type PinMode = null | 'change_verify_old' | 'change_new' | 'change_confirm'

type SettingRowProps = {
  label: string
  sub?: string
  right?: ReactNode
  onPress?: () => void
}

function SettingRow({ label, sub, right, onPress }: SettingRowProps) {
  return (
    <div
      onClick={onPress}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '14px 0', borderBottom: `1px solid ${T.w04}`,
        cursor: onPress ? 'pointer' : 'default',
      }}
    >
      <div>
        <p style={{ fontSize: fs.base, color: T.w, margin: 0 }}>{label}</p>
        {sub && <p style={{ fontSize: 10, color: T.w40, margin: '2px 0 0' }}>{sub}</p>}
      </div>
      {right ?? (onPress && (
        <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={T.w25} strokeWidth={2} strokeLinecap="round"><path d="M9 18l6-6-6-6"/></svg>
      ))}
    </div>
  )
}

export default function SecurityScreen({ onBack }: Props) {
  const user = useWalletStore(s => s.user)
  const userId = user?.id ?? null

  const [biometricSupported, setBiometricSupported] = useState(false)
  const [biometricEnabled, setBiometricEnabled] = useState(() => userId ? hasBiometricCredential(userId) : false)
  const [pinMode, setPinMode] = useState<PinMode>(null)
  const [pinInput, setPinInput] = useState('')
  const [newPin, setNewPin] = useState('')
  const [pinErr, setPinErr] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let active = true
    void isBiometricSupported().then((supported) => {
      if (active) setBiometricSupported(supported)
    })
    void Promise.resolve(userId ? hasBiometricCredential(userId) : false).then((enabled) => {
      if (active) setBiometricEnabled(enabled)
    })
    return () => { active = false }
  }, [userId])

  const handleToggleBiometric = async () => {
    if (!userId) {
      toast.error('No hay una identidad CTG One válida para configurar biometría.')
      return
    }

    if (biometricEnabled) {
      clearBiometricCredential(userId)
      setBiometricEnabled(false)
      toast('Biometría desactivada')
    } else {
      setLoading(true)
      const ok = await registerBiometric(userId, user?.displayName ?? 'Usuario CTG One')
      setLoading(false)
      if (ok) {
        setBiometricEnabled(true)
        toast.success('Biometría activada correctamente')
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
      if (pinInput.length < 4) { setPinErr('Mínimo 4 dígitos'); return }
      setNewPin(pinInput); setPinInput(''); setPinMode('change_confirm')
    } else if (pinMode === 'change_confirm') {
      if (pinInput !== newPin) { setPinErr('Los PINs no coinciden'); setPinInput(''); return }
      await setPin(pinInput)
      toast.success('PIN actualizado correctamente')
      setPinMode(null); setPinInput(''); setNewPin('')
    }
  }

  if (pinMode) {
    const titles: Record<NonNullable<PinMode>, string> = {
      change_verify_old: 'Ingresa tu PIN actual',
      change_new: 'Nuevo PIN (4–8 dígitos)',
      change_confirm: 'Confirma el nuevo PIN',
    }
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <ScreenHeader title="Cambiar PIN" onBack={() => { setPinMode(null); setPinInput(''); setPinErr('') }}/>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '0 32px' }}>
          <div style={{ width: 52, height: 52, borderRadius: '50%', background: T.goldD, border: `1px solid ${T.brdA}`, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20 }}>
            <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={T.gold} strokeWidth={1.5} strokeLinecap="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          </div>
          <p style={{ fontSize: 16, fontWeight: 600, color: T.w, margin: '0 0 6px', textAlign: 'center' }}>{titles[pinMode]}</p>
          {pinErr && <p style={{ fontSize: fs.xs, color: T.red, margin: '0 0 12px' }}>{pinErr}</p>}
          <input
            type="password"
            inputMode="numeric"
            value={pinInput}
            onChange={e => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 8))}
            placeholder="••••"
            autoFocus
            style={{
              width: '100%', padding: '16px', textAlign: 'center',
              background: T.bg3, border: `1px solid ${pinErr ? T.red : T.brd}`,
              borderRadius: br.md, fontSize: 28, letterSpacing: '0.3em',
              color: T.w, outline: 'none', fontFamily: 'inherit',
              marginBottom: 16,
            }}
          />
          <Button label="Continuar" onClick={handlePinSubmit} disabled={pinInput.length < 4}/>
        </div>
      </div>
    )
  }

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <ScreenHeader title="Seguridad" onBack={onBack}/>
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px' }}>
        <p style={{ fontSize: fs.xs, fontWeight: 700, color: T.w40, textTransform: 'uppercase', letterSpacing: '0.1em', margin: '0 0 8px' }}>Acceso Biométrico</p>
        <div style={{ background: T.bg3, borderRadius: 14, padding: '4px 16px', border: `1px solid ${T.brd}`, marginBottom: 16 }}>
          <SettingRow
            label="Huella / Face ID"
            sub={!userId
              ? 'Requiere una identidad CTG One válida'
              : biometricSupported
                ? (biometricEnabled ? 'Activado — toca para desactivar' : 'Disponible — toca para activar')
                : 'No disponible en este dispositivo/navegador'}
            right={
              <div style={{
                width: 44, height: 26, borderRadius: 13,
                background: biometricEnabled ? T.green : T.w15,
                position: 'relative', cursor: biometricSupported && userId ? 'pointer' : 'default',
                transition: 'background 0.2s',
              }}>
                <div style={{
                  position: 'absolute', top: 3, left: biometricEnabled ? 21 : 3,
                  width: 20, height: 20, borderRadius: '50%',
                  background: '#fff', transition: 'left 0.2s',
                }}/>
              </div>
            }
            onPress={biometricSupported && userId && !loading ? handleToggleBiometric : undefined}
          />
        </div>

        {!biometricSupported && (
          <InfoBox color={T.amber}>
            La biometría requiere HTTPS y un autenticador de plataforma (Android con huella, iPhone con Face ID, Windows Hello).
          </InfoBox>
        )}

        <p style={{ fontSize: fs.xs, fontWeight: 700, color: T.w40, textTransform: 'uppercase', letterSpacing: '0.1em', margin: '16px 0 8px' }}>PIN de acceso</p>
        <div style={{ background: T.bg3, borderRadius: 14, padding: '4px 16px', border: `1px solid ${T.brd}`, marginBottom: 16 }}>
          <SettingRow
            label="Cambiar PIN"
            sub={hasPin() ? 'PIN configurado · 4–8 dígitos' : 'Sin PIN configurado'}
            onPress={() => setPinMode(hasPin() ? 'change_verify_old' : 'change_new')}
          />
          <SettingRow
            label="Auto-bloqueo"
            sub="5 minutos de inactividad"
            right={<span style={{ fontSize: fs.xs, color: T.gold, fontWeight: 600 }}>5 min</span>}
          />
        </div>

        <div style={{ background: T.bg3, borderRadius: 14, padding: '12px 16px', border: `1px solid ${T.brd}`, marginBottom: 16 }}>
          <p style={{ fontSize: fs.xs, fontWeight: 700, color: T.w40, textTransform: 'uppercase', letterSpacing: '0.08em', margin: '0 0 8px' }}>Tecnología de seguridad</p>
          {[
            'Claves privadas fuera del almacenamiento local de la app',
            'PIN local hasheado con SHA-256 + salt único por dispositivo',
            'WebAuthn — biometría estándar W3C',
            'Wallet embebida administrada mediante Privy',
          ].map((item, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0' }}>
              <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={T.green} strokeWidth={2.5} strokeLinecap="round">
                <path d="M20 6 9 17l-5-5"/>
              </svg>
              <span style={{ fontSize: 10, color: T.w60 }}>{item}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
