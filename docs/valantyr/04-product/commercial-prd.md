# Product requirements · operator pilot

**Problem hypothesis.** Support teams lose time reconstructing disputed outcomes from logs, price dashboards, wallet history and private chats. Find out whether an export with one independently checkable rule and receipt shortens that investigation.

## Pilot workflow

1. An operator registers a read-only deployment and confirms its network, contract, feed and ABI. Reject ambiguous environments.
2. Ingest events from a chosen start ledger. Deduplicate on deployment and event ID. Show gaps, feed retention and abandoned claims.
3. A second infrastructure provider re-reads the rule and observes the feed during retention. Preserve signed observations or vendor attestations where available.
4. Reviewers compare the original and final outcome, challenge deadline, signer policy, amounts and open liabilities. Every override requires a reason and two distinct reviewers.
5. Export exact bytes, hashes, identities, transaction references and an offline verifier. Test a restoration from the operator's own copy.

## Pilot gates and measurements

Proposed targets for a four-week sandbox trial with two operators and at least 20 synthetic decisions each. Compare against the same team's previous investigation time. Target median reproduction below five minutes, full coverage of seeded disagreements, no missed alert before deadline, no duplicate payout and successful independent restore. Report the denominator, false positives and failures. If operators already reproduce decisions in under five minutes, test a narrower audit export before investing in a hosted service.

A paid release additionally needs tenant isolation, retention and deletion controls, independent custody review, documented incident response, penetration testing, legal review and customer support. Exclude trade execution, bridge custody, market making for customers, leverage and unrestricted listings from this pilot.
