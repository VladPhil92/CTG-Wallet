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
  'Require reviewed master source',
  "test \"$GITHUB_REF\" = 'refs/heads/master'",
  "VITE_CANONICAL_WALLET_CANARY_BUILD: 'true'",
  "VITE_CANONICAL_WALLET_BROADCAST_ENABLED: 'false'",
  'wallet-canary-candidate',
  "kind: 'ctg-wallet-polygon-canary-candidate-v1'",
  "requiredServerMigration: '0091'",
  'serverCanaryGuardrailsRequired: true',
  'broadcastBuildGate: false',
  'realMoneyCapable: false',
  'promotionRequired: true',
  'automaticDeployment: false',
  'canary-candidate-files.sha256',
  'ctg-wallet-polygon-canary-candidate-${{ github.sha }}',
  'retention-days: 3',
]) assert.ok(candidate.includes(fragment), `Canary candidate workflow missing invariant: ${fragment}`)

for (const forbidden of [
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
  'Require reviewed master source and real-money acknowledgement',
  "test \"$GITHUB_REF\" = 'refs/heads/master'",
  'Validate candidate run provenance and artifact',
  'EXPECTED_CTG_ONE_BASE_URL: ${{ inputs.ctg_one_base_url }}',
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
  '.ctgOneBaseUrl == $origin',
  '.requiredServerMigration == "0091"',
  '.serverCanaryGuardrailsRequired == true',
  '.broadcastBuildGate == false',
  '.realMoneyCapable == false',
  '.promotionRequired == true',
  'sha256sum --check canary-candidate-files.sha256',
  'I_UNDERSTAND_REAL_POLYGON_BROADCAST',
  "VITE_CANONICAL_WALLET_CANARY_BUILD: 'true'",
  "VITE_CANONICAL_WALLET_BROADCAST_ENABLED: 'true'",
  'candidateWorkflowRunId: process.env.CANDIDATE_RUN_ID',
  "requiredServerMigration: '0091'",
  'serverCanaryGuardrailsRequired: true',
  'candidateArtifactRequired: true',
  'candidateCommitMatchRequired: true',
  'candidateOriginMatchRequired: true',
  'candidateIntegrityVerificationRequired: true',
  'candidateWorkflowPathRequired: true',
  'masterSourceRequired: true',
  'automaticDeployment: false',
]) assert.ok(canary.includes(fragment), `Promoted canary workflow missing invariant: ${fragment}`)

for (const forbidden of [
  'WALLET_CRYPTO_SEND_CANARY_ASSET_SYMBOL',
  'WALLET_CRYPTO_SEND_CANARY_MAX_AMOUNT_BASE_UNITS',
  'WALLET_CRYPTO_SEND_CANARY_DESTINATION_ADDRESS',
]) assert.ok(!canary.includes(forbidden), `Promoted artifact must not receive server-only guardrail values: ${forbidden}`)

const masterSourceIndex = canary.indexOf('Require reviewed master source and real-money acknowledgement')
const candidateValidationIndex = canary.indexOf('Validate candidate run provenance and artifact')
const checkoutIndex = canary.indexOf('Checkout code')
const buildIndex = canary.indexOf('Build canary bundle')
assert.ok(masterSourceIndex >= 0, 'Real-broadcast workflow must require master source.')
assert.ok(candidateValidationIndex > masterSourceIndex, 'Candidate evidence must be validated only after master + acknowledgement gates pass.')
assert.ok(checkoutIndex > candidateValidationIndex, 'Candidate run, manifest, origin, guardrail contract and integrity must all be accepted before checkout/build steps begin.')
assert.ok(buildIndex > checkoutIndex, 'Real-broadcast build must happen only after candidate validation and checkout.')

for (const fragment of [
  'two-step promotion',
  'cannot broadcast',
  'same Git commit',
  'successful candidate workflow run',
  'expired candidate artifacts are rejected',
  'reviewed `master` source',
  'exact candidate workflow path',
  'same CTG One origin',
  'candidate SHA-256 inventory',
  'does not activate CTG One',
  'does not deploy either artifact automatically',
  'WALLET_CRYPTO_SEND_EXECUTION_MODE=disabled',
  '0091_wallet_canary_execution_guardrails_v1',
  'requiredServerMigration: "0091"',
  'serverCanaryGuardrailsRequired: true',
  'WALLET_CRYPTO_SEND_CANARY_ASSET_SYMBOL',
  'WALLET_CRYPTO_SEND_CANARY_MAX_AMOUNT_BASE_UNITS',
  'WALLET_CRYPTO_SEND_CANARY_DESTINATION_ADDRESS',
  'canaryGuardrailsConfigured=true',
  'must never contain the configured canary asset, maximum amount or approved destination',
  'real Polygon transaction remains a separate operator action',
]) assert.ok(doc.includes(fragment), `Canary promotion documentation missing invariant: ${fragment}`)

console.log('CTG Wallet Guardrail-aware Canary Candidate Promotion V1 invariants: PASS')
