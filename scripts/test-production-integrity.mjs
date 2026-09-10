import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'

const root = new URL('../', import.meta.url)
const packageRaw = await readFile(new URL('package.json', root), 'utf8')
const pkg = JSON.parse(packageRaw)
const lock = JSON.parse(await readFile(new URL('package-lock.json', root), 'utf8'))
const envExample = await readFile(new URL('.env.example', root), 'utf8')
const walletStore = await readFile(new URL('src/store/walletStore.ts', root), 'utf8')
const swapService = await readFile(new URL('src/services/swapService.ts', root), 'utf8')
const offRampService = await readFile(new URL('src/services/offRampService.ts', root), 'utf8')

function extractObjectSection(raw, key) {
  const marker = `"${key}": {`
  const markerIndex = raw.indexOf(marker)
  assert.notEqual(markerIndex, -1, `${key} must exist in package.json`)
  const start = raw.indexOf('{', markerIndex)
  let depth = 0
  let inString = false
  let escaping = false

  for (let index = start; index < raw.length; index += 1) {
    const char = raw[index]
    if (inString) {
      if (escaping) escaping = false
      else if (char === '\\') escaping = true
      else if (char === '"') inString = false
      continue
    }
    if (char === '"') {
      inString = true
      continue
    }
    if (char === '{') depth += 1
    if (char === '}') {
      depth -= 1
      if (depth === 0) return raw.slice(start + 1, index)
    }
  }
  throw new Error(`Could not parse ${key} object section`)
}

function assertNoDuplicateKeys(sectionName) {
  const section = extractObjectSection(packageRaw, sectionName)
  const keys = [...section.matchAll(/^\s*"([^"]+)"\s*:/gm)].map(match => match[1])
  const duplicates = keys.filter((key, index) => keys.indexOf(key) !== index)
  assert.deepEqual([...new Set(duplicates)], [], `${sectionName} must not contain duplicate JSON keys`)
}

assertNoDuplicateKeys('dependencies')
assertNoDuplicateKeys('devDependencies')

assert.deepEqual(
  pkg.dependencies,
  lock.packages?.['']?.dependencies,
  'package.json dependencies must exactly match the root package-lock authority',
)
assert.deepEqual(
  pkg.devDependencies,
  lock.packages?.['']?.devDependencies,
  'package.json devDependencies must exactly match the root package-lock authority',
)

const forbiddenClientEnvNames = [
  'VITE_ZEROEX_API_KEY',
  'VITE_TRANSAK_API_KEY',
  'VITE_COINGECKO_API_KEY',
]
for (const name of forbiddenClientEnvNames) {
  assert.ok(!envExample.includes(name), `${name} must not be advertised as browser configuration`)
}

async function collectTextFiles(relativeDir, extensions = ['.ts', '.tsx', '.js', '.mjs']) {
  const absolute = new URL(`${relativeDir}/`, root)
  const entries = await readdir(absolute, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const rel = join(relativeDir, entry.name)
    if (entry.isDirectory()) files.push(...await collectTextFiles(rel, extensions))
    else if (extensions.includes(extname(entry.name))) files.push(rel)
  }
  return files
}

const sourceFiles = await collectTextFiles('src')
const forbiddenEnvUsages = []
for (const relativePath of sourceFiles) {
  const content = await readFile(new URL(relativePath, root), 'utf8')
  const matches = content.match(/\bVITE_[A-Z0-9_]*(?:SECRET|PRIVATE_KEY|SERVICE_ROLE|API_KEY)\b/g) ?? []
  if (matches.length > 0) forbiddenEnvUsages.push({ relativePath, matches: [...new Set(matches)] })
}
assert.deepEqual(
  forbiddenEnvUsages,
  [],
  'Browser/mobile source must not reference secret-like VITE_* configuration',
)

const partializeIndex = walletStore.indexOf('partialize:')
assert.ok(partializeIndex >= 0, 'Wallet store must define an explicit persistence boundary')
const persistenceBoundary = walletStore.slice(partializeIndex, walletStore.indexOf('}', partializeIndex) + 1)
for (const financialField of ['balances', 'transactions', 'bankAccounts', 'btcAddress', 'user', 'isInitialized']) {
  assert.ok(
    !persistenceBoundary.includes(financialField),
    `${financialField} must not be persisted as local Wallet authority`,
  )
}
assert.ok(walletStore.includes('merge: (persistedState, currentState)'), 'Legacy persisted state must be sanitized on hydration')
assert.ok(!walletStore.includes('rate: 4180'), 'Wallet state must not carry a fabricated COP exchange-rate fallback')

assert.ok(swapService.includes('VITE_CTG_ONE_BASE_URL'), 'Swap quote discovery must use the canonical CTG One server boundary')
assert.ok(!swapService.includes('VITE_ZEROEX_API_KEY'), 'Swap provider API keys must never be read by the client')
assert.ok(!swapService.includes('polygon.api.0x.org'), 'The client must not call the 0x provider directly')
assert.ok(swapService.includes('LEGACY_SWAP_EXECUTION_DISABLED_PENDING_CANONICAL_INTENT'), 'Swap execution must remain fail-closed')

assert.ok(!offRampService.includes('MOCK_BANKS'), 'Off-ramp compatibility code must not fabricate bank accounts')
assert.ok(!offRampService.includes('VITE_API_KEY'), 'Off-ramp compatibility code must not read a browser API secret')
assert.ok(!offRampService.includes('VITE_TRANSAK_API_KEY'), 'Off-ramp provider credentials must remain server-side')
assert.ok(offRampService.includes('LEGACY_OFFRAMP_QUOTE_DISABLED_PENDING_CANONICAL_INTENT'), 'Client-generated off-ramp quotes must remain disabled')
assert.ok(offRampService.includes('CANONICAL_BANK_ACCOUNT_MUTATION_UNAVAILABLE'), 'Bank-account mutation must fail closed without a canonical server boundary')

const workflowFiles = await collectTextFiles('.github/workflows', ['.yml', '.yaml'])
assert.ok(workflowFiles.length > 0, 'Production integrity must inspect repository workflows')
for (const relativePath of workflowFiles) {
  const content = await readFile(new URL(relativePath, root), 'utf8')
  assert.ok(!/^\s*run:\s*npm install(?:\s|$)/gm.test(content), `${relativePath} must use npm ci instead of npm install`)
}

assert.match(envExample, /^VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false$/m, 'General client broadcast must remain disabled by default')

console.log('CTG Wallet production-integrity dependency, persistence, secret-boundary and fail-closed policy: PASS')
