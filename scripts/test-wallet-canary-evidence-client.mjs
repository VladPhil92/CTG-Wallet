import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')
const [config, evidence, provenance, canaryWorkflow, envExample] = await Promise.all([
  read('src/config/ctgOne.ts'),
  read('src/services/walletCanaryEvidence.ts'),
  read('src/services/walletCanaryClientProvenance.ts'),
  read('.github/workflows/wallet-canary.yml'),
  read('.env.example'),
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
  'const buildCommit = getCanonicalWalletBuildCommitSha()',
  "cache: 'no-store'",
  "credentials: 'omit'",
  'bundleDigestSha256',
  'clientArtifact',
  "repository: 'VladPhil92/CTG-Wallet'",
  'boundAt: clientArtifact.boundAt',
  'reconciliation.observations.map(parseObservation)',
  "status === 'reconciled' || status === 'failed'",
  "globalThis.crypto?.subtle",
  "digest('SHA-256'",
  'JSON.stringify(canonicalPayload(evidence))',
  "WALLET_CANARY_EVIDENCE_DIGEST_MISMATCH",
  "WALLET_CANARY_EVIDENCE_CLIENT_COMMIT_MISMATCH",
]) {
  assert.ok(evidence.includes(fragment), `Canary evidence client missing invariant: ${fragment}`)
}

for (const fragment of [
  'const BUILD_COMMIT = import.meta.env.VITE_CTG_WALLET_BUILD_COMMIT',
  'getCanonicalWalletBuildCommitSha()',
  "WALLET_CANARY_CLIENT_BUILD_PROVENANCE_REQUIRED",
  "WALLET_CANARY_CLIENT_COMMIT_SHA",
]) {
  assert.ok(provenance.includes(fragment), `Canary provenance helper missing invariant: ${fragment}`)
}

for (const forbidden of [
  "'X-CTG-Wallet-Build-Commit'",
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
  assert.ok(!evidence.includes(forbidden), `Evidence client crossed read-only/durable provenance boundary: ${forbidden}`)
}

assert.ok(
  evidence.includes('accessToken: string,\n  intentId: string,'),
  'Evidence transport must accept only canonical session token + intent id (+ optional abort signal); build provenance is derived from the reviewed artifact.',
)
assert.ok(
  !evidence.includes('authorizedWalletAddress'),
  'Evidence client must not reintroduce the server-only stored signer address field.',
)
assert.ok(
  canaryWorkflow.includes('VITE_CTG_WALLET_BUILD_COMMIT: ${{ github.sha }}'),
  'Protected canary build must embed the exact GitHub commit into the client bundle.',
)
assert.ok(
  canaryWorkflow.includes('"commit": "${GITHUB_SHA}"')
    && canaryWorkflow.includes('"serverEvidenceCommitMatchRequired": true'),
  'Canary manifest and runtime build provenance must refer to the same immutable Git SHA.',
)
assert.ok(
  envExample.includes('VITE_CTG_WALLET_BUILD_COMMIT=')
    && envExample.includes('WALLET_CANARY_CLIENT_COMMIT_SHA'),
  'Environment documentation must distinguish public client provenance from server-side expected provenance.',
)

console.log('CTG-Wallet durable canary evidence provenance, digest and read-only client invariants: PASS')
