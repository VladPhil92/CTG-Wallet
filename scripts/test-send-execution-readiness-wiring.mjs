import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8')

const send = read('src/screens/SendScreen.tsx')
const readiness = read('src/services/walletSendExecutionReadiness.ts')
const packageJson = JSON.parse(read('package.json'))

function requirePattern(source, pattern, message) {
  if (!pattern.test(source)) throw new Error(message)
}

function forbidPattern(source, pattern, message) {
  if (pattern.test(source)) throw new Error(message)
}

function requireOrderedIndexes(entries) {
  let previous = -1
  for (const [label, index] of entries) {
    if (index < 0) throw new Error(`Missing execution boundary: ${label}`)
    if (index <= previous) throw new Error(`Execution boundary out of order: ${label}`)
    previous = index
  }
}

requirePattern(
  readiness,
  /assertCanonicalWalletSendExecutionReady/,
  'Final send execution readiness assertion must remain available',
)
requirePattern(
  send,
  /assertCanonicalWalletSendExecutionReady/,
  'SendScreen must consume the final execution readiness assertion',
)
requirePattern(
  send,
  /wallets\.filter\(wallet => wallet\.walletClientType === 'privy'\)/,
  'SendScreen must enumerate all Privy embedded wallets before preparation or execution',
)
requirePattern(
  send,
  /PRIVY_EMBEDDED_WALLET_AMBIGUOUS/,
  'SendScreen must fail closed when more than one Privy embedded wallet is active',
)
requirePattern(
  send,
  /embeddedWalletAddresses: embeddedWallets\.map\(wallet => wallet\.address\)/,
  'SendScreen must preserve the complete embedded-wallet address set for readiness certification',
)
requirePattern(
  send,
  /preflight,\s*embeddedWalletAddresses,\s*\)/,
  'Final send readiness must receive the complete embedded-wallet address set',
)
forbidPattern(
  send,
  /wallets\.find\(wallet => wallet\.walletClientType === 'privy'\)/,
  'SendScreen must never silently select the first Privy embedded wallet',
)

const walletContextCalls = send.match(/getPrivyEmbeddedWalletContext\(\)/g) ?? []
if (walletContextCalls.length < 2) {
  throw new Error('Unique embedded-wallet resolution must protect both preparation and broadcast paths')
}

const revalidationIndex = send.indexOf('const executionAuthorization = await revalidateCanonicalWalletExecution(')
const finalOverviewIndex = send.indexOf('const finalOverviewResult = await overview.refetch()', revalidationIndex)
const readinessIndex = send.indexOf('assertCanonicalWalletSendExecutionReady(', finalOverviewIndex)
const providerIndex = send.indexOf('const ethereumProvider = await embeddedWallet.getEthereumProvider()', readinessIndex)
const broadcastIndex = send.indexOf('const txHash = await broadcastCanonicalWalletSend(', providerIndex)

requireOrderedIndexes([
  ['server execution revalidation', revalidationIndex],
  ['post-revalidation canonical overview refresh', finalOverviewIndex],
  ['final client execution readiness assertion', readinessIndex],
  ['Privy provider access', providerIndex],
  ['broadcast', broadcastIndex],
])

const buildVercel = packageJson.scripts?.['build:vercel'] ?? ''
const platform = packageJson.scripts?.['test:platform'] ?? ''
if (!buildVercel.includes('test-send-execution-readiness-wiring.mjs')) {
  throw new Error('build:vercel must enforce final send execution readiness wiring')
}
if (!platform.includes('test-send-execution-readiness-wiring.mjs')) {
  throw new Error('test:platform must enforce final send execution readiness wiring')
}

console.log('Final send execution readiness + unique Privy wallet wiring gate passed')
