# Privy legacy convergence v2

This phase closes the runtime gap between an interactive Privy login and the canonical CTG One wallet identity bootstrap.

## Production invariant

The `useLogin` modal trigger is not treated as completion. The legacy ceremony advances only after Privy's `onComplete` callback returns the authenticated historical principal. Signup remains disabled and stale Privy sessions are cleared first.

## Ordered ceremony

1. Require an authenticated CTG One/Supabase session and enabled canonical identity-link feature gates.
2. Clear any stale Privy session.
3. Start Privy login with `disableSignup: true`.
4. Wait for `useLogin.onComplete`; cancellation/error and timeout fail closed.
5. Reject any unexpected new-user result.
6. Link the CTG One JWT to that exact authenticated Privy DID through `useLinkJwtAccount`.
7. Refresh Privy user data and identity tokens until the signed token exposes exactly one `custom_auth` relationship for the canonical CTG One UUID.
8. Submit only the canonical bearer token plus signed `Privy-ID-Token` to CTG One's legacy bootstrap endpoint.
9. Refresh the CTG One wallet overview. Signing remains blocked until the canonical read model reports a verified primary identity and the existing proof gate succeeds.

## Security properties

- No wallet address, Privy DID, source digest, seed phrase, or private key is accepted from the browser as authority.
- No replacement embedded wallet is created during the recovery ceremony.
- Client JWT parsing is used only to avoid a stale-token race. CTG One remains authoritative and re-verifies the ES256 signature, issuer, audience, freshness, canonical relationship, and embedded wallet server-side.
- No transaction broadcast capability is enabled by this phase.
