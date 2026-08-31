# CTG Wallet — Canonical Correlation & Stuck-State Operations V1

## Scope

This client tranche aligns CTG Wallet lifecycle telemetry with CTG One server operations without exposing durable intent IDs or financial payloads.

The client does not become a monitoring authority and the server does not become a signing authority. Public send and real-money execution remain gated.

## Shared fingerprint

For any existing canonical intent UUID, CTG Wallet derives the same operational fingerprint as CTG One:

1. trim and lowercase the UUID;
2. compute SHA-256 in the browser Web Crypto API;
3. encode the digest as lowercase hexadecimal;
4. retain the first 16 hexadecimal characters.

The fingerprint is emitted only as `ctg.wallet.intent_fingerprint` or the equivalent lifecycle breadcrumb field. The raw UUID is never attached to Sentry.

The following remain excluded from telemetry: canonical user ID, authentication tokens, wallet addresses, destination addresses, transaction hashes, token quantities, fiat values, balances, KYC data, private keys, signing payloads, request bodies and response bodies.

## Covered stages

A fingerprint is available for routes whose URL already contains a durable intent UUID:

- `authorize`;
- `execution_revalidation`;
- `client_provenance`;
- `submit`;
- `reconcile`;
- `evidence`.

The reviewed local `broadcast` boundary receives the durable intent UUID from the already-authorized object, hashes it before telemetry and emits only the fingerprint.

`intent_create` intentionally has no fingerprint. The new UUID exists only in the response payload, and the observability layer must not inspect response bodies merely to obtain correlation metadata.

## Broadcast-before-submit interpretation

A successful local `broadcast` span followed by no successful `submit` span for the same fingerprint is an operational signal that the exact transaction hash may be held in local recovery awaiting CTG One registration.

That signal must never trigger another broadcast. Recovery after a provider has returned a transaction hash remains registration-only: submit the exact locally persisted hash to CTG One and then allow trusted server reconciliation to continue.

A server-side `authorized` alert with a matching successful client broadcast fingerprint is therefore treated as possible registration loss, not as permission to sign again.

## Failure semantics

Correlation is best-effort observability and is never a correctness dependency. If Web Crypto cannot compute the fingerprint, the financial operation follows its existing authorization and recovery rules while telemetry simply omits the correlation tag.

Sentry failure, fingerprint failure or missing telemetry cannot mutate an intent, synthesize a hash, change reconciliation evidence or authorize money movement.

## Safety gates

General builds remain fail-closed:

- `VITE_CANONICAL_WALLET_CANARY_BUILD=false`
- `VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false`

This tranche does not enable a Polygon canary and does not move funds.

## Exit criteria

- dynamic intent HTTP stages emit only the 16-character SHA-256 fingerprint;
- the local broadcast boundary uses the same fingerprint;
- request/response bodies and headers remain unread by the observability layer;
- raw intent IDs are never used as Sentry tags, span attributes or breadcrumb values;
- platform invariants, lint, TypeScript, tests, build and Browser E2E remain green.
