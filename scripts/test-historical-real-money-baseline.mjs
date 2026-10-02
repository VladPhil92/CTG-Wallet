import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const baseline = JSON.parse(
  await readFile(new URL('../evidence/historical-real-money-baseline.json', import.meta.url), 'utf8'),
)

assert.equal(baseline.version, 'ctg-wallet-historical-real-money-baseline-v1')
assert.equal(baseline.chain?.name, 'polygon')
assert.equal(baseline.chain?.chainId, 137)
assert.equal(baseline.policy?.historicalEvidenceMayValidatePriorCapability, true)
assert.equal(baseline.policy?.historicalEvidenceDoesNotReplaceExactShaCertification, true)
assert.equal(baseline.policy?.walletSendValidationRequiresWalletSendEvidence, true)
assert.equal(baseline.policy?.minimumConfirmationsForVerifiedWalletSend, 12)
assert.equal(baseline.claims?.historicalRealMoneyEvidenceAvailable, true)
assert.equal(
  baseline.claims?.currentReleaseValidatedByHistoricalEvidence,
  false,
  'Historical evidence must never certify the current exact-SHA release by itself.',
)
assert.ok(Array.isArray(baseline.records), 'Historical evidence records must be an array.')

const txHashRe = /^0x[0-9a-f]{64}$/i
const addressRe = /^0x[0-9a-f]{40}$/i
const allowedClasses = new Set(['external-onchain-real-money', 'ctg-wallet-send'])

for (const record of baseline.records) {
  assert.ok(typeof record?.id === 'string' && record.id.length > 0, 'Evidence record requires an id.')
  assert.ok(allowedClasses.has(record.evidenceClass), `Unsupported evidence class: ${String(record.evidenceClass)}`)
  assert.match(record.transactionHash ?? '', txHashRe, `Evidence ${record.id} requires a valid transaction hash.`)
  assert.equal(record.chainId ?? 137, 137, `Evidence ${record.id} must be Polygon chain 137.`)

  if (record.evidenceClass === 'ctg-wallet-send') {
    assert.match(record.sourceAddress ?? '', addressRe, `Wallet Send evidence ${record.id} requires sourceAddress.`)
    assert.match(record.destinationAddress ?? '', addressRe, `Wallet Send evidence ${record.id} requires destinationAddress.`)
    assert.ok(typeof record.asset === 'string' && record.asset.length > 0, `Wallet Send evidence ${record.id} requires asset.`)
    assert.ok(typeof record.amountBaseUnits === 'string' && /^[0-9]+$/.test(record.amountBaseUnits), `Wallet Send evidence ${record.id} requires integer amountBaseUnits.`)
    assert.ok(Number.isSafeInteger(record.confirmations) && record.confirmations >= 12, `Wallet Send evidence ${record.id} requires at least 12 confirmations.`)
    assert.equal(record.executionStatus, 'confirmed', `Wallet Send evidence ${record.id} must be confirmed.`)
    assert.equal(record.appPathEvidence?.walletSend, true, `Wallet Send evidence ${record.id} must prove CTG Wallet Send-path execution.`)
  }

  assert.notEqual(
    record.currentReleaseValidated,
    true,
    `Historical evidence ${record.id} cannot mark the current release as validated.`,
  )
}

const walletSendRecords = baseline.records.filter((record) => record.evidenceClass === 'ctg-wallet-send')
if (baseline.claims?.historicalCtgWalletSendValidated === true) {
  assert.ok(walletSendRecords.length > 0, 'historicalCtgWalletSendValidated requires at least one CTG Wallet Send evidence record.')
}

if (walletSendRecords.length === 0) {
  assert.equal(
    baseline.claims?.historicalCtgWalletSendValidated,
    false,
    'Historical CTG Wallet Send must remain unvalidated until a qualifying transaction record is linked.',
  )
}

console.log('CTG Wallet historical real-money evidence baseline contract: PASS')
