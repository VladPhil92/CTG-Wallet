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
  facade.includes('hasValidLegacyIdentityCheckpoint'),
  'Resumable identity facade must require the bounded legacy checkpoint.',
)
assert(
  facade.includes('privyAuthenticated') && facade.includes("mutate('legacy_preserve')"),
  'Resumable identity facade must continue the legacy ceremony only after Privy restores authentication.',
)
assert(
  facade.includes('autoResumeAttemptedRef.current = canonicalUserId'),
  'Auto-resume must be one-shot per canonical user to prevent retry loops.',
)
assert(
  facade.includes('const {\n    featureEnabled,\n    isPending,\n    mutate,\n    phase,\n  } = base'),
  'Resume effect must depend on stable hook fields instead of the aggregate mutation object.',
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
  'Vite must route the canonical link import through the resumable facade.',
)
assert(
  tsconfig.compilerOptions?.paths?.['@/hooks/useCanonicalWalletIdentityLink']?.[0]
    === './src/hooks/useCanonicalWalletIdentityLinkV2.ts',
  'TypeScript must resolve the canonical link import to the resumable facade.',
)

console.log('Privy legacy convergence resume v2 contract: PASS')
