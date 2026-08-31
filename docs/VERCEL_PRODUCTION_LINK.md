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

The repaired production deployment must resolve to the current `master` merge `f0fa797530a783a8618be4a1038ddb06a520ca6d` or to a later descendant containing it.

That baseline includes:

- viewport-native mobile/PWA shell;
- informed signing and Polygon gas diagnostics;
- capability-driven financial UX;
- Polygon-only canonical receive destination;
- fail-closed bank off-ramp and third-party crypto purchase surfaces;
- public crypto send remaining closed unless a separately reviewed canary explicitly opens all required client and server guardrails.

## Certification rule

A Git connection alone does not prove production is current. Production is certified only when Vercel deployment metadata identifies `master` and a commit equal to or descended from the target baseline, the deployment reaches `READY`, and the canonical production domain resolves to that deployment.

## Safety boundary

Deployment repair must not enable `VITE_CANONICAL_WALLET_BROADCAST_ENABLED`, widen CTG One server execution mode, alter ledger/identity authority, or turn quote/informational surfaces into money movement.
