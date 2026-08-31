# CTG Wallet — Informed Signing & Gas Diagnostics V1

## Objective

Make the second confirmation before a Polygon signature materially informative without moving browser simulation into the trust boundary.

The user must be able to review the exact destination, asset/amount, Polygon mainnet identity and read-only gas diagnostics before the reviewed canary client can request a real signature.

## Authority boundary

The browser simulation remains UX evidence only. It is never authorization evidence and is never submitted to CTG One as a replacement for server simulation.

Canonical authority remains:

1. CTG One creates the durable intent;
2. CTG-Wallet performs a read-only Polygon preflight for user diagnostics;
3. CTG One independently simulates and authorizes the intent;
4. immediately before signing, CTG One revalidates current migration/schema readiness, canary guardrails, canonical identity, reviewed client provenance and execution mode;
5. only then may the reviewed Privy provider be obtained for broadcast.

## Human-readable summary

A successful client preflight is retained only in memory for the active preparation session. Before the second PIN confirmation the UI shows:

- full Polygon destination address;
- asset and amount;
- `Polygon · mainnet (137)`;
- estimated network fee in POL;
- observed native POL balance versus required native reserve;
- maximum quoted fee per gas;
- simulation block context in the surrounding authorized view.

The summary never includes private keys, seeds, auth tokens or server-only canary guardrail values.

## Native gas diagnostic

Preflight already fails closed when the observed native POL balance cannot cover the required reserve.

For an otherwise valid preflight, the presentation layer additionally emits a low-reserve warning when the post-transaction POL headroom would be lower than one additional transaction at the currently quoted estimated maximum network fee.

This warning is informational. It does not replace current server revalidation and it does not change the canonical transaction amount.

## Fail-closed signing UX

A canary broadcast requires all existing gates plus retained read-only preflight evidence for the current UI session.

If an authorized intent has no corresponding in-memory preflight summary, CTG-Wallet refuses to open the signing confirmation and instructs the operator to prepare the transaction again. The client must never ask the user to sign an opaque transaction.

Recovery after a returned transaction hash is unchanged: the original hash is the only recovery object and registration/reconciliation remain same-hash only.

## CI contract

`scripts/test-wallet-signing-summary.mjs` is part of `npm run test:platform` and certifies that:

- successful simulation evidence is retained before server preparation authorization completes;
- signing is blocked when that evidence is absent;
- gas diagnostics are derived locally without network mutation or signer access;
- the presentation helper cannot call `fetch`, obtain a signer or broadcast;
- execution revalidation remains before broadcast;
- the confirmation modal supports a long full destination address and a safety notice.

## Release boundary

This phase does not enable public send, change server execution mode, configure canary user/asset/amount/destination values, run a real-money canary or alter reconciliation semantics. General builds remain broadcast-disabled.
