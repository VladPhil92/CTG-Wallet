import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getIdentityToken,
  useIdentityToken,
  useLinkJwtAccount,
  useLogin,
  usePrivy,
  useUser,
} from '@privy-io/react-auth'
import { useCanonicalAuth } from '@/providers/CanonicalAuthProvider'
import { bootstrapCanonicalLegacyWalletIdentity } from '@/services/canonicalLegacyWalletClaimApi'
import {
  CanonicalWalletApiError,
  linkCanonicalWalletIdentity,
  type CanonicalWalletIdentityLinkMode,
} from '@/services/canonicalWalletApi'
import { CANONICAL_WALLET_QUERY_KEY } from './useCanonicalWalletOverview'

const LEGACY_PRIVY_LOGIN_TIMEOUT_MS = 5 * 60 * 1000
const IDENTITY_TOKEN_CONVERGENCE_TIMEOUT_MS = 30 * 1000
const IDENTITY_TOKEN_REFRESH_INTERVAL_MS = 750

type LegacyLoginCompletion = {
  privyUserId: string
  isNewUser: boolean
}

type PendingLegacyLogin = {
  resolve: (value: LegacyLoginCompletion) => void
  reject: (error: Error) => void
  timeoutId: ReturnType<typeof setTimeout>
}

type CustomAuthRelationshipState = 'missing' | 'matched' | 'conflict'

export type CanonicalWalletIdentityLinkPhase =
  | 'idle'
  | 'authenticating_privy'
  | 'linking_custom_auth'
  | 'refreshing_privy_identity'
  | 'persisting_canonical_identity'
  | 'refreshing_canonical_read_model'
  | 'complete'

const PHASE_LABELS: Record<CanonicalWalletIdentityLinkPhase, string> = {
  idle: 'Vincular wallet existente',
  authenticating_privy: 'Verificando cuenta con Privy…',
  linking_custom_auth: 'Vinculando identidad CTG One…',
  refreshing_privy_identity: 'Actualizando identidad segura…',
  persisting_canonical_identity: 'Registrando wallet canónica…',
  refreshing_canonical_read_model: 'Comprobando paridad Web ↔ PWA…',
  complete: 'Wallet vinculada correctamente',
}

function wait(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms))
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const segments = token.trim().split('.')
    if (segments.length !== 3 || !segments[1]) return null

    const normalized = segments[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=')
    const binary = atob(padded)
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    const payload = JSON.parse(new TextDecoder().decode(bytes)) as unknown
    return payload && typeof payload === 'object' && !Array.isArray(payload)
      ? payload as Record<string, unknown>
      : null
  } catch {
    return null
  }
}

function readCustomAuthRelationshipState(
  user: unknown,
  canonicalUserId: string,
): CustomAuthRelationshipState {
  if (!user || typeof user !== 'object' || Array.isArray(user) || !('linkedAccounts' in user)) {
    return 'missing'
  }

  const linkedAccounts = user.linkedAccounts
  if (!Array.isArray(linkedAccounts)) return 'missing'

  const customAuthAccounts = linkedAccounts.filter(
    (account): account is Record<string, unknown> =>
      Boolean(account) &&
      typeof account === 'object' &&
      !Array.isArray(account) &&
      account.type === 'custom_auth',
  )

  if (customAuthAccounts.length === 0) return 'missing'
  if (customAuthAccounts.length !== 1) return 'conflict'

  const customUserId =
    customAuthAccounts[0].customUserId ?? customAuthAccounts[0].custom_user_id

  return customUserId === canonicalUserId ? 'matched' : 'conflict'
}

/**
 * Client-side sequencing check only. This never establishes authority: CTG One
 * still verifies the ES256 signature, issuer, audience, token age, custom-auth
 * relationship and embedded wallet server-side before persisting identity.
 */
function identityTokenContainsCanonicalRelationship(
  token: string,
  canonicalUserId: string,
  expectedPrivyUserId: string,
): boolean {
  const payload = decodeJwtPayload(token)
  if (!payload || payload.sub !== expectedPrivyUserId || typeof payload.linked_accounts !== 'string') {
    return false
  }

  try {
    const linkedAccounts = JSON.parse(payload.linked_accounts) as unknown
    if (!Array.isArray(linkedAccounts)) return false

    const customUserIds = linkedAccounts
      .filter((account): account is Record<string, unknown> =>
        Boolean(account) && typeof account === 'object' && !Array.isArray(account) && account.type === 'custom_auth')
      .map((account) => account.custom_user_id ?? account.customUserId)
      .filter((value): value is string => typeof value === 'string')

    return customUserIds.length === 1 && customUserIds[0] === canonicalUserId
  } catch {
    return false
  }
}

/**
 * Explicit trusted identity-link mutation for CTG One Wallet.
 *
 * New identities continue to require an already-derived Privy custom-auth
 * session. Legacy preservation is different: before a canonical identity exists
 * we deliberately authenticate the historical Privy account with signup disabled,
 * wait for Privy's real onComplete event, attach the CTG One JWT to that same
 * principal via useLinkJwtAccount, refresh Privy's signed identity token until
 * the new relationship is visible, and let CTG One derive/persist wallet evidence.
 * The browser never submits a wallet address or provider principal as authority.
 */
export function useCanonicalWalletIdentityLink() {
  const canonical = useCanonicalAuth()
  const {
    ready: privyReady,
    authenticated: privyAuthenticated,
    logout,
  } = usePrivy()
  const { identityToken } = useIdentityToken()
  const { refreshUser } = useUser()
  const { linkWithCustomJwt } = useLinkJwtAccount()
  const queryClient = useQueryClient()
  const pendingLegacyLoginRef = useRef<PendingLegacyLogin | null>(null)
  const [phase, setPhase] = useState<CanonicalWalletIdentityLinkPhase>('idle')

  const settleLegacyLogin = (result: { value?: LegacyLoginCompletion; error?: Error }) => {
    const pending = pendingLegacyLoginRef.current
    if (!pending) return

    clearTimeout(pending.timeoutId)
    pendingLegacyLoginRef.current = null
    if (result.error) pending.reject(result.error)
    else if (result.value) pending.resolve(result.value)
  }

  const { login } = useLogin({
    onComplete: ({ user, isNewUser }) => {
      settleLegacyLogin({
        value: {
          privyUserId: user.id,
          isNewUser,
        },
      })
    },
    onError: () => {
      settleLegacyLogin({
        error: new CanonicalWalletApiError('LEGACY_PRIVY_LOGIN_FAILED', 401),
      })
    },
  })

  const featureEnabled =
    import.meta.env.VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED === 'true' &&
    import.meta.env.VITE_PRIVY_JWT_AUTH_ENABLED === 'true'

  const authenticateHistoricalPrivyIdentity = async (): Promise<LegacyLoginCompletion> => {
    if (pendingLegacyLoginRef.current) {
      throw new CanonicalWalletApiError('LEGACY_PRIVY_LOGIN_IN_PROGRESS', 409)
    }

    const completion = new Promise<LegacyLoginCompletion>((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        if (!pendingLegacyLoginRef.current) return
        pendingLegacyLoginRef.current = null
        reject(new CanonicalWalletApiError('LEGACY_PRIVY_LOGIN_TIMEOUT', 408))
      }, LEGACY_PRIVY_LOGIN_TIMEOUT_MS)

      pendingLegacyLoginRef.current = { resolve, reject, timeoutId }
    })

    try {
      // Privy's modal login method returns immediately. The authoritative client
      // completion signal is useLogin.onComplete, which resolves `completion`.
      login({
        loginMethods: ['email', 'google', 'apple', 'wallet'],
        disableSignup: true,
      })
    } catch {
      settleLegacyLogin({
        error: new CanonicalWalletApiError('LEGACY_PRIVY_LOGIN_FAILED', 401),
      })
    }

    return completion
  }

  const getConvergedIdentityToken = async (
    canonicalUserId: string,
    expectedPrivyUserId: string,
  ): Promise<string> => {
    const deadline = Date.now() + IDENTITY_TOKEN_CONVERGENCE_TIMEOUT_MS
    let refreshFailed = false

    while (Date.now() <= deadline) {
      try {
        const refreshedUser = await refreshUser()
        if (refreshedUser.id !== expectedPrivyUserId) {
          throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
        }

        const relationship = readCustomAuthRelationshipState(refreshedUser, canonicalUserId)
        if (relationship === 'conflict') {
          throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
        }

        const candidate = await getIdentityToken()
        if (
          candidate &&
          identityTokenContainsCanonicalRelationship(
            candidate,
            canonicalUserId,
            expectedPrivyUserId,
          )
        ) {
          return candidate
        }
      } catch (error) {
        if (error instanceof CanonicalWalletApiError) throw error
        refreshFailed = true
      }

      const remaining = deadline - Date.now()
      if (remaining <= 0) break
      await wait(Math.min(IDENTITY_TOKEN_REFRESH_INTERVAL_MS, remaining))
    }

    throw new CanonicalWalletApiError(
      refreshFailed ? 'PRIVY_IDENTITY_REFRESH_FAILED' : 'PRIVY_IDENTITY_RELATIONSHIP_PENDING',
      409,
    )
  }

  const mutation = useMutation({
    mutationFn: async (linkMode: CanonicalWalletIdentityLinkMode) => {
      if (!featureEnabled) {
        throw new CanonicalWalletApiError('WALLET_IDENTITY_LINK_DISABLED', 503)
      }
      if (!canonical.isAuthenticated || !canonical.user) {
        throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)
      }
      if (!privyReady) {
        throw new CanonicalWalletApiError('PRIVY_SESSION_REQUIRED', 401)
      }

      const accessToken = await canonical.getAccessToken()
      if (!accessToken) {
        throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)
      }

      if (linkMode === 'legacy_preserve') {
        // Never let a stale/custom-auth session become historical provenance.
        // The legacy account must be re-authenticated explicitly and signup is
        // disabled so this ceremony cannot create a replacement Privy identity.
        if (privyAuthenticated) await logout()

        setPhase('authenticating_privy')
        const legacyLogin = await authenticateHistoricalPrivyIdentity()
        if (legacyLogin.isNewUser) {
          await logout()
          throw new CanonicalWalletApiError('LEGACY_PRIVY_IDENTITY_NOT_FOUND', 409)
        }

        // Resume safely after a partially completed previous attempt. Privy can
        // already contain the CTG One custom_auth account even when the canonical
        // bootstrap never reached CTG One. In that case re-linking is both
        // unnecessary and can surface a provider duplicate-account error.
        let historicalUser
        try {
          historicalUser = await refreshUser()
        } catch {
          throw new CanonicalWalletApiError('PRIVY_IDENTITY_REFRESH_FAILED', 409)
        }
        if (historicalUser.id !== legacyLogin.privyUserId) {
          await logout()
          throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
        }

        const existingRelationship = readCustomAuthRelationshipState(
          historicalUser,
          canonical.user.id,
        )
        if (existingRelationship === 'conflict') {
          await logout()
          throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
        }

        if (existingRelationship === 'missing') {
          // Attach the canonical CTG One UUID only after Privy has positively
          // completed the historical-account login ceremony. If the provider
          // reports an error after committing the link, recover by refreshing
          // the same Privy principal and accepting only the exact CTG One UUID.
          setPhase('linking_custom_auth')
          try {
            const { user: linkedUser } = await linkWithCustomJwt(accessToken)
            if (linkedUser.id !== legacyLogin.privyUserId) {
              await logout()
              throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
            }

            const linkedRelationship = readCustomAuthRelationshipState(
              linkedUser,
              canonical.user.id,
            )
            if (linkedRelationship === 'conflict') {
              await logout()
              throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
            }
          } catch (error) {
            if (error instanceof CanonicalWalletApiError) throw error

            let recoveredUser
            try {
              recoveredUser = await refreshUser()
            } catch {
              throw new CanonicalWalletApiError('PRIVY_CUSTOM_AUTH_LINK_FAILED', 409)
            }

            if (recoveredUser.id !== legacyLogin.privyUserId) {
              await logout()
              throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
            }

            const recoveredRelationship = readCustomAuthRelationshipState(
              recoveredUser,
              canonical.user.id,
            )
            if (recoveredRelationship === 'conflict') {
              await logout()
              throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)
            }
            if (recoveredRelationship !== 'matched') {
              throw new CanonicalWalletApiError('PRIVY_CUSTOM_AUTH_LINK_FAILED', 409)
            }
          }
        }

        // Account linking issues a new identity token. Refresh and wait for the
        // signed custom_auth relationship to become visible before calling CTG
        // One, avoiding a race against a stale pre-link identity token. The wait
        // is time-bounded but long enough for real provider propagation.
        setPhase('refreshing_privy_identity')
        const refreshedIdentityToken = await getConvergedIdentityToken(
          canonical.user.id,
          legacyLogin.privyUserId,
        )

        setPhase('persisting_canonical_identity')
        await bootstrapCanonicalLegacyWalletIdentity(
          accessToken,
          refreshedIdentityToken,
        )
        return
      }

      if (!privyAuthenticated) {
        throw new CanonicalWalletApiError('PRIVY_SESSION_REQUIRED', 401)
      }
      if (!identityToken) {
        throw new CanonicalWalletApiError('PRIVY_IDENTITY_TOKEN_REQUIRED', 401)
      }

      await linkCanonicalWalletIdentity(
        accessToken,
        identityToken,
        linkMode,
      )
    },
    retry: false,
    onSuccess: async () => {
      // The mutation response itself never grants signing authority. Refresh the
      // server read model; useWalletSigner still fails closed until that model
      // reports exactly one verified primary Privy EVM account.
      setPhase('refreshing_canonical_read_model')
      await queryClient.invalidateQueries({ queryKey: CANONICAL_WALLET_QUERY_KEY })
      await queryClient.refetchQueries({ queryKey: CANONICAL_WALLET_QUERY_KEY })
      setPhase('complete')
    },
    onError: () => {
      setPhase('idle')
    },
  })

  return {
    ...mutation,
    featureEnabled,
    phase,
    progressLabel: PHASE_LABELS[phase],
    // Legacy claim can begin before a Privy session exists. The one-time login,
    // JWT linkage and identity-token bootstrap all occur inside the explicit
    // mutation after the user presses the existing confirmation button.
    canLink:
      featureEnabled &&
      canonical.isAuthenticated &&
      privyReady,
  }
}
