import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

const SHA_RE = /^[0-9a-f]{40}$/i
const SHA256_RE = /^[0-9a-f]{64}$/i
const ALLOWED_ENVIRONMENTS = new Set(['production', 'preview', 'development'])
const CRITICAL_SOURCE_FILES = [
  'scripts/validate-vercel-env.mjs',
  'scripts/vercel-build-policy.mjs',
  'scripts/write-runtime-manifest.mjs',
  'src/screens/SendScreen.tsx',
  'src/services/canonicalIdentity.ts',
  'src/services/walletExecutionRevalidation.ts',
  'src/services/walletSendExecution.ts',
  'src/services/walletSendExecutionReadiness.ts',
  'src/services/walletSubmissionRecovery.ts',
]

const value = (name) => process.env[name]?.trim() ?? ''
const firstValue = (...names) => names.map(value).find(Boolean) ?? ''
const sha256 = (input) => createHash('sha256').update(input).digest('hex')

if (process.env.VERCEL !== '1') {
  console.log('CTG Wallet runtime manifest: SKIP (not running on Vercel)')
  process.exit(0)
}

const gitCommitSha = firstValue('CTG_WALLET_BUILD_SHA', 'VERCEL_GIT_COMMIT_SHA')
const gitBranch = firstValue('CTG_WALLET_BUILD_REF', 'VERCEL_GIT_COMMIT_REF')
const vercelEnvironment = firstValue('CTG_WALLET_BUILD_ENV', 'VERCEL_ENV')
const ctgOneOrigin = value('VITE_CTG_ONE_BASE_URL').replace(/\/$/, '')
const enabled = (name) => value(name) === 'true'
const capabilityGates = {
  privyJwtAuth: enabled('VITE_PRIVY_JWT_AUTH_ENABLED'),
  canonicalIdentityLink: enabled('VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED'),
  canaryBuild: enabled('VITE_CANONICAL_WALLET_CANARY_BUILD'),
  broadcast: enabled('VITE_CANONICAL_WALLET_BROADCAST_ENABLED'),
}

const failures = []
if (!SHA_RE.test(gitCommitSha)) failures.push('Wallet build provenance must include a full 40-character Git SHA.')
if (!gitBranch) failures.push('Wallet build provenance must include a Git branch.')
if (!ALLOWED_ENVIRONMENTS.has(vercelEnvironment)) failures.push('Wallet build provenance must identify a supported deployment environment.')
if (ctgOneOrigin !== 'https://ctgone.com') failures.push('VITE_CTG_ONE_BASE_URL must remain pinned to https://ctgone.com.')
if (vercelEnvironment === 'production' && gitBranch !== 'master') {
  failures.push('Production runtime evidence may only be generated from master.')
}
if (vercelEnvironment === 'preview' && !gitBranch.startsWith('stabilization/')) {
  failures.push('Preview runtime evidence is restricted to controlled stabilization/* branches.')
}
if (vercelEnvironment === 'preview' && capabilityGates.broadcast) {
  failures.push('Preview runtime evidence must never attest a broadcast-enabled build.')
}

if (failures.length > 0) {
  console.error('CTG Wallet runtime manifest: FAIL')
  for (const failure of failures) console.error(`- ${failure}`)
  process.exit(1)
}

const criticalSourceFiles = Object.fromEntries(await Promise.all(
  CRITICAL_SOURCE_FILES.map(async (file) => {
    const contents = await readFile(resolve(file))
    return [file, sha256(contents)]
  }),
))

for (const [file, digest] of Object.entries(criticalSourceFiles)) {
  if (!SHA256_RE.test(digest)) failures.push(`Invalid SHA-256 digest generated for ${file}.`)
}

if (failures.length > 0) {
  console.error('CTG Wallet runtime manifest: FAIL')
  for (const failure of failures) console.error(`- ${failure}`)
  process.exit(1)
}

const criticalSourceAggregateSha256 = sha256(
  CRITICAL_SOURCE_FILES.map((file) => `${file}:${criticalSourceFiles[file]}\n`).join(''),
)
const executionProfile = vercelEnvironment === 'preview'
  ? 'stabilization-preview-non-broadcast'
  : capabilityGates.broadcast
    ? 'production-broadcast-enabled'
    : 'production-non-broadcast'
const realMoneyCapable = capabilityGates.canaryBuild && capabilityGates.broadcast

const attestationPayload = {
  gitCommitSha: gitCommitSha.toLowerCase(),
  gitBranch,
  vercelEnvironment,
  ctgOneOrigin,
  capabilityGates,
  executionProfile,
  realMoneyCapable,
  criticalSourceFiles,
  criticalSourceAggregateSha256,
}

const manifest = {
  version: 'ctg-wallet-runtime-v1',
  gitCommitSha: gitCommitSha.toLowerCase(),
  gitBranch,
  vercelEnvironment,
  ctgOneOrigin,
  capabilityGates,
  attestation: {
    version: 'ctg-wallet-runtime-attestation-v1',
    exactGitShaRequired: true,
    algorithm: 'sha256',
    executionProfile,
    realMoneyCapable,
    criticalSourceFiles,
    criticalSourceAggregateSha256,
    digestSha256: sha256(JSON.stringify(attestationPayload)),
  },
}

const outputPath = process.env.WALLET_RUNTIME_MANIFEST_PATH?.trim() || resolve('public/wallet-runtime.json')
await mkdir(dirname(outputPath), { recursive: true })
await writeFile(outputPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')

console.log(
  `CTG Wallet runtime manifest: PASS (${manifest.gitCommitSha.slice(0, 12)} / ${manifest.vercelEnvironment} / ${manifest.attestation.digestSha256.slice(0, 12)})`,
)
