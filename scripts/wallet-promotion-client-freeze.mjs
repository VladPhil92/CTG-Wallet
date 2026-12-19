import assert from 'node:assert/strict'

const SHA_RE = /^[0-9a-f]{40}$/i
const SHA256_RE = /^[0-9a-f]{64}$/i

const stable = (value) => JSON.stringify(value)

export const assertPromotionClientFreeze = (candidate, promotion) => {
  assert.equal(candidate?.version, 'ctg-wallet-runtime-v1', 'Candidate runtime manifest version mismatch.')
  assert.equal(promotion?.version, candidate.version, 'Promotion runtime manifest version changed.')

  assert.match(candidate?.gitCommitSha ?? '', SHA_RE, 'Candidate must carry an exact Git SHA.')
  assert.equal(promotion?.gitCommitSha, candidate.gitCommitSha, 'Promotion must use the exact candidate Git SHA.')
  assert.equal(candidate?.gitBranch, 'master', 'Candidate must be bound to master.')
  assert.equal(promotion?.gitBranch, 'master', 'Promotion must remain bound to master.')
  assert.equal(candidate?.vercelEnvironment, 'production', 'Candidate environment must be production.')
  assert.equal(promotion?.vercelEnvironment, 'production', 'Promotion environment must be production.')
  assert.equal(candidate?.ctgOneOrigin, 'https://ctgone.com', 'Candidate CTG One origin mismatch.')
  assert.equal(promotion?.ctgOneOrigin, candidate.ctgOneOrigin, 'Promotion CTG One origin changed.')

  assert.equal(candidate?.attestation?.version, 'ctg-wallet-runtime-attestation-v1', 'Candidate attestation version mismatch.')
  assert.equal(promotion?.attestation?.version, candidate.attestation.version, 'Promotion attestation version changed.')
  assert.equal(candidate?.attestation?.exactGitShaRequired, true, 'Candidate must require exact Git SHA.')
  assert.equal(promotion?.attestation?.exactGitShaRequired, true, 'Promotion must require exact Git SHA.')

  assert.equal(candidate?.capabilityGates?.privyJwtAuth, true, 'Candidate Privy JWT gate must be enabled.')
  assert.equal(promotion?.capabilityGates?.privyJwtAuth, candidate.capabilityGates.privyJwtAuth, 'Privy JWT gate drifted.')
  assert.equal(candidate?.capabilityGates?.canonicalIdentityLink, true, 'Candidate canonical identity gate must be enabled.')
  assert.equal(promotion?.capabilityGates?.canonicalIdentityLink, candidate.capabilityGates.canonicalIdentityLink, 'Canonical identity gate drifted.')
  assert.equal(candidate?.capabilityGates?.canaryBuild, true, 'Candidate canary build gate must be enabled.')
  assert.equal(promotion?.capabilityGates?.canaryBuild, candidate.capabilityGates.canaryBuild, 'Canary build gate drifted.')

  assert.equal(candidate?.capabilityGates?.broadcast, false, 'Candidate must remain non-broadcast.')
  assert.equal(promotion?.capabilityGates?.broadcast, true, 'Promotion contract must represent the reviewed broadcast capability transition.')
  assert.equal(candidate?.attestation?.executionProfile, 'production-non-broadcast', 'Candidate execution profile mismatch.')
  assert.equal(promotion?.attestation?.executionProfile, 'production-broadcast-enabled', 'Promotion execution profile mismatch.')
  assert.equal(candidate?.attestation?.realMoneyCapable, false, 'Candidate must not be real-money capable.')
  assert.equal(promotion?.attestation?.realMoneyCapable, true, 'Promotion contract must represent real-money capability.')

  assert.match(candidate?.attestation?.criticalSourceAggregateSha256 ?? '', SHA256_RE, 'Candidate critical source aggregate invalid.')
  assert.match(promotion?.attestation?.criticalSourceAggregateSha256 ?? '', SHA256_RE, 'Promotion critical source aggregate invalid.')
  assert.equal(
    promotion.attestation.criticalSourceAggregateSha256,
    candidate.attestation.criticalSourceAggregateSha256,
    'Critical execution source aggregate drifted after candidate certification.',
  )
  assert.equal(
    stable(promotion?.attestation?.criticalSourceFiles),
    stable(candidate?.attestation?.criticalSourceFiles),
    'Critical execution source inventory drifted after candidate certification.',
  )

  assert.match(candidate?.attestation?.digestSha256 ?? '', SHA256_RE, 'Candidate attestation digest invalid.')
  assert.match(promotion?.attestation?.digestSha256 ?? '', SHA256_RE, 'Promotion attestation digest invalid.')
  assert.notEqual(
    promotion.attestation.digestSha256,
    candidate.attestation.digestSha256,
    'Promotion attestation digest must change when the reviewed capability profile changes.',
  )

  return {
    version: 'ctg-wallet-promotion-client-freeze-v1',
    verified: true,
    exactGitSha: candidate.gitCommitSha,
    criticalSourceAggregateSha256: candidate.attestation.criticalSourceAggregateSha256,
    candidateExecutionProfile: candidate.attestation.executionProfile,
    promotionExecutionProfile: promotion.attestation.executionProfile,
    candidateBroadcast: false,
    promotionBroadcast: true,
    onlyReviewedBroadcastCapabilityTransition: true,
  }
}
