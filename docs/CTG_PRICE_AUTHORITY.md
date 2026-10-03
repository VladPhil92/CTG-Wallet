# CTG Fiat Price Authority

**Effective:** 2026-10-03

CTG Wallet treats the CTG on-chain balance and CTG fiat valuation as separate concerns.

## Canonical asset

- Network: Polygon PoS
- Chain ID: 137
- Token: CTG One (CTG)
- Contract: `0xe4200d6beD0DB8E720Cbb840c572182676515132`
- Decimals: 18

## Pricing rule

CTG Wallet must not invent or hard-code a CTG/USD value.

Until CTG is actually mapped by the configured independent market-data provider, the CTG registry keeps its provider identifier empty and the wallet returns no fiat price for CTG.

A missing fiat valuation does not alter the user's token balance or ownership.

## Future provider activation

A CTG price-provider mapping may be added only after:

1. the provider has a real CTG listing for the canonical Polygon contract;
2. the listing maps to the correct network and contract;
3. the market source is independently verifiable;
4. the change is covered by regression tests;
5. no static price fallback is introduced.

DEX spot pricing may be shown separately as an explicitly labeled indicative market quote, but it must not silently replace the independent provider or become ledger/accounting authority.
