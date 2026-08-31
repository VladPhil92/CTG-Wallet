import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const [app, canonicalAuth, authAdapter, securityService, securityScreen] = await Promise.all([
  read('src/App.tsx'),
  read('src/providers/CanonicalAuthProvider.tsx'),
  read('src/services/authAdapter.ts'),
  read('src/services/securityService.ts'),
  read('src/screens/SecurityScreen.tsx'),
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

for (const fragment of [
  'const userId = user?.id ?? null',
  "toast.error('No hay una identidad CTG One válida para configurar biometría.')",
  'registerBiometric(userId,',
]) {
  assert.ok(securityScreen.includes(fragment), `Biometric identity boundary missing invariant: ${fragment}`)
}
for (const forbidden of ["?? 'demo'", "|| 'demo'", 'demo-user-001', 'DemoPrivyProvider']) {
  assert.ok(!securityScreen.includes(forbidden), `Biometric settings must not use a fictitious identity: ${forbidden}`)
}

console.log('CTG Wallet canonical authentication and historical demo/PIN bypass regression boundary: PASS')
