# CTG Wallet — Canary Candidate Promotion V2

## Purpose

CTG Wallet uses a **two-step promotion** boundary between ordinary fail-closed builds and a reviewed real-broadcast Polygon canary artifact.

Stage 1 produces a non-broadcast candidate that **cannot broadcast**. Stage 2 may build the real-broadcast artifact only from a successful candidate workflow run for the **same Git commit**, the canonical `https://ctgone.com` origin, and the exact reviewed candidate bytes.

This process does not activate CTG One, does not change the server execution kill-switch, does not deploy either artifact automatically, and does not itself move funds.

## Guardrail-aware contract

Promotion is paired with CTG One migration `0091_wallet_canary_execution_guardrails_v1`.

Both candidate and promoted artifacts require migration `0091` and declare `serverCanaryGuardrailsRequired: true`. The configured rollout values remain server-only:

```env
WALLET_CRYPTO_SEND_CANARY_ASSET_SYMBOL=<POL|CTG|USDC|USDT>
WALLET_CRYPTO_SEND_CANARY_MAX_AMOUNT_BASE_UNITS=<positive integer>
WALLET_CRYPTO_SEND_CANARY_DESTINATION_ADDRESS=<reviewed 0x address>
```

These values must never be copied into Wallet workflow inputs, Vite variables, manifests or artifacts.

## Stage 1 — non-broadcast candidate

`.github/workflows/wallet-canary-candidate.yml` is manual and runs only from reviewed `master`.

It has no backend-origin input. It is pinned to `https://ctgone.com` and builds with:

- `VITE_CANONICAL_WALLET_CANARY_BUILD=true`;
- `VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false`;
- Polygon chain configuration;
- exact Wallet commit provenance.

Before dependency installation and candidate compilation, the workflow captures `https://ctgone.com/api/health`. Candidate construction fails closed unless CTG One reports service `ctg-one-web`, status `ok`, database schema compatibility, expected migration `0091`, migration count `91`, Render as provider, branch `main`, the CTG One server repository and a valid 40-character Render deployment commit.

The normalized public response is stored as `ctg-one-health.json`.

The **candidate manifest V2**, `canary-candidate-manifest.json`, records:

- Wallet repository, `master` ref and exact commit;
- canonical origin and Polygon chain `137`;
- reviewed `VladPhil92/ctg_one_website` source baseline;
- reviewed migration-0091 file and blob SHA;
- public runtime deployment/schema evidence;
- `serverCanaryGuardrailsRequired: true`;
- the continuing requirement for authenticated execution preflight;
- `broadcastBuildGate:false`;
- `realMoneyCapable:false`;
- `promotionRequired:true`;
- `automaticDeployment:false`.

The candidate SHA-256 inventory covers the compiled files, manifest and `ctg-one-health.json`. The artifact is short-lived and upload-only.

## Stage 2 — promotion to real-broadcast artifact

`.github/workflows/wallet-canary.yml` remains a separate manual workflow and still requires:

`I_UNDERSTAND_REAL_POLYGON_BROADCAST`

It also requires one `candidate_run_id`. It does not accept a CTG One origin because the canonical origin is fixed in source.

Before checkout or compilation, promotion verifies that the candidate run:

1. came from the exact candidate workflow path;
2. was triggered by `workflow_dispatch`;
3. completed successfully;
4. ran on `master`;
5. has the same Wallet commit being promoted;
6. has a non-expired artifact named for that same commit.

Failed or incomplete runs are rejected. **Expired candidate artifacts are rejected**.

The workflow downloads the candidate before checkout and requires:

- candidate manifest V2;
- canonical `https://ctgone.com` origin;
- exact Wallet commit and source ref;
- migration `0091` and count `91`;
- reviewed CTG One baseline and migration blob;
- `ctg-one-health.json`;
- status `ok` and database schema compatibility;
- Render deployment identity and valid deployment SHA;
- deployment SHA equality between the manifest and `ctg-one-health.json`;
- `broadcastBuildGate:false` and `realMoneyCapable:false` on the candidate;
- complete candidate SHA-256 inventory verification.

A corrupted, stale, wrong-workflow, wrong-commit, wrong-origin, V1, pre-0091 or runtime-incompatible candidate is rejected before any real-broadcast bundle is compiled.

Only after candidate evidence is accepted does the promotion workflow run the ordinary quality gate with movement disabled and then compile the isolated canary bundle with `VITE_CANONICAL_WALLET_BROADCAST_ENABLED=true`.

The promoted manifest records `candidateRuntimeEvidenceRequired:true`, `authenticatedExecutionPreflightRequired:true`, commit/origin/integrity/workflow-path requirements and `automaticDeployment:false`.

## Public health is not execution authority

`/api/health` proves public deployment and schema compatibility at candidate-build time. It does not prove a canary user, verified Privy wallet, gas reserve, allowlisted asset/amount/destination or current server execution mode.

Before provider access or any real execution, the **authenticated execution preflight** at `/api/wallet/canary/preflight` remains mandatory. It must certify the current reviewed client, verified wallet, Polygon readiness and `canaryGuardrailsConfigured=true`. Execution revalidation remains immediately before broadcast.

## Server boundary

During candidate review and artifact promotion, CTG One must remain:

```env
WALLET_CRYPTO_SEND_EXECUTION_MODE=disabled
```

Building either artifact is not permission to change that setting. Server activation is a different operational procedure.

## Promotion sequence

1. Keep normal Wallet builds and CTG One execution fail-closed.
2. Select the reviewed Wallet `master` commit.
3. Run the non-broadcast candidate workflow from that exact commit.
4. Require public CTG One health/schema/deployment validation to pass.
5. Preserve the successful candidate run ID.
6. Review the candidate manifest V2, `ctg-one-health.json` and candidate SHA-256 inventory.
7. If any evidence is rejected, correct Wallet or CTG One and build a new candidate; never bypass the gate.
8. If accepted, invoke the real-broadcast build workflow on the same `master` commit with the candidate run ID and explicit acknowledgement.
9. Require the workflow to verify candidate provenance, runtime evidence and integrity before compilation.
10. Keep the produced real-broadcast artifact upload-only; do not deploy it automatically.
11. Keep `WALLET_CRYPTO_SEND_EXECUTION_MODE=disabled` until the separate activation procedure deliberately configures and verifies all server guardrails.
12. Immediately before future execution, require authenticated preflight and server execution revalidation.

## Safety invariants

- Candidate and promoted artifacts come from the same Wallet commit on `master`.
- Both target only `https://ctgone.com`.
- Candidate public health evidence is immutable inside the SHA-256 inventory.
- The candidate cannot broadcast and accepts no real-money acknowledgement.
- The promoted artifact still requires explicit real-money acknowledgement.
- Server-only asset, amount and destination guardrails never enter the client artifact.
- Neither workflow mutates Supabase, CTG One runtime configuration or Polygon state during build.
- Neither workflow deploys automatically.
- A **real Polygon transaction remains a separate operator action** after server activation, authenticated preflight and execution revalidation.

## Rollback

An unused candidate requires no financial rollback because it is incapable of broadcast and expires automatically.

For an unused promoted artifact, discard it and keep or restore `WALLET_CRYPTO_SEND_EXECUTION_MODE=disabled`.

If a transaction hash has already been returned by a future execution, never compensate by rebroadcasting. Same-hash registration and reconciliation remain the only recovery path.
