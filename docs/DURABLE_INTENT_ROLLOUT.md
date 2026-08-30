# Durable Wallet Intent V1 rollout

This slice establishes the first real step of the canonical transaction lifecycle:

`created -> authorized -> submitted -> pending_external -> confirmed_external -> reconciled`

Only **creation** is operationalized here.

## What is enabled

- Authenticated CTG One users can request a server-created `crypto_send` intent.
- The initial rail is Polygon (`chainId=137`).
- Creation is idempotent and bounded by a 15-minute intent expiry.
- The immutable request binds asset, amount in base units and destination address.
- The client parses the returned intent as untrusted transport data.
- Replays with the same idempotency key are accepted only for the identical payload.

## What remains disabled

- authorization;
- blockchain signing;
- transaction broadcast;
- tx-hash registration;
- confirmation/reorg tracking;
- reconciliation;
- journal posting;
- COP mutation;
- automatic retries that could duplicate money movement.

A `created` intent is evidence of user intent only. It is **not** evidence that assets moved.

## Paired backend requirement

This client change requires the paired `ctg_one_website` Wallet Intent V1 creation boundary to be deployed first. Until that server endpoint is available, no UI surface should call `createCanonicalCryptoSendIntent()`.

## Next gate

The next transaction-engine slice should implement a separately reviewed authorization + signer handoff that:

1. refetches canonical identity and the verified primary Privy EVM account;
2. checks intent expiry and immutable payload;
3. produces a human-readable transaction simulation/summary;
4. authorizes exactly one intent transition;
5. registers the resulting tx hash immediately after broadcast;
6. never retries broadcast by creating a second financial fact.
