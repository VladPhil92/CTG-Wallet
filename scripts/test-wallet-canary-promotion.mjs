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
  'REQUIRED_WALLET_CANARY_RUNTIME: ctg-wallet-canary-runtime-v1',
  "VITE_CANONICAL_WALLET_CANARY_BUILD: 'true'",
  "VITE_CANONICAL_WALLET_BROADCAST_ENABLED: 'false'",
  "kind: 'ctg-wallet-polygon-canary-candidate-v3'",
  "file: 'ctg-one-health.json'",
  'walletCanaryRuntime: health.walletCanary',
  'runtimeContractAttestationRequired: true',
  'runtimeFreezeRequiredAtPromotion: true',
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
  'REVIEWED_CTG_ONE_COMMIT:',
  "VITE_CANONICAL_WALLET_BROADCAST_ENABLED: 'true'",
  'I_UNDERSTAND_REAL_POLYGON_BROADCAST',
  'WALLET_CRYPTO_SEND_CANARY_ASSET_SYMBOL',
  'WALLET_CRYPTO_SEND_CANARY_MAX_AMOUNT_BASE_UNITS',
  'WALLET_CRYPTO_SEND_CANARY_DESTINATION_ADDRESS',
  'eth_sendTransaction',
  'eth_sendRawTransaction',
]) assert.ok(!candidate.includes(forbidden), `Candidate workflow crossed non-broadcast/server-only boundary: ${forbidden}`)

for (const fragment of [
  'candidate_run_id:',
  'actions: read',
  'CANONICAL_CTG_ONE_BASE_URL: https://ctgone.com',
  'REQUIRED_WALLET_CANARY_RUNTIME: ctg-wallet-canary-runtime-v1',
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
  'candidate_dir="$RUNNER_TEMP/ctg-wallet-candidate"',
  'promotion_dir="$RUNNER_TEMP/ctg-wallet-promotion-evidence"',
  '$candidate_dir/canary-candidate-manifest.json',
  '$candidate_dir/ctg-one-health.json',
  '.kind == "ctg-wallet-polygon-canary-candidate-v3"',
  '.liveServerEvidence.walletCanaryRuntime.version == $runtime',
  '.liveServerEvidence.schemaObservedMigrationCount >= 91',
  '.runtimeContractAttestationRequired == true',
  '.runtimeFreezeRequiredAtPromotion == true',
  'sha256sum --check canary-candidate-files.sha256',
  'Re-attest live CTG One runtime and enforce freeze',
  'ctg-wallet-promotion-evidence',
  'backend commit drifted after candidate certification',
  'Wallet Canary protocol contract drifted after candidate certification',
  'observed database migration count drifted',
  'observed latest database migration drifted',
  'live.deployment.commit !== candidate.deployment?.commit',
  'stable(live.walletCanary) !== stable(candidate.walletCanary)',
  "VITE_CTG_ONE_BASE_URL: ${{ env.CANONICAL_CTG_ONE_BASE_URL }}",
  "VITE_CANONICAL_WALLET_CANARY_BUILD: 'true'",
  "VITE_CANONICAL_WALLET_BROADCAST_ENABLED: 'true'",
  'Attach parent and promotion runtime evidence',
  '$RUNNER_TEMP/ctg-wallet-candidate/canary-candidate-manifest.json',
  '$RUNNER_TEMP/ctg-wallet-candidate/ctg-one-health.json',
  '$RUNNER_TEMP/ctg-wallet-promotion-evidence/ctg-one-live-health.json',
  'parent-canary-candidate-manifest.json',
  'ctg-one-candidate-health.json',
  'ctg-one-promotion-health.json',
  "kind: 'ctg-wallet-polygon-canary-v2'",
  'runtimeFreeze:',
  'runtimeCommitFreezeRequired: true',
  'runtimeContractFreezeRequired: true',
  'schemaObservationFreezeRequired: true',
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
  'REVIEWED_CTG_ONE_COMMIT:',
  'serverEvidenceCommitMatchRequired: true',
  'WALLET_CRYPTO_SEND_CANARY_ASSET_SYMBOL',
  'WALLET_CRYPTO_SEND_CANARY_MAX_AMOUNT_BASE_UNITS',
  'WALLET_CRYPTO_SEND_CANARY_DESTINATION_ADDRESS',
]) assert.ok(!canary.includes(forbidden), `Promoted artifact must not accept stale/arbitrary server authority: ${forbidden}`)

const masterSourceIndex = canary.indexOf('Require reviewed master source and real-money acknowledgement')
const candidateValidationIndex = canary.indexOf('Validate candidate run provenance and artifact')
const runtimeFreezeIndex = canary.indexOf('Re-attest live CTG One runtime and enforce freeze')
const checkoutIndex = canary.indexOf('Checkout code')
const buildIndex = canary.indexOf('Build canary bundle')
assert.ok(masterSourceIndex >= 0, 'Real-broadcast workflow must require master source and acknowledgement.')
assert.ok(candidateValidationIndex > masterSourceIndex, 'Candidate artifact must be validated after master + acknowledgement gates.')
assert.ok(runtimeFreezeIndex > candidateValidationIndex, 'Fresh runtime attestation must happen only after candidate integrity is accepted.')
assert.ok(checkoutIndex > runtimeFreezeIndex, 'Runtime freeze must pass before source checkout/build steps begin.')
assert.ok(buildIndex > checkoutIndex, 'Real-broadcast build must happen only after candidate and runtime-freeze validation.')
assert.ok(
  canary.includes('$RUNNER_TEMP/ctg-wallet-candidate')
    && canary.includes('$RUNNER_TEMP/ctg-wallet-promotion-evidence'),
  'Candidate and live runtime evidence must survive the later clean checkout by living under RUNNER_TEMP.',
)

for (const fragment of [
  'two-step promotion',
  'cannot broadcast',
  'same Git commit',
  'canonical `https://ctgone.com` origin',
  'candidate manifest V3',
  'fresh',
  'runtime freeze',
  'Render deployment commit',
  'minimum Wallet schema',
  'candidate SHA-256 inventory',
  'not deployed automatically',
  'WALLET_CRYPTO_SEND_EXECUTION_MODE=disabled',
  '0091_wallet_canary_execution_guardrails_v1',
  'WALLET_CRYPTO_SEND_CANARY_ASSET_SYMBOL',
  'canaryGuardrailsConfigured=true',
  'authenticated execution preflight',
  'real Polygon transaction remains a separate operator action',
]) assert.ok(doc.includes(fragment), `Canary promotion documentation missing invariant: ${fragment}`)

console.log('CTG Wallet Candidate V3 -> runtime-frozen Canary Promotion V2 invariants: PASS')
