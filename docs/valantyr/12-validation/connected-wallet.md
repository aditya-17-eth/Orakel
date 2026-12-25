# Connected wallet validation

For the later Varial and Mumbai Supabase checks, see [market 3](market-3.md). The DNS failure below concerned the previous database configuration.

**Public follow-up completed on 24 December 2026.** [Market 2 settlement and transaction audit](wallet-2.md) covers the subsequent authorized run, including both wallet claims, the original seed provider and all 11 public transactions. The notes below preserve the earlier read-only test and local WASM simulation.

## Earlier checks on 23 December UTC

At this stage the contract had two existing markets. Creation was simulated and no transaction was sent during these preliminary checks. All balances below refer to valueless test tokens. The [freeze manifest](freeze.json) identifies the source and 45,237-byte WASM.

## What ran against live Stellar

| Check | Result |
| --- | --- |
| Deployment | Protocol 30. The instance, admin, token and on-chain executable matched [P1](runs/p1.json). Both settled receipts and their original settlement ledgers, 6,388,967 and 6,389,148, matched the archive. Each market retained 991 raw units. |
| Creation | Simulation returned candidate ID 2. A trader-sourced simulation recorded the required admin authorization. No transaction was signed. IDs and observation times must be chosen again for a live run. |
| Resolved market 0 | Unsigned buy, sell and deposit simulations failed with contract code 8. Removal failed with code 10. Repeat trader and LP claims failed with code 19. These establish rejection behavior only. |
| Keeper | With signing and external writes disabled, the keeper checked markets 0 and 1 and skipped both. A local draft used testnet BTC/USD at 2026-12-23 19:30 UTC. Raw `4700373726224210831` at 14 decimals gives `47003.73726224210831`, above the 46,500 threshold. The exact-time check rejected a tick 300 seconds early. |
| Evidence | The draft keeper wrote the file before the proposed invocation. Its SHA-256 was `491e171c1a78dd350fb578f5356b461d54b8a64fc74c0228fcaef8d8c6b63b84`. Replay and the intercepted invocation both gave YES. This is a dry run. It has no transaction receipt. |
| Oracle history | A re-query of the original 22 December 19:40 UTC tick returned no observation. The browser replay below uses archived data. An old missing tick must never be replaced with the latest price. |

## Indexer and connected app

The configured hosted Supabase hostname failed DNS resolution. The indexer read public P1 events from Stellar into an isolated local PostgreSQL 17 database using the repository migrations, PostgREST and the Supabase client. The local gateway and database used loopback addresses. This validates the application against real events and the local schema. Hosted access, production permissions and a continuously running service remain unverified.

* Backfill from ledger 6,388,866 through 6,406,222 produced 17 unique events. A fresh checkpoint replay kept the count at 17. A restart indexed zero additional events.
* The timelines contained 9 and 8 events across 15 distinct transaction hashes. Each proposal and its separate evidence event shared a transaction. Indexed outcomes, digests, ledgers, per-market volume and both payout amounts matched the [archived receipts](runs/p1.json).
* The isolated browser build added two local test identities to Stellar Wallets Kit. Each verified a signed address challenge. The browser had no keys and could not sign transactions. The production wallet module is unchanged.
* The trader saw 5,017.6464494 VUSD, four buys, two claims of 38.8232247 VUSD and zero positions. Manual refresh and page reload preserved the account. The browser confirmed market 0's archived price supports YES, contradicts the NO proposal and agrees with arbitration.
* After disconnection the administrator saw 4,981.7533524 VUSD, only two LP claims of 990.8766762 VUSD and zero positions. The admin form was disabled while incomplete. Disconnecting cleared portfolio data. The leaderboard showed 60 VUSD across four trades in two markets.

With a running local P1 frontend and its indexed database, repeat the read-only checks from the project root. Pass the frontend port as the last argument.

```powershell
node scripts/valantyr-index-audit.mjs 3000
```

The audit checks the original market histories and wallet activity, then checks the rehearsal trader's minimum totals in the current rankings. If future trading pushes that wallet off the leaderboard, inspect the ranking limit separately.

## New local market using the frozen WASM

A separate Soroban SDK 21 host loaded the optimized P1 binary, with simulated ledger time and mocked authorization. Local test accounts and a local token were used. The ID and commitment correspond to the draft. The digest in this local exercise is a test input. At this stage the public market had yet to be created. The host used a 100 VUSD seed, 10 VUSD bond, 250 VUSD cap, 1% protocol fee, 1% LP fee and 900-second challenge period. The holder started with 5,000 VUSD.

| Step | Wallet VUSD | YES | NO | LP units |
| --- | ---: | ---: | ---: | ---: |
| Buy YES for 20 | 4,980 | 35.9879598 | 0 | 0 |
| Buy NO for 10 | 4,970 | 35.9879598 | 22.3474189 | 0 |
| Sell 2 YES | 4,971.0418146 | 33.9879598 | 22.3474189 | 0 |
| Add 5 VUSD | 4,966.0418146 | 34.5370963 | 22.3474189 | 4.7174481 |
| Burn 1 LP | 4,966.0447809 | 35.4805859 | 23.4073139 | 3.7174481 |
| Propose YES and finalize | 4,966.0447809 | 35.4805859 | 23.4073139 | 3.7174481 |
| Claim YES | 5,001.5253668 | 0 | 0 | 3.7174481 |
| Claim LP | 5,005.0437679 | 0 | 0 | 0 |

The trader received 35.4805859 VUSD for the winning shares and 3.5184011 VUSD for the LP position. The seed provider received 94.6455067 VUSD. Final market collateral was 947 raw units and protocol fees were 3,106,307 raw units. The keeper recovered the bond. Total tokens balanced after every step.

A one-unit LP burn delivered YES and NO shares plus 0.0029663 VUSD of fees. The event only reports LP units. The portfolio now records the burn separately, excludes it from indexed collateral flow and discloses the missing fee and seed transfers. The cumulative buy counter stayed at 30 VUSD after the sale. Remaining cost estimates now use per-side average purchase cost and require reconciliation against both balances and the cumulative buy counter. LP transactions or incomplete data suppress unreliable P&L.

## Browser replay and remaining gates

In a second isolated test build, the portfolio read the local host snapshots and activity fixtures derived from those amounts. These fixtures bypassed RPC and indexing for this part of the check. Neither the wallet adapter nor the snapshot controls are in the production app.

The connected trader displayed 28.8885172 VUSD of estimated remaining cost after the sale. The LP deposit suppressed the estimate. Withdrawal showed 1 LP burned. The proposed state offered no claims. After resolution, the UI showed the exact trader and pool payouts in the table. Claiming the outcome left the LP position intact. After selecting the LP-paid snapshot, polling cleared both claim indications and displayed 5,005.0437679 VUSD without manual refresh. The LP-only empty-state wording was clarified after this replay.

Local checks passed for 22 Rust tests, 51 shared tests, 4 watcher tests and 18 frontend tests. Production build, lint and freeze comparison passed. The Rust suite ran in an isolated copy to preserve the frozen snapshots.

### Checklist used for the subsequent authorized testnet run

1. Confirm authorization for one public market and the associated testnet transactions. Check the frozen instance and admin again. Recompute the next ID, a future 300-second observation boundary, lock time, criteria and evidence. Never reuse the old draft as a live market.
2. Use only the isolated test roles, VUSD and testnet fees. Simulate each trade, require a bounded minimum output and compare wallet deltas to the receipt. Exercise the same two buys, sale, deposit and partial withdrawal. Keep the indexer scoped to the P1 contract.
3. Have the keeper fetch the exact observation, write the evidence and propose once. Match its commitment to both on-chain state and the indexed evidence event. After the 900-second window, confirm the state before finalizing. Verify the winning claim, both LP claims, bond return, residual, fee reconciliation and duplicate rejection.
4. Compare every live hash, wallet balance and displayed amount, then restart the indexer to check for duplicates. Test wallet-extension approval and rejection separately. Hosted integration requires a resolvable Supabase project and explicit permission before any hosted writes.
