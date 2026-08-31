import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const [config, revalidation, sendScreen, envExample, canaryWorkflow] = await Promise.all([
  read('src/config/ctgOne.ts'),
  read('src/services/walletExecutionRevalidation.ts'),
  read('src/screens/SendScreen.tsx'),
  read('.env.example'),
  read('.github/workflows/wallet-canary.yml'),
])

for (const fragment of [
  'getCanonicalWalletIntentExecutionRevalidationUrl',
  '?execution=canary',
]) {
  assert.ok(config.includes(fragment), `Canary execution URL missing invariant: ${fragment}`)
}

for (const fragment of [
  'revalidateCanonicalWalletExecution(',
  'getCanonicalWalletIntentExecutionRevalidationUrl(original.id)',
  "body.replayed !== true",
  "original.status !== 'authorized'",
  'returnedDigest !== originalDigest',
  'body.authorizedAt !== authorization.authorizedAt',
  'intent.txHash !== null',
  'intent.externalReference !== null',
]) {
  assert.ok(revalidation.includes(fragment), `Execution revalidation missing invariant: ${fragment}`)
}
for (const forbidden of [
  '.getSigner(',
  '.sendTransaction(',
  'eth_sendTransaction',
  'privateKey',
]) {
  assert.ok(!revalidation.includes(forbidden), `Execution revalidation must remain non-signing: ${forbidden}`)
}

for (const fragment of [
  "VITE_CANONICAL_WALLET_CANARY_BUILD === 'true'",
  "VITE_CANONICAL_WALLET_BROADCAST_ENABLED === 'true'",
  'CANARY_BUILD &&',
  'revalidateCanonicalWalletExecution(',
  'const executionAuthorization = await revalidateCanonicalWalletExecution(',
  'broadcastCanonicalWalletSend(',
  'persistPendingWalletSubmissionRecovery(executionAuthorization, txHash)',
  'registerExistingHash(txHash, executionAuthorization)',
]) {
  assert.ok(sendScreen.includes(fragment), `Send screen missing canary invariant: ${fragment}`)
}

const revalidateIndex = sendScreen.indexOf('const executionAuthorization = await revalidateCanonicalWalletExecution(')
const providerIndex = sendScreen.indexOf('const ethereumProvider = await embeddedWallet.getEthereumProvider()', revalidateIndex)
const broadcastIndex = sendScreen.indexOf('const txHash = await broadcastCanonicalWalletSend(', revalidateIndex)
const persistIndex = sendScreen.indexOf('persistPendingWalletSubmissionRecovery(executionAuthorization, txHash)')
const registerIndex = sendScreen.indexOf('await registerExistingHash(txHash, executionAuthorization)')
assert.ok(revalidateIndex >= 0, 'Pre-broadcast server execution revalidation is required.')
assert.ok(providerIndex > revalidateIndex, 'Server execution revalidation must happen before Privy provider access in the broadcast path.')
assert.ok(broadcastIndex > providerIndex, 'Broadcast must happen only after execution revalidation and provider acquisition.')
assert.ok(persistIndex > broadcastIndex, 'Returned tx hash must be persisted after broadcast.')
assert.ok(registerIndex > persistIndex, 'Same hash must be persisted before CTG One registration.')

for (const fragment of [
  'VITE_CANONICAL_WALLET_CANARY_BUILD=false',
  'VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false',
]) {
  assert.ok(envExample.includes(fragment), `Default environment must remain fail-closed: ${fragment}`)
}

for (const fragment of [
  'workflow_dispatch:',
  'I_UNDERSTAND_REAL_POLYGON_BROADCAST',
  'environment: wallet-canary',
  "VITE_CANONICAL_WALLET_CANARY_BUILD: 'true'",
  "VITE_CANONICAL_WALLET_BROADCAST_ENABLED: 'true'",
  'Upload canary artifact only',
  'retention-days: 1',
]) {
  assert.ok(canaryWorkflow.includes(fragment), `Canary workflow missing safety invariant: ${fragment}`)
}
for (const forbidden of [
  'vercel-action',
  'firebase deploy',
  'supabase db push',
]) {
  assert.ok(!canaryWorkflow.includes(forbidden), `Canary readiness workflow must build an artifact, not deploy automatically: ${forbidden}`)
}

console.log('CTG One Wallet Canary Readiness invariants: PASS')
