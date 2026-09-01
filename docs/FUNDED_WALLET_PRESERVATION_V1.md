# Funded Wallet Preservation V1

## Purpose

CTG Wallet may already custody real assets. Once a wallet is funded, identity convergence is not an account-provisioning problem: the historical Privy wallet must remain the only wallet that can expose or sign for those assets unless an explicit, separately reviewed migration is performed.

This phase adds a deterministic asset-authority boundary between CTG One's verified primary Privy wallet and the Polygon portfolio projected by Wallet Overview V2.

## Invariants

1. **No replacement wallet creation.** Privy embedded-wallet provisioning remains `createOnLogin: 'off'` during convergence.
2. **No silent reassignment.** The canonical Polygon portfolio account must equal the single verified primary Privy EVM address.
3. **Every position belongs to the same wallet.** A position carrying another account address is a blocking contract violation.
4. **No duplicate asset authority.** Native Polygon and each ERC-20 contract may appear at most once in the canonical portfolio.
5. **Raw balances are blockchain integers.** A negative, decimal, signed or otherwise malformed `rawBalance` is rejected.
6. **Degraded reads never become signing authority.** A degraded/unavailable Polygon projection may remain visible as read-only state, but executable crypto-send capability stays closed.
7. **Zero balance does not change identity.** Preservation depends on wallet identity, not the amount currently held.
8. **Legacy direct signing remains disabled.** The only reviewed broadcast function continues to be the canonical send executor, after server authorization and wallet-address parity checks.
9. **Broadcast remains disabled in production.** This phase certifies ownership/read authority and does not turn on real transaction transmission.

## Enforcement points

### Canonical overview boundary

`useCanonicalWalletOverview` validates every fetched Wallet Overview before financial screens receive it. Deterministic cross-wallet/account inconsistencies fail closed. Transient blockchain degradation remains available for read-only presentation.

### Asset authority service

`walletAssetAuthority.ts` produces `ctg-wallet-asset-authority-v1` assessments:

- `ready`: portfolio is available and belongs to the verified primary wallet;
- `read_only`: identity/read infrastructure is incomplete or degraded, without a deterministic ownership contradiction;
- `blocked`: the server contract projects another account, malformed positions, duplicate assets or an impossible funded-wallet state.

Only `ready` is executable.

### Capability policy

The controlled crypto-send capability now requires both the reviewed canary build and `assetAuthority.executable === true`. A client environment flag can narrow access but cannot promote a degraded or mismatched portfolio into signing authority.

## Financial safety

The COP ledger and blockchain balances remain separate authorities. This phase does not merge accounting domains, move assets, alter token balances, import private keys, expose seed phrases or perform a transaction.

Production broadcast remains off until a later phase explicitly certifies a real user-specific signing ceremony, amount/destination review, server allowlist, kill switch, on-chain reconciliation and rollback/recovery evidence.
