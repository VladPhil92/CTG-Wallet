import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const [
  packageRaw,
  readme,
  env,
  tokens,
  vite,
  canonicalConfig,
  canonicalOverview,
  canonicalOverviewHook,
  canonicalApi,
  identityLinkHook,
  identityGate,
  privyProvider,
  app,
  onboarding,
  historyScreen,
  ci,
  android,
  ios,
  androidRelease,
  iosRelease,
  deployStaging,
  architecture,
] = await Promise.all([
  read('package.json'),
  read('README.md'),
  read('.env.example'),
  read('src/components/ui/tokens.ts'),
  read('vite.config.ts'),
  read('src/config/ctgOne.ts'),
  read('src/services/canonicalWalletOverview.ts'),
  read('src/hooks/useCanonicalWalletOverview.ts'),
  read('src/services/canonicalWalletApi.ts'),
  read('src/hooks/useCanonicalWalletIdentityLink.ts'),
  read('src/components/CanonicalWalletIdentityGate.tsx'),
  read('src/providers/PrivyProvider.tsx'),
  read('src/App.tsx'),
  read('src/screens/OnboardingScreen.tsx'),
  read('src/screens/HistoryScreen.tsx'),
  read('.github/workflows/ci.yml'),
  read('.github/workflows/android.yml'),
  read('.github/workflows/ios.yml'),
  read('.github/workflows/android-release.yml'),
  read('.github/workflows/ios-release.yml'),
  read('.github/workflows/deploy-staging.yml'),
  read('docs/CTG_ONE_WALLET_ARCHITECTURE.md'),
])

const pkg = JSON.parse(packageRaw)

assert.equal(pkg.engines?.node, '>=24.19.0 <25.0.0', 'Wallet hosting compatibility must accept the current Vercel Node 24 runtime without widening beyond Node 24.')
assert.equal(pkg.version, '1.2.0', 'Submission/broadcast phase must ship as the 1.2 client baseline.')
assert.ok(pkg.dependencies?.react?.startsWith('^19.'), 'React 19 is required by the modern wallet baseline.')
assert.ok(pkg.dependencies?.['@capacitor/core']?.startsWith('^8.'), 'Capacitor 8 is required for native packaging.')
assert.ok(pkg.devDependencies?.vite?.startsWith('^8.'), 'Vite 8 is required by the modern web/PWA baseline.')
assert.ok(pkg.devDependencies?.typescript?.startsWith('^6.'), 'TypeScript 6 is required by the modern type-safety baseline.')
assert.ok(pkg.devDependencies?.eslint?.startsWith('^10.'), 'ESLint 10 flat config is required by the modern lint baseline.')

for (const fragment of [
  'ctg-wallet-overview-v2',
  'VITE_CTG_ONE_BASE_URL=https://ctgone.com',
  'Zustand/localStorage, local PIN state and optimistic transactions are never sources of truth for money',
  'web, PWA, Android and iOS',
  'ctg_ledger_v2',
  'Saldo CTG',
  'ctg-wallet-chain-submission-v1',
  'ctg-wallet-chain-reconciliation-v1',
]) {
  assert.ok(readme.includes(fragment), `README is missing canonical wallet statement: ${fragment}`)
}

assert.ok(env.includes('VITE_CTG_ONE_BASE_URL=https://ctgone.com'), 'Client config must explicitly target the canonical CTG One origin.')
assert.ok(env.includes('VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED=false'), 'Trusted identity linking must remain disabled by default.')
assert.ok(env.includes('VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false'), 'Real blockchain broadcast must remain disabled by default.')
assert.ok(!env.includes('VITE_API_KEY='), 'A server API key must never be modeled as a public Vite variable.')
assert.ok(!/VITE_CTG_TOKEN_ADDRESS=0x[0-9a-fA-F]{40}/.test(env), 'Production CTG token address must not be copied into the client template without deployment evidence.')

// The wallet deliberately uses a deep-navy background (#031B2E) while keeping the
// canonical CTG One gold accents and status colours. A change of the background
// must update this contract together with docs/CTG_ONE_WALLET_ARCHITECTURE.md.
for (const token of ['#031B2E', '#62F1DA', '#C9A962', '#D4B676', '#A68B4B', '#34D399', '#F87171']) {
  assert.ok(tokens.includes(token), `Wallet visual contract has drifted from CTG One: ${token}`)
}
assert.ok(tokens.includes("'Outfit'"), 'Wallet headings must remain aligned with CTG One Outfit typography.')
assert.ok(tokens.includes("'DM Sans'"), 'Wallet body typography must remain aligned with CTG One DM Sans typography.')
assert.ok(tokens.includes('prefers-reduced-motion'), 'Wallet visual system must retain reduced-motion accessibility.')

assert.ok(vite.includes("handler: 'NetworkOnly'"), 'Sensitive canonical API data must stay network-only in the PWA.')
for (const path of ['/api/wallet', '/api/auth', '/api/investment']) {
  assert.ok(vite.includes(path), `PWA must not cache sensitive canonical API namespace: ${path}`)
}

assert.ok(canonicalConfig.includes("CTG_ONE_WALLET_OVERVIEW_VERSION = 'ctg-wallet-overview-v2'"), 'Canonical overview version must be centralized.')
assert.ok(canonicalConfig.includes("['legacy_wallets', 'ctg_ledger_v2']"), 'Client must support the controlled COP authority cutover window.')
assert.ok(canonicalConfig.includes('isSupportedCtgOneCopBalanceAuthority'), 'COP authority validation must remain centralized.')
assert.ok(canonicalConfig.includes('CTG_ONE_POLYGON_CHAIN_ID = 137'), 'Polygon chain authority must remain centralized.')
assert.ok(canonicalConfig.includes("CTG_ONE_WALLET_IDENTITY_LINK_PATH = '/api/wallet/identity/link'"), 'Trusted identity-link endpoint must be pinned to CTG One.')
assert.ok(canonicalConfig.includes('getCanonicalWalletIntentSubmissionUrl'), 'Wallet submission endpoint must be derived from canonical CTG One config.')
assert.ok(canonicalConfig.includes('getCanonicalWalletIntentReconciliationUrl'), 'Wallet reconciliation endpoint must be derived from canonical CTG One config.')
assert.ok(canonicalOverview.includes('isSupportedCtgOneCopBalanceAuthority'), 'Overview parser must validate the centralized COP authority allow-list.')
assert.ok(canonicalOverview.includes("balanceAuthority === 'ctg_ledger_v2'"), 'Overview parser must explicitly recognize ledger authority.')
assert.ok(canonicalOverview.includes('journalPostingEnabled !== expectedJournalPosting'), 'Partial ledger cutovers must fail closed.')
assert.ok(canonicalOverview.includes("'ledger_entry'"), 'Canonical activity must support ledger entries.')
assert.ok(canonicalOverview.includes("['credit', 'debit']"), 'Ledger activity must carry explicit direction.')
assert.ok(canonicalOverviewHook.includes("refetchOnWindowFocus: 'always'"), 'Canonical wallet state must revalidate whenever the client returns from a CTG One web handoff.')
assert.ok(canonicalOverviewHook.includes("refetchOnReconnect: 'always'"), 'Canonical wallet state must revalidate after connectivity returns on web/mobile clients.')

for (const fragment of [
  "Authorization: `Bearer ${canonicalToken}`",
  "'Privy-ID-Token': identityToken",
  'body: JSON.stringify({ linkMode })',
  "credentials: 'omit'",
]) {
  assert.ok(canonicalApi.includes(fragment), `Trusted identity-link client is missing transport invariant: ${fragment}`)
}
for (const forbidden of ['walletAddress:', 'evmAddress:', 'expectedLegacyWalletAddress:']) {
  assert.ok(!canonicalApi.includes(forbidden), `Trusted identity-link client must not submit browser wallet provenance: ${forbidden}`)
}
assert.ok(canonicalApi.includes("WALLET_CHAIN_SUBMISSION_VERSION = 'ctg-wallet-chain-submission-v1'"), 'Client submission contract must match CTG One 0088.')
assert.ok(canonicalApi.includes("WALLET_CHAIN_RECONCILIATION_VERSION = 'ctg-wallet-chain-reconciliation-v1'"), 'Client reconciliation contract must match CTG One 0088.')
assert.ok(canonicalApi.includes('body: JSON.stringify({ version: WALLET_CHAIN_RECONCILIATION_VERSION })'), 'Reconciliation request must contain only the contract version.')

assert.ok(identityLinkHook.includes("VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED === 'true'"), 'Identity linking must require its dedicated rollout flag.')
assert.ok(identityLinkHook.includes("VITE_PRIVY_JWT_AUTH_ENABLED === 'true'"), 'Identity linking must also require canonical Privy JWT auth.')
assert.ok(identityLinkHook.includes('useIdentityToken()'), 'Trusted linking must use the Privy identity token rather than a browser wallet claim.')
assert.ok(identityLinkHook.includes('retry: false'), 'Identity conflicts must not be retried automatically.')
assert.ok(identityLinkHook.includes('invalidateQueries'), 'Successful identity linking must refresh the canonical read model.')
assert.ok(identityLinkHook.includes('refetchQueries'), 'Signing must wait for a refreshed canonical read model after linking.')

for (const fragment of [
  "identityLink.mutate('legacy_preserve')",
  "overview.data.identity?.status === 'verified'",
  'resolveVerifiedPrimaryPrivyEvmWallet(',
  'assertCanonicalWalletAddress(',
  "overview.data.identity?.status === 'revoked'",
  "overview.data.identity?.linkMode === 'new'",
]) {
  assert.ok(identityGate.includes(fragment), `Canonical identity gate is missing fail-closed invariant: ${fragment}`)
}
assert.ok(!identityGate.includes("identityLink.mutate('new')"), 'Legacy rollout must never fall back to a new-wallet link mutation.')
assert.ok(!identityGate.includes("mutateAsync('new')"), 'Legacy rollout must never auto-provision a new wallet through the identity gate.')
assert.ok(identityGate.includes('useCanonicalWalletOverview({ enabled: hasLocalPin && !isLocalWalletLocked })'), 'Canonical wallet reads must remain disabled until the local four-digit PIN boundary is unlocked.')
assert.ok(identityGate.includes('if (!hasLocalPin || isLocalWalletLocked)'), 'Canonical identity gate must yield only while local PIN enrollment/unlock is still pending.')

assert.ok(app.includes('<CanonicalWalletIdentityGate>'), 'Canonical wallet identity gate must wrap the authenticated application surface.')
assert.ok(app.indexOf('<CanonicalWalletIdentityGate>') < app.indexOf('<WalletApp/>'), 'Canonical identity gate must continue wrapping WalletApp; PIN-first deferral is enforced inside the gate.')

assert.ok(onboarding.includes('Tutorial state is UX-only.'), 'Onboarding must explicitly remain UX-only state.')
for (const forbiddenClaim of ['Tu wallet ya está lista.', 'Retira a Bancolombia', 'Retira a Bancolombia, Davivienda o Nequi']) {
  assert.ok(!onboarding.includes(forbiddenClaim), `Onboarding must not advertise unavailable financial capability: ${forbiddenClaim}`)
}

assert.ok(historyScreen.includes('useCanonicalWalletOverview()'), 'History must consume the canonical CTG One Wallet V2 read model.')
assert.ok(historyScreen.includes('canonical.data?.activity'), 'History must render the canonical activity feed.')
assert.ok(historyScreen.includes("ledger_entry: 'Saldo CTG'"), 'History must expose canonical ledger activity as Saldo CTG.')
assert.ok(historyScreen.includes("item.direction === 'credit'"), 'History must render ledger credit/debit direction explicitly.')
assert.ok(!historyScreen.includes('useWalletStore(s => s.transactions)'), 'History must not use local wallet transactions as the financial activity authority.')
assert.ok(historyScreen.includes('El historial local permanece oculto'), 'History must fail closed instead of substituting local activity when CTG One is unavailable.')

assert.ok(privyProvider.includes("ethereum: { createOnLogin: 'off' }"), 'Privy automatic embedded-wallet creation must stay disabled during convergence.')
assert.ok(!privyProvider.includes("createOnLogin: 'users-without-wallets'"), 'Convergence must never silently provision a replacement Privy wallet.')
assert.ok(!privyProvider.includes("createOnLogin: 'all-users'"), 'Convergence must never auto-provision wallets for all users.')

for (const workflow of [ci, android, ios, androidRelease, iosRelease, deployStaging]) {
  assert.ok(workflow.includes("node-version: '24.20.0'"), 'All wallet CI/release/deploy workflows must use the reviewed Node 24.20 LTS validation runtime.')
  assert.ok(!workflow.includes('pnpm install --frozen-lockfile'), 'Workflows must not demand a pnpm lockfile that the repository does not contain.')
}
assert.ok(android.includes('assembleDebug'), 'Android validation must compile a non-signing debug artifact.')
assert.ok(!android.includes('KEYSTORE_BASE64'), 'Android PR validation must not require production signing material.')
assert.ok(ios.includes('CODE_SIGNING_ALLOWED=NO'), 'iOS validation must compile without distribution signing.')
assert.ok(!ios.includes('BUILD_CERTIFICATE_BASE64'), 'iOS PR validation must not require distribution signing material.')

for (const [label, workflow] of [['Android release', androidRelease], ['iOS release', iosRelease]]) {
  assert.ok(workflow.includes('workflow_dispatch:'), `${label} must require an explicit release action.`)
  assert.ok(!/^\s*push:/m.test(workflow), `${label} must not publish from an ordinary branch push.`)
}

for (const invariant of [
  'This repository must never become a second financial backend or a second canonical identity system.',
  'A legacy Privy/EVM address must never be silently replaced',
  'Zustand, localStorage, PIN state and optimistic UI are not financial books of record.',
  'Financial/API responses must not be served from an offline cache as if they were current balances.',
]) {
  assert.ok(architecture.includes(invariant), `Canonical architecture invariant is missing: ${invariant}`)
}

// The design-preview shell renders real screens with SYNTHETIC data. It must stay a
// test-only switch: never a production/deploy build variable, and its fixtures must
// only be reachable through the guarded lazy import in App.tsx.
{
  const { readFile: readText } = await import('node:fs/promises')
  const { readdir } = await import('node:fs/promises')
  const walk = async (dir) => (await Promise.all((await readdir(new URL(`../${dir}`, import.meta.url), { withFileTypes: true }))
    .map(async (entry) => entry.isDirectory() ? walk(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`]))).flat()
  const deployConfigs = await Promise.all(
    ['vercel.json', '.env.example', '.github/workflows/deploy-staging.yml', '.github/workflows/android-release.yml', '.github/workflows/ios-release.yml']
      .map((path) => readText(new URL(`../${path}`, import.meta.url), 'utf8').catch(() => '')),
  )
  for (const config of deployConfigs) {
    assert.ok(!config.includes('VITE_E2E_PREVIEW_SHELL'), 'The synthetic preview shell must never be enabled by a deploy/release configuration.')
  }
  assert.ok(app.includes("import.meta.env.VITE_E2E_PREVIEW_SHELL === 'true'"), 'The preview shell must stay behind its build-time flag.')
  for (const file of (await walk('src')).filter((path) => /\.(ts|tsx)$/.test(path) && !path.startsWith('src/preview/'))) {
    if (file === 'src/App.tsx') continue
    const source = await readText(new URL(`../${file}`, import.meta.url), 'utf8')
    assert.ok(!/preview\/previewFixtures|preview\/PreviewScreens/.test(source), `${file} must not import synthetic preview fixtures.`)
  }
}

// macOS and Windows resolve module paths case-insensitively, Linux CI does not. Two sources whose module
// name differs only by case (even with different extensions, e.g. PreviewScreens.tsx and previewScreens.ts)
// build on Linux but break TypeScript (TS1149) and clobber each other on checkout elsewhere.
{
  const { readdir } = await import('node:fs/promises')
  const walkAll = async (dir) => (await Promise.all((await readdir(new URL(`../${dir}`, import.meta.url), { withFileTypes: true }))
    .map(async (entry) => entry.isDirectory() ? walkAll(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`]))).flat()
  const stems = new Map()
  for (const file of (await Promise.all(['src', 'e2e', 'scripts'].map(walkAll))).flat()) {
    const key = file.replace(/\.[^./]+$/, '').toLowerCase()
    stems.set(key, [...(stems.get(key) ?? []), file])
  }
  const clashes = [...stems.values()].filter((files) => new Set(files.map((file) => file.replace(/\.[^./]+$/, ''))).size > 1)
  assert.deepEqual(clashes, [], `Module names must not differ only by letter case (breaks macOS/Windows builds): ${JSON.stringify(clashes)}`)
}

console.log('CTG One Wallet platform modernization invariants: PASS')
