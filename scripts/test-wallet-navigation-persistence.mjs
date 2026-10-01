import fs from 'node:fs'
import path from 'node:path'

const appPath = path.resolve('src/App.tsx')
const hookPath = path.resolve('src/hooks/usePersistentWalletNavigation.ts')
const packagePath = path.resolve('package.json')

const app = fs.readFileSync(appPath, 'utf8')
const hook = fs.readFileSync(hookPath, 'utf8')
const pkg = JSON.parse(fs.readFileSync(packagePath, 'utf8'))

const requiredHookInvariants = [
  ['versioned navigation record', "ctg-wallet-navigation-v1"],
  ['session-scoped persistence', 'window.sessionStorage'],
  ['canonical owner binding', 'ownerId'],
  ['bounded persistence age', 'RECORD_MAX_AGE_MS'],
  ['history push on navigation', 'window.history.pushState'],
  ['history replace on restore', 'window.history.replaceState'],
  ['browser back/forward restoration', "window.addEventListener('popstate'"],
  ['invalid route allowlist', 'VALID_SCREENS'],
  ['logout cleanup', 'clearPersistedNavigation()'],
  ['pre-paint restoration', 'React.useState<WalletNavigationScreen>(readInitialScreen)'],
]

for (const [label, needle] of requiredHookInvariants) {
  if (!hook.includes(needle)) {
    throw new Error(`Wallet navigation persistence invariant failed: missing ${label}`)
  }
}

if (!app.includes("usePersistentWalletNavigation({")) {
  throw new Error('Wallet navigation persistence invariant failed: WalletApp is not using the persistent navigation hook')
}

if (/useState\s*<\s*ScreenId\s*>\s*\(\s*['\"]home['\"]\s*\)/.test(app)) {
  throw new Error('Wallet navigation persistence invariant failed: legacy in-memory home reset returned')
}

if (!app.includes('canonicalUserId: canonicalUser?.id ?? null')) {
  throw new Error('Wallet navigation persistence invariant failed: route restoration is not scoped to the canonical CTG One user')
}

const buildVercel = String(pkg.scripts?.['build:vercel'] ?? '')
if (!buildVercel.includes('test-wallet-navigation-persistence.mjs')) {
  throw new Error('Wallet navigation persistence invariant failed: production build does not execute the navigation regression gate')
}

console.log('Wallet navigation persistence contract: PASS')
