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
    && facade.includes("base.mutate('legacy_preserve')")
    && facade.includes('autoResumeAttemptedRef.current = canonicalUserId'),
  'Facade must resume a verified historical Privy session after an OTP-triggered remount.',
)
assert(
  facade.includes('base.isPending')
    && facade.includes("base.phase !== 'idle'")
    && facade.includes('base.error')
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
    && base.includes("if (ownership.state === 'ready_to_link')")
    && base.indexOf('inspectCanonicalPrivyOwnership(') < base.indexOf("if (ownership.state === 'ready_to_link')"),
  'Resumed convergence must still pass CTG One provider-ownership preflight before custom-auth linking.',
)
assert(
  facade.includes("raw.includes('linked_to_another_user')")
    && facade.includes('PRIVY_IDENTITY_OWNERSHIP_CONFLICT'),
  'Facade must detect the Privy ownership-conflict signal explicitly.',
)
assert(
  facade.includes("new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)"),
  'Provider-side linking failures must collapse into the operator-review gate instead of another OTP action.',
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
assert(
  packageJson.includes('npm run test:production-integrity && node scripts/write-runtime-manifest.mjs'),
  'Vercel production builds must execute the production-integrity gate before compiling.',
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

console.log('Privy legacy convergence resumable OTP handoff v3 contract: PASS')
