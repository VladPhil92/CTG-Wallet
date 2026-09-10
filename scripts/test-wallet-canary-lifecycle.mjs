import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')
const [lifecycle, send, evidenceActions, packageJson, doc] = await Promise.all([
  read('src/services/walletCanaryLifecycle.ts'),
  read('src/screens/SendScreen.tsx'),
  read('src/components/wallet/CanaryEvidenceActions.tsx'),
  read('package.json'),
  read('docs/WALLET_CANARY_LIFECYCLE_V1.md'),
])

for (const fragment of [
  "WALLET_CANARY_LIFECYCLE_VERSION = 'ctg-wallet-canary-lifecycle-v1'",
  'WALLET_CANARY_RECONCILIATION_DELAYS_MS',
  'monitorCanonicalWalletCanaryLifecycle',
  'isTerminalWalletCanaryStatus',
  "state: 'exhausted'",
  "state: 'aborted'",
  "state: 'error'",
  'options.reconcile(options.signal)',
]) {
  assert.ok(lifecycle.includes(fragment), `Canary lifecycle monitor missing invariant: ${fragment}`)
}

for (const forbidden of [
  'broadcastCanonicalWalletSend',
  'getEthereumProvider',
  'revalidateCanonicalWalletExecution',
  'registerCanonicalCryptoSendSubmission',
  'eth_sendTransaction',
  'eth_sendRawTransaction',
]) {
  assert.ok(!lifecycle.includes(forbidden), `Post-submission lifecycle crossed signing/broadcast boundary: ${forbidden}`)
}

for (const fragment of [
  'monitorCanonicalWalletCanaryLifecycle',
  'startLifecycleMonitor',
  'monitoringLifecycle',
  'lifecycleOutcome',
  'reconcileCanonicalCryptoSendIntent',
  'void startLifecycleMonitor',
]) {
  assert.ok(send.includes(fragment), `Send screen missing automatic canary lifecycle integration: ${fragment}`)
}

for (const fragment of [
  'useEffect',
  'autoAttemptedIntentRef',
  'void capture(true)',
  'Descargar evidencia JSON',
]) {
  assert.ok(evidenceActions.includes(fragment), `Terminal evidence UX missing invariant: ${fragment}`)
}
assert.ok(
  !evidenceActions.includes('void downloadEvidence'),
  'Terminal evidence may be verified automatically but file download must remain an explicit operator action.',
)

const parsedPackage = JSON.parse(packageJson)
assert.ok(
  parsedPackage.scripts?.['test:platform']?.includes('test-wallet-canary-lifecycle.mjs'),
  'Platform gate must execute the canary lifecycle structural contract.',
)

for (const fragment of [
  'post-submission only',
  'same intent and transaction hash',
  'bounded observation budget',
  'never signs or broadcasts',
  'manual same-hash fallback',
  'terminal evidence is verified automatically',
  'download remains explicit',
  'general production broadcast remains disabled',
]) {
  assert.ok(doc.includes(fragment), `Canary lifecycle documentation missing invariant: ${fragment}`)
}

console.log('CTG Wallet bounded post-submission canary lifecycle invariants: PASS')
