import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const root = process.cwd()
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8')
const assert = (condition, message) => {
  if (!condition) throw new Error(message)
}

const facade = read('src/hooks/useCanonicalWalletIdentityLinkV2.ts')
const vite = read('vite.config.ts')
const tsconfig = JSON.parse(read('tsconfig.json'))

assert(
  !facade.includes("mutate('legacy_preserve')")
    && !facade.includes('hasValidLegacyIdentityCheckpoint')
    && !facade.includes('autoResumeAttemptedRef'),
  'Diagnostic facade must never auto-resume or mutate the legacy ceremony.',
)
assert(
  facade.includes("raw.includes('linked_to_another_user')")
    && facade.includes('PRIVY_IDENTITY_OWNERSHIP_CONFLICT'),
  'Facade must detect the Privy ownership-conflict signal explicitly.',
)
assert(
  facade.includes("new CanonicalWalletApiError('LEGACY_PROVIDER_IDENTITY_MISMATCH', 409)"),
  'Provider-side linking failures must collapse into the operator-review gate instead of another retry action.',
)
assert(
  facade.includes('providerDiagnosticCode'),
  'Facade must retain a sanitized provider diagnostic code without exposing tokens or wallet data.',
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
  vite.includes('useCanonicalWalletIdentityLinkV2.ts')
    && vite.includes('/^@\\/hooks\\/useCanonicalWalletIdentityLink$/'),
  'Vite must route the canonical link import through the fail-closed diagnostic facade.',
)
assert(
  tsconfig.compilerOptions?.paths?.['@/hooks/useCanonicalWalletIdentityLink']?.[0]
    === './src/hooks/useCanonicalWalletIdentityLinkV2.ts',
  'TypeScript must resolve the canonical link import to the fail-closed diagnostic facade.',
)

console.log('Privy legacy convergence loop-breaker contract: PASS')
