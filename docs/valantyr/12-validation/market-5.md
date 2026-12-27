# Market 5 · Native Varial trading and liquidity

The connected test wallet used Varial in Chrome with the local production Valantyr app and the Mumbai-backed index. This rehearsal uses the frozen P1 Stellar testnet contract and test VUSD only. The transaction links identify public testnet records.

## Trading and liquidity

Market 5 opened on 26 December 2026 at 18:01:55 UTC, with 100 VUSD of seed liquidity. Trading closes at 18:34 UTC. The scheduled observation is 18:35 UTC and the dispute window is 900 seconds. The [criteria](criteria/ba4e0720928337d0c4711cd8caa4e26e10b2c602fba332389ad1468f6e7aac68.json) require BTC/USD at or above $49,500 at the exact observation time.

| Action | Confirmed testnet transaction | Quantity |
| --- | --- | ---: |
| Create | [29fb0518…](https://stellar.expert/explorer/testnet/tx/29fb05189e833c989ca2c9c8c379d3f0c9344f8eefccb95b19283897661c7c00) | 100 VUSD seed |
| Buy YES | [43350158…](https://stellar.expert/explorer/testnet/tx/43350158ef16ad5c9b77a8cb95dec4cba24a0861a680287f22c4e37e633b240d) | 2 VUSD |
| Buy NO | [80933e1a…](https://stellar.expert/explorer/testnet/tx/80933e1a971dfb806bceb7a0e686682735c2502a6b5080f8839c3c75e63b4970) | 2 VUSD |
| Sell YES | [5af59ba4…](https://stellar.expert/explorer/testnet/tx/5af59ba48520769ff91ffcc5d3cdd306a4d76583c60cd85436bfcb0952738d66) | 0.5 YES |
| Add liquidity | [e2789c7d…](https://stellar.expert/explorer/testnet/tx/e2789c7d635bdebff3e6beeb5056479233e74db537078dc64c61381c000d10cb) | 5 VUSD |
| Remove liquidity | [1d012d32…](https://stellar.expert/explorer/testnet/tx/1d012d321e18f3bfbb2de3cfbb5b622f4c0fde62feed1f2d4e531dfb97b88b64) | 1 LP |

The account manually signed every wallet operation. The two buy quotes showed the minimum output and a 2% market fee. The sale quote estimated 0.2446015 VUSD in net proceeds. The liquidity deposit minted 4.9856371 LP. A subsequent withdrawal burned one LP unit and credited the resulting outcome shares.

A read-only reconciliation at six indexed events and three chart points confirmed the following live balances, with all five wallet events also present in portfolio activity.

| Balance | Before | After the five operations |
| --- | ---: | ---: |
| Test VUSD | 55.0297744 | 46.2747806 |
| YES shares | 0 | 4.3852032 |
| NO shares | 0 | 4.9834752 |
| LP shares | 0 | 3.9856371 |
| Indexed trading volume | 0 | 4.2446015 VUSD |

The initial network check failed because the wallet kit had a cached account paired with a different selected adapter. Selecting Varial explicitly recovered the session. The app was updated to bind the authorized account and wallet adapter together, verify the live account and network before signing, and render meaningful wallet errors. A subsequent production reload restored the same Varial account and live positions. The user signed a profile authentication challenge and the approved test display name persisted on reload and on the indexed leaderboard.

## Settlement

Reflector reported `4957881301866026993` at 18:35 UTC with 14 decimals, or $49,578.81301866026993. That meets the published threshold. The keeper posted a bonded YES proposal at 21:08:40 UTC, recorded in the [proposal transaction](https://stellar.expert/explorer/testnet/tx/010052f50d50252eb7e8e76a487834124eb62cc9774c2ddd995050860b99d6f7) and [receipt](receipts/010052f50d50252eb7e8e76a487834124eb62cc9774c2ddd995050860b99d6f7.json). The [evidence file](evidence/2b08ddfc6e98522555afd80df8f829c59b2cc029064812d34462afc2ddc10304.json) matched its on-chain commitment and a second oracle read.

The dispute window ended at 21:23:40 UTC with no challenge. The [finalization transaction](https://stellar.expert/explorer/testnet/tx/bf919af2e10d58411aac9d8803f48e546a201a6e096b7fa3a58e4c2a1598b85f) confirmed YES at 21:24:05 UTC, ledger 6,459,317.

| Payout | Confirmed testnet transaction | Ledger | Test VUSD |
| --- | --- | ---: | ---: |
| Trader | [830e4085…](https://stellar.expert/explorer/testnet/tx/830e40855a110f3d25ea8c0c1eb662dbc03a05f129f15a4c4b00b21e9b6f1bf5) | 6,459,354 | 4.3852032 |
| Trader's LP shares | [347024f6…](https://stellar.expert/explorer/testnet/tx/347024f647cba8ef9caba868f65ebc68dedd4515546921c05287d0461b82836f) | 6,459,371 | 3.9987324 |
| Administrator's seed LP | [dfdc5610…](https://stellar.expert/explorer/testnet/tx/dfdc56105280ba359f863de724fa7b369da9916591a83fc1eaa40ccafbacb776) | 6,459,385 | 100.3284619 |

The wallet finished with 54.6587162 test VUSD and zero outstanding outcome or LP shares. The contract retains 0.0001004 VUSD against its 1,000 permanently locked raw LP units. The audit verified all seven Varial signatures, trade slippage minimums, the claim argument and payout amounts, the unchanged settlement receipt and exact VUSD reconciliation. The index matched 12 events in 11 market transactions, including the seven wallet events and three chart points.

On the configured test host, run `pwsh -NoProfile -File scripts/valantyr-native.ps1 audit -FullRehearsal` while the Stellar RPC retains these transactions and the local hosted app is running on port 3676.
