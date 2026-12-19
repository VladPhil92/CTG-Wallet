import assert from 'node:assert/strict'

const hash = /^0x[0-9a-f]{64}$/i
const address = /^0x[0-9a-f]{40}$/i

// This validates the recorded evidence contract. External receipt verification
// and application-path review must be performed before a record is registered.
export function validateHistoricalBaseline(baseline) {
  assert.equal(baseline.version, 'ctg-wallet-historical-real-money-baseline-v1')
  assert.deepEqual(baseline.chain, { name: 'polygon', chainId: 137 })
  assert.deepEqual(baseline.policy, {
    historicalEvidenceMayValidatePriorCapability: true,
    historicalEvidenceDoesNotReplaceExactShaCertification: true,
    walletSendValidationRequiresWalletSendEvidence: true,
    minimumConfirmationsForVerifiedWalletSend: 12,
  })
  assert.equal(baseline.claims?.currentReleaseValidatedByHistoricalEvidence, false)
  assert.equal(typeof baseline.claims?.historicalRealMoneyReported, 'boolean')
  assert.ok(Array.isArray(baseline.records))
  const ids = new Set()
  const transactions = new Set()
  for (const record of baseline.records) {
    assert.ok(typeof record.id === 'string' && record.id.trim() && !ids.has(record.id), 'Unique evidence id required')
    ids.add(record.id)
    assert.ok(['external-onchain-real-money', 'ctg-wallet-send'].includes(record.evidenceClass))
    assert.match(record.transactionHash ?? '', hash)
    const tx = record.transactionHash.toLowerCase()
    assert.ok(!transactions.has(tx), 'Duplicate transaction evidence')
    transactions.add(tx)
    assert.equal(record.chainId, 137)
    assert.equal(record.executionStatus, 'confirmed')
    assert.ok(Number.isSafeInteger(record.confirmations) && record.confirmations >= 12)
    assert.equal(record.receiptReference?.toLowerCase(), `https://polygonscan.com/tx/${tx}`, 'Canonical transaction reference required')
    assert.notEqual(record.currentReleaseValidated, true)
    if (record.evidenceClass === 'ctg-wallet-send') {
      assert.match(record.sourceAddress ?? '', address)
      assert.match(record.destinationAddress ?? '', address)
      assert.ok(typeof record.asset === 'string' && record.asset.trim())
      assert.ok(typeof record.amountBaseUnits === 'string' && /^[1-9][0-9]*$/.test(record.amountBaseUnits))
      assert.equal(record.appPathEvidence?.walletSend, true)
      assert.ok(typeof record.appPathEvidence?.reviewReference === 'string' &&
        /^https:\/\//.test(record.appPathEvidence.reviewReference), 'Reviewed Send-path evidence reference required')
    }
  }
  assert.equal(baseline.claims?.historicalRealMoneyEvidenceAvailable, baseline.records.length > 0)
  assert.equal(baseline.claims?.historicalCtgWalletSendValidated,
    baseline.records.some((record) => record.evidenceClass === 'ctg-wallet-send'))
}
