import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')
const [candidate, canary, doc] = await Promise.all([
  read('.github/workflows/wallet-canary-candidate.yml'),
  read('.github/workflows/wallet-canary.yml'),
  read('docs/WALLET_CANARY_PROMOTION.md'),
])

for (const fragment of [
  'name: Build Polygon Canary Candidate',
  'workflow_dispatch:',
  'CANONICAL_CTG_ONE_BASE_URL: https://ctgone.com',
  "VITE_CANONICAL_WALLET_CANARY_BUILD: 'true'",
  "VITE_CANONICAL_WALLET_BROADCAST_ENABLED: 'false'",
  "kind: 'ctg-wallet-polygon-canary-candidate-v2'",
  "file: 'ctg-one-health.json'",
  'authenticatedExecutionPreflightStillRequired: true',
  'serverCanaryGuardrailsRequired: true',
  'broadcastBuildGate: false',
  'realMoneyCapable: false',
  'promotionRequired: true',
  'automaticDeployment: false',
  'canary-candidate-files.sha256',
]) assert.ok(candidate.includes(fragment), `Canary candidate workflow missing promotion invariant: ${fragment}`)

for (const forbidden of [
  'ctg_one_base_url:',
  "VITE_CANONICAL_WALLET_BROADCAST_ENABLED: 'true'",
  'I_UNDERSTAND_REAL_POLYGON_BROADCAST',
  'WALLET_CRYPTO_SEND_CANARY_ASSET_SYMBOL',
  'WALLET_CRYPTO_SEND_CANARY_MAX_AMOUNT_BASE_UNITS',
  'WALLET_CRYPTO_SEND_CANARY_DESTINATION_ADDRESS',
  'vercel-action',
  'firebase deploy',
  'supabase db push',
  'eth_sendTransaction',
  'eth_sendRawTransaction',
]) assert.ok(!candidate.includes(forbidden), `Candidate workflow crossed non-broadcast/server-only boundary: ${forbidden}`)

for (const fragment of [
  'candidate_run_id:',
  'actions: read',
  'CANONICAL_CTG_ONE_BASE_URL: https://ctgone.com',
  'Require reviewed master source and real-money acknowledgement',
  "test \"$GITHUB_REF\" = 'refs/heads/master'",
  'I_UNDERSTAND_REAL_POLYGON_BROADCAST',
  'Validate candidate run provenance and artifact',
  'repos/${GITHUB_REPOSITORY}/actions/runs/${CANDIDATE_RUN_ID}',
  '.name == "Build Polygon Canary Candidate"',
  '.path == ".github/workflows/wallet-canary-candidate.yml"',
  '.event == "workflow_dispatch"',
  '.conclusion == "success"',
  '.head_branch == "master"',
  '.head_sha == $sha',
  'ctg-wallet-polygon-canary-candidate-${EXPECTED_COMMIT}',
  '.expired == false',
  'gh run download "$CANDIDATE_RUN_ID"',
  'candidate-artifact/canary-candidate-manifest.json',
  'candidate-artifact/ctg-one-health.json',
  '.kind == "ctg-wallet-polygon-canary-candidate-v2"',
  '.ctgOneBaseUrl == $origin',
  '.requiredServerMigration == $migration',
  '.requiredServerMigrationCount == 91',
  '.reviewedServerBaseline.repository == $server_repo',
  '.reviewedServerBaseline.commit == $server_commit',
  '.reviewedServerBaseline.migration.blobSha == $migration_blob',
  '.liveServerEvidence.file == "ctg-one-health.json"',
  '.liveServerEvidence.deploymentProvider == "render"',
  '.liveServerEvidence.databaseSchemaCompatible == true',
  '.liveServerEvidence.schemaCompatible == true',
  '.authenticatedExecutionPreflightStillRequired == true',
  'manifest_deploy_sha=',
  'health_deploy_sha=',
  'test "$manifest_deploy_sha" = "$health_deploy_sha"',
  'sha256sum --check canary-candidate-files.sha256',
  "VITE_CTG_ONE_BASE_URL: ${{ env.CANONICAL_CTG_ONE_BASE_URL }}",
  "VITE_CANONICAL_WALLET_CANARY_BUILD: 'true'",
  "VITE_CANONICAL_WALLET_BROADCAST_ENABLED: 'true'",
  'candidateWorkflowRunId: process.env.CANDIDATE_RUN_ID',
  'candidateRuntimeEvidenceRequired: true',
  'authenticatedExecutionPreflightRequired: true',
  'candidateArtifactRequired: true',
  'candidateCommitMatchRequired: true',
  'candidateOriginMatchRequired: true',
  'candidateIntegrityVerificationRequired: true',
  'candidateWorkflowPathRequired: true',
  'masterSourceRequired: true',
  'automaticDeployment: false',
]) assert.ok(canary.includes(fragment), `Promoted canary workflow missing invariant: ${fragment}`)

for (const forbidden of [
  'ctg_one_base_url:',
  'WALLET_CRYPTO_SEND_CANARY_ASSET_SYMBOL',
  'WALLET_CRYPTO_SEND_CANARY_MAX_AMOUNT_BASE_UNITS',
  'WALLET_CRYPTO_SEND_CANARY_DESTINATION_ADDRESS',
]) assert.ok(!canary.includes(forbidden), `Promoted artifact must not accept arbitrary origin or server-only guardrail values: ${forbidden}`)

const masterSourceIndex = canary.indexOf('Require reviewed master source and real-money acknowledgement')
const candidateValidationIndex = canary.indexOf('Validate candidate run provenance and artifact')
const checkoutIndex = canary.indexOf('Checkout code')
const buildIndex = canary.indexOf('Build canary bundle')
assert.ok(masterSourceIndex >= 0, 'Real-broadcast workflow must require master source and acknowledgement.')
assert.ok(candidateValidationIndex > masterSourceIndex, 'Candidate evidence must be validated only after master + acknowledgement gates pass.')
assert.ok(checkoutIndex > candidateValidationIndex, 'Candidate run, V2 manifest, runtime evidence and integrity must all be accepted before checkout/build steps begin.')
assert.ok(buildIndex > checkoutIndex, 'Real-broadcast build must happen only after candidate validation and checkout.')

for (const fragment of [
  'two-step promotion',
  'cannot broadcast',
  'same Git commit',
  'canonical `https://ctgone.com` origin',
  'successful candidate workflow run',
  'expired candidate artifacts are rejected',
  'candidate manifest V2',
  '`ctg-one-health.json`',
  'Render deployment commit',
  'database schema compatibility',
  'candidate SHA-256 inventory',
  'does not activate CTG One',
  'does not deploy either artifact automatically',
  'WALLET_CRYPTO_SEND_EXECUTION_MODE=disabled',
  '0091_wallet_canary_execution_guardrails_v1',
  'serverCanaryGuardrailsRequired: true',
  'WALLET_CRYPTO_SEND_CANARY_ASSET_SYMBOL',
  'WALLET_CRYPTO_SEND_CANARY_MAX_AMOUNT_BASE_UNITS',
  'WALLET_CRYPTO_SEND_CANARY_DESTINATION_ADDRESS',
  'canaryGuardrailsConfigured=true',
  'authenticated execution preflight',
  'real Polygon transaction remains a separate operator action',
]) assert.ok(doc.includes(fragment), `Canary promotion documentation missing invariant: ${fragment}`)

console.log('CTG Wallet Candidate V2 -> reviewed real-broadcast Canary Promotion invariants: PASS')
