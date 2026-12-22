# CTG One Wallet — Canonical Architecture

Status: active architecture contract for the `CTG-Wallet` client and its convergence with `VladPhil92/ctg_one_website`.

## Product decision

CTG One Wallet is **one logical wallet product** exposed through multiple clients:

- `ctgone.com` provides the canonical web account/wallet surface and server APIs;
- `CTG-Wallet` provides the installable PWA and Capacitor mobile client, plus reusable Web3 UX;
- both clients must resolve to the same CTG user identity and the same authoritative data sources.

This repository must never become a second financial backend or a second canonical identity system.

## Source-of-truth matrix

| Domain | Canonical authority | CTG-Wallet responsibility |
| --- | --- | --- |
| User identity | Supabase `auth.users.id` / `profiles.id` in CTG One | Authenticate/associate the client with the canonical CTG user |
| KYC | CTG One/Supabase | Display status; never maintain a competing local KYC truth |
| COP balance | CTG One financial ledger / compatibility projection during migration | Read/display only until canonical money-movement APIs are enabled |
| Wallet identity link | CTG One trusted Supabase↔Privy mapping | Preserve and use the verified linked Privy identity |
| EVM keys/signing | Privy embedded wallet | User signing boundary; never expose private keys |
| Crypto balances | Blockchain state | Read chain state and present it without rewriting it as CTG ledger balance |
| Crypto transaction lifecycle | Chain + CTG One durable intent/reconciliation records | Request/sign; CTG One records intent/hash/reconciliation |
| Investments | CTG One Investment OS ledger | Display positions/status through canonical APIs |
| Client state | Browser/app memory and Zustand | Preferences, navigation and ephemeral UX cache only |

## Non-negotiable invariants

1. A legacy Privy/EVM address must never be silently replaced during account migration.
2. `Privy user id` must never replace the canonical Supabase/CTG user UUID.
3. Zustand, localStorage, PIN state and optimistic UI are not financial books of record.
4. Client-side PIN/biometric app lock is a UX/device-security layer, not sufficient authorization for server-side money movement.
5. A user-submitted bank receipt, crypto hash or other evidence is a claim until the canonical backend independently reconciles it.
6. API/provider secrets must never be stored in `VITE_*` variables; Vite variables are public client configuration.
7. Financial/API responses must not be served from an offline cache as if they were current balances.
8. Web, PWA, Android and iOS must use the same wallet domain language, versioned read contract and visual identity.

## Financial integration (read-only extension)

CTG One produces optional `ctg-financial-integration-v1` inside the existing overview; Wallet validates owner, version, safe COP cents and explicitly disabled live rails. Display PISÁO outstanding principal and registered payments separately from available COP. Card waitlist status is not card issuance. Missing or invalid extension is unavailable; no local substitute and no writes. Backend deploys first; old/new clients remain compatible. See the [master integration plan](https://github.com/VladPhil92/ctg_one_website/blob/main/docs/architecture/CTG_FINANCIAL_INTEGRATION_MASTER_PLAN.md).

## Canonical read contract

The current convergence contract is:

`ctg-wallet-overview-v2`

It is produced by `ctg_one_website` and parsed by `src/services/canonicalWalletOverview.ts` in this repository. It currently covers:

- canonical user and KYC status;
- CTG One COP compatibility balance;
- Privy identity-link state;
- verified external wallet accounts;
- Polygon portfolio positions;
- normalized wallet activity;
- capability flags that keep money movement and journal posting fail-closed.

A future contract version must be introduced explicitly. The mobile client must fail closed on unsupported versions rather than interpreting new authority semantics by guesswork.

## Transaction architecture target

Every money-moving operation should converge on the following lifecycle:

`intent -> authorization -> signer/provider/bank -> external reference or tx hash -> reconciliation -> authoritative ledger/event -> unified history`

The browser must not make a local balance mutation authoritative. Optimistic state may improve UX, but confirmed state comes back through CTG One and/or the relevant blockchain.

## Web and mobile responsibilities

### `ctg_one_website`

Owns canonical identity, KYC, COP financial authority, investments, server-side provider credentials, reconciliation, audit and web wallet APIs.

### `CTG-Wallet`

Owns installable wallet UX, native packaging, local device lock, Web3 signing UX, QR/send/receive flows, chain-facing presentation, notifications and mobile lifecycle integration.

### Shared product layer

Both surfaces use the CTG One dark/gold design language. The canonical baseline is:

- background `#031B2E` (deep navy; a deliberate Wallet divergence from the CTG One `#050505` page background — gold accents and status colours stay canonical);
- accent `#C9A962`;
- accent light `#D4B676`;
- accent dark `#A68B4B`;
- primary text `#FFFFFF`;
- secondary text `#E5E5E5`;
- muted text `#B0B0B0`;
- success `#34D399`;
- error `#F87171`;
- headings: Outfit;
- body: DM Sans.

`src/components/ui/tokens.ts` is the mobile/PWA mirror of this contract.

## Security boundary

The client may hold public configuration and user-authorized signing capability. It must not hold:

- Supabase service-role keys;
- private bank credentials;
- private RPC/provider administration credentials;
- server API secrets;
- treasury private keys;
- raw authentication signing secrets.

Any existing integration that requires a secret in a `VITE_*` variable is considered legacy/experimental and must be moved behind a CTG One server endpoint before production activation.

## Current rollout posture

The canonical portfolio/history integration is read-oriented. Existing legacy send, swap and off-ramp code is useful implementation material, but it must not be treated as production-authoritative until each flow is migrated to durable intents, verified signing context and server/chain reconciliation.
