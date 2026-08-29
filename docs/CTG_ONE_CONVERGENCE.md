# CTG-Wallet → CTG One Wallet convergence

Status: **migration foundation / no auth cutover**  
Canonical tracker: `VladPhil92/ctg_one_website#259`  
Legacy tracker: #16

## Purpose

This repository will not remain a second CTG wallet/account system. Its durable Web3 and mobile capabilities will become clients/modules of the canonical **CTG One Wallet**.

The canonical CTG application identity is the Supabase user UUID (`auth.users.id` / `profiles.id`) owned by `ctg_one_website`. Privy remains responsible for embedded-wallet/key/signing capability, but `privyUser.id` must no longer be treated as the primary CTG account identifier after convergence.

## What remains authoritative here

The client may continue to:

- obtain an EVM signer from the linked Privy wallet;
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
expected legacy address != provider wallet address
                       ↓
                 STOP MIGRATION
```

The application must not silently accept a newly-created/replacement embedded wallet as if it were the legacy wallet.

## Stop conditions

Require operator review if:

- canonical CTG user ID is missing or invalid;
- Privy user ID is missing;
- returned EVM address is invalid;
- expected legacy wallet and returned wallet differ;
- one Privy user would map to multiple canonical CTG users;
- one wallet address would map to multiple canonical CTG users.

Cross-user uniqueness is ultimately enforced by the canonical CTG One database. The helper introduced in this repository provides an additional client/migration guard, not the source of truth.

## Planned runtime cutover

Runtime auth changes are deliberately deferred until the trusted identity-link boundary in `ctg_one_website` is reviewed and deployed. The later sequence is:

1. CTG One authenticates the user with Supabase.
2. The trusted bridge verifies/links the Privy identity to that canonical user.
3. The legacy address is compared and preserved where applicable.
4. This client receives canonical CTG user context plus linked wallet provider context.
5. `WalletUser.id` stops being derived from `privyUser.id`.
6. KYC/account/financial state is read from CTG One APIs/read models.
7. Privy remains available for signatures and wallet operations.

Until that bridge exists, `PrivyProvider` and `authAdapter` remain operationally unchanged to avoid an unsafe partial auth migration.
