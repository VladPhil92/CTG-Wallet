/* eslint-disable react-refresh/only-export-components -- Turnstile public configuration and widget intentionally share one security boundary */
import { useEffect, useRef } from 'react'
import { T } from '@/components/ui/tokens'

const TURNSTILE_SCRIPT_ID = 'ctg-wallet-turnstile-script'
const TURNSTILE_SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

export const authTurnstileSiteKey = import.meta.env.VITE_CTG_AUTH_TURNSTILE_SITE_KEY?.trim() ?? ''
export const isAuthTurnstileConfigured = Boolean(authTurnstileSiteKey)

type TurnstileOptions = {
  sitekey: string
  action: string
  theme: 'dark' | 'light' | 'auto'
  callback: (token: string) => void
  'expired-callback': () => void
  'error-callback': () => void
}

type TurnstileApi = {
  render: (container: HTMLElement, options: TurnstileOptions) => string | undefined
  reset: (widgetId?: string) => void
  remove: (widgetId: string) => void
}

function getTurnstileApi(): TurnstileApi | undefined {
  if (typeof window === 'undefined') return undefined
  return (window as unknown as { turnstile?: TurnstileApi }).turnstile
}

let scriptPromise: Promise<void> | null = null

function loadTurnstile() {
  if (typeof window === 'undefined') return Promise.resolve()
  if (getTurnstileApi()) return Promise.resolve()
  if (scriptPromise) return scriptPromise

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById(TURNSTILE_SCRIPT_ID) as HTMLScriptElement | null
    const script = existing ?? document.createElement('script')

    const finish = () => {
      if (getTurnstileApi()) resolve()
      else reject(new Error('Turnstile API did not initialize'))
    }

    script.addEventListener('load', finish, { once: true })
    script.addEventListener('error', () => reject(new Error('Turnstile script could not be loaded')), { once: true })

    if (!existing) {
      script.id = TURNSTILE_SCRIPT_ID
      script.src = TURNSTILE_SCRIPT_URL
      script.async = true
      script.defer = true
      document.head.appendChild(script)
    }
  }).catch((error) => {
    scriptPromise = null
    throw error
  })

  return scriptPromise
}

interface AuthTurnstileProps {
  action: 'ctg_wallet_login' | 'ctg_wallet_recovery' | 'ctg_wallet_password_change'
  onTokenChange: (token: string | null) => void
  resetKey?: number
}

export function AuthTurnstile({ action, onTokenChange, resetKey = 0 }: AuthTurnstileProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const widgetIdRef = useRef<string | null>(null)

  useEffect(() => {
    if (!isAuthTurnstileConfigured || !containerRef.current) {
      onTokenChange(null)
      return
    }

    let cancelled = false
    const container = containerRef.current

    void loadTurnstile()
      .then(() => {
        const turnstile = getTurnstileApi()
        if (cancelled || !turnstile) return
        if (widgetIdRef.current) turnstile.remove(widgetIdRef.current)
        container.replaceChildren()
        widgetIdRef.current = turnstile.render(container, {
          sitekey: authTurnstileSiteKey,
          action,
          theme: 'dark',
          callback: (token) => onTokenChange(token),
          'expired-callback': () => onTokenChange(null),
          'error-callback': () => onTokenChange(null),
        }) ?? null
      })
      .catch(() => onTokenChange(null))

    return () => {
      cancelled = true
      const turnstile = getTurnstileApi()
      if (widgetIdRef.current && turnstile) {
        turnstile.remove(widgetIdRef.current)
        widgetIdRef.current = null
      }
      onTokenChange(null)
    }
  }, [action, onTokenChange, resetKey])

  if (!isAuthTurnstileConfigured) return null

  return (
    <div style={{ margin:'4px 0 14px' }}>
      <div ref={containerRef} data-testid={`turnstile-${action}`} style={{ minHeight:65, display:'flex', justifyContent:'center' }} />
      <p style={{ color:T.w25, fontSize:10, lineHeight:1.45, textAlign:'center', margin:'6px 0 0' }}>
        Protección anti-abuso de Cloudflare Turnstile. El token se valida por la identidad canónica antes de autorizar la operación.
      </p>
    </div>
  )
}
