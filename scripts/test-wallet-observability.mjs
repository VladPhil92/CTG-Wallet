import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const [
  packageRaw,
  main,
  observability,
  identityObservability,
  identityFacade,
  sendExecution,
  envExample,
  stagingWorkflow,
  androidRelease,
  iosRelease,
  observabilityDoc,
  correlationDoc,
] = await Promise.all([
  read('package.json'),
  read('src/main.tsx'),
  read('src/services/walletObservability.ts'),
  read('src/services/walletIdentityObservability.ts'),
  read('src/hooks/useCanonicalWalletIdentityLinkV2.ts'),
  read('src/services/walletSendExecution.ts'),
  read('.env.example'),
  read('.github/workflows/deploy-staging.yml'),
  read('.github/workflows/android-release.yml'),
  read('.github/workflows/ios-release.yml'),
  read('docs/WALLET_PRODUCTION_OBSERVABILITY.md'),
  read('docs/WALLET_CORRELATION_OPERATIONS.md'),
])

const pkg = JSON.parse(packageRaw)
assert.ok(
  pkg.scripts?.['test:platform']?.includes('test-wallet-observability.mjs'),
  'Production observability invariants must run inside test:platform.',
)

for (const fragment of [
  "VITE_SENTRY_ENVIRONMENT",
  "VITE_CTG_WALLET_BUILD_COMMIT",
  'release: sentryRelease',
  'sendDefaultPii: false',
  'replaysSessionSampleRate: 0',
  'replaysOnErrorSampleRate: 0',
  "breadcrumb.category === 'fetch'",
  "breadcrumb.category === 'xhr'",
  "breadcrumb.category === 'console'",
  'delete event.user',
  'delete event.request',
  'delete event.extra',
  "Sentry.setTag('ctg.wallet.surface'",
  "Sentry.setTag('ctg.wallet.canary_build'",
  "Sentry.setTag('ctg.wallet.broadcast_enabled'",
  'installWalletFetchObservability()',
]) {
  assert.ok(main.includes(fragment), `Sentry runtime missing privacy/release invariant: ${fragment}`)
}

for (const fragment of [
  "| 'intent_create'",
  "| 'provider_preflight'",
  "| 'authorize'",
  "| 'execution_revalidation'",
  "| 'client_provenance'",
  "| 'broadcast'",
  "| 'submit'",
  "| 'reconcile'",
  "| 'evidence'",
  "category: 'ctg.wallet.lifecycle'",
  "op: 'ctg.wallet.lifecycle'",
  'Sentry.startSpan(',
  'response.status',
  'originalFetch(input, init)',
  "captureMessage('CTG Wallet lifecycle failure', 'error')",
]) {
  assert.ok(observability.includes(fragment), `Wallet observability missing invariant: ${fragment}`)
}

for (const fragment of [
  'export async function walletIntentFingerprint(intentId: string)',
  'intentId.trim().toLowerCase()',
  "globalThis.crypto.subtle.digest('SHA-256', bytes)",
  ".slice(0, 16)",
  "'ctg.wallet.intent_fingerprint': intentFingerprint",
  "scope.setTag('ctg.wallet.intent_fingerprint', intentFingerprint)",
  'const intentFingerprint = observed.intentId',
  'await walletIntentFingerprint(observed.intentId)',
]) {
  assert.ok(observability.includes(fragment), `Wallet correlation missing privacy-safe invariant: ${fragment}`)
}

for (const forbidden of [
  'response.json(',
  'response.text(',
  '.headers',
  'Authorization',
  'accessToken',
  'canonicalUserId',
  'destinationAddress',
  'amountBaseUnits',
  'txHash',
  'walletAddress',
  'privateKey',
  'seedPhrase',
  "'ctg.wallet.intent_id'",
  'scope.setTag(\'ctg.wallet.intentId\'',
]) {
  assert.ok(!observability.includes(forbidden), `Wallet observability must not inspect/capture sensitive data: ${forbidden}`)
}

for (const fragment of [
  "| 'provider_ownership'",
  "| 'identity_link'",
  "| 'legacy_bootstrap'",
  "| 'overview_refresh'",
  "category: 'ctg.wallet.identity'",
  "category: 'ctg.wallet.identity.http'",
  "op: 'ctg.wallet.identity'",
  "scope.setTag('ctg.wallet.operation', 'identity_convergence')",
  "captureMessage(\n      'CTG Wallet identity convergence failure'",
  "url.pathname === '/api/wallet/identity/provider-ownership'",
  "url.pathname === '/api/wallet/identity/link'",
  "url.pathname === '/api/wallet/identity/legacy-bootstrap'",
  "url.pathname === '/api/wallet/overview'",
  'originalFetch(input, init)',
]) {
  assert.ok(identityObservability.includes(fragment), `Identity observability missing invariant: ${fragment}`)
}

for (const forbidden of [
  'response.json(',
  'response.text(',
  '.headers',
  'Authorization',
  'accessToken',
  'canonicalUserId',
  'privyUserId',
  'walletAddress',
  'identityToken',
  'destinationAddress',
  'amountBaseUnits',
  'txHash',
]) {
  assert.ok(!identityObservability.includes(forbidden), `Identity telemetry must not inspect/capture sensitive data: ${forbidden}`)
}

const identityCoordinator = await read('src/hooks/useCanonicalWalletIdentityLinkV3.ts')
assert.ok(
  identityCoordinator.includes('armLegacyIdentityCheckpoint(canonicalUserId)'),
  'The authenticated identity coordinator must own the legacy checkpoint.',
)
assert.ok(
  !identityFacade.includes('observeWalletIdentityAutoResume()'),
  'The V2 facade must not independently resume identity mutations.',
)

for (const fragment of [
  "import {\n  installWalletIdentityFetchObservability,",
  'observeWalletIdentityState({',
  'lastObservedStateRef',
  "privyAuthenticated ? 'privy-authenticated' : 'privy-not-authenticated'",
  "identityRootCauseCode ?? 'no-error'",
  "resumeCoordinator: 'authenticated_snapshot'",
]) {
  assert.ok(identityFacade.includes(fragment), `Identity facade missing observability invariant: ${fragment}`)
}

for (const fragment of [
  "import { observeWalletLocalStage } from '@/services/walletObservability'",
  "return observeWalletLocalStage('broadcast'",
  "'WALLET_BROADCAST_FAILED', authorization.intent.id)",
]) {
  assert.ok(sendExecution.includes(fragment), `Reviewed broadcast boundary missing observability invariant: ${fragment}`)
}

for (const workflow of [stagingWorkflow, androidRelease, iosRelease]) {
  for (const fragment of [
    'VITE_CTG_WALLET_BUILD_COMMIT',
    'VITE_SENTRY_DSN',
    'VITE_SENTRY_ENVIRONMENT',
    "VITE_CANONICAL_WALLET_CANARY_BUILD",
    "VITE_CANONICAL_WALLET_BROADCAST_ENABLED",
  ]) {
    assert.ok(workflow.includes(fragment), `Release workflow missing observability/fail-closed invariant: ${fragment}`)
  }
}

for (const fragment of [
  'VITE_CANONICAL_WALLET_CANARY_BUILD=false',
  'VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false',
  'VITE_SENTRY_DSN=',
  'VITE_SENTRY_ENVIRONMENT=development',
]) {
  assert.ok(envExample.includes(fragment), `Environment template missing safe default: ${fragment}`)
}

for (const fragment of [
  'metadata-only',
  'request bodies',
  'response bodies',
  'wallet addresses or destination addresses',
  'transaction hashes',
  'session replay sample rate is `0`',
  'General release workflows explicitly keep both canary and broadcast gates false.',
  'Observability failure is never a reason to sign again, rebroadcast',
]) {
  assert.ok(observabilityDoc.includes(fragment), `Observability runbook missing invariant: ${fragment}`)
}

for (const fragment of [
  'SHA-256',
  'first 16 hexadecimal characters',
  '`ctg.wallet.intent_fingerprint`',
  '`intent_create` intentionally has no fingerprint',
  'registration-only',
  'must never trigger another broadcast',
  'VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false',
]) {
  assert.ok(correlationDoc.includes(fragment), `Correlation runbook missing invariant: ${fragment}`)
}

console.log('CTG One Wallet Production Observability + Identity Convergence + Correlation V2 invariants: PASS')
