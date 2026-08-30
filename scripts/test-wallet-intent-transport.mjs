import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const [config, contract, api, preflight, sendScreen] = await Promise.all([
  read('src/config/ctgOne.ts'),
  read('src/services/walletIntentContract.ts'),
  read('src/services/canonicalWalletApi.ts'),
  read('src/services/walletSendPreflight.ts'),
  read('src/screens/SendScreen.tsx'),
])

assert.ok(
  config.includes("CTG_ONE_WALLET_INTENTS_PATH = '/api/wallet/intents'"),
  'Canonical wallet intent endpoint must remain pinned to CTG One.',
)
assert.ok(
  config.includes('getCanonicalWalletIntentsUrl'),
  'Canonical wallet intent endpoint must be resolved through centralized CTG One config.',
)
assert.ok(
  config.includes('getCanonicalWalletIntentAuthorizationUrl'),
  'Canonical wallet authorization endpoint must be derived from the pinned intent path.',
)

for (const fragment of [
  "WALLET_INTENT_CONTRACT_VERSION = 'ctg-wallet-intent-v1'",
  'destinationAddress: string | null',
  'parseCanonicalWalletIntent',
  "'pending_external'",
  "'confirmed_external'",
  "'replaced'",
  "throw new WalletIntentContractError('INTENT_EXTERNAL_REFERENCE_REQUIRED')",
  "throw new WalletIntentContractError('INTENT_SETTLED_AT_REQUIRED')",
]) {
  assert.ok(contract.includes(fragment), `Durable intent contract is missing invariant: ${fragment}`)
}

for (const fragment of [
  'createCanonicalCryptoSendIntent(',
  'getCanonicalWalletIntentsUrl()',
  "kind: 'crypto_send'",
  "rail: 'polygon'",
  'chainId: request.chainId',
  'destinationAddress: request.destinationAddress',
  "credentials: 'omit'",
  'parseCanonicalWalletIntent(body.intent)',
  "intent.status !== 'created'",
  'intent.txHash !== null',
  'intent.externalReference !== null',
  'intent.settledAt !== null',
  'authorizeCanonicalCryptoSendIntent(',
  'getCanonicalWalletIntentAuthorizationUrl(createdIntent.id)',
  "WALLET_AUTHORIZATION_VERSION = 'ctg-wallet-authorization-v1'",
  "intent.status !== 'authorized'",
  'authorizedWalletAddress !== walletAddress',
  'responseDigest !== digest',
]) {
  assert.ok(api.includes(fragment), `Canonical intent client is missing fail-closed invariant: ${fragment}`)
}

for (const forbidden of [
  "method: 'eth_sendTransaction'",
  'method: "eth_sendTransaction"',
  "method: 'eth_signTransaction'",
  'method: "eth_signTransaction"',
  '.sendTransaction(',
  '.getSigner(',
  'wallet_journal_entries_v2',
  'wallet_journal_postings_v2',
]) {
  assert.ok(!api.includes(forbidden), `Intent transport client must not cross signing/money boundary: ${forbidden}`)
}

for (const fragment of [
  "WALLET_SEND_SIMULATION_VERSION = 'ctg-wallet-simulation-v1'",
  'buildWalletSendSimulationPlan(',
  'assertCanonicalWalletAddress(embeddedWalletAddress, canonicalWalletAddress)',
  'provider.call(tx)',
  'provider.estimateGas(tx)',
  'provider.getBalance(plan.from)',
  "throw new WalletSendPreflightError('PREFLIGHT_CHAIN_MISMATCH')",
  "throw new WalletSendPreflightError('PREFLIGHT_NATIVE_BALANCE_INSUFFICIENT')",
  "globalThis.crypto.subtle.digest('SHA-256', bytes)",
]) {
  assert.ok(preflight.includes(fragment), `Wallet preflight is missing invariant: ${fragment}`)
}

for (const forbidden of [
  "method: 'eth_sendTransaction'",
  'method: "eth_sendTransaction"',
  "method: 'eth_signTransaction'",
  'method: "eth_signTransaction"',
  '.sendTransaction(',
  '.getSigner(',
  'privateKey',
]) {
  assert.ok(!preflight.includes(forbidden), `Wallet preflight must remain read-only: ${forbidden}`)
}

for (const fragment of [
  'createCanonicalCryptoSendIntent(',
  'simulateCanonicalWalletSend(',
  'authorizeCanonicalCryptoSendIntent(',
  "toast.success('Intent autorizado. Aún no se ha transmitido on-chain.')",
  'Autorizado para firma',
  'El broadcast permanece desactivado en esta fase.',
]) {
  assert.ok(sendScreen.includes(fragment), `Send screen is missing safe authorization behavior: ${fragment}`)
}

for (const forbidden of [
  'Math.random()',
  "status:'confirmed'",
  "status: 'confirmed'",
  'setBalances(',
  'addTransaction(',
  "toast.success('Transacción enviada')",
  '.sendTransaction(',
]) {
  assert.ok(!sendScreen.includes(forbidden), `Send screen must not simulate money movement: ${forbidden}`)
}

console.log('CTG One Wallet intent creation + preflight authorization invariants: PASS')
