import assert from 'node:assert/strict'
import { assertPromotionClientFreeze } from './wallet-promotion-client-freeze.mjs'

const sha = 'a'.repeat(40)
const digestA = 'b'.repeat(64)
const digestB = 'c'.repeat(64)
const aggregate = 'd'.repeat(64)
const criticalSourceFiles = {
  'scripts/validate-vercel-env.mjs': '1'.repeat(64),
  'scripts/vercel-build-policy.mjs': '2'.repeat(64),
  'scripts/write-runtime-manifest.mjs': '3'.repeat(64),
  'src/screens/SendScreen.tsx': '4'.repeat(64),
  'src/services/canonicalIdentity.ts': '5'.repeat(64),
  'src/services/walletExecutionRevalidation.ts': '6'.repeat(64),
  'src/services/walletSendExecution.ts': '7'.repeat(64),
  'src/services/walletSendExecutionReadiness.ts': '8'.repeat(64),
  'src/services/walletSubmissionRecovery.ts': '9'.repeat(64),
}

const candidate = {
  version: 'ctg-wallet-runtime-v1',
  gitCommitSha: sha,
  gitBranch: 'master',
  vercelEnvironment: 'production',
  ctgOneOrigin: 'https://ctgone.com',
  capabilityGates: {
    privyJwtAuth: true,
    canonicalIdentityLink: true,
    canaryBuild: true,
    broadcast: false,
  },
  attestation: {
    version: 'ctg-wallet-runtime-attestation-v1',
    exactGitShaRequired: true,
    executionProfile: 'production-non-broadcast',
    realMoneyCapable: false,
    criticalSourceFiles,
    criticalSourceAggregateSha256: aggregate,
    digestSha256: digestA,
  },
}

const promotion = {
  ...candidate,
  capabilityGates: {
    ...candidate.capabilityGates,
    broadcast: true,
  },
  attestation: {
    ...candidate.attestation,
    executionProfile: 'production-broadcast-enabled',
    realMoneyCapable: true,
    digestSha256: digestB,
  },
}

const result = assertPromotionClientFreeze(candidate, promotion)
assert.deepEqual(result, {
  version: 'ctg-wallet-promotion-client-freeze-v1',
  verified: true,
  exactGitSha: sha,
  criticalSourceAggregateSha256: aggregate,
  candidateExecutionProfile: 'production-non-broadcast',
  promotionExecutionProfile: 'production-broadcast-enabled',
  candidateBroadcast: false,
  promotionBroadcast: true,
  onlyReviewedBroadcastCapabilityTransition: true,
})

const mustFail = (mutator, message) => {
  const tampered = structuredClone(promotion)
  mutator(tampered)
  assert.throws(() => assertPromotionClientFreeze(candidate, tampered), message)
}

mustFail((value) => { value.gitCommitSha = 'f'.repeat(40) }, /exact candidate Git SHA/)
mustFail((value) => { value.ctgOneOrigin = 'https://example.invalid' }, /origin changed/)
mustFail((value) => { value.capabilityGates.canonicalIdentityLink = false }, /Canonical identity gate drifted/)
mustFail((value) => { value.attestation.criticalSourceAggregateSha256 = 'e'.repeat(64) }, /aggregate drifted/)
mustFail((value) => { value.attestation.criticalSourceFiles['src/screens/SendScreen.tsx'] = 'f'.repeat(64) }, /source inventory drifted/)
mustFail((value) => { value.capabilityGates.broadcast = false }, /reviewed broadcast capability transition/)
mustFail((value) => { value.attestation.realMoneyCapable = false }, /real-money capability/)
mustFail((value) => { value.attestation.digestSha256 = digestA }, /digest must change/)

console.log('CTG Wallet promotion-time client execution freeze contract: PASS')
