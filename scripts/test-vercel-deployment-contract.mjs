import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const vercel = JSON.parse(
  await readFile(new URL('../vercel.json', import.meta.url), 'utf8'),
)

assert.equal(vercel.framework, 'vite', 'Vercel must keep the Wallet on the Vite framework contract.')
assert.equal(vercel.outputDirectory, 'dist', 'Vercel must publish the Vite dist directory.')
assert.equal(vercel.installCommand, 'npm install', 'Vercel must use the same npm toolchain as repository CI.')
assert.equal(vercel.buildCommand, 'npm run build:vercel', 'Vercel must run the reviewed fail-closed environment preflight before building.')
assert.ok(!String(vercel.installCommand).includes('pnpm'), 'Vercel must not regress to the legacy pnpm 6 install path.')
assert.ok(!String(vercel.buildCommand).includes('pnpm'), 'Vercel must not regress to the legacy pnpm build path.')

const buildEnv = vercel.build?.env ?? {}
assert.equal(buildEnv.VITE_CTG_ONE_BASE_URL, 'https://ctgone.com', 'Vercel must pin the canonical CTG One origin.')
assert.equal(buildEnv.VITE_CTG_ONE_SUPABASE_URL, 'https://mdscwjvlihdiflcvghhk.supabase.co', 'Vercel must pin the canonical CTG One Supabase project URL.')
assert.ok(
  String(buildEnv.VITE_CTG_ONE_SUPABASE_PUBLISHABLE_KEY ?? '').startsWith('sb_publishable_'),
  'Vercel must use a Supabase publishable client key, never a secret/service-role key.',
)
assert.ok(
  !String(buildEnv.VITE_CTG_ONE_SUPABASE_PUBLISHABLE_KEY ?? '').startsWith('sb_secret_'),
  'Vercel must never expose a Supabase secret key to the Vite client.',
)
for (const gate of [
  'VITE_PRIVY_JWT_AUTH_ENABLED',
  'VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED',
  'VITE_CANONICAL_WALLET_CANARY_BUILD',
  'VITE_CANONICAL_WALLET_BROADCAST_ENABLED',
]) {
  assert.equal(buildEnv[gate], 'false', `${gate} must remain explicitly false in the normal Vercel build contract.`)
}

console.log('CTG Wallet Vercel deployment contract: PASS')
