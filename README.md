# CTG One Wallet

**Canonical installable wallet client for the CTG One ecosystem — web, PWA, Android and iOS.**

CTG One Wallet is the mobile/Web3 client of the same wallet platform exposed through `ctgone.com`. The target is one CTG identity, one Saldo CTG experience and one normalized activity history while preserving the correct authority for every asset class.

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

`CTG-Wallet` must **not** become a second financial ledger or a second canonical login system. Zustand/localStorage, local PIN state and optimistic transactions are never sources of truth for money.

See [`docs/CTG_ONE_WALLET_ARCHITECTURE.md`](docs/CTG_ONE_WALLET_ARCHITECTURE.md) for the architecture contract and [`docs/WALLET_ROADMAP_2026.md`](docs/WALLET_ROADMAP_2026.md) for the integrated development plan.

## Current product state — August 30, 2026

The convergence with `VladPhil92/ctg_one_website` now includes:

- CTG One/Supabase as canonical product identity;
- Privy subordinated to custody and cryptographic signing;
- `ctg-wallet-overview-v2` as canonical authenticated read contract;
- canonical Saldo CTG balance, KYC and normalized activity;
- controlled COP authority cutover through `legacy_wallets` / `ctg_ledger_v2`;
- protected handoff to CTG One for COP top-ups;
- canonical Wallet V2 COP journal on CTG One;
- server-created `ctg-wallet-intent-v1` crypto-send intents;
- exact read-only Polygon preflight in the client;
- independent trusted Polygon simulation in CTG One;
- durable `created -> authorized` intent transition;
- current **Submission V1** implementation for feature-gated signing/broadcast and immediate same-hash registration.

### Critical contract correction in this phase

The browser no longer submits its local simulation digest as authorization evidence. The authorization request contains only the version contract; CTG One independently resolves the verified primary Privy wallet, executes trusted simulation through its server RPC, commits the server-generated SHA-256 digest and returns the durable authorization.

This fixes the previous client/server mismatch and removes browser simulation evidence from the trust boundary.

## Canonical crypto-send lifecycle

The reviewed Polygon lifecycle is now:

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
Second explicit confirmation
      ↓
Verified embedded Privy signer
      ↓
Broadcast exact immutable transfer
      ↓
Persist returned tx hash locally for recovery
      ↓
POST same hash to CTG One
      ↓
CTG One trusted RPC verifies hash/from/to/value/calldata
      ↓
authorized → submitted
      ↓
NEXT: confirmations / replacement / reorg / reconciliation
```

The server/client submission contract is `ctg-wallet-submission-v1`.

### What `submitted` means

`submitted` means CTG One has verified and durably registered the exact Polygon transaction hash broadcast by the canonical Privy signer. It does **not** mean the transaction is finalized, reconciled or economically settled.

The next backend phase must observe confirmations, detect dropped/replaced transactions and reorgs, then progress through `pending_external`, `confirmed_external` and `reconciled` with explicit evidence.

### Same-hash recovery invariant

Once Privy returns a transaction hash, the client persists that exact hash **before** attempting server registration. If registration fails because of propagation delay, network loss or backend unavailability:

1. the original hash remains the recovery object;
2. the send UI blocks another broadcast;
3. retry performs registration only;
4. CTG One accepts an identical replay idempotently;
5. a different hash is a conflict, never an automatic replacement.

This protects against duplicate sends caused by confusing “broadcast failed” with “registration response failed”.

## Fail-closed production rollout

Real crypto broadcast is implemented but **disabled by default**.

Client gate:

```env
VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false
```

Paired CTG One server gate:

```env
WALLET_INTENT_SUBMISSION_ENABLED=false
```

Production activation requires both gates plus a controlled canary proving the complete `authorization → Privy signature → broadcast → same-hash registration` flow. Release/staging workflows in this repository explicitly keep the client broadcast gate false until that canary is approved.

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

The real COP remains in the receiving bank account. Uploading payment evidence never credits money by itself. The wallet does not currently expose free COP withdrawal, user-to-user COP transfer or an internal P2P crypto marketplace.

## Canonical ledger compatibility

During the server cutover the client accepts exactly two reviewed COP authorities:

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
| Client state | Zustand 5 |
| EVM | ethers 6 + viem 2 |
| Embedded wallet | Privy 3 |
| Mobile | Capacitor 8 |
| Observability | Sentry 10 |
| Unit/integration tests | Vitest 4 + Testing Library |
| E2E | Playwright 1 |
| Lint | ESLint 10 flat config + typescript-eslint 8 |

Node 24 LTS is pinned across CI, Android, iOS, staging and explicit mobile release workflows. Exact library versions live in `package.json`.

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
- only the dedicated execution module may obtain an ethers signer and call `sendTransaction()`;
- a tx hash is registered immediately after broadcast and persisted first for same-hash recovery;
- no client-side COP mutation;
- no local activity fallback as financial authority;
- blockchain finality/reconciliation remains a server responsibility.

Do not open public issues containing vulnerability details, auth tokens, private keys, seeds or KYC material. Follow [`SECURITY.md`](SECURITY.md).

## Integrated development workflow

`master` is the CTG-Wallet integration/release branch. `main` is the paired `ctg_one_website` integration branch. Cross-repository changes that alter identity, transaction semantics, financial authority or wallet API contracts must name their paired PR and deployment order.

Current phase pairing:

- `ctg_one_website`: Wallet Intent Submission V1 (`0088`, trusted hash verification, server gate);
- `CTG-Wallet`: authorization contract correction + feature-gated Privy broadcast + same-hash recovery/registration.

### Next phase after green canary

**Confirmation & Reconciliation V1**:

- trusted Polygon watcher/indexer;
- `submitted -> pending_external` observation;
- explicit confirmation-depth policy;
- replacement/drop/reorg detection;
- `confirmed_external` only after sufficient chain evidence;
- canonical reconciliation and normalized activity on web/mobile;
- stuck-transaction and reconciliation-latency observability.

Free COP withdrawal, P2P and multi-chain money movement remain outside the current release boundary.

## License

See [`LICENSE`](LICENSE).
