import type { ReactNode } from 'react'
import { useMemo } from 'react'
import { usePrivy, useWallets } from '@privy-io/react-auth'
import { Badge, Button, Spinner } from '@/components/ui/primitives'
import { T, br, fs } from '@/components/ui/tokens'
import { useCanonicalWalletIdentityLink } from '@/hooks/useCanonicalWalletIdentityLink'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import { useCanonicalAuth } from '@/providers/CanonicalAuthProvider'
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
    code === 'LEGACY_MIGRATION_EVIDENCE_REQUIRED' ||
    code === 'LEGACY_PROVIDER_IDENTITY_MISMATCH'
  ) {
    return {
      code,
      title: 'Revisión de identidad requerida',
      detail: 'CTG One detectó una discrepancia en la identidad o en la wallet registrada. La app no intentará reparar, reemplazar ni volver a vincular la wallet automáticamente.',
      operatorReview: true,
    }
  }

  if (code === 'RATE_LIMITED') {
    return {
      code,
      title: 'Vinculación temporalmente limitada',
      detail: 'Se alcanzó el límite de intentos del boundary de identidad. No se realizarán reintentos automáticos.',
      operatorReview: false,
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
    }
  }

  return {
    code,
    title: 'Identidad de wallet no disponible',
    detail: 'No fue posible verificar de forma segura la identidad de wallet. Las operaciones Web3 permanecen bloqueadas.',
    operatorReview: false,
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
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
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
              <div style={{ color: T.w80, fontSize: fs.xs, fontWeight: 700 }}>
                {check.label}
              </div>
              <div style={{ marginTop: 2, color: T.w40, fontSize: fs.xs, lineHeight: 1.45 }}>
                {check.detail}
              </div>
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

/**
 * Canonical identity gate for wallet linking and signing authority.
 *
 * The local four-digit PIN remains the device unlock boundary and is evaluated
 * by WalletApp before canonical wallet migration UI is allowed to preempt the
 * screen. Passing the local PIN never authorizes a canonical link by itself.
 *
 * The only mutation exposed in this rollout is an explicit legacy-preservation
 * request. There is intentionally no `new` wallet action here: new-wallet
 * provisioning needs its own reviewed flow and must never happen as a fallback
 * after missing evidence or a legacy mismatch.
 */
export function CanonicalWalletIdentityGate({ children }: Props) {
  const canonical = useCanonicalAuth()
  const { ready: privyReady, authenticated: privyAuthenticated } = usePrivy()
  const { wallets } = useWallets()
  const isLocalWalletLocked = useWalletStore((state) => state.isLocked)
  const hasLocalPin = hasPin()
  const overview = useCanonicalWalletOverview({
    enabled: hasLocalPin && !isLocalWalletLocked,
  })
  const identityLink = useCanonicalWalletIdentityLink()

  const embeddedPrivyWallets = useMemo(
    () => wallets.filter(wallet => wallet.walletClientType === 'privy'),
    [wallets],
  )
  const embeddedWallet = embeddedPrivyWallets.length === 1 ? embeddedPrivyWallets[0] : null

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
      const canonicalWallet = resolveVerifiedPrimaryPrivyEvmWallet(
        overview.data.externalAccounts,
      )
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

  if (canonical.isLoading || !canonical.isAuthenticated) {
    return children
  }

  // Device unlock must happen before migration/linking UI. This does not bypass
  // canonical authority: after unlock the gate resumes and remains fail-closed.
  if (!hasLocalPin || isLocalWalletLocked) {
    return children
  }

  if (overview.isPending) {
    return (
      <GateShell
        badge="Identidad canónica"
        title="Verificando tu CTG One Wallet"
        detail="Estamos consultando el registro canónico antes de habilitar la experiencia de wallet."
      >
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
        <Button
          label="Volver a verificar"
          variant="ghost"
          loading={overview.isFetching}
          onClick={() => { void overview.refetch() }}
        />
      </GateShell>
    )
  }

  if (overview.data.identity?.status === 'verified') {
    if (!privyReady) {
      return (
        <GateShell
          badge="Custodia Privy"
          title="Preparando la wallet segura"
          detail="La identidad CTG One ya está verificada. Esperamos a que el proveedor de custodia confirme la sesión derivada antes de continuar."
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: T.w40, fontSize: fs.sm }}>
            <Spinner size={18} />
            Inicializando custodia…
          </div>
        </GateShell>
      )
    }

    if (!privyAuthenticated) {
      return (
        <GateShell
          badge="Firma bloqueada"
          title="La identidad está vinculada, pero la custodia no está disponible"
          detail="No se habilitará una wallet alternativa ni se creará una nueva automáticamente. Verifica la configuración de custom auth de Privy antes de operar."
        >
          <Button
            label="Revisar estado canónico"
            variant="ghost"
            loading={overview.isFetching}
            onClick={() => { void overview.refetch() }}
          />
        </GateShell>
      )
    }

    if (verificationIssue) {
      return (
        <GateShell
          badge={verificationIssue.operatorReview ? 'Revisión manual' : 'Fail closed'}
          title={verificationIssue.title}
          detail={verificationIssue.detail}
        >
          <p style={{ margin: '0 0 16px', color: T.w25, fontSize: fs.xs }}>
            Código: {verificationIssue.code}
          </p>
          <ReadinessChecklist readiness={parityReadiness} />
        </GateShell>
      )
    }

    return children
  }

  if (overview.data.identity?.status === 'revoked') {
    return (
      <GateShell
        badge="Revisión manual"
        title="La vinculación de wallet está revocada"
        detail="Una identidad revocada no puede reactivarse desde el cliente. Se requiere revisión de operador antes de cualquier nueva vinculación o firma."
      />
    )
  }

  if (overview.data.identity?.linkMode === 'new') {
    return (
      <GateShell
        badge="Aprovisionamiento pendiente"
        title="La cuenta requiere un flujo de wallet nueva"
        detail="Esta fase no crea wallets nuevas. El aprovisionamiento será un flujo explícito separado; nunca se usará como fallback frente a una migración legacy."
      />
    )
  }

  if (!identityLink.featureEnabled) {
    return (
      <GateShell
        badge="Vinculación en validación"
        title="CTG Wallet está protegido; la vinculación final sigue en validación"
        detail="Tu cuenta CTG One y el PIN local ya fueron validados. La Wallet permanecerá en modo seguro hasta que CTG One confirme Privy, la identidad canónica y el inventario legacy. No se asociará ni reasignará una dirección sin evidencia verificable."
      >
        <ReadinessChecklist readiness={parityReadiness} />
      </GateShell>
    )
  }

  if (identityLink.error) {
    const issue = issueFromError(identityLink.error)
    return (
      <GateShell
        badge={issue.operatorReview ? 'Revisión manual' : 'Vinculación detenida'}
        title={issue.title}
        detail={issue.detail}
      >
        <p style={{ margin: '0 0 16px', color: T.w25, fontSize: fs.xs }}>
          Código: {issue.code}
        </p>
        <ReadinessChecklist readiness={parityReadiness} />
        {!issue.operatorReview ? (
          <div style={{ marginTop: 16 }}>
            <Button
              label="Volver a verificar"
              variant="ghost"
              onClick={() => {
                identityLink.reset()
                void overview.refetch()
              }}
            />
          </div>
        ) : null}
      </GateShell>
    )
  }

  return (
    <GateShell
      badge="Wallet legacy"
      title="Vincula tu wallet existente"
      detail="CTG One verificará la sesión Supabase, el token de identidad Privy y la evidencia legacy almacenada en servidor. La app no enviará una dirección de wallet ni podrá sustituir la registrada."
    >
      <ReadinessChecklist readiness={parityReadiness} />
      <div style={{ marginTop: 16 }}>
        <Button
          label="Vincular wallet existente"
          disabled={!identityLink.canLink}
          loading={identityLink.isPending}
          onClick={() => identityLink.mutate('legacy_preserve')}
        />
      </div>
      {!identityLink.canLink ? (
        <p style={{ margin: '12px 0 0', color: T.w25, fontSize: fs.xs, lineHeight: 1.5 }}>
          Se requiere la sesión Privy derivada de CTG One y un token de identidad disponible antes de continuar.
        </p>
      ) : null}
    </GateShell>
  )
}
