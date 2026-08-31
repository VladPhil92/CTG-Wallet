import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const [vercelText, packageText, lockText, productionWorkflowText] = await Promise.all([
const [vercelText, packageText, lockText, productionWorkflowText, identityBoundaryText] = await Promise.all([
  readFile(new URL('../vercel.json', import.meta.url), 'utf8'),
  readFile(new URL('../package.json', import.meta.url), 'utf8'),
  readFile(new URL('../package-lock.json', import.meta.url), 'utf8'),
  readFile(new URL('../.github/workflows/deploy-production.yml', import.meta.url), 'utf8'),
  readFile(new URL('./verify-production-identity-boundary.mjs', import.meta.url), 'utf8'),
])
const vercel = JSON.parse(vercelText)
const packageJson = JSON.parse(packageText)
const lockfile = JSON.parse(lockText)

assert.equal(vercel.framework, 'vite', 'Vercel must keep the Wallet on the Vite framework contract.')
assert.equal(vercel.outputDirectory, 'dist', 'Vercel must publish the Vite dist directory.')
assert.equal(vercel.installCommand, 'npm ci --no-audit --no-fund', 'Vercel must install the exact reviewed npm lockfile without dependency re-resolution.')
assert.equal(vercel.buildCommand, 'npm run build:vercel', 'Vercel must run the reviewed fail-closed environment preflight before building.')
assert.equal(vercel.ignoreCommand, 'node scripts/vercel-ignore-build.mjs', 'Vercel must apply the repository-owned build quota guard before automatic Git builds.')
assert.ok(!String(vercel.installCommand).includes('npm install'), 'Vercel must not re-resolve dependencies during deployment.')
assert.ok(!String(vercel.installCommand).includes('pnpm'), 'Vercel must not regress to the legacy pnpm install path.')
assert.ok(!String(vercel.buildCommand).includes('pnpm'), 'Vercel must not regress to the legacy pnpm build path.')

const ignoreBuildScript = fileURLToPath(new URL('./vercel-ignore-build.mjs', import.meta.url))
const runIgnoreBuild = (branch) => {
  const env = { ...process.env }
  if (branch === undefined) delete env.VERCEL_GIT_COMMIT_REF
  else env.VERCEL_GIT_COMMIT_REF = branch
  return spawnSync(process.execPath, [ignoreBuildScript], { env, encoding: 'utf8' })
}

assert.equal(runIgnoreBuild('master').status, 1, 'The production branch must continue to the canonical Vercel Git build.')
assert.equal(runIgnoreBuild('feat/example').status, 0, 'Feature branches must skip redundant automatic Vercel preview builds.')
assert.equal(runIgnoreBuild('dependabot/npm_and_yarn/example').status, 0, 'Dependency branches must skip redundant automatic Vercel preview builds.')
assert.equal(runIgnoreBuild(undefined).status, 1, 'Manual or non-Git fallback deployments must continue when no branch context is available.')

assert.match(
  productionWorkflowText,
  /^\s*environment:\s*production\s*$/m,
  'The production certification job must use the production GitHub Environment.',
)
assert.doesNotMatch(
  productionWorkflowText,
  /^\s*environment:\s*staging\s*$/m,
  'A production rollout must never reuse staging as a credential scope or GitHub Deployment environment.',
)
assert.ok(
  productionWorkflowText.includes('id: existing_production'),
  'Post-CI production governance must identify the existing canonical Vercel Git deployment certification step.',
)
assert.ok(
  productionWorkflowText.includes('continue-on-error: true'),
  'Existing Git deployment certification must be allowed to fall through to the explicit disaster-recovery deployment path.',
)
assert.ok(
  productionWorkflowText.includes("if: steps.existing_production.outcome != 'success'"),
  'Vercel credentials and explicit deployment must be conditional on the canonical Git deployment not becoming healthy.',
)
assert.ok(
  productionWorkflowText.indexOf('Certify existing Vercel Git production deployment') <
    productionWorkflowText.indexOf('Require Vercel fallback deployment credentials'),
  'The workflow must certify the existing production SHA before reading fallback credentials.',
)
for (const credential of ['VERCEL_TOKEN', 'VERCEL_ORG_ID', 'VERCEL_PROJECT_ID']) {
  assert.ok(
    productionWorkflowText.includes(`secrets.${credential}`),
    `Fallback production deployment must source ${credential} from GitHub Environment secrets.`,
  )
}
assert.ok(
  productionWorkflowText.includes('${name} is not configured'),
  'Missing fallback credentials must fail with an actionable named-secret error only when fallback is required.',
)
assert.ok(
  productionWorkflowText.includes("Settings > Environments > production > Environment secrets"),
  'A required fallback credential failure must tell the operator exactly where to configure production secrets.',
)
assert.ok(
  productionWorkflowText.includes('github-deployment-environment: production'),
  'Fallback Vercel deployments must remain recorded as production deployments.',
)
assert.ok(
  productionWorkflowText.includes('--prod --force'),
  'Fallback Vercel deployment must remain a forced production deployment of the reviewed SHA.',
)
assert.ok(
  (productionWorkflowText.match(/verify-production-runtime-manifest\.mjs/g) ?? []).length >= 2,
  'Production governance must certify both the existing Git deployment and the final canonical alias.',
)
assert.ok(
  productionWorkflowText.includes('node scripts/verify-production-identity-boundary.mjs'),
  'Production governance must certify the CTG One identity boundary after the Wallet SHA is live.',
)
assert.ok(
  productionWorkflowText.includes('CTG_ONE_IDENTITY_PROOF_URL: https://ctgone.com/api/wallet/identity/proof'),
  'Identity-boundary certification must stay pinned to the canonical CTG One production endpoint.',
)
assert.ok(
  productionWorkflowText.includes('WALLET_ORIGIN: https://ctg-one-wallet.vercel.app'),
  'Identity-boundary certification must test the canonical production Wallet origin.',
)
for (const invariant of [
  "assert.equal(response.status, 401",
  "{ error: 'UNAUTHENTICATED' }",
  "assert.equal(response.status, 204",
  "assert.equal(response.status, 403",
  "'access-control-allow-origin'",
  "'cache-control'",
  "'x-content-type-options'",
  "'referrer-policy'",
]) {
  assert.ok(identityBoundaryText.includes(invariant), `Production identity boundary verifier is missing invariant: ${invariant}`)
}
for (const forbiddenCredential of ['SUPABASE_SERVICE_ROLE_KEY', 'PRIVY_APP_SECRET', 'VERCEL_TOKEN']) {
  assert.ok(!identityBoundaryText.includes(forbiddenCredential), `Production identity boundary verifier must remain credential-free: ${forbiddenCredential}`)
}

assert.match(
  productionWorkflowText,
  /^\s*environment:\s*production\s*$/m,
  'The production deployment job must use the production GitHub Environment.',
)
assert.doesNotMatch(
  productionWorkflowText,
  /^\s*environment:\s*staging\s*$/m,
  'A production rollout must never reuse staging as a credential scope or GitHub Deployment environment.',
)
for (const credential of ['VERCEL_TOKEN', 'VERCEL_ORG_ID', 'VERCEL_PROJECT_ID']) {
  assert.ok(
    productionWorkflowText.includes(`secrets.${credential}`),
    `Production deployment must source ${credential} from GitHub Environment secrets.`,
  )
}
assert.ok(
  productionWorkflowText.includes('${name} is not configured'),
  'Missing production credentials must fail with an actionable named-secret error.',
)
assert.ok(
  productionWorkflowText.includes("Settings > Environments > production > Environment secrets"),
  'The credential failure must tell the operator exactly where to configure production secrets.',
)
assert.ok(
  productionWorkflowText.includes('github-deployment-environment: production'),
  'Explicit Vercel deployments must remain recorded as production deployments.',
)
assert.ok(
  productionWorkflowText.includes('--prod --force'),
  'Explicit Vercel deployment must remain a forced production deployment of the reviewed SHA.',
)

assert.equal(
  packageJson.engines?.node,
  '>=24.19.0 <25.0.0',
  'Repository Node compatibility must include the Node 24.19 runtime currently used by Vercel without widening to another major.',
)
assert.equal(lockfile.lockfileVersion, 3, 'The canonical npm lockfile must use lockfileVersion 3.')
assert.equal(lockfile.name, packageJson.name, 'package-lock.json must describe the same package as package.json.')
assert.equal(lockfile.version, packageJson.version, 'package-lock.json must describe the same version as package.json.')
assert.equal(lockfile.packages?.['']?.name, packageJson.name, 'The lockfile root package name must match package.json.')
assert.equal(lockfile.packages?.['']?.version, packageJson.version, 'The lockfile root package version must match package.json.')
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
