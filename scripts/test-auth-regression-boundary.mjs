import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const [app, canonicalAuth, authAdapter, securityService, securityScreen, pinScreen] = await Promise.all([
  read('src/App.tsx'),
  read('src/providers/CanonicalAuthProvider.tsx'),
  read('src/services/authAdapter.ts'),
  read('src/services/securityService.ts'),
  read('src/screens/SecurityScreen.tsx'),
  read('src/components/ui/PinScreen.tsx'),
])

for (const fragment of [
  '<CanonicalAuthProvider>',
  '<CanonicalWalletIdentityGate>',
  'const [pinConfigured, setPinConfigured] = React.useState(() => hasPin())',
  'if (!pinConfigured)',
  '<PinEnrollmentGate',
  'await setPin(pin)',
  'const valid = await verifyPin(pin)',
  'onForgotPin={() => setRecoveringPin(true)}',
  '<PinRecoveryGate',
  'await reauthenticateWithPassword(password)',
  'clearPin()',
  'setPinConfigured(false)',
]) {
  assert.ok(app.includes(fragment), `Canonical/local auth boundary missing invariant: ${fragment}`)
}

for (const forbidden of [
  "if (!hasPin()) { unlock(); return true }",
  "?? 'demo'",
  "|| 'demo'",
  'demo-user-001',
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
  'reauthenticateWithPassword: (password: string) => Promise<void>',
  'data.user?.id !== currentUser.id',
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
  "if (getPinLockRemainingMs() > 0) return false",
  'constantTimeEqual(candidate, stored)',
  "localStorage.setItem(PIN_LOCKED_UNTIL_KEY",
  "const PIN_HASH_VERSION = 'pbkdf2-sha256-v1'",
  "name: 'PBKDF2'",
  'iterations: PBKDF2_ITERATIONS',
  'await setPin(pin)',
  'export function getPinSecurityState()',
  'attemptsRemaining:',
  'stopAutoLock()',
  'window.removeEventListener',
]) {
  assert.ok(securityService.includes(fragment), `Local PIN verification/hardening invariant missing: ${fragment}`)
}

for (const forbidden of [
  "if (!stored) return true",
  'return true // demo',
  'return pin.length === 4',
]) {
  assert.ok(!securityService.includes(forbidden), `Local PIN must never authenticate through a bypass pattern: ${forbidden}`)
}

for (const fragment of [
  'onForgotPin?: () => void',
  '¿Olvidaste tu PIN?',
  'getPinSecurityState',
  'setSecurityState(getPinSecurityState())',
  'securityState.attemptsRemaining',
]) {
  assert.ok(pinScreen.includes(fragment), `PIN lock/recovery UI invariant missing: ${fragment}`)
}
for (const forbidden of ['Demo PIN', 'demo PIN', 'DemoPrivyProvider']) {
  assert.ok(!pinScreen.includes(forbidden), `PIN UI must not disclose or advertise demo credentials: ${forbidden}`)
}

for (const fragment of [
  'const userId = user?.id ?? null',
  "toast.error('No hay una identidad CTG One válida para configurar biometría.')",
  'registerBiometric(userId,',
  "change_new: 'Nuevo PIN (4 dígitos)'",
  ".slice(0, 4)",
  'disabled={pinInput.length !== 4}',
]) {
  assert.ok(securityScreen.includes(fragment), `Security settings invariant missing: ${fragment}`)
}
for (const forbidden of ["?? 'demo'", "|| 'demo'", 'demo-user-001', 'DemoPrivyProvider']) {
  assert.ok(!securityScreen.includes(forbidden), `Biometric settings must not use a fictitious identity: ${forbidden}`)
}

console.log('CTG Wallet canonical authentication, PIN verifier, lockout and recovery regression boundary: PASS')
