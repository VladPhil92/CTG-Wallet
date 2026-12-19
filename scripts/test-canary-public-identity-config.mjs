import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL('../' + path, import.meta.url), 'utf8')
const workflows = await Promise.all([
  read('.github/workflows/wallet-canary-candidate.yml'),
  read('.github/workflows/wallet-canary.yml'),
])
const ids = workflows.map((workflow) => {
  const id = workflow.match(/^  CANONICAL_PRIVY_APP_ID: '([A-Za-z0-9_-]{10,100})'$/m)?.[1]
  assert.ok(id, 'Canonical public Privy application ID is required')
  assert.ok(workflow.includes('VITE_PRIVY_APP_ID: ${{ env.CANONICAL_PRIVY_APP_ID }}'))
  assert.ok(!workflow.includes('secrets.VITE_PRIVY_APP_ID'), 'Public app ID must not depend on an unconfigured secret')
  return id
})
assert.equal(ids[0], ids[1], 'Candidate and promotion must use the same public identity configuration')
console.log('Canary public identity configuration: PASS')
