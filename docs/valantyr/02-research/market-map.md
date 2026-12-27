# Research map and evidence limits

Checked 22 December 2026. The [Full Orbit directory](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/buidl) did not expose a complete public set of project descriptions in the planning inspection. The observed count of 746 and an earlier brief mentioning 470 cannot be treated as a classified sample. No count, share or uniqueness claim below relies on either. If submissions become public, export only public entries with build ID, URL, date, repository, category, Stellar feature and a link to the settlement implementation. Deduplicate forks and templated copies, keep ambiguous cases separate and have a second reviewer check the labels.

## Ten use cases

| Segment | Buyer and job | What to test | Decision |
|---|---|---|---|
| Infrastructure | Operator lists a rule and reconciles redemption | Can it serve one receipt per outcome? | Build now, curated creation |
| Institutional | Risk lead needs reviewable forecasts | Audit retention, access controls, separation of duties | Interview with synthetic markets |
| Aggregators | Trader compares equivalent event contracts | Compare time, equality and VOID semantics before price | Offer read-only exports first |
| Derivatives | Desk seeks structured exposure | Margin, liquidation, hedge basis and permissions | Defer |
| Conditional | Analyst needs a probability under a condition | What happens if the parent never occurs? | Define dependency graph and invalidation first |
| Resolution networks | Reviewer challenges an unsupported outcome | Can a reviewer independently identify and dispute it in time? | Core test |
| Intelligence | Analyst checks data quality and historical mispricing | Coverage, delayed feeds and survivorship bias | Export original ticks and times |
| Market making | LP wants a defensible fee and inventory statement | Compare claims under YES, NO, VOID and partial exits | Repair reserve rounding and fee accounting |
| Governance | Voter wants forecasts tied to an action | Prevent self-fulfilling decision rules and conflicts | Research only |
| Private markets | Participant needs position confidentiality | Specify what the wallet, observer and auditor learn | Experimental, public balances today |

## Comparisons anchored in public artifacts

| Reference | Observable design | Implication |
|---|---|---|
| [Predict.io](https://github.com/Nearx-Labs/predict.io) | Stellar trading with Reflector-based on-chain resolution | Direct oracle resolution is a real alternative for objective feeds. Explain why retaining review and contested cases merits added delay. |
| [SoroMarket](https://github.com/jamesbachini/soromarket) | Existing Soroban prediction-market example | Binary markets on Stellar predate this entry. Compare implementation burden against the example. |
| [Polymarket analytics](https://docs.polymarket.com/market-data/public-analytics) | Separates proposal, liveness and dispute timing | A market page should explain exactly when a trader can claim and why that date can move. |
| [UMA](https://docs.uma.xyz/protocol-overview/how-does-umas-oracle-work) | Economic challenges and voting for contested assertions | Price the extra delay, currency risk and cross-chain authentication before replacing the arbiter. |
| [Orakel baseline](https://github.com/aditya-17-eth/Orakel/tree/61f7eead857dec4b4900d64365c3851bfa033ed0) | Existing dispute flow and off-chain operational artifacts | Demonstrate the new on-chain digest, replay and corrected accounting side by side with baseline behavior. |

The differentiation hypothesis is narrow. Operators will value preserved evidence of an incorrect proposal, the intervention and the exact redemption. Test this with operator interviews and a blinded replay exercise. Direct on-chain price settlement may be preferable for fully deterministic markets. This analysis measures neither total addressable market nor incumbent coverage.
