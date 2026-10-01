import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const files = {
  transport: path.join(root, 'src/services/identityBoundaryFetch.ts'),
  ownership: path.join(root, 'src/services/canonicalPrivyOwnershipApi.ts'),
  bootstrap: path.join(root, 'src/services/canonicalLegacyWalletClaimApi.ts'),
  consistency: path.join(root, 'src/services/canonicalIdentityConsistency.ts'),
  observability: path.join(root, 'src/services/walletIdentityObservability.ts'),
  hook: path.join(root, 'src/hooks/useCanonicalWalletIdentityLink.ts'),
  hookV2: path.join(root, 'src/hooks/useCanonicalWalletIdentityLinkV2.ts'),
  hookV3: path.join(root, 'src/hooks/useCanonicalWalletIdentityLinkV3.ts'),
  hookV4: path.join(root, 'src/hooks/useCanonicalWalletIdentityLinkV4.ts'),
  gateV2: path.join(root, 'src/components/CanonicalWalletIdentityGateV2.tsx'),
  viteConfig: path.join(root, 'vite.config.ts'),
  tsconfig: path.join(root, 'tsconfig.json'),
  packageJson: path.join(root, 'package.json'),
}

for (const [label, file] of Object.entries(files)) {
  if (!fs.existsSync(file)) {
    throw new Error(`identity network boundary ${label} file missing: ${path.relative(root, file)}`)
  }
}

const transport = fs.readFileSync(files.transport, 'utf8')
const ownership = fs.readFileSync(files.ownership, 'utf8')
const bootstrap = fs.readFileSync(files.bootstrap, 'utf8')
const consistency = fs.readFileSync(files.consistency, 'utf8')
const observability = fs.readFileSync(files.observability, 'utf8')
const hook = fs.readFileSync(files.hook, 'utf8')
const hookV2 = fs.readFileSync(files.hookV2, 'utf8')
const hookV3 = fs.readFileSync(files.hookV3, 'utf8')
const hookV4 = fs.readFileSync(files.hookV4, 'utf8')
const gateV2 = fs.readFileSync(files.gateV2, 'utf8')
const viteConfig = fs.readFileSync(files.viteConfig, 'utf8')
const tsconfig = fs.readFileSync(files.tsconfig, 'utf8')
const pkg = JSON.parse(fs.readFileSync(files.packageJson, 'utf8'))

function requireFragments(source, label, fragments) {
  for (const fragment of fragments) {
    if (!source.includes(fragment)) {
      throw new Error(`${label} missing invariant fragment: ${fragment}`)
    }
  }
}

requireFragments(transport, 'bounded identity transport', [
  "type IdentityBoundaryFailureKind = 'timeout' | 'network' | 'aborted'",
  'const controller = new AbortController()',
  'setTimeout(() => {',
  'controller.abort(',
  "throw new IdentityBoundaryFetchError('timeout')",
  "throw new IdentityBoundaryFetchError('network')",
  "throw new IdentityBoundaryFetchError('aborted')",
  'retryStatuses.has(response.status)',
  'attempt + 1 < maxAttempts',
])

requireFragments(ownership, 'ownership preflight boundary', [
  "from '@/services/identityBoundaryFetch'",
  'const OWNERSHIP_PREFLIGHT_TIMEOUT_MS = 12_000',
  'const OWNERSHIP_PREFLIGHT_TRANSIENT_STATUSES = new Set([502, 503, 504])',
  'fetchIdentityBoundary(',
  'maxAttempts: 2',
  "'PRIVY_OWNERSHIP_PREFLIGHT_TIMEOUT'",
  "'PRIVY_OWNERSHIP_PREFLIGHT_UNAVAILABLE'",
  'response.status === 409',
  "'PRIVY_IDENTITY_OWNERSHIP_CONFLICT'",
  "credentials: 'omit'",
])

requireFragments(bootstrap, 'legacy bootstrap boundary', [
  "from '@/services/identityBoundaryFetch'",
  'const LEGACY_BOOTSTRAP_TIMEOUT_MS = 15_000',
  'const LEGACY_BOOTSTRAP_TRANSIENT_STATUSES = new Set([502, 503, 504])',
  'fetchIdentityBoundary(',
  'maxAttempts: 2',
  "'LEGACY_WALLET_CLAIM_TIMEOUT'",
  "'LEGACY_WALLET_CLAIM_ABORTED'",
  "'LEGACY_WALLET_CLAIM_UNAVAILABLE'",
  "'Privy-ID-Token': identityToken",
  'body: JSON.stringify({})',
  "credentials: 'omit'",
])

for (const forbidden of [
  'historicalWalletAddress:',
  'historicalPrivyUserId:',
  'walletAddress:',
  'providerUserId:',
  'privyUserId:',
]) {
  if (bootstrap.includes(forbidden)) {
    throw new Error(`legacy bootstrap must not send browser identity provenance: ${forbidden}`)
  }
}

requireFragments(consistency, 'canonical final consistency boundary', [
  'export async function requireFreshCanonicalAccessToken(',
  "'CANONICAL_SESSION_EXPIRED'",
  "'CANONICAL_SESSION_INVALID'",
  "'CANONICAL_SESSION_CHANGED'",
  'export async function verifyLegacyCanonicalIdentityPostcondition(',
  "ownership.state !== 'already_same_principal'",
  'ownership.historicalWalletOwnerVerified !== true',
  "overview.identity?.provider !== 'privy'",
  "overview.identity.status !== 'verified'",
  "overview.identity.linkMode !== 'legacy_preserve'",
  "account.accountKind === 'embedded'",
  'account.isPrimary',
  'account.legacyPreserved',
  "'LEGACY_WALLET_PRESERVATION_FAILED'",
  'POSTCONDITION_CONVERGENCE_DELAYS_MS',
])

requireFragments(observability, 'canonical verification observability', [
  "export type WalletIdentityObservedPhase =",
  "| 'verifying_canonical_identity'",
  "scope.setTag('ctg.wallet.identity_stage', stage)",
])

requireFragments(hookV2, 'privacy-safe Privy root-cause diagnostics', [
  'export type PrivyRootCauseCategory =',
  "| 'ownership_conflict'",
  "| 'privy_configuration'",
  "| 'provider_propagation'",
  "| 'provider_transport'",
  "'PRIVY_CUSTOM_AUTH_NOT_ENABLED'",
  "'PRIVY_CUSTOM_AUTH_ISSUER_REJECTED'",
  "'PRIVY_CUSTOM_AUTH_AUDIENCE_REJECTED'",
  "'PRIVY_CUSTOM_AUTH_VERIFICATION_KEY_REJECTED'",
  "'PRIVY_CUSTOM_AUTH_ALGORITHM_REJECTED'",
  "'PRIVY_CUSTOM_AUTH_SUBJECT_REJECTED'",
  "'PRIVY_CUSTOM_AUTH_JWT_EXPIRED'",
  "'PRIVY_CUSTOM_AUTH_JWT_REJECTED'",
  "'PRIVY_IDENTITY_OWNERSHIP_CONFLICT'",
  "'PRIVY_CUSTOM_AUTH_LINK_NOT_MATERIALIZED'",
  "'PRIVY_CUSTOM_AUTH_RELATIONSHIP_NOT_SIGNED'",
  'function normalizedProviderSignal(state: unknown): string',
  'function refineIdentityFailure(',
  'const identityRootCauseCode = errorCode(observedError)',
  'const identityRootCauseCategory = rootCauseCategory(identityRootCauseCode)',
  'errorCode: identityRootCauseCode,',
])

for (const forbiddenTelemetryFragment of [
  'canonicalUserId,\n      errorCode:',
  'walletAddress,\n      errorCode:',
  'privyUserId,\n      errorCode:',
  'normalizedProviderSignal(jwtLinkState)',
]) {
  if (hookV2.includes(forbiddenTelemetryFragment)) {
    throw new Error(`Privy root-cause diagnostics must not emit dynamic identity data: ${forbiddenTelemetryFragment}`)
  }
}

requireFragments(hookV3, 'authenticated snapshot recovery facade', [
  'useCanonicalWalletIdentityLinkV2()',
  'recoverFromAuthenticatedSnapshot',
  'snapshotRecoveryAvailable: canUseSnapshotRecovery',
  'const effectiveError = recoveryError ?? base.error',
])

requireFragments(hookV4, 'active runtime root-cause and retry policy facade', [
  'useCanonicalWalletIdentityLinkV3()',
  'export type IdentityRetryPolicy =',
  "| 'safe_resume'",
  "| 'operator_review'",
  "| 'reauthenticate'",
  "| 'hold'",
  'const CUSTOM_AUTH_BOUNDARY_CODES = new Set([',
  'function resolveRuntimeRootCauseCode(',
  'function classifyRootCauseCategory(',
  'function retryPolicyFor(',
  "providerCode === 'PRIVY_IDENTITY_OWNERSHIP_CONFLICT'",
  "code === 'PRIVY_CUSTOM_AUTH_PROVIDER_REJECTED'",
  "code === 'PRIVY_IDENTITY_REFRESH_FAILED'",
  'const effectiveErrorCode = errorCode(base.error)',
  'base.providerDiagnosticCode,',
  'identityRootCauseCode,',
  'identityRootCauseCategory,',
  'identityRetryPolicy,',
])

requireFragments(gateV2, 'operator-safe identity read-only gate', [
  'const code = identityLink.identityRootCauseCode ?? errorCode(identityLink.error)',
  'const category = identityLink.identityRootCauseCategory',
  'const retryPolicy = identityLink.identityRetryPolicy',
  "const resumeAllowed = retryPolicy === 'safe_resume'",
  'if (!resumeAllowed) return',
  'data-ctg-wallet-identity-root-cause={code ?? \'pending\'}',
  'data-ctg-wallet-identity-root-category={category}',
  'data-ctg-wallet-identity-retry-policy={retryPolicy}',
  "category === 'privy_configuration'",
  "category === 'canonical_session'",
  'No repitas el OTP',
])

requireFragments(viteConfig, 'Vite active identity facade', [
  "find: /^@\\/hooks\\/useCanonicalWalletIdentityLink$/",
  "./src/hooks/useCanonicalWalletIdentityLinkV4.ts",
])
requireFragments(tsconfig, 'TypeScript active identity facade', [
  '"@/hooks/useCanonicalWalletIdentityLink": ["./src/hooks/useCanonicalWalletIdentityLinkV4.ts"]',
])

if (viteConfig.includes('useCanonicalWalletIdentityLinkV3.ts')) {
  throw new Error('Vite must not bypass the V4 runtime root-cause facade')
}
if (tsconfig.includes('useCanonicalWalletIdentityLinkV2.ts')) {
  throw new Error('TypeScript must type-check the same V4 identity facade used at runtime')
}

// The mutating historical-link path must prove server ownership before invoking
// Privy custom-auth. Resume paths can bootstrap without another preflight only
// after the provider relationship is already cryptographically matched; the
// backend bootstrap independently verifies the signed identity token again.
const ownershipIndex = hook.indexOf('await inspectCanonicalPrivyOwnership(')
const linkIndex = hook.indexOf('linkWithCustomJwt(accessToken)')
const convergenceAfterLinkIndex = hook.indexOf('await getConvergedIdentityToken(', linkIndex)
const bootstrapAfterLinkIndex = hook.indexOf('await bootstrapCanonicalLegacyWalletIdentity(', convergenceAfterLinkIndex)
const verifyAfterBootstrapIndex = hook.indexOf('await verifyLegacyCanonicalIdentityPostcondition(', bootstrapAfterLinkIndex)
if (!(
  ownershipIndex >= 0
  && linkIndex > ownershipIndex
  && convergenceAfterLinkIndex > linkIndex
  && bootstrapAfterLinkIndex > convergenceAfterLinkIndex
  && verifyAfterBootstrapIndex > bootstrapAfterLinkIndex
)) {
  throw new Error('mutating legacy ceremony must preflight ownership, link custom auth, converge signed identity, persist canonically, then certify read-after-write state')
}

const freshTokenBoundaryCount = hook.split('requireFreshCanonicalAccessToken(').length - 1
if (freshTokenBoundaryCount < 6) {
  throw new Error(`legacy ceremony must reacquire CTG One auth across decisive boundaries; found ${freshTokenBoundaryCount}`)
}

const checkpointClearAfterVerifyIndex = hook.indexOf('clearLegacyIdentityCheckpoint()', verifyAfterBootstrapIndex)
if (checkpointClearAfterVerifyIndex < verifyAfterBootstrapIndex) {
  throw new Error('legacy continuity checkpoint must remain armed until canonical postcondition verification succeeds')
}

requireFragments(hook, 'canonical ceremony subject pinning', [
  'const canonicalUserId = canonical.user.id',
  "setPhase('verifying_canonical_identity')",
  'canonical.getAccessToken,',
  'canonicalUserId,',
])

const platformGate = String(pkg.scripts?.['test:platform'] ?? '')
if (!platformGate.includes('test:identity-network-boundary')) {
  throw new Error('identity network boundary gate must run in test:platform')
}
if (!String(pkg.scripts?.['build:vercel'] ?? '').includes('test-identity-network-boundary.mjs')) {
  throw new Error('identity network boundary gate must block Vercel production builds')
}

console.log('Identity network + consistency + root-cause + active runtime parity audit: PASS')
