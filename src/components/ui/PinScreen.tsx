import React, { useState, useCallback, useEffect } from 'react'
import { T, br } from './tokens'
import { Spinner } from './primitives'

interface PinScreenProps {
  title:     string
  subtitle?: string
  onConfirm: (pin: string) => Promise<boolean>
  onCancel?: () => void
  onForgotPin?: () => void
  overlay?:  boolean   // render as absolute overlay vs full screen
}

export const PinScreen: React.FC<PinScreenProps> = ({
  title, subtitle, onConfirm, onCancel, onForgotPin, overlay = true,
}) => {
  const [pin,     setPin]     = useState<string[]>([])
  const [error,   setError]   = useState(false)
  const [loading, setLoading] = useState(false)
  const [attempts,setAttempts]= useState(0)
  const [lockedUntil, setLockedUntil] = useState<number | null>(null)

  const MAX_ATTEMPTS = 5
  const LOCKOUT_MS = 5 * 60 * 1000

  useEffect(() => {
    if (lockedUntil === null) return
    const remaining = Math.max(0, lockedUntil - Date.now())
    const timer = window.setTimeout(() => {
      setAttempts(0)
      setLockedUntil(null)
      setPin([])
      setError(false)
    }, remaining)
    return () => window.clearTimeout(timer)
  }, [lockedUntil])

  const press = useCallback(async (key: string) => {
    if (loading || lockedUntil !== null) return
    if (key === 'del') { setPin(p => p.slice(0, -1)); return }

    const next = [...pin, key]
    setPin(next)

    if (next.length === 4) {
      setLoading(true)
      let valid = false
      try {
        valid = await onConfirm(next.join(''))
      } finally {
        setLoading(false)
      }

      if (!valid) {
        const failedAttempts = attempts + 1
        setError(true)
        setAttempts(failedAttempts)
        if (failedAttempts >= MAX_ATTEMPTS) {
          setLockedUntil(Date.now() + LOCKOUT_MS)
        }
        await new Promise(r => setTimeout(r, 600))
        setPin([])
        setError(false)
      }
      // if valid, parent handles navigation
    }
  }, [pin, loading, attempts, lockedUntil, onConfirm])

  const wrapperStyle: React.CSSProperties = overlay
    ? { position:'absolute', inset:0, background:'rgba(4,4,4,0.97)', backdropFilter:'blur(20px)', zIndex:200, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:28 }
    : { flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:28 }

  const locked = lockedUntil !== null

  return (
    <div style={wrapperStyle}>
      {/* Icon */}
      <div style={{ width:56, height:56, borderRadius:'50%', background:T.goldD, border:`1px solid ${T.brdA}`, display:'flex', alignItems:'center', justifyContent:'center', marginBottom:18 }}>
        <svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke={T.gold} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="11" width="18" height="11" rx="2"/>
          <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
        </svg>
      </div>

      <p style={{ fontSize:17, fontWeight:600, color:T.w, margin:'0 0 4px', textAlign:'center' }}>
        {locked ? 'Wallet temporalmente bloqueada' : title}
      </p>
      <p style={{ fontSize:11, color:T.w40, margin:'0 0 24px', textAlign:'center', lineHeight:1.5, maxWidth:280 }}>
        {locked
          ? 'Demasiados intentos fallidos. El acceso con PIN se habilitará nuevamente en 5 minutos, o puedes restablecerlo verificando tu cuenta CTG One.'
          : subtitle ?? 'Ingresa tu PIN de 4 dígitos'}
      </p>

      {/* Dots */}
      <div className={error ? 'shake' : ''} style={{ display:'flex', gap:14, marginBottom:28 }}>
        {[0,1,2,3].map(i => (
          <div key={i} style={{
            width:13, height:13, borderRadius:'50%',
            border: `2px solid ${error ? T.red : T.gold}`,
            background: pin.length > i ? (error ? T.red : T.gold) : 'transparent',
            transition: 'all 0.15s',
          }}/>
        ))}
      </div>

      {loading && <Spinner size={20} style={{ marginBottom:12 } as React.CSSProperties}/>}

      {/* Keypad */}
      {!locked && !loading && (
        <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:9, width:'100%' }}>
          {[1,2,3,4,5,6,7,8,9,'',0,'del'].map((k, i) => (
            <button
              key={i}
              onClick={() => k !== '' && press(String(k))}
              style={{
                height:54, borderRadius:br.md,
                border: `1px solid ${T.brd}`,
                fontSize: k === 'del' ? 16 : 20,
                fontWeight: 400,
                cursor: k === '' ? 'default' : 'pointer',
                background: k === '' ? 'transparent' : T.bg3,
                color: error ? T.red : T.w,
                visibility: k === '' ? 'hidden' : 'visible',
                display:'flex', alignItems:'center', justifyContent:'center',
                fontFamily:'inherit',
                transition: 'background 0.1s',
              }}
            >
              {k === 'del' ? '⌫' : k}
            </button>
          ))}
        </div>
      )}

      {attempts > 0 && !locked && (
        <p style={{ fontSize:10, color:T.red, marginTop:12, textAlign:'center' }}>
          {MAX_ATTEMPTS - attempts} intentos restantes
        </p>
      )}

      {onForgotPin && (
        <button
          onClick={onForgotPin}
          disabled={loading}
          style={{ marginTop:18, background:'none', border:'none', color:T.gold, fontSize:12, cursor:loading ? 'default' : 'pointer', fontWeight:600 }}
        >
          ¿Olvidaste tu PIN?
        </button>
      )}

      {onCancel && (
        <button onClick={onCancel} style={{ marginTop:onForgotPin ? 10 : 18, background:'none', border:'none', color:T.w40, fontSize:12, cursor:'pointer' }}>
          Cancelar
        </button>
      )}

      <p style={{ fontSize:9, color:T.w15, marginTop:10 }}>
        {process.env.NODE_ENV === 'development' ? 'Demo PIN: 1234' : 'CTG One Wallet · Polygon Network'}
      </p>
    </div>
  )
}

// ── TRANSACTION CONFIRM MODAL ──────────────────────────────
interface ConfirmTxModalProps {
  title:    string
  details:  Array<{ label: string; value: string }>
  notice?:  string
  onConfirm: (pin: string) => Promise<boolean>
  onCancel:  () => void
}

export const ConfirmTxModal: React.FC<ConfirmTxModalProps> = ({
  title, details, notice, onConfirm, onCancel,
}) => (
  <div style={{ position:'absolute', inset:0, background:'rgba(4,4,4,0.97)', backdropFilter:'blur(20px)', zIndex:200, display:'flex', flexDirection:'column', overflowY:'auto' }}>
    {/* Summary */}
    <div style={{ padding:'28px 24px 18px', borderBottom:`1px solid ${T.brd}`, flexShrink:0 }}>
      <p style={{ fontSize:15, fontWeight:600, color:T.w, margin:'0 0 14px' }}>{title}</p>
      {details.map((d, i) => (
        <div key={i} style={{ display:'flex', gap:16, justifyContent:'space-between', alignItems:'flex-start', padding:'7px 0', borderBottom:`1px solid ${T.w04}` }}>
          <span style={{ fontSize:11, color:T.w40, flexShrink:0 }}>{d.label}</span>
          <span style={{ fontSize:11, color:T.w, textAlign:'right', maxWidth:'68%', overflowWrap:'anywhere', fontFamily:d.label === 'Para' ? 'monospace' : 'inherit' }}>{d.value}</span>
        </div>
      ))}
      {notice && (
        <p style={{ fontSize:10, lineHeight:1.5, color:T.amber, margin:'12px 0 0', padding:'9px 10px', border:`1px solid ${T.amber}44`, borderRadius:br.sm, background:`${T.amber}0d` }}>
          {notice}
        </p>
      )}
    </div>
    {/* PIN */}
    <PinScreen
      title="Confirmar con PIN"
      onConfirm={onConfirm}
      onCancel={onCancel}
      overlay={false}
    />
  </div>
)
