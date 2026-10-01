import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const root = process.cwd()
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8')
const assert = (condition, message) => {
  if (!condition) throw new Error(message)
}

const v1 = read('src/hooks/useCanonicalWalletIdentityLink.ts')
const v2 = read('src/hooks/useCanonicalWalletIdentityLinkV2.ts')
const v3 = read('src/hooks/useCanonicalWalletIdentityLinkV3.ts')
const v4 = read('src/hooks/useCanonicalWalletIdentityLinkV4.ts')
const packageJson = read('package.json')
const vite = read('vite.config.ts')
const tsconfig = JSON.parse(read('tsconfig.json'))

// V2 is now a diagnostics-only facade. It must not independently resume a
// checkpoint because that previously competed with V3's authenticated snapshot
// recovery and could re-enter the older refreshUser()-dependent path.
assert(
  !v2.includes('hasValidLegacyIdentityCheckpoint')
    && !v2.includes('observeWalletIdentityAutoResume')
    && !v2.includes("mutate('legacy_preserve')")
    && !v2.includes('autoResumeAttemptedRef'),
  'V2 must not auto-resume the legacy ceremony.',
)
assert(
  v2.includes("resumeCoordinator: 'authenticated_snapshot' as const")
    && v2.includes('providerDiagnosticCode')
    && v2.includes('identityRootCauseCode')
    && v2.includes('identityRootCauseCategory'),
  'V2 must remain an observational provider-diagnostics facade.',
)

for (const diagnostic of [
  'PRIVY_IDENTITY_OWNERSHIP_CONFLICT',
  'PRIVY_CUSTOM_AUTH_ISSUER_REJECTED',
  'PRIVY_CUSTOM_AUTH_AUDIENCE_REJECTED',
  'PRIVY_CUSTOM_AUTH_VERIFICATION_KEY_REJECTED',
  'PRIVY_CUSTOM_AUTH_ALGORITHM_REJECTED',
  'PRIVY_CUSTOM_AUTH_SUBJECT_REJECTED',
  'PRIVY_CUSTOM_AUTH_JWT_EXPIRED',
  'PRIVY_CUSTOM_AUTH_JWT_REJECTED',
  'PRIVY_CUSTOM_AUTH_PROVIDER_UNAVAILABLE',
  'PRIVY_CUSTOM_AUTH_PROVIDER_REJECTED',
]) {
  assert(v2.includes(diagnostic), `V2 must preserve diagnostic code ${diagnostic}.`)
}

// V3 owns authenticated resume and must use the live Privy snapshot rather than
// refreshUser(). Server ownership, signed identity propagation and canonical
// postcondition remain mandatory before the checkpoint can be cleared.
assert(
  v3.includes('recoverFromAuthenticatedSnapshot')
    && v3.includes('user: activePrivyUser')
    && v3.includes('readEmbeddedWallets(activePrivyUser)')
    && v3.includes('snapshotRecoveryAvailable: canUseSnapshotRecovery'),
  'V3 must own authenticated Privy snapshot recovery.',
)
assert(
  !v3.includes('refreshUser'),
  'V3 authenticated recovery must not depend on refreshUser().',
)
assert(
  v3.includes("linkMode !== 'legacy_preserve' || !canUseSnapshotRecovery || recoveryPending")
    && v3.includes('base.mutate(linkMode)')
    && v3.includes('recoverFromAuthenticatedSnapshot()'),
  'Legacy resume must prefer the authenticated snapshot coordinator whenever available.',
)

const ownershipIndex = v3.indexOf('inspectCanonicalPrivyOwnership(')
const linkIndex = v3.indexOf('linkWithCustomJwt(accessToken)', ownershipIndex)
const tokenIndex = v3.indexOf('getIdentityToken()', Math.max(linkIndex, ownershipIndex))
const bootstrapIndex = v3.indexOf('bootstrapCanonicalLegacyWalletIdentity(accessToken, identityToken)', tokenIndex)
const verifyIndex = v3.indexOf('verifyLegacyCanonicalIdentityPostcondition(accessToken, {', bootstrapIndex)
const clearIndex = v3.indexOf('clearLegacyIdentityCheckpoint()', verifyIndex)
assert(
  ownershipIndex >= 0
    && linkIndex > ownershipIndex
    && tokenIndex > linkIndex
    && bootstrapIndex > tokenIndex
    && verifyIndex > bootstrapIndex
    && clearIndex > verifyIndex,
  'V3 resume must execute ownership -> custom auth -> signed token -> bootstrap -> canonical verification -> checkpoint clear.',
)

assert(
  v3.includes('requireFreshCanonicalAccessToken(')
    && v3.split('requireFreshCanonicalAccessToken(').length - 1 >= 4,
  'V3 must reacquire the canonical token at decisive trust boundaries.',
)
assert(
  v3.includes("throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)")
    && v3.includes("throw new CanonicalWalletApiError('LEGACY_WALLET_MISMATCH', 409)"),
  'V3 must fail closed on principal or wallet divergence.',
)

// V1 still owns the initial OTP ceremony. It may use refreshUser() while that
// explicit ceremony is active, but it must retain ownership and postcondition
// enforcement. It is no longer allowed to be the automatic resume coordinator.
assert(
  v1.includes('inspectCanonicalPrivyOwnership(')
    && v1.includes('verifyLegacyCanonicalIdentityPostcondition(')
    && v1.includes('clearLegacyIdentityCheckpoint()'),
  'Initial legacy ceremony must keep canonical ownership and postcondition checks.',
)

// V4 is the only public runtime facade and must normalize both V1/V2 failures
// and V3 snapshot-recovery failures into one retry policy.
assert(
  v4.includes('useCanonicalWalletIdentityLinkV3()')
    && v4.includes('identityRootCauseCode')
    && v4.includes('identityRootCauseCategory')
    && v4.includes('identityRetryPolicy')
    && v4.includes("return 'safe_resume'")
    && v4.includes("return 'operator_review'")
    && v4.includes("return 'reauthenticate'"),
  'V4 must remain the active root-cause and retry-policy facade.',
)

assert(
  vite.includes('useCanonicalWalletIdentityLinkV4.ts')
    && vite.includes('/^@\\/hooks\\/useCanonicalWalletIdentityLink$/'),
  'Vite must route the canonical hook import through V4.',
)
assert(
  tsconfig.compilerOptions?.paths?.['@/hooks/useCanonicalWalletIdentityLink']?.[0]
    === './src/hooks/useCanonicalWalletIdentityLinkV4.ts',
  'TypeScript must resolve the canonical hook import to V4.',
)

assert(
  packageJson.includes('node scripts/test-privy-legacy-convergence-resume-v2.mjs')
    && packageJson.includes('node scripts/test-authenticated-identity-navigation-certification.mjs'),
  'Platform quality gate must enforce both convergence and authenticated certification contracts.',
)

console.log('Privy legacy convergence single-coordinator V4 contract: PASS')
