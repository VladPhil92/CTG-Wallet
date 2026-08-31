# Canonical Signing Boundary

This document records the fail-closed signing boundary for CTG One Wallet after the canonical Polygon send lifecycle was aligned with `ctg_one_website` migration `0088_wallet_chain_reconciliation_v1`.

## Authoritative execution path

The only reviewed client path allowed to obtain an ethers signer and broadcast a Polygon transaction is `src/services/walletSendExecution.ts`, invoked from the feature-gated canonical `SendScreen` flow after:

1. canonical CTG One authentication;
2. durable server-created intent;
3. read-only client preflight;
4. independent CTG One trusted simulation;
5. durable server authorization;
6. second explicit user confirmation;
7. canonical Privy wallet revalidation.

The returned transaction hash is persisted before registration. Recovery after a returned hash is registration-only; it must never trigger a second broadcast.

## Legacy paths

Legacy signing surfaces remain only as compatibility exports and fail closed:

- `authAdapter.useWalletSigner()` cannot return a live provider or signer;
- `blockchainService.getBrowserProvider()` is disabled;
- `blockchainService.sendToken()` is disabled;
- `swapService.executeSwap()` is disabled.

The Swap UI is quote-only until a separately reviewed durable swap-intent lifecycle exists. It must not mutate local balances or fabricate confirmed transactions.

## CI enforcement

`scripts/test-wallet-signing-boundary.mjs` recursively scans TypeScript source and rejects signer/broadcast primitives outside the canonical executor. It also verifies that legacy signing and swap execution surfaces remain fail-closed and that Swap does not fabricate financial state.

Public broadcast remains gated by `VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false` until controlled canary evidence is approved.
