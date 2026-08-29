/**
 * Security Service
 * PIN is NEVER stored in plain text.
 * Uses SHA-256 (browser native) to hash before storage.
 * In production: use Argon2 via a backend endpoint.
 *
 * Session management: auto-lock after inactivity.
 */

// ── PIN HASHING ────────────────────────────────────────────
async function sha256(text: string): Promise<string> {
  const encoder = new TextEncoder()
  const data    = encoder.encode(text)
  const hash    = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(hash))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
}

// Salt per device (stored in localStorage, never synced)
function getDeviceSalt(): string {
  const KEY = 'ctg_device_salt'
  let salt = localStorage.getItem(KEY)
  if (!salt) {
    salt = crypto.getRandomValues(new Uint8Array(16))
      .reduce((acc, b) => acc + b.toString(16).padStart(2,'0'), '')
    localStorage.setItem(KEY, salt)
  }
  return salt
}

export async function hashPin(pin: string): Promise<string> {
  const salt = getDeviceSalt()
  return sha256(`${salt}:${pin}:ctgwallet`)
}

export async function setPin(pin: string): Promise<void> {
  if (pin.length < 4 || pin.length > 8) throw new Error('PIN debe tener 4-8 dígitos.')
  if (!/^\d+$/.test(pin)) throw new Error('PIN solo puede contener números.')
  const hash = await hashPin(pin)
  localStorage.setItem('ctg_pin_hash', hash)
}

export async function verifyPin(pin: string): Promise<boolean> {
  const stored = localStorage.getItem('ctg_pin_hash')
  if (!stored) return false
  const hash = await hashPin(pin)
  return hash === stored
}

export function hasPin(): boolean {
  return Boolean(localStorage.getItem('ctg_pin_hash'))
}

export function clearPin(): void {
  localStorage.removeItem('ctg_pin_hash')
  localStorage.removeItem('ctg_device_salt')
}

// ── SESSION / AUTO-LOCK ────────────────────────────────────
const LOCK_TIMEOUT_MS = 5 * 60 * 1000 // 5 minutes
let lockTimer: ReturnType<typeof setTimeout> | null = null
let onLockCallback: (() => void) | null = null

export function startAutoLock(onLock: () => void): void {
  onLockCallback = onLock
  resetLockTimer()

  // Reset timer on user interaction
  const events = ['click', 'keydown', 'touchstart', 'mousemove']
  const reset   = () => resetLockTimer()
  events.forEach(e => window.addEventListener(e, reset, { passive: true }))
}

export function resetLockTimer(): void {
  if (lockTimer) clearTimeout(lockTimer)
  lockTimer = setTimeout(() => {
    onLockCallback?.()
  }, LOCK_TIMEOUT_MS)
}

export function stopAutoLock(): void {
  if (lockTimer) clearTimeout(lockTimer)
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
          id:          userIdBytes,
          name:        userId,
          displayName: displayName,
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7  },  // ES256
          { type: 'public-key', alg: -257 }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification:        'required',
          residentKey:             'preferred',
        },
        timeout: 60_000,
      },
    }) as PublicKeyCredential | null

    if (!cred) return false

    // Persist the credential ID (base64) so we can authenticate later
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
        allowCredentials: [{ id: Uint8Array.from(atob(credId), c => c.charCodeAt(0)), type: 'public-key' }],
        userVerification: 'required',
        timeout:          60_000,
      },
    })
    return assertion !== null
  } catch {
    return false
  }
}

// ── WALLET ENCRYPTION ─────────────────────────────────────
// Private keys are NEVER stored client-side in plain text.
// Options for production:
// 1. MPC (Multi-Party Computation) — Privy, Web3Auth, Lit Protocol
// 2. Hardware wallet — Ledger, Trezor
// 3. Custodial backend — your server holds encrypted key, user authenticates via JWT
//
// Recommended for CTG One (non-crypto-native users): Privy or Web3Auth
// They provide social login (Google, email) + embedded wallets with no seed phrase UX.
//
// Integration example (Privy):
// import { usePrivy } from '@privy-io/react-auth'
// const { login, authenticated, user, sendTransaction } = usePrivy()

export const WALLET_NOTES = `
PRODUCTION KEY MANAGEMENT:
- Use Privy (privy.io) for embedded wallets — best for non-crypto users
- Users log in with Google/email, no seed phrase needed
- Privy handles key encryption with MPC
- Cost: ~$0.05/wallet/month
- Alternative: Web3Auth (web3auth.io) — similar model
`
