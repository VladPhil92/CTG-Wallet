# CTG One Wallet — Development Roadmap 2026

This roadmap assumes one canonical CTG One Wallet across `ctg_one_website`, web/PWA and downloadable mobile clients.

## Current baseline

Completed foundations include Privy embedded-wallet support, multi-chain client services, Polygon/CTG ecosystem reads, PWA packaging, Capacitor Android/iOS projects, canonical identity guards, and the `ctg-wallet-overview-v2` read contract shared with CTG One.

The next work is not to add isolated features. It is to turn existing capabilities into a coherent, observable, reconciled and production-safe wallet platform.

## P0 — Platform modernization and deployment integrity

- React 19, Vite 8, TypeScript 6, modern test/lint stack and Capacitor 8 baseline.
- Node 22.22.0 across CI, Android, iOS and release jobs.
- One package-manager convention for automation.
- Non-signing Android/iOS CI builds separated from explicit signed release workflows.
- PWA financial routes remain network-only rather than stale-cache sources.
- CTG One visual token parity and accessibility baseline.
- Reproducible dependency lockfile as a follow-up release-engineering requirement.

## P0 — Canonical auth and identity cutover

- Supabase/CTG user UUID becomes the only product user identity.
- Privy becomes the linked wallet/key provider instead of an independent product login identity.
- Preserve every verified legacy embedded EVM address.
- Add explicit migration stop conditions for duplicate CTG users, Privy users or wallet addresses.
- Complete mobile session refresh, logout and revocation behavior against the CTG One backend.

## P0 — Durable transaction engine

Replace local-only optimistic transaction authority with a canonical lifecycle:

`intent -> authorization -> broadcast/provider -> tx hash/reference -> reconciliation -> history`

Required work:

- server-created idempotent intents;
- chain-aware fee estimation and simulation;
- transaction hash registered immediately after broadcast;
- chain confirmations and reorg-aware reconciliation;
- explicit pending/confirmed/failed/replaced states;
- retry policy that never double-spends or duplicates ledger facts;
- unified activity surfaced identically on web and mobile.

## P1 — Production send/receive

- Polygon first using the verified primary Privy EVM account.
- Address checksum/chain validation, QR interoperability and human-readable confirmation.
- Allowlist/denylist and risk hooks where policy requires them.
- Native POL plus approved ERC-20 registry.
- CTG token deployment metadata verified from authoritative deployment records.
- EIP-1559/chain-specific gas behavior and low-gas warnings.

## P1 — Portfolio and pricing

- Canonical portfolio sections: COP, digital assets, investments and rewards.
- Never commingle authorities into a synthetic ledger balance.
- Optional derived valuation labeled as market estimate with timestamp and quote currency.
- Server/cache strategy for public prices to avoid API-key exposure and rate-limit instability.
- Historical performance charts with clear separation between asset quantity and derived fiat valuation.

## P1 — COP rails

- Reuse CTG One bank/Bre-B reconciliation rather than inventing a second mobile banking ledger.
- Per-rail enablement instead of global all-or-nothing payment configuration.
- Proof upload and transaction references bound to authenticated canonical users.
- Receipt remains pending until independent reconciliation.
- Deposit status visible in the same canonical history as blockchain activity.

## P1 — Investment integration

- Read participant positions, lifecycle status, settlement and payout status from CTG One Investment OS.
- Preserve contractual investment balances separately from unrestricted wallet COP.
- Add reinvestment actions only through the existing controlled investment ledger/RPC boundaries.
- Keep investment release governance independent from wallet feature readiness.

## P1 — Security hardening

- Replace browser-only WebAuthn assumptions with server-verified challenge/assertion flows where used for financial authorization.
- Use native secure storage/Keychain/Keystore for device-local secrets and app-lock material.
- Privy MFA for signing-sensitive actions.
- Root/jailbreak/device-integrity telemetry as risk signals, never sole authorization truth.
- CSP, secure headers, dependency scanning, secret scanning and supply-chain review.
- Transaction simulation / human-readable signing summaries before irreversible actions.
- Formal threat model covering account takeover, SIM/email compromise, malicious dApps, clipboard attacks, phishing QR codes and transaction replacement.

## P1 — Observability and operations

- Sentry release/environment tagging for web, PWA, Android and iOS.
- Correlation IDs shared with CTG One API requests.
- Metrics for login/link failures, RPC degradation, signing failures, broadcast latency and reconciliation latency.
- Privacy-safe breadcrumbs; never capture seeds, private keys, full auth tokens or sensitive KYC data.
- Release health dashboards and rollback runbooks.

## P2 — Multi-chain expansion

- Ethereum and BNB using the same verified EVM identity where valid.
- Chain registry owned by a single module with chain IDs, explorers, confirmations and approved assets.
- Per-chain indexing and reconciliation policies.
- Bitcoin remains watch-only until a reviewed signing/key-management architecture exists.
- Avoid presenting multiple addresses/chains as separate CTG product identities.

## P2 — Swap architecture

- Move 0x/provider credentials and policy to CTG One server routes.
- Quote expiry, slippage, price impact, allowance and approval-risk warnings.
- Durable swap intent and tx lifecycle.
- Permit2/approval strategy only after security review.
- Server-side allowlist for supported chains/tokens.

## P2 — Notifications

- Canonical event-driven notifications for deposits, confirmations, investment lifecycle and security events.
- Push notification registration per device.
- Deep links into exact wallet activity items.
- Notification delivery must never be the source of truth; opening the app revalidates canonical state.

## P2 — UX/design-system convergence

- Shared CTG One design-token contract and visual regression tests.
- Responsive web layout plus native-safe-area behavior.
- WCAG keyboard/focus/motion and color-contrast coverage.
- Consistent terminology: Wallet, Cuenta CTG, Digital Assets, Investments, Activity, Identity.
- Skeleton/degraded/offline states that never display stale financial data as live.
- Localization governance for Spanish and English.

## P2 — Native product maturity

- Deep links / universal links / Android App Links.
- Biometric app unlock backed by native secure storage.
- Push notification permissions and device registration.
- App lifecycle lock, screenshot/privacy protection for sensitive views where appropriate.
- Store metadata, privacy manifests, permissions review, semantic app versioning and staged rollouts.
- Internal testing channels before public store release.

## P3 — Advanced wallet capabilities

Only after the canonical transaction/security foundation is proven:

- account abstraction / smart accounts where they materially improve UX;
- sponsored gas with explicit policy limits;
- recovery/social recovery models;
- hardware/external wallet connection;
- WalletConnect/dApp connectivity with strict permissions;
- on-chain staking/rewards/booking write flows;
- advanced fraud/risk scoring;
- travel/hospitality/payment integrations across the CTG ecosystem.

## Release gates

A feature is not production-ready solely because the UI works. Each money-moving capability should require: canonical identity, authorization policy, idempotent intent, authoritative external reference, reconciliation, auditability, failure/retry coverage, mobile/web parity where applicable, observability, security review and green CI/release evidence.
