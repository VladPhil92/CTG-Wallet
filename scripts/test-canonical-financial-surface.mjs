import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const read = relativePath => readFile(path.join(root, relativePath), 'utf8')

const [home, receive, portfolio, profile] = await Promise.all([
  read('src/screens/HomeScreen.tsx'),
  read('src/screens/ReceiveScreen.tsx'),
  read('src/screens/PortfolioScreen.tsx'),
  read('src/screens/ProfileScreen.tsx'),
])

for (const [label, source] of [
  ['Home', home],
  ['Receive', receive],
  ['Portfolio', portfolio],
]) {
  assert.ok(
    source.includes('useCanonicalWalletOverview'),
    `${label} must consume the canonical CTG One wallet read model.`,
  )
}

for (const fragment of [
  'resolveVerifiedPrimaryPrivyEvmWallet',
  'data.balance.availableBalanceCents',
  'data.blockchain?.positions',
  'data.activity',
  'Los saldos se mostrarán cuando CTG One confirme los datos.',
]) {
  assert.ok(home.includes(fragment), `Home canonical financial invariant missing: ${fragment}`)
}

assert.ok(
  home.includes("data.user.kycStatus !== 'verified'") &&
  home.includes('getCtgOneBaseUrl()') && home.includes('/dashboard/kyc'),
  'Unverified users must retain the CTG One identity verification handoff.',
)

for (const forbidden of [
  'useWalletStore',
  'setBtcAddress',
  'btcAddress',
  'blockchain?.accountAddress',
  'totalFiat()',
  'totalUSD()',
  's.transactions',
  's.balances',
]) {
  assert.ok(!home.includes(forbidden), `Home must not expose a duplicate financial authority: ${forbidden}`)
}

assert.ok(
  receive.includes('resolveVerifiedPrimaryPrivyEvmWallet'),
  'Receive must reuse the shared canonical identity resolver.',
)
assert.ok(
  !receive.includes("externalAccounts.find(account =>"),
  'Receive must not duplicate the primary-wallet selection algorithm.',
)

for (const fragment of [
  'useCanonicalWalletOverview',
  'data.balance.availableBalanceCents',
  'data.blockchain?.positions',
]) {
  assert.ok(portfolio.includes(fragment), `Portfolio canonical financial invariant missing: ${fragment}`)
}
for (const forbidden of ['useWalletStore', 'totalFiat()', 'totalUSD()', 'priceHistory', 'balances[', 'balanceUSD', 'priceUSD']) {
  assert.ok(!portfolio.includes(forbidden), `Portfolio must not use local financial state: ${forbidden}`)
}

assert.ok(profile.includes('useCanonicalWalletOverview'), 'Profile must read its financial summary from CTG One.')
for (const forbidden of ['s => s.balances', 's => s.totalUSD()', 's => s.totalFiat()', 'fmtCrypto(']) {
  assert.ok(!profile.includes(forbidden), `Profile must not render a duplicate local financial summary: ${forbidden}`)
}

assert.equal(
  existsSync(path.join(root, 'src/screens/OtherScreens.tsx')),
  false,
  'Obsolete duplicate Portfolio/Profile implementations must stay removed.',
)

console.log('CTG Wallet canonical financial surface and redundancy invariants: PASS')
