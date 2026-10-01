# CTG Wallet — Canary Candidate Operational Validation V3

## Objective

Produce a reviewed **non-broadcast** Polygon canary candidate that can be promoted only while both the canonical CTG One backend runtime and the certified CTG Wallet client execution surface remain tied to the exact Wallet `master` SHA used to build the candidate.

The candidate proves the exact Wallet `master` SHA, canonical `https://ctgone.com` origin, Wallet Canary protocol contract, live Render deployment commit, observed database state, and the immutable client runtime attestation generated from the reviewed source tree. It does not authorize execution, does not deploy, and **does not sign or broadcast**.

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

## Exact-master client runtime attestation

Before the candidate bundle is produced, the workflow runs the same runtime-manifest writer used by the controlled Vercel stabilization path and writes `wallet-runtime-candidate.json`.

That evidence must identify:

- `ctg-wallet-runtime-v1` as the runtime manifest contract;
- `ctg-wallet-runtime-attestation-v1` as the attestation contract;
- the exact Wallet `master` SHA as `gitCommitSha`;
- branch `master`;
- environment `production`;
- canonical CTG One origin `https://ctgone.com`;
- `canaryBuild=true` and `broadcast=false`;
- execution profile `production-non-broadcast`;
- `realMoneyCapable=false`.

The attestation also hashes the critical execution surface with SHA-256. The protected inventory includes the Vercel deployment policy, runtime-manifest writer, Send screen, canonical Privy identity resolver, server execution revalidation client, broadcast implementation, final execution-readiness certificate and same-hash submission recovery path.

The workflow independently recomputes both the ordered aggregate digest of that critical execution surface and the complete runtime attestation digest. Any mismatch fails closed before the candidate bundle can be uploaded.

## Candidate manifest V3

`canary-candidate-manifest.json` records the Wallet commit, canonical origin, reviewed migration baseline and the full public server runtime attestation. It additionally records a mandatory `clientRuntimeAttestation` summary pointing to `wallet-runtime-candidate.json`, including:

- runtime and attestation contract versions;
- exact client Git SHA and `master` branch binding;
- `production-non-broadcast` execution profile;
- `realMoneyCapable=false`;
- candidate and broadcast capability-gate state;
- critical-source aggregate SHA-256;
- complete runtime attestation SHA-256.

The manifest also records:

- `runtimeContractAttestationRequired=true`;
- `runtimeFreezeRequiredAtPromotion=true`;
- `canonicalIdentityRequired=true`;
- `serverCanaryGuardrailsRequired=true`;
- authenticated execution preflight still required;
- `broadcastBuildGate=false`;
- `realMoneyCapable=false`;
- `promotionRequired=true`;
- `automaticDeployment=false`.

`canary-candidate-files.sha256` covers compiled output, the manifest, `ctg-one-health.json` and `wallet-runtime-candidate.json`. Therefore the candidate artifact cannot silently substitute a different client runtime attestation after certification.

## Runtime freeze boundary

A candidate is valid only against the backend state and client source boundary it observed. Promotion must perform a new public health request and reject the candidate if the backend commit, Wallet Canary protocol attestation, expected schema contract, observed migration count or observed latest migration changes.

The candidate-side client evidence is already tied to the exact Wallet commit and critical source hashes. A later promotion phase must compare the broadcast-capable build against this certified client boundary before real-money execution is allowed.

This makes runtime drift fail closed. The correct response to drift is to build a new non-broadcast candidate, not to bypass the comparison.

## Authenticated execution remains separate

Public health evidence and client attestation are not execution authority. They contain no canary user, destination allowlist, amount limit, gas balance, RPC credential or kill-switch state. The workflow uses **no user token**.

The authenticated execution preflight at `/api/wallet/canary/preflight` and the existing server-side execution revalidation remain mandatory immediately before any controlled Polygon execution. A real Polygon transaction remains a separate operator action.
