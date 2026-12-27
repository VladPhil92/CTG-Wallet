import type { PrivyCustomAuthReadinessCode } from '@/services/privyCustomAuthReadiness'

export type ServerReadinessState =
  | {
      key: string
      status: 'ready'
      certifiedAt: number
      expiresAt: number
      /** False serves the wallet but keeps the linking ceremony closed. */
      identityLinkAllowed: boolean
    }
  | { key: string; status: 'blocked' | 'error'; code: string }

export type ReadinessGateVerdict =
  | 'serve'
  | 'certifying'
  | 'jwt-blocked'
  | 'server-blocked'

/**
 * How long a previously certified boundary keeps serving the wallet while a
 * re-certification has neither succeeded nor returned a verdict.
 *
 * Re-certification is two sequential round trips to CTG One, each of which
 * itself fans out to the Supabase JWKS, the Privy verifier, the Privy user
 * registry and the identity tables. Blanking the certified state the moment it
 * goes stale unmounted the entire wallet — including an open Privy OTP modal
 * and the in-flight linking mutation — whenever that round trip ran long,
 * which restarted the ceremony and made linking unfinishable. A ceremony takes
 * tens of seconds of human typing, so the gate holds its last verdict across
 * that window and only reopens on a definite blocked/error verdict.
 */
export const CANARY_CERTIFICATION_GRACE_MS = 120_000

/**
 * The only JWT readiness state a certified boundary may keep serving through.
 *
 * Supabase drops the canonical token for an instant while it rotates it, which
 * is indistinguishable from "not ready" to a synchronous inspection. Every
 * other code is a definite contract violation — a subject, issuer or audience
 * mismatch, an unsupported algorithm, a malformed or expired token — and those
 * must still fail closed at once: a subject mismatch in particular means the
 * token belongs to a different person, which is precisely what this gate
 * exists to stop from reaching a wallet.
 */
const TRANSIENT_JWT_READINESS_CODES = new Set<PrivyCustomAuthReadinessCode>([
  'canonical-token-missing',
])

/**
 * Decides what the readiness boundary renders for a given certification state.
 *
 * Serving is what keeps the wallet — and any Privy ceremony running inside it —
 * mounted, so only a state that carries its own verdict may stop serving a user
 * already certified: a token that is merely mid-rotation, or a certification
 * that is merely stale, must not.
 */
export function readinessGateVerdict(params: {
  state: ServerReadinessState | null
  requestKey: string
  jwtReady: boolean
  jwtCode: PrivyCustomAuthReadinessCode
}): ReadinessGateVerdict {
  const { state, requestKey, jwtReady, jwtCode } = params
  const certified = state?.status === 'ready' && state.key === requestKey
  const rotating = TRANSIENT_JWT_READINESS_CODES.has(jwtCode)

  if (!jwtReady && !(certified && rotating)) return 'jwt-blocked'
  if (!state || state.key !== requestKey) return 'certifying'
  if (state.status === 'blocked' || state.status === 'error') return 'server-blocked'
  return 'serve'
}

/**
 * True once a certification is old enough that the boundary stops trusting it
 * even though no re-certification has returned a verdict.
 */
export function hasCertificationLapsed(
  state: ServerReadinessState | null,
  now: number,
): boolean {
  return (
    state?.status === 'ready'
    && state.certifiedAt + CANARY_CERTIFICATION_GRACE_MS <= now
  )
}
