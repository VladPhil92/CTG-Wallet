import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const [config, contract, api, preflight, execution, recovery, sendScreen] = await Promise.all([
  read('src/config/ctgOne.ts'),
  read('src/services/walletIntentContract.ts'),
  read('src/services/canonicalWalletApi.ts'),
  read('src/services/walletSendPreflight.ts'),
  read('src/services/walletSendExecution.ts'),
  read('src/services/walletSubmissionRecovery.ts'),
  read('src/screens/SendScreen.tsx'),
])

for (const fragment of [
  "CTG_ONE_WALLET_INTENTS_PATH = '/api/wallet/intents'",
  'getCanonicalWalletIntentsUrl',
  'getCanonicalWalletIntentAuthorizationUrl',
  'getCanonicalWalletIntentSubmissionUrl',
]) {
  assert.ok(config.includes(fragment), `Canonical wallet endpoint contract missing: ${fragment}`)
}

for (const fragment of [
  "WALLET_INTENT_CONTRACT_VERSION = 'ctg-wallet-intent-v1'",
  'destinationAddress: string | null',
  'parseCanonicalWalletIntent',
  "'submitted'",
  "'pending_external'",
  "'confirmed_external'",
  "'replaced'",
  "throw new WalletIntentContractError('INTENT_EXTERNAL_REFERENCE_REQUIRED')",
  "throw new WalletIntentContractError('INTENT_SETTLED_AT_REQUIRED')",
]) {
  assert.ok(contract.includes(fragment), `Durable intent contract is missing invariant: ${fragment}`)
}

for (const fragment of [
  'createCanonicalCryptoSendIntent(',
  'authorizeCanonicalCryptoSendIntent(',
  'registerCanonicalCryptoSendSubmission(',
  "WALLET_AUTHORIZATION_VERSION = 'ctg-wallet-authorization-v1'",
  "WALLET_SUBMISSION_VERSION = 'ctg-wallet-submission-v1'",
  'getCanonicalWalletIntentSubmissionUrl(authorizedIntent.id)',
  'body: JSON.stringify({ version: WALLET_AUTHORIZATION_VERSION })',
  'body: JSON.stringify({ version: WALLET_SUBMISSION_VERSION, txHash })',
  "intent.status !== 'authorized'",
  "intent.status !== 'submitted'",
  'submittedWalletAddress !== walletAddress',
  'responseHash !== txHash',
]) {
  assert.ok(api.includes(fragment), `Canonical intent client is missing fail-closed invariant: ${fragment}`)
}
assert.ok(
  !api.includes('body: JSON.stringify({\n      version: WALLET_AUTHORIZATION_VERSION,\n      simulationDigestSha256'),
  'Browser simulation digest must never be submitted as trusted authorization evidence.',
)
for (const forbidden of [
  "method: 'eth_sendTransaction'",
  'method: "eth_sendTransaction"',
  '.sendTransaction(',
  '.getSigner(',
  'wallet_journal_entries_v2',
  'wallet_journal_postings_v2',
]) {
  assert.ok(!api.includes(forbidden), `Intent transport client must not cross signing/money boundary: ${forbidden}`)
}

for (const fragment of [
  "WALLET_SEND_SIMULATION_VERSION = 'ctg-wallet-simulation-v1'",
  'buildWalletSendSimulationPlan(',
  'assertCanonicalWalletAddress(embeddedWalletAddress, canonicalWalletAddress)',
  'provider.call(tx)',
  'provider.estimateGas(tx)',
  'provider.getBalance(plan.from)',
  "throw new WalletSendPreflightError('PREFLIGHT_CHAIN_MISMATCH')",
  "throw new WalletSendPreflightError('PREFLIGHT_NATIVE_BALANCE_INSUFFICIENT')",
]) {
  assert.ok(preflight.includes(fragment), `Wallet preflight is missing invariant: ${fragment}`)
}
for (const forbidden of ['.sendTransaction(', '.getSigner(', 'privateKey']) {
  assert.ok(!preflight.includes(forbidden), `Wallet preflight must remain read-only: ${forbidden}`)
}

for (const fragment of [
  'broadcastCanonicalWalletSend(',
  'await provider.getSigner()',
  'await signer.getAddress()',
  'await signer.sendTransaction(transaction)',
  "throw new WalletSendExecutionError('BROADCAST_CHAIN_MISMATCH')",
  'assertCanonicalWalletAddress(authorizedWallet, canonicalWalletAddress)',
  'return hash',
]) {
  assert.ok(execution.includes(fragment), `Dedicated broadcast executor missing invariant: ${fragment}`)
}
for (const forbidden of ['privateKey', 'wallet_journal_entries_v2', 'wallet_journal_postings_v2', '.wait(']) {
  assert.ok(!execution.includes(forbidden), `Broadcast executor crossed reviewed boundary: ${forbidden}`)
}

for (const fragment of [
  "STORAGE_KEY = 'ctg_wallet_pending_submission_v1'",
  'loadPendingWalletSubmissionRecovery()',
  'persistPendingWalletSubmissionRecovery(',
  'clearPendingWalletSubmissionRecovery()',
  "intent.status !== 'authorized'",
]) {
  assert.ok(recovery.includes(fragment), `Submission recovery contract missing invariant: ${fragment}`)
}
assert.ok(!recovery.includes('sendTransaction('), 'Recovery cache must never contain a rebroadcast path.')

for (const fragment of [
  "VITE_CANONICAL_WALLET_BROADCAST_ENABLED === 'true'",
  'simulateCanonicalWalletSend(',
  'authorizeCanonicalCryptoSendIntent(',
  'broadcastCanonicalWalletSend(',
  'persistPendingWalletSubmissionRecovery(authorized, txHash)',
  'setPendingRegistrationHash(txHash)',
  'registerCanonicalCryptoSendSubmission(',
  'Reintentar registro',
  'No vuelva a firmar ni transmitir',
  'La firma real es un paso separado.',
]) {
  assert.ok(sendScreen.includes(fragment), `Send screen is missing transaction-lifecycle invariant: ${fragment}`)
}
const persistIndex = sendScreen.indexOf('persistPendingWalletSubmissionRecovery(authorized, txHash)')
const registerIndex = sendScreen.indexOf('await registerExistingHash(txHash)')
assert.ok(persistIndex >= 0 && registerIndex > persistIndex, 'Tx hash must be persisted before server registration is attempted.')
assert.ok(
  sendScreen.includes('if (!authorized || pendingRegistrationHash || submitted) return false'),
  'A pending tx hash must prevent any second broadcast attempt.',
)
for (const forbidden of [
  'Math.random()',
  "status:'confirmed'",
  "status: 'confirmed'",
  'setBalances(',
  'addTransaction(',
]) {
  assert.ok(!sendScreen.includes(forbidden), `Send screen must not fabricate financial state: ${forbidden}`)
}

console.log('CTG One Wallet creation -> authorization -> broadcast -> same-hash submission invariants: PASS')
