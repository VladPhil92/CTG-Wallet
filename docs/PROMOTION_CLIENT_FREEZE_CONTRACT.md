# CTG Wallet — Promotion-Time Client Execution Freeze

## Objective

The promotion boundary must prove that a broadcast-capable canary is built from the same exact client execution surface that was certified by the non-broadcast candidate.

The freeze contract compares two runtime attestations:

- candidate profile: `production-non-broadcast`;
- promotion profile: `production-broadcast-enabled`.

The exact Git SHA, branch, CTG One origin, Privy JWT gate, canonical identity gate, canary build gate, critical source inventory and aggregate SHA-256 must remain identical.

## Only permitted capability transition

The contract permits exactly one reviewed capability transition:

`broadcast: false -> true`

The derived runtime classification changes accordingly:

`realMoneyCapable: false -> true`

and:

`production-non-broadcast -> production-broadcast`.

The complete attestation digest must therefore change, while the critical source aggregate must not change.

## Fail-closed conditions

Promotion verification fails when any of the following changes after candidate certification:

- Git SHA;
- source branch;
- canonical CTG One origin;
- Privy JWT gate;
- canonical identity-link gate;
- canary build gate;
- any critical execution-source file digest;
- critical source inventory order/content;
- critical source aggregate SHA-256;
- runtime attestation contract version.

This prevents a candidate from being certified and then promoted after an unreviewed change to Send, signer resolution, server execution revalidation, broadcast implementation, final readiness, recovery, or deployment policy.

## Historical evidence relationship

Historical real-money evidence remains prior-capability evidence. It strengthens the evidence chain but does not bypass this freeze. The current release remains exact-SHA scoped.

## Integration status

`scripts/wallet-promotion-client-freeze.mjs` is the executable verifier and `scripts/test-wallet-promotion-client-freeze.mjs` exercises both the accepted transition and tamper cases. The candidate workflow generates and inventories its runtime attestation. The promotion workflow verifies the candidate against the reviewed checkout and compares it with the promotion attestation before uploading any artifact. The resulting freeze receipt is included in the artifact inventory. Older candidates without an attestation must be rebuilt. Both attestation digests are checked.

This stabilization phase does not itself deploy a broadcast-capable artifact or execute a transaction.
