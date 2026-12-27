import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const [config, canaryApi, provider, readinessGate, legacyClaimApi] = await Promise.all([
  read('src/config/ctgOne.ts'),
  read('src/services/canonicalIdentityCanaryApi.ts'),
  read('src/providers/PrivyProvider.tsx'),
  read('src/providers/readinessGate.ts'),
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
  "value.code === 'IDENTITY_CONVERGENCE_CANARY_READY'",
  "value.code === 'IDENTITY_CONVERGENCE_CANARY_RESUMABLE'",
  "value.code === 'IDENTITY_CONVERGENCE_CANARY_CERTIFIED'",
  'CONFLICT_CODES.has(value.code)',
  'const noPersistedEvidence =',
  'const resumableEvidence =',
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
  'identityLinkAllowed: canary.eligible,',
  "if (canary.state === 'conflict')",
  'CANARY_READINESS_TTL_MS = 30_000',
  'CANARY_REFRESH_LEAD_MS = 10_000',
  'certifiedAt: Date.now()',
  'expiresAt: Date.now() + CANARY_READINESS_TTL_MS',
  'setReadinessEpoch((value) => value + 1)',
  'hasCertificationLapsed(current, Date.now()) ? null : current',
  'const verdict = readinessGateVerdict({',
  "if (verdict === 'jwt-blocked')",
  "if (verdict === 'certifying')",
  "if (verdict === 'server-blocked'",
  "ethereum: { createOnLogin: 'off' }",
]) {
  assert.ok(provider.includes(fragment), `Privy preflight missing canary invariant: ${fragment}`)
}

// The boundary renders the whole wallet as its children, so a render that is
// not 'serve' unmounts any Privy ceremony running inside it. Only a state
// carrying its own verdict — or a certification that has outlived the grace
// window — may stop serving a user who is already certified.
for (const fragment of [
  'CANARY_CERTIFICATION_GRACE_MS = 120_000',
  "TRANSIENT_JWT_READINESS_CODES = new Set<PrivyCustomAuthReadinessCode>([",
  "'canonical-token-missing',",
  "if (!jwtReady && !(certified && rotating)) return 'jwt-blocked'",
  "if (!state || state.key !== requestKey) return 'certifying'",
  "if (state.status === 'blocked' || state.status === 'error') return 'server-blocked'",
  "return 'serve'",
  'state.certifiedAt + CANARY_CERTIFICATION_GRACE_MS <= now',
]) {
  assert.ok(
    readinessGate.includes(fragment),
    `Readiness gate missing certification-holding invariant: ${fragment}`,
  )
}

assert.ok(
  !provider.includes("current.expiresAt <= Date.now()"),
  'Staleness alone must never blank a certification: that unmounts an in-flight Privy ceremony.',
)

for (const definitiveJwtFailure of [
  'jwt-subject-mismatch',
  'jwt-issuer-mismatch',
  'jwt-audience-mismatch',
  'jwt-alg-unsupported',
  'jwt-malformed',
  'jwt-expired',
]) {
  assert.ok(
    !readinessGate.includes(`'${definitiveJwtFailure}'`),
    `A certified boundary must never serve through ${definitiveJwtFailure}: only a token-rotation gap is transient.`,
  )
}

const readinessIndex = provider.indexOf('const readiness = await getCanonicalIdentityReadiness(accessToken, controller.signal)')
const canaryIndex = provider.indexOf('const canary = await getCanonicalIdentityCanary(accessToken, controller.signal)')
const readyIndex = provider.indexOf("status: 'ready',", canaryIndex)
assert.ok(
  readinessIndex >= 0 && canaryIndex > readinessIndex && readyIndex > canaryIndex,
  'CTG Wallet must certify server readiness, then canary eligibility, before allowing Privy children to proceed.',
)

const refreshIndex = provider.indexOf('setReadinessEpoch((value) => value + 1)')
const graceIndex = provider.indexOf('hasCertificationLapsed(current, Date.now()) ? null : current')
assert.ok(
  refreshIndex > readyIndex && graceIndex > refreshIndex,
  'Canary eligibility must be re-certified ahead of expiry and lapse only past the grace window.',
)

const renderBoundaryIndex = provider.indexOf("if (verdict === 'server-blocked'")
const returnChildrenIndex = provider.indexOf('{children}', renderBoundaryIndex)
assert.ok(
  renderBoundaryIndex > graceIndex && returnChildrenIndex > renderBoundaryIndex,
  'Privy children may render only after the effect-owned readiness and grace boundary.',
)

// Ineligibility closes the linking ceremony, never the account.
assert.ok(
  !provider.includes("code: 'IDENTITY_CONVERGENCE_CANARY_ADMIN_ONLY'"),
  'An account that is not eligible to link must still reach its read-only wallet.',
)

for (const fragment of [
  "'Privy-ID-Token': identityToken",
  'bootstrapCanonicalLegacyWalletIdentity(',
]) {
  assert.ok(legacyClaimApi.includes(fragment), `Signed Privy proof must remain confined to the post-OTP mutation boundary: ${fragment}`)
}

console.log('CTG Wallet exact, expiring first canonical identity convergence pre-OTP canary boundary: PASS')
