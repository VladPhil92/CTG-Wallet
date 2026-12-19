import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { verifyPromotion } from './verify-wallet-promotion-client-freeze.mjs'

const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex')

// Construct metadata only. No bundle, provider, signature or transaction is produced.
function projectPromotion(runtime) {
  const projected = structuredClone(runtime)
  projected.capabilityGates.broadcast = true
  const a = projected.attestation
  a.executionProfile = 'production-broadcast-enabled'
  a.realMoneyCapable = true
  a.digestSha256 = hash({
    gitCommitSha: projected.gitCommitSha,
    gitBranch: projected.gitBranch,
    vercelEnvironment: projected.vercelEnvironment,
    ctgOneOrigin: projected.ctgOneOrigin,
    capabilityGates: projected.capabilityGates,
    executionProfile: a.executionProfile,
    realMoneyCapable: a.realMoneyCapable,
    criticalSourceFiles: a.criticalSourceFiles,
    criticalSourceAggregateSha256: a.criticalSourceAggregateSha256,
  })
  return projected
}

export async function rehearseCandidate(candidate, runtime, branch, expectedSha, root = process.cwd()) {
  assert.match(expectedSha ?? '', /^[0-9a-f]{40}$/)
  assert.equal(candidate?.kind, 'ctg-wallet-polygon-canary-candidate-v3')
  assert.equal(candidate.commit, expectedSha)
  assert.equal(candidate.sourceRef, 'refs/heads/master')
  assert.equal(candidate.ctgOneBaseUrl, 'https://ctgone.com')
  assert.equal(candidate.clientRuntimeAttestationFile, 'wallet-runtime.json')
  assert.equal(candidate.clientExecutionFreezeRequiredAtPromotion, true)
  assert.equal(candidate.broadcastBuildGate, false)
  assert.equal(candidate.realMoneyCapable, false)
  assert.equal(candidate.automaticDeployment, false)
  assert.equal(runtime?.gitCommitSha, expectedSha)
  assert.equal(runtime.capabilityGates?.broadcast, false)
  assert.equal(branch?.name, 'master')
  assert.equal(branch.commit?.sha, expectedSha, 'Candidate is stale relative to master')
  assert.equal(typeof branch.protected, 'boolean', 'Branch protection state must be known')
  const simulatedFreeze = await verifyPromotion(runtime, projectPromotion(runtime), expectedSha, root)
  return {
    version: 'ctg-wallet-candidate-rehearsal-v1',
    commit: expectedSha,
    candidateValidated: true,
    simulatedClientFreezePassed: simulatedFreeze.verified,
    actualPromotionArtifactValidated: false,
    executionAuthorized: false,
    governance: { masterProtected: branch.protected, requiredChecksIndependentlyVerified: false },
    blockers: [
      ...(!branch.protected ? ['MASTER_NOT_PROTECTED'] : []),
      'REQUIRED_CHECKS_NOT_INDEPENDENTLY_VERIFIED',
      'AUTHENTICATED_CANARY_AND_OPERATOR_APPROVAL_REQUIRED',
    ],
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , candidatePath, runtimePath, branchPath, expectedSha] = process.argv
  assert.ok(candidatePath && runtimePath && branchPath && expectedSha, 'Candidate, runtime, branch and SHA required')
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  assert.equal(head, expectedSha, 'Checkout must match candidate revision')
  const read = async (path) => JSON.parse(await readFile(path, 'utf8'))
  const report = await rehearseCandidate(await read(candidatePath), await read(runtimePath), await read(branchPath), expectedSha)
  process.stdout.write(JSON.stringify(report, null, 2) + '\n')
}
