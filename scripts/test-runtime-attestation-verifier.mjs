import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { validateProductionAttestation } from './runtime-attestation.mjs'

const dir = await mkdtemp(join(tmpdir(), 'ctg-attestation-'))
try {
  const output = join(dir, 'manifest.json')
  const env = {
    ...process.env,
    VERCEL: '1',
    CTG_WALLET_BUILD_SHA: 'a'.repeat(40),
    CTG_WALLET_BUILD_REF: 'master',
    CTG_WALLET_BUILD_ENV: 'production',
    VITE_CTG_ONE_BASE_URL: 'https://ctgone.com',
    VITE_PRIVY_JWT_AUTH_ENABLED: 'true',
    VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED: 'true',
    VITE_CANONICAL_WALLET_CANARY_BUILD: 'true',
    VITE_CANONICAL_WALLET_BROADCAST_ENABLED: 'false',
    WALLET_RUNTIME_MANIFEST_PATH: output,
  }
  const writer = spawnSync(process.execPath, ['scripts/write-runtime-manifest.mjs'], { env, encoding: 'utf8' })
  assert.equal(writer.status, 0, writer.stderr || writer.stdout)
  const manifest = JSON.parse(await readFile(output, 'utf8'))
  assert.equal(await validateProductionAttestation(manifest), null)
  for (const mutate of [
    (m) => { delete m.attestation },
    (m) => { m.attestation.realMoneyCapable = true },
    (m) => { m.attestation.executionProfile = 'production-broadcast-enabled' },
    (m) => { delete m.attestation.criticalSourceFiles[Object.keys(m.attestation.criticalSourceFiles)[0]] },
    (m) => { m.attestation.criticalSourceFiles[Object.keys(m.attestation.criticalSourceFiles)[0]] = '0'.repeat(64) },
    (m) => { m.attestation.criticalSourceAggregateSha256 = '0'.repeat(64) },
    (m) => { m.attestation.digestSha256 = '0'.repeat(64) },
    (m) => { m.gitCommitSha = 'b'.repeat(40) },
    (m) => { m.capabilityGates.broadcast = true },
  ]) {
    const altered = structuredClone(manifest)
    mutate(altered)
    assert.ok(await validateProductionAttestation(altered), 'modified attestation must be rejected')
  }
  assert.ok(await validateProductionAttestation(manifest, dir), 'missing reviewed sources must fail closed')
  console.log('Production runtime attestation verifier: PASS')
} finally {
  await rm(dir, { recursive: true, force: true })
}
