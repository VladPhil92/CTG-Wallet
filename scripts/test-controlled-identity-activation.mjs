import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const [
  vercelText,
  privySync,
  identityLink,
  identityGate,
  privyProvider,
  capabilityPolicy,
  runtimeVerifier,
] = await Promise.all([
  read('vercel.json'),
  read('src/providers/CanonicalPrivyAuthSync.tsx'),
  read('src/hooks/useCanonicalWalletIdentityLink.ts'),
  read('src/components/CanonicalWalletIdentityGate.tsx'),
  read('src/providers/PrivyProvider.tsx'),
  read('src/services/walletCapabilityPolicy.ts'),
  read('scripts/verify-production-runtime-manifest.mjs'),
])

const vercel = JSON.parse(vercelText)
const env = vercel.build?.env ?? {}

assert.equal(env.VITE_PRIVY_JWT_AUTH_ENABLED, 'true', 'Canary readiness must preserve Privy auth derived from canonical CTG One JWT auth.')
assert.equal(env.VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED, 'true', 'Canary readiness must preserve the explicit trusted identity-link boundary.')
assert.equal(env.VITE_CANONICAL_WALLET_CANARY_BUILD, 'true', 'Production readiness must expose the reviewed canary preparation surface.')
assert.equal(env.VITE_CANONICAL_WALLET_BROADCAST_ENABLED, 'false', 'Production readiness must never enable transaction broadcast.')

for (const fragment of [
  'useSubscribeToJwtAuthWithFlag',
  "const enabled = import.meta.env.VITE_PRIVY_JWT_AUTH_ENABLED === 'true'",
  'getAccessToken',
  'if (!isAuthenticated) return undefined',
]) {
  assert.ok(privySync.includes(fragment), `Canonical Privy auth sync missing invariant: ${fragment}`)
}

for (const fragment of [
  "import.meta.env.VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED === 'true'",
  "import.meta.env.VITE_PRIVY_JWT_AUTH_ENABLED === 'true'",
  "throw new CanonicalWalletApiError('CANONICAL_SESSION_REQUIRED', 401)",
  "throw new CanonicalWalletApiError('PRIVY_SESSION_REQUIRED', 401)",
  "throw new CanonicalWalletApiError('PRIVY_IDENTITY_TOKEN_REQUIRED', 401)",
  'linkCanonicalWalletIdentity(',
  'retry: false',
]) {
  assert.ok(identityLink.includes(fragment), `Canonical identity-link boundary missing invariant: ${fragment}`)
}

assert.ok(
  privyProvider.includes("ethereum: { createOnLogin: 'off' }"),
  'Canary readiness must never silently create a replacement embedded wallet.',
)

for (const fragment of [
  "wallet.walletClientType === 'privy'",
  "'CANONICAL_WALLET_AMBIGUOUS'",
  'assertCanonicalWalletAddress(embeddedPrivyWallets[0].address, canonicalWallet.address)',
  'const identityProof = useCanonicalWalletIdentityProof({',
  'if (identityProof.isPending)',
  'if (identityProof.error || !identityProof.data)',
]) {
  assert.ok(identityGate.includes(fragment), `Canonical identity gate missing fail-closed invariant: ${fragment}`)
}

for (const fragment of [
  'const sendControlled = Boolean(',
  'canaryBuild',
  "availability: sendControlled ? 'controlled' : 'unavailable'",
]) {
  assert.ok(capabilityPolicy.includes(fragment), `Financial capability policy missing canary isolation invariant: ${fragment}`)
}

const sendControlledBlock = capabilityPolicy.slice(
  capabilityPolicy.indexOf('const sendControlled = Boolean('),
  capabilityPolicy.indexOf('return {'),
)
assert.ok(sendControlledBlock.includes('canaryBuild'), 'Controlled send visibility must still depend on the explicit canary build gate.')
assert.ok(
  capabilityPolicy.includes("broadcastEnabled\n          ? 'Canary controlado habilitado") || capabilityPolicy.includes("broadcastEnabled\r\n          ? 'Canary controlado habilitado"),
  'Capability policy must continue distinguishing readiness-only from broadcast-enabled canary mode.',
)

for (const fragment of [
  'privyJwtAuth: true',
  'canonicalIdentityLink: true',
  'canaryBuild: true',
  'broadcast: false',
]) {
  assert.ok(runtimeVerifier.includes(fragment), `Production runtime certification missing readiness profile: ${fragment}`)
}

console.log('CTG Wallet canonical identity + non-broadcast canary readiness boundary: PASS')
