# CTG One Wallet

**Canonical installable wallet client for the CTG One ecosystem — web, PWA, Android and iOS.**

CTG One Wallet is the mobile/Web3 client of the wallet platform exposed through `ctgone.com`. The product target is one CTG identity, one Saldo CTG experience and one normalized activity history while preserving the correct authority for each asset class.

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

The convergence with `VladPhil92/ctg_one_website` includes:

- CTG One/Supabase as canonical product identity;
- Privy subordinated to custody and cryptographic signing;
- `ctg-wallet-overview-v2` as canonical authenticated read contract;
- canonical Saldo CTG balance, KYC and normalized activity;
- controlled COP authority compatibility through `legacy_wallets` / `ctg_ledger_v2`;
- protected handoff to CTG One for COP top-ups;
- canonical Wallet V2 COP journal on CTG One;
- server-created `ctg-wallet-intent-v1` crypto-send intents;
- exact read-only Polygon preflight in the client;
- independent trusted Polygon simulation in CTG One;
- durable `created -> authorized` transition;
- CTG One migration `0088_wallet_chain_reconciliation_v1`, already defining hash registration and trusted chain reconciliation;
- feature-gated client signing/broadcast with same-hash recovery.

### Critical cross-repository contract correction

The browser no longer submits its local simulation digest as authorization evidence. The authorization request contains only the authorization contract version. CTG One independently resolves the verified primary Privy wallet, executes trusted simulation through its server RPC, commits the server-generated SHA-256 digest and returns durable authorization evidence.

This removes browser simulation evidence from the trust boundary and aligns CTG-Wallet with the authorization API already deployed in the CTG One codebase.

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
Second explicit user confirmation
      ↓
Verified embedded Privy signer
      ↓
Broadcast exact immutable transfer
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

This protects against duplicate sends caused by confusing “broadcast completed but API response failed” with “transaction was never broadcast”.

## Fail-closed production rollout

Real crypto broadcast is implemented but **disabled by default**:

```env
VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false
```

The CTG One hash-registration and reconciliation boundaries are already represented by migration `0088` and the paired `/submit` and `/reconcile` APIs. The remaining production gate is operational: do not enable client broadcast until the target CTG One deployment is verified to be on the expected schema/code revision and a controlled canary proves the full lifecycle.

Staging and signed mobile release workflows explicitly force the client broadcast flag to `false` until that gate is approved.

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
| Client state | Zustand 5 |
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
- only the dedicated execution module may obtain an ethers signer and call `sendTransaction()`;
- a tx hash is persisted before registration and recovery is same-hash only;
- reconciliation evidence is derived server-side, never supplied by the client;
- no client-side COP mutation;
- no local activity fallback as financial authority;
- blockchain finality/reconciliation remains a CTG One server responsibility.

Do not open public issues containing vulnerability details, auth tokens, private keys, seeds or KYC material. Follow [`SECURITY.md`](SECURITY.md).

## Integrated development workflow

`master` is the CTG-Wallet integration/release branch. `main` is the paired `ctg_one_website` integration branch. Cross-repository changes that alter identity, transaction semantics, financial authority or wallet API contracts must name their paired contract and deployment order.

Current canonical pairing:

- `ctg_one_website` PR #288 / migration `0088_wallet_chain_reconciliation_v1`: durable hash registration and trusted Polygon reconciliation;
- `CTG-Wallet`: authorization contract correction, Node 24 LTS modernization, feature-gated Privy broadcast, same-hash recovery and `/reconcile` consumption.

The exploratory CTG One PR #289 was closed unmerged after #288 became canonical; it must not be used as an integration reference.

## Next development phase

After the controlled Polygon canary is green, the next work package is **production operationalization**, not another transaction-state redesign:

- verify deployed CTG One schema/commit against migration `0088` or later;
- collect canary evidence for authorization → signature → broadcast → registration → reconciliation;
- add correlation IDs and metrics for signing, registration and reconciliation latency;
- surface stuck/failed/reorg/replacement states consistently in canonical history;
- add explicit rollback/runbook criteria;
- harden signing-sensitive step-up/MFA and native secure storage;
- only then consider enabling public production send/receive.

Free COP withdrawal, P2P and multi-chain money movement remain outside the current release boundary.

## License

See [`LICENSE`](LICENSE).
