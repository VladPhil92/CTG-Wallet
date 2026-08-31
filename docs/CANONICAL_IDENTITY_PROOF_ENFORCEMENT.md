# Canonical Identity Proof Client Enforcement V1

## Objective

CTG Wallet must not render its authenticated wallet surface merely because a CTG One read model reports a verified wallet. The active client session must prove that the current canonical CTG user, current Privy principal and active embedded Polygon/EVM wallet are the same identities attested by CTG One.

The authoritative server endpoint is `GET /api/wallet/identity/proof` on `ctgone.com`.

## Enforcement sequence

For a canonical identity whose wallet link is already `verified`, the application now requires all of the following before `WalletApp` is rendered:

1. the local device PIN boundary is unlocked;
2. the canonical Supabase/CTG One session is authenticated;
3. Privy custom JWT authentication is ready and authenticated;
4. exactly one verified primary Privy EVM account exists in the canonical overview;
5. the active embedded Privy wallet address matches that canonical account;
6. the server identity proof is fetched with the canonical bearer token and no cookies;
7. the proof canonical user, wallet address, link mode and legacy-preservation flag agree with the current canonical read model;
8. the client recomputes the SHA-256 principal-binding digest with the active `did:privy:*` principal and compares it to the server proof.

Any failure keeps the wallet surface closed. Identity conflicts are never auto-repaired, auto-relinked or replaced with a new wallet.

## Principal-binding digest

The client reproduces the exact server material as UTF-8 text joined with a NUL byte (`\0`), in this order:

- `ctg-wallet-identity-proof-v1`
- canonical CTG/Supabase user UUID
- current Privy user ID
- normalized lowercase EVM address
- canonical link mode (`new` or `legacy_preserve`)
- server identity verification timestamp

The resulting SHA-256 digest is compared with `principalBindingDigestSha256` from the server response.

The raw Privy provider principal is intentionally not returned by CTG One. If an upstream response ever exposes `provider_user_id`, `providerUserId` or `privyUserId`, the client treats the payload as a contract violation and fails closed.

## State and privacy

Identity proof data lives only in React Query memory. It is not written to Zustand, `localStorage`, `sessionStorage`, IndexedDB or the service worker. The query is refreshed on focus and reconnect and has a short stale window.

## Financial safety boundary

This phase does **not** enable blockchain broadcast, COP settlement, top-up settlement, automatic wallet creation, migration mutation or a real-money canary. It is an authorization prerequisite that narrows access to the existing financial surface.

The Polygon canary remains a separate release decision and must retain its existing preflight, signing, submission, reconciliation and evidence controls.
