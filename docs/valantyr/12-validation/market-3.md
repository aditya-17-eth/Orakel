# Market 3 · Varial on Stellar testnet

The connected trader used Varial in Chrome. The local app on port 3676 read history from the Mumbai Supabase project for Valantyr. This run used the frozen [P1 deployment](runs/p1.json) and test tokens only. The links open public transaction records, which include account addresses.

## Rule and observation

At 23:20 UTC on 24 December 2026, was BTC/USD at least $49,000? The [criteria](criteria/1bf8ed46741ea776283cf7fa7df8097c37f34786b1b58b9e49c683f4fbf1de90.json) require an exact five-minute grid point. Compare the [evidence](evidence/3d297512082b48bd6f2bd87065548cb5b3d6ec63ad2bc6c66be277e994731b71.json) as integers. Reflector reported `4911543413318268046` at `1798154400` with 14 decimals, above `4900000000000000000`. This gives $49,115.43413318268046 and YES.

The session paused before lock at 23:19 UTC. After resuming, the keeper used the historical observation and posted the [bonded proposal](receipts/737c9dc1f9c4c8e213ca79ad7bf08491797a3d8ba44099605359e87095ce4d76.json) on 25 December. The 900-second challenge period began at proposal ledger time and ended at 13:30:29 UTC. The unmodified proposal event carries numeric outcome 0. A separate evidence event carries the SHA-256 digest in the same transaction. A second read checks the same oracle. Correctness still depends on the feed and timely review.

## Signed history

All dates are in December 2026. The first two transactions set up the wallet and fall outside the market event count. VUSD has seven decimals.

| UTC (MM-DD) | Transaction | Ledger | Change |
| --- | --- | ---: | --- |
| 12-24 22:47:24 | [Trust VUSD](https://stellar.expert/explorer/testnet/tx/d877af4ef709623692cacda9e458c2c695bd14c4fb82271aa8b97d8ff44b269c) | 6425757 | 250 VUSD trust limit |
| 12-24 22:54:59 | [Fund trader](https://stellar.expert/explorer/testnet/tx/b918cb791cef94acfca554ee2cc3550becc5b7e5ab6ed2fda4b94552d209be08) | 6425848 | +50 VUSD to trader |
| 12-24 22:55:29 | [Create](https://stellar.expert/explorer/testnet/tx/38251e00352a247bd1b7c87274b21ec9659805fd9b520a6a1fdb8bf902acb139) | 6425854 | 100 VUSD seed |
| 12-24 22:58:24 | [Buy YES](https://stellar.expert/explorer/testnet/tx/40a7c8308684fdae35bc51fb9f33b67da3977e834216112f42c8e63d392bd92f) | 6425889 | 20 VUSD → 35.9879598 YES |
| 12-24 23:00:04 | [Buy NO](https://stellar.expert/explorer/testnet/tx/3d9313e58cac68334785e3ac3732dca1344b2f090b02724ba55885df9b2031f3) | 6425909 | 10 VUSD → 22.3474189 NO |
| 12-24 23:01:24 | [Sell YES](https://stellar.expert/explorer/testnet/tx/58d658c7670d9ef6e74befab94ea10d372c64febf3ca18813c93f5ad0cb5aba8) | 6425925 | 2 YES → 1.0418146 VUSD |
| 12-25 13:15:29 | [Propose YES](https://stellar.expert/explorer/testnet/tx/737c9dc1f9c4c8e213ca79ad7bf08491797a3d8ba44099605359e87095ce4d76) | 6436174 | 10 VUSD keeper bond |
| 12-25 13:30:54 | [Finalize YES](https://stellar.expert/explorer/testnet/tx/d0c0cd748e4a2372bd1585edc997575fdf2d98da4f43a2d77ad24bb35fea6fd6) | 6436359 | 10 VUSD bond returned to keeper |
| 12-25 13:32:54 | [Claim trader payout](https://stellar.expert/explorer/testnet/tx/758fb40a7bb8409d25155e4b691e7bd6f93f917cc650a4a3729f22362bc51241) | 6436383 | +33.9879598 VUSD to trader |
| 12-25 13:34:24 | [Redeem seed LP](https://stellar.expert/explorer/testnet/tx/4b576f066636e2ffd2d23e61d7897527f11278ca2b43fc125f681c7abb8e2603) | 6436401 | +94.6595002 VUSD to seed provider |

## Reconciliation

The proposal went unchallenged. Finalization at 13:30:54 UTC on 25 December returned the keeper's bond. The trader signed the claim in Varial. The connected portfolio showed four activities, a 55.0297744 VUSD balance and no outstanding positions. The seed provider also redeemed its full balance. Both duplicate claims failed in unsigned simulations with contract error #19. A second finalization failed with #13.

| Check | Exact VUSD |
| --- | ---: |
| Trader cash after funding, purchases, sale and claim | 50 − 20 − 10 + 1.0418146 + 33.9879598 = 55.0297744 |
| Market inflow net of sale, excluding the returned bond | 100 + 30 − 1.0418146 = 128.9581854 |
| Original LP liability | 94.3489642 winning reserve + 0.3106307 accrued LP fees = 94.6595949 |
| Trader payout + seed payout + locked residual + protocol fees | 33.9879598 + 94.6595002 + 0.0000947 + 0.3106307 = 128.9581854 |

LP fees moved into the payout once. The remaining 947 raw collateral units correspond to 1,000 permanently locked LP units. The protocol fee is separate. The initial pool payout remains in the receipt even after redemption.

The hosted index matched nine contract events in eight market transactions. The two setup transactions brought the signature count to ten. Rechecking the previous 29 events in 26 transactions gave combined coverage of 38 events in 34 market transactions. The corrected timeline displays the deadline separately from the finalization ledger. The original claim preview screenshot predates this display fix.

## Coverage and limits

The three fills exceeded the signed minimums of 35.6280802 YES, 22.1239447 NO and 1.0313964 VUSD. Trading volume was 31.0418146 VUSD. After the sale, the wallet held 21.0418146 VUSD, 33.9879598 YES and 22.3474189 NO.

The connected wallet made no liquidity deposit before lock. It held zero LP units. Adding, partially withdrawing and claiming LP liquidity with Varial remain untested. The administrator's seed liquidity is a separate position. Unsigned simulations during review rejected a deposit (#8), withdrawal (#22), both early claims (#18) and early finalization (#14). No second market was opened. For the dispute path, see the prior [P1 run](runs/p1.json).

## Verify locally

On the configured test host, run these read-only checks from the root with the live frontend and indexer available. The hosted comparison requires the machine's protected Supabase credential, run snapshots and available Stellar RPC transaction history. Testnet history can expire. Keep the runtime folder private.

```powershell
node scripts/valantyr-preflight.mjs
pwsh -NoProfile -File scripts/valantyr-native.ps1 status
pwsh -NoProfile -STA -File scripts/valantyr-hosted.ps1 native-history
Get-FileHash docs/valantyr/12-validation/criteria/1bf8ed46*.json -Algorithm SHA256
Get-FileHash docs/valantyr/12-validation/evidence/3d29751*.json -Algorithm SHA256
```

The digests must match the filenames and the contract commitments. The history check compares transaction signatures, contract arguments, token transfers, event order, data, participant balances and position state. It preserves the stricter wallet LP scenario as a separate check.
