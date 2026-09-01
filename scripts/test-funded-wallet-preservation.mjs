import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const [
  vercelText,
  privyProvider,
  overviewHook,
  assetAuthority,
  capabilityPolicy,
  blockchainService,
  sendExecution,
] = await Promise.all([
  read('vercel.json'),
  read('src/providers/PrivyProvider.tsx'),
  read('src/hooks/useCanonicalWalletOverview.ts'),
  read('src/services/walletAssetAuthority.ts'),
  read('src/services/walletCapabilityPolicy.ts'),
  read('src/services/blockchainService.ts'),
  read('src/services/walletSendExecution.ts'),
])

const vercel = JSON.parse(vercelText)
const env = vercel.build?.env ?? {}

assert.equal(
  env.VITE_CANONICAL_WALLET_BROADCAST_ENABLED,
  'false',
  'Funded-wallet preservation must not silently enable transaction broadcast.',
)

assert.ok(
  privyProvider.includes("ethereum: { createOnLogin: 'off' }"),
  'Privy must not silently create a replacement embedded wallet while funded legacy wallets converge.',
)

for (const fragment of [
  'assertCanonicalWalletAssetOwnership(overview)',
  'const overview = await fetchCanonicalWalletOverview(token, signal)',
]) {
  assert.ok(overviewHook.includes(fragment), `Canonical overview boundary missing funded-wallet invariant: ${fragment}`)
}

for (const fragment of [
  "version: 'ctg-wallet-asset-authority-v1'",
  "'ASSET_AUTHORITY_ACCOUNT_MISMATCH'",
  "'ASSET_AUTHORITY_POSITION_ACCOUNT_MISMATCH'",
  "'ASSET_AUTHORITY_POSITION_DUPLICATED'",
  "portfolio.status !== 'available'",
  'executable: state === \'ready\'',
]) {
  assert.ok(assetAuthority.includes(fragment), `Funded-wallet asset authority missing invariant: ${fragment}`)
}

for (const fragment of [
  'assessCanonicalWalletAssetAuthority(overview)',
  'assetAuthority.executable',
  'assetAuthority.code',
]) {
  assert.ok(capabilityPolicy.includes(fragment), `Wallet capability policy missing funded-wallet gate: ${fragment}`)
}

assert.ok(
  blockchainService.includes("throw new Error('LEGACY_BROWSER_PROVIDER_DISABLED_USE_CANONICAL_SEND')"),
  'Legacy browser provider access must remain fail-closed.',
)
assert.ok(
  blockchainService.includes("throw new Error('LEGACY_SEND_DISABLED_USE_CANONICAL_INTENT')"),
  'Legacy direct send must remain fail-closed.',
)

const embeddedParityIndex = sendExecution.indexOf('assertCanonicalWalletAddress(embeddedWalletAddress, canonicalWalletAddress)')
const authorizationParityIndex = sendExecution.indexOf('assertCanonicalWalletAddress(authorizedWallet, canonicalWalletAddress)')
const signerIndex = sendExecution.indexOf('const signer = await provider.getSigner()')
const broadcastIndex = sendExecution.indexOf('response = await signer.sendTransaction(transaction)')

assert.ok(
  embeddedParityIndex >= 0
    && authorizationParityIndex > embeddedParityIndex
    && signerIndex > authorizationParityIndex
    && broadcastIndex > signerIndex,
  'Canonical wallet parity must be proven before signer acquisition and broadcast.',
)

console.log('CTG Wallet funded-wallet preservation boundary: PASS')
