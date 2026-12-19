import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { validateHistoricalBaseline } from './historical-real-money-baseline.mjs'

const baseline = JSON.parse(await readFile(new URL('../evidence/historical-real-money-baseline.json', import.meta.url), 'utf8'))
validateHistoricalBaseline(baseline)
const invalidClaim = structuredClone(baseline)
invalidClaim.claims.currentReleaseValidatedByHistoricalEvidence = true
assert.throws(() => validateHistoricalBaseline(invalidClaim))
const unsupported = structuredClone(baseline)
unsupported.records = []
unsupported.claims.historicalRealMoneyEvidenceAvailable = true
assert.throws(() => validateHistoricalBaseline(unsupported))

// Synthetic fixtures exercise the schema only. They are never registered as evidence.
const tx = '0x' + 'a'.repeat(64)
const record = {
  id: 'synthetic-test', evidenceClass: 'ctg-wallet-send', transactionHash: tx,
  chainId: 137, executionStatus: 'confirmed', confirmations: 12,
  receiptReference: 'https://polygonscan.com/tx/' + tx,
  sourceAddress: '0x' + '1'.repeat(40), destinationAddress: '0x' + '2'.repeat(40),
  asset: 'POL', amountBaseUnits: '1',
  appPathEvidence: { walletSend: true, reviewReference: 'https://example.invalid/synthetic-review' },
}
const fixture = structuredClone(baseline)
fixture.records = [record]
fixture.claims.historicalRealMoneyEvidenceAvailable = true
fixture.claims.historicalCtgWalletSendValidated = true
validateHistoricalBaseline(fixture)
for (const mutate of [
  (r) => { delete r.transactionHash },
  (r) => { r.receiptReference = 'https://example.invalid/tx' },
  (r) => { r.confirmations = 11 },
  (r) => { delete r.appPathEvidence.reviewReference },
  (r) => { r.amountBaseUnits = '0' },
  (r) => { r.currentReleaseValidated = true },
]) {
  const changed = structuredClone(fixture)
  mutate(changed.records[0])
  assert.throws(() => validateHistoricalBaseline(changed))
}
console.log('CTG Wallet historical evidence contract and rejection tests: PASS')
