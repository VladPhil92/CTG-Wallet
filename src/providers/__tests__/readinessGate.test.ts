import { describe, expect, it } from 'vitest'
import {
  CANARY_CERTIFICATION_GRACE_MS,
  hasCertificationLapsed,
  readinessGateVerdict,
  type ServerReadinessState,
} from '../readinessGate'

const USER = 'ctg-user-1'
const GRACE_MS = CANARY_CERTIFICATION_GRACE_MS

function certified(overrides: Partial<Extract<ServerReadinessState, { status: 'ready' }>> = {}) {
  const certifiedAt = overrides.certifiedAt ?? 1_000
  return {
    key: USER,
    status: 'ready' as const,
    certifiedAt,
    expiresAt: certifiedAt + 30_000,
    identityLinkAllowed: true,
    ...overrides,
  }
}

describe('readinessGateVerdict', () => {
  it('serves the wallet once the boundary is certified for this user', () => {
    expect(
      readinessGateVerdict({ state: certified(), requestKey: USER, jwtReady: true, jwtCode: 'ready' }),
    ).toBe('serve')
  })

  it('keeps serving while the canonical access token is mid-rotation', () => {
    // Supabase drops the token for an instant when it rotates it. Re-blocking
    // here would unmount an in-flight Privy OTP ceremony and restart it.
    expect(
      readinessGateVerdict({
        state: certified(),
        requestKey: USER,
        jwtReady: false,
        jwtCode: 'canonical-token-missing',
      }),
    ).toBe('serve')
  })

  it.each([
    'jwt-subject-mismatch',
    'jwt-issuer-mismatch',
    'jwt-audience-mismatch',
    'jwt-alg-unsupported',
    'jwt-malformed',
    'jwt-expired',
  ] as const)('fails closed on %s even when already certified', (jwtCode) => {
    // These are contract violations, not rotation. A subject mismatch means the
    // token belongs to someone else, so serving it would be the exact failure
    // this gate exists to prevent.
    expect(
      readinessGateVerdict({ state: certified(), requestKey: USER, jwtReady: false, jwtCode }),
    ).toBe('jwt-blocked')
  })

  it('blocks a mid-rotation token when nothing has been certified yet', () => {
    expect(
      readinessGateVerdict({
        state: null,
        requestKey: USER,
        jwtReady: false,
        jwtCode: 'canonical-token-missing',
      }),
    ).toBe('jwt-blocked')
  })

  it('certifies before serving anything on a cold boundary', () => {
    expect(
      readinessGateVerdict({ state: null, requestKey: USER, jwtReady: true, jwtCode: 'ready' }),
    ).toBe('certifying')
  })

  it('re-certifies when the canonical user changed', () => {
    expect(
      readinessGateVerdict({
        state: certified({ key: 'ctg-user-2' }),
        requestKey: USER,
        jwtReady: true,
        jwtCode: 'ready',
      }),
    ).toBe('certifying')
  })

  it('does not let a stale certification for another user survive a rotation', () => {
    expect(
      readinessGateVerdict({
        state: certified({ key: 'ctg-user-2' }),
        requestKey: USER,
        jwtReady: false,
        jwtCode: 'canonical-token-missing',
      }),
    ).toBe('jwt-blocked')
  })

  it('fails closed on a definite blocked verdict', () => {
    expect(
      readinessGateVerdict({
        state: { key: USER, status: 'blocked', code: 'IDENTITY_CONVERGENCE_CANARY_ADMIN_ONLY' },
        requestKey: USER,
        jwtReady: true,
        jwtCode: 'ready',
      }),
    ).toBe('server-blocked')
  })

  it('fails closed on a definite error verdict', () => {
    expect(
      readinessGateVerdict({
        state: { key: USER, status: 'error', code: 'IDENTITY_READINESS_UNAVAILABLE' },
        requestKey: USER,
        jwtReady: true,
        jwtCode: 'ready',
      }),
    ).toBe('server-blocked')
  })
})

describe('hasCertificationLapsed', () => {
  it('does not lapse a certification that is merely stale', () => {
    // A re-certification is two sequential CTG One round trips; a slow one must
    // not blank a ceremony the user is in the middle of completing.
    const state = certified({ certifiedAt: 0 })
    expect(hasCertificationLapsed(state, GRACE_MS - 1)).toBe(false)
    expect(hasCertificationLapsed(state, state.expiresAt + 1)).toBe(false)
  })

  it('lapses once no verdict has landed for the whole grace window', () => {
    expect(hasCertificationLapsed(certified({ certifiedAt: 0 }), GRACE_MS)).toBe(true)
  })

  it('never lapses a state that carries its own verdict', () => {
    expect(
      hasCertificationLapsed(
        { key: USER, status: 'blocked', code: 'IDENTITY_CONVERGENCE_CANARY_ADMIN_ONLY' },
        GRACE_MS * 10,
      ),
    ).toBe(false)
    expect(hasCertificationLapsed(null, GRACE_MS * 10)).toBe(false)
  })
})
