import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')
const [sendScreen, presentation, confirmModal] = await Promise.all([
  read('src/screens/SendScreen.tsx'),
  read('src/services/walletSendPresentation.ts'),
  read('src/components/ui/PinScreen.tsx'),
])

for (const fragment of [
  'const [preflight, setPreflight]',
  'const simulation = await simulateCanonicalWalletSend(',
  'setPreflight(simulation)',
  'summarizeWalletSendPreflight(preflight)',
  'if (!authorized || !preflight || pendingRegistrationHash || submitted) return false',
  "{ label:'Costo red est.'",
  "{ label:'Balance / requerido'",
  'preflightSummary.lowNativeReserve',
  'no se permite firmar a ciegas',
  'revalidateCanonicalWalletExecution(',
]) {
  assert.ok(sendScreen.includes(fragment), `Signing summary boundary missing invariant: ${fragment}`)
}

const simulationIndex = sendScreen.indexOf('const simulation = await simulateCanonicalWalletSend(')
const retainIndex = sendScreen.indexOf('setPreflight(simulation)')
const authorizationIndex = sendScreen.indexOf('const authorization = await authorizeCanonicalCryptoSendIntent(')
const executionIndex = sendScreen.indexOf('const executionAuthorization = await revalidateCanonicalWalletExecution(')
const broadcastIndex = sendScreen.indexOf('const txHash = await broadcastCanonicalWalletSend(')
assert.ok(simulationIndex >= 0, 'Read-only simulation must exist before the signing summary can be created.')
assert.ok(retainIndex > simulationIndex, 'Only successful simulation evidence may be retained for display.')
assert.ok(authorizationIndex > retainIndex, 'Browser evidence must remain UX-only and precede independent server authorization.')
assert.ok(executionIndex > authorizationIndex, 'Server execution revalidation must remain after preparation authorization.')
assert.ok(broadcastIndex > executionIndex, 'Broadcast must remain behind current server execution revalidation.')

for (const fragment of [
  'estimatedNetworkFee = estimatedGas * maxFeePerGas',
  'nativeHeadroom = observedNativeBalance - requiredNativeReserve',
  'lowNativeReserve: nativeHeadroom < estimatedNetworkFee',
  "throw new Error('PREFLIGHT_PRESENTATION_EVIDENCE_INVALID')",
  'This summary is never authorization evidence',
]) {
  assert.ok(presentation.includes(fragment), `Signing presentation helper missing invariant: ${fragment}`)
}

for (const forbidden of [
  'fetch(',
  'getSigner(',
  'sendTransaction(',
  'eth_sendTransaction',
  'Authorization:',
  'privateKey',
]) {
  assert.ok(!presentation.includes(forbidden), `Display-only signing summary crossed authority boundary: ${forbidden}`)
}

for (const fragment of [
  'notice?: string',
  'overflowWrap:',
  "detail.label === 'Para' ? 'monospace'",
]) {
  assert.ok(confirmModal.includes(fragment), `Confirmation modal missing informed-signing invariant: ${fragment}`)
}

console.log('CTG Wallet human-readable signing + gas diagnostics invariants: PASS')
