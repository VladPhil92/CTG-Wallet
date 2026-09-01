import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')
const [readiness, fiatScreen, overview, config] = await Promise.all([
  read('src/services/copTopUpReadiness.ts'),
  read('src/screens/FiatAccountsScreen.tsx'),
  read('src/services/canonicalWalletOverview.ts'),
  read('src/config/ctgOne.ts'),
])

for (const fragment of [
  "COP_TOP_UP_READINESS_VERSION = 'ctg-wallet-cop-topup-readiness-v1'",
  "overview?.user.kycStatus === 'verified'",
  "overview?.identity?.status === 'verified'",
  'resolveVerifiedPrimaryPrivyEvmWallet(overview.externalAccounts)',
  'overview?.capabilities.copTopUp && overview.copTopUp',
  "url.origin === 'https://ctgone.com'",
  "url.pathname === '/dashboard/depositos'",
  'overview?.capabilities.moneyMovement === false',
  'handoffUrl: blockingCodes.length === 0 ? handoffCandidate : null',
]) {
  assert.ok(readiness.includes(fragment), `COP top-up readiness missing invariant: ${fragment}`)
}

for (const fragment of [
  'buildCopTopUpReadiness(overview ?? null)',
  'const topUpUrl = topUpReadiness.handoffUrl',
  'disabled={!topUpUrl}',
  'data-cop-topup-readiness={topUpReadiness.version}',
  "topUpReadiness.ready ? 'Piloto de recarga listo' : 'Piloto de recarga protegido'",
  "window.open(topUpUrl, '_blank', 'noopener,noreferrer')",
]) {
  assert.ok(fiatScreen.includes(fragment), `Fiat surface missing controlled top-up invariant: ${fragment}`)
}

for (const forbidden of [
  "fetch('/api/wallet/deposits'",
  'submit_wallet_topup_claim_server',
  "from('transactions')",
  'getCanonicalCopTopUpHandoffUrl',
]) {
  assert.ok(!fiatScreen.includes(forbidden), `CTG Wallet must not bypass readiness or become money-authoritative: ${forbidden}`)
}

assert.ok(
  overview.includes("submissionMode: 'ctg_one_web'") &&
  overview.includes("requiresKyc: true") &&
  overview.includes('moneyMovement: false'),
  'Canonical overview must keep COP top-up on CTG One Web with no PWA money movement authority.',
)
assert.ok(
  config.includes("CTG_ONE_COP_TOP_UP_PATH = '/dashboard/depositos'") &&
  config.includes("DEFAULT_CTG_ONE_BASE_URL = 'https://ctgone.com'"),
  'COP top-up handoff must remain pinned to the canonical CTG One origin and deposit path.',
)

console.log('CTG Wallet controlled COP top-up readiness boundary: PASS')
