import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { validateProductionAttestation } from './runtime-attestation.mjs'
import { assertPromotionClientFreeze } from './wallet-promotion-client-freeze.mjs'

export async function verifyPromotion(candidate, promotion, expectedSha, root = process.cwd()) {
  assert.match(expectedSha ?? '', /^[0-9a-f]{40}$/, 'Expected reviewed Git SHA is required')
  assert.equal(candidate?.gitCommitSha, expectedSha, 'Candidate must match reviewed SHA')
  const problem = await validateProductionAttestation(candidate, root)
  assert.equal(problem, null, 'Candidate attestation must match reviewed checkout')
  const result = assertPromotionClientFreeze(candidate, promotion)
  assert.equal(promotion.attestation.algorithm, 'sha256')
  assert.deepEqual(promotion.capabilityGates, { ...candidate.capabilityGates, broadcast: true },
    'Only broadcast may change')
  const a = promotion.attestation
  const payload = {
    gitCommitSha: promotion.gitCommitSha,
    gitBranch: promotion.gitBranch,
    vercelEnvironment: promotion.vercelEnvironment,
    ctgOneOrigin: promotion.ctgOneOrigin,
    capabilityGates: promotion.capabilityGates,
    executionProfile: a.executionProfile,
    realMoneyCapable: a.realMoneyCapable,
    criticalSourceFiles: a.criticalSourceFiles,
    criticalSourceAggregateSha256: a.criticalSourceAggregateSha256,
  }
  const digest = createHash('sha256').update(JSON.stringify(payload)).digest('hex')
  assert.equal(a.digestSha256, digest, 'Promotion attestation digest must be valid')
  return result
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , candidatePath, promotionPath, expectedSha] = process.argv
  assert.ok(candidatePath && promotionPath, 'Candidate and promotion manifests are required')
  const checkoutSha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  assert.equal(checkoutSha, expectedSha, 'Checkout must match the reviewed SHA')
  const candidate = JSON.parse(await readFile(candidatePath, 'utf8'))
  const promotion = JSON.parse(await readFile(promotionPath, 'utf8'))
  const receipt = await verifyPromotion(candidate, promotion, expectedSha)
  process.stdout.write(JSON.stringify(receipt, null, 2) + '\n')
}
