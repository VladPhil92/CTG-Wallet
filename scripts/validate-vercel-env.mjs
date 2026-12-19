import { assertVercelDeploymentBoundary } from './vercel-build-policy.mjs'

if (process.env.VERCEL !== '1') {
  console.log('CTG Wallet Vercel environment preflight: SKIP (not running on Vercel)')
  process.exit(0)
}

try {
  const boundary = assertVercelDeploymentBoundary(process.env)
  console.log(`CTG Wallet Vercel deployment boundary: PASS (${boundary.environment ?? 'unknown'}; branch=${boundary.branch ?? 'manual'}; broadcast=${boundary.broadcast ?? 'unset'})`)
} catch (error) {
  const code = error instanceof Error ? error.message : 'VERCEL_DEPLOYMENT_BOUNDARY_FAILED'
  console.error(`CTG Wallet Vercel deployment boundary: FAIL (${code})`)
  process.exit(1)
}

const failures = []
const value = (name) => process.env[name]?.trim() ?? ''
const requireValue = (name) => {
  const current = value(name)
  if (!current) failures.push(`${name} must be configured for a Vercel Wallet build.`)
  return current
}

const baseUrl = requireValue('VITE_CTG_ONE_BASE_URL')
if (baseUrl && baseUrl.replace(/\/$/, '') !== 'https://ctgone.com') {
  failures.push('VITE_CTG_ONE_BASE_URL must target the canonical https://ctgone.com origin.')
}

const supabaseUrl = requireValue('VITE_CTG_ONE_SUPABASE_URL')
if (supabaseUrl) {
  try {
    const parsed = new URL(supabaseUrl)
    if (parsed.protocol !== 'https:') failures.push('VITE_CTG_ONE_SUPABASE_URL must use HTTPS.')
  } catch {
    failures.push('VITE_CTG_ONE_SUPABASE_URL must be an absolute HTTPS URL.')
  }
}

const publishableKey = value('VITE_CTG_ONE_SUPABASE_PUBLISHABLE_KEY')
const legacyAnonKey = value('VITE_CTG_ONE_SUPABASE_ANON_KEY')
if (!publishableKey && !legacyAnonKey) {
  failures.push('Configure VITE_CTG_ONE_SUPABASE_PUBLISHABLE_KEY (preferred) or VITE_CTG_ONE_SUPABASE_ANON_KEY.')
}
if (publishableKey.startsWith('sb_secret_')) {
  failures.push('VITE_CTG_ONE_SUPABASE_PUBLISHABLE_KEY must never contain a Supabase secret key.')
}

const recoveryUrl = requireValue('VITE_CTG_WALLET_RECOVERY_URL')
if (recoveryUrl) {
  try {
    const parsed = new URL(recoveryUrl)
    if (parsed.protocol !== 'https:') failures.push('VITE_CTG_WALLET_RECOVERY_URL must use HTTPS.')
    if (parsed.origin !== 'https://ctg-one-wallet.vercel.app') {
      failures.push('VITE_CTG_WALLET_RECOVERY_URL must target the canonical CTG Wallet production origin.')
    }
    if (parsed.searchParams.get('ctg-recovery') !== '1') {
      failures.push('VITE_CTG_WALLET_RECOVERY_URL must include the ctg-recovery=1 recovery marker.')
    }
  } catch {
    failures.push('VITE_CTG_WALLET_RECOVERY_URL must be an absolute HTTPS URL.')
  }
}

// Turnstile's site key is public and may be bundled into the client. Its secret
// belongs only in Supabase Authentication > Attack Protection. Fail the build if
// any VITE_* variable attempts to expose Turnstile secret material.
const turnstileSiteKey = value('VITE_CTG_AUTH_TURNSTILE_SITE_KEY')
for (const name of Object.keys(process.env)) {
  if (name.startsWith('VITE_') && name.includes('TURNSTILE') && name.includes('SECRET') && value(name)) {
    failures.push(`${name} must never expose a Cloudflare Turnstile secret to the browser bundle.`)
  }
}
if (turnstileSiteKey && turnstileSiteKey.length < 10) {
  failures.push('VITE_CTG_AUTH_TURNSTILE_SITE_KEY does not look like a valid public Turnstile site key.')
}

requireValue('VITE_PRIVY_APP_ID')

const requiredTrueGates = [
  'VITE_PRIVY_JWT_AUTH_ENABLED',
  'VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED',
  'VITE_CANONICAL_WALLET_CANARY_BUILD',
]
for (const gate of requiredTrueGates) {
  const current = requireValue(gate)
  if (current && current !== 'true') {
    failures.push(`${gate} must be explicitly true for the non-broadcast production canary-readiness profile.`)
  }
}

const broadcast = requireValue('VITE_CANONICAL_WALLET_BROADCAST_ENABLED')
if (broadcast && broadcast !== 'false') {
  failures.push('VITE_CANONICAL_WALLET_BROADCAST_ENABLED must remain explicitly false until a separately reviewed real-money canary is approved.')
}

if (failures.length > 0) {
  console.error('CTG Wallet Vercel environment preflight: FAIL')
  for (const failure of failures) console.error(`- ${failure}`)
  process.exit(1)
}

const authAbuseProfile = turnstileSiteKey ? 'turnstile-client-ready' : 'turnstile-server-activation-pending'
console.log(`CTG Wallet non-broadcast canary readiness preflight: PASS (${process.env.VERCEL_ENV ?? 'unknown'}; auth-abuse=${authAbuseProfile})`)
