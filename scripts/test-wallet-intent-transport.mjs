import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const [
  config,
  contract,
  api,
  preflight,
  execution,
  recovery,
  revalidation,
  sendScreen,
  authAdapter,
  blockchainService,
  swapService,
] = await Promise.all([
  read('src/config/ctgOne.ts'),
  read('src/services/walletIntentContract.ts'),
  read('src/services/canonicalWalletApi.ts'),
  read('src/services/walletSendPreflight.ts'),
  read('src/services/walletSendExecution.ts'),
  read('src/services/walletSubmissionRecovery.ts'),
  read('src/services/walletExecutionRevalidation.ts'),
  read('src/screens/SendScreen.tsx'),
  read('src/services/authAdapter.ts'),
  read('src/services/blockchainService.ts'),
  read('src/services/swapService.ts'),
])

for (const fragment of [
  "CTG_ONE_WALLET_INTENTS_PATH = '/api/wallet/intents'",
  'getCanonicalWalletIntentsUrl',
  'getCanonicalWalletIntentAuthorizationUrl',
  'getCanonicalWalletIntentExecutionRevalidationUrl',
  'getCanonicalWalletIntentSubmissionUrl',
  'getCanonicalWalletIntentReconciliationUrl',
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
  'reconcileCanonicalCryptoSendIntent(',
  "WALLET_AUTHORIZATION_VERSION = 'ctg-wallet-authorization-v1'",
  "WALLET_CHAIN_SUBMISSION_VERSION = 'ctg-wallet-chain-submission-v1'",
  "WALLET_CHAIN_RECONCILIATION_VERSION = 'ctg-wallet-chain-reconciliation-v1'",
  'getCanonicalWalletIntentSubmissionUrl(authorizedIntent.id)',
  'getCanonicalWalletIntentReconciliationUrl(intentId)',
  'body: JSON.stringify({ version: WALLET_AUTHORIZATION_VERSION })',
  'body: JSON.stringify({ version: WALLET_CHAIN_SUBMISSION_VERSION, txHash })',
  'body: JSON.stringify({ version: WALLET_CHAIN_RECONCILIATION_VERSION })',
  "body.status !== 'submitted'",
  'body.intentId !== authorizedIntent.id',
  'txHash !== expectedTxHash',
  '!SHA256_RE.test(evidenceDigest)',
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
  'body: JSON.stringify({ version: WALLET_CHAIN_RECONCILIATION_VERSION, txHash',
  'body: JSON.stringify({ version: WALLET_CHAIN_RECONCILIATION_VERSION, confirmations',
  'body: JSON.stringify({ version: WALLET_CHAIN_RECONCILIATION_VERSION, evidenceDigestSha256',
]) {
  assert.ok(!api.includes(forbidden), `Intent transport client must not cross trusted chain/money boundary: ${forbidden}`)
}

for (const fragment of [
  'revalidateCanonicalWalletExecution(',
  'getCanonicalWalletIntentExecutionRevalidationUrl(original.id)',
  "original.status !== 'authorized'",
  'returnedDigest !== originalDigest',
  'body.authorizedAt !== authorization.authorizedAt',
  'intent.txHash !== null',
  'intent.externalReference !== null',
]) {
  assert.ok(revalidation.includes(fragment), `Execution revalidation is missing invariant: ${fragment}`)
}
for (const forbidden of ['.getSigner(', '.sendTransaction(', 'privateKey', 'eth_sendTransaction']) {
  assert.ok(!revalidation.includes(forbidden), `Execution revalidation must remain non-signing: ${forbidden}`)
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
  "VITE_CANONICAL_WALLET_CANARY_BUILD === 'true'",
  "VITE_CANONICAL_WALLET_BROADCAST_ENABLED === 'true'",
  'CANARY_BUILD &&',
  'simulateCanonicalWalletSend(',
  'authorizeCanonicalCryptoSendIntent(',
  'const executionAuthorization = await revalidateCanonicalWalletExecution(',
  'broadcastCanonicalWalletSend(',
  'persistPendingWalletSubmissionRecovery(executionAuthorization, txHash)',
  'setPendingRegistrationHash(txHash)',
  'registerExistingHash(txHash, executionAuthorization)',
  'registerCanonicalCryptoSendSubmission(',
  'reconcileCanonicalCryptoSendIntent(',
  'Actualizar estado on-chain',
  'Reintentar registro',
  'No vuelva a firmar ni transmitir',
]) {
  assert.ok(sendScreen.includes(fragment), `Send screen is missing transaction-lifecycle invariant: ${fragment}`)
}

const revalidateIndex = sendScreen.indexOf('const executionAuthorization = await revalidateCanonicalWalletExecution(')
const providerIndex = sendScreen.indexOf('const ethereumProvider = await embeddedWallet.getEthereumProvider()', revalidateIndex)
const broadcastIndex = sendScreen.indexOf('const txHash = await broadcastCanonicalWalletSend(', revalidateIndex)
const persistIndex = sendScreen.indexOf('persistPendingWalletSubmissionRecovery(executionAuthorization, txHash)')
const registerIndex = sendScreen.indexOf('await registerExistingHash(txHash, executionAuthorization)')
assert.ok(revalidateIndex >= 0, 'Current server execution eligibility must be revalidated immediately before signing.')
assert.ok(providerIndex > revalidateIndex, 'Execution revalidation must occur before Privy provider access.')
assert.ok(broadcastIndex > providerIndex, 'Broadcast must occur only after server revalidation and provider acquisition.')
assert.ok(persistIndex > broadcastIndex, 'Returned tx hash must be persisted after exactly one broadcast.')
assert.ok(registerIndex > persistIndex, 'Same hash must be persisted before server registration is attempted.')
assert.ok(
  sendScreen.includes('if (!authorized || pendingRegistrationHash || submitted) return false'),
  'A pending tx hash or submitted claim must prevent any second broadcast attempt.',
)
assert.ok(
  sendScreen.includes('await reconcileHash(txHash, false)'),
  'Successful hash registration should transition to trusted server reconciliation without rebroadcast.',
)
for (const forbidden of [
  'Math.random()',
  "status:'confirmed'",
  "status: 'confirmed'",
  'setBalances(',
  'addTransaction(',
  'eth_getTransactionReceipt',
  'eth_blockNumber',
]) {
  assert.ok(!sendScreen.includes(forbidden), `Send screen must not fabricate or independently derive financial/chain authority: ${forbidden}`)
}

for (const fragment of [
  'LEGACY_WALLET_SIGNER_DISABLED_USE_CANONICAL_SEND',
  'const getEthersProvider = useCallback',
  'const getSigner = useCallback',
  'Promise<BrowserProvider>',
  'Promise<Signer>',
]) {
  assert.ok(authAdapter.includes(fragment), `Legacy auth signer boundary is not fail-closed: ${fragment}`)
}
for (const forbidden of [
  'embeddedWallet.getEthereumProvider()',
  'provider.getSigner()',
  '.sendTransaction(',
]) {
  assert.ok(!authAdapter.includes(forbidden), `Auth adapter must not expose live signing transport: ${forbidden}`)
}

for (const fragment of [
  'LEGACY_BROWSER_PROVIDER_DISABLED_USE_CANONICAL_SEND',
  'LEGACY_SEND_DISABLED_USE_CANONICAL_INTENT',
]) {
  assert.ok(blockchainService.includes(fragment), `Legacy blockchain signing boundary must fail closed: ${fragment}`)
}
for (const forbidden of [
  'new BrowserProvider(',
  'signer.sendTransaction(',
  'contract.transfer(',
  'contract.approve(',
]) {
  assert.ok(!blockchainService.includes(forbidden), `Legacy blockchain service may not broadcast: ${forbidden}`)
}

assert.ok(
  swapService.includes('LEGACY_SWAP_EXECUTION_DISABLED_PENDING_CANONICAL_INTENT'),
  'Legacy swap execution compatibility export must fail closed.',
)
for (const forbidden of [
  '.sendTransaction(',
  '.approve(',
  'new Contract(',
]) {
  assert.ok(!swapService.includes(forbidden), `Legacy swap service may not sign or broadcast: ${forbidden}`)
}

console.log('CTG One Wallet authorization -> server revalidation -> broadcast -> same-hash submission -> trusted reconciliation invariants: PASS')
