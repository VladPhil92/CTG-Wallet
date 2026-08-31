import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const writerPath = fileURLToPath(new URL('./write-runtime-manifest.mjs', import.meta.url))
const tempDir = await mkdtemp(join(tmpdir(), 'ctg-wallet-runtime-'))
const outputPath = join(tempDir, 'wallet-runtime.json')
const sha = 'a'.repeat(40)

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

  const generated = spawnSync(process.execPath, [writerPath], { env, encoding: 'utf8' })
  assert.equal(generated.status, 0, generated.stderr || generated.stdout)

  const manifest = JSON.parse(await readFile(outputPath, 'utf8'))
  assert.deepEqual(manifest, {
    version: 'ctg-wallet-runtime-v1',
    gitCommitSha: sha,
    gitBranch: 'master',
    vercelEnvironment: 'production',
    ctgOneOrigin: 'https://ctgone.com',
    capabilityGates: {
      privyJwtAuth: true,
      canonicalIdentityLink: true,
      canaryBuild: false,
      broadcast: false,
    },
  })

  const explicitCiEnv = {
    ...env,
    VERCEL_GIT_COMMIT_SHA: '',
    VERCEL_GIT_COMMIT_REF: '',
    VERCEL_ENV: '',
    CTG_WALLET_BUILD_SHA: sha,
    CTG_WALLET_BUILD_REF: 'master',
    CTG_WALLET_BUILD_ENV: 'production',
  }
  const explicitCi = spawnSync(process.execPath, [writerPath], { env: explicitCiEnv, encoding: 'utf8' })
  assert.equal(explicitCi.status, 0, explicitCi.stderr || explicitCi.stdout)
  const explicitCiManifest = JSON.parse(await readFile(outputPath, 'utf8'))
  assert.equal(explicitCiManifest.gitCommitSha, sha)
  assert.equal(explicitCiManifest.gitBranch, 'master')
  assert.equal(explicitCiManifest.vercelEnvironment, 'production')

  const serialized = JSON.stringify(manifest).toLowerCase()
  for (const forbidden of ['service_role', 'sb_secret_', 'private_key', 'privy_app_secret', 'authorization']) {
    assert.ok(!serialized.includes(forbidden), `runtime evidence must not expose ${forbidden}`)
  }

  const invalidSha = spawnSync(process.execPath, [writerPath], {
    env: { ...env, VERCEL_GIT_COMMIT_SHA: 'not-a-sha' },
    encoding: 'utf8',
  })
  assert.notEqual(invalidSha.status, 0, 'runtime manifest generation must fail closed on invalid deployment identity')

  const [packageText, vercelText] = await Promise.all([
    readFile(new URL('../package.json', import.meta.url), 'utf8'),
    readFile(new URL('../vercel.json', import.meta.url), 'utf8'),
  ])
  const packageJson = JSON.parse(packageText)
  const vercel = JSON.parse(vercelText)

  assert.ok(
    packageJson.scripts?.['build:vercel']?.includes('write-runtime-manifest.mjs'),
    'Vercel builds must publish runtime evidence before the Vite build.',
  )

  const runtimeHeader = vercel.headers?.find((entry) => entry.source === '/wallet-runtime.json')
  assert.ok(runtimeHeader, 'wallet-runtime.json must have an explicit cache policy')
  const cacheControl = runtimeHeader.headers?.find((header) => header.key.toLowerCase() === 'cache-control')?.value || ''
  assert.ok(cacheControl.includes('no-store'), 'wallet runtime evidence must never be served from a stale cache')

  console.log('CTG Wallet controlled identity runtime manifest contract: PASS')
} finally {
  await rm(tempDir, { recursive: true, force: true })
}
