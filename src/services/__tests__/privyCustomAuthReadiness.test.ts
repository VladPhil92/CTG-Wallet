import { describe, expect, it } from 'vitest'
import { inspectCanonicalSupabaseJwtForPrivy } from '../privyCustomAuthReadiness'

const USER_ID = '11111111-1111-4111-8111-111111111111'
const SUPABASE_URL = 'https://example.supabase.co'
const NOW = 1_800_000_000_000

function encodeSegment(value: unknown) {
  return btoa(JSON.stringify(value))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
}

function token(overrides: {
  header?: Record<string, unknown>
  payload?: Record<string, unknown>
} = {}) {
  const header = { alg: 'ES256', typ: 'JWT', ...overrides.header }
  const payload = {
    sub: USER_ID,
    iss: `${SUPABASE_URL}/auth/v1`,
    aud: 'authenticated',
    exp: Math.floor(NOW / 1000) + 3600,
    ...overrides.payload,
  }
  return `${encodeSegment(header)}.${encodeSegment(payload)}.signature`
}

describe('Privy custom-auth Supabase JWT readiness', () => {
  it('accepts the canonical asymmetric Supabase JWT shape', () => {
    expect(inspectCanonicalSupabaseJwtForPrivy({
      token: token(),
      canonicalUserId: USER_ID,
      supabaseUrl: `${SUPABASE_URL}/`,
      nowMs: NOW,
    })).toEqual({ ready: true, code: 'ready' })
  })

  it('rejects legacy symmetric signing before Privy linking', () => {
    expect(inspectCanonicalSupabaseJwtForPrivy({
      token: token({ header: { alg: 'HS256' } }),
      canonicalUserId: USER_ID,
      supabaseUrl: SUPABASE_URL,
      nowMs: NOW,
    }).code).toBe('jwt-alg-unsupported')
  })

  it('rejects a token for a different canonical CTG One user', () => {
    expect(inspectCanonicalSupabaseJwtForPrivy({
      token: token({ payload: { sub: '22222222-2222-4222-8222-222222222222' } }),
      canonicalUserId: USER_ID,
      supabaseUrl: SUPABASE_URL,
      nowMs: NOW,
    }).code).toBe('jwt-subject-mismatch')
  })

  it('rejects issuer or audience drift', () => {
    expect(inspectCanonicalSupabaseJwtForPrivy({
      token: token({ payload: { iss: 'https://other.supabase.co/auth/v1' } }),
      canonicalUserId: USER_ID,
      supabaseUrl: SUPABASE_URL,
      nowMs: NOW,
    }).code).toBe('jwt-issuer-mismatch')

    expect(inspectCanonicalSupabaseJwtForPrivy({
      token: token({ payload: { aud: 'other' } }),
      canonicalUserId: USER_ID,
      supabaseUrl: SUPABASE_URL,
      nowMs: NOW,
    }).code).toBe('jwt-audience-mismatch')
  })

  it('rejects missing, malformed and expired tokens fail-closed', () => {
    expect(inspectCanonicalSupabaseJwtForPrivy({
      token: null,
      canonicalUserId: USER_ID,
      supabaseUrl: SUPABASE_URL,
      nowMs: NOW,
    }).code).toBe('canonical-token-missing')

    expect(inspectCanonicalSupabaseJwtForPrivy({
      token: 'not-a-jwt',
      canonicalUserId: USER_ID,
      supabaseUrl: SUPABASE_URL,
      nowMs: NOW,
    }).code).toBe('jwt-malformed')

    expect(inspectCanonicalSupabaseJwtForPrivy({
      token: token({ payload: { exp: Math.floor(NOW / 1000) - 1 } }),
      canonicalUserId: USER_ID,
      supabaseUrl: SUPABASE_URL,
      nowMs: NOW,
    }).code).toBe('jwt-expired')
  })
})
