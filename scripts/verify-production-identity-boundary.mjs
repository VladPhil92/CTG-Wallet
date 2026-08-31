import assert from 'node:assert/strict'

const proofUrl = (process.env.CTG_ONE_IDENTITY_PROOF_URL ?? 'https://ctgone.com/api/wallet/identity/proof').trim()
const walletOrigin = (process.env.WALLET_ORIGIN ?? 'https://ctg-one-wallet.vercel.app').trim().replace(/\/$/, '')
const attempts = Number.parseInt(process.env.IDENTITY_BOUNDARY_ATTEMPTS ?? '6', 10)
const intervalMs = Number.parseInt(process.env.IDENTITY_BOUNDARY_INTERVAL_MS ?? '10000', 10)

if (!proofUrl.startsWith('https://')) throw new Error('Production identity proof URL must use HTTPS.')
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
  assert.match(lower(response.headers.get('cache-control')), /no-store/, 'Identity proof responses must never be cached.')
  assert.equal(lower(response.headers.get('x-content-type-options')), 'nosniff', 'Identity proof responses must set X-Content-Type-Options: nosniff.')
  const referrerPolicy = lower(response.headers.get('referrer-policy'))
  assert.ok(
    SECURE_REFERRER_POLICIES.has(referrerPolicy),
    `Identity proof responses must retain a secure referrer policy; received ${referrerPolicy || '<missing>'}.`,
  )

  const payload = await response.json()
  assert.deepEqual(payload, { error: 'UNAUTHENTICATED' }, 'Unauthenticated proof requests must expose only the bounded UNAUTHENTICATED error.')
  const serialized = JSON.stringify(payload)
  for (const forbidden of ['proof', 'provider_user_id', 'providerUserId', 'privyUserId', 'walletAddress', 'principalBindingDigestSha256']) {
    assert.ok(!serialized.includes(forbidden), `Unauthenticated response leaked forbidden identity material: ${forbidden}`)
  }
}

async function assertAllowedPreflight() {
  const response = await fetch(proofUrl, {
    method: 'OPTIONS',
    headers: {
      Origin: walletOrigin,
      'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers': 'Authorization',
    },
    cache: 'no-store',
    redirect: 'error',
  })

  assert.equal(response.status, 204, `Canonical Wallet CORS preflight must return 204, received ${response.status}.`)
  assert.equal(response.headers.get('access-control-allow-origin'), walletOrigin, 'Canonical Wallet preflight must echo only the approved production origin.')
  assert.match(lower(response.headers.get('access-control-allow-headers')), /authorization/, 'Canonical Wallet preflight must allow bearer Authorization.')
  assert.match(lower(response.headers.get('cache-control')), /no-store/, 'CORS preflight must not be cached by the application boundary.')
  assert.equal(lower(response.headers.get('x-content-type-options')), 'nosniff', 'Allowed preflight must set X-Content-Type-Options: nosniff.')
}

async function assertDeniedPreflight() {
  const deniedOrigin = 'https://wallet-origin-not-allowed.invalid'
  const response = await fetch(proofUrl, {
    method: 'OPTIONS',
    headers: {
      Origin: deniedOrigin,
      'Access-Control-Request-Method': 'GET',
    },
    cache: 'no-store',
    redirect: 'error',
  })

  assert.equal(response.status, 403, `Unknown wallet origins must fail CORS preflight with 403, received ${response.status}.`)
  assert.equal(response.headers.get('access-control-allow-origin'), null, 'Denied origins must never receive Access-Control-Allow-Origin.')
  assert.match(lower(response.headers.get('cache-control')), /no-store/, 'Denied preflight responses must not be cached.')
}

let lastError
for (let attempt = 1; attempt <= attempts; attempt += 1) {
  try {
    await assertUnauthenticatedGetBoundary()
    await assertAllowedPreflight()
    await assertDeniedPreflight()
    console.log(`CTG One production identity boundary: PASS (${proofUrl}; origin ${walletOrigin})`)
    process.exit(0)
  } catch (error) {
    lastError = error
    console.error(`CTG One production identity boundary attempt ${attempt}/${attempts}: ${error instanceof Error ? error.message : String(error)}`)
    if (attempt < attempts) await sleep(intervalMs)
  }
}

throw lastError ?? new Error('CTG One production identity boundary certification failed.')
