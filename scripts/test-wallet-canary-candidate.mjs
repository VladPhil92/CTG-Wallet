import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')
const [candidate, envExample, config, doc, packageText] = await Promise.all([
  read('.github/workflows/wallet-canary-candidate.yml'),
  read('.env.example'),
  read('src/config/ctgOne.ts'),
  read('docs/WALLET_CANARY_CANDIDATE_VALIDATION.md'),
  read('package.json'),
])
const packageJson = JSON.parse(packageText)

for (const fragment of [
  'name: Build Polygon Canary Candidate',
  'workflow_dispatch:',
  'CANONICAL_CTG_ONE_BASE_URL: https://ctgone.com',
  'CANONICAL_CTG_ONE_SUPABASE_URL: https://mdscwjvlihdiflcvghhk.supabase.co',
  'CANONICAL_CTG_ONE_SUPABASE_PUBLISHABLE_KEY: sb_publishable_',
  "REQUIRED_SERVER_MIGRATION: '0091'",
  "REQUIRED_SERVER_MIGRATION_COUNT: '91'",
  'REQUIRED_WALLET_CANARY_RUNTIME: ctg-wallet-canary-runtime-v1',
  'REVIEWED_CTG_ONE_REPOSITORY: VladPhil92/ctg_one_website',
  'REVIEWED_CTG_ONE_REF: main',
  'REVIEWED_CTG_ONE_MIGRATION_FILE: supabase/migrations/20260831050000_0091_wallet_canary_execution_guardrails_v1.sql',
  'REVIEWED_CTG_ONE_MIGRATION_BLOB_SHA: 53fe0e0709ade188bf8d1f124d8a784f2f4da178',
  "test \"$GITHUB_REF\" = 'refs/heads/master'",
  'Capture canonical CTG One public health evidence',
  '"$CANONICAL_CTG_ONE_BASE_URL/api/health"',
  "health.service !== 'ctg-one-web'",
  "health.status !== 'ok'",
  'health.checks?.databaseSchemaCompatible !== true',
  'health.schema?.compatible !== true',
  'health.schema.observedMigrationCount < requiredMigrationCount',
  'walletCanary?.version !== process.env.REQUIRED_WALLET_CANARY_RUNTIME',
  "walletCanary?.rail !== 'polygon' || walletCanary?.chainId !== 137",
  'walletCanary?.defaultMinConfirmations !== 12',
  'walletCanary?.minimumSchema?.migration !== process.env.REQUIRED_SERVER_MIGRATION',
  'walletCanary?.minimumSchema?.migrationCount !== requiredMigrationCount',
  "health.deployment?.provider !== 'render'",
  '/^[0-9a-f]{40}$/i.test(health.deployment?.commit ?? \'\')',
  'health.deployment?.branch !== process.env.REVIEWED_CTG_ONE_REF',
  '/ctg_one_website$/i.test(health.deployment.repository)',
  'Require canonical client configuration',
  'Generate exact-master non-broadcast runtime attestation',
  'node scripts/write-runtime-manifest.mjs',
  'CTG_WALLET_BUILD_SHA: ${{ github.sha }}',
  'CTG_WALLET_BUILD_REF: master',
  'CTG_WALLET_BUILD_ENV: production',
  'WALLET_RUNTIME_MANIFEST_PATH: candidate-evidence/wallet-runtime-candidate.json',
  'Verify exact-master runtime attestation',
  "runtime.version !== 'ctg-wallet-runtime-v1'",
  "runtime.gitBranch !== 'master'",
  "runtime.vercelEnvironment !== 'production'",
  "runtime.attestation?.version !== 'ctg-wallet-runtime-attestation-v1'",
  "runtime.attestation?.executionProfile !== 'production-non-broadcast'",
  'runtime.attestation?.realMoneyCapable !== false',
  'criticalSourceAggregateSha256',
  'runtime.attestation.digestSha256 !== expectedDigest',
  "VITE_PRIVY_JWT_AUTH_ENABLED: 'true'",
  "VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED: 'true'",
  "VITE_CANONICAL_WALLET_CANARY_BUILD: 'true'",
  "VITE_CANONICAL_WALLET_BROADCAST_ENABLED: 'false'",
  "kind: 'ctg-wallet-polygon-canary-candidate-v3'",
  'reviewedServerBaseline:',
  "file: 'ctg-one-health.json'",
  'walletCanaryRuntime: health.walletCanary',
  'clientRuntimeAttestation:',
  "file: 'wallet-runtime-candidate.json'",
  'attestationVersion: walletRuntime.attestation?.version ?? null',
  'gitCommitSha: walletRuntime.gitCommitSha',
  'executionProfile: walletRuntime.attestation?.executionProfile ?? null',
  'criticalSourceAggregateSha256: walletRuntime.attestation?.criticalSourceAggregateSha256 ?? null',
  'digestSha256: walletRuntime.attestation?.digestSha256 ?? null',
  'runtimeContractAttestationRequired: true',
  'runtimeFreezeRequiredAtPromotion: true',
  'canonicalIdentityRequired: true',
  'authenticatedExecutionPreflightStillRequired: true',
  'broadcastBuildGate: false',
  'realMoneyCapable: false',
  'promotionRequired: true',
  'automaticDeployment: false',
  "grep --fixed-strings './wallet-runtime-candidate.json' dist/canary-candidate-files.sha256",
  'canary-candidate-files.sha256',
  'Upload non-broadcast candidate only',
]) {
  assert.ok(candidate.includes(fragment), `Canary candidate workflow missing validation invariant: ${fragment}`)
}

for (const forbidden of [
  'ctg_one_base_url:',
  'inputs:',
  'REVIEWED_CTG_ONE_COMMIT:',
  'health.schema?.expectedMigrationCount !== Number(process.env.REQUIRED_SERVER_MIGRATION_COUNT)',
  'health.deployment?.expectedDatabaseMigration !== process.env.REQUIRED_SERVER_MIGRATION',
  "VITE_CANONICAL_WALLET_BROADCAST_ENABLED: 'true'",
  'I_UNDERSTAND_REAL_POLYGON_BROADCAST',
  'Authorization:',
  'CTG_ONE_ACCESS_TOKEN',
  'WALLET_CRYPTO_SEND_CANARY_ASSET_SYMBOL',
  'WALLET_CRYPTO_SEND_CANARY_MAX_AMOUNT_BASE_UNITS',
  'WALLET_CRYPTO_SEND_CANARY_DESTINATION_ADDRESS',
  'vercel-action',
  'firebase deploy',
  'supabase db push',
  'eth_sendTransaction',
  'eth_sendRawTransaction',
]) {
  assert.ok(!candidate.includes(forbidden), `Candidate workflow crossed fail-closed validation boundary: ${forbidden}`)
}

assert.ok(envExample.includes('VITE_CTG_ONE_BASE_URL=https://ctgone.com'), 'Example environment must preserve the canonical CTG One origin.')
assert.ok(config.includes("DEFAULT_CTG_ONE_BASE_URL = 'https://ctgone.com'"), 'Runtime config must preserve the canonical CTG One origin.')
assert.ok(
  packageJson.scripts?.['build:vercel']?.includes('test-wallet-canary-candidate.mjs'),
  'Controlled Vercel stabilization previews must execute the exact-master candidate regression gate.',
)

for (const fragment of [
  'non-broadcast',
  '`https://ctgone.com`',
  '`https://ctgone.com/api/health`',
  '`databaseSchemaCompatible=true`',
  'minimum Wallet Canary schema boundary',
  'ctg-wallet-canary-runtime-v1',
  'default finality threshold `12` confirmations',
  'migration `0091`',
  'Render deployment commit',
  '`wallet-runtime-candidate.json`',
  '`ctg-wallet-runtime-attestation-v1`',
  'exact Wallet `master` SHA',
  'critical execution surface',
  '`production-non-broadcast`',
  'runtimeFreezeRequiredAtPromotion=true',
  'no user token',
  'authenticated execution preflight',
  '`/api/wallet/canary/preflight`',
  'does not authorize execution',
  'does not deploy',
  'does not sign or broadcast',
  'SHA-256',
  'fail closed',
]) {
  assert.ok(doc.includes(fragment), `Canary candidate validation documentation missing invariant: ${fragment}`)
}

console.log('CTG Wallet exact-master runtime-attested non-broadcast Canary Candidate V3 invariants: PASS')
