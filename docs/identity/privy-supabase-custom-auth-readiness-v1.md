# Privy ↔ Supabase Custom Auth Readiness V1

## Purpose

CTG One owns the canonical product identity in Supabase. Privy is subordinate to that identity and preserves the existing embedded EVM wallet/signing principal. The legacy convergence flow therefore authenticates the historical Privy account first and only then links the current CTG One Supabase JWT with `useLinkJwtAccount().linkWithCustomJwt()`.

This phase adds a fail-closed readiness boundary so a missing Privy Custom Auth configuration or an incompatible Supabase JWT cannot silently degrade into another OTP loop.

## Production contract

The browser may submit only the authenticated CTG One Supabase access token to Privy's Custom JWT linking API. Before that boundary CTG Wallet checks only non-authoritative token shape:

- JWT has three segments;
- signing algorithm is `ES256` or `RS256`;
- `sub` equals the authenticated CTG One user id;
- issuer equals `${VITE_CTG_ONE_SUPABASE_URL}/auth/v1`;
- audience includes `authenticated`;
- token is not expired.

These checks do **not** verify the JWT signature. Privy verifies the external JWT server-side. CTG One separately verifies the resulting Privy identity token and derives wallet provenance server-side before persisting the relationship.

## Privy Dashboard configuration required

Use the same Privy application whose App ID is deployed as `VITE_PRIVY_APP_ID`.

1. Ensure Custom Auth / JWT-based authentication is enabled for the Privy application. If the feature is not available, enable or request Custom Auth Support under the Privy integrations/plugins area.
2. Under User management → Authentication → JWT-based auth, configure the external identity provider for the CTG One Supabase project.
3. The authentication environment must allow **client-side** JWT authentication because the browser SDK calls `linkWithCustomJwt()` directly. Enabling both client-side and server-side is acceptable when required by the wider application architecture.
4. Configure the Supabase JWKS endpoint:
   `https://<SUPABASE_PROJECT_REF>.supabase.co/auth/v1/.well-known/jwks.json`
5. Use `sub` as the JWT user/ID claim.
6. Restrict the expected audience to `authenticated` when the Privy configuration exposes an audience constraint.
7. If Privy exposes an issuer constraint, use:
   `https://<SUPABASE_PROJECT_REF>.supabase.co/auth/v1`
8. Add the canonical production browser origin under Privy App settings / Domains:
   `https://wallet.ctgone.com`

Do not use a wildcard Vercel origin as the production trust boundary. Add an exact preview origin only when a reviewed preview needs to exercise Privy.

## Supabase signing-key requirement

Privy must be able to verify the Supabase JWT from public key material. The production Supabase Auth signing key therefore needs an asymmetric algorithm compatible with the Privy integration (`ES256` or `RS256`). A legacy `HS256` signing secret is intentionally rejected by the client readiness gate because it cannot be safely represented by the public JWKS trust model used here.

## Readiness UI

When the authenticated CTG One session exists but the external identity boundary is not ready, the wallet renders `data-ctg-privy-custom-auth-readiness="blocked"` and a privacy-safe code. It never displays the JWT, user id, Privy DID, wallet address, OTP or any secret material.

Important codes:

- `privy-custom-auth-not-enabled`
- `jwt-alg-unsupported`
- `jwt-issuer-mismatch`
- `jwt-audience-mismatch`
- `jwt-subject-mismatch`
- `jwt-expired`
- `canonical-token-missing`
- `jwt-malformed`

## Financial safety unchanged

This phase does not:

- create or replace a wallet;
- widen identity authority to the browser;
- alter Saldo CTG;
- create a transaction intent;
- sign or broadcast a blockchain transaction;
- enable `VITE_CANONICAL_WALLET_BROADCAST_ENABLED`.

After the external Privy configuration is verified, the next production proof remains:

`historical Privy authentication → custom_auth link → refreshed Privy identity token → CTG One legacy-bootstrap → verified Wallet Overview`.
