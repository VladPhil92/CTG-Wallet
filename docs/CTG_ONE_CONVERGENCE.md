# CTG-Wallet → CTG One Wallet convergence

Status: **canonical bridge available / guarded client convergence / no unrestricted money movement**  
Canonical tracker: `VladPhil92/ctg_one_website#259`  
Legacy tracker: #16

## Purpose

This repository will not remain a second CTG wallet/account system. Its durable Web3 and mobile capabilities will become clients/modules of the canonical **CTG One Wallet**.

The canonical CTG application identity is the Supabase user UUID (`auth.users.id` / `profiles.id`) owned by `ctg_one_website`. Privy remains responsible for embedded-wallet/key/signing capability, but `privyUser.id` must not be treated as the primary CTG account identifier after convergence.

## What remains authoritative here

The client may continue to:

- obtain an EVM signer from the linked Privy wallet only after canonical wallet-address verification;
- query blockchain balances and transaction state;
- request signatures and broadcast user-authorized chain transactions;
- render portfolio, send/receive, swap and ecosystem UX;
- cache read models for responsive UI;
- provide the future Capacitor mobile shell.

It must not become authoritative for:

- CTG user identity;
- KYC status;
- COP balance;
- bank/Bre-B reconciliation;
- Investment ownership/settlement;
- server authorization;
- final transaction history outside chain state.

## Identity contract

During transition, every authenticated wallet session must be representable as:

```text
canonicalCtgUserId  = Supabase auth.users.id
privyUserId         = linked external provider identity
walletAddress       = existing/verified embedded EVM address
legacyPreserved     = whether this address predates convergence
```

`canonicalCtgUserId` and `privyUserId` are intentionally different fields.

## Legacy-preservation invariant

If a legacy wallet address is already recorded for the Privy user, a convergence flow must compare the address returned by the active wallet provider with the expected legacy address before proceeding.

For EVM addresses the comparison is case-insensitive. A mismatch is a hard stop:

```text
expected canonical/legacy address != active provider wallet address
                                  ↓
                        STOP SIGNING / MIGRATION
```

The application must not silently accept a newly-created/replacement embedded wallet as if it were the legacy wallet.

The server remains the source of truth. `ctg_one_website` stores server-only legacy migration evidence and enforces uniqueness for canonical user, Privy provider identity and normalized EVM address. The client guard is defense in depth: before obtaining an `ethers` signer, it requires exactly one verified primary Privy EVM account from the canonical `/api/wallet/overview` read model and requires that address to match the active Privy wallet.

## Legacy identity inventory procedure

Before enabling canonical Privy JWT authentication for production users, create a deterministic legacy inventory from the existing Privy tenant. Do not infer or recreate addresses from browser state.

The inventory artifact must contain, at minimum:

```text
captured_at
privy_user_id
wallet_address
wallet_type
source
```

Rules:

1. Capture the export from the authoritative Privy tenant or approved server-side Privy tooling.
2. Normalize EVM addresses to lowercase only for comparison/indexing; preserve the original exported value in the evidence artifact.
3. Reject the inventory if one `privy_user_id` appears with multiple embedded EVM addresses unless an operator resolves the history explicitly.
4. Reject the inventory if the same normalized EVM address is claimed by multiple Privy users.
5. Compute and retain a SHA-256 digest of the immutable source artifact before loading any migration evidence into CTG One.
6. Load evidence only through trusted operator/service-role tooling. Browser clients must never write or mark legacy evidence.
7. Do not delete or rewrite consumed evidence after linking; preserve it for audit and rollback analysis.

## Runtime signer guard

The client signing boundary is fail-closed:

1. A canonical Supabase session must exist.
2. `/api/wallet/overview` must be available.
3. The overview must contain exactly one `provider=privy`, `chainFamily=evm`, `isPrimary=true`, `status=verified` account.
4. The active Privy wallet address must equal that canonical address case-insensitively.
5. Only then may the client request the EIP-1193 provider and construct an `ethers` signer.

Missing canonical data, no verified primary account, duplicate verified primary accounts, or an address mismatch all disable signing and require remediation/operator review. A local PIN or biometric unlock does not override this guard.

## Stop conditions

Require operator review if:

- canonical CTG user ID is missing or invalid;
- Privy user ID is missing;
- returned EVM address is invalid;
- expected legacy/canonical wallet and returned wallet differ;
- no verified primary Privy EVM account exists when signing is requested;
- more than one verified primary Privy EVM account exists;
- one Privy user would map to multiple canonical CTG users;
- one wallet address would map to multiple canonical CTG users.

Cross-user uniqueness is ultimately enforced by the canonical CTG One database. The helpers in this repository provide additional client/migration guards, not the source of truth.

## Runtime convergence sequence

The trusted identity-link boundary is now present on the CTG One side, but production cutover remains staged and fail-closed. The sequence is:

1. CTG One authenticates the user with Supabase.
2. The trusted server bridge verifies/links the Privy identity to that canonical user.
3. For known legacy users, server-only migration evidence requires preservation of the recorded embedded wallet address.
4. This client receives canonical CTG user context and consumes the canonical wallet overview read model.
5. `WalletUser.id` is derived from the canonical Supabase user, never `privyUser.id`.
6. KYC/COP/account/financial state is read from CTG One APIs/read models.
7. Privy remains available for custody/signatures only when the runtime signer guard passes.
8. COP top-up remains a controlled handoff to CTG One and never mutates balance in this client.

`VITE_PRIVY_JWT_AUTH_ENABLED` remains a controlled rollout flag. Do not enable it broadly until the Privy tenant is configured to trust the CTG One issuer/audience/JWKS, the legacy identity inventory has been captured and reviewed, and CI can execute normally again.
