const CHECKPOINT_VERSION = 'ctg-wallet-legacy-link-v1' as const
export const LEGACY_IDENTITY_CHECKPOINT_KEY = 'ctg.wallet.legacy-link-checkpoint.v1'
export const LEGACY_IDENTITY_CHECKPOINT_TTL_MS = 10 * 60 * 1000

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
 */
export async function armLegacyIdentityCheckpoint(
  canonicalUserId: string,
  storage: StorageLike | null = sessionStorageOrNull(),
  now = Date.now(),
): Promise<boolean> {
  if (!storage) return false
  const fingerprint = await canonicalFingerprint(canonicalUserId)
  if (!fingerprint) return false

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

  let checkpoint: LegacyIdentityCheckpoint | null = null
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
  if (!storage) return
  try {
    storage.removeItem(LEGACY_IDENTITY_CHECKPOINT_KEY)
  } catch {
    // Browser storage can be unavailable in hardened/private contexts. The
    // checkpoint is only a recovery aid, never a security or authority source.
  }
}
