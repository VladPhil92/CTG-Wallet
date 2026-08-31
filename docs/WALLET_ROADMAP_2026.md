# CTG One Wallet — Development Roadmap 2026

This roadmap assumes one canonical CTG One Wallet across `ctg_one_website`, web/PWA and downloadable mobile clients. CTG One owns canonical identity, Saldo CTG and authoritative server transaction state; CTG-Wallet is the installable wallet/signing client.

## Current baseline — August 30, 2026

Completed foundations:

- canonical CTG One/Supabase product identity;
- verified Privy embedded EVM account linked to that canonical identity;
- `ctg-wallet-overview-v2` read contract;
- canonical COP authority compatibility through `legacy_wallets` / `ctg_ledger_v2`;
- server-created durable `crypto_send` intents;
- browser preflight simulation plus independent trusted CTG One simulation;
- durable `created -> authorized` transition;
- CTG One migration `0088_wallet_chain_reconciliation_v1` with durable hash registration and trusted Polygon reconciliation;
- React 19, Vite 8, TypeScript 6, Capacitor 8 and Node 24.20 LTS baseline;
- PWA + Android + iOS packaging;
- Wallet V2 canonical COP journal on CTG One.

The integrated lifecycle is now structurally implemented as:

`created -> authorized -> [Privy signature/broadcast] -> submitted -> pending_external -> confirmed_external -> reconciled`

A trusted failure path can move chain reconciliation to `failed`. Public client broadcast remains closed by `VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false` until a controlled canary proves the complete lifecycle against the deployed CTG One environment.

## P0 — Platform modernization and deployment integrity

**Status: substantially complete; release-engineering hardening remains.**

- React 19, Vite 8, TypeScript 6, modern test/lint stack and Capacitor 8 baseline.
- Node 24.20 LTS across CI, Android, iOS, staging and explicit release jobs.
- One npm-based package-manager convention for automation.
- Non-signing Android/iOS CI builds separated from explicit signed release workflows.
- PWA financial routes remain network-only rather than stale-cache sources.
- CTG One visual token parity and accessibility baseline.
- A reproducible committed dependency lockfile remains a release-engineering follow-up if the repository continues to use `npm install` instead of a lockfile-backed `npm ci` policy.

## P0 — Canonical auth and identity cutover

**Status: canonical boundary established; production identity-link rollout remains gated.**

- Supabase/CTG user UUID is the product user identity.
- Privy is the linked wallet/key provider instead of an independent financial identity.
- Preserve every verified legacy embedded EVM address.
- Duplicate CTG users, Privy identities or wallet addresses fail closed.
- Mobile session refresh/logout/revocation continues to use CTG One authority.

## P0 — Durable transaction engine

Canonical lifecycle:

`intent -> authorization -> broadcast -> submitted -> pending_external -> confirmed_external -> reconciled`

### Completed contract layers

- server-created idempotent intents;
- exact Polygon transaction construction for POL, CTG, USDC and USDT;
- client read-only simulation;
- independent CTG One server-side trusted simulation;
- canonical verified Privy signer binding;
- durable `authorized` state;
- client authorization transport aligned so browser simulation evidence is never trusted by the server;
- client signer/broadcast isolated to one reviewed module;
- same-hash recovery persisted before server registration;
- CTG One service-role-only hash registration through `ctg-wallet-chain-submission-v1`;
- CTG One trusted chain observation through `ctg-wallet-chain-reconciliation-v1`;
- server-derived transaction/receipt evidence, confirmation count and SHA-256 reconciliation digest;
- safe default Polygon confirmation threshold of 12 on the server.

### Current phase — Canary & operationalization

The transaction-state model no longer needs a parallel submission implementation. The current work package is proving and operating the existing integrated lifecycle safely:

1. verify the target CTG One deployment is running migration `0088_wallet_chain_reconciliation_v1` or a compatible later schema;
2. keep `VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false` in general release builds;
3. execute a tightly scoped Polygon canary with a verified canonical Privy account;
4. prove `created -> authorized -> broadcast -> submitted` with the exact hash preserved before registration;
5. call server `/reconcile` without client-supplied tx evidence;
6. observe `pending_external`, `confirmed_external`, `reconciled` or a fail-closed `failed` result;
7. verify no duplicate broadcast is possible after a tx hash exists;
8. verify canonical history/read models surface the same final lifecycle state;
9. collect correlation IDs, latency metrics and rollback evidence before public enablement.

`submitted` remains an unconfirmed hash binding, not settlement.

## P1 — Production send/receive

**Status: implementation available behind rollout gate; production enablement pending canary.**

- Polygon first using the verified primary Privy EVM account.
- Address/chain validation and explicit second confirmation before signing.
- Approved asset registry only: native POL plus reviewed CTG/USDC/USDT contracts.
- Same-hash registration recovery; no automatic rebroadcast after a returned hash.
- Trusted server reconciliation for transaction/receipt/finality evidence.
- Add QR interoperability and human-readable transaction simulation summary.
- Verify CTG token deployment metadata from authoritative deployment records before any environment override.
- Add chain-specific gas diagnostics and low-gas warnings.
- Add risk/allowlist hooks where product policy requires them.
- Public activation requires green integrated canary evidence, not UI readiness alone.

## P1 — Reconciliation operations and observability

**Next highest-priority engineering package after canary.**

- correlation IDs shared across create/authorize/submit/reconcile calls;
- Sentry release/environment tagging for web, PWA, Android and iOS;
- metrics for intent creation, authorization latency, signing failures, broadcast latency, registration latency and reconciliation latency;
- dashboards/alerts for hashes stuck in `submitted`, long-lived `pending_external`, RPC degradation and reconciliation errors;
- explicit operational handling for transaction replacement, drops and reorg observations;
- canonical history presentation for `submitted`, `pending_external`, `confirmed_external`, `reconciled` and `failed`;
- privacy-safe breadcrumbs; never capture seeds, private keys, full auth tokens or sensitive KYC data;
- canary evidence bundle and rollback runbook.

## P1 — Security hardening

- server-verified step-up/MFA policy for signing-sensitive actions;
- native secure storage/Keychain/Keystore for device-local app-lock material;
- Privy MFA where supported and appropriate;
- root/jailbreak/device-integrity telemetry as risk signals, never sole authorization truth;
- CSP, secure headers, dependency scanning, secret scanning and supply-chain review;
- human-readable simulation summaries before irreversible actions;
- formal threat model covering account takeover, SIM/email compromise, malicious dApps, clipboard attacks, phishing QR codes, replacement transactions and RPC poisoning.

## P1 — Portfolio and pricing

- canonical portfolio sections: COP, digital assets, investments and rewards;
- never commingle authorities into a synthetic ledger balance;
- optional derived valuation labeled as market estimate with timestamp and quote currency;
- server/cache strategy for public prices to avoid API-key exposure and rate-limit instability;
- historical performance charts with clear separation between asset quantity and derived fiat valuation.

## P1 — COP rails

- reuse CTG One bank/Bre-B reconciliation rather than inventing a second mobile banking ledger;
- per-rail enablement instead of global all-or-nothing payment configuration;
- proof upload and transaction references bound to authenticated canonical users;
- receipt remains pending until independent reconciliation;
- deposit status visible in the same canonical history as blockchain activity;
- free COP withdrawal and user-to-user COP transfer remain outside the current release boundary.

## P1 — Investment integration

- read participant positions, lifecycle status, settlement and payout status from CTG One Investment OS;
- preserve contractual investment balances separately from unrestricted wallet COP;
- add reinvestment actions only through existing controlled investment ledger/RPC boundaries;
- keep investment release governance independent from wallet feature readiness.

## P2 — Multi-chain expansion

Only after Polygon lifecycle and reconciliation are proven in production:

- Ethereum and BNB using the same verified EVM identity where valid;
- chain registry with chain IDs, explorers, confirmation policies and approved assets;
- per-chain indexing and reconciliation policies;
- Bitcoin remains watch-only until reviewed signing/key-management architecture exists;
- one CTG identity regardless of chain/address presentation.

## P2 — Swap architecture

- move provider credentials and policy to CTG One server routes;
- quote expiry, slippage, price impact, allowance and approval-risk warnings;
- durable swap intent and transaction lifecycle;
- Permit2/approval strategy only after security review;
- server-side allowlist for supported chains/tokens.

## P2 — Notifications

- canonical event-driven notifications for deposits, submissions, confirmations, investments and security events;
- push registration per device;
- deep links into exact wallet activity items;
- notification delivery is never source of truth; opening the app revalidates canonical state.

## P2 — UX/design-system convergence

- shared CTG One design-token contract and visual regression tests;
- responsive web layout plus native-safe-area behavior;
- WCAG keyboard/focus/motion/color-contrast coverage;
- consistent terminology across CTG One web and CTG-Wallet;
- skeleton/degraded/offline states that never display stale financial data as live;
- Spanish/English localization governance.

## P2 — Native product maturity

- deep links / universal links / Android App Links;
- biometric app unlock backed by native secure storage;
- push permissions and device registration;
- app lifecycle lock and privacy protections for sensitive views;
- store metadata, privacy manifests, permission review and staged rollout channels.

## P3 — Advanced wallet capabilities

Only after the canonical transaction/security foundation is proven:

- account abstraction / smart accounts;
- sponsored gas with explicit policy limits;
- recovery/social recovery models;
- hardware/external wallet connection;
- WalletConnect/dApp connectivity with strict permissions;
- on-chain staking/rewards/booking write flows;
- advanced fraud/risk scoring;
- travel/hospitality/payment integrations across the CTG ecosystem.

## Release gates

A money-moving feature is not production-ready because the UI compiles. Production activation requires, at minimum: canonical identity, server authorization policy, idempotent intent, reviewed signer provenance, authoritative tx hash/reference, same-hash recovery, trusted external verification, confirmation/reorg handling, reconciliation, auditability, observability, green CI, controlled canary evidence and explicit rollback criteria.
