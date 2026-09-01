import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const [config, canaryApi, provider, legacyClaimApi] = await Promise.all([
  read('src/config/ctgOne.ts'),
  read('src/services/canonicalIdentityCanaryApi.ts'),
  read('src/providers/PrivyProvider.tsx'),
  read('src/services/canonicalLegacyWalletClaimApi.ts'),
])

for (const fragment of [
  "CTG_ONE_WALLET_IDENTITY_CANARY_PATH = '/api/wallet/identity/canary'",
  'getCanonicalWalletIdentityCanaryUrl()',
]) {
  assert.ok(config.includes(fragment), `Canonical identity canary config missing invariant: ${fragment}`)
}

for (const fragment of [
  "'ctg-wallet-identity-convergence-canary-v1'",
  'getCanonicalIdentityCanary(',
  "method: 'GET'",
  "Authorization: `Bearer ${token}`",
  "credentials: 'omit'",
  "cache: 'no-store'",
  "'IDENTITY_CONVERGENCE_CANARY_CONTRACT_VIOLATION'",
  "state === 'ready_to_converge'",
  "state === 'converged'",
  "state === 'conflict'",
  "state === 'not_eligible'",
  'hasExactKeys(value, topKeys)',
  'hasExactKeys(value.checks, checkKeys)',
]) {
  assert.ok(canaryApi.includes(fragment), `Canonical identity canary API missing invariant: ${fragment}`)
}

for (const forbidden of [
  "'Privy-ID-Token'",
  'walletAddress:',
  'evmAddress:',
  'providerUserId:',
  'privyUserId:',
  'sourceDigestSha256:',
]) {
  assert.ok(!canaryApi.includes(forbidden), `Pre-OTP canary client must not transmit identity authority: ${forbidden}`)
}

for (const fragment of [
  "import { getCanonicalIdentityCanary } from '@/services/canonicalIdentityCanaryApi'",
  'const readiness = await getCanonicalIdentityReadiness(accessToken, controller.signal)',
  'const canary = await getCanonicalIdentityCanary(accessToken, controller.signal)',
  'if (!canary.eligible)',
  "code: 'IDENTITY_CONVERGENCE_CANARY_ADMIN_ONLY'",
  "if (canary.state === 'conflict')",
  "ethereum: { createOnLogin: 'off' }",
]) {
  assert.ok(provider.includes(fragment), `Privy preflight missing canary invariant: ${fragment}`)
}

const readinessIndex = provider.indexOf('const readiness = await getCanonicalIdentityReadiness(accessToken, controller.signal)')
const canaryIndex = provider.indexOf('const canary = await getCanonicalIdentityCanary(accessToken, controller.signal)')
const readyIndex = provider.indexOf("setServerReadiness({ key: requestKey, status: 'ready' })", canaryIndex)
assert.ok(
  readinessIndex >= 0 && canaryIndex > readinessIndex && readyIndex > canaryIndex,
  'CTG Wallet must certify server readiness, then canary eligibility, before allowing Privy children to proceed.',
)

for (const fragment of [
  "'Privy-ID-Token': identityToken",
  'bootstrapCanonicalLegacyWalletIdentity(',
]) {
  assert.ok(legacyClaimApi.includes(fragment), `Signed Privy proof must remain confined to the post-OTP mutation boundary: ${fragment}`)
}

console.log('CTG Wallet first canonical identity convergence pre-OTP canary boundary: PASS')
