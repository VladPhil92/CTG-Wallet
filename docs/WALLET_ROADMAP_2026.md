# CTG One Wallet — Development Roadmap 2026

This roadmap assumes one canonical CTG One Wallet across `ctg_one_website`, web/PWA and downloadable mobile clients. CTG One owns canonical identity, Saldo CTG and server transaction state; CTG-Wallet is the installable wallet/signing client.

## Current baseline — August 30, 2026

Completed foundations:

- canonical CTG One/Supabase product identity;
- verified Privy embedded EVM account linked to that canonical identity;
- `ctg-wallet-overview-v2` read contract;
- canonical COP authority compatibility through `legacy_wallets` / `ctg_ledger_v2`;
- server-created durable `crypto_send` intents;
- browser preflight simulation plus independent trusted CTG One simulation;
- durable `created -> authorized` transition;
- React 19, Vite 8, TypeScript 6, Capacitor 8 and Node 24.20 LTS baseline;
- PWA + Android + iOS packaging;
- Wallet V2 canonical COP journal on CTG One.

The current integrated phase implements the next durable lifecycle boundary:

`created -> authorized -> [Privy signature/broadcast] -> submitted`

The client broadcast implementation is merged only behind `VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false` by default, while the paired CTG One submission API is independently gated by `WALLET_INTENT_SUBMISSION_ENABLED`. Production activation requires a controlled canary.

## P0 — Platform modernization and deployment integrity

**Status: substantially complete; release-engineering follow-up remains.**

- React 19, Vite 8, TypeScript 6, modern test/lint stack and Capacitor 8 baseline.
- Node 24.20 LTS across CI, Android, iOS, staging and explicit release jobs.
- One package-manager convention for automation.
- Non-signing Android/iOS CI builds separated from explicit signed release workflows.
- PWA financial routes remain network-only rather than stale-cache sources.
- CTG One visual token parity and accessibility baseline.
- Reproducible dependency lockfile remains a follow-up release-engineering requirement.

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

### Completed

- server-created idempotent intents;
- exact Polygon transaction construction for POL, CTG, USDC and USDT;
- client read-only simulation;
- independent CTG One server-side trusted simulation;
- canonical verified Privy signer binding;
- durable `authorized` state;
- client authorization transport aligned so browser simulation evidence is never trusted by the server.

### Current phase — Submission V1

Paired implementation:

- **CTG-Wallet:** a dedicated signer/broadcast module is the only reviewed code allowed to call `getSigner()` / `sendTransaction()`;
- **CTG-Wallet:** a second explicit confirmation is required after authorization;
- **CTG-Wallet:** the returned tx hash is persisted before server registration;
- **CTG-Wallet:** if registration fails, recovery can only retry the same hash and a second broadcast is blocked;
- **CTG One:** `POST /api/wallet/intents/:intentId/submit` verifies the hash through trusted Polygon RPC;
- **CTG One:** the server verifies chain, signer, recipient/contract, value and calldata against the immutable authorized intent;
- **CTG One:** service-role-only `authorized -> submitted` mutation is idempotent and tx hashes are unique.

`submitted` is **not** confirmation or settlement.

### Next phase — Confirmation & reconciliation V1

After the submission canary is green:

1. watcher/indexer observes the registered hash from trusted Polygon infrastructure;
2. move `submitted -> pending_external` once externally observable;
3. apply explicit confirmation-depth policy;
4. detect dropped/replaced transactions and reorgs;
5. move to `confirmed_external` only with sufficient evidence;
6. reconcile canonical history to `reconciled` without inventing a second balance authority;
7. expose chain status identically in CTG One web and CTG-Wallet;
8. add operational alerts for stuck submissions, RPC degradation and reconciliation lag.

Retries must never double-spend or create a second external financial fact.

## P1 — Production send/receive

- Polygon first using the verified primary Privy EVM account.
- Address/chain validation, QR interoperability and human-readable confirmation.
- Approved asset registry only: native POL plus reviewed ERC-20 contracts.
- CTG token deployment metadata verified from authoritative deployment records.
- EIP-1559/chain-specific gas behavior and low-gas warnings.
- Risk/allowlist hooks where policy requires them.
- Activation requires the integrated submission + reconciliation canary, not UI readiness alone.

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
- Free COP withdrawal and user-to-user COP transfer remain outside the current release boundary.

## P1 — Investment integration

- Read participant positions, lifecycle status, settlement and payout status from CTG One Investment OS.
- Preserve contractual investment balances separately from unrestricted wallet COP.
- Add reinvestment actions only through existing controlled investment ledger/RPC boundaries.
- Keep investment release governance independent from wallet feature readiness.

## P1 — Security hardening

- Server-verified step-up/MFA policy for signing-sensitive actions.
- Native secure storage/Keychain/Keystore for device-local app-lock material.
- Privy MFA where supported and appropriate.
- Root/jailbreak/device-integrity telemetry as risk signals, never sole authorization truth.
- CSP, secure headers, dependency scanning, secret scanning and supply-chain review.
- Human-readable simulation summaries before irreversible actions.
- Formal threat model covering account takeover, SIM/email compromise, malicious dApps, clipboard attacks, phishing QR codes, replacement transactions and RPC poisoning.

## P1 — Observability and operations

- Sentry release/environment tagging for web, PWA, Android and iOS.
- Correlation IDs shared with CTG One API requests.
- Metrics for intent creation, authorization, signing failures, broadcast latency, submission registration latency, stuck hashes and reconciliation latency.
- Privacy-safe breadcrumbs; never capture seeds, private keys, full auth tokens or sensitive KYC data.
- Release health dashboards, canary evidence and rollback runbooks.

## P2 — Multi-chain expansion

Only after Polygon lifecycle and reconciliation are proven:

- Ethereum and BNB using the same verified EVM identity where valid;
- chain registry with chain IDs, explorers, confirmations and approved assets;
- per-chain indexing and reconciliation policies;
- Bitcoin remains watch-only until reviewed signing/key-management architecture exists;
- one CTG identity regardless of chain/address presentation.

## P2 — Swap architecture

- Move provider credentials and policy to CTG One server routes.
- Quote expiry, slippage, price impact, allowance and approval-risk warnings.
- Durable swap intent and transaction lifecycle.
- Permit2/approval strategy only after security review.
- Server-side allowlist for supported chains/tokens.

## P2 — Notifications

- Canonical event-driven notifications for deposits, submissions, confirmations, investments and security events.
- Push registration per device.
- Deep links into exact wallet activity items.
- Notification delivery is never source of truth; opening the app revalidates canonical state.

## P2 — UX/design-system convergence

- Shared CTG One design-token contract and visual regression tests.
- Responsive web layout plus native-safe-area behavior.
- WCAG keyboard/focus/motion/color-contrast coverage.
- Consistent terminology across CTG One web and CTG-Wallet.
- Skeleton/degraded/offline states that never display stale financial data as live.
- Spanish/English localization governance.

## P2 — Native product maturity

- Deep links / universal links / Android App Links.
- Biometric app unlock backed by native secure storage.
- Push permissions and device registration.
- App lifecycle lock and privacy protections for sensitive views.
- Store metadata, privacy manifests, permission review and staged rollout channels.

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
