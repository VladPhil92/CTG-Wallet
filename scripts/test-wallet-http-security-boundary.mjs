import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const vercel = JSON.parse(
  await readFile(new URL('../vercel.json', import.meta.url), 'utf8'),
)

const globalRule = (vercel.headers ?? []).find((entry) => entry.source === '/(.*)')
assert.ok(globalRule, 'Wallet deployment must define a global HTTP security-header rule.')

const headers = new Map(
  (globalRule.headers ?? []).map(({ key, value }) => [String(key).toLowerCase(), value]),
)

assert.equal(
  headers.get('content-security-policy'),
  "base-uri 'self'; frame-ancestors 'none'; object-src 'none'",
  'Wallet CSP must block hostile embedding, plugin/object execution and foreign base-URI rewriting without constraining Privy/Supabase child resources.',
)
assert.equal(
  headers.get('strict-transport-security'),
  'max-age=31536000; includeSubDomains',
  'Wallet must enforce HTTPS transport for the canonical host and subdomains.',
)
assert.equal(headers.get('x-content-type-options'), 'nosniff')
assert.equal(headers.get('x-frame-options'), 'DENY')
assert.equal(headers.get('referrer-policy'), 'no-referrer')
assert.equal(headers.get('x-permitted-cross-domain-policies'), 'none')
assert.equal(headers.get('x-dns-prefetch-control'), 'off')

for (const forbidden of [
  'cross-origin-opener-policy',
  'cross-origin-embedder-policy',
  'cross-origin-resource-policy',
]) {
  assert.ok(
    !headers.has(forbidden),
    `${forbidden} must not be enabled blindly because the Wallet depends on federated identity and third-party authorization boundaries.`,
  )
}

console.log('CTG Wallet HTTP security boundary: PASS')
