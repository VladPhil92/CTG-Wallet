import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')
const [config, evidence, provenance, evidenceActions, canaryWorkflow, envExample] = await Promise.all([
  read('src/config/ctgOne.ts'),
  read('src/services/walletCanaryEvidence.ts'),
  read('src/services/walletCanaryClientProvenance.ts'),
  read('src/components/wallet/CanaryEvidenceActions.tsx'),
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
  'const expectedIntentId = normalizeIntentId(intentId)',
  'parseEvidence(value: unknown, expectedIntentId: string)',
  'responseIntentId !== expectedIntentId',
  'getCanonicalWalletIntentEvidenceUrl(expectedIntentId)',
  'verifyEvidence(parseEvidence(body, expectedIntentId), buildCommit)',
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

for (const fragment of [
  "VITE_CANONICAL_WALLET_CANARY_BUILD === 'true'",
  'if (!CANARY_BUILD || !terminal) return null',
  'fetchCanonicalWalletCanaryEvidence(accessToken, intentId)',
  '!next.reconciliation.terminal',
  "next.intent.status !== 'reconciled'",
  "next.intent.status !== 'failed'",
  "WALLET_CANARY_EVIDENCE_NOT_TERMINAL",
  'JSON.stringify(evidence, null, 2)',
  'URL.createObjectURL(blob)',
  'URL.revokeObjectURL(url)',
  'Descargar evidencia JSON',
]) {
  assert.ok(evidenceActions.includes(fragment), `Terminal canary evidence action missing invariant: ${fragment}`)
}
for (const forbidden of [
  'getEthereumProvider(',
  'getSigner(',
  'sendTransaction(',
  'eth_sendTransaction',
  'privateKey',
  'mnemonic',
  'seedPhrase',
  'txHashInput',
  'confirmationsInput',
]) {
  assert.ok(!evidenceActions.includes(forbidden), `Terminal evidence UI crossed non-signing boundary: ${forbidden}`)
}

assert.ok(
  canaryWorkflow.includes('VITE_CTG_WALLET_BUILD_COMMIT: ${{ github.sha }}'),
  'Protected canary build must embed the exact GitHub commit into the client bundle.',
)
assert.ok(
  canaryWorkflow.includes('commit: process.env.GITHUB_SHA')
    && canaryWorkflow.includes('runtimeFreeze: {')
    && canaryWorkflow.includes('backendCommit: promotionHealth.deployment?.commit ?? null')
    && canaryWorkflow.includes('candidateBackendCommit: candidateHealth.deployment?.commit ?? null')
    && canaryWorkflow.includes('runtimeCommitFreezeRequired: true')
    && canaryWorkflow.includes('runtimeContractFreezeRequired: true')
    && canaryWorkflow.includes('terminalEvidenceBundleRequired: true'),
  'Canary manifest must bind Wallet Git provenance, frozen backend runtime provenance and terminal evidence requirements into the reviewed artifact.',
)
assert.ok(
  canaryWorkflow.includes('canary-files.sha256')
    && canaryWorkflow.includes('sha256sum > canary-files.sha256'),
  'Canary artifact must include a SHA-256 file inventory.',
)
assert.ok(
  envExample.includes('VITE_CTG_WALLET_BUILD_COMMIT=')
    && envExample.includes('WALLET_CANARY_CLIENT_COMMIT_SHA'),
  'Environment documentation must distinguish public client provenance from server-side expected provenance.',
)

console.log('CTG-Wallet terminal canary evidence provenance, digest, intent binding and export invariants: PASS')
