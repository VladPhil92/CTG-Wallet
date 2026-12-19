import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { rehearseCandidate } from './wallet-candidate-rehearsal.mjs'

const dir = await mkdtemp(join(tmpdir(), 'ctg-rehearsal-'))
const sha = 'a'.repeat(40)
try {
  const output = join(dir, 'runtime.json')
  const writer = spawnSync(process.execPath, ['scripts/write-runtime-manifest.mjs'], {
    encoding: 'utf8',
    env: {
      ...process.env, VERCEL: '1', CTG_WALLET_BUILD_SHA: sha,
      CTG_WALLET_BUILD_REF: 'master', CTG_WALLET_BUILD_ENV: 'production',
      VITE_CTG_ONE_BASE_URL: 'https://ctgone.com', VITE_PRIVY_JWT_AUTH_ENABLED: 'true',
      VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED: 'true',
      VITE_CANONICAL_WALLET_CANARY_BUILD: 'true', VITE_CANONICAL_WALLET_BROADCAST_ENABLED: 'false',
      WALLET_RUNTIME_MANIFEST_PATH: output,
    },
  })
  assert.equal(writer.status, 0, writer.stderr)
  const runtime = JSON.parse(await readFile(output, 'utf8'))
  const candidate = {
    kind: 'ctg-wallet-polygon-canary-candidate-v3', commit: sha, sourceRef: 'refs/heads/master',
    ctgOneBaseUrl: 'https://ctgone.com', clientRuntimeAttestationFile: 'wallet-runtime.json',
    clientExecutionFreezeRequiredAtPromotion: true, broadcastBuildGate: false,
    realMoneyCapable: false, automaticDeployment: false,
  }
  const branch = { name: 'master', commit: { sha }, protected: false }
  const report = await rehearseCandidate(candidate, runtime, branch, sha)
  assert.equal(report.simulatedClientFreezePassed, true)
  assert.equal(report.executionAuthorized, false)
  assert.ok(report.blockers.includes('MASTER_NOT_PROTECTED'))
  await assert.rejects(() => rehearseCandidate(candidate, runtime, { ...branch, commit: { sha: 'b'.repeat(40) } }, sha))
  await assert.rejects(() => rehearseCandidate({ ...candidate, broadcastBuildGate: true }, runtime, branch, sha))
  const tampered = structuredClone(runtime)
  tampered.attestation.digestSha256 = '0'.repeat(64)
  await assert.rejects(() => rehearseCandidate(candidate, tampered, branch, sha))
  console.log('Non-broadcast candidate rehearsal: PASS')
} finally {
  await rm(dir, { recursive: true, force: true })
}
