import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const [packageRaw, config, canaryPreflight, revalidation, sendScreen, envExample, canaryWorkflow, readinessDoc] = await Promise.all([
  read('package.json'),
  read('src/config/ctgOne.ts'),
  read('src/services/walletCanaryPreflight.ts'),
  read('src/services/walletExecutionRevalidation.ts'),
  read('src/screens/SendScreen.tsx'),
  read('.env.example'),
  read('.github/workflows/wallet-canary.yml'),
  read('docs/WALLET_CANARY_READINESS.md'),
])

const pkg = JSON.parse(packageRaw)
assert.equal(pkg.version, '1.2.0', 'Canary readiness must remain on the reviewed 1.2 client baseline.')
assert.equal(pkg.engines?.node, '>=24.19.0 <25.0.0', 'Canary client hosting compatibility must accept the current Vercel Node 24 runtime without widening beyond Node 24.')

for (const fragment of [
  'CTG_ONE_WALLET_CANARY_PREFLIGHT_PATH',
  '/api/wallet/canary/preflight',
  'getCanonicalWalletCanaryPreflightUrl',
  'getCanonicalWalletIntentExecutionRevalidationUrl',
  '?execution=canary',
]) {
  assert.ok(config.includes(fragment), `Canary execution URL missing invariant: ${fragment}`)
}

for (const fragment of [
  "WALLET_CANARY_PREFLIGHT_VERSION = 'ctg-wallet-canary-preflight-v1'",
  'assertCanonicalWalletCanaryReadyForProviderAccess(',
  'assertCanonicalWalletCanaryReadyForExecution(',
  'getCanonicalWalletCanaryPreflightUrl()',
  'const clientCommitSha = getCanonicalWalletBuildCommitSha()',
  'body: JSON.stringify({',
  'version: WALLET_CANARY_PREFLIGHT_VERSION,',
  'clientCommitSha,',
  "parsed.status === 'ready_for_activation'",
  "parsed.status === 'ready_for_canary_execution'",
  "parsed.executionMode === 'disabled'",
  "parsed.executionMode === 'canary'",
  "typeof value.canaryGuardrailsConfigured !== 'boolean'",
  'canaryGuardrailsConfigured: value.canaryGuardrailsConfigured',
  '!checks.schemaCompatible',
  '!checks.canaryUserConfigured',
  '!checks.canaryGuardrailsConfigured',
  '!checks.reviewedClientCommit',
  '!checks.verifiedPrimaryPrivyWallet',
  '!checks.polygonRpcHealthy',
  'checks.polygonChainId !== CTG_ONE_POLYGON_CHAIN_ID',
  '!checks.nativeGasBalanceAvailable',
  'parsed.blockers.length !== 0',
  "throw new CanonicalWalletApiError('WALLET_CANARY_PROVIDER_PREFLIGHT_NOT_READY', 409)",
  "throw new CanonicalWalletApiError('WALLET_CANARY_PREFLIGHT_NOT_READY', 409)",
]) {
  assert.ok(canaryPreflight.includes(fragment), `Canary preflight client missing invariant: ${fragment}`)
}
for (const forbidden of ['getEthereumProvider(', '.getSigner(', '.sendTransaction(', 'eth_sendTransaction', 'privateKey']) {
  assert.ok(!canaryPreflight.includes(forbidden), `Canary preflight client must remain non-signing: ${forbidden}`)
}

for (const fragment of [
  'revalidateCanonicalWalletExecution(',
  'assertCanonicalWalletCanaryReadyForExecution(token, signal)',
  'bindCanonicalWalletCanaryClient(token, original.id, signal)',
  'clientBinding.intentId !== original.id',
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
for (const forbidden of ['.getSigner(', '.sendTransaction(', 'eth_sendTransaction', 'privateKey']) {
  assert.ok(!revalidation.includes(forbidden), `Execution revalidation must remain non-signing: ${forbidden}`)
}

const readinessIndex = revalidation.indexOf('await assertCanonicalWalletCanaryReadyForExecution(token, signal)')
const bindingIndex = revalidation.indexOf('await bindCanonicalWalletCanaryClient(token, original.id, signal)')
const authorizationFetchIndex = revalidation.indexOf('getCanonicalWalletIntentExecutionRevalidationUrl(original.id)')
assert.ok(readinessIndex >= 0, 'Authenticated server canary execution preflight is required.')
assert.ok(bindingIndex > readinessIndex, 'Reviewed client provenance must bind only after current preflight succeeds.')
assert.ok(authorizationFetchIndex > bindingIndex, 'Durable client provenance must bind before the final authorization replay.')

for (const fragment of [
  "VITE_CANONICAL_WALLET_CANARY_BUILD === 'true'",
  "VITE_CANONICAL_WALLET_BROADCAST_ENABLED === 'true'",
  'CANARY_BUILD &&',
  'if (CANARY_BUILD)',
  'await assertCanonicalWalletCanaryReadyForProviderAccess(accessToken)',
  'const executionAuthorization = await revalidateCanonicalWalletExecution(',
  'broadcastCanonicalWalletSend(',
  'persistPendingWalletSubmissionRecovery(executionAuthorization, txHash)',
  'registerExistingHash(txHash, executionAuthorization)',
  'if (!authorized || !preflight || pendingRegistrationHash || submitted) return false',
  'no se permite firmar a ciegas',
  '<CanaryEvidenceActions intentId={intent.id} terminal={terminal} />',
]) {
  assert.ok(sendScreen.includes(fragment), `Send screen missing canary invariant: ${fragment}`)
}

const preparationGateIndex = sendScreen.indexOf('await assertCanonicalWalletCanaryReadyForProviderAccess(accessToken)')
const firstProviderIndex = sendScreen.indexOf('const ethereumProvider = await embeddedWallet.getEthereumProvider()')
assert.ok(preparationGateIndex >= 0, 'Canary build must pass authenticated provider-readiness preflight before any Privy provider access.')
assert.ok(firstProviderIndex > preparationGateIndex, 'The first Privy provider access must happen only after provider-readiness preflight.')

const revalidateIndex = sendScreen.indexOf('const executionAuthorization = await revalidateCanonicalWalletExecution(')
const broadcastProviderIndex = sendScreen.indexOf('const ethereumProvider = await embeddedWallet.getEthereumProvider()', revalidateIndex)
const broadcastIndex = sendScreen.indexOf('const txHash = await broadcastCanonicalWalletSend(', revalidateIndex)
const persistIndex = sendScreen.indexOf('persistPendingWalletSubmissionRecovery(executionAuthorization, txHash)')
const registerIndex = sendScreen.indexOf('await registerExistingHash(txHash, executionAuthorization)')
assert.ok(revalidateIndex >= 0, 'Pre-broadcast server execution boundary is required.')
assert.ok(broadcastProviderIndex > revalidateIndex, 'Preflight + durable provenance + authorization replay must finish before Privy provider access in the broadcast path.')
assert.ok(broadcastIndex > broadcastProviderIndex, 'Broadcast must happen only after the server execution boundary and provider acquisition.')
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
  "REQUIRED_SERVER_MIGRATION: '0091'",
  "REQUIRED_SERVER_MIGRATION_COUNT: '91'",
  "VITE_CANONICAL_WALLET_CANARY_BUILD: 'false'",
  "VITE_CANONICAL_WALLET_BROADCAST_ENABLED: 'false'",
  "VITE_CANONICAL_WALLET_CANARY_BUILD: 'true'",
  "VITE_CANONICAL_WALLET_BROADCAST_ENABLED: 'true'",
  'Verify commit provenance is embedded in built artifact',
  'requiredServerMigration: process.env.REQUIRED_SERVER_MIGRATION',
  'requiredServerMigrationCount: Number(process.env.REQUIRED_SERVER_MIGRATION_COUNT)',
  'serverCanaryGuardrailsRequired: true',
  'authenticatedExecutionPreflightRequired: true',
  'durableClientBindingRequired: true',
  'terminalEvidenceBundleRequired: true',
  'automaticDeployment: false',
  'canary-files.sha256',
  'Upload canary artifact only',
  'retention-days: 1',
]) {
  assert.ok(canaryWorkflow.includes(fragment), `Canary workflow missing safety invariant: ${fragment}`)
}
for (const forbidden of [
  'vercel-action',
  'firebase deploy',
  'supabase db push',
  'WALLET_CRYPTO_SEND_CANARY_ASSET_SYMBOL',
  'WALLET_CRYPTO_SEND_CANARY_MAX_AMOUNT_BASE_UNITS',
  'WALLET_CRYPTO_SEND_CANARY_DESTINATION_ADDRESS',
]) {
  assert.ok(!canaryWorkflow.includes(forbidden), `Canary workflow must not deploy or receive server-only guardrail values: ${forbidden}`)
}

for (const fragment of [
  'non-bypassable for fresh authorization',
  'fresh signing authority cannot be created',
  'durable client commit binding',
  'Last-moment kill-switch',
  'persist that exact hash first',
  'terminal evidence bundle',
  'restore `WALLET_CRYPTO_SEND_EXECUTION_MODE=disabled`',
  '0091_wallet_canary_execution_guardrails_v1',
  'canaryGuardrailsConfigured=true',
  'WALLET_CRYPTO_SEND_CANARY_ASSET_SYMBOL',
  'WALLET_CRYPTO_SEND_CANARY_MAX_AMOUNT_BASE_UNITS',
  'WALLET_CRYPTO_SEND_CANARY_DESTINATION_ADDRESS',
  'All three values must be configured together.',
  'single-flight',
  'Public rollout, COP withdrawal, P2P, swaps and multi-chain money movement are outside this phase.',
]) {
  assert.ok(readinessDoc.includes(fragment), `Canary readiness documentation missing invariant: ${fragment}`)
}

console.log('CTG One Wallet Polygon Canary migration-0091 guardrail execution invariants: PASS')
