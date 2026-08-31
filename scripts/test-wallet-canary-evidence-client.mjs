import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')
const [config, evidence] = await Promise.all([
  read('src/config/ctgOne.ts'),
  read('src/services/walletCanaryEvidence.ts'),
])

for (const fragment of [
  'getCanonicalWalletIntentEvidenceUrl(intentId: string)',
  '/evidence',
  'requireIntentId(intentId)',
]) {
  assert.ok(config.includes(fragment), `Canonical evidence URL contract missing: ${fragment}`)
}

for (const fragment of [
  "WALLET_CANARY_EVIDENCE_VERSION = 'ctg-wallet-canary-evidence-v1'",
  'fetchCanonicalWalletCanaryEvidence(',
  "method: 'GET'",
  'Authorization: `Bearer ${token}`',
  "cache: 'no-store'",
  "credentials: 'omit'",
  'bundleDigestSha256',
  "intent.kind !== 'crypto_send'",
  "intent.rail !== 'polygon'",
  'intent.chainId !== 137',
  "status === 'reconciled' || status === 'failed'",
]) {
  assert.ok(evidence.includes(fragment), `Canary evidence client missing invariant: ${fragment}`)
}

for (const forbidden of [
  "method: 'POST'",
  "method: 'PUT'",
  "method: 'PATCH'",
  "method: 'DELETE'",
  'sendTransaction(',
  'getSigner(',
  'getEthereumProvider(',
  'privateKey',
  'mnemonic',
  'seedPhrase',
  'txHashInput',
  'walletAddressInput',
  'confirmationsInput',
]) {
  assert.ok(!evidence.includes(forbidden), `Evidence client crossed read-only boundary: ${forbidden}`)
}

assert.ok(
  evidence.includes('accessToken: string,\n  intentId: string,'),
  'Evidence transport must accept only canonical session token + intent id (+ optional abort signal).',
)
assert.ok(
  !evidence.includes('authorizedWalletAddress'),
  'Evidence client must not reintroduce the server-only stored signer address field.',
)

console.log('CTG-Wallet canary evidence read-only client invariants: PASS')
