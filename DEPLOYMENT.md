# CTG One Wallet — Deployment Runbook

This repository ships the installable CTG One Wallet client as web/PWA plus Capacitor Android and iOS applications. The canonical financial/identity backend remains `ctgone.com` / `ctg_one_website`.

## Runtime baseline

- Node.js `24.20.0` LTS
- npm 11 on the reviewed Node 24 CI image
- Java 21 for Android
- Xcode/macOS runner for iOS
- Capacitor 8

Run the complete local quality gate before producing any artifact:

```bash
npm install
npm run check
npm run test:e2e
```

## Environment model

Start from `.env.example`.

`VITE_CTG_ONE_BASE_URL=https://ctgone.com` identifies the canonical CTG One backend/web authority.

All `VITE_*` variables are public bundle values. Never place service-role keys, private provider secrets, signing keys, bank credentials or treasury keys in them. Server-secret integrations belong behind CTG One APIs.

Canonical account authentication requires the CTG One Supabase public configuration (`VITE_CTG_ONE_SUPABASE_URL` plus the publishable/anon key). A staging deployment without those values is invalid even if the static bundle builds successfully.

Before configuring a production CTG token address, verify it independently against the authoritative deployment record.

## Legacy Vercel deployment — do not promote

The historical Vercel project `ctg-one-wallet` contains deployments from the February/March 2026 development line. The inspected production deployment was built from commit `58a4c58e16ffdadd5a380db824e72e137395d1d3` (`feat: Phase 4 - fiat experience (Nequi-style)`). That source predates canonical CTG One/Supabase identity convergence, durable wallet intents, trusted server authorization/reconciliation and Canary Readiness.

That deployed commit also retained the historical local-lock bypass:

```ts
if (!hasPin()) { unlock(); return true }
```

and used a fictitious `demo` fallback for biometric credential namespacing. It must therefore be treated only as legacy evidence, never as a financial release candidate or rollback target.

The historical account-auth story has two distinct periods:

1. an early demo adapter accepted login without validating real account credentials;
2. later Vercel builds used real Privy authentication, but the missing-PIN local unlock bypass remained.

Current releases must pass `scripts/test-auth-regression-boundary.mjs`, which prohibits those demo/bypass patterns and requires canonical Supabase credential/session validation plus fail-closed local PIN behavior.

## Web/PWA

Production build:

```bash
npm run build
npm run preview
```

Output is written to `dist/`.

The PWA caches static shell assets but wallet/auth/investment API paths are network-only. Do not change that policy to cache live financial payloads without an explicit security/data-freshness review.

### Staging

Use the GitHub Actions workflow **Deploy Web Staging**. It is deliberately manual (`workflow_dispatch`) so a repository merge cannot publish to an external environment without an explicit deployment action.

Required GitHub environment/secrets:

- `VERCEL_TOKEN`
- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`
- `VITE_PRIVY_APP_ID`
- `VITE_CTG_ONE_SUPABASE_URL`
- `VITE_CTG_ONE_SUPABASE_PUBLISHABLE_KEY`

The staging workflow must keep both money-movement build gates explicitly closed:

```env
VITE_CANONICAL_WALLET_CANARY_BUILD=false
VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false
```

The workflow builds through Vercel's prebuilt path with explicit build-time variables, records the generated Preview Deployment as GitHub environment `staging`, and writes the exact Git SHA plus preview URL to the workflow summary. This prevents the deployed bundle from silently inheriting stale Vercel project build values.

A fixed `ctg-wallet-staging.vercel.app` alias is not currently provisioned on the Vercel project and is therefore not a release invariant. Until a dedicated staging domain is explicitly created and verified, the canonical staging URL is the generated Vercel Preview URL recorded by the successful GitHub Deployment.

A staging artifact is acceptable only when it is built from the current reviewed Git SHA, canonical auth is configured, CI is green, and no real-broadcast canary flags are enabled. Never use `ctg-one-wallet.vercel.app` as proof that the current wallet code has been deployed.

## Android validation

`Android Build` runs on pull requests and relevant `master` changes. It:

1. installs with Node 24.20;
2. builds the web bundle;
3. runs `cap sync android`;
4. builds an unsigned/debug APK with Java 21;
5. uploads the APK as a short-lived CI artifact.

No signing material is required for this validation path.

## Android signed release

`Android Release` is manual only.

Required repository/environment secrets:

- `KEYSTORE_BASE64`
- `KEYSTORE_PASSWORD`
- `KEY_ALIAS`
- `KEY_PASSWORD`
- public runtime configuration such as `VITE_PRIVY_APP_ID` / RPC values as required by the release

The job validates signing configuration, runs the quality gate, builds/syncs the web layer, produces the signed AAB and removes temporary signing files afterward.

Store upload should remain a separate explicitly approved step until automated Play Console promotion has its own protected environment and staged rollout policy.

## iOS validation

`iOS Build` runs on pull requests and relevant `master` changes. It builds the simulator target with `CODE_SIGNING_ALLOWED=NO`, so normal CI does not require distribution certificates.

This catches web build, Capacitor sync, CocoaPods and Xcode compilation problems before release.

## iOS signed release

`iOS Release` is manual only.

Required secrets:

- `BUILD_CERTIFICATE_BASE64`
- `P12_PASSWORD`
- `KEYCHAIN_PASSWORD`
- `BUILD_PROVISION_PROFILE_BASE64`
- `APPLE_TEAM_ID`
- public runtime configuration needed by the app bundle

The workflow imports temporary signing material, archives/exports an IPA, uploads it as an artifact and deletes its temporary keychain.

Automated App Store Connect upload should be added only through a maintained upload mechanism, a protected production environment and an explicit release/approval gate.

## Release sequence

For a production candidate:

1. synchronize the branch with current `master`;
2. confirm the paired CTG One API/read-contract version and required server deployment are already compatible;
3. run repository CI and Android/iOS validation builds;
4. verify no unresolved PR review threads remain;
5. merge to `master`;
6. verify post-merge CI on the exact merge SHA;
7. deploy web staging with both canary/broadcast flags false;
8. verify a wrong account password is rejected by canonical Supabase auth;
9. verify a first authenticated device is forced through PIN creation + confirmation and cannot auto-unlock when no PIN exists;
10. verify logout/session invalidation prevents wallet access;
11. verify canonical CTG One wallet identity gate and read model;
12. only after those checks, consider a separately approved canary artifact;
13. generate signed Android/iOS artifacts explicitly;
14. use store internal/test channels before broader rollout;
15. monitor errors, auth/link failures, RPC degradation and transaction reconciliation before promotion.

## Rollback principles

Web/PWA can roll back only to a previous known-good deployment that passed the current authentication and wallet security gates. The historical Vercel Phase 4 deployment is explicitly excluded from rollback eligibility.

A rollback must preserve API compatibility with the current CTG One backend. Native app releases cannot be recalled instantly from installed devices. Therefore canonical APIs must remain backward compatible for supported app versions, and irreversible wallet migrations must never depend on a single client release being universally installed.

If an identity migration detects a different legacy Privy/EVM address, stop the migration for operator review. Never recover by silently creating a new canonical wallet.

## Production readiness blockers still tracked

A successful build is not a financial release gate. Money-moving features also need canonical identity, durable idempotent intents, signer authorization, external tx/reference capture, reconciliation, failure/retry behavior, observability and security review. See `docs/WALLET_ROADMAP_2026.md`.
