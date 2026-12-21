# CTG Wallet — Master Development and Market Release Plan

## Scope and current decision

This plan governs the canonical CTG One Wallet client. CTG One owns identity,
KYC, COP ledger and durable financial intents. Polygon owns on-chain evidence.
Privy supplies wallet custody/signing. Local state is never financial authority.

The reviewed baseline is non-broadcast. Green CI, Vercel, native compilation and
candidate artifacts are engineering evidence. They do not establish commercial
readiness, store approval or successful real-money Send execution. No percentage
can substitute for the release gates below.

## Delivery sequence

| Stage | Deliverable and exit evidence | Owner |
| --- | --- | --- |
| A. Engineering baseline | Exact-SHA CI, E2E, Vercel parity, Android/iOS builds, non-broadcast candidate and source inventory verified | Wallet engineering |
| B. Candidate rehearsal | Verify candidate SHA, reviewed source hashes and simulated freeze; record governance blockers. A rehearsal produces no broadcast artifact | Wallet engineering |
| C. Governance and security | Protect master, require PR and CI checks, prohibit force pushes/deletion; verify rules independently. Inventory four observed moderate production advisories and document reachability, remediation or time-limited acceptance; re-audit each release | Repository admin and security |
| D. Identity convergence | Prove legacy address preservation and canonical CTG identity with authenticated migration tests; resolve ambiguous mappings and record rollback procedure | CTG One and Wallet teams |
| E. Controlled Polygon validation | Separately authorize an exact-SHA bounded canary only after C/D. Verify preflight, explicit confirmation, same-hash registration, trusted reconciliation/finality and rollback. Historical records do not certify current SHA | Security and authorized operator |
| F. Operational readiness | Exercise incident response, reconciliation backlog alerts, recovery, backup/restore, RPC degradation, privacy-safe telemetry and support runbooks with named on-call owners | SRE and CTG One |
| G. Product readiness | Validate portfolio/COP/investment authority boundaries, accessibility, Spanish/English, offline and stale-data UX, device coverage, app links, secure storage and store privacy review | Product and mobile teams |
| H. Commercial rollout | Obtain independent security review, legal/privacy/compliance review for target jurisdictions, load and abuse testing against agreed SLOs, staged cohort release and rollback drills. Expand only with measured acceptance | Product, security and operations |

Multi-chain, swaps, staking and other advanced capabilities remain separately
scoped after Polygon and operational gates. Each requires its own authority,
risk review and release evidence.

## Issue ledger

| Issue | Status and next evidence |
| --- | --- |
| #16 | Canonical architecture implemented in part. Audit legacy inventory, collision handling and authenticated migration evidence before closure. |
| #27 | Open. Non-broadcast candidate and rehearsal are preparation. Requires separately authorized controlled execution and trusted terminal evidence. |
| #85 | Blocked. GitHub reports master unprotected. Repository admin configures PRs and the two CI jobs once, blocks force pushes/deletion and verifies effective rules. No mandatory human reviewer count is needed for routine changes. |
| #123 | High/critical audit passed on the reviewed release; four moderate production advisories were reported. Record exact dependency paths, reachability, owner and disposition before closure. |
| #146 | Real jobs and exact-SHA candidate now run. Attach the successful candidate and parity evidence; confirm whether the historical external blocker is resolved before closing. |
| #166 | Contract integrated. No linked verified historical Send transaction exists. Obtain independently reviewed receipt and application-path evidence; never invent a record. |
| #167 | Freeze code integrated. Rehearsal verifies simulated metadata only. Actual promotion artifact validation remains a separate controlled gate. |

## Automation and governance

Routine changes proceed through automated tests and PR integration. Do not
require a human approval for each PR in this single-maintainer workflow.
Repository protection is configured once and must permit authorized automation
to merge only after required checks pass. Never use an administrator bypass to
circumvent failed checks. Verify the GitHub plan supports protection for this
private repository. Vercel Pro does not configure GitHub branch rules.

Development and non-broadcast rehearsals continue while governance is pending.
Human decisions remain appropriate for real-money authorization, risk acceptance,
commercial rollout and exceptional recovery. Report blockers without silently
opening financial capabilities.

## Release evidence and rollback

Record the exact Wallet SHA, CTG One deployment SHA, schema observation,
artifact inventory, identity boundary results and all open exceptions. A
candidate becomes stale when master or the backend runtime changes. Rebuild and
recheck rather than bypassing the freeze.

Keep ordinary production broadcast disabled. A real-money canary requires
explicit operator approval, server-side allowlists and limits, reviewed
destination/asset/amount and authenticated preflight. Never rebroadcast an
uncertain transaction. Stop rollout on identity mismatch, reconciliation drift,
unexplained balances, security incident or SLO breach. Disable the affected
capability, preserve evidence and use the documented recovery path.

Before broad rollout, agree numerical SLOs, load targets, support coverage,
incident ownership, retention and acceptance criteria with the operating team.
Record sign-off for every stage. No stage automatically authorizes the next.

## Status review

Latest evidence-based review: [`READINESS_ASSESSMENT_2026-12-20.md`](./READINESS_ASSESSMENT_2026-12-20.md)

Phase 2 execution package (team-owned actions): [`PHASE_2_EXECUTION_PLAN.md`](./PHASE_2_EXECUTION_PLAN.md)

Phase 3 authorization dossier (decision input only, authorizes nothing): [`PHASE_3_AUTHORIZATION_DOSSIER.md`](./PHASE_3_AUTHORIZATION_DOSSIER.md)
(stages A–B met; C blocked pending governance verification; E–H not started).
