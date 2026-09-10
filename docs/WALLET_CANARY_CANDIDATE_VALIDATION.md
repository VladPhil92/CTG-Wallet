# CTG Wallet — Canary Candidate Operational Validation V2

## Objective

Produce a reviewed **non-broadcast** Polygon canary candidate that can be promoted only while the canonical CTG One runtime remains identical to the runtime certified at candidate-build time.

The candidate proves the exact Wallet `master` commit, canonical `https://ctgone.com` origin, Wallet Canary protocol contract, live Render deployment commit and observed database state. It does not authorize execution, does not deploy, and **does not sign or broadcast**.

## Canonical origin and server baseline

The workflow is hard-pinned to `https://ctgone.com` and the canonical CTG One Supabase project. It accepts no backend URL input.

The reviewed CTG One baseline remains repository `VladPhil92/ctg_one_website`, ref `main`, with migration `0091` (`wallet_canary_execution_guardrails_v1`) and reviewed migration blob `53fe0e0709ade188bf8d1f124d8a784f2f4da178`.

There is intentionally no fixed historical backend commit in the workflow. CTG One may evolve. The exact live Render deployment commit is captured from `https://ctgone.com/api/health` for each candidate and becomes the commit that promotion must freeze.

## Minimum Wallet schema vs global CTG One schema

Migration `0091` is the **minimum Wallet Canary schema boundary**, not the current global CTG One schema count. CTG One can have 91 migrations or many more while remaining compatible.

Candidate validation therefore requires:

- `databaseSchemaCompatible=true` and `schema.compatible=true`;
- an observed global migration count of at least 91;
- Wallet Canary runtime minimum migration `0091` with count `91`;
- no equality requirement that the global `schema.expectedMigrationCount` be 91.

This prevents a compatible later CTG One schema from being rejected simply because the platform has continued to evolve.

## Explicit Wallet Canary runtime contract

The public health payload must expose a non-sensitive `walletCanary` attestation with:

- version `ctg-wallet-canary-runtime-v1`;
- rail `polygon` and chain ID `137`;
- default finality threshold `12` confirmations;
- preflight `ctg-wallet-canary-preflight-v1`;
- authorization `ctg-wallet-authorization-v1`;
- submission `ctg-wallet-chain-submission-v1`;
- reconciliation `ctg-wallet-chain-reconciliation-v1`;
- evidence `ctg-wallet-canary-evidence-v1`;
- minimum schema migration `0091`, name `wallet_canary_execution_guardrails_v1`, count `91`.

The health response must also identify service `ctg-one-web`, status `ok`, Render provider, branch `main`, repository `ctg_one_website`, a valid 40-character deployment SHA and a compatible observed database schema.

The normalized response is preserved as `ctg-one-health.json` and covered by the candidate SHA-256 inventory.

## Candidate manifest V3

`canary-candidate-manifest.json` records the Wallet commit, canonical origin, reviewed migration baseline and the full public runtime attestation. It also records:

- `runtimeContractAttestationRequired=true`;
- `runtimeFreezeRequiredAtPromotion=true`;
- `canonicalIdentityRequired=true`;
- `serverCanaryGuardrailsRequired=true`;
- authenticated execution preflight still required;
- `broadcastBuildGate=false`;
- `realMoneyCapable=false`;
- `promotionRequired=true`;
- `automaticDeployment=false`.

`canary-candidate-files.sha256` covers compiled output, the manifest and `ctg-one-health.json`.

## Runtime freeze boundary

A candidate is valid only against the backend state it observed. Promotion must perform a new public health request and reject the candidate if the backend commit, Wallet Canary protocol attestation, expected schema contract, observed migration count or observed latest migration changes.

This makes server runtime drift fail closed. The correct response to drift is to build a new non-broadcast candidate, not to bypass the comparison.

## Authenticated execution remains separate

Public health evidence is not execution authority. It contains no canary user, destination allowlist, amount limit, gas balance, RPC credential or kill-switch state. The workflow uses **no user token**.

The authenticated execution preflight at `/api/wallet/canary/preflight` and the existing server-side execution revalidation remain mandatory immediately before any controlled Polygon execution. A real Polygon transaction remains a separate operator action.
