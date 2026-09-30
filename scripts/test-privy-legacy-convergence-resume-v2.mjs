import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const root = process.cwd()
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8')
const assert = (condition, message) => {
  if (!condition) throw new Error(message)
}

const facade = read('src/hooks/useCanonicalWalletIdentityLinkV2.ts')
const base = read('src/hooks/useCanonicalWalletIdentityLink.ts')
const packageJson = read('package.json')
const vite = read('vite.config.ts')
const tsconfig = JSON.parse(read('tsconfig.json'))

assert(
  facade.includes('hasValidLegacyIdentityCheckpoint')
    && facade.includes('privyAuthenticated')
    && facade.includes("mutate('legacy_preserve')")
    && facade.includes('autoResumeAttemptedRef.current = canonicalUserId'),
  'Facade must resume a verified historical Privy session after an OTP-triggered remount.',
)
assert(
  facade.includes('isPending')
    && facade.includes("phase !== 'idle'")
    && facade.includes('baseError')
    && facade.includes('providerDiagnosticCode'),
  'Auto-resume must remain one-shot and blocked by active, failed, or provider-conflict states.',
)
assert(
  base.includes("phase !== 'authenticating_privy'")
    && base.includes('pendingLegacyLoginRef.current')
    && base.includes('PRIVY_AUTHENTICATED_RECOVERY_DELAYS_MS')
    && base.includes('const refreshedUser = await refreshUser()')
    && base.includes('settleLegacyLogin({')
    && base.includes('isNewUser: false'),
  'Base hook must recover an authenticated Privy session when the modal onComplete callback is lost.',
)
assert(
  base.includes('const continuityValid = await hasValidLegacyIdentityCheckpoint(canonical.user.id)')
    && base.includes("throw new CanonicalWalletApiError('PRIVY_IDENTITY_REFRESH_FAILED', 409)")
    && base.includes("throw new CanonicalWalletApiError('LEGACY_EMBEDDED_WALLET_NOT_FOUND', 409)"),
  'A resumable authenticated ceremony must fail closed instead of logging out and opening another OTP.',
)
assert(
  base.includes('inspectCanonicalPrivyOwnership(')
    && base.includes("ownership.state === 'ready_to_link'")
    && base.indexOf('inspectCanonicalPrivyOwnership(') < base.indexOf("ownership.state === 'ready_to_link'"),
  'Resumed convergence must still pass CTG One provider-ownership preflight before custom-auth linking.',
)
assert(
  base.includes('PRIVY_IDENTITY_CONVERGENCE_DELAYS_MS')
    && base.includes('for (const delayMs of PRIVY_IDENTITY_CONVERGENCE_DELAYS_MS)')
    && base.includes("'PRIVY_IDENTITY_RELATIONSHIP_PENDING'"),
  'Privy relationship and signed identity-token propagation must use a bounded convergence window.',
)
assert(
  base.includes('await armLegacyIdentityCheckpoint(canonical.user.id)')
    && base.includes('recoveryOwnership = await inspectCanonicalPrivyOwnership(')
    && base.includes("recoveryOwnership.state !== 'already_same_principal'")
    && base.includes("'PRIVY_CUSTOM_AUTH_LINK_TIMEOUT'"),
  'Custom-auth link timeout must preserve continuity and re-check server ownership before failing.',
)
assert(
  base.includes('linkedRelationship === \'conflict\'')
    && base.includes("throw new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)")
    && base.includes('clearLegacyIdentityCheckpoint()'),
  'Explicit provider conflicts must remain terminal and clear the continuity checkpoint.',
)
assert(
  base.includes('await bootstrapCanonicalLegacyWalletIdentity(')
    && base.includes('clearLegacyIdentityCheckpoint()'),
  'A successful legacy bootstrap must clear the continuity checkpoint.',
)
assert(
  facade.includes("providerDiagnosticCode === 'PRIVY_IDENTITY_OWNERSHIP_CONFLICT'")
    && facade.includes('if (baseError) return baseError')
    && !facade.includes("baseCode === 'PRIVY_CUSTOM_AUTH_LINK_TIMEOUT'"),
  'Only ownership conflict may be promoted to terminal mismatch; transient convergence errors must remain resumable.',
)
assert(
  facade.includes("raw.includes('linked_to_another_user')")
    && facade.includes('PRIVY_IDENTITY_OWNERSHIP_CONFLICT'),
  'Facade must detect the Privy ownership-conflict signal explicitly.',
)
assert(
  facade.includes("record.status === 'not-enabled'") && facade.includes("record.status !== 'error'"),
  'Facade must preserve Privy JWT-link state diagnostics.',
)
assert(
  facade.includes('PRIVY_CUSTOM_AUTH_AUDIENCE_REJECTED')
    && facade.includes('PRIVY_CUSTOM_AUTH_JWT_REJECTED')
    && facade.includes('PRIVY_CUSTOM_AUTH_PROVIDER_REJECTED'),
  'Provider failures must be normalized into safe, non-token diagnostic codes.',
)
const productionIntegrityIndex = packageJson.indexOf('npm run test:production-integrity')
const identityNetworkGateIndex = packageJson.indexOf('node scripts/test-identity-network-boundary.mjs')
const runtimeManifestIndex = packageJson.indexOf('node scripts/write-runtime-manifest.mjs')
assert(
  productionIntegrityIndex >= 0
    && identityNetworkGateIndex > productionIntegrityIndex
    && runtimeManifestIndex > identityNetworkGateIndex,
  'Vercel production builds must run production-integrity and decisive identity-network gates before compiling.',
)
assert(
  packageJson.includes('node scripts/test-privy-legacy-convergence-resume-v2.mjs'),
  'The resumable Privy convergence contract must run in the platform quality gate.',
)
assert(
  vite.includes('useCanonicalWalletIdentityLinkV2.ts')
    && vite.includes('/^@\\/hooks\\/useCanonicalWalletIdentityLink$/'),
  'Vite must route the canonical link import through the resumable fail-closed facade.',
)
assert(
  tsconfig.compilerOptions?.paths?.['@/hooks/useCanonicalWalletIdentityLink']?.[0]
    === './src/hooks/useCanonicalWalletIdentityLinkV2.ts',
  'TypeScript must resolve the canonical link import to the resumable fail-closed facade.',
)

console.log('Privy legacy convergence durable post-link handoff v4 contract: PASS')
