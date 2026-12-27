# Decision note · Policy-based arbitration after Full Orbit

**Decision for the frozen release.** Keep the verified classic 2-of-3 testnet account. Evaluate a smart contract account in a separate test deployment after submission. No role rotation, policy installation or delegated authorization was performed in P1.

## What Zipper enables

[Protocol 27 Zipper](https://stellar.org/blog/foundation-news/stellar-zipper-protocol-27-upgrade-guide) added first-class delegated authentication for contract accounts. The account can request authentication from another address during `__check_auth` and use delegate credentials in one authorization entry. A policy must still define who can act, on what and when. Delegating to one key with no independent decision rule would put that key in control of payouts.

The [market contract](../../../contracts/orakel-contracts/contracts/prediction-market/src/lib.rs) already calls `arbiter.require_auth()` on the configured address in `arbiter_resolve(market_id, outcome)`. A contract account can occupy that role in principle. The classic transaction signer flow in the current runner cannot exercise this path. Use a separate account build with a compatible host SDK, delegated-credential tooling, a funded transaction source and explicit Soroban authorization entries. Simulate and submit on a disposable deployment before claiming compatibility.

## Two designs to compare

| Design | Who determines the outcome | Remaining failure |
|---|---|---|
| Delegated panel | Independent reviewers sign a case-specific verdict. A threshold policy authorizes the exact invocation after a review delay. | Reviewers can still collude, disappear or misread the rule. A threshold is still a form of multisig. |
| Rule-based adjudicator | An independent verifier contract validates the committed terms and exact oracle observation, stores one authorized decision, then permits a narrow execution delegate. | The verifier becomes the authority. Unavailable, stale or ambiguous evidence needs an explicit recovery and VOID policy. |

Use the first as a migration test. The second addresses the request to eliminate human quorum for deterministic markets. A spending limit or waiting period cannot itself settle a disputed fact.

## Proposed rules

- **Arbiter.** Restrict the target to the approved market contract. Inspect the function, exact market ID and outcome in authorization contexts. Refuse unrelated calls and unexpected nested operations. Require a pre-approved case with the matching immutable contract, market, evidence digest, outcome, expiry and delay. Bind a case only after checking the disputed state. Avoid re-entering a market from its own authorization check. Test the call graph on Stellar before selecting an implementation.
- **Keeper and watcher.** Give short-lived delegates separate accounts and narrow roles. Cap per-bond and cumulative VUSD outflows by token, destination and interval. Test downstream token authorizations and reject alternative transfer paths. `arbiter_resolve` has no amount argument and the market pays from escrow, so these caps belong on funding roles.
- **Time.** A rule expiry is an upper bound. A review delay needs a separate lower bound checked against ledger time and an approved case record. Enforce revocation, one-time execution and an audited recovery path for expired cases. Keep the original dispute window separate from the delay after a dispute.
- **Administration.** The existing admin can immediately call `set_arbiter`. Protect that admin and smart-account policy changes with independent control and delayed rotation. A permissive default authorization rule could bypass every restriction. Receipts identify an account, so archive the policy version and authorizations active at that ledger separately.

[OpenZeppelin context rules](https://docs.openzeppelin.com/stellar-contracts/accounts/context-rules) can scope authorization to a contract. Function and argument restrictions require additional enforcement. [OpenZeppelin policies](https://docs.openzeppelin.com/stellar-contracts/accounts/policies) describe composable authorization checks. Treat case-specific adjudication as new development.

## Acceptance and rollback

Reject wrong market, outcome, network, target, unapproved delegate, failed quorum, early execution, expiry, replay, bypass by default rule and excess bond spend. Verify an authorized verdict, receipt stability, trader redemption and LP conservation. Measure expiry and fee costs. Test delegate revocation, missing data and recovery with no responsive panel.

Keep the current instance unchanged. The arbiter role is global, so rotating it affects unresolved disputes too. Pilot with fresh markets and separate balances. Stop new listings on the pilot if a policy fails. Continue serving existing claims and use a reviewed recovery decision for each pending dispute. Never assume an account change reverses an executed settlement.
