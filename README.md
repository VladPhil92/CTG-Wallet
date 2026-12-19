# CTG One Wallet

**Canonical installable wallet client for the CTG One ecosystem — web, PWA, Android and iOS.**

CTG One Wallet is the mobile/Web3 client of the wallet platform exposed through `ctgone.com`. The product target is one CTG identity, one Saldo CTG experience and one normalized activity history while preserving the correct authority for each asset class.

Master release plan: [development and market readiness](docs/MASTER_DEVELOPMENT_PLAN.md).

## Architecture in one minute

| Domain | Authority |
| --- | --- |
| User identity | CTG One / Supabase `auth.users.id` |
| KYC | CTG One / Supabase |
| Saldo CTG (COP) | CTG One Wallet V2 canonical ledger |
| Investments | CTG One Investment OS ledger |
| EVM wallet / signing | Privy linked to the canonical CTG identity |
| Crypto balances | Blockchain |
| Transaction lifecycle | CTG One durable intents + trusted chain evidence |
| Client state | Ephemeral UX/cache only |
| Product availability | CTG One authenticated capability contract + stricter client gates |

`CTG-Wallet` must **not** become a second financial ledger or a second canonical login system. Zustand/localStorage, local PIN state and optimistic transactions are never sources of truth for money.

Canonical references:

- [`docs/CTG_ONE_WALLET_ARCHITECTURE.md`](docs/CTG_ONE_WALLET_ARCHITECTURE.md) — authority and trust boundaries;
- [`docs/CAPABILITY_POLICY.md`](docs/CAPABILITY_POLICY.md) — user-facing capability policy;
- [`docs/WALLET_SIGNING_SAFETY_SUMMARY.md`](docs/WALLET_SIGNING_SAFETY_SUMMARY.md) — informed signing and Polygon gas diagnostics;
- [`docs/WALLET_ROADMAP_2026.md`](docs/WALLET_ROADMAP_2026.md) — integrated development plan.

## Current product state — August 31, 2026

The convergence with `VladPhil92/ctg_one_website` includes:

- CTG One/Supabase as canonical product identity;
- Privy subordinated to custody and cryptographic signing;
- `ctg-wallet-overview-v2` as canonical authenticated read contract;
- canonical Saldo CTG balance, KYC, capability flags and normalized activity;
- controlled COP authority compatibility through `legacy_wallets` / `ctg_ledger_v2`;
- protected handoff to CTG One for COP top-ups;
- canonical Wallet V2 COP journal on CTG One;
- server-created `ctg-wallet-intent-v1` crypto-send intents;
- exact read-only Polygon preflight in the client;
- independent trusted Polygon simulation in CTG One;
- durable `created -> authorized` transition;
- informed second confirmation showing destination, amount, Polygon network fee and POL reserve before the signing boundary;
- feature-gated client signing/broadcast with same-hash recovery and trusted reconciliation;
- viewport-native PWA shell on mobile while retaining a contained presentation frame on larger screens;
- capability-driven funding/receive/off-ramp surfaces that fail closed instead of simulating financial execution.

## Capability matrix

The authenticated CTG One overview is authoritative. Client code may make a capability stricter, never more permissive for general production.

| Action | Current state | Notes |
| --- | --- | --- |
| Read Saldo CTG | Enabled when overview validates | COP truth comes from CTG One |
| Recargar Saldo CTG | Capability-driven | Requires KYC + `copTopUp=true` + canonical action |
| Receive crypto | Polygon only | Requires verified primary Privy EVM account; local/watch-only addresses are not deposit destinations |
| Send crypto | Controlled canary only | Public money movement remains closed; informed signing + server guardrails remain mandatory |
| Swap | Read-only quote | No canonical settlement lifecycle yet |
| Withdraw to bank | Unavailable | No canonical off-ramp lifecycle yet |
| Buy crypto | Unavailable | No canonical third-party on-ramp capability yet |

Unavailable/read-only surfaces must not mutate local balances, fabricate hashes or confirmed transactions, or present a provider integration as production-ready.

### Critical cross-repository contract correction

The browser does not submit its local simulation digest as authorization evidence. CTG One independently resolves the verified primary Privy wallet, executes trusted simulation through its server RPC, commits server-generated evidence and returns durable authorization state.

Browser preflight remains useful for **informed signing UX** only. It is not server authorization evidence.

## Canonical Polygon send lifecycle

```text
Authenticated CTG user
      ↓
Create durable intent on CTG One
      ↓
Client read-only preflight
      ↓
CTG One independent trusted simulation
      ↓
created → authorized
      ↓
Informed second confirmation
(destination · amount · network · fee · POL reserve)
      ↓
Verified embedded Privy signer
      ↓
Controlled broadcast gate
      ↓
Persist returned tx hash locally BEFORE registration
      ↓
POST same hash to /submit
      ↓
authorized → submitted
      ↓
POST version-only request to /reconcile
      ↓
CTG One trusted RPC reads Polygon
      ↓
Validate transaction / receipt / signer / destination / amount / calldata
      ↓
pending_external → confirmed_external → reconciled
                         ↘ failed when trusted evidence requires it
```

Canonical contracts:

- intent: `ctg-wallet-intent-v1`;
- authorization: `ctg-wallet-authorization-v1`;
- hash registration: `ctg-wallet-chain-submission-v1`;
- trusted reconciliation: `ctg-wallet-chain-reconciliation-v1`.

### What `submitted` means

`submitted` means CTG One has durably bound an unconfirmed Polygon transaction hash to the authorized intent. It is **not** a declaration that the transaction is mined, final or economically reconciled.

The `/reconcile` boundary is intentionally separate. The client sends only the reconciliation contract version. CTG One reads the canonical intent and trusted Polygon RPC itself, then derives transaction presence, receipt state, signer, recipient/token contract, value/calldata, block number, confirmation count and reconciliation evidence digest.

CTG One currently uses a safe default finality threshold of 12 Polygon confirmations unless server configuration explicitly changes it.

### Same-hash recovery invariant

Once Privy returns a transaction hash, the client persists that exact hash **before** attempting server registration. If registration fails because of network loss, API unavailability or an interrupted response:

1. the original hash remains the recovery object;
2. the send UI blocks another broadcast;
3. retry performs registration only;
4. an identical registration replay is idempotent;
5. the client never creates a replacement transaction merely because registration failed.

## Fail-closed production rollout

Real crypto broadcast is implemented but **disabled by default**:

```env
VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false
```

The controlled canary additionally depends on CTG One server-side execution mode, asset/amount/destination guardrails, single-flight protection, exact client provenance and authenticated readiness evidence. General builds must remain unable to widen those server decisions.

Staging and signed mobile release workflows explicitly force the broadcast flag to `false` until a reviewed canary is approved.

## Saldo CTG flow

COP remains separate from blockchain assets:

```text
Authenticated CTG user
      ↓
Recargar Saldo CTG
      ↓
CTG One /dashboard/depositos
      ↓
Bre-B / bank transfer
      ↓
Payment evidence
      ↓
Independent verification + reconciliation
      ↓
Canonical Wallet V2 ledger credit
      ↓
Wallet V2 balance + activity
```

Uploading payment evidence never credits money by itself. CTG-Wallet does not currently expose free COP withdrawal, user-to-user COP transfer or an internal P2P crypto marketplace.

## Canonical ledger compatibility

During the controlled server cutover the client accepts exactly two reviewed COP authorities:

- `legacy_wallets` — compatibility projection;
- `ctg_ledger_v2` — canonical append-only Wallet V2 ledger authority.

The parser fails closed if the declared authority and journal-posting capability disagree. The client never recalculates or mutates authoritative Saldo CTG.

## Modern technology baseline

| Layer | Baseline |
| --- | --- |
| Runtime | Node.js 24.20.0 LTS |
| UI | React 19 |
| Language | TypeScript 6 |
| Build/PWA | Vite 8 + vite-plugin-pwa |
| Routing | React Router 7 |
| Data fetching | TanStack Query 5 |
| Client state | Zustand 5 — non-authoritative |
| EVM | ethers 6 + viem 2 |
| Embedded wallet | Privy 3 |
| Mobile | Capacitor 8 |
| Observability | Sentry 10 |
| Unit/integration tests | Vitest 4 + Testing Library |
| E2E | Playwright 1 |
| Lint | ESLint 10 flat config + typescript-eslint 8 |

Node 24.20 LTS is pinned across CI, Android, iOS, staging and explicit mobile release workflows. Exact library versions live in `package.json`.

## Local development

Requirements: Node.js **24.20.0**.

```bash
git clone https://github.com/VladPhil92/CTG-Wallet.git
cd CTG-Wallet
npm install
cp .env.example .env.local
npm run dev
```

Quality gates:

```bash
npm run check
npm run test:coverage
npm run test:e2e
```

Mobile:

```bash
npm run mobile:sync
npm run mobile:android
npm run mobile:ios
```

## Environment and secrets

Canonical backend origin:

```env
VITE_CTG_ONE_BASE_URL=https://ctgone.com
```

Every `VITE_*` variable is public client configuration. **Never put server secrets, service-role keys, private keys, treasury keys, bank credentials or secret provider credentials in a `VITE_*` variable.** Secret-bearing integrations belong behind CTG One server routes.

## PWA and financial data

The PWA may cache the application shell and static assets, but `/api/wallet`, `/api/auth` and `/api/investment` remain `NetworkOnly`. Offline UI must never present cached financial responses as current balances or current transaction state.

## Android and iOS

Capacitor packages the same product for native distribution. Normal CI validates unsigned Android/iOS builds; store signing remains restricted to explicit `workflow_dispatch` release workflows. Signed builds currently force `VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false` until the integrated canary is approved.

## Security posture

- canonical CTG identity is evaluated before local onboarding/PIN state;
- legacy verified Privy addresses are preserved and mismatches fail closed;
- no service-role secret exists in this repository;
- no browser-selected wallet provenance is trusted for identity linking;
- browser simulation is not server authorization evidence;
- informed signing must display retained client preflight data before signer access, but that data does not authorize execution;
- only the dedicated execution module may obtain an ethers signer and call `sendTransaction()`;
- a tx hash is persisted before registration and recovery is same-hash only;
- reconciliation evidence is derived server-side, never supplied by the client;
- no client-side COP mutation;
- no local activity fallback as financial authority;
- bank withdrawal and third-party crypto purchase remain fail-closed;
- only the verified primary Privy EVM account on Polygon is published as a receive destination;
- blockchain finality/reconciliation remains a CTG One server responsibility.

Do not open public issues containing vulnerability details, auth tokens, private keys, seeds or KYC material. Follow [`SECURITY.md`](SECURITY.md).

## Integrated development workflow

`master` is the CTG-Wallet integration/release branch. `main` is the paired `ctg_one_website` integration branch. Cross-repository changes that alter identity, transaction semantics, financial authority or wallet API contracts must name their paired contract and deployment order.

Current ecosystem pairing:

- `ctg_one_website` owns canonical identity, Saldo CTG, Wallet API contracts, server execution guardrails and public capability truth;
- `CTG-Wallet` consumes those contracts as a client/signing surface;
- Nvet Care is a separate bounded context federated through CTG One identity rather than a duplicate account system.

## Next development phase

After capability-driven UX is merged, the next safe work package is **capability/deployment observability**:

- expose a versioned, user-safe readiness registry from CTG One;
- correlate capability state with deployed code/schema provenance;
- make `ctgone.com/wallet` derive operational status from server/runtime truth rather than static marketing text;
- certify the PWA deployment against the exact `master` SHA;
- collect controlled canary evidence only after server guardrails and deployment provenance are verified;
- only then consider widening public money movement.

Free COP withdrawal, P2P and generalized multi-chain money movement remain outside the current release boundary.

## License

See [`LICENSE`](LICENSE).
