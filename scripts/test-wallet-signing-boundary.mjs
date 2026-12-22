import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const srcRoot = path.join(root, 'src')
const executionPath = 'src/services/walletSendExecution.ts'
const sendScreenPath = 'src/screens/SendScreen.tsx'
const swapScreenPath = 'src/screens/SwapScreen.tsx'

async function collectSourceFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...await collectSourceFiles(full))
    else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full)
  }
  return files
}

const sourceFiles = await collectSourceFiles(srcRoot)
const sources = new Map()
for (const file of sourceFiles) {
  const relative = path.relative(root, file).split(path.sep).join('/')
  sources.set(relative, await readFile(file, 'utf8'))
}

const liveSignerPatterns = [
  '.getSigner(',
  '.sendTransaction(',
  '.signTransaction(',
]

const rawSendRpcPatterns = [
  "method: 'eth_sendTransaction'",
  'method: "eth_sendTransaction"',
  "method:'eth_sendTransaction'",
  'method:"eth_sendTransaction"',
  ".send('eth_sendTransaction'",
  '.send("eth_sendTransaction"',
  ".request({ method: 'eth_sendTransaction'",
  '.request({ method: "eth_sendTransaction"',
]

for (const [file, source] of sources) {
  for (const pattern of liveSignerPatterns) {
    if (source.includes(pattern) && file !== executionPath) {
      throw new Error(`Live signer primitive ${pattern} is outside canonical executor: ${file}`)
    }
  }

  for (const pattern of rawSendRpcPatterns) {
    if (source.includes(pattern)) {
      throw new Error(`Raw eth_sendTransaction invocation is forbidden in client source: ${file}`)
    }
  }

  if (source.includes('.getEthereumProvider(') && file !== sendScreenPath) {
    throw new Error(`Privy EIP-1193 provider access is outside reviewed SendScreen handoff: ${file}`)
  }
}

const execution = sources.get(executionPath) ?? ''
for (const fragment of [
  'new BrowserProvider(eip1193Provider)',
  'await provider.getSigner()',
  'await signer.getAddress()',
  'await signer.sendTransaction(transaction)',
  'assertCanonicalWalletAddress(authorizedWallet, canonicalWalletAddress)',
]) {
  assert.ok(execution.includes(fragment), `Canonical executor missing signer invariant: ${fragment}`)
}

const sendScreen = sources.get(sendScreenPath) ?? ''
for (const fragment of [
  "VITE_CANONICAL_WALLET_CANARY_BUILD === 'true'",
  "VITE_CANONICAL_WALLET_BROADCAST_ENABLED === 'true'",
  'const executionAuthorization = await revalidateCanonicalWalletExecution(',
  'embeddedWallet.getEthereumProvider()',
  'broadcastCanonicalWalletSend(',
  'persistPendingWalletSubmissionRecovery(executionAuthorization, txHash)',
  'await registerExistingHash(txHash, executionAuthorization)',
]) {
  assert.ok(sendScreen.includes(fragment), `Reviewed SendScreen handoff missing invariant: ${fragment}`)
}
const revalidationIndex = sendScreen.indexOf('const executionAuthorization = await revalidateCanonicalWalletExecution(')
const providerIndex = sendScreen.indexOf('embeddedWallet.getEthereumProvider()', revalidationIndex)
const broadcastIndex = sendScreen.indexOf('broadcastCanonicalWalletSend(', providerIndex)
assert.ok(revalidationIndex >= 0 && providerIndex > revalidationIndex && broadcastIndex > providerIndex,
  'Server execution revalidation must precede Privy provider access and canonical broadcast.')

const authAdapter = sources.get('src/services/authAdapter.ts') ?? ''
for (const fragment of [
  'LEGACY_WALLET_SIGNER_DISABLED_USE_CANONICAL_SEND',
  'const getEthersProvider = useCallback',
  'const getSigner = useCallback',
  'Promise<BrowserProvider>',
  'Promise<Signer>',
]) {
  assert.ok(authAdapter.includes(fragment), `Legacy auth signer surface must fail closed: ${fragment}`)
}
for (const forbidden of ['.getEthereumProvider(', '.getSigner(', '.sendTransaction(']) {
  assert.ok(!authAdapter.includes(forbidden), `Legacy auth adapter regained live signer transport: ${forbidden}`)
}

const blockchainService = sources.get('src/services/blockchainService.ts') ?? ''
for (const fragment of [
  'LEGACY_BROWSER_PROVIDER_DISABLED_USE_CANONICAL_SEND',
  'LEGACY_SEND_DISABLED_USE_CANONICAL_INTENT',
  'Promise<BrowserProvider>',
]) {
  assert.ok(blockchainService.includes(fragment), `Legacy blockchain signing surface must fail closed: ${fragment}`)
}
for (const forbidden of ['new BrowserProvider(', 'signer.sendTransaction(', 'contract.transfer(', 'contract.approve(']) {
  assert.ok(!blockchainService.includes(forbidden), `Legacy blockchain service regained signing capability: ${forbidden}`)
}

const swapService = sources.get('src/services/swapService.ts') ?? ''
assert.ok(
  swapService.includes('LEGACY_SWAP_EXECUTION_DISABLED_PENDING_CANONICAL_INTENT'),
  'Legacy swap execution must fail closed until a canonical swap intent exists.',
)
for (const forbidden of ['.sendTransaction(', '.approve(', 'new Contract(']) {
  assert.ok(!swapService.includes(forbidden), `Legacy swap service regained signing capability: ${forbidden}`)
}

const swapScreen = sources.get(swapScreenPath) ?? ''
assert.ok(
  swapScreen.includes('value="Quote-only · no ejecución"'),
  'Swap UI must disclose that execution is disabled pending canonical intent migration.',
)
// The only swap action is a permanently disabled button with no handler. Match the whole
// element so an onClick (or any added attribute that could enable it) breaks the contract.
{
  const swapAction = swapScreen.match(/<button\b[^>]*className="ctg-primary"[^>]*>/)
  assert.ok(swapAction, 'Swap must render exactly one primary action element.')
  assert.equal(
    swapScreen.match(/<button\b[^>]*className="ctg-primary"[^>]*>/g)?.length,
    1,
    'Swap must not gain a second primary action.',
  )
  assert.ok(
    /\bdisabled(\s|>|\/)/.test(swapAction[0]) && !/disabled=\{/.test(swapAction[0]) && !/onClick|onSubmit|type="submit"/.test(swapAction[0]),
    'Swap execution must remain permanently disabled, with no handler, until canonical intent migration.',
  )
  assert.ok(
    swapScreen.includes('Intercambio no disponible'),
    'Swap must tell the user that exchange is not available.',
  )
}
for (const forbidden of [
  'setBalances(',
  'addTx(',
  'Math.random()',
  "status:'confirmed'",
  "status: 'confirmed'",
  'executeSwap(',
]) {
  assert.ok(!swapScreen.includes(forbidden), `Swap UI must not fabricate or directly execute financial state: ${forbidden}`)
}

console.log('CTG One Wallet exclusive signing, canary revalidation and non-authoritative legacy execution boundary: PASS')
