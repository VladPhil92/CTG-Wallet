# CTG One Wallet — Polygon Canary Runbook V1

## Purpose

This runbook defines the release gate between implemented Polygon money movement and any broader production activation.

The client broadcast implementation already exists, but `VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false` remains the default. A UI that can compile or a transaction that can be signed is not sufficient evidence for production readiness.

The canary must prove the entire canonical lifecycle:

`created -> authorized -> broadcast -> submitted -> pending_external -> confirmed_external -> reconciled`

A trusted server observation may instead end in `failed`. The client must never manufacture any of these states.

## Evidence contract

Every reviewed canary produces a redacted evidence object with version:

`ctg-wallet-polygon-canary-evidence-v1`

The evidence must record, at minimum:

- client version and the state of the broadcast rollout gate;
- exact expected CTG One migration (`0088_wallet_chain_reconciliation_v1`);
- canonical identity and Privy embedded-wallet verification result;
- whether a verified historical wallet address was preserved when applicable;
- Polygon chain ID and approved asset symbol;
- durable `intentId`;
- SHA-256 digest of the tx hash rather than publishing the full hash in CI evidence;
- `broadcastCount`;
- same-hash registration result;
- whether a registration replay was required;
- lifecycle states observed from CTG One;
- terminal confirmation count and server evidence digest;
- offline reconciliation result;
- rollback verification;
- final PASS/FAIL decision.

Synthetic CI evidence lives at `scripts/fixtures/wallet-canary-evidence.synthetic-v1.json`. It is not production evidence.

## Preconditions

Do not perform the money-moving canary unless all of these are true:

1. `ctg_one_website` migration `0088_wallet_chain_reconciliation_v1` is deployed and schema alignment is healthy.
2. CTG One `/submit` and `/reconcile` routes are deployed from the expected commit.
3. Offline reconciliation operations are deployed and their CI contract is green.
4. The production Polygon RPC used by CTG One is independently verified.
5. The canonical CTG/Supabase user is authenticated and KYC state is appropriate for the product flow.
6. The Privy embedded wallet is `verified`, primary, EVM, and matches the canonical CTG One external-account record.
7. Any legacy wallet subject to preservation has the exact historical address verified before signing.
8. The approved asset registry and token contract are verified against CTG One trusted simulation/reconciliation configuration.
9. The canary amount is intentionally minimal and explicitly reviewed by the operator.
10. There is a rollback operator available before enabling any rollout gate.

## Stage A — non-money readiness

Keep:

```env
VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false
```

Validate:

- Node 24.20 LTS quality gate;
- client platform invariants;
- same-hash recovery invariants;
- CTG One health/deployment identity;
- CTG One migration 0088 alignment;
- offline reconciliation worker deployment with its scheduler still fail-closed when the worker secret is absent;
- no client or workflow contains a private key, seed, service-role key, treasury key or worker secret.

A failure in Stage A stops the rollout.

## Stage B — controlled broadcast canary

This stage is an operator-controlled production test. Do not enable public broadcast globally merely to run it.

For one reviewed canonical account and one minimal approved Polygon transfer:

1. Record the canonical user/wallet verification result without exporting auth tokens or PII.
2. Create the durable crypto-send intent.
3. Run the client read-only preflight.
4. Obtain CTG One trusted authorization.
5. Confirm that the browser did not supply the trusted simulation digest.
6. Require the second explicit signing confirmation.
7. Broadcast exactly once through the verified embedded Privy signer.
8. Immediately record `broadcastCount = 1` in the canary evidence.
9. Persist the returned tx hash locally before any registration attempt.
10. Register that exact hash with CTG One.
11. If the registration response is interrupted, retry registration of the same hash only.
12. Never call the signing/broadcast path again while a recovery hash exists.

The canary fails if `broadcastCount` is anything other than `1`.

## Stage C — trusted reconciliation

After `/submit` accepts the hash:

1. Confirm CTG One reports `submitted`.
2. Close or background CTG-Wallet so the result does not depend on the client remaining online.
3. Allow the server-side reconciliation path to observe Polygon.
4. Verify progression through the trusted lifecycle as applicable.
5. For a successful transfer, require a terminal `reconciled` state and the configured confirmation policy.
6. Record the server evidence digest and confirmation count.
7. Verify that the same durable intent and same tx-hash digest are preserved throughout.

The client must never submit receipt data, confirmation counts, block numbers, chain outcomes or evidence digests as authoritative input.

## PASS criteria

A production canary is PASS only when all are true:

- canonical identity verification passed;
- Privy signer matches the canonical verified wallet;
- `broadcastCount === 1`;
- same-hash registration is verified;
- any retry was registration-only;
- no replacement transaction was created as error recovery;
- offline reconciliation works after the client stops calling `/reconcile`;
- terminal state is `reconciled` for the success-path canary;
- server confirmation policy is satisfied;
- no unexpected COP ledger mutation occurred;
- no secrets or full authentication tokens appear in logs/evidence;
- rollback procedure was reviewed before broader activation.

Any missing evidence is FAIL, not “inconclusive pass”.

## Rollback

If the canary behaves unexpectedly:

1. Restore or retain `VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false` in all public builds.
2. Stop scheduled offline reconciliation by removing/rotating its dedicated scheduler credential if the worker itself is implicated.
3. Do not delete or rewrite an already broadcast tx hash.
4. Do not manually edit `wallet_intents_v2` to manufacture a terminal state.
5. Preserve the durable intent and server evidence for investigation.
6. If Polygon RPC integrity is suspect, disable/replace the trusted RPC; reconciliation must fail closed rather than claim finality.
7. Investigate using intent ID, redacted tx-hash digest, server evidence digest, status age and bounded error codes.
8. Re-run Stage A before any new money-moving canary.

A rollback can stop new broadcasts and automated observations; it cannot reverse blockchain truth.

## Promotion decision

**Do not enable public broadcast** after a single successful signature. Promotion requires the complete PASS evidence above, review of stuck-hash/error telemetry, and an explicit decision to widen the rollout.

Free COP withdrawals, P2P transfers, swaps and multi-chain money movement remain outside this canary.
