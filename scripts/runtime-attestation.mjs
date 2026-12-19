import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

export const CRITICAL_SOURCE_FILES = Object.freeze([
  'scripts/validate-vercel-env.mjs',
  'scripts/vercel-build-policy.mjs',
  'scripts/write-runtime-manifest.mjs',
  'src/screens/SendScreen.tsx',
  'src/services/canonicalIdentity.ts',
  'src/services/walletExecutionRevalidation.ts',
  'src/services/walletSendExecution.ts',
  'src/services/walletSendExecutionReadiness.ts',
  'src/services/walletSubmissionRecovery.ts',
])

const SHA256 = /^[0-9a-f]{64}$/
const hash = (value) => createHash('sha256').update(value).digest('hex')

// Compare the reported inventory with the reviewed checkout as well as checking
// internal consistency. A digest supplied by the deployment alone is not proof.
export async function validateProductionAttestation(manifest, root = process.cwd()) {
  const attestation = manifest?.attestation
  if (!attestation || attestation.version !== 'ctg-wallet-runtime-attestation-v1' ||
      attestation.algorithm !== 'sha256' || attestation.exactGitShaRequired !== true) {
    return 'runtime attestation contract is missing or invalid'
  }
  if (attestation.executionProfile !== 'production-non-broadcast' || attestation.realMoneyCapable !== false) {
    return 'runtime attestation must certify non-broadcast production'
  }
  const inventory = attestation.criticalSourceFiles
  if (!inventory || typeof inventory !== 'object' || Array.isArray(inventory) ||
      JSON.stringify(Object.keys(inventory)) !== JSON.stringify(CRITICAL_SOURCE_FILES)) {
    return 'runtime attestation source inventory mismatch'
  }
  for (const file of CRITICAL_SOURCE_FILES) {
    if (typeof inventory[file] !== 'string' || !SHA256.test(inventory[file])) {
      return 'runtime attestation source digest is invalid'
    }
    let expected
    try {
      expected = hash(await readFile(resolve(root, file)))
    } catch {
      return 'reviewed checkout source inventory is unavailable'
    }
    if (inventory[file] !== expected) return 'runtime attestation differs from reviewed source'
  }
  const aggregate = hash(CRITICAL_SOURCE_FILES.map((file) => `${file}:${inventory[file]}\n`).join(''))
  if (attestation.criticalSourceAggregateSha256 !== aggregate) return 'runtime source aggregate mismatch'
  const digest = hash(JSON.stringify({
    gitCommitSha: manifest.gitCommitSha,
    gitBranch: manifest.gitBranch,
    vercelEnvironment: manifest.vercelEnvironment,
    ctgOneOrigin: manifest.ctgOneOrigin,
    capabilityGates: manifest.capabilityGates,
    executionProfile: attestation.executionProfile,
    realMoneyCapable: attestation.realMoneyCapable,
    criticalSourceFiles: inventory,
    criticalSourceAggregateSha256: aggregate,
  }))
  if (attestation.digestSha256 !== digest) return 'runtime attestation digest mismatch'
  return null
}
