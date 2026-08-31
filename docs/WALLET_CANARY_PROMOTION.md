# CTG Wallet — Canary Candidate Promotion V1

## Purpose

This phase adds a two-step promotion boundary between ordinary fail-closed builds and the reviewed real-broadcast Polygon canary artifact.

The first artifact is a canary candidate that cannot broadcast. The second artifact is the existing real-broadcast canary, but it can now be built only after GitHub verifies a successful candidate workflow run for the same Git commit, the same CTG One origin, and the same reviewed candidate bytes.

This phase does not activate CTG One, does not change the server execution kill-switch, does not deploy either artifact automatically, and does not move funds.

## Guardrail-aware promotion contract

Canary promotion is paired with CTG One migration `0091_wallet_canary_execution_guardrails_v1`. Both candidate and promoted manifests declare:

- `requiredServerMigration: "0091"`;
- `serverCanaryGuardrailsRequired: true`.

The manifest records only the requirement. It must never contain the configured canary asset, maximum amount or approved destination. Those values are server-only rollout policy and remain behind CTG One.

Before any promoted artifact is used for provider access, signing or broadcast, the target CTG One deployment must include migration `0091` or a compatible later schema and authenticated preflight must certify `canaryGuardrailsConfigured=true`.

The paired server configuration introduced by `VladPhil92/ctg_one_website#310` is:

```env
WALLET_CRYPTO_SEND_CANARY_ASSET_SYMBOL=<POL|CTG|USDC|USDT>
WALLET_CRYPTO_SEND_CANARY_MAX_AMOUNT_BASE_UNITS=<positive integer>
WALLET_CRYPTO_SEND_CANARY_DESTINATION_ADDRESS=<reviewed 0x address>
```

All three values are required as one complete guardrail set. Partial or malformed configuration must fail closed. Promotion never copies these values into client inputs, Vite variables, manifests or artifacts.

## Stage 1 — non-broadcast candidate

Run `.github/workflows/wallet-canary-candidate.yml` from the reviewed `master` source for the exact CTG Wallet commit intended for review. The candidate workflow fails closed when invoked from any other branch or tag.

The candidate:

- runs the complete quality gate with both movement flags disabled first;
- then builds with `VITE_CANONICAL_WALLET_CANARY_BUILD=true`;
- keeps `VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false`;
- embeds the exact Git commit as `VITE_CTG_WALLET_BUILD_COMMIT`;
- targets the reviewed HTTPS CTG One origin;
- writes `canary-candidate-manifest.json` with the exact CTG One origin, required server migration `0091`, guardrail requirement, `broadcastBuildGate:false`, `realMoneyCapable:false` and `promotionRequired:true`;
- writes `canary-candidate-files.sha256` over the candidate contents;
- uploads the candidate only as a short-lived GitHub Actions artifact;
- does not deploy automatically.

Because `SendScreen` requires both the canary-build flag and the broadcast flag, this candidate cannot enter the reviewed transaction broadcast boundary even though it exercises the canary-specific client surface and commit provenance.

## Stage 2 — promotion to real-broadcast artifact

The existing `.github/workflows/wallet-canary.yml` remains manual and still requires the explicit acknowledgement:

`I_UNDERSTAND_REAL_POLYGON_BROADCAST`

It now also requires `candidate_run_id` and refuses promotion from any source other than `master`.

Before checkout or build, GitHub validates that this ID identifies:

1. a `Build Polygon Canary Candidate` workflow run;
2. the exact candidate workflow path `.github/workflows/wallet-canary-candidate.yml`;
3. triggered by `workflow_dispatch`;
4. completed successfully;
5. whose `head_branch` is `master`;
6. whose `head_sha` equals the exact commit currently being promoted;
7. with a non-expired artifact named `ctg-wallet-polygon-canary-candidate-<same-commit>`.

The real-broadcast workflow then downloads that candidate artifact before checkout. It verifies the candidate manifest requires the same Git commit and the same CTG One origin supplied for promotion, requires server migration `0091` and server canary guardrails, confirms that the candidate explicitly had `broadcastBuildGate:false` and `realMoneyCapable:false`, and validates the complete candidate SHA-256 inventory before any real-broadcast bundle is built.

A successful candidate workflow run for a different commit is rejected. A candidate for a different CTG One origin is rejected. A run from a different branch, tag or workflow path is rejected. Failed or incomplete candidate runs are rejected. Missing or expired candidate artifacts are rejected. A candidate whose SHA-256 inventory does not verify is rejected. A candidate that does not declare migration `0091` and the server guardrail requirement is rejected.

Only after that evidence is accepted does the real workflow perform the ordinary fail-closed quality gate and then compile its isolated artifact with both reviewed canary flags enabled.

The promoted `canary-manifest.json` records the candidate workflow run ID and requires `requiredServerMigration:"0091"`, `serverCanaryGuardrailsRequired:true`, `candidateArtifactRequired:true`, `candidateCommitMatchRequired:true`, `candidateOriginMatchRequired:true`, `candidateIntegrityVerificationRequired:true`, `candidateWorkflowPathRequired:true` and `masterSourceRequired:true`.

## Server boundary

Candidate promotion is intentionally independent from server activation. During artifact review CTG One must remain:

```env
WALLET_CRYPTO_SEND_EXECUTION_MODE=disabled
```

The allowlisted canonical user, reviewed `WALLET_CANARY_CLIENT_COMMIT_SHA`, and complete server-only asset/amount/destination guardrail set may be prepared only under the canary runbook. Building or promoting a client artifact is not permission to switch the execution mode to `canary`.

The authenticated CTG One preflight remains the authority for user-specific readiness, including schema compatibility, reviewed client commit, verified Privy wallet, Polygon RPC health, chain 137, native gas availability, canary-user membership and `canaryGuardrailsConfigured=true`.

The client-side guardrail flag is a certification only; CTG One does not expose the configured asset, maximum amount or destination through preflight. Server authorization and execution revalidation enforce the persisted intent against those values independently.

## Operational dependency

Before any future activation, Canonical Correlation & Stuck-State Operations must be green so an operator can distinguish:

- authorized without submission;
- submitted/pending chain states;
- confirmed external state waiting for finality/reconciliation;
- terminal failures;
- broadcast-before-submit recovery using the already persisted hash.

Operational uncertainty must never be cleared by rebroadcasting.

## Promotion sequence

1. Keep normal builds and CTG One execution fail-closed.
2. Select one reviewed CTG Wallet commit already present on `master`.
3. Select one exact reviewed HTTPS CTG One origin.
4. Run the non-broadcast candidate workflow from `master` for that commit and origin.
5. Verify the candidate workflow succeeds and preserve its workflow run ID.
6. Review the candidate manifest and candidate SHA-256 inventory, including `requiredServerMigration:"0091"` and `serverCanaryGuardrailsRequired:true`.
7. If the candidate is rejected, change code or origin and begin again from a new candidate run.
8. If the candidate is accepted, invoke the real-broadcast workflow on the same `master` commit, same CTG One origin, successful candidate run ID and explicit real-money acknowledgement.
9. The workflow verifies master source, exact candidate workflow path, run identity, success, commit equality, origin equality, required server migration, guardrail requirement, artifact freshness and candidate integrity before building.
10. The real artifact remains upload-only and must not be automatically deployed.
11. Before any execution activation, require the paired CTG One guardrail phase to be merged and deployed with migration `0091` or later, configure all three server-only guardrails while mode remains `disabled`, and require authenticated preflight to certify `canaryGuardrailsConfigured=true`.
12. Keep `WALLET_CRYPTO_SEND_EXECUTION_MODE=disabled` until the separate server activation procedure is deliberately executed.

## Safety invariants

- Candidate and promoted artifacts must come from the same Git commit on `master`.
- Candidate and promoted artifacts must use the same CTG One origin.
- Candidate and promoted manifests must require server migration `0091` and server-side canary guardrails.
- Guardrail values must never be embedded in the client artifact or manifest.
- The candidate must originate from the exact candidate workflow path.
- The candidate SHA-256 inventory must verify before promotion.
- The candidate cannot broadcast.
- The candidate does not require or accept the real-money acknowledgement.
- The real artifact still requires the explicit real-money acknowledgement.
- The real artifact cannot be built from a failed, incomplete, different-commit, different-origin, non-master, wrong-workflow, corrupted, expired or pre-0091 candidate run.
- Neither workflow changes Supabase, CTG One runtime configuration or Polygon state.
- Neither workflow deploys its artifact automatically.
- A real Polygon transaction remains a separate operator action after server activation and authenticated preflight.

## Rollback

No rollback is necessary for an unused candidate because it has no transaction capability and expires automatically.

For a promoted real-broadcast artifact, discard the artifact and keep or restore:

```env
WALLET_CRYPTO_SEND_EXECUTION_MODE=disabled
```

Do not attempt to compensate for an already-broadcast transaction with a second send. Registration and reconciliation of an existing hash remain the only recovery path.
