# CTG One Wallet — Canary Readiness

## Scope

This phase prepares a controlled real-Polygon canary without enabling public production send.

The reviewed client lifecycle is:

`created -> authorized -> authenticated server canary preflight -> durable client commit binding -> server execution revalidation -> Privy signature/broadcast -> persist exact hash -> submit -> reconcile -> terminal evidence capture`

The provenance binding and evidence bundle are audit controls. They never sign, broadcast, derive balances or post COP journal entries.

## Independent client gates

Normal builds remain closed unless both public build flags are explicitly true:

```env
VITE_CANONICAL_WALLET_CANARY_BUILD=false
VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false
```

`SendScreen` requires both flags. Setting only the broadcast flag is insufficient.

A canary build must additionally pass the CTG One server execution boundary before the client obtains a Privy provider/signer:

1. authenticated Canary Preflight validates runtime schema compatibility, current canary membership for the canonical Supabase user, the reviewed CTG-Wallet build commit, verified primary Privy identity, Polygon chain id 137, RPC health and non-zero native gas balance;
2. `POST /api/wallet/intents/:intentId/canary-client` durably binds the exact reviewed CTG-Wallet commit to the already-authorized intent, before signer access;
3. execution revalidation replays the durable authorization against the current server kill-switch/allowlist and rejects any changed wallet, digest, intent fields or external transaction state.

Neither checkpoint accepts a destination, amount, transaction hash, confirmations or chain outcome from the client. The provenance endpoint accepts only the reviewed build commit and is idempotent for the same commit.

## Manual canary artifact

`.github/workflows/wallet-canary.yml` is intentionally `workflow_dispatch` only. It requires the exact acknowledgement:

`I_UNDERSTAND_REAL_POLYGON_BROADCAST`

The workflow:

1. validates the CTG One origin is HTTPS;
2. runs the complete quality gate with money movement disabled;
3. builds a separate canary artifact with both build gates enabled;
4. embeds the exact GitHub commit into the Vite bundle;
5. verifies that commit provenance is present in the built artifact;
6. writes a commit-bound manifest containing the reviewed protocol versions and safety requirements;
7. creates `canary-files.sha256`, a SHA-256 inventory for every uploaded artifact file except the inventory itself;
8. uploads the artifact for one day;
9. does not deploy the artifact automatically.

This keeps artifact creation separate from server activation, operator approval and real-money execution.

## Server dependency

The paired CTG One phases must be deployed first. The server-only rollout configuration is:

```env
WALLET_CRYPTO_SEND_EXECUTION_MODE=disabled
WALLET_CRYPTO_SEND_CANARY_USER_IDS=
WALLET_CANARY_CLIENT_COMMIT_SHA=<reviewed-40-char-ctg-wallet-commit>
```

For a controlled canary, operators first configure the canonical Supabase user and the exact reviewed CTG-Wallet commit while mode remains `disabled`. The artifact commit and `WALLET_CANARY_CLIENT_COMMIT_SHA` must be identical.

The server has no public execution mode in this phase.

The server gate is non-bypassable for fresh authorization: any first `created -> authorized` transition requires current canary eligibility even if a modified or older client omits an execution query. Intent creation and read-only preflight can still be exercised while the rollout is disabled; fresh signing authority cannot be created.

## Activation sequence

Before any real broadcast:

1. keep `WALLET_CRYPTO_SEND_EXECUTION_MODE=disabled`;
2. configure exactly one reviewed canonical user in `WALLET_CRYPTO_SEND_CANARY_USER_IDS`;
3. build the protected CTG-Wallet artifact from the exact reviewed commit;
4. set `WALLET_CANARY_CLIENT_COMMIT_SHA` to that exact 40-character artifact commit;
5. verify `canary-manifest.json` and `canary-files.sha256` from the downloaded artifact;
6. redeploy CTG One with execution mode still `disabled`;
7. require authenticated preflight status `ready_for_activation` from the reviewed artifact;
8. set `WALLET_CRYPTO_SEND_EXECUTION_MODE=canary` without changing the allowlist or reviewed commit;
9. redeploy CTG One;
10. require authenticated preflight status `ready_for_canary_execution` from that same artifact;
11. prepare and authorize exactly one minimal-value Polygon intent;
12. on the second confirmation, require the execution boundary to complete in this order: preflight -> durable commit binding -> authorization replay;
13. only then permit Privy provider access and one signature/broadcast;
14. persist the exact returned hash before any server registration attempt;
15. register that same hash idempotently and reconcile until `reconciled` or an explainable fail-closed `failed` terminal state;
16. capture the terminal evidence bundle from the Wallet UI, verify its digest locally, and export the sanitized JSON;
17. restore `WALLET_CRYPTO_SEND_EXECUTION_MODE=disabled` before any second transaction is attempted.

## Last-moment kill-switch

Preparation authorization is not enough to broadcast. After the user's second confirmation, but before the client obtains the Privy EIP-1193 provider, CTG-Wallet performs the complete execution boundary described above.

If schema compatibility is lost, Polygon RPC/chain checks fail, native gas is unavailable, the server kill-switch is disabled, the user is removed from the canary allowlist, the reviewed build commit differs, the session is invalid, the verified primary Privy identity is unavailable, the durable provenance binding conflicts, or authorization evidence changes, broadcast stops before a signer is obtained.

The final execution-revalidation request closes the race between preflight/provenance binding and signer acquisition. An authorization that was legitimately created earlier during an active canary window cannot proceed if the server mode returns to `disabled` before the final replay completes.

## Recovery invariant

Once Privy returns a transaction hash:

- persist that exact hash first;
- never revalidate rollout eligibility as a reason to rebroadcast;
- `/submit` remains registration-only;
- `/reconcile` remains trusted observation-only;
- rollout shutdown must not strand an already-broadcast transaction;
- a terminal transaction must remain eligible for read-only evidence capture even after execution mode returns to `disabled`.

## Terminal evidence

For a terminal canary, `SendScreen` exposes the read-only evidence capture control. The client requests:

`GET /api/wallet/intents/:intentId/evidence`

The evidence transport:

- sends only the canonical session token and requested intent id;
- rejects a response whose `intent.id` differs from the requested intent;
- verifies the persisted `clientArtifact.commit` equals the artifact's embedded `VITE_CTG_WALLET_BUILD_COMMIT`;
- recalculates `bundleDigestSha256` locally;
- requires terminal `reconciled` or `failed` state before operator export;
- exports only the sanitized server evidence already present in the canonical bundle.

It does not send a signer address, transaction hash, confirmations, outcome or evidence digest to the server.

## Canary success criteria

The canary is green only when all of these are demonstrated against the target CTG One deployment:

- non-allowlisted user cannot create fresh authorization evidence, bind provenance or pass execution revalidation;
- wrong/unreviewed client commit cannot pass preflight or provenance binding;
- reviewed commit is durably bound to the authorized intent before signer access;
- allowlisted user passes authenticated preflight and execution replay immediately before signing;
- exactly one Polygon transaction is broadcast;
- exact hash is persisted before registration;
- repeated registration cannot create a second send;
- trusted reconciliation derives chain evidence server-side;
- final canonical history agrees with the reconciled lifecycle;
- terminal evidence bundle matches the requested intent and reviewed client commit and its SHA-256 digest verifies locally;
- disabling the server execution mode blocks the next broadcast attempt while preserving submit/reconcile/evidence recovery.

Public rollout, COP withdrawal, P2P, swaps and multi-chain money movement are outside this phase.
