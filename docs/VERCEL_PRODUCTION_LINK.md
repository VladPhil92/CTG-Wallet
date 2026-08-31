# CTG Wallet — Vercel Production Link

**Status:** Git integration restored; production deployment certification pending  
**Reviewed:** 2026-08-31

## Canonical project

- Vercel project: `ctg-one-wallet`
- Vercel project ID: `prj_KMR5YEGj5H43STG48ZXwYHnCEcaU`
- Production domain: `ctg-one-wallet.vercel.app`
- Git provider: GitHub
- Repository: `VladPhil92/CTG-Wallet`
- Production branch: `master`

## Deployment target

The repaired production deployment must resolve to the current capability-driven baseline `f0fa797530a783a8618be4a1038ddb06a520ca6d` or to a later descendant containing it.

That baseline includes:

- viewport-native mobile/PWA shell;
- informed signing and Polygon gas diagnostics;
- capability-driven financial UX;
- Polygon-only canonical receive destination;
- fail-closed bank off-ramp and third-party crypto purchase surfaces;
- public crypto send remaining closed unless a separately reviewed canary explicitly opens all required client and server guardrails.

## Certification rule

A Git connection alone does not prove production is current. Production is certified only when all of the following are true:

1. Vercel deployment metadata identifies `master` and a commit equal to or descended from the target baseline;
2. the deployment reaches `READY` and the canonical production domain resolves to that deployment;
3. the build-time CTG One origin is exactly `https://ctgone.com`;
4. canonical Supabase public auth configuration is present (`VITE_CTG_ONE_SUPABASE_URL` plus a publishable/legacy anon public client key);
5. `VITE_PRIVY_APP_ID` is present for the client custody/signing layer;
6. the normal artifact explicitly pins `VITE_PRIVY_JWT_AUTH_ENABLED=false`, `VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED=false`, `VITE_CANONICAL_WALLET_CANARY_BUILD=false` and `VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false`;
7. the Vercel environment preflight passes before the Vite build begins.

The repository pins the non-secret canonical origin and closed rollout gates in `vercel.json`. Public auth identifiers remain Vercel project configuration and are validated for presence without exposing their values.
4. the Vite artifact is pinned to the canonical CTG One Supabase project URL and an enabled Supabase publishable client key;
5. no Supabase secret/service-role key is accepted by the public client contract;
6. `VITE_PRIVY_APP_ID` is present for the client custody/signing layer;
7. the normal artifact explicitly pins `VITE_PRIVY_JWT_AUTH_ENABLED=false`, `VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED=false`, `VITE_CANONICAL_WALLET_CANARY_BUILD=false` and `VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false`;
8. the Vercel environment preflight passes before the Vite build begins.

The repository pins the non-secret canonical origin, canonical public Supabase client configuration and closed rollout gates in `vercel.json`. The Supabase publishable key is intentionally browser-safe and is never an authorization substitute: database/API access remains governed by Supabase Auth, RLS and CTG One server-side authorization. Secrets such as service-role keys must never enter `VITE_*` variables or the client bundle.

## Safety boundary

Deployment repair must not enable `VITE_CANONICAL_WALLET_BROADCAST_ENABLED`, widen CTG One server execution mode, alter ledger/identity authority, or turn quote/informational surfaces into money movement.
