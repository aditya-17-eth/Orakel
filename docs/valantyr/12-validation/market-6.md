# Open judge market · December 27, 2026

[Trade on Market 6](https://orakel-one.vercel.app/market/6) with test assets from the [VUSD faucet](https://orakel-one.vercel.app/faucet), which offers 25 VUSD per wallet every 24 hours while the distributor has funds.

| Item | Value |
| --- | --- |
| Question | Will BTC/USD be at or above $50,000 at 2027-01-03 12:00:00 UTC? |
| Trading closes | January 3, 2027, 11:59 UTC |
| Observation | January 3, 2027, 12:00 UTC |
| Initial liquidity | 100 test VUSD |
| Starting YES/NO price | 50¢ / 50¢ |
| Position cap | 50 test VUSD |
| Required proposal and challenge bond | 100 test VUSD |
| Dispute window | 15 minutes after a proposal |
| Creation ledger | 6,469,280 |
| Creation transaction | [5c0322e4…](https://stellar.expert/explorer/testnet/tx/5c0322e4afc5ed5ea71bdd4e667e1d2417263a2aad289919d6e7df35766e3e2c) |
| Rule | [Exact criteria file](criteria/dd650ab4343bbde4ba98767e38c6a6656eb6c0481fc1a10ee4b41f62abc51fae.json) |

The rule was published in the new Vercel production release before the creation transaction. The contract returned the open state and the exact rule digest. The public timeline returned the creation transaction and 100 VUSD, and the public market page displayed the open status, verified rule hash, 50/50 starting price, buy/sell and liquidity controls, and the trade chart's empty state. The six historical market checks continued to pass, with 49 transactions and 17 verified public files.

The Windows task `Valantyr-P1-Testnet-Indexer` maintains the index. The worker caught up to ledger 6,469,320 with zero outstanding pages or failures after a restart and log redirection correction. Scheduled restarts and a two-minute recurring trigger are enabled. An available, awake Windows session and internet connection remain necessary. A separate keeper must capture and propose the exact January 3 observation within the feed's history retention period, and the eventual evidence must be published.

See the [market operator guide](market-operator.md) to create additional markets independently.
