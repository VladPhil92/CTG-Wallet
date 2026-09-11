/**
 * Privy wallet provider.
 *
 * Canonical CTG authentication is owned by Supabase. Privy is subordinate to
 * that identity and is used only for verified wallet custody/signing.
 */

import {
  PrivyProvider as PrivyProviderBase,
  useLinkJwtAccount,
} from '@privy-io/react-auth'
import { useEffect, useState, type ReactNode } from 'react'
import { getCanonicalIdentityCanary } from '@/services/canonicalIdentityCanaryApi'
import {
  firstCanonicalIdentityReadinessBlocker,
  getCanonicalIdentityReadiness,
} from '@/services/canonicalIdentityReadinessApi'
import { CanonicalWalletApiError } from '@/services/canonicalWalletApi'
import { inspectCanonicalSupabaseJwtForPrivy } from '@/services/privyCustomAuthReadiness'
import { useCanonicalAuth } from './CanonicalAuthProvider'
import { polygonAmoy, polygonMainnet } from './chains'
import {
  CANARY_CERTIFICATION_GRACE_MS,
  hasCertificationLapsed,
  readinessGateVerdict,
  type ServerReadinessState,
} from './readinessGate'

interface PrivyProviderProps {
  children: ReactNode
}

type ReadinessIssue = {
  code: string
  title: string
  detail: string
}

const CANARY_READINESS_TTL_MS = 30_000
const CANARY_REFRESH_LEAD_MS = 10_000
const TRANSIENT_READINESS_RETRY_DELAY_MS = 1_500

/**
 * Identifies which in-flight/last-settled readiness certification a render
 * belongs to. Scoped to the canonical user only, not the access token:
 * Supabase silently rotates the access token before it actually expires,
 * and every certification cycle already re-fetches readiness and canary
 * status with the live token at call time regardless of this key. Keying on
 * the token additionally only ever served to detect a stale response after
 * a genuine user change, which the canonical user id alone already does —
 * without going stale on a same-user token refresh mid-cycle.
 */
function readinessRequestKey(canonicalUserId: string | null | undefined): string {
  return canonicalUserId ?? 'anonymous'
}

function issueForJwtReadiness(code: string): ReadinessIssue {
  if (code === 'jwt-alg-unsupported') {
    return {
      code,
      title: 'Firma JWT de Supabase incompatible',
      detail: 'CTG One está entregando un token que no usa ES256 o RS256. Privy Custom Auth requiere una clave pública verificable; no repitas el OTP hasta revisar las signing keys de Supabase.',
    }
  }

  if (code === 'jwt-issuer-mismatch' || code === 'jwt-audience-mismatch' || code === 'jwt-subject-mismatch') {
    return {
      code,
      title: 'Contrato Supabase → Privy no coincide',
      detail: 'El JWT autenticado de CTG One no coincide con el issuer, audience o usuario canónico esperado. La vinculación permanece cerrada para evitar unir una identidad equivocada.',
    }
  }

  if (code === 'jwt-expired' || code === 'canonical-token-missing') {
    return {
      code,
      title: 'Sesión CTG One no lista para Privy',
      detail: 'La sesión canónica no contiene un JWT vigente que pueda vincularse. Cierra y vuelve a iniciar la sesión CTG One antes de reintentar la verificación de wallet.',
    }
  }

  return {
    code,
    title: 'JWT CTG One no verificable',
    detail: 'La sesión canónica no tiene el formato JWT esperado. CTG Wallet bloqueó la vinculación antes de abrir otra ceremonia OTP.',
  }
}

function issueForServerReadiness(code: string): ReadinessIssue {
  if (code === 'IDENTITY_CONVERGENCE_CANARY_ADMIN_ONLY') {
    return {
      code,
      title: 'Convergencia limitada al primer canary administrativo',
      detail: 'La persistencia real de identidad está abierta únicamente para la cuenta administrativa de prueba mientras se certifica la primera relación CTG One ↔ Privy ↔ wallet histórica. Esta cuenta no iniciará OTP ni podrá crear o reemplazar una wallet durante el canary.',
    }
  }

  if (
    code === 'IDENTITY_CONVERGENCE_CANARY_AMBIGUOUS'
    || code === 'IDENTITY_CONVERGENCE_CANARY_EVIDENCE_CONFLICT'
    || code === 'IDENTITY_CONVERGENCE_CANARY_PARTIAL'
    || code === 'IDENTITY_CONVERGENCE_CANARY_INCONSISTENT'
  ) {
    return {
      code,
      title: 'Canary de identidad requiere revisión',
      detail: 'CTG One encontró evidencia parcial, ambigua o inconsistente en la relación canónica. El flujo queda cerrado y no intentará reparar, sustituir ni volver a vincular la wallet automáticamente.',
    }
  }

  if (
    code === 'IDENTITY_CONVERGENCE_CANARY_UNAVAILABLE'
    || code === 'IDENTITY_CONVERGENCE_CANARY_CONTRACT_VIOLATION'
  ) {
    return {
      code,
      title: 'Certificación del canary no disponible',
      detail: 'CTG Wallet no pudo certificar el contrato de la primera convergencia real. La autenticación Privy se mantiene cerrada hasta recuperar evidencia server-side válida.',
    }
  }

  if (code === 'SUPABASE_ASYMMETRIC_JWKS_REQUIRED') {
    return {
      code,
      title: 'Supabase todavía no publica una signing key compatible',
      detail: 'CTG One no encontró una clave pública RS256 o ES256 en el JWKS de Supabase. La vinculación con Privy permanecerá cerrada hasta migrar Auth a una signing key asimétrica; no se solicitará otro OTP mientras este bloqueo exista.',
    }
  }

  if (code === 'SUPABASE_JWKS_UNAVAILABLE' || code === 'SUPABASE_JWKS_INVALID' || code === 'SUPABASE_URL_MISSING') {
    return {
      code,
      title: 'Descubrimiento JWT de Supabase no disponible',
      detail: 'CTG One no pudo certificar el JWKS que Privy necesita para verificar la identidad externa. La wallet falla de forma segura antes de iniciar una nueva ceremonia de autenticación.',
    }
  }

  if (code.startsWith('PRIVY_')) {
    return {
      code,
      title: 'Verificador Privy del servidor no está listo',
      detail: 'CTG One no pudo validar su configuración de verificación de Identity Tokens de Privy. La relación de identidad no se persistirá hasta recuperar una configuración criptográfica válida en producción.',
    }
  }

  if (
    code === 'IDENTITY_STORAGE_UNAVAILABLE' ||
    code === 'IDENTITY_STORAGE_AMBIGUOUS' ||
    code === 'IDENTITY_STORAGE_PARTIAL' ||
    code === 'IDENTITY_STORAGE_INCONSISTENT' ||
    code === 'IDENTITY_LINK_REVOKED' ||
    code === 'LEGACY_EVIDENCE_REJECTED'
  ) {
    return {
      code,
      title: 'Estado canónico de identidad requiere revisión',
      detail: 'CTG One detectó que el almacenamiento de identidad no está en un estado seguro para continuar. La app no intentará reparar, reemplazar ni volver a vincular una wallet automáticamente.',
    }
  }

  if (code === 'UNAUTHENTICATED' || code === 'CANONICAL_SESSION_REQUIRED') {
    return {
      code,
      title: 'Sesión CTG One no disponible para el handshake',
      detail: 'La sesión canónica debe volver a validarse antes de comprobar la infraestructura de identidad. No se abrirá Privy mientras el servidor no reconozca al mismo usuario CTG One.',
    }
  }

  if (code === 'IDENTITY_READINESS_CONTRACT_VIOLATION') {
    return {
      code,
      title: 'Contrato de readiness incompatible',
      detail: 'CTG Wallet recibió una respuesta de readiness que no cumple el contrato esperado. El flujo queda bloqueado para evitar operar con versiones de servidor y cliente incompatibles.',
    }
  }

  return {
    code,
    title: 'Convergencia de identidad todavía no está lista',
    detail: 'CTG One no certificó todos los prerrequisitos necesarios para vincular la wallet histórica. El flujo se detuvo antes de solicitar otro OTP.',
  }
}

function ReadinessBlock({ issue }: { issue: ReadinessIssue }) {
  return (
    <main
      data-ctg-privy-custom-auth-readiness="blocked"
      data-ctg-privy-custom-auth-code={issue.code}
      style={{
        minHeight: '100dvh',
        display: 'grid',
        placeItems: 'center',
        padding: 24,
        background: '#07110f',
        color: '#f4f7f6',
        fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif',
      }}
    >
      <section
        style={{
          width: 'min(620px, 100%)',
          border: '1px solid rgba(196, 166, 90, 0.38)',
          borderRadius: 18,
          padding: 24,
          background: '#0d1a17',
          boxShadow: '0 24px 70px rgba(0, 0, 0, 0.34)',
        }}
      >
        <div style={{ color: '#d8ba70', fontSize: 12, fontWeight: 800, letterSpacing: 1.2 }}>
          CTG WALLET · IDENTITY PREFLIGHT
        </div>
        <h1 style={{ margin: '14px 0 10px', fontSize: 24, lineHeight: 1.2 }}>
          {issue.title}
        </h1>
        <p style={{ margin: 0, color: 'rgba(244, 247, 246, 0.72)', lineHeight: 1.65 }}>
          {issue.detail}
        </p>
        <div
          style={{
            marginTop: 18,
            padding: 12,
            borderRadius: 10,
            background: 'rgba(0, 0, 0, 0.2)',
            color: 'rgba(244, 247, 246, 0.58)',
            fontSize: 12,
            lineHeight: 1.55,
          }}
        >
          Código: {issue.code}. No se creó una wallet, no se modificó Saldo CTG y el broadcast permanece deshabilitado.
        </div>
      </section>
    </main>
  )
}

function PrivyCustomAuthReadinessBoundary({ children }: PrivyProviderProps) {
  const canonical = useCanonicalAuth()
  const { state } = useLinkJwtAccount()
  const customJwtExpected = import.meta.env.VITE_PRIVY_JWT_AUTH_ENABLED === 'true'
  const jwtReadiness = inspectCanonicalSupabaseJwtForPrivy({
    token: canonical.accessToken,
    canonicalUserId: canonical.user?.id,
    supabaseUrl: import.meta.env.VITE_CTG_ONE_SUPABASE_URL,
  })
  const requestKey = readinessRequestKey(canonical.user?.id)
  const [serverReadiness, setServerReadiness] = useState<ServerReadinessState | null>(null)
  const [readinessEpoch, setReadinessEpoch] = useState(0)

  useEffect(() => {
    const shouldCheck =
      customJwtExpected &&
      !canonical.isLoading &&
      canonical.isAuthenticated &&
      jwtReadiness.ready &&
      state.status !== 'not-enabled'

    if (!shouldCheck) return

    const accessToken = canonical.accessToken?.trim() ?? ''
    if (!accessToken) return

    const controller = new AbortController()

    async function certifyServerBoundaryOnce() {
      const readiness = await getCanonicalIdentityReadiness(accessToken, controller.signal)
      const blocker = firstCanonicalIdentityReadinessBlocker(readiness)
      if (blocker) {
        setServerReadiness({ key: requestKey, status: 'blocked', code: blocker })
        return
      }

      const canary = await getCanonicalIdentityCanary(accessToken, controller.signal)
      if (!canary.eligible) {
        setServerReadiness({
          key: requestKey,
          status: 'blocked',
          code: 'IDENTITY_CONVERGENCE_CANARY_ADMIN_ONLY',
        })
        return
      }
      if (canary.state === 'conflict') {
        setServerReadiness({ key: requestKey, status: 'blocked', code: canary.code })
        return
      }

      setServerReadiness({
        key: requestKey,
        status: 'ready',
        certifiedAt: Date.now(),
        expiresAt: Date.now() + CANARY_READINESS_TTL_MS,
      })
    }

    // The CTG One origin is a single-instance service, so a routine deploy
    // there (unrelated to identity) has a brief window where this fetch can
    // fail outright rather than return a real blocked/ready state. Absorb one
    // such transient failure before flipping the whole app to the fail-closed
    // screen, so a passing deploy blip does not read as a flashing error.
    async function certifyServerBoundary(attempt = 0): Promise<void> {
      try {
        await certifyServerBoundaryOnce()
      } catch (error) {
        if (controller.signal.aborted || attempt > 0) throw error
        await new Promise<void>((resolve, reject) => {
          const timeoutId = window.setTimeout(resolve, TRANSIENT_READINESS_RETRY_DELAY_MS)
          controller.signal.addEventListener('abort', () => {
            window.clearTimeout(timeoutId)
            reject(error)
          }, { once: true })
        })
        return certifyServerBoundary(attempt + 1)
      }
    }

    void certifyServerBoundary().catch((error: unknown) => {
      if (controller.signal.aborted) return
      const code = error instanceof CanonicalWalletApiError
        ? error.code
        : 'IDENTITY_READINESS_UNAVAILABLE'
      setServerReadiness({ key: requestKey, status: 'error', code })
    })

    return () => controller.abort()
  }, [
    canonical.accessToken,
    canonical.isAuthenticated,
    canonical.isLoading,
    customJwtExpected,
    jwtReadiness.code,
    jwtReadiness.ready,
    readinessEpoch,
    requestKey,
    state.status,
  ])

  useEffect(() => {
    if (!serverReadiness || serverReadiness.status !== 'ready') return

    const now = Date.now()
    const refreshDelay = Math.max(
      0,
      serverReadiness.expiresAt - now - CANARY_REFRESH_LEAD_MS,
    )
    const graceDelay = Math.max(
      0,
      serverReadiness.certifiedAt + CANARY_CERTIFICATION_GRACE_MS - now,
    )

    const refreshTimer = window.setTimeout(() => {
      setReadinessEpoch((value) => value + 1)
    }, refreshDelay)
    // Staleness alone never reopens the gate: a re-certification that is merely
    // slow must not blank a ceremony that is already under way. Only a verdict
    // (blocked/error, handled by the certification effect) or a certification
    // this old gives up on the previously certified boundary.
    const graceTimer = window.setTimeout(() => {
      setServerReadiness((current) => (
        hasCertificationLapsed(current, Date.now()) ? null : current
      ))
    }, graceDelay)

    return () => {
      window.clearTimeout(refreshTimer)
      window.clearTimeout(graceTimer)
    }
  }, [serverReadiness])

  if (!customJwtExpected || canonical.isLoading || !canonical.isAuthenticated) {
    return children
  }

  if (state.status === 'not-enabled') {
    return (
      <ReadinessBlock
        issue={{
          code: 'privy-custom-auth-not-enabled',
          title: 'Privy Custom Auth no está habilitado',
          detail: 'El App ID de Privy usado por esta instalación reporta que JWT-based Custom Auth no está habilitado. Debe configurarse en el Dashboard de Privy antes de repetir el OTP; CTG Wallet detuvo el flujo para no crear ciclos de verificación.',
        }}
      />
    )
  }

  const verdict = readinessGateVerdict({
    state: serverReadiness,
    requestKey,
    jwtReady: jwtReadiness.ready,
    jwtCode: jwtReadiness.code,
  })

  if (verdict === 'jwt-blocked') {
    return <ReadinessBlock issue={issueForJwtReadiness(jwtReadiness.code)} />
  }

  if (verdict === 'certifying') {
    return (
      <ReadinessBlock
        issue={{
          code: 'identity-readiness-checking',
          title: 'Certificando infraestructura e identidad canary',
          detail: 'CTG Wallet está comprobando con CTG One el JWKS de Supabase, el verificador Privy, el almacenamiento canónico y la elegibilidad del primer canary antes de permitir otra autenticación. Este chequeo no modifica ninguna cuenta.',
        }}
      />
    )
  }

  if (verdict === 'server-blocked' && serverReadiness && serverReadiness.status !== 'ready') {
    return <ReadinessBlock issue={issueForServerReadiness(serverReadiness.code)} />
  }

  return children
}

export function PrivyProvider({ children }: PrivyProviderProps) {
  return (
    <PrivyProviderBase
      appId={import.meta.env.VITE_PRIVY_APP_ID as string}
      config={{
        loginMethods: ['email', 'google', 'apple', 'wallet'],
        appearance: {
          theme: 'dark',
          accentColor: '#00B4A6',
          logo: '/logo-ctg.png',
        },
        defaultChain: polygonMainnet,
        supportedChains: [polygonMainnet, polygonAmoy],
        embeddedWallets: {
          // Never silently provision a replacement wallet during convergence.
          // Existing wallets are recovered through the verified canonical Privy
          // identity; new wallet creation must be a later explicit flow.
          ethereum: { createOnLogin: 'off' },
        },
      }}
    >
      <PrivyCustomAuthReadinessBoundary>
        {children}
      </PrivyCustomAuthReadinessBoundary>
    </PrivyProviderBase>
  )
}
