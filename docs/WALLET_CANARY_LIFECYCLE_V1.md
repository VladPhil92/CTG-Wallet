# CTG One Wallet — Polygon Canary Lifecycle V1

## Purpose

This phase closes the operational gap between durable same-hash submission and terminal canary evidence. The lifecycle monitor is **post-submission only**: it starts only after CTG One has durably accepted the exact Polygon transaction hash produced by the reviewed embedded Privy wallet flow.

It does not broaden money movement. The normal production bundle remains fail-closed and **general production broadcast remains disabled**.

## Authority boundary

The server remains authoritative for transaction status, Polygon receipts, confirmations, failure evidence and settlement. The browser supplies no block number, receipt, confirmation count or finality claim.

Every automatic reconciliation request stays bound to the **same intent and transaction hash**. Registration is the irreversible client-side boundary: after a hash exists, recovery can only retry registration of that exact hash or request another trusted observation from CTG One.

The lifecycle monitor **never signs or broadcasts**. It has no Privy provider access, no signer access, no authorization replay, no replacement transaction path and no transaction-submission API.

## Bounded observation budget

V1 uses a fixed, bounded observation budget rather than unbounded polling:

- attempt 1: immediately after durable registration;
- attempt 2: +3 seconds;
- attempt 3: +5 seconds;
- attempt 4: +8 seconds;
- attempt 5: +13 seconds;
- attempt 6: +21 seconds;
- attempt 7: +30 seconds.

The budget is intentionally finite. A canary that still reports `pending_external` or `confirmed_external` after the budget ends remains safe and recoverable. The UI exposes a **manual same-hash fallback** to request another server-side reconciliation later.

A transport or contract error stops automatic observation immediately. The monitor does not retry blindly when the server response itself cannot be trusted.

## Terminal states

The only terminal outcomes are:

- `reconciled`: CTG One has observed sufficient trusted Polygon evidence and settled the canonical intent;
- `failed`: CTG One has produced a trusted chain failure condition.

`pending_external` and `confirmed_external` are explicitly non-terminal.

## Terminal evidence

When the lifecycle reaches a terminal state in a canary build, the sanitized canary evidence bundle is fetched and validated against:

- the exact durable intent id;
- the exact reviewed CTG Wallet Git commit embedded in the artifact;
- the server-bound client provenance;
- the canonical evidence SHA-256 digest;
- the ordered reconciliation observation history.

The **terminal evidence is verified automatically** once per terminal intent. This removes a fragile operator click from the certification path. Automatic verification does not export data and does not mutate server state beyond the authenticated evidence read.

The evidence **download remains explicit**. An operator must still choose to export the verified JSON bundle; the application never triggers a file download automatically.

## Failure and recovery rules

1. Before a tx hash exists, all existing authorization, preflight, provenance and signer boundaries continue to apply.
2. Immediately after broadcast, the exact tx hash is persisted before any registration attempt.
3. A failed registration may only be retried with that exact hash.
4. After registration, automatic lifecycle observation may only call the canonical reconciliation endpoint for the same intent/hash pair.
5. Exhaustion, cancellation, network failure or contract failure never causes rebroadcast.
6. Manual reconciliation remains available when the bounded monitor stops before terminality.
7. Evidence verification starts only after server-reported terminality.

## Release gate

This phase can be merged and deployed while the ordinary production bundle keeps:

```text
VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false
```

A separately reviewed canary artifact may still be built through the existing two-step candidate/promotion workflows. Nothing in Lifecycle V1 authorizes broad production money movement or automatically deploys a broadcast-enabled bundle.
