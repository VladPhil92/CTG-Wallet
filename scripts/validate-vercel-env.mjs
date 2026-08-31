import assert from 'node:assert/strict'

if (process.env.VERCEL !== '1') {
  console.log('CTG Wallet Vercel environment preflight: SKIP (not running on Vercel)')
  process.exit(0)
}

const required = (name) => {
  const value = process.env[name]?.trim() ?? ''
  assert.ok(value, `${name} must be configured for a Vercel Wallet build.`)
  return value
}

const baseUrl = required('VITE_CTG_ONE_BASE_URL')
assert.equal(baseUrl.replace(/\/$/, ''), 'https://ctgone.com', 'Vercel Wallet builds must target the canonical CTG One origin.')

const supabaseUrl = required('VITE_CTG_ONE_SUPABASE_URL')
const parsedSupabaseUrl = new URL(supabaseUrl)
assert.equal(parsedSupabaseUrl.protocol, 'https:', 'Canonical Supabase URL must use HTTPS.')

const publishableKey = process.env.VITE_CTG_ONE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ''
const legacyAnonKey = process.env.VITE_CTG_ONE_SUPABASE_ANON_KEY?.trim() ?? ''
assert.ok(publishableKey || legacyAnonKey, 'Canonical Supabase public client key must be configured for Vercel Wallet builds.')
assert.ok(!publishableKey.startsWith('sb_secret_'), 'A Supabase secret key must never be bundled into the Wallet client.')

required('VITE_PRIVY_APP_ID')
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

requireValue('VITE_PRIVY_APP_ID')

for (const gate of [
  'VITE_PRIVY_JWT_AUTH_ENABLED',
  'VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED',
  'VITE_CANONICAL_WALLET_CANARY_BUILD',
  'VITE_CANONICAL_WALLET_BROADCAST_ENABLED',
]) {
  assert.equal(
    required(gate),
    'false',
    `${gate} must be explicitly false for the normal Vercel production/preview Wallet artifact.`,
  )
  const current = requireValue(gate)
  if (current && current !== 'false') {
    failures.push(`${gate} must be explicitly false for the normal Vercel production/preview Wallet artifact.`)
  }
}

if (failures.length > 0) {
  console.error('CTG Wallet Vercel environment preflight: FAIL')
  for (const failure of failures) console.error(`- ${failure}`)
  process.exit(1)
}

console.log(`CTG Wallet Vercel environment preflight: PASS (${process.env.VERCEL_ENV ?? 'unknown'})`)
