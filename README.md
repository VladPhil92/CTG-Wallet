# CTG One Wallet

**Canonical installable wallet client for the CTG One ecosystem — web, PWA, Android and iOS.**

CTG One Wallet is the mobile/Web3 client of the same wallet platform exposed through `ctgone.com`. The product target is one CTG identity, one Saldo CTG experience and one normalized activity history while preserving the correct authority for every asset class.

## Architecture in one minute

| Domain | Authority |
| --- | --- |
| User identity | CTG One / Supabase `auth.users.id` |
| KYC | CTG One / Supabase |
| Saldo CTG (COP) | CTG One canonical financial ledger |
| Investments | CTG One Investment OS ledger |
| EVM wallet / signing | Privy linked to the canonical CTG identity |
| Crypto balances | Blockchain |
| Client state | Ephemeral UX/cache only |

`CTG-Wallet` must **not** become a second financial ledger or a second canonical login system. Zustand/localStorage, local PIN state and optimistic transactions are never sources of truth for money.

See [`docs/CTG_ONE_WALLET_ARCHITECTURE.md`](docs/CTG_ONE_WALLET_ARCHITECTURE.md) for the architecture contract and [`docs/WALLET_ROADMAP_2026.md`](docs/WALLET_ROADMAP_2026.md) for the development plan.

## Current product state

The canonical CTG One convergence completed its first major merge in PR #21. The client now includes:

- CTG One/Supabase email/password as the canonical product identity;
- Privy subordinated to custody and cryptographic signing;
- `ctg-wallet-overview-v2` as the canonical read contract;
- canonical COP balance and KYC reads;
- canonical activity history instead of device-local transaction authority;
- protected handoff to CTG One for COP top-ups;
- post-handoff automatic revalidation on focus/reconnect;
- fail-closed legacy Privy identity preservation;
- PWA installability and Capacitor Android/iOS packaging.

### Saldo CTG flow

The operational direction is deliberately simple and auditable:

```text
Authenticated CTG user
      ↓
Recargar Saldo CTG
      ↓
CTG One /dashboard/depositos
      ↓
Static Bre-B / bank QR
      ↓
User pays from their bank
      ↓
Upload proof inside authenticated session
      ↓
Independent verification + reconciliation
      ↓
Canonical CTG ledger credit
      ↓
Wallet V2 balance + activity
```

The real COP remains in the receiving bank account. The application represents the user's reconciled **Saldo CTG** through server-side financial records. Uploading an image never credits money by itself.

The wallet does **not** currently expose free COP withdrawal, user-to-user COP transfers or an internal P2P crypto marketplace. Those capabilities require separate product and regulatory decisions and must not be inferred from legacy UI code.

## Canonical ledger cutover compatibility

During the controlled server rollout the client accepts exactly two reviewed COP authorities:

- `legacy_wallets` — compatibility balance while CTG One completes cutover;
- `ctg_ledger_v2` — canonical append-only ledger authority.

The transition is fail-closed. If CTG One reports `ctg_ledger_v2`, the response must also report journal posting enabled. If it reports `legacy_wallets`, journal posting must remain disabled. Any partial or inconsistent rollout is rejected by the client parser.

Ledger activity is rendered as explicit credits/debits. The client never computes a new authoritative balance from local state and never posts ledger entries itself.

## Financial activity model

Once `ctg_ledger_v2` is active, the expected Saldo CTG model is:

```text
+ $1,000,000  reconciled top-up
-    $80,000  ecosystem consumption
-   $120,000  ecosystem consumption
----------------------------------
=   $800,000  available Saldo CTG
```

The balance is a projection of posted canonical movements, not an editable browser field. Replays use server-side idempotency and insufficient-funds checks occur in the financial backend.

## Modern technology baseline

| Layer | Baseline |
| --- | --- |
| Runtime | Node.js 22.22.0 |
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

Exact versions live in `package.json` and CI validates the supported runtime.

## Local development

Requirements: Node.js **22.22.0** and npm 10.

```bash
git clone https://github.com/VladPhil92/CTG-Wallet.git
cd CTG-Wallet
npm install
cp .env.example .env.local
npm run dev
```

Useful commands:

```bash
npm run dev
npm run check
npm run test:coverage
npm run test:e2e
npm run mobile:sync
npm run mobile:android
npm run mobile:ios
```

## Environment and secrets

The canonical backend origin is:

```env
VITE_CTG_ONE_BASE_URL=https://ctgone.com
```

Every `VITE_*` variable is public client configuration. **Never put server secrets, service-role keys, treasury keys, bank credentials or private API credentials in a `VITE_*` variable.** Provider integrations requiring secrets belong behind CTG One server routes.

Identity-link and Privy JWT rollout flags remain fail-closed until their production prerequisites are verified.

## PWA and financial data

The PWA can cache the application shell and static assets, but `/api/wallet`, `/api/auth` and `/api/investment` remain `NetworkOnly`. Offline UI must never present a cached financial response as if it were a current balance.

## Android and iOS

Capacitor packages the same product for native distribution. Normal CI validates unsigned Android/iOS builds; store signing remains restricted to explicit release workflows. Mobile release jobs are not a substitute for the canonical CTG One backend.

## Security posture

- CTG One identity before local onboarding/PIN state;
- no service-role secrets in the client;
- no browser-selected wallet provenance for identity linking;
- no client-side COP mutation;
- no local transaction history as a fallback financial authority;
- financial API responses are live network reads;
- blockchain signing remains gated by the verified canonical Privy association.

Do not open public issues containing vulnerability details, secrets, authentication tokens, private keys or KYC material. Follow [`SECURITY.md`](SECURITY.md).

## Development workflow

`master` is the integration/release branch. Cross-repository changes must state their paired `ctg_one_website` contract when they change identity, wallet overview schemas, transaction semantics or financial authority.

The next product milestones after the ledger cutover are controlled ecosystem-consumption debits, end-to-end Saldo CTG canary validation, investment-position integration and later regulated/on-ramp options. Free COP withdrawal and P2P remain outside the current release boundary.

## License

See [`LICENSE`](LICENSE).
