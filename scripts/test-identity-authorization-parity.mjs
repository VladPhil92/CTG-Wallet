import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const [verifier, productionDeploy, productionParity] = await Promise.all([
  readFile(new URL('./verify-production-identity-boundary.mjs', import.meta.url), 'utf8'),
  readFile(new URL('../.github/workflows/deploy-production.yml', import.meta.url), 'utf8'),
  readFile(new URL('../.github/workflows/wallet-production-parity.yml', import.meta.url), 'utf8'),
])

const legacyBootstrapUrl = 'https://ctgone.com/api/wallet/identity/legacy-bootstrap'
const verifierPath = fileURLToPath(new URL('./verify-production-identity-boundary.mjs', import.meta.url))
const syntax = spawnSync(process.execPath, ['--check', verifierPath], { encoding: 'utf8' })
assert.equal(syntax.status, 0, syntax.stderr || 'Production identity boundary verifier must parse as valid Node.js.')

for (const fragment of [
  "CTG_ONE_IDENTITY_LEGACY_BOOTSTRAP_URL",
  legacyBootstrapUrl,
  'assertUnauthenticatedLegacyBootstrapBoundary()',
  "assertAllowedPreflight(legacyBootstrapUrl, 'POST', 'Legacy bootstrap', { privyIdentityToken: true })",
  "assertDeniedPreflight(legacyBootstrapUrl, 'POST', 'Legacy bootstrap')",
]) {
  assert.ok(verifier.includes(fragment), `Production authorization verifier missing legacy-bootstrap invariant: ${fragment}`)
}

for (const workflow of [productionDeploy, productionParity]) {
  assert.ok(
    workflow.includes(`CTG_ONE_IDENTITY_LEGACY_BOOTSTRAP_URL: ${legacyBootstrapUrl}`),
    'Every production certification workflow must pin the canonical legacy bootstrap boundary.',
  )
  assert.ok(
    workflow.includes('node scripts/verify-production-identity-boundary.mjs'),
    'Every production certification workflow must execute authorization-boundary verification.',
  )
  assert.ok(
    workflow.includes('WALLET_ORIGIN: https://ctg-one-wallet.vercel.app'),
    'Authorization parity must be certified from the canonical production Wallet origin.',
  )
}

assert.ok(
  productionParity.includes("schedule:\n    - cron: '13,43 * * * *'"),
  'Authorization parity must remain continuously re-certified after merge, not only during deployment.',
)

console.log('CTG Wallet production identity authorization + legacy bootstrap parity contract: PASS')
