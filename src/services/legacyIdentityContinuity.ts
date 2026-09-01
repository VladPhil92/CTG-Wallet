const CHECKPOINT_VERSION = 'ctg-wallet-legacy-link-v1' as const
export const LEGACY_IDENTITY_CHECKPOINT_KEY = 'ctg.wallet.legacy-link-checkpoint.v1'
export const LEGACY_IDENTITY_CHECKPOINT_TTL_MS = 10 * 60 * 1000
export const LEGACY_IDENTITY_REFRESH_HOLD_QUERY_PARAM = 'ctg_identity_hold_until'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const FINGERPRINT_RE = /^[0-9a-f]{16}$/

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

type LegacyIdentityCheckpoint = {
  version: typeof CHECKPOINT_VERSION
  canonicalFingerprint: string
  issuedAt: number
}

function sessionStorageOrNull(): StorageLike | null {
  try {
    return typeof globalThis.sessionStorage === 'undefined' ? null : globalThis.sessionStorage
  } catch {
    return null
  }
}

function setBrowserRefreshHold(now = Date.now()): void {
  if (typeof window === 'undefined') return

  try {
    const url = new URL(window.location.href)
    url.searchParams.set(
      LEGACY_IDENTITY_REFRESH_HOLD_QUERY_PARAM,
      String(now + LEGACY_IDENTITY_CHECKPOINT_TTL_MS),
    )
    window.history.replaceState(
      window.history.state,
      '',
      `${url.pathname}${url.search}${url.hash}`,
    )
  } catch {
    // The hold is a reload-safety aid only. Identity authority still comes from
    // the signed Privy token and the CTG One server boundary.
  }
}

function clearBrowserRefreshHold(): void {
  if (typeof window === 'undefined') return

  try {
    const url = new URL(window.location.href)
    if (!url.searchParams.has(LEGACY_IDENTITY_REFRESH_HOLD_QUERY_PARAM)) return
    url.searchParams.delete(LEGACY_IDENTITY_REFRESH_HOLD_QUERY_PARAM)
    window.history.replaceState(
      window.history.state,
      '',
      `${url.pathname}${url.search}${url.hash}`,
    )
  } catch {
    // Best effort. An expired hold is ignored by both page and service worker.
  }
}

/**
 * Returns true only for a bounded, unexpired identity-flow reload hold. The URL
 * carries only an expiry timestamp: no CTG user id, Privy DID, wallet address,
 * email, OTP or token is exposed. A forged far-future value cannot suppress PWA
 * security refresh indefinitely because values beyond the checkpoint TTL fail.
 */
export function isLegacyIdentityRefreshHoldActive(
  href: string | null = typeof window === 'undefined' ? null : window.location.href,
  now = Date.now(),
): boolean {
  if (!href) return false

  try {
    const url = new URL(href, 'https://wallet.ctgone.com')
    const raw = url.searchParams.get(LEGACY_IDENTITY_REFRESH_HOLD_QUERY_PARAM)
    if (!raw) return false
    const holdUntil = Number(raw)
    if (!Number.isFinite(holdUntil)) return false
    const remaining = holdUntil - now
    return remaining > 0 && remaining <= LEGACY_IDENTITY_CHECKPOINT_TTL_MS
  } catch {
    return false
  }
}

async function canonicalFingerprint(canonicalUserId: string): Promise<string | null> {
  const normalized = canonicalUserId.trim().toLowerCase()
  if (!UUID_RE.test(normalized) || !globalThis.crypto?.subtle) return null

  try {
    const bytes = new TextEncoder().encode(normalized)
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes)
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 16)
  } catch {
    return null
  }
}

function parseCheckpoint(raw: string | null): LegacyIdentityCheckpoint | null {
  if (!raw) return null

  try {
    const parsed = JSON.parse(raw) as Partial<LegacyIdentityCheckpoint>
    if (
      parsed.version !== CHECKPOINT_VERSION ||
      typeof parsed.canonicalFingerprint !== 'string' ||
      !FINGERPRINT_RE.test(parsed.canonicalFingerprint) ||
      typeof parsed.issuedAt !== 'number' ||
      !Number.isFinite(parsed.issuedAt)
    ) {
      return null
    }

    return {
      version: CHECKPOINT_VERSION,
      canonicalFingerprint: parsed.canonicalFingerprint,
      issuedAt: parsed.issuedAt,
    }
  } catch {
    return null
  }
}

/**
 * Arms a short-lived browser continuity checkpoint immediately before the user
 * authenticates the historical Privy account. The checkpoint is sequencing
 * evidence only: it carries no wallet address, provider principal, token, email
 * or raw CTG One user id and can never establish wallet authority server-side.
 *
 * The same bounded window also marks the current URL so a newly activated PWA
 * worker cannot force-navigate the tab halfway through OTP/custom-auth linking.
 */
export async function armLegacyIdentityCheckpoint(
  canonicalUserId: string,
  storage: StorageLike | null = sessionStorageOrNull(),
  now = Date.now(),
): Promise<boolean> {
  const fingerprint = await canonicalFingerprint(canonicalUserId)
  if (!fingerprint) return false

  setBrowserRefreshHold(now)
  if (!storage) return false

  try {
    storage.setItem(LEGACY_IDENTITY_CHECKPOINT_KEY, JSON.stringify({
      version: CHECKPOINT_VERSION,
      canonicalFingerprint: fingerprint,
      issuedAt: now,
    } satisfies LegacyIdentityCheckpoint))
    return true
  } catch {
    return false
  }
}

/**
 * Returns true only for the same canonical CTG One user and a still-fresh
 * checkpoint. This is intentionally insufficient for authorization: callers
 * must still prove the Privy custom-auth relation and historical wallet through
 * the signed provider identity token and CTG One server boundary.
 */
export async function hasValidLegacyIdentityCheckpoint(
  canonicalUserId: string,
  storage: StorageLike | null = sessionStorageOrNull(),
  now = Date.now(),
): Promise<boolean> {
  if (!storage) return false

  let checkpoint: LegacyIdentityCheckpoint | null
  try {
    checkpoint = parseCheckpoint(storage.getItem(LEGACY_IDENTITY_CHECKPOINT_KEY))
  } catch {
    return false
  }

  if (!checkpoint) {
    clearLegacyIdentityCheckpoint(storage)
    return false
  }

  const age = now - checkpoint.issuedAt
  if (age < 0 || age > LEGACY_IDENTITY_CHECKPOINT_TTL_MS) {
    clearLegacyIdentityCheckpoint(storage)
    return false
  }

  const fingerprint = await canonicalFingerprint(canonicalUserId)
  if (!fingerprint || fingerprint !== checkpoint.canonicalFingerprint) return false
  return true
}

export function clearLegacyIdentityCheckpoint(
  storage: StorageLike | null = sessionStorageOrNull(),
): void {
  clearBrowserRefreshHold()
  if (!storage) return
  try {
    storage.removeItem(LEGACY_IDENTITY_CHECKPOINT_KEY)
  } catch {
    // Browser storage can be unavailable in hardened/private contexts. The
    // checkpoint is only a recovery aid, never a security or authority source.
  }
}
