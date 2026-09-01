import assert from 'node:assert/strict'

const proofUrl = (process.env.CTG_ONE_IDENTITY_PROOF_URL ?? 'https://ctgone.com/api/wallet/identity/proof').trim()
const linkUrl = (process.env.CTG_ONE_IDENTITY_LINK_URL ?? 'https://ctgone.com/api/wallet/identity/link').trim()
const legacyBootstrapUrl = (process.env.CTG_ONE_IDENTITY_LEGACY_BOOTSTRAP_URL ?? 'https://ctgone.com/api/wallet/identity/legacy-bootstrap').trim()
const canaryPreflightUrl = (process.env.CTG_ONE_CANARY_PREFLIGHT_URL ?? 'https://ctgone.com/api/wallet/canary/preflight').trim()
const walletOrigin = (process.env.WALLET_ORIGIN ?? 'https://ctg-one-wallet.vercel.app').trim().replace(/\/$/, '')
const attempts = Number.parseInt(process.env.IDENTITY_BOUNDARY_ATTEMPTS ?? '6', 10)
const intervalMs = Number.parseInt(process.env.IDENTITY_BOUNDARY_INTERVAL_MS ?? '10000', 10)

if (!proofUrl.startsWith('https://')) throw new Error('Production identity proof URL must use HTTPS.')
if (!linkUrl.startsWith('https://')) throw new Error('Production identity link URL must use HTTPS.')
if (!legacyBootstrapUrl.startsWith('https://')) throw new Error('Production legacy bootstrap URL must use HTTPS.')
if (!canaryPreflightUrl.startsWith('https://')) throw new Error('Production canary preflight URL must use HTTPS.')
if (!walletOrigin.startsWith('https://')) throw new Error('Production wallet origin must use HTTPS.')
if (!Number.isInteger(attempts) || attempts < 1 || attempts > 20) throw new Error('IDENTITY_BOUNDARY_ATTEMPTS must be between 1 and 20.')
if (!Number.isInteger(intervalMs) || intervalMs < 0 || intervalMs > 60_000) throw new Error('IDENTITY_BOUNDARY_INTERVAL_MS must be between 0 and 60000.')

const sleep = (milliseconds) => new Promise(resolve => setTimeout(resolve, milliseconds))
const lower = (value) => (value ?? '').toLowerCase()
const SECURE_REFERRER_POLICIES = new Set([
  'no-referrer',
  'same-origin',
  'strict-origin',
  'strict-origin-when-cross-origin',
])

function assertSecurityHeaders(response, label) {
  assert.match(lower(response.headers.get('cache-control')), /no-store/, `${label} responses must never be cached.`)
  assert.equal(lower(response.headers.get('x-content-type-options')), 'nosniff', `${label} responses must set X-Content-Type-Options: nosniff.`)
  const referrerPolicy = lower(response.headers.get('referrer-policy'))
  assert.ok(
    SECURE_REFERRER_POLICIES.has(referrerPolicy),
    `${label} responses must retain a secure referrer policy; received ${referrerPolicy || '<missing>'}.`,
  )
}

async function assertUnauthenticatedGetBoundary() {
  const response = await fetch(proofUrl, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Origin: walletOrigin,
    },
    cache: 'no-store',
    redirect: 'error',
  })

  assert.equal(response.status, 401, `Unauthenticated identity proof GET must fail closed with 401, received ${response.status}.`)
  assert.equal(response.headers.get('access-control-allow-origin'), walletOrigin, 'Canonical Wallet origin must be explicitly allowed by CTG One CORS.')
  assert.match(lower(response.headers.get('access-control-allow-methods')), /(^|,\s*)get(,|$)/, 'CORS methods must include GET.')
  assert.match(lower(response.headers.get('access-control-allow-methods')), /(^|,\s*)options(,|$)/, 'CORS methods must include OPTIONS.')
  assertSecurityHeaders(response, 'Identity proof')

  const payload = await response.json()
  assert.deepEqual(payload, { error: 'UNAUTHENTICATED' }, 'Unauthenticated proof requests must expose only the bounded UNAUTHENTICATED error.')
  const serialized = JSON.stringify(payload)
  for (const forbidden of ['proof', 'provider_user_id', 'providerUserId', 'privyUserId', 'walletAddress', 'principalBindingDigestSha256']) {
    assert.ok(!serialized.includes(forbidden), `Unauthenticated response leaked forbidden identity material: ${forbidden}`)
  }
}

async function assertUnauthenticatedLinkBoundary() {
  const response = await fetch(linkUrl, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Origin: walletOrigin,
    },
    body: JSON.stringify({ linkMode: 'new' }),
    cache: 'no-store',
    redirect: 'error',
  })

  assert.equal(response.status, 401, `Unauthenticated canonical identity-link POST must fail closed with 401, received ${response.status}.`)
  assert.equal(response.headers.get('access-control-allow-origin'), walletOrigin, 'Canonical Wallet origin must be explicitly allowed on the identity-link boundary.')
  assert.match(lower(response.headers.get('access-control-allow-methods')), /(^|,\s*)post(,|$)/, 'Identity-link CORS methods must include POST.')
  assert.match(lower(response.headers.get('access-control-allow-methods')), /(^|,\s*)options(,|$)/, 'Identity-link CORS methods must include OPTIONS.')
  assertSecurityHeaders(response, 'Identity link')

  const payload = await response.json()
  assert.deepEqual(payload, { error: 'UNAUTHENTICATED' }, 'Unauthenticated link requests must expose only the bounded UNAUTHENTICATED error.')
  const serialized = JSON.stringify(payload)
  for (const forbidden of ['identity', 'provider_user_id', 'providerUserId', 'privyUserId', 'walletAddress']) {
    assert.ok(!serialized.includes(forbidden), `Unauthenticated link response leaked forbidden identity material: ${forbidden}`)
  }
}

async function assertUnauthenticatedLegacyBootstrapBoundary() {
  const response = await fetch(legacyBootstrapUrl, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Origin: walletOrigin,
    },
    body: JSON.stringify({}),
    cache: 'no-store',
    redirect: 'error',
  })

  assert.equal(response.status, 401, `Unauthenticated legacy bootstrap POST must fail closed with 401, received ${response.status}.`)
  assert.equal(response.headers.get('access-control-allow-origin'), walletOrigin, 'Canonical Wallet origin must be explicitly allowed on the legacy bootstrap boundary.')
  assert.match(lower(response.headers.get('access-control-allow-methods')), /(^|,\s*)post(,|$)/, 'Legacy bootstrap CORS methods must include POST.')
  assert.match(lower(response.headers.get('access-control-allow-methods')), /(^|,\s*)options(,|$)/, 'Legacy bootstrap CORS methods must include OPTIONS.')
  assertSecurityHeaders(response, 'Legacy bootstrap')

  const payload = await response.json()
  assert.deepEqual(payload, { error: 'UNAUTHENTICATED' }, 'Unauthenticated legacy bootstrap requests must expose only the bounded UNAUTHENTICATED error.')
  const serialized = JSON.stringify(payload)
  for (const forbidden of ['sourceDigestSha256', 'legacyPreserved', 'provider_user_id', 'providerUserId', 'privyUserId', 'walletAddress']) {
    assert.ok(!serialized.includes(forbidden), `Unauthenticated legacy bootstrap leaked forbidden identity material: ${forbidden}`)
  }
}

async function assertUnauthenticatedCanaryPreflightBoundary() {
  const response = await fetch(canaryPreflightUrl, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Origin: walletOrigin,
    },
    body: JSON.stringify({
      version: 'ctg-wallet-canary-preflight-v1',
      clientCommitSha: '0'.repeat(40),
    }),
    cache: 'no-store',
    redirect: 'error',
  })

  assert.equal(response.status, 401, `Unauthenticated canary preflight POST must fail closed with 401, received ${response.status}.`)
  assert.equal(response.headers.get('access-control-allow-origin'), walletOrigin, 'Canonical Wallet origin must be explicitly allowed on the canary preflight boundary.')
  assert.match(lower(response.headers.get('access-control-allow-methods')), /(^|,\s*)post(,|$)/, 'Canary preflight CORS methods must include POST.')
  assert.match(lower(response.headers.get('access-control-allow-methods')), /(^|,\s*)options(,|$)/, 'Canary preflight CORS methods must include OPTIONS.')
  assertSecurityHeaders(response, 'Canary preflight')

  const payload = await response.json()
  assert.deepEqual(payload, { error: 'UNAUTHENTICATED' }, 'Unauthenticated canary preflight must expose only the bounded UNAUTHENTICATED error.')
  const serialized = JSON.stringify(payload)
  for (const forbidden of ['signerAddress', 'canaryUserConfigured', 'canaryGuardrailsConfigured', 'executionMode', 'blockers']) {
    assert.ok(!serialized.includes(forbidden), `Unauthenticated canary preflight leaked forbidden rollout material: ${forbidden}`)
  }
}

async function assertAllowedPreflight(url, method, label, options = {}) {
  const requestedHeaders = method === 'POST'
    ? options.privyIdentityToken === true
      ? 'Authorization, Content-Type, Privy-ID-Token'
      : 'Authorization, Content-Type'
    : 'Authorization'

  const response = await fetch(url, {
    method: 'OPTIONS',
    headers: {
      Origin: walletOrigin,
      'Access-Control-Request-Method': method,
      'Access-Control-Request-Headers': requestedHeaders,
    },
    cache: 'no-store',
    redirect: 'error',
  })

  assert.equal(response.status, 204, `${label} canonical Wallet CORS preflight must return 204, received ${response.status}.`)
  assert.equal(response.headers.get('access-control-allow-origin'), walletOrigin, `${label} preflight must echo only the approved production origin.`)
  assert.match(lower(response.headers.get('access-control-allow-headers')), /authorization/, `${label} preflight must allow bearer Authorization.`)
  if (method === 'POST') {
    assert.match(lower(response.headers.get('access-control-allow-headers')), /content-type/, `${label} preflight must allow Content-Type.`)
  }
  if (options.privyIdentityToken === true) {
    assert.match(lower(response.headers.get('access-control-allow-headers')), /privy-id-token/, `${label} preflight must allow Privy-ID-Token.`)
  }
  assert.match(lower(response.headers.get('cache-control')), /no-store/, `${label} CORS preflight must not be cached by the application boundary.`)
  assert.equal(lower(response.headers.get('x-content-type-options')), 'nosniff', `${label} allowed preflight must set X-Content-Type-Options: nosniff.`)
}

async function assertDeniedPreflight(url, method, label) {
  const deniedOrigin = 'https://wallet-origin-not-allowed.invalid'
  const response = await fetch(url, {
    method: 'OPTIONS',
    headers: {
      Origin: deniedOrigin,
      'Access-Control-Request-Method': method,
    },
    cache: 'no-store',
    redirect: 'error',
  })

  assert.equal(response.status, 403, `${label} must reject unknown-origin CORS preflight with 403, received ${response.status}.`)
  assert.equal(response.headers.get('access-control-allow-origin'), null, `${label} denied origins must never receive Access-Control-Allow-Origin.`)
  assert.match(lower(response.headers.get('cache-control')), /no-store/, `${label} denied preflight responses must not be cached.`)
}

let lastError
for (let attempt = 1; attempt <= attempts; attempt += 1) {
  try {
    await assertUnauthenticatedGetBoundary()
    await assertUnauthenticatedLinkBoundary()
    await assertUnauthenticatedLegacyBootstrapBoundary()
    await assertUnauthenticatedCanaryPreflightBoundary()
    await assertAllowedPreflight(proofUrl, 'GET', 'Identity proof')
    await assertAllowedPreflight(linkUrl, 'POST', 'Identity link', { privyIdentityToken: true })
    await assertAllowedPreflight(legacyBootstrapUrl, 'POST', 'Legacy bootstrap', { privyIdentityToken: true })
    await assertAllowedPreflight(canaryPreflightUrl, 'POST', 'Canary preflight')
    await assertDeniedPreflight(proofUrl, 'GET', 'Identity proof')
    await assertDeniedPreflight(linkUrl, 'POST', 'Identity link')
    await assertDeniedPreflight(legacyBootstrapUrl, 'POST', 'Legacy bootstrap')
    await assertDeniedPreflight(canaryPreflightUrl, 'POST', 'Canary preflight')
    console.log(`CTG One production identity/canary boundaries: PASS (${proofUrl}; ${linkUrl}; ${legacyBootstrapUrl}; ${canaryPreflightUrl}; origin ${walletOrigin})`)
    process.exit(0)
  } catch (error) {
    lastError = error
    console.error(`CTG One production identity/canary boundary attempt ${attempt}/${attempts}: ${error instanceof Error ? error.message : String(error)}`)
    if (attempt < attempts) await sleep(intervalMs)
  }
}

throw lastError ?? new Error('CTG One production identity/canary boundary certification failed.')
