import type { ReactNode } from 'react'
import { useMemo } from 'react'
import { usePrivy, useWallets } from '@privy-io/react-auth'
import { Badge, Button, Spinner } from '@/components/ui/primitives'
import { T, br, fs } from '@/components/ui/tokens'
import {
  useCanonicalWalletIdentityLink,
  type CanonicalWalletIdentityLinkPhase,
} from '@/hooks/useCanonicalWalletIdentityLink'
import { useCanonicalWalletIdentityProof } from '@/hooks/useCanonicalWalletIdentityProof'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import { useCanonicalAuth } from '@/providers/CanonicalAuthProvider'
import { useIdentityLinkAllowed } from '@/providers/identityLinkEligibility'
import { hasPin } from '@/services/securityService'
import { useWalletStore } from '@/store/walletStore'
import {
  assertCanonicalWalletAddress,
  CanonicalIdentityError,
  resolveVerifiedPrimaryPrivyEvmWallet,
} from '@/services/canonicalIdentity'
import {
  buildWalletParityReadiness,
  type WalletParityReadiness,
} from '@/services/walletParityReadiness'

interface Props {
  children: ReactNode
}

type GateIssue = {
  code: string
  title: string
  detail: string
  operatorReview: boolean
  retryLabel?: string
}

function issueFromError(error: unknown): GateIssue {
  const code =
    typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
      ? error.code
      : 'WALLET_IDENTITY_UNAVAILABLE'

  if (
    code === 'WALLET_IDENTITY_CONFLICT' ||
    code === 'LEGACY_WALLET_MISMATCH' ||
    code === 'CANONICAL_WALLET_AMBIGUOUS' ||
    code === 'CANONICAL_WALLET_NOT_LINKED' ||
    code === 'LEGACY_MIGRATION_EVIDENCE_REQUIRED' ||
    code === 'LEGACY_PROVIDER_IDENTITY_MISMATCH' ||
    code === 'LEGACY_EMBEDDED_WALLET_NOT_FOUND' ||
    code === 'LEGACY_EMBEDDED_WALLET_AMBIGUOUS' ||
    code === 'WALLET_IDENTITY_PROOF_CANONICAL_USER_MISMATCH' ||
    code === 'WALLET_IDENTITY_PROOF_WALLET_MISMATCH' ||
    code === 'WALLET_IDENTITY_PROOF_LINK_MODE_MISMATCH' ||
    code === 'WALLET_IDENTITY_PROOF_LEGACY_MISMATCH' ||
    code === 'WALLET_IDENTITY_PROOF_PRIVY_PRINCIPAL_MISMATCH'
  ) {
    return {
      code,
      title: 'Revisión de identidad requerida',
      detail: 'CTG One detectó una discrepancia entre la identidad canónica, la sesión Privy o la wallet primaria. La app bloqueará toda la superficie de wallet y no intentará reparar, reemplazar ni volver a vincular la identidad automáticamente.',
      operatorReview: true,
    }
  }

  if (code === 'RATE_LIMITED') {
    return {
      code,
      title: 'Vinculación temporalmente limitada',
      detail: 'Se alcanzó el límite de intentos del boundary de identidad. Espera antes de reanudar; no se realizarán reintentos automáticos.',
      operatorReview: false,
      retryLabel: 'Revisar estado',
    }
  }

  if (
    code === 'UNAUTHENTICATED' ||
    code === 'CANONICAL_SESSION_REQUIRED' ||
    code === 'PRIVY_SESSION_REQUIRED' ||
    code === 'PRIVY_IDENTITY_TOKEN_REQUIRED'
  ) {
    return {
      code,
      title: 'Sesión de identidad incompleta',
      detail: 'Se requieren simultáneamente la sesión canónica CTG One y la sesión Privy derivada de esa identidad antes de vincular o firmar.',
      operatorReview: false,
      retryLabel: 'Reanudar verificación',
    }
  }

  if (code === 'LEGACY_PRIVY_IDENTITY_NOT_FOUND') {
    return {
      code,
      title: 'Cuenta histórica de Privy no encontrada',
      detail: 'Privy no encontró una cuenta existente para el método utilizado y CTG Wallet no creó una nueva. Reanuda e identifica la misma cuenta con la que se creó la wallet original.',
      operatorReview: false,
      retryLabel: 'Reintentar con mi cuenta original',
    }
  }

  if (
    code === 'LEGACY_PRIVY_LOGIN_FAILED' ||
    code === 'LEGACY_PRIVY_LOGIN_TIMEOUT' ||
    code === 'LEGACY_PRIVY_LOGIN_IN_PROGRESS'
  ) {
    return {
      code,
      title: 'Verificación de Privy incompleta',
      detail: 'La autenticación de la cuenta histórica no terminó de forma verificable. Reanudar volverá a comprobar el estado actual antes de solicitar otra autenticación.',
      operatorReview: false,
      retryLabel: 'Reanudar verificación',
    }
  }

  if (
    code === 'PRIVY_CUSTOM_AUTH_LINK_FAILED' ||
    code === 'PRIVY_CUSTOM_AUTH_LINK_TIMEOUT' ||
    code === 'PRIVY_IDENTITY_REFRESH_FAILED' ||
    code === 'PRIVY_IDENTITY_RELATIONSHIP_PENDING'
  ) {
    return {
      code,
      title: 'Convergencia de identidad Privy pendiente',
      detail: 'La cuenta pudo haber sido verificada o fusionada en Privy, pero CTG One todavía no pudo confirmar toda la relación canónica. No repitas el OTP por tu cuenta: Reanudar verificará primero la sesión ya existente y continuará desde el último estado seguro.',
      operatorReview: false,
      retryLabel: 'Reanudar sin reiniciar el OTP',
    }
  }

  if (code === 'WALLET_IDENTITY_LINK_DISABLED') {
    return {
      code,
      title: 'Vinculación temporalmente deshabilitada',
      detail: 'El boundary de vinculación canónica está deshabilitado en este runtime. La wallet permanece protegida y no realizará cambios de identidad.',
      operatorReview: false,
      retryLabel: 'Revisar estado',
    }
  }

  if (
    code === 'WALLET_IDENTITY_PROOF_CONTRACT_VIOLATION' ||
    code === 'WALLET_IDENTITY_PROOF_PRINCIPAL_DISCLOSURE'
  ) {
    return {
      code,
      title: 'Contrato de identidad no verificable',
      detail: 'La respuesta de atestación no cumple el contrato canónico esperado. La wallet permanece cerrada hasta recuperar una prueba válida.',
      operatorReview: false,
      retryLabel: 'Volver a verificar',
    }
  }

  return {
    code,
    title: 'Identidad de wallet no disponible',
    detail: 'No fue posible verificar de forma segura la identidad de wallet. Las operaciones Web3 permanecen bloqueadas.',
    operatorReview: false,
    retryLabel: 'Reanudar verificación',
  }
}

function GateShell({
  badge,
  title,
  detail,
  children,
}: {
  badge: string
  title: string
  detail: string
  children?: ReactNode
}) {
  return (
    <div
      style={{
        flex: 1,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        overflowY: 'auto',
        overscrollBehavior: 'contain',
        padding: '32px 28px',
        background: `linear-gradient(180deg, ${T.bg} 0%, ${T.bg1} 100%)`,
      }}
    >
      <div
        style={{
          border: `1px solid ${T.brd}`,
          background: T.bg2,
          borderRadius: br.lg,
          padding: 24,
          margin: 'auto 0',
          boxShadow: '0 20px 60px rgba(0,0,0,0.35)',
        }}
      >
        <Badge label={badge} variant="gold" />
        <div
          aria-hidden="true"
          style={{
            width: 54,
            height: 54,
            borderRadius: '50%',
            margin: '20px 0 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: T.goldD,
            border: `1px solid ${T.brdA}`,
            fontSize: 24,
          }}
        >
          🔐
        </div>
        <h1 style={{ margin: '0 0 10px', color: T.w, fontSize: fs.xl, lineHeight: 1.2 }}>
          {title}
        </h1>
        <p style={{ margin: 0, color: T.w60, fontSize: fs.sm, lineHeight: 1.6 }}>
          {detail}
        </p>
        {children ? <div style={{ marginTop: 22 }}>{children}</div> : null}
      </div>
    </div>
  )
}

function ReadinessChecklist({ readiness }: { readiness: WalletParityReadiness }) {
  const statusMark = (status: 'pass' | 'pending' | 'blocked') => {
    if (status === 'pass') return '✓'
    if (status === 'blocked') return '!'
    return '…'
  }

  return (
    <div
      data-wallet-parity-readiness={readiness.version}
      style={{
        border: `1px solid ${T.brd}`,
        borderRadius: br.md,
        padding: 14,
        background: T.bg1,
      }}
    >
      <div style={{ marginBottom: 10, color: T.w, fontSize: fs.sm, fontWeight: 700 }}>
        Preparación de paridad Web ↔ PWA
      </div>
      <div style={{ display: 'grid', gap: 9 }}>
        {readiness.checks.map(check => (
          <div
            key={check.key}
            data-wallet-parity-check={check.key}
            data-wallet-parity-status={check.status}
            style={{ display: 'grid', gridTemplateColumns: '24px 1fr', gap: 8, alignItems: 'start' }}
          >
            <div
              aria-hidden="true"
              style={{
                width: 20,
                height: 20,
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: `1px solid ${check.status === 'pass' ? T.brdA : T.brd}`,
                color: check.status === 'pass' ? T.gold : T.w40,
                fontSize: fs.xs,
                fontWeight: 700,
              }}
            >
              {statusMark(check.status)}
            </div>
            <div>
              <div style={{ color: T.w80, fontSize: fs.xs, fontWeight: 700 }}>{check.label}</div>
              <div style={{ marginTop: 2, color: T.w40, fontSize: fs.xs, lineHeight: 1.45 }}>{check.detail}</div>
            </div>
          </div>
        ))}
      </div>
      <div
        style={{
          marginTop: 12,
          paddingTop: 12,
          borderTop: `1px solid ${T.brd}`,
          color: T.w40,
          fontSize: fs.xs,
          lineHeight: 1.5,
        }}
      >
        Read model: {readiness.readParityReady ? 'listo' : 'pendiente'} · Identidad determinística: {readiness.identityParityReady ? 'lista' : 'pendiente'}
      </div>
    </div>
  )
}

const IDENTITY_LINK_PHASES: Array<{
  phase: Exclude<CanonicalWalletIdentityLinkPhase, 'idle' | 'complete'>
  label: string
}> = [
  { phase: 'authenticating_privy', label: 'Cuenta histórica Privy' },
  { phase: 'linking_custom_auth', label: 'Relación CTG One ↔ Privy' },
  { phase: 'refreshing_privy_identity', label: 'Identidad firmada de Privy' },
  { phase: 'persisting_canonical_identity', label: 'Registro canónico CTG One' },
  { phase: 'refreshing_canonical_read_model', label: 'Paridad Web ↔ PWA' },
]

function IdentityLinkProgress({
  phase,
  label,
}: {
  phase: CanonicalWalletIdentityLinkPhase
  label: string
}) {
  const activeIndex = IDENTITY_LINK_PHASES.findIndex(item => item.phase === phase)

  return (
    <div
      data-wallet-identity-convergence="v1"
      data-wallet-identity-phase={phase}
      style={{
        marginTop: 14,
        border: `1px solid ${T.brdA}`,
        borderRadius: br.md,
        padding: 14,
        background: T.goldD,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 9, color: T.w, fontSize: fs.sm, fontWeight: 700 }}>
        <Spinner size={16} />
        {label}
      </div>
      <div style={{ display: 'grid', gap: 7, marginTop: 12 }}>
        {IDENTITY_LINK_PHASES.map((item, index) => {
          const completed = activeIndex > index || phase === 'complete'
          const active = activeIndex === index
          return (
            <div
              key={item.phase}
              data-wallet-identity-step={item.phase}
              data-wallet-identity-step-state={completed ? 'complete' : active ? 'active' : 'pending'}
              style={{ display: 'grid', gridTemplateColumns: '20px 1fr', gap: 8, alignItems: 'center' }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: '50%',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: `1px solid ${completed || active ? T.brdA : T.brd}`,
                  color: completed || active ? T.gold : T.w25,
                  fontSize: 10,
                }}
              >
                {completed ? '✓' : active ? '…' : '·'}
              </span>
              <span style={{ color: completed || active ? T.w80 : T.w40, fontSize: fs.xs }}>
                {item.label}
              </span>
            </div>
          )
        })}
      </div>
      <p style={{ margin: '12px 0 0', color: T.w40, fontSize: fs.xs, lineHeight: 1.5 }}>
        Si ya ingresaste un OTP o confirmaste “Verify account”, no repitas el proceso mientras esta secuencia siga activa.
      </p>
    </div>
  )
}

/**
 * Canonical identity gate for wallet linking and signing authority.
 *
 * A verified server read model is necessary but no longer sufficient to enter
 * the wallet. For an already linked identity, the client must also reproduce
 * the canonical principal-binding digest with the currently authenticated
 * Privy principal and active embedded EVM address. Any disagreement fails
 * closed before WalletApp (and therefore every financial screen) is rendered.
 */
export function CanonicalWalletIdentityGate({ children }: Props) {
  const canonical = useCanonicalAuth()
  const {
    ready: privyReady,
    authenticated: privyAuthenticated,
    user: privyUser,
  } = usePrivy()
  const { wallets } = useWallets()
  const isLocalWalletLocked = useWalletStore((state) => state.isLocked)
  const hasLocalPin = hasPin()
  const overview = useCanonicalWalletOverview({ enabled: hasLocalPin && !isLocalWalletLocked })
  const identityLink = useCanonicalWalletIdentityLink()
  const linkAllowed = useIdentityLinkAllowed()

  const embeddedPrivyWallets = useMemo(
    () => wallets.filter(wallet => wallet.walletClientType === 'privy'),
    [wallets],
  )
  const embeddedWallet = embeddedPrivyWallets.length === 1 ? embeddedPrivyWallets[0] : null

  const canonicalWalletForProof = useMemo(() => {
    if (!overview.data || overview.data.identity?.status !== 'verified') return null
    try {
      return resolveVerifiedPrimaryPrivyEvmWallet(overview.data.externalAccounts)
    } catch {
      return null
    }
  }, [overview.data])

  const parityReadiness = useMemo(
    () => buildWalletParityReadiness({
      canonicalAuthenticated: canonical.isAuthenticated && Boolean(canonical.user),
      hasLocalPin,
      isLocalWalletLocked,
      overviewState: overview.isPending
        ? 'pending'
        : overview.error
          ? 'error'
          : overview.data
            ? 'ready'
            : 'idle',
      overview: overview.data ?? null,
      privyReady,
      privyAuthenticated,
      embeddedPrivyWalletAddresses: embeddedPrivyWallets.map(wallet => wallet.address),
      identityLinkFeatureEnabled: identityLink.featureEnabled,
    }),
    [
      canonical.isAuthenticated,
      canonical.user,
      embeddedPrivyWallets,
      hasLocalPin,
      identityLink.featureEnabled,
      isLocalWalletLocked,
      overview.data,
      overview.error,
      overview.isPending,
      privyAuthenticated,
      privyReady,
    ],
  )

  const verificationIssue = useMemo<GateIssue | null>(() => {
    if (!overview.data || overview.data.identity?.status !== 'verified') return null
    try {
      const canonicalWallet = resolveVerifiedPrimaryPrivyEvmWallet(overview.data.externalAccounts)
      if (embeddedPrivyWallets.length === 0) {
        throw new CanonicalIdentityError(
          'CANONICAL_WALLET_NOT_LINKED',
          'Verified canonical wallet exists but no embedded Privy wallet is active.',
        )
      }
      if (embeddedPrivyWallets.length > 1) {
        throw new CanonicalIdentityError(
          'CANONICAL_WALLET_AMBIGUOUS',
          'More than one embedded Privy wallet is active. Signing must stop for operator review.',
        )
      }
      assertCanonicalWalletAddress(embeddedPrivyWallets[0].address, canonicalWallet.address)
      return null
    } catch (error) {
      return issueFromError(error)
    }
  }, [embeddedPrivyWallets, overview.data])

  const identityProof = useCanonicalWalletIdentityProof({
    activePrivyUserId: privyUser?.id ?? null,
    activeWalletAddress: embeddedWallet?.address ?? null,
    canonicalLinkMode:
      overview.data?.identity?.status === 'verified'
        ? overview.data.identity.linkMode
        : null,
    canonicalLegacyPreserved: canonicalWalletForProof?.legacyPreserved ?? null,
    enabled:
      hasLocalPin &&
      !isLocalWalletLocked &&
      overview.data?.identity?.status === 'verified' &&
      privyReady &&
      privyAuthenticated &&
      Boolean(privyUser?.id) &&
      Boolean(embeddedWallet) &&
      Boolean(canonicalWalletForProof) &&
      !verificationIssue,
  })

  const resumeIdentityLink = async () => {
    identityLink.reset()
    const refreshed = await overview.refetch()
    if (refreshed.data?.identity?.status === 'verified') return
    identityLink.mutate('legacy_preserve')
  }

  if (canonical.isLoading || !canonical.isAuthenticated) return children
  if (!hasLocalPin || isLocalWalletLocked) return children

  if (overview.isPending) {
    return (
      <GateShell badge="Identidad canónica" title="Verificando tu CTG One Wallet" detail="Estamos consultando el registro canónico antes de habilitar la experiencia de wallet.">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: T.w40, fontSize: fs.sm }}>
          <Spinner size={18} />
          Validando identidad y wallet primaria…
        </div>
      </GateShell>
    )
  }

  if (overview.error || !overview.data) {
    const issue = issueFromError(overview.error)
    return (
      <GateShell badge="Fail closed" title={issue.title} detail={issue.detail}>
        <Button label="Volver a verificar" variant="ghost" loading={overview.isFetching} onClick={() => { void overview.refetch() }} />
      </GateShell>
    )
  }

  if (overview.data.identity?.status === 'verified') {
    if (!privyReady) {
      return (
        <GateShell badge="Custodia Privy" title="Preparando la wallet segura" detail="La identidad CTG One ya está verificada. Esperamos a que el proveedor de custodia confirme la sesión derivada antes de continuar.">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: T.w40, fontSize: fs.sm }}>
            <Spinner size={18} />
            Inicializando custodia…
          </div>
        </GateShell>
      )
    }

    if (!privyAuthenticated || !privyUser || !embeddedWallet) {
      return (
        <GateShell badge="Firma bloqueada" title="La identidad está vinculada, pero la custodia no está disponible" detail="No se habilitará una wallet alternativa ni se creará una nueva automáticamente. Verifica la configuración de custom auth de Privy antes de operar.">
          <ReadinessChecklist readiness={parityReadiness} />
          <div style={{ marginTop: 16 }}>
            <Button label="Revisar estado canónico" variant="ghost" loading={overview.isFetching} onClick={() => { void overview.refetch() }} />
          </div>
        </GateShell>
      )
    }

    if (verificationIssue) {
      return (
        <GateShell badge={verificationIssue.operatorReview ? 'Revisión manual' : 'Fail closed'} title={verificationIssue.title} detail={verificationIssue.detail}>
          <p style={{ margin: '0 0 16px', color: T.w25, fontSize: fs.xs }}>Código: {verificationIssue.code}</p>
          <ReadinessChecklist readiness={parityReadiness} />
        </GateShell>
      )
    }

    if (identityProof.isPending) {
      return (
        <GateShell badge="Atestación canónica" title="Comprobando el principal de firma" detail="CTG Wallet está verificando que la sesión CTG One, el principal Privy activo y la dirección Polygon reproduzcan exactamente la prueba canónica emitida por el servidor.">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: T.w40, fontSize: fs.sm }}>
            <Spinner size={18} />
            Recalculando prueba de identidad…
          </div>
        </GateShell>
      )
    }

    if (identityProof.error || !identityProof.data) {
      const issue = issueFromError(identityProof.error)
      return (
        <GateShell badge={issue.operatorReview ? 'Revisión manual' : 'Fail closed'} title={issue.title} detail={issue.detail}>
          <p style={{ margin: '0 0 16px', color: T.w25, fontSize: fs.xs }}>Código: {issue.code}</p>
          <ReadinessChecklist readiness={parityReadiness} />
          {!issue.operatorReview ? (
            <div style={{ marginTop: 16 }}>
              <Button label="Volver a verificar" variant="ghost" loading={identityProof.isFetching} onClick={() => { void identityProof.refetch() }} />
            </div>
          ) : null}
        </GateShell>
      )
    }

    return children
  }

  if (overview.data.identity?.status === 'revoked') {
    return <GateShell badge="Revisión manual" title="La vinculación de wallet está revocada" detail="Una identidad revocada no puede reactivarse desde el cliente. Se requiere revisión de operador antes de cualquier nueva vinculación o firma." />
  }

  if (overview.data.identity?.linkMode === 'new') {
    return <GateShell badge="Aprovisionamiento pendiente" title="La cuenta requiere un flujo de wallet nueva" detail="Esta fase no crea wallets nuevas. El aprovisionamiento será un flujo explícito separado; nunca se usará como fallback frente a una migración legacy." />
  }

  if (!identityLink.featureEnabled || !linkAllowed) {
    return (
      <GateShell badge="Vinculación en validación" title="CTG Wallet está protegido; la vinculación final sigue en validación" detail="Tu cuenta CTG One y el PIN local ya fueron validados. La Wallet permanecerá en modo seguro hasta que CTG One confirme Privy, la identidad canónica y el inventario legacy. No se asociará ni reasignará una dirección sin evidencia verificable.">
        <ReadinessChecklist readiness={parityReadiness} />
      </GateShell>
    )
  }

  if (identityLink.error) {
    const issue = issueFromError(identityLink.error)
    return (
      <GateShell badge={issue.operatorReview ? 'Revisión manual' : 'Vinculación detenida'} title={issue.title} detail={issue.detail}>
        <p style={{ margin: '0 0 16px', color: T.w25, fontSize: fs.xs }}>Código: {issue.code}</p>
        <ReadinessChecklist readiness={parityReadiness} />
        {!issue.operatorReview ? (
          <div style={{ marginTop: 16 }}>
            <Button
              label={issue.retryLabel ?? 'Reanudar verificación'}
              variant="ghost"
              loading={identityLink.isPending || overview.isFetching}
              onClick={() => { void resumeIdentityLink() }}
            />
          </div>
        ) : null}
      </GateShell>
    )
  }

  return (
    <GateShell badge="Wallet legacy" title="Vincula tu wallet existente" detail="CTG One verificará la sesión Supabase, el token de identidad Privy y la evidencia legacy almacenada en servidor. La app no enviará una dirección de wallet ni podrá sustituir la registrada.">
      <ReadinessChecklist readiness={parityReadiness} />
      {identityLink.isPending ? (
        <IdentityLinkProgress phase={identityLink.phase} label={identityLink.progressLabel} />
      ) : null}
      <div style={{ marginTop: 16 }}>
        <Button
          label={identityLink.isPending ? identityLink.progressLabel : 'Vincular wallet existente'}
          disabled={!identityLink.canLink}
          loading={identityLink.isPending}
          onClick={() => identityLink.mutate('legacy_preserve')}
        />
      </div>
      {!identityLink.canLink ? (
        <p style={{ margin: '12px 0 0', color: T.w25, fontSize: fs.xs, lineHeight: 1.5 }}>
          Se requiere una sesión CTG One válida y que Privy esté listo antes de continuar.
        </p>
      ) : null}
    </GateShell>
  )
}
