# Four-source settlement proposal · research only

P1 keeps its original exact Reflector tick. Changing the source after a trade would change the published resolution rule. A median belongs in a new criteria version with a separately tested keeper, watcher and replay tool.

| Candidate | Required evidence for a future BTC/USD pilot |
|---|---|
| [Reflector](https://reflector.network/docs/interface) | Pin the contract, symbol pair, decimals, grid resolution and historical price at the specified second. |
| [Chainlink](https://docs.chain.link/data-feeds/stellar) | Pin the proxy and pair. Preserve round ID, decimals and the observation timestamp. Prove round selection at the cutoff. |
| [RedStone](https://www.redstone.finance/research/next-phase-rwa-stellar-2026/) | Confirm the deployment, BTC/USD instrument, signature policy and retrievable history on the chosen network. Ecosystem support alone is insufficient. |
| [Pyth Pro](https://docs.pyth.network/price-feeds/pro/use-prices-on-blockchain/stellar) | Pin channel and feed ID. Verify the signed update, price exponent, publish time, confidence limits and verifier deployment. |

The [initial spike](../07-stellar/protocol-support.md) recorded 13:45:00 and 12:49:29 UTC for Reflector and Chainlink, 3,331 seconds apart. These do not establish four simultaneous observations. RedStone and Pyth still require a comparable testnet capture.

## Proposed rule for a new market

1. Before trading, commit to network, base, quote, cutoff `T` in UTC seconds, provider identifiers, allowed age by source, maximum inter-feed skew, price spread limit, retry deadline and tie rule. Measure real cadence before setting those limits. Two providers may depend on the same exchange.
2. For each source obtain the latest independently verifiable observation at or before `T`. Exclude duplicates, bad provenance, nonpositive values, excessive confidence intervals, future ticks and observations older than that source's allowed age at `T`. Never substitute retrieval time or mix testnet and production. Record every exclusion.
3. Require three distinct eligible providers. Fail closed on excessive timestamp skew or disagreement across valid prices. Never choose a favorable subset. Normalize to exact fixed-point integers in the same quote asset, including negative exponents. Sort ascending. Three prices use the middle one. Four use the midpoint of the central pair. For a ≥ threshold compare `p₂ + p₃ ≥ 2 × threshold` with checked wide integers and no division.
4. A guard failure pauses the automated proposal. Retry only the fixed historical window. Escalate after the published deadline. Missing observations alone cannot initiate arbitration on P1. Define a bonded VOID proposal and challenge path in the new rules before enabling it. Never silently lower quorum or switch sources.
5. Archive all four signed messages or authenticated references, raw values, selection proofs, timestamps, exclusions and rule version. Have a separate watcher reconstruct the set and challenge a wrong result. Hash binding alone cannot establish source truth or prevent selective omission.

Pilot in read-only shadow mode. Test an exact tie, one stale source, two missing sources, a future tick, a duplicate, timestamp-unit confusion, unavailable history and a close threshold split. Compare replay agreement, guard failures, coverage, delivery cost and latency against the single-feed baseline before making a product commitment.
