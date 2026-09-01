export type PrivyCustomAuthReadinessCode =
  | 'ready'
  | 'canonical-token-missing'
  | 'jwt-malformed'
  | 'jwt-alg-unsupported'
  | 'jwt-subject-mismatch'
  | 'jwt-issuer-mismatch'
  | 'jwt-audience-mismatch'
  | 'jwt-expired'

export type PrivyCustomAuthReadiness = {
  ready: boolean
  code: PrivyCustomAuthReadinessCode
}

type JwtHeader = {
  alg?: unknown
}

type JwtPayload = {
  sub?: unknown
  iss?: unknown
  aud?: unknown
  exp?: unknown
}

const SUPPORTED_SUPABASE_JWT_ALGORITHMS = new Set(['ES256', 'RS256'])

function decodeJwtSegment<T>(segment: string): T | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=')
    const binary = atob(padded)
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(bytes)) as T
  } catch {
    return null
  }
}

function audienceIncludesAuthenticated(audience: unknown): boolean {
  if (typeof audience === 'string') return audience === 'authenticated'
  return Array.isArray(audience) && audience.some((value) => value === 'authenticated')
}

/**
 * Client-side readiness check only. This never verifies JWT authenticity and
 * never establishes wallet authority. Supabase and Privy still perform the
 * cryptographic verification; CTG One independently verifies the resulting
 * Privy identity token before persisting a canonical wallet relationship.
 */
export function inspectCanonicalSupabaseJwtForPrivy(input: {
  token: string | null | undefined
  canonicalUserId: string | null | undefined
  supabaseUrl: string | null | undefined
  nowMs?: number
}): PrivyCustomAuthReadiness {
  const { token, canonicalUserId, supabaseUrl, nowMs = Date.now() } = input
  if (!token) return { ready: false, code: 'canonical-token-missing' }

  const segments = token.trim().split('.')
  if (segments.length !== 3 || !segments[0] || !segments[1] || !segments[2]) {
    return { ready: false, code: 'jwt-malformed' }
  }

  const header = decodeJwtSegment<JwtHeader>(segments[0])
  const payload = decodeJwtSegment<JwtPayload>(segments[1])
  if (!header || !payload) return { ready: false, code: 'jwt-malformed' }

  if (typeof header.alg !== 'string' || !SUPPORTED_SUPABASE_JWT_ALGORITHMS.has(header.alg)) {
    return { ready: false, code: 'jwt-alg-unsupported' }
  }

  if (!canonicalUserId || payload.sub !== canonicalUserId) {
    return { ready: false, code: 'jwt-subject-mismatch' }
  }

  const normalizedSupabaseUrl = supabaseUrl?.trim().replace(/\/+$/, '') ?? ''
  const expectedIssuer = normalizedSupabaseUrl ? `${normalizedSupabaseUrl}/auth/v1` : ''
  if (!expectedIssuer || payload.iss !== expectedIssuer) {
    return { ready: false, code: 'jwt-issuer-mismatch' }
  }

  if (!audienceIncludesAuthenticated(payload.aud)) {
    return { ready: false, code: 'jwt-audience-mismatch' }
  }

  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp * 1000 <= nowMs) {
    return { ready: false, code: 'jwt-expired' }
  }

  return { ready: true, code: 'ready' }
}
