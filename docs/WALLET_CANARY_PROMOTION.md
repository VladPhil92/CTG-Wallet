# CTG Wallet — Canary Candidate Promotion V3

## Purpose

CTG Wallet uses a **two-step promotion** boundary between ordinary fail-closed builds and a reviewed real-broadcast Polygon canary artifact.

Stage 1 produces a non-broadcast candidate that **cannot broadcast**. Stage 2 can build a broadcast-capable canary artifact only from a successful candidate for the **same Git commit**, the canonical `https://ctgone.com` origin, intact SHA-256 inventory, and the **same live CTG One runtime** that was certified by the candidate.

Neither stage activates CTG One, changes server guardrails, deploys automatically, signs a transaction or moves funds.

## Wallet Canary protocol contract

CTG One publishes the non-sensitive `ctg-wallet-canary-runtime-v1` attestation through `/api/health`. The contract fixes Polygon chain `137`, default finality `12`, the V1 preflight/authorization/submission/reconciliation/evidence protocols, and migration `0091_wallet_canary_execution_guardrails_v1` as the Wallet Canary minimum schema.

Migration `0091` and count `91` describe the **minimum Wallet schema**, not the global CTG One migration count. A later compatible CTG One schema is valid at candidate time, but any runtime or observed-schema change between candidate and promotion forces recertification.

Server-only rollout values remain server-only:

```env
WALLET_CRYPTO_SEND_CANARY_ASSET_SYMBOL=<POL|CTG|USDC|USDT>
WALLET_CRYPTO_SEND_CANARY_MAX_AMOUNT_BASE_UNITS=<positive integer>
WALLET_CRYPTO_SEND_CANARY_DESTINATION_ADDRESS=<reviewed 0x address>
```

They never enter Wallet workflow inputs, Vite variables, manifests or artifacts.

## Stage 1 — non-broadcast candidate

`.github/workflows/wallet-canary-candidate.yml` is manual and runs only from reviewed `master`. It is pinned to `https://ctgone.com` and builds with `VITE_CANONICAL_WALLET_CANARY_BUILD=true` and `VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false`.

Before compiling, it captures `https://ctgone.com/api/health` and requires service `ctg-one-web`, status `ok`, compatible database schema, Render/main/ctg_one_website deployment identity, a valid Render deployment commit, `ctg-wallet-canary-runtime-v1`, Polygon 137, finality 12, the expected protocol versions, and Wallet minimum migration 0091/count 91.

The **candidate manifest V3** and `ctg-one-health.json` are protected by `canary-candidate-files.sha256`. The manifest declares `runtimeContractAttestationRequired:true` and `runtimeFreezeRequiredAtPromotion:true` in addition to the existing identity, guardrail, authenticated-preflight, non-broadcast and no-auto-deploy invariants.

## Stage 2 — promotion with fresh runtime attestation

`.github/workflows/wallet-canary.yml` remains manual and requires `candidate_run_id` plus the explicit acknowledgement:

`I_UNDERSTAND_REAL_POLYGON_BROADCAST`

Before checkout or compilation, the workflow validates that the candidate came from the exact candidate workflow, succeeded on `master`, targets the same Wallet commit, remains unexpired, has manifest V3, uses the canonical origin, includes the reviewed migration blob and passes its full candidate SHA-256 inventory.

Then promotion performs a **fresh** request to `https://ctgone.com/api/health`. It rejects promotion unless the fresh runtime still has the required Wallet Canary contract and exactly matches the candidate on the drift-sensitive facts:

- Render deployment commit;
- deployment expected-database-migration contract;
- complete `walletCanary` protocol attestation;
- global expected migration count;
- observed migration count;
- observed latest migration name.

This is the runtime freeze. If CTG One or its observed database state changes after candidate certification, even compatibly, that candidate must be discarded and rebuilt against the new runtime.

Only after this comparison passes does the workflow run the ordinary quality gate with money movement disabled and compile the isolated canary bundle with `VITE_CANONICAL_WALLET_BROADCAST_ENABLED=true`.

The promoted artifact includes:

- its parent candidate manifest;
- `ctg-one-candidate-health.json`;
- `ctg-one-promotion-health.json`;
- manifest `ctg-wallet-polygon-canary-v2`;
- `runtimeCommitFreezeRequired:true`;
- `runtimeContractFreezeRequired:true`;
- `schemaObservationFreezeRequired:true`;
- immutable `canary-files.sha256` covering all of the above.

## Public health is not execution authority

Runtime freeze proves that the same reviewed public server/runtime contract is still present at promotion. It does not prove a canary user, verified Privy wallet, gas reserve, allowed asset/amount/destination or active server execution mode.

The authenticated execution preflight at `/api/wallet/canary/preflight` and immediate server execution revalidation remain mandatory before provider/signing access. `canaryGuardrailsConfigured=true` must still be derived server-side.

## Operational sequence

Keep ordinary production broadcast and `WALLET_CRYPTO_SEND_EXECUTION_MODE=disabled` closed. Build a non-broadcast candidate, review its candidate manifest V3, runtime health and SHA-256 inventory, then invoke promotion on the same Wallet commit. Promotion must re-attest the live runtime and pass runtime freeze before compiling a broadcast-capable artifact. The artifact remains upload-only and is not deployed automatically.

A **real Polygon transaction remains a separate operator action** requiring deliberate server activation, authenticated preflight, execution revalidation and the existing same-hash recovery/reconciliation path. If a transaction hash ever exists, recovery never performs a replacement or compensating rebroadcast.
