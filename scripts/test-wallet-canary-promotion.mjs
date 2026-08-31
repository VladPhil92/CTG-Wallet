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
  "VITE_CANONICAL_WALLET_CANARY_BUILD: 'true'",
  "VITE_CANONICAL_WALLET_BROADCAST_ENABLED: 'false'",
  'wallet-canary-candidate',
  "kind: 'ctg-wallet-polygon-canary-candidate-v1'",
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
  'vercel-action',
  'firebase deploy',
  'supabase db push',
  'eth_sendTransaction',
  'eth_sendRawTransaction',
]) assert.ok(!candidate.includes(forbidden), `Candidate workflow crossed non-broadcast boundary: ${forbidden}`)

for (const fragment of [
  'candidate_run_id:',
  'actions: read',
  'Validate successful non-broadcast candidate for this commit',
  'repos/${GITHUB_REPOSITORY}/actions/runs/${CANDIDATE_RUN_ID}',
  '.name == "Build Polygon Canary Candidate"',
  '.conclusion == "success"',
  '.head_sha == $sha',
  'ctg-wallet-polygon-canary-candidate-${EXPECTED_COMMIT}',
  '.expired == false',
  'I_UNDERSTAND_REAL_POLYGON_BROADCAST',
  "VITE_CANONICAL_WALLET_CANARY_BUILD: 'true'",
  "VITE_CANONICAL_WALLET_BROADCAST_ENABLED: 'true'",
  'candidateWorkflowRunId: process.env.CANDIDATE_RUN_ID',
  'candidateArtifactRequired: true',
  'candidateCommitMatchRequired: true',
  'automaticDeployment: false',
]) assert.ok(canary.includes(fragment), `Promoted canary workflow missing invariant: ${fragment}`)

const candidateValidationIndex = canary.indexOf('Validate successful non-broadcast candidate for this commit')
const checkoutIndex = canary.indexOf('Checkout code')
const buildIndex = canary.indexOf('Build canary bundle')
assert.ok(candidateValidationIndex >= 0, 'Real-broadcast workflow must validate candidate evidence.')
assert.ok(checkoutIndex > candidateValidationIndex, 'Candidate evidence must be accepted before build steps begin.')
assert.ok(buildIndex > checkoutIndex, 'Real-broadcast build must happen only after candidate validation and checkout.')

for (const fragment of [
  'two-step promotion',
  'cannot broadcast',
  'same Git commit',
  'successful candidate workflow run',
  'expired candidate artifacts are rejected',
  'does not activate CTG One',
  'does not deploy either artifact automatically',
  'WALLET_CRYPTO_SEND_EXECUTION_MODE=disabled',
  'real Polygon transaction remains a separate operator action',
]) assert.ok(doc.includes(fragment), `Canary promotion documentation missing invariant: ${fragment}`)

console.log('CTG Wallet Canary Candidate Promotion V1 invariants: PASS')
