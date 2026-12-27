# Gold and Nvidia xStock on Valantyr testnet

Both markets trade binary outcome shares backed by test VUSD. Each opened with 100 test VUSD of liquidity, a 50 test VUSD position cap, and a two-hour dispute window after a bonded proposal. Both stop accepting trades on January 4, 2027 at 14:59 UTC (20:29 IST).

The creation transactions confirmed in [ledger 6,470,664 for gold](https://stellar.expert/explorer/testnet/tx/b9804d660535b9f4acdf1debf6e3d0f5d29ce779c80eafe0bd82ddaf4612d66a) and [ledger 6,470,714 for Nvidia xStock](https://stellar.expert/explorer/testnet/tx/81aace8eb6bd55c469a976216aed33cd255041f317597455366485ddd1c86afd).

| Market | Resolution rule | Where to verify |
| --- | --- | --- |
| [#7 Gold](https://orakel-one.vercel.app/market/7) | YES if the exact XAU/USD tick at 15:00 UTC is at least $3,570. Otherwise NO when a valid tick is available. | [Committed criteria](https://orakel-one.vercel.app/api/criteria/2bae3d3378454ef737934d79fbb86e3f62b5706409d903e79c5ec78ad2b109d4) · [Reflector testnet FX contract](https://stellar.expert/explorer/testnet/contract/CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W) |
| [#8 Nvidia xStock](https://orakel-one.vercel.app/market/8) | YES if the Kraken Spot NVDAx/USD candle from 15:00 to 16:00 UTC closes at $142 or above. Otherwise NO when the completed candle has at least one trade. | [Committed criteria](https://orakel-one.vercel.app/api/criteria/d8fa6d69e69f15caa68de94a09ca5cbee1524ec1b647afb7c1f45da85dfdcb14) · [Kraken candle data](https://api.kraken.com/0/public/OHLC?pair=NVDAx%2FUSD&asset_class=tokenized_asset&interval=60&since=1799074799) |

## Reproduce the observations

For gold, query the public Stellar testnet RPC for the FX oracle's `price(Other("XAU"), 1799074800)`. Require the response timestamp to equal `1799074800`. Compare the raw integer to `357000000000000000` at the oracle's 14-decimal precision. The testnet feed returned a fresh exact historical observation during listing preflight. That historical check used a different timestamp from the future settlement.

For Nvidia xStock, query the free Kraken endpoint above. In `result["NVDAx/USD"]`, find the completed row whose first element is `1799074800`. Read the close at index 4 and trade count at index 7. Ignore the final row returned by Kraken since it is still forming. The row is eligible only if its trade count is positive. This is the venue's price for the Nvidia xStock token. The threshold is independent of the Nasdaq share's closing print. [Kraken OHLC specification](https://docs.kraken.com/exchange/guides/general/historical-data)

The keeper and watcher use the same committed source and independently fetch the observation. If the exact tick or eligible candle is missing, retry. Escalate after one hour. After six hours, document the outage and review whether to propose VOID under the bonded process. Missing data never implies NO.

A read-only helper checks the public rule digest before returning the observation and implied outcome after the observation window. The gold feed retains observations for 24 hours. Kraken's hourly endpoint offers up to 720 recent candles. Preserve the settlement evidence while the data is still available.

```powershell
pwsh -NoProfile -File scripts/valantyr-market.ps1 observe -Listing 2bae3d3378454ef737934d79fbb86e3f62b5706409d903e79c5ec78ad2b109d4
pwsh -NoProfile -File scripts/valantyr-market.ps1 observe -Listing d8fa6d69e69f15caa68de94a09ca5cbee1524ec1b647afb7c1f45da85dfdcb14
```
