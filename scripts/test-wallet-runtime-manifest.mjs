import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const writerPath = fileURLToPath(new URL('./write-runtime-manifest.mjs', import.meta.url))
const tempDir = await mkdtemp(join(tmpdir(), 'ctg-wallet-runtime-'))
const outputPath = join(tempDir, 'wallet-runtime.json')
const sha = 'a'.repeat(40)
const SHA256_RE = /^[0-9a-f]{64}$/i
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

const runWriter = (env) => spawnSync(process.execPath, [writerPath], { env, encoding: 'utf8' })
const sha256 = (input) => createHash('sha256').update(input).digest('hex')

const verifyAttestationDigest = (manifest) => {
  const expectedAggregate = sha256(
    CRITICAL_SOURCE_FILES.map((file) => `${file}:${manifest.attestation.criticalSourceFiles[file]}\n`).join(''),
  )
  assert.equal(
    manifest.attestation.criticalSourceAggregateSha256,
    expectedAggregate,
    'aggregate digest must be derived from the ordered critical source inventory',
  )

  const expectedDigest = sha256(JSON.stringify({
    gitCommitSha: manifest.gitCommitSha,
    gitBranch: manifest.gitBranch,
    vercelEnvironment: manifest.vercelEnvironment,
    ctgOneOrigin: manifest.ctgOneOrigin,
    capabilityGates: manifest.capabilityGates,
    executionProfile: manifest.attestation.executionProfile,
    realMoneyCapable: manifest.attestation.realMoneyCapable,
    criticalSourceFiles: manifest.attestation.criticalSourceFiles,
    criticalSourceAggregateSha256: manifest.attestation.criticalSourceAggregateSha256,
  }))
  assert.equal(
    manifest.attestation.digestSha256,
    expectedDigest,
    'runtime attestation digest must bind provenance, capability gates and critical source inventory',
  )
}

try {
  const env = {
    ...process.env,
    VERCEL: '1',
    VERCEL_GIT_COMMIT_SHA: sha,
    VERCEL_GIT_COMMIT_REF: 'master',
    VERCEL_ENV: 'production',
    VITE_CTG_ONE_BASE_URL: 'https://ctgone.com',
    VITE_PRIVY_JWT_AUTH_ENABLED: 'true',
    VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED: 'true',
    VITE_CANONICAL_WALLET_CANARY_BUILD: 'false',
    VITE_CANONICAL_WALLET_BROADCAST_ENABLED: 'false',
    WALLET_RUNTIME_MANIFEST_PATH: outputPath,
  }

  const generated = runWriter(env)
  assert.equal(generated.status, 0, generated.stderr || generated.stdout)

  const manifest = JSON.parse(await readFile(outputPath, 'utf8'))
  assert.equal(manifest.version, 'ctg-wallet-runtime-v1')
  assert.equal(manifest.gitCommitSha, sha)
  assert.equal(manifest.gitBranch, 'master')
  assert.equal(manifest.vercelEnvironment, 'production')
  assert.equal(manifest.ctgOneOrigin, 'https://ctgone.com')
  assert.deepEqual(manifest.capabilityGates, {
    privyJwtAuth: true,
    canonicalIdentityLink: true,
    canaryBuild: false,
    broadcast: false,
  })
  assert.equal(manifest.attestation?.version, 'ctg-wallet-runtime-attestation-v1')
  assert.equal(manifest.attestation?.exactGitShaRequired, true)
  assert.equal(manifest.attestation?.algorithm, 'sha256')
  assert.equal(manifest.attestation?.executionProfile, 'production-non-broadcast')
  assert.equal(manifest.attestation?.realMoneyCapable, false)
  assert.match(manifest.attestation?.criticalSourceAggregateSha256 ?? '', SHA256_RE)
  assert.match(manifest.attestation?.digestSha256 ?? '', SHA256_RE)

  for (const file of CRITICAL_SOURCE_FILES) {
    assert.match(
      manifest.attestation?.criticalSourceFiles?.[file] ?? '',
      SHA256_RE,
      `runtime attestation must bind ${file}`,
    )
  }
  assert.deepEqual(
    Object.keys(manifest.attestation.criticalSourceFiles),
    CRITICAL_SOURCE_FILES,
    'critical execution surface must be explicit, ordered and complete',
  )
  verifyAttestationDigest(manifest)

  const explicitCiEnv = {
    ...env,
    VERCEL_GIT_COMMIT_SHA: '',
    VERCEL_GIT_COMMIT_REF: '',
    VERCEL_ENV: '',
    CTG_WALLET_BUILD_SHA: sha,
    CTG_WALLET_BUILD_REF: 'master',
    CTG_WALLET_BUILD_ENV: 'production',
  }
  const explicitCi = runWriter(explicitCiEnv)
  assert.equal(explicitCi.status, 0, explicitCi.stderr || explicitCi.stdout)
  const explicitCiManifest = JSON.parse(await readFile(outputPath, 'utf8'))
  assert.equal(explicitCiManifest.gitCommitSha, sha)
  assert.equal(explicitCiManifest.gitBranch, 'master')
  assert.equal(explicitCiManifest.vercelEnvironment, 'production')
  verifyAttestationDigest(explicitCiManifest)

  const previewEnv = {
    ...env,
    VERCEL_GIT_COMMIT_REF: 'stabilization/example',
    VERCEL_ENV: 'preview',
    VITE_CANONICAL_WALLET_CANARY_BUILD: 'true',
    VITE_CANONICAL_WALLET_BROADCAST_ENABLED: 'false',
  }
  const preview = runWriter(previewEnv)
  assert.equal(preview.status, 0, preview.stderr || preview.stdout)
  const previewManifest = JSON.parse(await readFile(outputPath, 'utf8'))
  assert.equal(previewManifest.attestation.executionProfile, 'stabilization-preview-non-broadcast')
  assert.equal(previewManifest.attestation.realMoneyCapable, false)
  assert.equal(previewManifest.capabilityGates.canaryBuild, true)
  assert.equal(previewManifest.capabilityGates.broadcast, false)
  verifyAttestationDigest(previewManifest)

  const unsafePreview = runWriter({
    ...previewEnv,
    VITE_CANONICAL_WALLET_BROADCAST_ENABLED: 'true',
  })
  assert.notEqual(unsafePreview.status, 0, 'preview attestation must fail closed when broadcast is enabled')

  const untrustedPreview = runWriter({
    ...previewEnv,
    VERCEL_GIT_COMMIT_REF: 'feature/unreviewed-preview',
  })
  assert.notEqual(untrustedPreview.status, 0, 'preview attestation must reject non-stabilization branches')

  const nonMasterProduction = runWriter({
    ...env,
    VERCEL_GIT_COMMIT_REF: 'stabilization/not-production',
  })
  assert.notEqual(nonMasterProduction.status, 0, 'production attestation must reject non-master source')

  const serialized = JSON.stringify(manifest).toLowerCase()
  for (const forbidden of ['service_role', 'sb_secret_', 'private_key', 'privy_app_secret', 'authorization']) {
    assert.ok(!serialized.includes(forbidden), `runtime evidence must not expose ${forbidden}`)
  }

  const invalidSha = runWriter({ ...env, VERCEL_GIT_COMMIT_SHA: 'not-a-sha' })
  assert.notEqual(invalidSha.status, 0, 'runtime manifest generation must fail closed on invalid deployment identity')

  const [packageText, vercelText] = await Promise.all([
    readFile(new URL('../package.json', import.meta.url), 'utf8'),
    readFile(new URL('../vercel.json', import.meta.url), 'utf8'),
  ])
  const packageJson = JSON.parse(packageText)
  const vercel = JSON.parse(vercelText)
  const vercelBuild = packageJson.scripts?.['build:vercel'] ?? ''

  assert.ok(
    vercelBuild.includes('test-wallet-runtime-manifest.mjs'),
    'Vercel builds must certify runtime attestation generation before publishing it.',
  )
  assert.ok(
    vercelBuild.indexOf('test-wallet-runtime-manifest.mjs') < vercelBuild.indexOf('write-runtime-manifest.mjs'),
    'Vercel runtime attestation test must execute before the final manifest is written.',
  )

  const runtimeHeader = vercel.headers?.find((entry) => entry.source === '/wallet-runtime.json')
  assert.ok(runtimeHeader, 'wallet-runtime.json must have an explicit cache policy')
  const cacheControl = runtimeHeader.headers?.find((header) => header.key.toLowerCase() === 'cache-control')?.value || ''
  assert.ok(cacheControl.includes('no-store'), 'wallet runtime evidence must never be served from a stale cache')

  console.log('CTG Wallet immutable runtime attestation contract: PASS')
} finally {
  await rm(tempDir, { recursive: true, force: true })
}
