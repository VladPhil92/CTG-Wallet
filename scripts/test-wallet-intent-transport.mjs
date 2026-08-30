import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const [config, contract, api] = await Promise.all([
  read('src/config/ctgOne.ts'),
  read('src/services/walletIntentContract.ts'),
  read('src/services/canonicalWalletApi.ts'),
])

assert.ok(
  config.includes("CTG_ONE_WALLET_INTENTS_PATH = '/api/wallet/intents'"),
  'Canonical wallet intent endpoint must remain pinned to CTG One.',
)
assert.ok(
  config.includes('getCanonicalWalletIntentsUrl'),
  'Canonical wallet intent endpoint must be resolved through centralized CTG One config.',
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
]) {
  assert.ok(api.includes(fragment), `Canonical intent client is missing fail-closed invariant: ${fragment}`)
}

for (const forbidden of [
  "status: 'authorized'",
  "status: 'submitted'",
  'eth_sendTransaction',
  '.sendTransaction(',
  'wallet_journal_entries_v2',
  'wallet_journal_postings_v2',
]) {
  assert.ok(!api.includes(forbidden), `Intent creation client must not cross money-movement boundary: ${forbidden}`)
}

console.log('CTG One Wallet intent transport invariants: PASS')
