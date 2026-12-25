# Product requirements · Full Orbit

**User story.** A trader who sees a surprising result should be able to obtain the rule and numerical observation, identify an incorrect proposal and verify a corrected payout. An operator needs the matching contract, authorization and transaction history.

| ID | Release requirement | Acceptance |
|---|---|---|
| H1 | Admin and creator authorize a binary market with a future lock, resolution and published rule | A second identity cannot create on its own. Question and sampling grid are validated before funding. |
| H2 | Show the simulated shares or collateral and the minimum accepted output | Quote uses raw signed integer units. A stale quote cannot silently weaken the limit. A failed simulation prevents that order. |
| H3 | Keeper proposes after resolution with a bond and a 32-byte digest | Zero digest, wrong ABI and duplicate proposal fail. Replay recomputes the rule and SHA-256. |
| H4 | Independent challenge before expiry and arbiter-only correction | Watcher re-reads the exact tick. Two valid signatures authorize correction. Uncontested result can finalize only after expiry. |
| H5 | Trader and LP redeem once | Claims reconcile to token balances including residual dust and protocol fees. VOID splits complete sets. |
| H6 | Judge reproduces the outcome | Local replay works after feed history expires. Network-backed validation is separately labeled. |

Use a single admin, an LP funded by that admin, a trader with both positions, separate keeper and watcher accounts and a 2-of-3 arbiter. This is a controlled rehearsal. No person-level independence is implied. The three-minute presentation follows [the scene sheet](../13-submission/).

## Failure experience

If the RPC fails, stop the order. If the price is unavailable, expose the last retry and alert the operator. If evidence cannot be retrieved, show the commitment and the retrieval failure. A missing file does not imply the opposite price. If arbitration stalls, keep the disputed state visible and escalate to the signers. Never display a countdown as an irreversible payout.
