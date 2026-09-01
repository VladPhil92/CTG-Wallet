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
import type { ReactNode } from 'react'
import { inspectCanonicalSupabaseJwtForPrivy } from '@/services/privyCustomAuthReadiness'
import { useCanonicalAuth } from './CanonicalAuthProvider'
import { polygonAmoy, polygonMainnet } from './chains'

interface PrivyProviderProps {
  children: ReactNode
}

type ReadinessIssue = {
  code: string
  title: string
  detail: string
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

  const jwtReadiness = inspectCanonicalSupabaseJwtForPrivy({
    token: canonical.accessToken,
    canonicalUserId: canonical.user?.id,
    supabaseUrl: import.meta.env.VITE_CTG_ONE_SUPABASE_URL,
  })

  if (!jwtReadiness.ready) {
    return <ReadinessBlock issue={issueForJwtReadiness(jwtReadiness.code)} />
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
