import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { verifyPromotion } from './verify-wallet-promotion-client-freeze.mjs'

const dir = await mkdtemp(join(tmpdir(), 'ctg-promotion-freeze-'))
const sha = 'a'.repeat(40)
try {
  async function manifest(broadcast) {
    const output = join(dir, String(broadcast) + '.json')
    const r = spawnSync(process.execPath, ['scripts/write-runtime-manifest.mjs'], {
      encoding: 'utf8',
      env: {
        ...process.env, VERCEL: '1', CTG_WALLET_BUILD_SHA: sha,
        CTG_WALLET_BUILD_REF: 'master', CTG_WALLET_BUILD_ENV: 'production',
        VITE_CTG_ONE_BASE_URL: 'https://ctgone.com',
        VITE_PRIVY_JWT_AUTH_ENABLED: 'true',
        VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED: 'true',
        VITE_CANONICAL_WALLET_CANARY_BUILD: 'true',
        VITE_CANONICAL_WALLET_BROADCAST_ENABLED: String(broadcast),
        WALLET_RUNTIME_MANIFEST_PATH: output,
      },
    })
    assert.equal(r.status, 0, r.stderr)
    return JSON.parse(await readFile(output, 'utf8'))
  }
  const candidate = await manifest(false)
  const promotion = await manifest(true)
  assert.equal((await verifyPromotion(candidate, promotion, sha)).verified, true)
  await assert.rejects(() => verifyPromotion(candidate, promotion, 'b'.repeat(40)))
  for (const mutate of [
    (m) => { m.attestation.digestSha256 = '0'.repeat(64) },
    (m) => { m.attestation.criticalSourceFiles['src/screens/SendScreen.tsx'] = '0'.repeat(64) },
    (m) => { m.capabilityGates.canaryBuild = false },
    (m) => { m.capabilityGates.extraGate = true },
    (m) => { m.gitBranch = 'other' },
    (m) => { m.attestation.algorithm = 'other' },
  ]) {
    const changed = structuredClone(promotion)
    mutate(changed)
    await assert.rejects(() => verifyPromotion(candidate, changed, sha))
  }
  console.log('Promotion client attestation integration: PASS')
} finally {
  await rm(dir, { recursive: true, force: true })
}
