import { execFileSync } from 'node:child_process'
import { validateProductionAttestation } from './runtime-attestation.mjs'

const SHA_RE = /^[0-9a-f]{40}$/i
const DEFAULT_RUNTIME_URL = 'https://ctg-one-wallet.vercel.app/wallet-runtime.json'
const DEFAULT_ATTEMPTS = 20
const DEFAULT_INTERVAL_MS = 15000
const REQUEST_TIMEOUT_MS = 10000

const runtimeUrl = process.env.WALLET_RUNTIME_URL?.trim() || DEFAULT_RUNTIME_URL
const expectedSha = (process.env.EXPECTED_WALLET_SHA || process.env.GITHUB_SHA || '').trim().toLowerCase()
const attempts = Math.max(1, Number.parseInt(process.env.PARITY_ATTEMPTS || String(DEFAULT_ATTEMPTS), 10) || DEFAULT_ATTEMPTS)
const intervalMs = Math.max(1000, Number.parseInt(process.env.PARITY_INTERVAL_MS || String(DEFAULT_INTERVAL_MS), 10) || DEFAULT_INTERVAL_MS)

if (!SHA_RE.test(expectedSha)) {
  console.error('Wallet production parity: EXPECTED_WALLET_SHA/GITHUB_SHA must be a full 40-character SHA.')
  process.exit(1)
}

let checkoutSha
try {
  checkoutSha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim().toLowerCase()
} catch {
  console.error('Wallet production parity: reviewed Git checkout is unavailable.')
  process.exit(1)
}
if (checkoutSha !== expectedSha) {
  console.error('Wallet production parity: checkout does not match the expected revision.')
  process.exit(1)
}

async function validateManifest(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 'runtime manifest must be a JSON object'
  if (value.version !== 'ctg-wallet-runtime-v1') return 'runtime manifest version mismatch'
  if (!SHA_RE.test(String(value.gitCommitSha || ''))) return 'runtime manifest gitCommitSha is invalid'
  if (value.gitBranch !== 'master') return 'runtime manifest must come from master'
  if (value.vercelEnvironment !== 'production') return 'runtime manifest must identify production'
  if (value.ctgOneOrigin !== 'https://ctgone.com') return 'runtime manifest CTG One origin mismatch'

  const gates = value.capabilityGates
  if (!gates || typeof gates !== 'object' || Array.isArray(gates)) return 'runtime manifest capabilityGates is invalid'
  const expectedGates = {
    privyJwtAuth: true,
    canonicalIdentityLink: true,
    canaryBuild: true,
    broadcast: false,
  }
  for (const [key, expected] of Object.entries(expectedGates)) {
    if (gates[key] !== expected) return `production gate ${key} must be ${expected}`
  }
  return validateProductionAttestation(value)
}

let lastProblem = 'production manifest was not checked'
for (let attempt = 1; attempt <= attempts; attempt += 1) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const response = await fetch(runtimeUrl, {
      headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
      cache: 'no-store',
      signal: controller.signal,
    })
    if (!response.ok) {
      lastProblem = `HTTP ${response.status}`
    } else {
      const manifest = await response.json()
      const validationError = await validateManifest(manifest)
      if (validationError) {
        lastProblem = validationError
      } else if (manifest.gitCommitSha.toLowerCase() !== expectedSha) {
        lastProblem = `production serves ${manifest.gitCommitSha}, expected ${expectedSha}`
      } else {
        console.log(`Wallet non-broadcast canary readiness parity: PASS (${expectedSha.slice(0, 12)} is live at ${runtimeUrl})`)
        process.exit(0)
      }
    }
  } catch (error) {
    lastProblem = error instanceof Error ? error.message : String(error)
  } finally {
    clearTimeout(timeout)
  }

  if (attempt < attempts) {
    console.log(`Wallet non-broadcast canary readiness parity: attempt ${attempt}/${attempts} not ready (${lastProblem}); retrying.`)
    await new Promise((resolve) => setTimeout(resolve, intervalMs))
  }
}

console.error(`Wallet non-broadcast canary readiness parity: FAIL (${lastProblem})`)
process.exit(1)
