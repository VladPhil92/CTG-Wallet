# CTG One Wallet — Canary Readiness

## Scope

This phase prepares a controlled real-Polygon canary without enabling public production send.

The reviewed client lifecycle is:

`created -> authorized -> server execution revalidation -> Privy signature/broadcast -> persist exact hash -> submit -> reconcile`

## Independent client gates

Normal builds remain closed unless both public build flags are explicitly true:

```env
VITE_CANONICAL_WALLET_CANARY_BUILD=false
VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false
```

`SendScreen` requires both flags. Setting only the broadcast flag is insufficient.

A canary build must additionally pass CTG One's server-side execution revalidation immediately before the client obtains a Privy provider/signer. That revalidation is bound to the existing durable authorization and rejects any changed wallet, digest, intent fields or external transaction state.

## Manual canary artifact

`.github/workflows/wallet-canary.yml` is intentionally `workflow_dispatch` only. It requires the exact acknowledgement:

`I_UNDERSTAND_REAL_POLYGON_BROADCAST`

The workflow:

1. validates the CTG One origin is HTTPS;
2. runs the complete quality gate with money movement disabled;
3. builds a separate canary artifact with both build gates enabled;
4. writes a commit-bound canary manifest;
5. uploads the artifact for one day;
6. does not deploy the artifact automatically.

This keeps artifact creation separate from activation and deployment approval.

## Server dependency

The paired CTG One phase must be deployed first. Its server-only rollout configuration is:

```env
WALLET_CRYPTO_SEND_EXECUTION_MODE=disabled
WALLET_CRYPTO_SEND_CANARY_USER_IDS=
```

For a controlled canary, operators explicitly switch mode to `canary` and add the canonical Supabase user UUID. There is no public execution mode in this phase.

The server gate is non-bypassable for fresh authorization: any first `created -> authorized` transition requires current canary eligibility even if a modified or older client omits the `execution=canary` query. Intent creation and read-only preflight can still be exercised while the rollout is disabled; fresh signing authority cannot be created.

## Last-moment kill-switch

Preparation authorization is not enough to broadcast. After the user's second confirmation, but before the client obtains the Privy EIP-1193 provider, CTG-Wallet calls the execution-revalidation variant of the authorization endpoint.

If the server kill-switch is disabled, the user is removed from the canary allowlist, the session is invalid, or durable authorization evidence changes, broadcast stops before a signer is obtained.

This second check also covers an authorization that was legitimately created earlier during an active canary window: once the server mode returns to `disabled`, the reviewed client cannot continue from that authorization to a new broadcast.

## Recovery invariant

Once Privy returns a transaction hash:

- persist that exact hash first;
- never revalidate rollout eligibility as a reason to rebroadcast;
- `/submit` remains registration-only;
- `/reconcile` remains trusted observation-only;
- rollout shutdown must not strand an already-broadcast transaction.

## Canary success criteria

The canary is green only when all of these are demonstrated against the target CTG One deployment:

- non-allowlisted user cannot create fresh authorization evidence or pass execution revalidation;
- allowlisted user can authorize and passes again immediately before signing;
- exactly one Polygon transaction is broadcast;
- exact hash is persisted before registration;
- repeated registration cannot create a second send;
- trusted reconciliation derives chain evidence server-side;
- final canonical history agrees with the reconciled lifecycle;
- disabling the server execution mode blocks the next broadcast attempt while preserving submit/reconcile recovery.

Public rollout, COP withdrawal, P2P, swaps and multi-chain money movement are outside this phase.
