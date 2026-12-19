import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const [
  app,
  canonicalAuth,
  authAdapter,
  securityService,
  securityScreen,
  pinScreen,
  identityGate,
  overviewHook,
  welcomeScreen,
  main,
  vite,
  swRefresh,
] = await Promise.all([
  read('src/App.tsx'),
  read('src/providers/CanonicalAuthProvider.tsx'),
  read('src/services/authAdapter.ts'),
  read('src/services/securityService.ts'),
  read('src/screens/SecurityScreen.tsx'),
  read('src/components/ui/PinScreen.tsx'),
  read('src/components/CanonicalWalletIdentityGate.tsx'),
  read('src/hooks/useCanonicalWalletOverview.ts'),
  read('src/screens/WelcomeScreen.tsx'),
  read('src/main.tsx'),
  read('vite.config.ts'),
  read('public/security-sw-refresh.js'),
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
  'options: captchaToken ? { captchaToken } : undefined',
  'canonicalSupabase.auth.getUser(candidate)',
  'isAuthenticated: Boolean(user && accessToken)',
  'reauthenticateWithPassword: (password: string, captchaToken?: string) => Promise<void>',
  'data.user?.id !== currentUser.id',
  "const [isPasswordRecovery, setIsPasswordRecovery] = useState(false)",
  "if (event === 'PASSWORD_RECOVERY') setRecoveryMode(true)",
  'if (!canonicalSupabase || !isPasswordRecovery)',
]) {
  assert.ok(canonicalAuth.includes(fragment), `Canonical Supabase credential/session validation missing: ${fragment}`)
}

for (const forbidden of [
  'demo-user-001',
  '_demoAuthenticated',
  'DEMO_ADDRESS',
  'DemoPrivyProvider',
  'Always ready in demo mode',
  'PASSWORD_RECOVERY_STORAGE_KEY',
  'ctg_password_recovery_active',
  'initialPasswordRecoveryState',
  'sessionStorage',
]) {
  assert.ok(!canonicalAuth.includes(forbidden), `Canonical auth provider contains forbidden client-controlled auth pattern: ${forbidden}`)
  if (!forbidden.includes('RECOVERY') && forbidden !== 'ctg_password_recovery_active' && forbidden !== 'initialPasswordRecoveryState' && forbidden !== 'sessionStorage') {
    assert.ok(!authAdapter.includes(forbidden), `Legacy auth adapter contains forbidden demo pattern: ${forbidden}`)
  }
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
  '.slice(0, 4)',
  'disabled={pinInput.length !== 4}',
  'action="ctg_wallet_password_change"',
  'changePassword(currentPassword, newPassword, captchaToken ?? undefined)',
]) {
  assert.ok(securityScreen.includes(fragment), `Security settings invariant missing: ${fragment}`)
}
for (const forbidden of ["?? 'demo'", "|| 'demo'", 'demo-user-001', 'DemoPrivyProvider']) {
  assert.ok(!securityScreen.includes(forbidden), `Biometric settings must not use a fictitious identity: ${forbidden}`)
}

for (const fragment of [
  'useWalletStore((state) => state.isLocked)',
  'const hasLocalPin = hasPin()',
  'enabled: hasLocalPin && !isLocalWalletLocked',
  'if (!hasLocalPin || isLocalWalletLocked)',
  'return children',
  'CTG Wallet está protegido; la vinculación final sigue en validación',
]) {
  assert.ok(identityGate.includes(fragment), `PIN-first canonical wallet gate missing invariant: ${fragment}`)
}
assert.ok(
  identityGate.indexOf('if (!hasLocalPin || isLocalWalletLocked)') < identityGate.indexOf('if (overview.isPending)'),
  'Local PIN enrollment/unlock must be evaluated before canonical migration/loading UI can preempt the screen.',
)

for (const fragment of [
  "import { hasPin } from '@/services/securityService'",
  "import { useWalletStore } from '@/store/walletStore'",
  'const isLocalWalletLocked = useWalletStore((state) => state.isLocked)',
  'const hasLocalPin = hasPin()',
  'const localFinancialReadsEnabled = hasLocalPin && !isLocalWalletLocked',
  'localFinancialReadsEnabled &&',
  '(options.enabled ?? true)',
]) {
  assert.ok(overviewHook.includes(fragment), `Global PIN financial-read boundary missing invariant: ${fragment}`)
}
assert.ok(
  !overviewHook.includes('enabled: isAuthenticated && Boolean(user?.id) && (options.enabled ?? true)'),
  'Canonical overview callers must not be able to bypass the local PIN boundary by omitting options.enabled.',
)

for (const fragment of [
  'Contraseña de CTG One',
  'No sustituye el PIN local de 4 dígitos',
  'CTG Wallet no crea una contraseña paralela ni reutiliza esa contraseña como PIN local',
  'Verifica tu correo y contraseña de CTG One',
  'action="ctg_wallet_login"',
  'action="ctg_wallet_recovery"',
]) {
  assert.ok(welcomeScreen.includes(fragment), `Canonical password/PIN UX separation missing invariant: ${fragment}`)
}
for (const forbidden of [
  'contraseña de Wallet',
  'password ===',
  "password || 'demo'",
  "password ?? 'demo'",
]) {
  assert.ok(!welcomeScreen.includes(forbidden), `Wallet sign-in UI must not introduce password fallback/bypass semantics: ${forbidden}`)
}

for (const fragment of [
  "importScripts: ['security-sw-refresh.js']",
  'clientsClaim: true',
  'skipWaiting: true',
]) {
  assert.ok(vite.includes(fragment), `PWA security worker configuration missing invariant: ${fragment}`)
}
for (const fragment of [
  "self.addEventListener('activate'",
  'self.clients.claim()',
  "type: 'window'",
  'includeUncontrolled: true',
  'client.postMessage({',
  "type: 'CTG_WALLET_UPDATE_READY'",
  "strategy: 'natural-reload'",
  'ctgIdentityRefreshHoldActive(clientUrl)',
]) {
  assert.ok(swRefresh.includes(fragment), `Service-worker stale-client refresh missing invariant: ${fragment}`)
}
for (const forbidden of ['client.navigate(', 'window.location.reload(', 'location.reload(']) {
  assert.ok(!swRefresh.includes(forbidden), `Service worker must not interrupt active wallet sessions: ${forbidden}`)
}
assert.ok(!main.includes("addEventListener('controllerchange'"), 'Stale-client remediation must not depend on controllerchange code in the potentially stale page bundle.')
assert.ok(main.includes('registration.update()'), 'Foreground PWA clients must continue requesting service-worker update checks.')

console.log('CTG Wallet canonical authentication, captcha-aware reauthentication, password/PIN separation, global financial-read PIN gate, lockout, recovery and stale-PWA regression boundary: PASS')
