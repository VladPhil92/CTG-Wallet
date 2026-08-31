import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const [app, canonicalAuth, authAdapter, securityService] = await Promise.all([
  read('src/App.tsx'),
  read('src/providers/CanonicalAuthProvider.tsx'),
  read('src/services/authAdapter.ts'),
  read('src/services/securityService.ts'),
])

for (const fragment of [
  '<CanonicalAuthProvider>',
  '<CanonicalWalletIdentityGate>',
  'const [pinConfigured, setPinConfigured] = React.useState(() => hasPin())',
  'if (!pinConfigured)',
  '<PinEnrollmentGate',
  'await setPin(pin)',
  'const valid = await verifyPin(pin)',
]) {
  assert.ok(app.includes(fragment), `Canonical/local auth boundary missing invariant: ${fragment}`)
}

for (const forbidden of [
  "if (!hasPin()) { unlock(); return true }",
  "?? 'demo'",
  "|| 'demo'",
  "demo-user-001",
  '_demoAuthenticated',
  'DemoPrivyProvider',
]) {
  assert.ok(!app.includes(forbidden), `Historical demo/bypass auth pattern must never return: ${forbidden}`)
}

for (const fragment of [
  'canonicalSupabase.auth.signInWithPassword({',
  'email: normalized,',
  'password,',
  'canonicalSupabase.auth.getUser(candidate)',
  'isAuthenticated: Boolean(user && accessToken)',
]) {
  assert.ok(canonicalAuth.includes(fragment), `Canonical Supabase credential/session validation missing: ${fragment}`)
}

for (const forbidden of [
  'demo-user-001',
  '_demoAuthenticated',
  'DEMO_ADDRESS',
  'DemoPrivyProvider',
  'Always ready in demo mode',
]) {
  assert.ok(!canonicalAuth.includes(forbidden), `Canonical auth provider contains forbidden demo pattern: ${forbidden}`)
  assert.ok(!authAdapter.includes(forbidden), `Legacy auth adapter contains forbidden demo pattern: ${forbidden}`)
}

for (const fragment of [
  "if (!stored) return false",
  'return hash === stored',
]) {
  assert.ok(securityService.includes(fragment), `Local PIN verification must fail closed: ${fragment}`)
}

assert.ok(
  !securityService.includes("if (!stored) return true"),
  'Missing local PIN material must never authenticate or unlock.',
)

console.log('CTG Wallet canonical authentication and historical demo/PIN bypass regression boundary: PASS')
