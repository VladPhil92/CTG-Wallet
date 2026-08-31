# CTG One Wallet — Production Canary Readiness V1

## Purpose

This phase opens the reviewed Polygon canary **preparation** surface in canonical production while keeping all transaction broadcast impossible at the client build gate.

Production capability profile:

- `VITE_PRIVY_JWT_AUTH_ENABLED=true`
- `VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED=true`
- `VITE_CANONICAL_WALLET_CANARY_BUILD=true`
- `VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false`

`canaryBuild=true` is not authorization to move funds. It allows the Wallet to expose the controlled readiness path, request authenticated preflight evidence and inspect the verified Privy provider only after CTG One says the prerequisites are ready. `broadcast=false` remains a hard client kill-switch.

## Server authority

CTG One remains authoritative. `/api/wallet/canary/preflight` fails closed unless the authenticated canonical user has exactly one verified primary Privy EVM wallet, the reviewed client commit is accepted, schema `0091` is compatible, Polygon RPC is healthy, native gas is available and server-only canary configuration is valid.

The server execution rollout remains independent from the client build. `WALLET_CRYPTO_SEND_EXECUTION_MODE`, canonical-user allowlist, asset, maximum amount and exact destination are server-only controls. Production readiness does not configure or disclose them.

## Old blockers corrected in this phase

1. The historical Vercel Git-linkage incident is closed because canonical production now deploys from `master` and certifies the exact live SHA.
2. Canary candidate and promotion workflows now carry the same canonical Supabase → Privy identity configuration as production. They no longer build an identity-incomplete artifact after the canonical-auth cutover.
3. The reviewed CTG One baseline is refreshed to `c42d436a25863019e653fefab4140733b3e0ff98`, retaining migration `0091` and its reviewed blob.
4. Canary artifacts pin the public Supabase client configuration instead of depending on an unnecessary secret for a value that is already browser-public.
5. Production certification now probes the canary preflight authentication/CORS boundary together with the canonical identity proof/link boundaries.

## Safety invariants

- No automatic wallet creation; existing embedded wallets must be preserved.
- No browser-authoritative wallet address or financial state.
- No provider access before authenticated canary readiness preflight.
- No signing/broadcast path may execute while `VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false`.
- No public canary rollout: server allowlist and exact guardrails remain mandatory for any later real-money execution.
- No automatic deployment of a `broadcast=true` artifact.
- No automatic rebroadcast after an uncertain transaction state.

## Exit criteria

Production Canary Readiness V1 is considered deployed when:

1. CI, Browser E2E and platform contracts are green on reviewed `master`.
2. Vercel serves the reviewed master SHA from the canonical production origin.
3. `/wallet-runtime.json` reports `true / true / true / false` for Privy JWT auth, canonical identity link, canary build and broadcast respectively.
4. Credential-free production certification proves the identity proof, identity link and canary preflight boundaries fail closed for unauthenticated/unknown-origin traffic.
5. A controlled authenticated account can reach the readiness surface and CTG One returns either a precise fail-closed blocker or `ready_for_activation` / `ready_for_canary_execution` without moving funds.

A real-money canary is a separate phase. It requires explicit operator approval plus source wallet, asset, amount and exact destination review before any `broadcast=true` artifact or transaction is used.
