# CTG One Wallet

**Canonical installable wallet client for the CTG One ecosystem — Web/PWA, Android and iOS.**

CTG One Wallet is the client and cryptographic signing surface of the wallet platform governed by `ctgone.com`. The product target is one CTG identity, one Saldo CTG experience and one normalized activity history while preserving a separate authority for COP, blockchain assets and investments.

> **Core invariant:** this repository is not a second ledger and not a second canonical login. A screen, SDK, quote or local feature flag never proves that a financial capability is live. Zustand/localStorage, local PIN state and optimistic transactions are never sources of truth for money.

## Architecture in one minute

| Domain | Authority |
| --- | --- |
| User identity | CTG One / Supabase `auth.users.id` |
| KYC | CTG One / Supabase |
| Saldo CTG (COP) | CTG One Wallet V2 canonical ledger |
| Investments | CTG One Investment OS ledger |
| EVM wallet / signing | Privy linked to canonical CTG identity |
| Crypto balances | Blockchain |
| Transaction lifecycle | CTG One durable intents + trusted execution/reconciliation evidence |
| Client state | Ephemeral UX/cache only |
| Product availability | Authenticated CTG One capability contract + stricter client gates |

Canonical architecture: [`docs/CTG_ONE_WALLET_ARCHITECTURE.md`](docs/CTG_ONE_WALLET_ARCHITECTURE.md)  
Capability policy: [`docs/CAPABILITY_POLICY.md`](docs/CAPABILITY_POLICY.md)  
Integrated roadmap: [`docs/WALLET_ROADMAP_2026.md`](docs/WALLET_ROADMAP_2026.md)

## Current product state — August 31, 2026

The convergence with `VladPhil92/ctg_one_website` currently includes:

- CTG One/Supabase as canonical product identity;
- Privy subordinated to custody and cryptographic signing;
- `ctg-wallet-overview-v2` as the canonical authenticated read contract;
- canonical Saldo CTG balance, KYC, capability flags and normalized activity;
- controlled COP authority compatibility through `legacy_wallets` / `ctg_ledger_v2`;
- protected CTG One handoff for COP top-ups;
- Wallet V2 append-only COP journal on CTG One;
- durable crypto-send intents, independent trusted Polygon simulation and authorization;
- feature-gated signing/broadcast with same-hash recovery and reconciliation;
- viewport-native Web/PWA shell on mobile and landscape;
- capability-driven navigation that prevents unavailable rails from behaving as product features;
- removal of simulated bank-withdrawal execution and fabricated local confirmed transactions;
- removal of client-only Transak/PSE claims as proof of an enabled crypto-purchase rail.

## Capability matrix

The authenticated CTG One overview is the product authority. Client code may make a capability stricter, never more permissive for general production.

| Action | Current state | Notes |
| --- | --- | --- |
| Read Saldo CTG | Enabled when overview validates | COP truth comes from CTG One |
| Recargar Saldo CTG | Capability-driven | Requires KYC + `copTopUp=true` + canonical action |
| Receive crypto | Capability-driven | Requires verified primary Privy EVM account |
| Send crypto | Controlled canary only | Public `moneyMovement` remains closed |
| Swap | Read-only quote | No balance mutation / no settlement claim |
| Withdraw to bank | Unavailable | No canonical off-ramp lifecycle yet |
| Buy crypto | Unavailable | No canonical third-party on-ramp capability yet |

Unavailable/read-only surfaces must not mutate local balances, fabricate hashes or confirmed transactions, or present a provider integration as production-ready.

## Saldo CTG funding flow

```text
Authenticated CTG user + KYC
      ↓
Wallet overview publishes copTopUp
      ↓
CTG Wallet hands off to /dashboard/depositos
      ↓
Bre-B / approved bank transfer
      ↓
Payment evidence
      ↓
Independent verification + reconciliation
      ↓
Canonical Wallet V2 ledger credit
      ↓
Wallet V2 balance + activity
```

Uploading evidence never credits money by itself. CTG Wallet does not currently expose free COP withdrawal, user-to-user COP transfer or an internal P2P crypto marketplace.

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
Controlled execution gate / second confirmation
      ↓
Verified embedded Privy signer
      ↓
Broadcast exact immutable transfer
      ↓
Persist returned tx hash before registration
      ↓
POST same hash to /submit
      ↓
authorized → submitted
      ↓
Trusted server reconciliation
      ↓
pending_external → confirmed_external → reconciled
                         ↘ failed
```

Canonical contracts:

- intent: `ctg-wallet-intent-v1`;
- authorization: `ctg-wallet-authorization-v1`;
- hash registration: `ctg-wallet-chain-submission-v1`;
- trusted reconciliation: `ctg-wallet-chain-reconciliation-v1`.

### Same-hash recovery invariant

Once Privy returns a transaction hash, that exact hash becomes the recovery object. A failed API registration never authorizes a replacement broadcast. Recovery retries registration/reconciliation of the same transaction only.

## Fail-closed rollout

General production crypto send remains closed. Controlled canary builds use explicit gates:

```env
VITE_CANONICAL_WALLET_CANARY_BUILD=false
VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false
```

Client flags never replace CTG One server guardrails, allowlists, preflight, trusted simulation or execution revalidation.

## Canonical ledger compatibility

During the controlled server cutover the client accepts exactly two reviewed COP authorities:

- `legacy_wallets` — compatibility projection;
- `ctg_ledger_v2` — canonical append-only Wallet V2 ledger authority.

The parser fails closed if the declared authority and journal-posting capability disagree. The client never recalculates or mutates authoritative Saldo CTG.

## Technology baseline

| Layer | Baseline |
| --- | --- |
| Runtime | Node.js 24.20 LTS line |
| UI | React 19 |
| Language | TypeScript 6 |
| Build/PWA | Vite 8 + vite-plugin-pwa |
| Data fetching | TanStack Query 5 |
| Client state | Zustand 5 — non-authoritative |
| EVM | ethers 6 + viem 2 |
| Embedded wallet | Privy 3 |
| Mobile | Capacitor 8 |
| Observability | Sentry 10 |
| Tests | Vitest + Testing Library + Playwright |
| Lint | ESLint flat config + typescript-eslint |

Exact versions live in `package.json` and the lockfile.

## Local development

Requirements: Node.js **24.20.x**.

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

Every `VITE_*` variable is public client configuration. Never place service-role secrets, private keys, treasury keys, bank credentials or secret provider credentials in a `VITE_*` variable. Secret-bearing integrations belong behind CTG One server routes.

## PWA and financial data

The PWA may cache application-shell/static assets. Authenticated financial APIs remain network-authoritative and offline UI must never present cached financial responses as current balances or transaction state.

The responsive product shell is viewport-native on phone/PWA/native surfaces; simulated device chrome is retained only as a large-screen presentation frame.

## Android and iOS

Capacitor packages the same client for native distribution. Normal CI validates unsigned builds; store signing remains restricted to explicit release workflows. Production money-movement gates remain fail-closed unless a reviewed release explicitly changes them.

## Security posture

- canonical CTG identity is evaluated before local onboarding/PIN state;
- verified Privy addresses are preserved and mismatches fail closed;
- no service-role secret exists in this repository;
- browser-selected provenance is not trusted for identity linking;
- browser simulation is not server authorization evidence;
- a tx hash is persisted before server registration and recovery is same-hash only;
- reconciliation evidence is server-derived;
- no client-side COP mutation;
- no local transaction is allowed to become canonical financial truth;
- unavailable rails are blocked by the capability policy;
- provider SDK/API-key presence is not production evidence.

Do not open public issues containing vulnerability details, auth tokens, private keys, seeds or KYC material. Follow [`SECURITY.md`](SECURITY.md).

## Deployment state

`master` is the integration/release branch paired with `ctg_one_website/main`.

The Vercel project currently requires restoration of its Git linkage to `VladPhil92/CTG-Wallet` so production automatically follows `master`. Operational tracking lives in issue **#57 — `ops(vercel): restore production Git linkage to master`**. Until Vercel metadata points at the current `master` SHA (or a verified descendant), a green GitHub merge is not the same thing as a verified PWA production rollout.

Cross-repository changes that alter identity, capability semantics, financial authority or wallet API contracts must document their paired contract and deployment order.

## Next development phase

After capability-driven UX and deployment linkage are verified, the next safe package is **ecosystem capability observability**:

- expose a versioned capability/readiness registry from CTG One;
- show user-safe status/reason metadata in Wallet rather than hard-coded product promises;
- correlate capability state with deployment SHA and schema release;
- add metrics for blocked/controlled financial actions without logging sensitive values;
- certify responsive PWA behavior on the production deployment;
- only then consider widening controlled money movement.

Free COP withdrawal, P2P and generalized multi-chain money movement remain outside the current release boundary.

## License

See [`LICENSE`](LICENSE).
