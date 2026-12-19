# CTG Wallet — Historical Real-Money Evidence Baseline

## Purpose

Historical real-money evidence is valid evidence that CTG Wallet or a wallet under the CTG Wallet operational domain has previously executed real on-chain activity. It must be preserved and used as prior-capability evidence during stabilization.

Historical evidence and current release certification are different claims. A transaction that succeeded in an earlier implementation can prove prior real-money capability, but it cannot by itself certify the exact current Git SHA after identity, signer, balance-authority, revalidation, recovery, or broadcast changes.

## Validation scopes

The baseline distinguishes two evidence classes:

1. `external-onchain-real-money`: proves real Polygon execution involving a controlled wallet or prior operational flow, but does not claim execution through the current CTG Wallet Send path.
2. `ctg-wallet-send`: proves a real CTG Wallet Send execution and requires a transaction hash, source and destination addresses, asset, integer base-unit amount, confirmed status, at least 12 confirmations, and explicit application-path evidence.

A qualifying historical `ctg-wallet-send` record may set `historicalCtgWalletSendValidated=true`. It still must not set `currentReleaseValidatedByHistoricalEvidence=true`.

## Current release rule

Current release integrity remains exact-SHA scoped. Historical evidence informs the confidence model and proves prior capability, while the candidate/promotion gates prove that the current execution surface preserves that capability under the present controls.

Therefore:

`historical real-money evidence -> prior capability baseline`

is not equivalent to:

`current exact-SHA candidate -> promotion freeze -> controlled current-release canary`

The first is historical evidence. The second is current release certification.

## Registration state

`evidence/historical-real-money-baseline.json` currently records that historical real-money evidence is available, while CTG Wallet Send-specific validation remains false until a qualifying transaction record is linked in the repository evidence contract.

The evidence contract is intentionally fail-closed: no historical record may assert that the current release is validated.
