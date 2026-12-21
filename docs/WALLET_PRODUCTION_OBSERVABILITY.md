# CTG One Wallet — Production Observability V1

## Scope

This phase adds operational visibility to the already reviewed Polygon transaction lifecycle without changing financial authority, transaction construction, signing policy, reconciliation policy or rollout gates.

Observed lifecycle boundaries:

`intent_create -> provider_preflight -> authorize -> execution_revalidation -> client_provenance -> broadcast -> submit -> reconcile -> evidence`

The existing public release gates remain fail-closed:

- `VITE_CANONICAL_WALLET_CANARY_BUILD=false`
- `VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false`

This phase does **not** activate public send, run a real-money canary, alter CTG One server configuration or move funds.

## Telemetry contract

Wallet lifecycle telemetry is deliberately metadata-only. The client may emit:

- reviewed lifecycle stage;
- started / succeeded / failed outcome;
- elapsed milliseconds;
- HTTP status code for the canonical CTG One boundary;
- sanitized uppercase application error code;
- release, environment and delivery surface tags.

No request/response bodies are inspected by the observability layer. It must never emit or inspect:

- authentication headers, access tokens, cookies or request bodies;
- response bodies;
- canonical user IDs, emails or KYC data;
- wallet addresses or destination addresses;
- transaction hashes, calldata or external references;
- asset quantities, fiat amounts, balances or prices;
- private keys, seeds, recovery material or signing payloads.

The network observer delegates the original request unchanged and classifies only the CTG One origin, HTTP method and static route shape. Dynamic intent path segments are never attached to Sentry data.

## Sentry runtime policy

Runtime configuration uses the existing public `VITE_SENTRY_DSN` and adds deterministic release metadata:

- environment: `VITE_SENTRY_ENVIRONMENT` with Vite mode fallback;
- release: `ctg-wallet@<app-version>+<reviewed-40-char-git-sha>` when a reviewed build SHA is present;
- surface: `web`, `pwa`, `android` or `ios` from the Capacitor/runtime boundary;
- canary/broadcast gate values as non-sensitive boolean tags.

Financial surfaces are replay-free:

- session replay sample rate is `0`;
- error replay sample rate is `0`;
- default PII collection is disabled;
- generic fetch/XHR/console breadcrumbs are dropped;
- request metadata, user objects and arbitrary event extras are removed before send.

The explicit `ctg.wallet.lifecycle` spans and breadcrumbs are the supported diagnostic channel.

Trace sampling is decided by `walletTracesSampler`: send lifecycle spans
(`ctg.wallet.<stage>`) are always kept because they are rare and are the evidence
needed for a controlled canary; identity spans (`ctg.wallet.identity.*`, which
include the frequently refreshed overview read) and everything else stay at the
20 % default; a parent's sampling decision is always inherited.

## Release provenance

Manual staging, Android release and iOS release workflows embed `${{ github.sha }}` as `VITE_CTG_WALLET_BUILD_COMMIT` and set a Sentry environment. The DSN may remain empty; observability must never become a prerequisite for wallet correctness or release safety.

General release workflows explicitly keep both canary and broadcast gates false. Enabling Sentry does not grant signer access and cannot bypass CTG One server authorization.

## Operational queries

The first dashboard/alert layer should group by:

- `ctg.wallet.stage`;
- `ctg.wallet.surface`;
- `environment`;
- `release`;
- `ctg.wallet.error_code`;
- HTTP status for server failures.

Recommended initial signals:

1. p50/p95 duration by lifecycle stage and release;
2. count/rate of `WALLET_UPSTREAM_SERVER_ERROR` and `WALLET_NETWORK_REQUEST_FAILED`;
3. broadcast failure rate by release/surface;
4. reconciliation 5xx/network failure rate;
5. evidence retrieval 5xx/network failure rate after terminal canaries.

`submitted` and `pending_external` age still require canonical server-side metrics because the browser is not the source of truth for durable state.

## Rollback

This tranche is operationally reversible without touching financial state:

1. leave both wallet execution gates false;
2. remove/disable `VITE_SENTRY_DSN` to stop client delivery immediately;
3. revert the observability release if instrumentation causes a client regression;
4. do not alter or replay any transaction because of telemetry failure.

Observability failure is never a reason to sign again, rebroadcast, mutate an intent or synthesize reconciliation evidence.

## Exit criteria for the next tranche

Production Observability V1 is complete when:

- static privacy/safety invariants pass in `npm run test:platform`;
- lint, TypeScript, unit tests and production build are green;
- staging/native workflows embed immutable release provenance while execution gates stay false;
- no observed boundary reads request or response payloads;
- the reviewed broadcast boundary emits only safe stage/result/latency diagnostics.

After this lands, the next operational tranche is server/client correlation and durable stuck-state alerting, followed by the controlled Polygon canary. Public send remains gated until integrated canary evidence is green.
