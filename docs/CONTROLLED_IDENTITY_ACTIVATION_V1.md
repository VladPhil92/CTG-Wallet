# CTG One Wallet — Controlled Privy + Canonical Identity Activation V1

## Objective

Activate the canonical CTG One → Privy identity path in the production Wallet without widening any financial execution capability.

The production profile is intentionally asymmetric:

- `VITE_PRIVY_JWT_AUTH_ENABLED=true`
- `VITE_CANONICAL_WALLET_IDENTITY_LINK_ENABLED=true`
- `VITE_CANONICAL_WALLET_CANARY_BUILD=false`
- `VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false`

This permits canonical authentication and an explicit trusted identity-link request while keeping the financial canary and every transaction broadcast path closed.

## Authority model

1. CTG One / Supabase remains the primary application identity and session authority.
2. Privy is subordinate custody/signing infrastructure. Direct Privy login is not the canonical CTG identity path.
3. The browser never supplies an authoritative wallet address to the identity-link endpoint.
4. CTG One verifies the Privy identity token server-side and derives the embedded EVM wallet from signed provider claims.
5. Existing embedded wallets must be preserved. The Wallet keeps `createOnLogin: 'off'`; no replacement wallet is silently provisioned.
6. Any user/principal/address ambiguity or legacy mismatch fails closed and requires review.

## Production certification before a real-user parity test

Automated production evidence must prove all of the following before a real account is used:

- the exact reviewed `master` SHA is live on the canonical Vercel origin;
- the runtime manifest exposes `privyJwtAuth=true` and `canonicalIdentityLink=true`;
- the runtime manifest still exposes `canaryBuild=false` and `broadcast=false`;
- unauthenticated identity-proof requests fail closed with `401 UNAUTHENTICATED`;
- unauthenticated identity-link requests fail closed with `401 UNAUTHENTICATED`;
- the canonical Wallet origin receives the expected CORS contract for both proof and link endpoints;
- unknown origins are denied;
- CI, unit tests, lint, typecheck, build and Browser E2E are green.

## First real Web ↔ PWA parity procedure

Use one controlled CTG One account whose ownership and historical Wallet provenance are known.

1. Sign into CTG One on the web Wallet with the canonical email/password flow.
2. Unlock the local four-digit Wallet PIN boundary.
3. Confirm Privy derives a session from the canonical CTG One JWT; do not use a separate Privy login.
4. If the account has a historical embedded Wallet, use only `legacy_preserve` after the trusted legacy inventory/evidence is present. Otherwise use `new` only for an account that is known not to have a historical Wallet.
5. Confirm CTG One reports exactly one verified Privy identity link and exactly one verified primary embedded EVM account.
6. Record the canonical EVM address displayed by the verified read model.
7. Open/install the PWA using the same canonical CTG One account and unlock its local PIN boundary.
8. Confirm the PWA resolves the same Privy principal and the exact same embedded EVM address.
9. Confirm the server-issued `ctg-wallet-identity-proof-v1` passes the principal-binding digest validation on both surfaces.
10. Stop immediately if either surface reports a different address, more than one embedded Privy wallet, a principal mismatch, a legacy mismatch, or an unverifiable identity proof.

No token transfer, transaction signing, broadcast, deposit or withdrawal is part of this parity procedure.

## Expected fail-closed signals

- `WALLET_IDENTITY_NOT_CONFIGURED`: server-side Privy identity verification is not fully configured. Verify the CTG One production `PRIVY_JWT_VERIFICATION_KEY` and Privy app identifier; never place either server secret in a Vite variable.
- `PRIVY_SESSION_REQUIRED` / `PRIVY_IDENTITY_TOKEN_REQUIRED`: canonical JWT → Privy session derivation is incomplete.
- `WALLET_IDENTITY_CONFLICT`, `LEGACY_WALLET_MISMATCH`, `LEGACY_PROVIDER_IDENTITY_MISMATCH`: stop and review provenance; never retry in another link mode to bypass the conflict.
- `CANONICAL_WALLET_AMBIGUOUS`: more than one embedded Privy wallet is active; stop before signing.
- identity-proof principal/address mismatch: stop and review the CTG One ↔ Privy binding.

## Exit criteria

This phase is complete when one controlled real account passes Web ↔ PWA identity parity with the same canonical CTG user, same Privy principal, same embedded EVM address and valid server-issued identity proof, while `canaryBuild=false` and `broadcast=false` remain observable in the production runtime manifest.

Only after that evidence is reviewed may a separate financial-canary phase be proposed. That phase must have its own allowlist, limits, explicit human confirmation and no automatic rebroadcast behavior.
