# CTG One Wallet

**Canonical installable wallet client for the CTG One ecosystem — web, PWA, Android and iOS.**

CTG One Wallet is no longer designed as an isolated crypto wallet. It is the installable Web3/mobile client of the same wallet platform exposed through `ctgone.com`.

The product target is one CTG identity, one wallet experience and one normalized activity history while preserving the correct authority for every asset class.

## Architecture in one minute

| Domain | Authority |
| --- | --- |
| User identity | CTG One / Supabase `auth.users.id` |
| KYC | CTG One / Supabase |
| COP | CTG One financial ledger |
| Investments | CTG One Investment OS ledger |
| EVM wallet / signing | Privy linked to the canonical CTG identity |
| Crypto balances | Blockchain |
| Client state | Ephemeral UX/cache only |

`CTG-Wallet` must **not** become a second financial ledger or a second canonical login system. Zustand/localStorage, local PIN state and optimistic transactions are never sources of truth for money.

See [`docs/CTG_ONE_WALLET_ARCHITECTURE.md`](docs/CTG_ONE_WALLET_ARCHITECTURE.md) for the architecture contract and [`docs/WALLET_ROADMAP_2026.md`](docs/WALLET_ROADMAP_2026.md) for the development plan.

## Current convergence status

The repository already contains the legacy/mobile Web3 capabilities plus the first canonical CTG One convergence layer:

- Privy embedded EVM wallet support;
- Polygon, Ethereum and BNB client services;
- Bitcoin watch-only support;
- send/receive, portfolio, history, notifications, swap/off-ramp legacy UX;
- CTG token/ecosystem reads;
- PWA installability and Capacitor Android/iOS projects;
- canonical identity guard that preserves legacy EVM addresses;
- parser for `ctg-wallet-overview-v2`, shared with `ctg_one_website`;
- canonical identity-link, external-account, COP, Polygon and normalized-activity read data.

The canonical portfolio/history path is currently **read-oriented**. Legacy send, swap and off-ramp code is implementation material, not evidence that those flows are production-authoritative. Money movement will be promoted only after durable intent, signing, external reference/hash and reconciliation controls are complete.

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
| Charts | Recharts 3 |
| Unit/integration tests | Vitest 4 + Testing Library |
| E2E | Playwright 1 |
| Lint | ESLint 10 flat config + typescript-eslint 8 |

The exact resolved versions live in `package.json` and CI validates the supported runtime.

## Visual coherence with CTG One

The mobile/PWA token contract mirrors the CTG One web design system:

- background `#050505`;
- gold accent `#C9A962`;
- accent light `#D4B676`;
- accent dark `#A68B4B`;
- headings in Outfit;
- body text in DM Sans;
- accessible focus states, reduced-motion support and mobile safe-area variables.

The source is `src/components/ui/tokens.ts`. New screens should consume those tokens instead of inventing a separate wallet brand.

## Local development

Requirements: Node.js **22.22.0** and npm 10.

```bash
git clone https://github.com/VladPhil92/CTG-Wallet.git
cd CTG-Wallet
npm install
cp .env.example .env.local
npm run dev
```

The Vite development server runs on `http://localhost:3000` and uses a strict port so local scripts and native wrappers resolve the same endpoint consistently.

Useful commands:

```bash
npm run dev             # local Vite app
npm run check           # lint + TypeScript + tests + production build
npm run test:coverage   # unit/integration coverage
npm run test:e2e        # Playwright
npm run mobile:sync     # Capacitor sync for installed platforms
npm run mobile:android  # open Android project
npm run mobile:ios      # open iOS project
```

## Environment and secrets

Copy `.env.example` to `.env.local`. The canonical backend origin is:

```env
VITE_CTG_ONE_BASE_URL=https://ctgone.com
```

Every `VITE_*` variable is public client configuration. **Never put server secrets, service-role keys, treasury keys, bank credentials or private API credentials in a `VITE_*` variable.** Provider integrations that require secrets must move behind CTG One server routes.

The CTG token address in production must be independently validated against the authoritative deployment record before it is configured. Do not treat an address copied from an old client bundle as deployment evidence.

## Canonical CTG One integration

`src/services/canonicalWalletOverview.ts` treats the CTG One API response as untrusted transport data and validates it before use. The current supported contract version is:

```text
ctg-wallet-overview-v2
```

The client fails closed if, among other things, the server unexpectedly changes COP authority, advertises journal posting/money movement through the read contract, returns malformed EVM accounts or changes the response version without a client update.

Legacy-wallet migration must preserve the verified existing Privy/EVM address. A mismatch is an operator-review condition, not a reason to create a replacement wallet automatically.

## PWA behavior

The PWA caches the application shell and static assets, but sensitive CTG wallet/auth/investment API routes are configured as `NetworkOnly`. Offline UI must never present a cached financial response as if it were a current balance.

The app remains usable as an installable shell, but canonical financial state requires a live authoritative read.

## Android and iOS

Capacitor packages the same web product for native distribution.

CI separates two concerns:

- `Android Build` / `iOS Build`: unsigned/non-signing validation builds suitable for pull requests and `master`;
- `Android Release` / `iOS Release`: explicit `workflow_dispatch` signed release jobs requiring protected signing secrets.

This prevents an ordinary push from becoming an accidental store release and makes mobile compilation part of normal engineering validation.

See [`DEPLOYMENT.md`](DEPLOYMENT.md) for the release pipeline.

## Security posture

Privy is the embedded wallet/signing provider, but CTG One remains the product identity/financial authority. Local PIN/biometric controls are device/app-lock layers only; they are not sufficient authorization for server-side money movement.

Important production hardening still includes server-verified step-up/MFA policy, native secure storage, durable transaction intents, chain reconciliation, transaction simulation, provider-secret migration to server routes, threat modeling and security telemetry. These are tracked in the 2026 roadmap.

Do not open public issues containing vulnerability details, secrets, authentication tokens, private keys or KYC material. Follow [`SECURITY.md`](SECURITY.md).

## Development workflow

`master` is the integration/release branch. Create focused branches from current `master`, add tests/invariants with architectural changes, allow CI to finish, resolve review conversations and merge only after the relevant web/mobile gates are green.

Cross-repository changes must explicitly state the paired `ctg_one_website` contract/PR when they change identity, wallet overview schemas, transaction semantics or shared visual authority.

## Roadmap priorities

The highest-value next areas are canonical Supabase↔Privy auth cutover, durable transaction intent/reconciliation, production-safe send/receive, COP rail integration, investment positions, native secure storage/MFA, observability, multi-chain indexing, server-proxied swap architecture, push notifications, design-system parity and hardened store release engineering.

Detailed phases and release gates are in [`docs/WALLET_ROADMAP_2026.md`](docs/WALLET_ROADMAP_2026.md).

## License

See [`LICENSE`](LICENSE).
