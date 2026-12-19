# Historical real-money evidence

Historical activity may establish prior capability. It cannot certify the current
Git SHA or authorize execution. Candidate and promotion certification remain separate.

The baseline distinguishes reported history from linked evidence. No transaction
record has been supplied in this repository, so both evidence-available and
CTG Wallet Send validation remain false.

Before registering a record, an operator must independently review the Polygon
receipt and its confirmations. A record requires the exact transaction hash,
canonical PolygonScan transaction reference, chain ID, confirmed status and at
least 12 confirmations. A `ctg-wallet-send` record additionally requires the
source, destination, asset, positive integer base-unit amount and a reference to
reviewed application-path evidence. External on-chain activity cannot establish
the Send path by itself.

The automated check validates the structure and consistency of recorded evidence.
It does not query the chain or independently authenticate review references.
Do not register synthetic test fixtures as real transactions. Keep private
credentials and personal data out of evidence records.
