import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const [
  hookV2,
  hookV3,
  hookV4,
  navigation,
  identityGate,
  app,
  vite,
  tsconfigRaw,
  packageRaw,
  envExample,
] = await Promise.all([
  read('src/hooks/useCanonicalWalletIdentityLinkV2.ts'),
  read('src/hooks/useCanonicalWalletIdentityLinkV3.ts'),
  read('src/hooks/useCanonicalWalletIdentityLinkV4.ts'),
  read('src/hooks/usePersistentWalletNavigation.ts'),
  read('src/components/CanonicalWalletIdentityGate.tsx'),
  read('src/App.tsx'),
  read('vite.config.ts'),
  read('tsconfig.json'),
  read('package.json'),
  read('.env.example'),
])

const tsconfig = JSON.parse(tsconfigRaw)
const pkg = JSON.parse(packageRaw)

function requireFragments(source, label, fragments) {
  for (const fragment of fragments) {
    assert.ok(source.includes(fragment), `${label} missing invariant: ${fragment}`)
  }
}

// Resume ownership must be singular. V2 is diagnostics-only; it must never
// launch the older refreshUser()-dependent mutation automatically after mount.
for (const forbidden of [
  'hasValidLegacyIdentityCheckpoint',
  'observeWalletIdentityAutoResume',
  "mutate('legacy_preserve')",
  'autoResumeAttemptedRef',
]) {
  assert.ok(
    !hookV2.includes(forbidden),
    `V2 diagnostic facade must not own authenticated resume: ${forbidden}`,
  )
}
requireFragments(hookV2, 'V2 diagnostic-only facade', [
  "resumeCoordinator: 'authenticated_snapshot' as const",
  'function providerFailureCode(',
  'function refineIdentityFailure(',
  'const identityRootCauseCode = errorCode(observedError)',
])

// V3 is the only authenticated resume coordinator. It must consume the already
// authenticated Privy snapshot and re-prove ownership before custom-auth link.
requireFragments(hookV3, 'V3 authenticated snapshot coordinator', [
  'user: activePrivyUser',
  'recoverFromAuthenticatedSnapshot',
  'readEmbeddedWallets(activePrivyUser)',
  'inspectCanonicalPrivyOwnership(',
  'requireFreshCanonicalAccessToken(',
  'linkWithCustomJwt(accessToken)',
  'getIdentityToken()',
  'bootstrapCanonicalLegacyWalletIdentity(accessToken, identityToken)',
  'verifyLegacyCanonicalIdentityPostcondition(accessToken, {',
  'clearLegacyIdentityCheckpoint()',
  "linkMode !== 'legacy_preserve' || !canUseSnapshotRecovery || recoveryPending",
  'snapshotRecoveryAvailable: canUseSnapshotRecovery',
])
assert.ok(
  !hookV3.includes('refreshUser'),
  'Authenticated snapshot recovery must not depend on Privy refreshUser().',
)

const ownershipIndex = hookV3.indexOf('inspectCanonicalPrivyOwnership(')
const linkIndex = hookV3.indexOf('linkWithCustomJwt(accessToken)', ownershipIndex)
const signedIdentityIndex = hookV3.indexOf('getIdentityToken()', Math.max(linkIndex, ownershipIndex))
const bootstrapIndex = hookV3.indexOf('bootstrapCanonicalLegacyWalletIdentity(accessToken, identityToken)', signedIdentityIndex)
const postconditionIndex = hookV3.indexOf('verifyLegacyCanonicalIdentityPostcondition(accessToken, {', bootstrapIndex)
const checkpointClearIndex = hookV3.indexOf('clearLegacyIdentityCheckpoint()', postconditionIndex)
assert.ok(
  ownershipIndex >= 0
    && linkIndex > ownershipIndex
    && signedIdentityIndex > linkIndex
    && bootstrapIndex > signedIdentityIndex
    && postconditionIndex > bootstrapIndex
    && checkpointClearIndex > postconditionIndex,
  'Authenticated resume order must be ownership -> custom auth -> signed identity -> bootstrap -> canonical postcondition -> checkpoint clear.',
)

// V4 must be the public runtime surface so diagnostics and retry policy apply to
// both the legacy base path and the V3 authenticated-snapshot path.
requireFragments(hookV4, 'V4 runtime policy facade', [
  'useCanonicalWalletIdentityLinkV3()',
  'identityRootCauseCode,',
  'identityRootCauseCategory,',
  'identityRetryPolicy,',
  "return 'safe_resume'",
  "return 'operator_review'",
  "return 'reauthenticate'",
])
requireFragments(vite, 'Vite identity facade', [
  "find: /^@\\/hooks\\/useCanonicalWalletIdentityLink$/",
  './src/hooks/useCanonicalWalletIdentityLinkV4.ts',
])
assert.equal(
  tsconfig.compilerOptions?.paths?.['@/hooks/useCanonicalWalletIdentityLink']?.[0],
  './src/hooks/useCanonicalWalletIdentityLinkV4.ts',
  'TypeScript and Vite must resolve the same V4 identity facade.',
)

// A verified canonical read model alone is insufficient. The active Privy
// principal and wallet must reproduce the server proof before WalletApp renders.
requireFragments(identityGate, 'canonical identity proof gate', [
  'useCanonicalWalletIdentityProof({',
  "overview.data?.identity?.status === 'verified'",
  'if (identityProof.isPending)',
  'if (identityProof.error || !identityProof.data)',
  'assertCanonicalWalletAddress(embeddedPrivyWallets[0].address, canonicalWallet.address)',
  'return children',
])
const proofPendingIndex = identityGate.indexOf('if (identityProof.isPending)')
const proofErrorIndex = identityGate.indexOf('if (identityProof.error || !identityProof.data)')
const verifiedChildrenIndex = identityGate.indexOf('return children', proofErrorIndex)
assert.ok(
  proofPendingIndex >= 0 && proofErrorIndex > proofPendingIndex && verifiedChildrenIndex > proofErrorIndex,
  'WalletApp must render only after canonical identity proof has resolved successfully.',
)

// Navigation certification: route persistence is canonical-user scoped, browser
// history is semantic, logout clears owner state, and account switches fail home.
requireFragments(navigation, 'owner-scoped semantic navigation', [
  "const STORAGE_KEY = 'ctg.wallet.navigation.v2'",
  'window.location.pathname',
  "window.history.pushState(nextState, '', url)",
  "window.addEventListener('popstate', onPopState)",
  'const persistedOwner = record?.ownerId ?? legacyRecord?.ownerId ?? historyOwner',
  'if (persistedOwner && persistedOwner !== ownerId)',
  'clearPersistedNavigation()',
  "writeSessionRecord(ownerId, 'home', updatedAt)",
  'if (!authenticated || !canonicalUserId)',
  "replaceAnonymousPath('home')",
  'if (historyOwner && historyOwner !== ownerId)',
])

requireFragments(app, 'screen fault isolation', [
  '<ErrorBoundary context={screen} resetKey={screen}>',
  'screen === \'profile\' && <ProfileScreen',
  'screen === \'portfolio\' && <PortfolioScreen',
])

assert.match(
  envExample,
  /^VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false$/m,
  'Authenticated certification must not enable real-money broadcast.',
)

const buildVercel = String(pkg.scripts?.['build:vercel'] ?? '')
assert.ok(
  buildVercel.includes('test-authenticated-identity-navigation-certification.mjs'),
  'Authenticated identity/navigation certification gate must block production builds.',
)
assert.ok(
  buildVercel.indexOf('test-authenticated-identity-navigation-certification.mjs')
    < buildVercel.indexOf('write-runtime-manifest.mjs'),
  'Certification gate must run before runtime manifest generation and compilation.',
)
const platformGate = String(pkg.scripts?.['test:platform'] ?? '')
assert.ok(
  platformGate.includes('test-authenticated-identity-navigation-certification.mjs'),
  'Authenticated identity/navigation certification gate must run in test:platform.',
)

console.log('Authenticated identity + semantic navigation certification contract: PASS')
