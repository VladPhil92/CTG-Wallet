import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')
const [app, provider, boundary, welcome, security] = await Promise.all([
  read('src/App.tsx'),
  read('src/providers/CanonicalAuthProvider.tsx'),
  read('src/providers/AccountSecurityBoundary.tsx'),
  read('src/screens/WelcomeScreen.tsx'),
  read('src/screens/SecurityScreen.tsx'),
])

for (const fragment of [
  "event === 'PASSWORD_RECOVERY'",
  'canonicalSupabase.auth.resetPasswordForEmail(',
  'canonicalSupabase.auth.updateUser({ password: newPassword })',
  "canonicalSupabase.auth.signOut({ scope: 'global' })",
  "canonicalSupabase.auth.signOut({ scope: 'others' })",
  'canonicalSupabase.auth.mfa.getAuthenticatorAssuranceLevel()',
  'canonicalSupabase.auth.mfa.listFactors()',
  "factorType: 'totp'",
  'canonicalSupabase.auth.mfa.challenge({ factorId })',
  'canonicalSupabase.auth.mfa.verify({',
  'canonicalSupabase.auth.mfa.unenroll({ factorId })',
]) {
  assert.ok(provider.includes(fragment), `Canonical account security provider missing invariant: ${fragment}`)
}

for (const forbidden of [
  'SUPABASE_SERVICE_ROLE_KEY',
  'service_role',
  'sb_secret_',
  'privateKey',
  'seed phrase',
]) {
  assert.ok(!provider.includes(forbidden), `Client account security provider contains forbidden secret/authority material: ${forbidden}`)
}

const boundaryIndex = app.indexOf('<AccountSecurityBoundary>')
const privySyncIndex = app.indexOf('<CanonicalPrivyAuthSync />')
const walletIdentityIndex = app.indexOf('<CanonicalWalletIdentityGate>')
assert.ok(boundaryIndex >= 0, 'AccountSecurityBoundary must wrap wallet authority surfaces.')
assert.ok(privySyncIndex > boundaryIndex, 'Privy synchronization must remain behind the account security boundary.')
assert.ok(walletIdentityIndex > boundaryIndex, 'Canonical wallet identity must remain behind the account security boundary.')

const recoveryIndex = boundary.indexOf('if (isPasswordRecovery) return <PasswordRecoveryGate />')
const authenticatedIndex = boundary.indexOf('if (!isAuthenticated) return <>{children}</>')
const mfaIndex = boundary.indexOf("if (nextAal === 'aal2' && currentAal !== 'aal2')")
assert.ok(recoveryIndex >= 0 && recoveryIndex < authenticatedIndex, 'Password recovery must take precedence over wallet mounting.')
assert.ok(mfaIndex > authenticatedIndex, 'Authenticated sessions must still pass the AAL2 gate.')

for (const fragment of [
  'wallet, Privy y las operaciones financieras permanecen bloqueadas',
  'Actualizar contraseña y cerrar sesiones',
  'Verificación en dos pasos',
  'elevar la sesión a AAL2',
  'SecurityFailure',
]) {
  assert.ok(boundary.includes(fragment), `Account security boundary missing fail-closed UX invariant: ${fragment}`)
}

for (const fragment of [
  '¿Olvidaste tu contraseña?',
  'requestPasswordReset(email)',
  'Si existe una cuenta elegible asociada a ese correo',
  'Por seguridad no confirmamos si una dirección está registrada',
  'Nunca te pediremos el PIN local, una frase semilla ni una clave privada',
]) {
  assert.ok(welcome.includes(fragment), `Password recovery entry point missing anti-enumeration invariant: ${fragment}`)
}

for (const fragment of [
  'Verificación en dos pasos (TOTP)',
  'await verifyTotpEnrollment(totpEnrollment.factorId, mfaCode)',
  'await challengeMfa(verifiedTotp.id, mfaCode)',
  'await unenrollTotp(verifiedTotp.id)',
  'await signOutOtherSessions()',
  'mínimo 12 caracteres',
  'no reemplaza 2FA de cuenta',
]) {
  assert.ok(security.includes(fragment), `Security settings missing account protection invariant: ${fragment}`)
}

console.log('CTG Wallet canonical password recovery, session revocation and AAL2/TOTP account security boundary: PASS')
