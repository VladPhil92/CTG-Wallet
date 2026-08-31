import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

const SHA_RE = /^[0-9a-f]{40}$/i
const ALLOWED_ENVIRONMENTS = new Set(['production', 'preview', 'development'])
const value = (name) => process.env[name]?.trim() ?? ''
const firstValue = (...names) => names.map(value).find(Boolean) ?? ''

if (process.env.VERCEL !== '1') {
  console.log('CTG Wallet runtime manifest: SKIP (not running on Vercel)')
  process.exit(0)
}

const gitCommitSha = firstValue('CTG_WALLET_BUILD_SHA', 'VERCEL_GIT_COMMIT_SHA')
const gitBranch = firstValue('CTG_WALLET_BUILD_REF', 'VERCEL_GIT_COMMIT_REF')
const vercelEnvironment = firstValue('CTG_WALLET_BUILD_ENV', 'VERCEL_ENV')
const ctgOneOrigin = value('VITE_CTG_ONE_BASE_URL').replace(/\/$/, '')

const failures = []
if (!SHA_RE.test(gitCommitSha)) failures.push('Wallet build provenance must include a full 40-character Git SHA.')
if (!gitBranch) failures.push('Wallet build provenance must include a Git branch.')
if (!ALLOWED_ENVIRONMENTS.has(vercelEnvironment)) failures.push('Wallet build provenance must identify a supported deployment environment.')
if (ctgOneOrigin !== 'https://ctgone.com') failures.push('VITE_CTG_ONE_BASE_URL must remain pinned to https://ctgone.com.')

if (failures.length > 0) {
  console.error('CTG Wallet runtime manifest: FAIL')
  for (const failure of failures) console.error(`- ${failure}`)
  process.exit(1)
}

const enabled = (name) => value(name) === 'true'
const manifest = {
  version: 'ctg-wallet-runtime-v1',
  gitCommitSha: gitCommitSha.toLowerCase(),
  gitBranch,
  vercelEnvironment,
  ctgOneOrigin,
  capabilityGates: {
    privyJwtAuth: enabled('VITE_PRIVY_JWT_AUTH_ENABLED'),
    canonicalIdentityLink: enabled('VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED'),
    canaryBuild: enabled('VITE_CANONICAL_WALLET_CANARY_BUILD'),
    broadcast: enabled('VITE_CANONICAL_WALLET_BROADCAST_ENABLED'),
  },
}

const outputPath = process.env.WALLET_RUNTIME_MANIFEST_PATH?.trim() || resolve('public/wallet-runtime.json')
await mkdir(dirname(outputPath), { recursive: true })
await writeFile(outputPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')

console.log(`CTG Wallet runtime manifest: PASS (${manifest.gitCommitSha.slice(0, 12)} / ${manifest.vercelEnvironment})`)
