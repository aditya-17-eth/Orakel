# Market 2 · Connected testnet settlement

**Settled YES.** The winning trader and both liquidity providers collected their payouts. This was one public Stellar testnet market using the existing frozen P1 deployment. VUSD has no monetary value. The [run file](runs/wallet-2.json) contains the full transaction hashes, ledger numbers, public account IDs, raw Stellar events, the local index and balance snapshots. All dates in this report are UTC in December 2026.

## Reproduce the checks

With the existing shared bot dependencies installed, run from the repository root.

```powershell
node scripts/valantyr-preflight.mjs --source-only
node bots/shared/scripts/verify-wallet-run.js
node bots/shared/scripts/verify-wallet-run.js --live
```

The first command checks the P1 source freeze and replays the previous markets. The second checks this saved run with no network access. The third also checks the envelope hash, source signature, contract, arguments, charged fee, result status, ledger, close time and event bytes for every transaction against Stellar testnet RPC. RPC retention and resets limit live rechecks. The offline check validates the internal consistency of the archive. Only independent chain data can establish inclusion. No command above sends a transaction or requires a signing key.

## Settlement rule and timing

The [committed rules](criteria/d2f2118b2d700804d0c0fe3426a8b114470cad8b5dfc2a1bb36a65341144df0a.json) require BTC/USD at or above 46,500 at 2026-12-23 20:15:00. Trading locked one minute earlier. Reflector returned the exact requested timestamp and raw price `4703202796175384146` at 14 decimals, equal to **47,032.02796175384146**. The [evidence file](evidence/de65c5560994bdcc790e3b766c07a016512d4c7a51aa2d7c65cd7d5994fab19d.json) has SHA-256 `de65c5560994bdcc790e3b766c07a016512d4c7a51aa2d7c65cd7d5994fab19d`. Its [local receipt](receipts/8f7c6c82aec5914d299b8a9d0a0f4e8631e362c947840e50fa32267f696d75aa.json) records the transaction separately. Both downloadable files matched their digests.

The first keeper process lost RPC connectivity before signing. On resumption, the contract still had no proposal and the original tick was available. The keeper used that tick, persisted its evidence, bonded 10 VUSD and proposed once at 2026-12-24 07:24:44. The watcher read Reflector separately, matched the file and declined to challenge. Both clients rely on the same oracle. Evidence proves file integrity and leaves oracle quality as a trust assumption.

The challenge window ran for 900 seconds from the proposal ledger, closing at 2026-12-24 07:39:44. An early simulation returned contract error 14. The finalizer confirmed at 2026-12-24 07:39:59. No arbitration was required. The keeper recovered the full bond. See [the previous overturned market](p1.md) for the disputed path.

During the challenge window, unsigned simulations of buy, sell and deposit calls returned contract error 8. Trader and LP claims returned error 18. Account balances were unchanged. This test used the production decision functions in isolated single-market runners. The keeper and finalizer submitted the permitted transactions. The watcher was read-only. Telegram and Pinata were disabled.

## Receipts

| Action | MM-DD UTC | Ledger | Trader VUSD after | Stellar Expert |
| --- | --- | ---: | ---: | --- |
| Create market | 12-23 20:01:58 | 6406492 | 5017.6464494 | [5fad4f793e…](https://stellar.expert/explorer/testnet/tx/5fad4f793e95ab847c10eac964da2be11af2b5982a1829a1d9f18ee60babb1f0) |
| Buy YES | 12-23 20:02:48 | 6406502 | 4997.6464494 | [a9786484f6…](https://stellar.expert/explorer/testnet/tx/a9786484f666788834680a422c176e21bc74bce06c64a1fb464ad76cdbc11364) |
| Buy NO | 12-23 20:03:23 | 6406509 | 4987.6464494 | [51fdff631b…](https://stellar.expert/explorer/testnet/tx/51fdff631b2140843b4675edebf7d2805cfdfabf75d98eb03d36b7982177e61b) |
| Sell YES | 12-23 20:03:58 | 6406516 | 4988.6882640 | [477474ff70…](https://stellar.expert/explorer/testnet/tx/477474ff70c0acb819656bf83013b0f4e772f21daac8a07a68d2017b01091773) |
| Add liquidity | 12-23 20:04:48 | 6406526 | 4983.6882640 | [a731996a96…](https://stellar.expert/explorer/testnet/tx/a731996a9662005b598a48a1c8abc36fed4643a151f5f1fec6be1699311e9609) |
| Burn LP shares | 12-23 20:05:13 | 6406531 | 4983.6912303 | [ce3f6abc8c…](https://stellar.expert/explorer/testnet/tx/ce3f6abc8c266c23063879156ee343a9d8f320c6df8e02cadf84381195e6bc64) |
| Propose YES | 12-24 07:24:44 | 6414685 | 4983.6912303 | [8f7c6c82ae…](https://stellar.expert/explorer/testnet/tx/8f7c6c82aec5914d299b8a9d0a0f4e8631e362c947840e50fa32267f696d75aa) |
| Finalize YES | 12-24 07:39:59 | 6414868 | 4983.6912303 | [af2b72eba5…](https://stellar.expert/explorer/testnet/tx/af2b72eba5c639110d7a4d8ac90117effeeaab7f0871cd3e5a4c18d384a0ab7c) |
| Claim YES | 12-24 07:40:34 | 6414875 | 5019.1718162 | [1a2360ce31…](https://stellar.expert/explorer/testnet/tx/1a2360ce3176f1b6ecba441a82576acc1429748246251fd04378dd2bab2b32af) |
| Claim trading wallet LP | 12-24 07:41:04 | 6414881 | 5022.6902173 | [fdb3bfde8d…](https://stellar.expert/explorer/testnet/tx/fdb3bfde8daedfb55692f9468ec3c07f8bfec3db0efb2aa1990309d97b304b17) |
| Claim seed LP | 12-24 07:41:39 | 6414888 | 5022.6902173 | [e68fc99fc0…](https://stellar.expert/explorer/testnet/tx/e68fc99fc0a0ce3c60b29949249bea2af85a8da0228128e4f554619673f3712f) |

## Reconciliation

* The trader began at 5017.6464494 VUSD. Buying 20 VUSD of YES returned 35.9879598 shares and buying 10 VUSD of NO returned 22.3474189. Selling two YES returned 1.0418146 VUSD. Each actual trade matched the simulation, bounded by a 1% minimum-output tolerance. The reserve product never decreased across those three trades.
* Adding 5 VUSD minted 4.7174481 LP units and credited surplus YES shares. Burning 1 LP left 3.7174481 LP and paid 0.0029663 VUSD in fees, alongside additional outcome shares. The fee appears in the token transfer. The market event only records the LP units burned.
* At settlement the trader had 35.4805859 YES and 23.4073139 NO. The winning claim paid 35.4805859 VUSD. The same wallet claimed 3.5184011 VUSD from its LP position and the seed provider received 94.6455067 VUSD. All three duplicate-claim simulations returned contract error 19. The receipt remained unchanged through the claims.
* The contract balance increased by 0.3107254 VUSD. This includes 0.3106307 VUSD of protocol fees and 0.0000947 VUSD attributable to 1,000 permanently locked raw LP units. Trader and seed LP balances are zero. The test accounts paid 0.3613146 test XLM in transaction fees.

## Integration coverage and limits

The browser used Stellar Wallets Kit with a local test module restricted to the trader, market ID, operation order, amounts, slippage and deployment. It exercised the live quote, submission and confirmation paths. The admin created the market and claimed the seed LP position. A separate keeper proposed. The finalizer used the isolated admin account for the permissionless finalize call. The exercise did not test a Freighter approval or rejection prompt. The contract, original wallet modules and mainnet settings were preserved.

The indexer read public testnet events into loopback PostgreSQL and PostgREST. A gap during the interrupted session was recovered from the cursor. Twelve event rows correspond to eleven transactions because proposal and evidence are separate events. A full backfill through ledger 6,414,902 left 29 unique P1 events across all three markets. Restarting added zero. The indexed trade volume for this market was 31.0418146 VUSD. The trader leaderboard showed seven trades across three markets. That run used local storage. The [subsequent hosted audit](worker-recovery.md) reproduced all 29 rows in Mumbai and verified the native Varial connection separately. No evidence was uploaded to IPFS and no public release or notifications were sent.

## Portfolio checks

The browser restored the trader wallet and displayed 31.0418146 VUSD of volume. A partial sale reduced the estimated remaining cost to 28.8885172 VUSD. The market page had labeled the contract’s 30 VUSD cumulative purchase counter as cost basis. It now labels that counter “Total spent on buys.” LP activity suppresses the portfolio cost estimate because the extra outcome shares have no indexed purchase price. The chart and volume summary now refresh from a shared trade history.

After the trader claim, the portfolio displayed 5,019.1718162 VUSD, zero outcome positions and the remaining LP entitlement. After LP redemption, it displayed 5,022.6902173 VUSD and no positions. The separate admin activity returned just the seed claim for this market. Final gain relative to the trader’s opening balance was 5.0437679 test VUSD. The market's fees and residual reconcile independently of the trader's gain.

## Operational follow-up

The interruption delayed the keeper proposal by 11 hours, 9 minutes and 44 seconds. The replay succeeded because the original historical observation remained available. Before unattended operation, supervise the keeper and indexer outside a sleeping development machine. Alert on missed ticks and lost connectivity, check for an existing proposal on restart, and preserve the exact observation rule when retrying. The test only exercised one honest market. It does not establish continuous service availability.
