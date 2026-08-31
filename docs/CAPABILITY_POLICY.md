# CTG Wallet — Capability-Driven UX Contract

**Status:** canonical client policy  
**Last review:** 2026-08-31

## Purpose

CTG Wallet must never infer production availability from the existence of a screen, dependency, provider SDK or local feature flag. Product availability is derived from authenticated CTG One contracts and may only be narrowed further by client build restrictions.

## Authority rule

```text
CTG One authenticated overview
        ↓
canonical capability flags
        ↓
client capability policy
        ↓
visible / controlled / read-only / unavailable UX
```

A client build flag cannot promote an unavailable public server capability into a general production feature. The only exception represented today is the explicitly controlled crypto-send canary, which remains subject to independent server preflight, allowlist, simulation, execution revalidation and kill-switches.
A client build flag cannot promote an unavailable public server capability into a general production feature. The explicitly controlled Polygon send canary remains subject to CTG One server guardrails, informed-signing requirements, preflight, trusted simulation, execution revalidation and kill-switches.

## Current capability matrix

| User-facing action | State | Authority / condition |
| --- | --- | --- |
| Saldo CTG read | Enabled when overview is valid | `ctg-wallet-overview-v2` |
| Recargar Saldo CTG | Enabled only when `copTopUp=true`, KYC verified and a canonical `copTopUp` action is present | CTG One `/dashboard/depositos` handoff |
| Receive crypto | Enabled only with a verified primary Privy EVM account | CTG One identity/external account projection |
| Send crypto | Controlled canary only | Canary build + CTG One server guardrails; public `moneyMovement` remains closed |
| Swap | Read-only quote | No canonical swap intent/execution lifecycle yet |
| Recargar Saldo CTG | Enabled only when `copTopUp=true`, KYC is verified and a canonical action is present | CTG One `/dashboard/depositos` handoff |
| Receive crypto | Polygon only, with verified primary Privy EVM account | CTG One external-account projection; no local/watch-only address may be a deposit destination |
| Send crypto | Controlled canary only | Existing canary build + CTG One server guardrails + informed signing; public money movement remains closed |
| Swap | Read-only quote | No canonical swap execution lifecycle yet |
| Withdraw to bank | Unavailable | No canonical off-ramp intent/provider/reconciliation contract yet |
| Buy crypto | Unavailable | No canonical third-party on-ramp capability yet |

## Financial invariant

When a capability is unavailable or read-only, the client MUST NOT:

- mutate canonical balances in Zustand/localStorage;
- fabricate a confirmed transaction;
- fabricate a transaction hash;
- describe a third-party provider as operational without a reviewed capability contract;
- treat a quote as settlement evidence;
- expose a local API key as sufficient proof of production readiness.

## Funding policy

The current supported funding experience is **Recargar Saldo CTG**. The client consumes the authenticated overview action and hands the user to the exact CTG One path pinned by the contract. Payment evidence is verified and reconciled by CTG One before the ledger changes.

Crypto purchase through a third-party provider is a separate future capability and must not be conflated with Saldo CTG funding.
- expose a local API key as sufficient proof of production readiness;
- publish a locally stored or placeholder address as a canonical deposit destination.

## Funding policy

The current supported funding experience is **Recargar Saldo CTG**. The client consumes the authenticated overview action and hands the user to the CTG One path pinned by the contract. Payment evidence is verified and reconciled by CTG One before the ledger changes.

Third-party crypto purchase is a separate future capability and must not be conflated with Saldo CTG funding.

## Receive policy

The only receive rail published by this client is the verified primary Privy EVM address on Polygon. Bitcoin watch-only addresses and EVM addresses displayed for non-canonical networks remain portfolio/navigation data only until CTG One publishes an explicit receive capability for those networks.

## Required lifecycle for future money movement

Any future swap, bank withdrawal, public crypto send or third-party crypto purchase must define, at minimum:

1. versioned capability and contract;
2. authenticated/authorized server-created intent;
3. idempotency;
4. verified destination/account/provider data;
5. explicit user confirmation and required step-up;
6. execution evidence;
7. durable registration;
8. trusted independent reconciliation;
9. canonical activity projection;
10. rollback/kill-switch and observability criteria.

## Cross-repository relationship

- `ctg_one_website` is the canonical identity, Saldo CTG ledger and wallet API authority.
- `CTG-Wallet` is a client and signer surface; it does not own COP truth.
- Public marketing on `ctgone.com/wallet` must mirror this matrix and must not advertise a future rail as live.
- `CTG-Wallet` is a client/signing surface; it does not own COP truth.
- Nvet Care remains a separate bounded context federated through CTG One identity.
- Public marketing on `ctgone.com/wallet` must mirror the runtime capability posture and must not advertise a future rail as live.
