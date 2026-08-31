# CTG Wallet — Canary Candidate Operational Validation V1

## Objective

Produce a reviewed **non-broadcast** Polygon canary candidate that is useful as promotion evidence without becoming a money-movement artifact.

The candidate proves what Wallet source was built, which canonical CTG One origin it targets, which server contract baseline was reviewed, and what the public CTG One runtime reported at candidate-build time. It does not authorize execution.

## Canonical origin

The candidate is hard-pinned to `https://ctgone.com` and the canonical CTG One Supabase project.

The workflow accepts no alternative backend URL. A manually supplied HTTPS origin is not sufficient evidence of CTG One identity and is intentionally rejected by removing the origin input entirely.

## Three evidence layers

### 1. Wallet and server source provenance

The artifact records the exact Wallet `master` SHA used for the build and a reviewed CTG One source baseline.

The reviewed CTG One source baseline for this phase is:

- repository: `VladPhil92/ctg_one_website`;
- ref: `main`;
- reviewed commit: `c42d436a25863019e653fefab4140733b3e0ff98`;
- required migration: migration `0091` (`wallet_canary_execution_guardrails_v1`);
- migration file: `supabase/migrations/20260831050000_0091_wallet_canary_execution_guardrails_v1.sql`;
- reviewed migration blob: `53fe0e0709ade188bf8d1f124d8a784f2f4da178`.

This refreshed baseline includes the production identity-boundary hardening required by the controlled CTG One → Privy activation while retaining migration `0091` as the financial canary guardrail boundary. The source baseline documents the contract reviewed for compatibility. It is not a claim that a merge is deployed.

### 2. Public runtime compatibility evidence

Before spending time building the candidate, the workflow requests the public, no-store `https://ctgone.com/api/health` endpoint and fails closed unless all required production evidence is present.

The response must report:

- service identity `ctg-one-web`;
- runtime status `ok`;
- `databaseSchemaCompatible=true`;
- schema compatibility `true`;
- 91 migrations as the expected schema count;
- expected migration `0091`;
- provider `render`;
- a valid 40-character Render deployment commit;
- branch `main`;
- a deployment repository identifying `ctg_one_website`.

The normalized public response is stored as `ctg-one-health.json` inside the candidate. The manifest records the same deployment SHA and compatibility facts, and the SHA-256 inventory covers both the runtime evidence and the manifest.

If CTG One is degraded, reports an incompatible schema, expects another migration, lacks a deployment commit, or does not identify the canonical deployment, candidate construction stops. This is a fail closed compatibility gate.

### 3. Authenticated execution readiness remains separate

Public health evidence is deliberately not an execution credential. It does not prove a particular user, verified Privy wallet, Polygon gas balance, allowlisted asset/amount/destination or server execution mode.

The authenticated execution preflight at `/api/wallet/canary/preflight` remains mandatory later, immediately before any controlled execution path. The existing execution revalidation and migration-0091 guardrails remain authoritative.

The candidate workflow uses no user token and does not receive server-only canary guardrail values.

## Candidate build boundary

The candidate build sets:

- `VITE_PRIVY_JWT_AUTH_ENABLED=true` so Privy remains subordinate to canonical CTG One identity;
- `VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED=true` so only the trusted explicit identity link is usable;
- `VITE_CANONICAL_WALLET_CANARY_BUILD=true` so the reviewed canary UX and provenance paths are present;
- `VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false` so the artifact cannot broadcast;
- the canonical CTG One Supabase public configuration;
- Polygon as the network;
- the canonical CTG One origin;
- the exact Wallet build commit.

The workflow rejects missing client configuration and rejects any `sb_secret_` Supabase key before building. The candidate does not deploy, does not sign or broadcast, does not activate CTG One execution mode and does not configure a canary user, asset, maximum amount or approved destination.

## Candidate manifest V2

`canary-candidate-manifest.json` records:

- Wallet repository, exact commit and `master` source ref;
- canonical CTG One origin;
- Polygon chain ID `137`;
- protocol versions;
- reviewed CTG One source baseline and migration blob;
- public runtime deployment/schema evidence;
- migration `0091` and expected count `91`;
- `canonicalIdentityRequired=true`;
- explicit requirement for authenticated execution preflight;
- `broadcastBuildGate=false`;
- `realMoneyCapable=false`;
- `promotionRequired=true`;
- `automaticDeployment=false`.

## Integrity

After the manifest and `ctg-one-health.json` are attached, the workflow creates `canary-candidate-files.sha256` over every candidate file except the inventory itself.

Promotion must reject an expired artifact, a different Wallet commit, a different workflow path, a different origin, a V1 manifest, missing runtime evidence or any SHA-256 mismatch.

## Promotion boundary

A successful candidate is evidence for the next operator review only. It does not authorize execution and it does not make public crypto send live.

The real-broadcast canary build remains a separate workflow requiring the exact successful candidate run, the same Wallet commit, explicit operator acknowledgement and candidate integrity/runtime-evidence validation. Even that build does not deploy automatically.

Immediately before a future real Polygon transaction, CTG One must still pass the authenticated execution preflight and server-side revalidation with migration 0091 guardrails in force.

If the candidate gate fails, correct the CTG One deployment/schema or Wallet source contract first and produce a new candidate. Do not bypass the gate and do not promote a stale artifact.
