import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const [
  vercelText,
  privySync,
  identityLink,
  legacyClaimApi,
  ctgOneConfig,
  identityGate,
  privyProvider,
  capabilityPolicy,
  runtimeVerifier,
] = await Promise.all([
  read('vercel.json'),
  read('src/providers/CanonicalPrivyAuthSync.tsx'),
  read('src/hooks/useCanonicalWalletIdentityLink.ts'),
  read('src/services/canonicalLegacyWalletClaimApi.ts'),
  read('src/config/ctgOne.ts'),
  read('src/components/CanonicalWalletIdentityGate.tsx'),
  read('src/providers/PrivyProvider.tsx'),
  read('src/services/walletCapabilityPolicy.ts'),
  read('scripts/verify-production-runtime-manifest.mjs'),
])

const vercel = JSON.parse(vercelText)
const env = vercel.build?.env ?? {}

assert.equal(env.VITE_PRIVY_JWT_AUTH_ENABLED, 'true', 'Canary readiness must preserve Privy auth derived from canonical CTG One JWT auth.')
assert.equal(env.VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED, 'true', 'Canary readiness must preserve the explicit trusted identity-link boundary.')
assert.equal(env.VITE_CANONICAL_WALLET_CANARY_BUILD, 'true', 'Production readiness must expose the reviewed canary preparation surface.')
assert.equal(env.VITE_CANONICAL_WALLET_BROADCAST_ENABLED, 'false', 'Production readiness must never enable transaction broadcast.')

for (const fragment of [
  'useSubscribeToJwtAuthWithFlag',
  "const featureEnabled = import.meta.env.VITE_PRIVY_JWT_AUTH_ENABLED === 'true'",
  "const canonicalIdentityVerified = overview.data?.identity?.status === 'verified'",
  'const enabled = featureEnabled && canonicalIdentityVerified',
  'getAccessToken',
  'if (!enabled || !isAuthenticated) return undefined',
]) {
  assert.ok(privySync.includes(fragment), `Canonical Privy auth sync missing invariant: ${fragment}`)
}
const syncGateIndex = privySync.indexOf('const enabled = featureEnabled && canonicalIdentityVerified')
const syncInvocationIndex = privySync.indexOf('useSubscribeToJwtAuthWithFlag({')
assert.ok(
  syncGateIndex >= 0 && syncInvocationIndex > syncGateIndex,
  'Automatic custom-JWT sync must be gated by an already-verified canonical identity.',
)

for (const fragment of [
  "import.meta.env.VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED === 'true'",
  "import.meta.env.VITE_PRIVY_JWT_AUTH_ENABLED === 'true'",
  "throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)",
  "throw new CanonicalWalletApiError('PRIVY_SESSION_REQUIRED', 401)",
  "throw new CanonicalWalletApiError('PRIVY_IDENTITY_TOKEN_REQUIRED', 401)",
  'useLogin({',
  'onComplete: ({ user, isNewUser }) =>',
  'onError: () =>',
  'pendingLegacyLoginRef',
  'authenticateHistoricalPrivyIdentity()',
  "disableSignup: true",
  'useLinkJwtAccount()',
  'linkWithCustomJwt(accessToken)',
  'PRIVY_CUSTOM_AUTH_LINK_TIMEOUT_MS = 20 * 1000',
  "'PRIVY_CUSTOM_AUTH_LINK_TIMEOUT'",
  'recoverCustomAuthRelationship(',
  'resumeAuthenticatedLegacySession(',
  'const resumed = await resumeAuthenticatedLegacySession(',
  'if (resumed) return',
  'await refreshUser()',
  'await getIdentityToken()',
  'identityTokenContainsCanonicalRelationship(',
  'IDENTITY_TOKEN_CONVERGENCE_TIMEOUT_MS = 30 * 1000',
  'readCustomAuthRelationshipState(',
  "existingRelationship === 'missing'",
  "'PRIVY_CUSTOM_AUTH_LINK_FAILED'",
  "'PRIVY_IDENTITY_RELATIONSHIP_PENDING'",
  'bootstrapCanonicalLegacyWalletIdentity(',
  'linkCanonicalWalletIdentity(',
  'retry: false',
]) {
  assert.ok(identityLink.includes(fragment), `Canonical identity-link boundary missing invariant: ${fragment}`)
}
assert.ok(
  !identityLink.includes('await login('),
  'Privy modal login returns immediately; legacy convergence must await useLogin.onComplete instead of awaiting login().',
)
assert.ok(
  identityLink.includes("if (linkMode === 'legacy_preserve')"),
  'Legacy preservation must remain an explicit mode, never an automatic fallback.',
)

const resumeAttemptIndex = identityLink.indexOf('const resumed = await resumeAuthenticatedLegacySession(')
const staleSessionLogoutIndex = identityLink.indexOf('await logout()', resumeAttemptIndex)
assert.ok(
  resumeAttemptIndex >= 0 && staleSessionLogoutIndex > resumeAttemptIndex,
  'A previously merged canonical Privy session must be inspected and resumed before stale-session logout can force another OTP.',
)

const loginCompletionIndex = identityLink.indexOf('const legacyLogin = await authenticateHistoricalPrivyIdentity()')
const customAuthLinkIndex = identityLink.indexOf('linkWithCustomJwt(accessToken)', loginCompletionIndex)
const recoveryInvocationIndex = identityLink.indexOf('convergedPrivyUserId = await recoverCustomAuthRelationship(', customAuthLinkIndex)
const identityRefreshIndex = identityLink.indexOf('const refreshedIdentityToken = await getConvergedIdentityToken(', customAuthLinkIndex)
const bootstrapIndex = identityLink.indexOf('await bootstrapCanonicalLegacyWalletIdentity(', identityRefreshIndex)
assert.ok(
  loginCompletionIndex >= 0 && customAuthLinkIndex > loginCompletionIndex,
  'Canonical custom-auth linking must not start until the historical Privy login has completed.',
)
assert.ok(
  recoveryInvocationIndex > customAuthLinkIndex,
  'A rejected or hung Privy custom-auth link must recover from provider state instead of restarting the OTP ceremony.',
)
assert.ok(
  identityRefreshIndex > customAuthLinkIndex && bootstrapIndex > identityRefreshIndex,
  'CTG One legacy bootstrap must wait for the refreshed Privy identity token to expose the canonical custom-auth relationship.',
)

const existingRelationshipIndex = identityLink.indexOf('const existingRelationship = readCustomAuthRelationshipState(', loginCompletionIndex)
assert.ok(
  existingRelationshipIndex > loginCompletionIndex && customAuthLinkIndex > existingRelationshipIndex,
  'A resumed legacy claim must inspect the historical Privy principal before attempting custom-auth linking again.',
)

const recoveryFunctionIndex = identityLink.indexOf('const recoverCustomAuthRelationship = async (')
const recoveryMatchedIndex = identityLink.indexOf("if (relationship === 'matched') return recoveredUserId", recoveryFunctionIndex)
const recoveryWalletInvariantIndex = identityLink.indexOf('assertHistoricalWalletPreserved(recoveredUser, historicalWalletAddress)', recoveryFunctionIndex)
assert.ok(
  recoveryFunctionIndex >= 0 && recoveryWalletInvariantIndex > recoveryFunctionIndex && recoveryMatchedIndex > recoveryWalletInvariantIndex,
  'Provider-side recovery may succeed only after proving the historical wallet and exact canonical custom-auth relationship.',
)

for (const fragment of [
  "CTG_ONE_WALLET_LEGACY_BOOTSTRAP_PATH = '/api/wallet/identity/legacy-bootstrap'",
  'getCanonicalWalletLegacyBootstrapUrl()',
]) {
  assert.ok(ctgOneConfig.includes(fragment), `CTG One legacy bootstrap config missing invariant: ${fragment}`)
}

for (const fragment of [
  'bootstrapCanonicalLegacyWalletIdentity(',
  "Authorization: `Bearer ${canonicalToken}`",
  "'Privy-ID-Token': identityToken",
  'body: JSON.stringify({})',
  "credentials: 'omit'",
]) {
  assert.ok(legacyClaimApi.includes(fragment), `Legacy claim API client missing invariant: ${fragment}`)
}
for (const forbidden of [
  'walletAddress:',
  'evmAddress:',
  'providerUserId:',
  'privyUserId:',
  'sourceDigestSha256:',
]) {
  assert.ok(!legacyClaimApi.includes(forbidden), `Legacy claim client must not submit browser identity provenance: ${forbidden}`)
}

assert.ok(
  privyProvider.includes("ethereum: { createOnLogin: 'off' }"),
  'Canary readiness must never silently create a replacement embedded wallet.',
)

for (const fragment of [
  "wallet.walletClientType === 'privy'",
  "'CANONICAL_WALLET_AMBIGUOUS'",
  "'LEGACY_EMBEDDED_WALLET_NOT_FOUND'",
  "'LEGACY_EMBEDDED_WALLET_AMBIGUOUS'",
  "'PRIVY_CUSTOM_AUTH_LINK_FAILED'",
  "'PRIVY_IDENTITY_REFRESH_FAILED'",
  "'PRIVY_IDENTITY_RELATIONSHIP_PENDING'",
  'assertCanonicalWalletAddress(embeddedPrivyWallets[0].address, canonicalWallet.address)',
  'const identityProof = useCanonicalWalletIdentityProof({',
  'if (identityProof.isPending)',
  'if (identityProof.error || !identityProof.data)',
  'data-wallet-identity-convergence="v1"',
  'data-wallet-identity-phase={phase}',
  'identityLink.progressLabel',
  'Reanudar sin reiniciar el OTP',
  'const resumeIdentityLink = async () =>',
  "identityLink.mutate('legacy_preserve')",
]) {
  assert.ok(identityGate.includes(fragment), `Canonical identity gate missing fail-closed/recovery invariant: ${fragment}`)
}

const recoveryUiIndex = identityGate.indexOf('const resumeIdentityLink = async () =>')
const recoveryOverviewIndex = identityGate.indexOf('await overview.refetch()', recoveryUiIndex)
const recoveryMutationIndex = identityGate.indexOf("identityLink.mutate('legacy_preserve')", recoveryUiIndex)
assert.ok(
  recoveryUiIndex >= 0 && recoveryOverviewIndex > recoveryUiIndex && recoveryMutationIndex > recoveryOverviewIndex,
  'Identity recovery must first re-read canonical server state and then resume the legacy flow instead of requiring a second manual click.',
)

for (const fragment of [
  'const sendControlled = Boolean(',
  'canaryBuild',
  "availability: sendControlled ? 'controlled' : 'unavailable'",
]) {
  assert.ok(capabilityPolicy.includes(fragment), `Financial capability policy missing canary isolation invariant: ${fragment}`)
}

const sendControlledBlock = capabilityPolicy.slice(
  capabilityPolicy.indexOf('const sendControlled = Boolean('),
  capabilityPolicy.indexOf('return {'),
)
assert.ok(sendControlledBlock.includes('canaryBuild'), 'Controlled send visibility must still depend on the explicit canary build gate.')
assert.ok(
  capabilityPolicy.includes("broadcastEnabled\n          ? 'Canary controlado habilitado") || capabilityPolicy.includes("broadcastEnabled\r\n          ? 'Canary controlado habilitado"),
  'Capability policy must continue distinguishing readiness-only from broadcast-enabled canary mode.',
)

for (const fragment of [
  'privyJwtAuth: true',
  'canonicalIdentityLink: true',
  'canaryBuild: true',
  'broadcast: false',
]) {
  assert.ok(runtimeVerifier.includes(fragment), `Production runtime certification missing readiness profile: ${fragment}`)
}

console.log('CTG Wallet canonical identity + bounded resumable Privy convergence + operational recovery UX + legacy claim + non-broadcast canary boundary: PASS')
