import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL('../' + path, import.meta.url), 'utf8')
const [candidate, promotion] = await Promise.all([
  read('.github/workflows/wallet-canary-candidate.yml'),
  read('.github/workflows/wallet-canary.yml'),
])
for (const text of [candidate, promotion]) {
  assert.ok(text.includes('node scripts/write-runtime-manifest.mjs'))
  assert.ok(text.includes('WALLET_RUNTIME_MANIFEST_PATH=dist/wallet-runtime.json'))
  assert.ok(text.includes('CTG_WALLET_BUILD_SHA="$GITHUB_SHA"'))
}
assert.ok(candidate.includes('clientExecutionFreezeRequiredAtPromotion: true'))
assert.ok(candidate.includes("clientRuntimeAttestationFile: 'wallet-runtime.json'"))
assert.ok(candidate.includes("grep --fixed-strings './wallet-runtime.json' dist/canary-candidate-files.sha256"))
assert.ok(promotion.includes('.clientExecutionFreezeRequiredAtPromotion == true'))
assert.ok(promotion.includes('.clientRuntimeAttestationFile == "wallet-runtime.json"'))
assert.ok(promotion.includes("grep --fixed-strings './wallet-runtime.json' canary-candidate-files.sha256"))
const verify = promotion.indexOf('node scripts/verify-wallet-promotion-client-freeze.mjs')
assert.ok(verify > promotion.indexOf('name: Build canary bundle'))
assert.ok(verify < promotion.indexOf('name: Write immutable artifact digest inventory'))
assert.ok(verify < promotion.indexOf('name: Upload canary artifact only'))
assert.ok(promotion.includes("grep --fixed-strings './client-execution-freeze.json' dist/canary-files.sha256"))
console.log('Promotion workflow client freeze wiring: PASS')
