# What Valantyr proves

**Every outcome has a record.** A trader should be able to answer three questions after a payout. Which rule did I buy into? What did the proposer submit? Which account changed the decision, and did I get paid?

Start with a single operator running binary BTC/USD markets on Stellar testnet. Let the operator, a trader and an independent reviewer share a small evidence file. A judgment remains visible even when it was wrong. Count success when a reviewer can detect the error and reconstruct both payouts from a clean checkout.

## Decisions that constrain this release

| Decision | Why | Revisit when |
|---|---|---|
| Retain admin and creator authorization | A named party owns rule quality, timing and liquidity | Curator bonds, abuse prevention and permissionless listing policy are independently reviewed |
| Keep one published exact-price rule | Independent parties can reproduce threshold equality | Two feeds can agree on asset, denomination, sampling and freshness |
| Retain a Stellar account as arbiter | No external chain on the critical path | An adapter has proven authenticated delivery, denial recovery and a disputed final result |
| Launch only on testnet | No customer funds or paid forecasts during validation | Legal, key control, security, liquidity and operating reviews all pass |
| Extend the existing web client | Repair trust-sensitive interactions first | Users identify unmet trading or investigation tasks in usability sessions |

A commercial pilot starts as read-only settlement review for existing operators. Avoid competing on liquidity until interviews establish demand and compliance is resolved. Reject a pilot that needs real-money custody or a promise of guaranteed correctness.
