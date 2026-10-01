import { useMemo, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/primitives'
import { T, br, fs } from '@/components/ui/tokens'
import { useCanonicalWalletIdentityLink } from '@/hooks/useCanonicalWalletIdentityLink'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import { useCanonicalAuth } from '@/providers/CanonicalAuthProvider'
import { hasPin } from '@/services/securityService'
import { useWalletStore } from '@/store/walletStore'
import { CanonicalWalletIdentityGate as StrictCanonicalWalletIdentityGate } from './CanonicalWalletIdentityGate'

interface Props {
  children: ReactNode
}

const TERMINAL_IDENTITY_CODES = new Set([
  'WALLET_IDENTITY_CONFLICT',
  'LEGACY_WALLET_MISMATCH',
  'CANONICAL_WALLET_AMBIGUOUS',
  'LEGACY_MIGRATION_EVIDENCE_REQUIRED',
  'LEGACY_PROVIDER_IDENTITY_MISMATCH',
  'LEGACY_EMBEDDED_WALLET_AMBIGUOUS',
  'WALLET_IDENTITY_PROOF_CANONICAL_USER_MISMATCH',
  'WALLET_IDENTITY_PROOF_WALLET_MISMATCH',
  'WALLET_IDENTITY_PROOF_LINK_MODE_MISMATCH',
  'WALLET_IDENTITY_PROOF_LEGACY_MISMATCH',
  'WALLET_IDENTITY_PROOF_PRIVY_PRINCIPAL_MISMATCH',
])

function errorCode(error: unknown): string | null {
  return typeof error === 'object'
    && error !== null
    && 'code' in error
    && typeof error.code === 'string'
    ? error.code
    : null
}

/**
 * Read-only recovery facade around the strict canonical identity gate.
 *
 * A resumable legacy-linking failure must never turn into an account-access
 * outage. CTG One's canonical overview remains readable while the identity is
 * pending, but asset authority stays non-executable until the server reports a
 * verified identity. Deterministic conflicts, revoked links and every verified
 * identity continue through the original strict proof gate unchanged.
 */
export function CanonicalWalletIdentityGate({ children }: Props) {
  const canonical = useCanonicalAuth()
  const isLocalWalletLocked = useWalletStore((state) => state.isLocked)
  const localPinPresent = hasPin()
  const overview = useCanonicalWalletOverview({
    enabled: localPinPresent && !isLocalWalletLocked,
  })
  const identityLink = useCanonicalWalletIdentityLink()
  const [noticeDismissed, setNoticeDismissed] = useState(false)

  const code = errorCode(identityLink.error)
  const terminalError = Boolean(code && TERMINAL_IDENTITY_CODES.has(code))
  const identityStatus = overview.data?.identity?.status ?? null

  const readOnlyEligible = useMemo(() => (
    canonical.isAuthenticated
    && Boolean(canonical.user)
    && localPinPresent
    && !isLocalWalletLocked
    && Boolean(overview.data)
    && !overview.error
    && identityStatus !== 'verified'
    && identityStatus !== 'revoked'
    && !terminalError
  ), [
    canonical.isAuthenticated,
    canonical.user,
    identityStatus,
    isLocalWalletLocked,
    localPinPresent,
    overview.data,
    overview.error,
    terminalError,
  ])

  if (!readOnlyEligible) {
    return (
      <StrictCanonicalWalletIdentityGate>
        {children}
      </StrictCanonicalWalletIdentityGate>
    )
  }

  const resume = async () => {
    setNoticeDismissed(false)
    const refreshed = await overview.refetch()
    if (refreshed.data?.identity?.status === 'verified') return
    identityLink.mutate('legacy_preserve')
  }

  const title = identityLink.isPending
    ? identityLink.progressLabel
    : code
      ? 'Vinculación pendiente · Wallet disponible en modo lectura'
      : 'Wallet disponible · Vinculación Privy pendiente'

  return (
    <>
      {children}
      {!noticeDismissed ? (
        <aside
          data-ctg-wallet-identity-readonly="true"
          data-ctg-wallet-identity-error={code ?? 'pending'}
          style={{
            position: 'absolute',
            zIndex: 90,
            left: 12,
            right: 12,
            top: 52,
            border: `1px solid ${T.brdA}`,
            borderRadius: br.md,
            padding: 12,
            background: 'rgba(15, 15, 13, 0.96)',
            boxShadow: '0 12px 32px rgba(0,0,0,0.42)',
            backdropFilter: 'blur(12px)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'start', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ color: T.gold, fontSize: fs.xs, fontWeight: 800, letterSpacing: '.06em' }}>
                MODO LECTURA SEGURO
              </div>
              <div style={{ marginTop: 5, color: T.w, fontSize: fs.sm, fontWeight: 700, lineHeight: 1.35 }}>
                {title}
              </div>
              <div style={{ marginTop: 5, color: T.w40, fontSize: fs.xs, lineHeight: 1.45 }}>
                Puedes consultar saldo, portafolio e historial. Envíos, firma y demás movimientos crypto permanecen cerrados hasta que CTG One certifique la identidad canónica.
                {code ? ` Código: ${code}.` : ''}
              </div>
            </div>
            <button
              type="button"
              aria-label="Ocultar aviso de identidad"
              onClick={() => setNoticeDismissed(true)}
              style={{
                border: 0,
                background: 'transparent',
                color: T.w40,
                cursor: 'pointer',
                fontSize: 18,
                lineHeight: 1,
                padding: 2,
              }}
            >
              ×
            </button>
          </div>
          <div style={{ marginTop: 10, display: 'flex', gap: 8 }}>
            <Button
              label={identityLink.isPending ? identityLink.progressLabel : 'Reanudar vinculación'}
              variant="ghost"
              loading={identityLink.isPending || overview.isFetching}
              disabled={identityLink.isPending}
              onClick={() => { void resume() }}
            />
          </div>
        </aside>
      ) : null}
    </>
  )
}
