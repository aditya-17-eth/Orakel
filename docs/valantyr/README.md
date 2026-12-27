# Valantyr · Every outcome has a record.

**[Verify the P1 deployment](12-validation/p1.md)** · The current contract preserves the numeric proposal event, emits a separate evidence digest, checks deadlines in ledger seconds and snapshots a persistent record of the decision for each resolved market. Both the indexed timeline and the direct ledger view can use that record.

**[Open the review](13-submission/review.html)** · [Local app](../../README.md#run-the-testnet-demo) · [Entry draft](13-submission/entry.md) · [Release audit](03-orakel-audit/release-audit.md)

The P1 archive covers an overturned and an uncontested outcome. The earlier rehearsal remains independently reproducible. The [hosted index audit](12-validation/worker-recovery.md) matches 29 events from three markets against Stellar. Video production is paused.

```sh
npm --prefix bots/shared ci
node bots/shared/scripts/replay.js p1
# Optional earlier deployment.
node bots/shared/scripts/replay.js rehearsal
```

Use a fresh checkout and Node 22.14+. No wallet is required. The [runbook](12-validation/README.md) distinguishes offline verification, live rechecking and a fresh deployment.

## The architecture in two minutes

Imagine a trader bought YES on Bitcoin reaching $45,000. At settlement the market says NO. The trader needs to know which terms applied, what price the proposer saw and whether anybody corrected the result.

Valantyr extends Orakel on Stellar. An administrator authorizes a market and the creator seeds a binary automated market maker. A digest binds the rule to a specific oracle, price threshold, timestamp and comparison. Before signing a trade, the trader sees the simulated output and a minimum amount. The contract enforces the order limit and keeps collateral, fees and bonds separately accounted for.

After trading locks, a keeper asks Reflector for the exact historical tick. The keeper saves the integer price, scale, rule and outcome as a file, then commits its SHA-256 hash and a bond on Stellar. That gives everyone the same file to check. The file can be genuine and the answer can still be wrong.

In our first test the file records $45,403.58648224877068, yet the keeper deliberately proposes NO. A watcher independently reads Reflector and posts a matching challenge bond. Two keys on the arbiter account authorize YES. The original proposal stays visible. In a second market, a correct proposal simply waits out the challenge period.

The winning trader and liquidity provider redeem independently. A verifier checks the evidence bytes, the signed transactions, the decision and the remaining balances. The operator still needs active watchers, trustworthy feeds and available arbiters. All balances here are valueless test tokens, and one operator holds the test identities.

## Documentation map

| Area | Read when you need to… |
|---|---|
| [00 · Strategy](00-strategy/positioning.md) | Explain the buyer, scope and exclusions |
| [01 · Eligibility and scoring](01-hackathon/eligibility-scoring.md) | Disclose reuse and map the four judging criteria |
| [02 · Market research](02-research/market-map.md) | Compare ten categories and public implementations |
| [03 · Orakel audit](03-orakel-audit/findings-matrix.md) | Review findings, migration risks and rollback |
| [04 · Hackathon PRD](04-product/hackathon-prd.md) · [Commercial PRD](04-product/commercial-prd.md) | Define release acceptance and future pilot metrics |
| [05 · Settlement protocol](05-architecture/settlement-spec.md) · [Operations](05-architecture/operations.md) | Inspect the state machine, trust assumptions and roles |
| [Four-feed median](05-architecture/oracle-median.md) | Evaluate source alignment, stale prices and quorum for future markets |
| [Policy-based arbitration](05-architecture/policy-arbiter.md) | Assess P27 delegation and limits after the contract freeze |
| [06 · Mathematics](06-protocol/mathematics.md) | Check integer rounding, bond splits and VOID behavior |
| [07 · Stellar capability matrix](07-stellar/protocol-support.md) | Distinguish runtime support from executed tests |
| [08 · Cross-chain design](08-cross-chain/uma-stellar.md) | Evaluate UMA, Axelar and separate CCTP funding |
| [09 · Threat model](09-privacy-security/threat-model.md) · [Regulatory diligence](09-privacy-security/regulatory.md) | Identify custody, monitoring and commercial launch gates |
| [10 · GTM](10-business/go-to-market.md) | Test demand and pricing hypotheses |
| [11 · Identity](11-brand/README.md) · [Interactive concept](11-brand/concept.html) | Open the new design direction and compare a local file |
| [12 · Validation](12-validation/README.md) · [Measurements](12-validation/measurements.md) | Rebuild the software and reconcile costs and payouts |
| [13 · Submission](13-submission/README.md) | Review testnet evidence and outstanding release decisions |

**Release boundary.** Testnet only. The [Stellar Registry listing](12-validation/p1.md#stellar-registry) points to the existing Valantyr deployment. Existing Orakel contracts, historical criteria, older claims and unrelated work remain in place. No mainnet launch, independent audit or portal submission is implied.
