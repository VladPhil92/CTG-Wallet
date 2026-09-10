# CTG One Wallet — Production Integrity Phase 0

## Purpose

This phase hardens the installable CTG One Wallet before any general real-money Polygon broadcast is considered. It does not widen money movement. `VITE_CANONICAL_WALLET_BROADCAST_ENABLED` remains `false` by default and the production Polygon canary remains a separate release gate.

## Automated integrity controls

### 1. Dependency-manifest authority

`package.json` must not contain duplicate direct dependency keys. Direct dependency and devDependency specs must exactly match the root `package-lock.json` record so a merge cannot appear to upgrade a package while `npm ci` resolves a different effective manifest.

CI continues to use `npm ci`, verifies registry signatures, audits production dependencies, and runs the explicit install-script authority policy.

### 2. Client persistence boundary

Zustand/localStorage is not a financial or identity authority. The persisted Wallet store is limited to non-authoritative device preferences:

- display currency;
- local price-alert preferences;
- selected presentation chain.

The following legacy fields are explicitly excluded from persistence and ignored when old local state is hydrated:

- user / initialization identity state;
- balances;
- transactions;
- bank accounts;
- BTC address;
- staking and other canonical financial projections.

Canonical identity, COP balances, transaction lifecycle and reconciled facts remain CTG One responsibilities. Blockchain balances/finality remain trusted chain/server responsibilities.

### 3. Browser secret boundary

No secret-bearing provider API credential may be configured through `VITE_*`. The client template no longer advertises 0x, Transak or CoinGecko API-key variables. Authenticated/paid provider integrations belong behind CTG One server routes.

The swap service no longer calls 0x directly. Read-only swap discovery is defined against a versioned authenticated CTG One server boundary (`ctg-wallet-swap-quote-v1`). Swap execution remains fail-closed until a durable swap intent, authorization, hash registration and trusted reconciliation lifecycle is implemented.

### 4. Market-data authority

Browser-safe public price data may be used for estimated presentation only. Market prices are never ledger authority and no paid/private market-data credential is accepted by the browser client.

### 5. CI production-integrity contract

`scripts/test-production-integrity.mjs` prevents regression of the controls above and additionally checks that repository workflows use reproducible `npm ci` installs and that general broadcast remains disabled in the default environment template.

## Administrative release gate — manual GitHub control

Repository branch protection is not a client-code property and must be enforced in GitHub repository settings. Before a real-money canary or any `broadcast=true` artifact is approved, `master` must require:

- pull request before merge;
- `Lint, typecheck, tests and build`;
- `Browser E2E`;
- the production identity-boundary certification when applicable;
- no force pushes;
- no branch deletion.

Do not require a separate reviewer count if that would deadlock the current single-maintainer workflow, but do not permit production-changing commits to bypass the required checks.

This administrative gate is tracked by issue #85.

## Phase exit criteria

Phase 0 is complete only when all of the following are true:

1. production-integrity CI is green;
2. `package.json` and `package-lock.json` are consistent and reproducible;
3. browser source contains no secret-like provider configuration;
4. local persistence cannot hydrate legacy financial authority;
5. swap remains fail-closed behind the CTG One server boundary;
6. default public broadcast remains disabled;
7. `master` is protected with the required checks.

Only after these controls are green should the team proceed to the controlled Polygon production canary tracked by issue #27.
