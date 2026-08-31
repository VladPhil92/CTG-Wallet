import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const [
  packageRaw,
  env,
  sendScreen,
  execution,
  recovery,
  api,
  roadmap,
  runbook,
  fixtureRaw,
  readinessWorkflow,
] = await Promise.all([
  read('package.json'),
  read('.env.example'),
  read('src/screens/SendScreen.tsx'),
  read('src/services/walletSendExecution.ts'),
  read('src/services/walletSubmissionRecovery.ts'),
  read('src/services/canonicalWalletApi.ts'),
  read('docs/WALLET_ROADMAP_2026.md'),
  read('docs/wallet/POLYGON_CANARY_RUNBOOK.md'),
  read('scripts/fixtures/wallet-canary-evidence.synthetic-v1.json'),
  read('.github/workflows/wallet-canary-readiness.yml'),
])

const pkg = JSON.parse(packageRaw)
const fixture = JSON.parse(fixtureRaw)

assert.equal(pkg.version, '1.2.0', 'Canary readiness must remain on the reviewed 1.2 client baseline.')
assert.equal(pkg.engines?.node, '>=24.20.0 <25.0.0', 'Canary readiness must use the reviewed Node 24 LTS baseline.')

assert.ok(env.includes('VITE_CANONICAL_WALLET_CANARY_BUILD=false'), 'Canary artifact gate must remain disabled by default.')
assert.ok(env.includes('VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false'), 'Broadcast must remain disabled by default.')

for (const fragment of [
  "VITE_CANONICAL_WALLET_CANARY_BUILD === 'true'",
  "VITE_CANONICAL_WALLET_BROADCAST_ENABLED === 'true'",
  'revalidateCanonicalWalletExecution(',
  'persistPendingWalletSubmissionRecovery(executionAuthorization, txHash)',
  'await registerExistingHash(txHash, executionAuthorization)',
  'reconcileCanonicalCryptoSendIntent(',
  'No vuelva a firmar ni transmitir',
]) {
  assert.ok(sendScreen.includes(fragment), `Send lifecycle is missing canary invariant: ${fragment}`)
}

const persistIndex = sendScreen.indexOf('persistPendingWalletSubmissionRecovery(executionAuthorization, txHash)')
const registerIndex = sendScreen.indexOf('await registerExistingHash(txHash, executionAuthorization)')
assert.ok(persistIndex >= 0 && registerIndex > persistIndex, 'Tx hash must be persisted before registration.')
assert.ok(
  sendScreen.includes('if (!authorized || pendingRegistrationHash || submitted) return false'),
  'Pending registration must block a second broadcast.',
)

for (const fragment of [
  'await provider.getSigner()',
  'await signer.sendTransaction(transaction)',
  'return hash',
]) {
  assert.ok(execution.includes(fragment), `Reviewed broadcast executor missing invariant: ${fragment}`)
}
for (const forbidden of ['privateKey', '.wait(', 'wallet_journal_entries_v2', 'wallet_journal_postings_v2']) {
  assert.ok(!execution.includes(forbidden), `Broadcast executor crossed the canary boundary: ${forbidden}`)
}

for (const fragment of [
  "STORAGE_KEY = 'ctg_wallet_pending_submission_v1'",
  'persistPendingWalletSubmissionRecovery(',
  'loadPendingWalletSubmissionRecovery()',
  'clearPendingWalletSubmissionRecovery()',
]) {
  assert.ok(recovery.includes(fragment), `Same-hash recovery is missing invariant: ${fragment}`)
}
assert.ok(!recovery.includes('sendTransaction('), 'Recovery must never contain rebroadcast logic.')

for (const fragment of [
  "WALLET_CHAIN_SUBMISSION_VERSION = 'ctg-wallet-chain-submission-v1'",
  "WALLET_CHAIN_RECONCILIATION_VERSION = 'ctg-wallet-chain-reconciliation-v1'",
  'body: JSON.stringify({ version: WALLET_CHAIN_RECONCILIATION_VERSION })',
]) {
  assert.ok(api.includes(fragment), `Canonical chain API missing canary invariant: ${fragment}`)
}

// Trusted evidence is valid in the response contract, but it must never be
// supplied by the client in the reconciliation request body.
for (const forbiddenBody of [
  'body: JSON.stringify({ version: WALLET_CHAIN_RECONCILIATION_VERSION, txHash',
  'body: JSON.stringify({ version: WALLET_CHAIN_RECONCILIATION_VERSION, evidenceDigestSha256',
  'body: JSON.stringify({ version: WALLET_CHAIN_RECONCILIATION_VERSION, confirmations',
]) {
  assert.ok(!api.includes(forbiddenBody), `Client must not supply trusted chain evidence: ${forbiddenBody}`)
}

for (const fragment of [
  'Current phase — Canary & operationalization',
  'VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false',
  'ctg-wallet-chain-reconciliation-v1',
]) {
  assert.ok(roadmap.includes(fragment), `Roadmap missing current operational gate: ${fragment}`)
}

for (const fragment of [
  'ctg-wallet-polygon-canary-evidence-v1',
  'VITE_CANONICAL_WALLET_CANARY_BUILD=false',
  'WALLET_CRYPTO_SEND_EXECUTION_MODE=disabled',
  'broadcastCount',
  'sameHashRegistrationVerified',
  'offlineReconciliationVerified',
  'Rollback',
  'Do not enable public broadcast',
]) {
  assert.ok(runbook.includes(fragment), `Canary runbook missing release invariant: ${fragment}`)
}

assert.equal(fixture.version, 'ctg-wallet-polygon-canary-evidence-v1')
assert.equal(fixture.classification, 'synthetic-ci')
assert.equal(fixture.client.canaryBuildGate, false)
assert.equal(fixture.client.broadcastGate, false)
assert.equal(fixture.canonicalBackend.requiredMigration, '0088')
assert.equal(fixture.canonicalBackend.requiredMigrationName, 'wallet_chain_reconciliation_v1')
assert.equal(fixture.canonicalBackend.executionMode, 'disabled')
assert.equal(fixture.transaction.chainId, 137)
assert.equal(fixture.transaction.broadcastCount, 1)
assert.equal(fixture.transaction.sameHashRegistrationVerified, true)
assert.match(fixture.transaction.txHashDigestSha256, /^[0-9a-f]{64}$/)
assert.equal(fixture.lifecycle.terminalStatus, 'reconciled')
assert.ok(fixture.lifecycle.confirmationsAtTerminal >= 1)
assert.match(fixture.lifecycle.serverEvidenceDigestSha256, /^[0-9a-f]{64}$/)
assert.equal(fixture.operations.offlineReconciliationVerified, true)
assert.equal(fixture.result, 'PASS')

for (const fragment of [
  "node-version: '24.20.0'",
  'VITE_CANONICAL_WALLET_CANARY_BUILD: \'false\'',
  'VITE_CANONICAL_WALLET_BROADCAST_ENABLED: \'false\'',
  'node scripts/test-wallet-canary-readiness.mjs',
  'npm run build',
]) {
  assert.ok(readinessWorkflow.includes(fragment), `Canary readiness workflow missing invariant: ${fragment}`)
}

console.log('CTG One Wallet Polygon canary readiness invariants: PASS')
