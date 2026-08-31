import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const [vercelText, packageText] = await Promise.all([
  readFile(new URL('../vercel.json', import.meta.url), 'utf8'),
  readFile(new URL('../package.json', import.meta.url), 'utf8'),
])
const vercel = JSON.parse(vercelText)
const packageJson = JSON.parse(packageText)

assert.equal(vercel.framework, 'vite', 'Vercel must keep the Wallet on the Vite framework contract.')
assert.equal(vercel.outputDirectory, 'dist', 'Vercel must publish the Vite dist directory.')
assert.equal(vercel.installCommand, 'npm install', 'Vercel must use the same npm toolchain as repository CI.')
assert.equal(vercel.buildCommand, 'npm run build:vercel', 'Vercel must run the reviewed fail-closed environment preflight before building.')
assert.ok(!String(vercel.installCommand).includes('pnpm'), 'Vercel must not regress to the legacy pnpm 6 install path.')
assert.ok(!String(vercel.buildCommand).includes('pnpm'), 'Vercel must not regress to the legacy pnpm build path.')

const buildEnv = vercel.build?.env ?? {}
assert.equal(buildEnv.VITE_CTG_ONE_BASE_URL, 'https://ctgone.com', 'Vercel must pin the canonical CTG One origin.')
assert.equal(
  packageJson.engines?.node,
  '>=24.19.0 <25.0.0',
  'Repository Node compatibility must include the Node 24.19 runtime currently used by Vercel without widening to another major.',
)
assert.equal(
  (packageText.match(/"test:platform"\s*:/g) ?? []).length,
  1,
  'package.json must define exactly one test:platform gate; duplicate JSON keys silently drop checks.',
)
for (const requiredGate of [
  'scripts/test-wallet-canary-candidate.mjs',
  'scripts/test-auth-regression-boundary.mjs',
  'scripts/test-pwa-security-refresh.mjs',
  'scripts/test-vercel-deployment-contract.mjs',
]) {
  assert.ok(
    String(packageJson.scripts?.['test:platform'] ?? '').includes(requiredGate),
    `test:platform must retain ${requiredGate}.`,
  )
}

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
