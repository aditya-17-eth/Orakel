# Market arithmetic and accounting

Use nonnegative integer token units, seven places for Stellar USDC. Keep oracle decimals separate. All products and sums must fit checked i128 arithmetic, otherwise reject. No floating point in execution or settlement decisions.

## Complete sets and trading

One collateral unit backs one YES and one NO. With reserves y and n the YES marginal price is n/(y+n). Before resolution its basis-point quote is floor(10000n/(y+n)). After resolution return 10000, 0 or 5000 for YES, NO or VOID.

For gross input g, compute protocol and LP fees individually as floor(g × bps / 10000). Let i be the remainder. A YES buy sets n′ = n+i, y′ = ceil(yn/n′) and credits i+y−y′ YES. Hence y′n′ ≥ yn. Exchange y and n for NO.

For a sale, a is the sold-side reserve, b the other reserve and s the shares sold. Redeeming x complete sets leaves a+s−x and b−x. The greatest safe x on the decreasing part of the quadratic satisfies

```text
(a+s−x)(b−x) ≥ ab
x² − (a+b+s)x + sb ≥ 0
S = a+b+s
D = S² − 4sb = (a+s−b)² + 4ab
x = floor((S − ceil(sqrt(D))) / 2)
```

For integer x, 2x ≤ S−sqrt(D) is equivalent to 2x ≤ S−ceil(sqrt(D)). An integer floor root before subtraction can overpay one raw unit. Increment the floor root only for a nonsquare. Verify the product, reserve floors and slippage, then pay x less both fees.

Regression fixture: seed 1,000 USDC, protocol and LP fees each 100 bps, buy YES for 100 USDC then sell one YES. The old product delta is −5,043,841,443. Require a nonnegative delta after every successful trade.

## Liabilities and payouts

While open, contract balance must cover trading collateral + unpaid LP fees + protocol fees + escrowed bonds across all markets. A partial LP withdrawal returns a proportional share of reserves as positions and pays only its pro-rata LP fee. The complete sets remain backed.

At resolution move remaining LP fees into recorded outstanding collateral once. Pool payout is winning reserves plus those fees. It is a subset of outstanding liabilities. Clear reserves and the separate LP fee bucket. Claiming positions and LP shares decrements the corresponding liabilities exactly once. Keep the permanently locked LP fraction and integer remainders covered.

YES pays the YES balance, NO the NO balance, VOID pays floor((YES+NO)/2) per position and similarly for the pool. VOID does not reverse a trade at its purchase price. LP claims use floor(remaining pool payout × user LP / remaining total LP). Rounding dust may differ by claim order. No order may create a deficit.

On the P1 instance, `initial_pool_payout` is the immutable settlement value. For each market it must equal the sum of successful LP redemptions plus the current `pool_payout_total`. Use raw integer amounts and check the residual after the last claim. The per-market total includes locked dust and excludes trader payouts and protocol fees.

An uncontested proposer recovers bond B. A disputed winner receives B + floor(B/2). The protocol receives the remainder of 2B. Confirm the winner is the proposer exactly when the final and proposed outcomes agree.
