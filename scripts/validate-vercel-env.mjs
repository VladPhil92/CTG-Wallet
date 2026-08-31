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
}

console.log(`CTG Wallet Vercel environment preflight: PASS (${process.env.VERCEL_ENV ?? 'unknown'})`)
