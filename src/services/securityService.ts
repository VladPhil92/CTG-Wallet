/**
 * Security Service
 *
 * The local device PIN is never stored in plain text. New PINs use PBKDF2-SHA256
 * with a per-device salt. Legacy SHA-256 verifiers are migrated transparently
 * after the next successful verification.
 *
 * Session management: auto-lock after inactivity.
 */

const PIN_HASH_KEY = 'ctg_pin_hash'
const PIN_HASH_VERSION_KEY = 'ctg_pin_hash_version'
const PIN_HASH_VERSION = 'pbkdf2-sha256-v1'
const PIN_FAILURES_KEY = 'ctg_pin_failures'
const PIN_LOCKED_UNTIL_KEY = 'ctg_pin_locked_until'
const PIN_LENGTH = 4
const PIN_MAX_FAILURES = 5
const PIN_LOCKOUT_MS = 5 * 60 * 1000
const PBKDF2_ITERATIONS = 210_000

export interface PinSecurityState {
  failedAttempts: number
  attemptsRemaining: number
  lockedUntil: number | null
  lockRemainingMs: number
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('')
}

async function sha256(text: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(text)
  const hash = await crypto.subtle.digest('SHA-256', data)
  return bytesToHex(new Uint8Array(hash))
}

// Salt per device (stored in localStorage, never synced).
function getDeviceSalt(): string {
  const key = 'ctg_device_salt'
  let salt = localStorage.getItem(key)
  if (!salt) {
    salt = bytesToHex(crypto.getRandomValues(new Uint8Array(16)))
    localStorage.setItem(key, salt)
  }
  return salt
}

async function legacyHashPin(pin: string): Promise<string> {
  const salt = getDeviceSalt()
  return sha256(`${salt}:${pin}:ctgwallet`)
}

export async function hashPin(pin: string): Promise<string> {
  const encoder = new TextEncoder()
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(pin),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const salt = encoder.encode(`ctg-one-wallet:${getDeviceSalt()}`)
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt,
      iterations: PBKDF2_ITERATIONS,
    },
    keyMaterial,
    256,
  )
  return bytesToHex(new Uint8Array(bits))
}

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false
  let diff = 0
  for (let index = 0; index < left.length; index += 1) {
    diff |= left.charCodeAt(index) ^ right.charCodeAt(index)
  }
  return diff === 0
}

function readCounter(key: string): number {
  const value = Number(localStorage.getItem(key) ?? '0')
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0
}

function clearPinFailures(): void {
  localStorage.removeItem(PIN_FAILURES_KEY)
  localStorage.removeItem(PIN_LOCKED_UNTIL_KEY)
}

function recordPinFailure(): void {
  const failures = readCounter(PIN_FAILURES_KEY) + 1
  if (failures >= PIN_MAX_FAILURES) {
    localStorage.setItem(PIN_FAILURES_KEY, '0')
    localStorage.setItem(PIN_LOCKED_UNTIL_KEY, String(Date.now() + PIN_LOCKOUT_MS))
    return
  }
  localStorage.setItem(PIN_FAILURES_KEY, String(failures))
}

export function getPinSecurityState(): PinSecurityState {
  const lockedUntil = readCounter(PIN_LOCKED_UNTIL_KEY)
  if (lockedUntil > 0) {
    const remaining = lockedUntil - Date.now()
    if (remaining > 0) {
      return {
        failedAttempts: PIN_MAX_FAILURES,
        attemptsRemaining: 0,
        lockedUntil,
        lockRemainingMs: remaining,
      }
    }
    clearPinFailures()
  }

  const failedAttempts = Math.min(readCounter(PIN_FAILURES_KEY), PIN_MAX_FAILURES)
  return {
    failedAttempts,
    attemptsRemaining: Math.max(0, PIN_MAX_FAILURES - failedAttempts),
    lockedUntil: null,
    lockRemainingMs: 0,
  }
}

export function getPinLockRemainingMs(): number {
  return getPinSecurityState().lockRemainingMs
}

export async function setPin(pin: string): Promise<void> {
  if (!new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin)) {
    throw new Error(`PIN debe tener exactamente ${PIN_LENGTH} dígitos.`)
  }
  const hash = await hashPin(pin)
  localStorage.setItem(PIN_HASH_KEY, hash)
  localStorage.setItem(PIN_HASH_VERSION_KEY, PIN_HASH_VERSION)
  clearPinFailures()
}

export async function verifyPin(pin: string): Promise<boolean> {
  if (getPinLockRemainingMs() > 0) return false
  if (!new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin)) {
    recordPinFailure()
    return false
  }

  const stored = localStorage.getItem(PIN_HASH_KEY)
  if (!stored) return false

  const version = localStorage.getItem(PIN_HASH_VERSION_KEY)
  const candidate = version === PIN_HASH_VERSION
    ? await hashPin(pin)
    : await legacyHashPin(pin)
  const valid = constantTimeEqual(candidate, stored)

  if (!valid) {
    recordPinFailure()
    return false
  }

  clearPinFailures()

  // Seamlessly strengthen previously stored SHA-256 PIN material after the
  // legitimate user proves knowledge of the existing PIN.
  if (version !== PIN_HASH_VERSION) {
    await setPin(pin)
  }
  return true
}

export function hasPin(): boolean {
  return Boolean(localStorage.getItem(PIN_HASH_KEY))
}

export function clearPin(): void {
  localStorage.removeItem(PIN_HASH_KEY)
  localStorage.removeItem(PIN_HASH_VERSION_KEY)
  localStorage.removeItem('ctg_device_salt')
  clearPinFailures()
}

// ── SESSION / AUTO-LOCK ────────────────────────────────────
const LOCK_TIMEOUT_MS = 5 * 60 * 1000 // 5 minutes
const AUTO_LOCK_EVENTS = ['click', 'keydown', 'touchstart', 'mousemove'] as const
let lockTimer: ReturnType<typeof setTimeout> | null = null
let onLockCallback: (() => void) | null = null
let activityResetHandler: (() => void) | null = null

export function startAutoLock(onLock: () => void): void {
  // A session can remount after auth/PWA lifecycle changes. Always tear down
  // the previous timer/listeners first so auto-lock remains single-instance.
  stopAutoLock()
  onLockCallback = onLock
  activityResetHandler = () => resetLockTimer()
  AUTO_LOCK_EVENTS.forEach(eventName => {
    window.addEventListener(eventName, activityResetHandler!, { passive: true })
  })
  resetLockTimer()
}

export function resetLockTimer(): void {
  if (lockTimer) clearTimeout(lockTimer)
  if (!onLockCallback) {
    lockTimer = null
    return
  }
  lockTimer = setTimeout(() => {
    lockTimer = null
    onLockCallback?.()
  }, LOCK_TIMEOUT_MS)
}

export function stopAutoLock(): void {
  if (lockTimer) clearTimeout(lockTimer)
  lockTimer = null

  if (activityResetHandler) {
    AUTO_LOCK_EVENTS.forEach(eventName => {
      window.removeEventListener(eventName, activityResetHandler!)
    })
  }
  activityResetHandler = null
  onLockCallback = null
}

// ── BIOMETRIC (Web Authentication API) ─────────────────────────
// Works in HTTPS via WebAuthn — supports fingerprint, Face ID, Windows Hello.

export function hasBiometricCredential(userId: string): boolean {
  return Boolean(localStorage.getItem(`ctg_cred_${userId}`))
}

export function clearBiometricCredential(userId: string): void {
  localStorage.removeItem(`ctg_cred_${userId}`)
}

export async function isBiometricSupported(): Promise<boolean> {
  if (!window.PublicKeyCredential) return false
  return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
}

/** @deprecated use isBiometricSupported */
export const isBiometricAvailable = isBiometricSupported

/**
 * Register a new biometric credential for the user.
 * Must be called from a user gesture (button click).
 */
export async function registerBiometric(userId: string, displayName: string): Promise<boolean> {
  try {
    const supported = await isBiometricSupported()
    if (!supported) return false

    const challenge = crypto.getRandomValues(new Uint8Array(32))
    const userIdBytes = new TextEncoder().encode(userId)

    const cred = await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { id: window.location.hostname, name: 'CTG One Wallet' },
        user: {
          id: userIdBytes,
          name: userId,
          displayName,
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60_000,
      },
    }) as PublicKeyCredential | null

    if (!cred) return false

    // Persist the credential ID (base64) so we can authenticate later.
    const b64 = btoa(String.fromCharCode(...new Uint8Array(cred.rawId)))
    localStorage.setItem(`ctg_cred_${userId}`, b64)
    return true
  } catch {
    return false
  }
}

export async function authenticateWithBiometric(userId: string): Promise<boolean> {
  try {
    const supported = await isBiometricSupported()
    if (!supported) return false

    const credId = localStorage.getItem(`ctg_cred_${userId}`)
    if (!credId) return false

    const challenge = crypto.getRandomValues(new Uint8Array(32))
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [{ id: Uint8Array.from(atob(credId), char => char.charCodeAt(0)), type: 'public-key' }],
        userVerification: 'required',
        timeout: 60_000,
      },
    })
    return assertion !== null
  } catch {
    return false
  }
}

// ── WALLET ENCRYPTION ─────────────────────────────────────
// Private keys are NEVER stored client-side in plain text.
// Privy is the wallet custody boundary; the local PIN is only a device unlock
// factor and must never substitute canonical CTG One authentication.

export const WALLET_NOTES = `
PRODUCTION KEY MANAGEMENT:
- Use Privy for embedded wallets and keep key material outside app local storage
- Canonical CTG One authentication must remain authoritative for account recovery
- Local PIN reset requires fresh canonical re-authentication
`
