## Abstract

Orakel is a binary prediction market on Stellar/Soroban. Traders price
objectively verifiable events — "Will BTC/USD be at or above $64,000 at a fixed
time?" — against a constant-product YES/NO pool, and the market settles in USDC.

Most of a prediction market is well understood: an automated market maker prices
shares, complete-set minting keeps the two sides balanced, and a resolved outcome
pays winners. The hard part is the last step — deciding what actually happened.
Orakel's contribution is not the AMM. It is a resolution layer designed so that a
single wrong report cannot quietly settle the market: an outcome is *proposed*
against a bond, anyone can *dispute* it inside a fixed window by matching that
bond, and a 2-of-3 arbiter set has the final say. A dishonest reporter loses its
bond.

This paper documents the frozen contract's exact parameters and walks through an
adversarial run on testnet where the reporting bot was deliberately told to lie —
and the challenge layer caught it.

> **v0.1 — Working Draft.** This document describes a **testnet** deployment. It
> is not financial advice, not an offer or solicitation, and not a security
> audit. Numbers are drawn from the frozen contract source; on-chain values from
> the adversarial run are filled in as they are confirmed.

## 1. The last-mile problem

A prediction market turns belief into a price. If 12,000 people put money behind
"BTC above $64k by Friday," the market price is a live estimate of how likely that
is. The mechanism for *pricing* is well-trodden — a constant-product pool does it
without an order book, and it can't run out of a counterparty.

The fragile part is the last mile: someone has to state the outcome. In most
designs that someone is a single account, reporting once, unchallenged. If it
reports correctly, everything is fine. If it reports wrong — by mistake or on
purpose — the market pays out on a falsehood and everyone finds out too late.
There is no counterparty to the truth. The AMM cannot save you here; it will
happily settle whatever outcome it is handed.

So the interesting engineering question in a prediction market is not "how do we
price shares" but "how do we make lying about the result expensive, and telling
the truth cheap." Everything below is about that.

## 2. The mechanism

The contract is the only trusted component. It holds all funds and enforces the
state machine by construction. A market moves in one direction only:

> **Open → (trading locks by time) → Proposed → [Disputed] → Resolved.**

No transition can be skipped, and claims are only possible once a market is
`Resolved`.

### Trading and the pool

While a market is `Open`, traders buy and sell YES/NO shares against a
Gnosis-style constant-product pool (`yes_reserve × no_reserve = k`). Collateral is
minted as complete sets — one unit of USDC backs exactly one YES and one NO — so
the two sides always stay balanced. All AMM rounding favors the pool, which means
the product `k` never decreases on a trade. The instantaneous YES price is simply
the opposite reserve's share of the pool:

`P(yes) = no_reserve × 10000 / (yes_reserve + no_reserve)` (in basis points).

Trading stops at the market's `lock_time`. Time is the source of truth: a trade
at or after `lock_time` reverts regardless of any state flag.

### Proposing an outcome

After `resolve_time`, anyone can call `propose(market_id, proposer, outcome)`.
Proposing is **permissionless** — nothing on-chain privileges the reporting bot;
it is just the first honest party to show up. To propose, the caller transfers the
market's `bond` into escrow. This moves the market from `Open` to `Proposed` and
starts the dispute window.

### Disputing

While `Proposed`, anyone except the proposer can call
`dispute(market_id, disputer)` before `proposal_time + dispute_window` elapses.
The disputer posts an **equal** bond. Self-disputing is blocked
(`SelfDispute`) — you cannot dispute your own proposal from the same account. The
dispute window has a hard floor of **15 minutes** (`MIN_DISPUTE_WINDOW = 15 × 60`
seconds); the contract comment recommends **≥ 2 hours in production**. A dispute
moves the market to `Disputed`.

### Settling

- **Undisputed:** once the window closes with no dispute, anyone can call
  `finalize(market_id)`. It resolves the market to the proposed outcome and
  **returns the proposer's bond**. Finalize is permissionless and works even when
  the contract is paused.
- **Disputed:** the market can only be settled by `arbiter_resolve(market_id,
  outcome)`, which requires the arbiter's authorization. The 2-of-3 threshold is
  **native Stellar multisig, off-contract** — the contract stores a single
  `Arbiter` address and calls `require_auth()` on it; the 2-of-3 lives in that
  account's signer weights. There is no custom multisig contract.

### Bond forfeiture

When the arbiter resolves a disputed market, the loser's bond is forfeited. With
`half = bond / 2`, the winner (the proposer if the arbiter agrees with the
proposal, otherwise the disputer) receives `bond + half`, and
`to_protocol = 2 × bond − winner_payout` (the loser's remaining half plus any
rounding dust) accrues to protocol fees. Concretely: honest disputing of a lie
earns you half a bond; disputing a true proposal loses you half a bond. Disputing
your own proposal from a second wallet is always a losing move.

### Fixed parameters (from the frozen contract)

| Parameter | Value | Source |
|---|---|---|
| USDC decimals | 7 (`10000000000` = 1,000 USDC) | `lib.rs` |
| Dispute-window floor | 15 min (`MIN_DISPUTE_WINDOW`) | `lib.rs:49` |
| Max combined fees | 5% (`MAX_TOTAL_FEE_BPS = 500` bps) | `lib.rs:42` |
| Min locked liquidity | 1,000 base units (0.0001 USDC) | `lib.rs:46` |
| Min initial liquidity | `2 × MIN_LOCKED_LIQUIDITY` | `create_market` |
| Bps denominator | 10,000 | `lib.rs:41` |
| Void payout | 0.5 collateral per share, both sides | `lib.rs:888` |
| Bond forfeiture | winner gets `bond + bond/2` | `arbiter_resolve` |
| Bond floor | `bond ≥ min_bond` (contract-enforced) | `create_market` |
| House rule | `bond ≥ initial_liquidity` (**off-chain**, finding M-1) | threat model |

**Void** is the cancelled/abandoned outcome: every share pays 0.5 collateral to
*both* sides (floor; dust stays in the contract). It redistributes value and is
surfaced to users as such.

Note the last two rows: the contract enforces `bond ≥ min_bond`, but the stronger
`bond ≥ initial_liquidity` is a **house rule** from the threat model (finding
M-1), applied when a market is created — it is **not** enforced by the contract.
Its purpose is economic, covered in §5.

## 3. Architecture

Five parts, one of them trusted:

- **The contract** (`prediction-market`, Soroban `no_std`) — the only trusted
  component. It holds all funds and enforces every invariant. Deployed on testnet
  at [`CCSSW2PL…H55UY`](https://stellar.expert/explorer/testnet/contract/CCSSW2PLSWIF67GPHUUK64LBSPAPVL3PZH2OEZWCCQIGUUN475ZH55UY),
  settling in test-USDC.
- **The keeper** (the "AI Result Agent") — an off-chain bot that reads the oracle
  after `resolve_time`, derives the outcome, pins its evidence to IPFS, and posts
  the bonded `propose`. Built.
- **The watcher** — an *independent* bot with its own key and its own data source
  that polls `propose` events and disputes any outcome it disagrees with. It is
  the automated defense against a wrong proposal. Its account exists on testnet
  ([`GDPVIL4F…VXVOE`](https://stellar.expert/explorer/testnet/account/GDPVIL4FHSNVND6ZQYQ4BYOFJG6WH4COXXXNBXYEVNLUABNM6MCVXVOE));
  its implementation lives in `bots/watcher`.
- **The finalizer** — a permissionless bot that calls `finalize` on markets whose
  dispute window has closed cleanly. Built.
- **The event indexer** — reads the contract's events into a Supabase table
  (`contract_events`) so the frontend can show timelines, activity, and the
  leaderboard without trusting anything but the chain.

### Why honest agreement never produces a dispute

The keeper and the watcher must reach the *same* answer when the truth is the
same — otherwise every resolution would trigger a needless dispute. Orakel gets
this for free by making both bots derive the outcome from **byte-identical reads
at the same floored timestamp**.

Prices come from the [Reflector oracle](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63)
(testnet `CCYOZJCO…RN63`). Reflector exposes historical prices on a 5-minute grid
via `price(asset, timestamp)`. Both bots read that endpoint — **never**
`lastprice`, which drifts — sampling the market's `resolve_time` floored to the
300-second boundary (`REFLECTOR_RESOLUTION_SECONDS = 300`). Two bots sampling the
same boundary get the same reading, to the same 14 decimals.

The threshold comparison is done with exact string-to-integer math (no
floating-point on the amount), so a decimals slip cannot flip an outcome. Question
text is parsed against a fixed grammar (`Will <ASSET>/USD be (at or above | at or
below | above | below) $<amount>`), and outcomes are encoded exactly as the
contract expects (`YES = 0, NO = 1, VOID = 2`).

The result: when both bots see the same world, they compute the same outcome and
the watcher stays quiet. A dispute only fires on genuine disagreement — which is
exactly what §4 demonstrates.

### The finalizer's job is to do nothing to disputed markets

The finalizer only touches a market that is still `Proposed` and whose window has
closed. A disputed market is in state `Disputed`, never `Proposed`, so the
finalizer skips it by construction (and the contract would reject it anyway). It
handles the two expected contract errors gracefully: `#13 NothingProposed`
(already finalized or disputed → done) and `#14 DisputeWindowOpen` (too early →
retry).

## 4. Adversarial validation

This is the part that matters. A design that catches a lie *in theory* is a
slide; a design that caught one *on testnet* is evidence. So we told the keeper to
lie.

The keeper has a `LIE_MODE` flag. When set, it makes its honest decision as usual
and then **inverts** the proposed outcome before posting it (YES ↔ NO; VOID is
left alone). Everything else — the bond, the evidence bundle, the on-chain call —
is identical to an honest run. From the chain's perspective, it is simply a
proposer asserting a result.

On **market 2**, we ran the keeper in `LIE_MODE`. The honest reading of the
Reflector price said one thing; the keeper proposed the opposite and posted its
bond. The watcher, reading the same 5-minute boundary from the same oracle but on
its own key, derived the true outcome, saw the mismatch, and disputed within the
window by matching the bond. The finalizer correctly left the disputed market
alone. The 2-of-3 arbiters then resolved it to the true outcome, overturning the
proposal — and the keeper's bond was forfeited.

Here is the run, read off-chain from the indexer. Every filled row links to the
transaction on stellar.expert; anything still being confirmed shows as unfilled
rather than as a guess.

<!--ADVERSARIAL_RUN-->

The three actors were distinct testnet accounts, each independently verifiable:
the [keeper](https://stellar.expert/explorer/testnet/account/GBPUHM5KTW54VTMBZFDLU3HSWLWJV5I73R7WUHCXXUVWEXVIIV3MB2HB)
(`GBPUHM5K…B2HB`, running LIE_MODE), the
[watcher](https://stellar.expert/explorer/testnet/account/GDPVIL4FHSNVND6ZQYQ4BYOFJG6WH4COXXXNBXYEVNLUABNM6MCVXVOE)
(`GDPVIL4F…VXVOE`), and the
[arbiter](https://stellar.expert/explorer/testnet/account/GBWILVR2KIAOFL4O4SHWORMARXNGAB43VXPRA2B3DWPGIDNK5N3DTHS7)
(`GBWILVR2…THS7`, whose 2-of-3 signer set authorized the override).

The point is narrow and important: no human noticed the lie and intervened. An
independent bot, deriving the outcome from the same public data, disagreed and
put up its own money to say so — and the economics did the rest.

## 5. Economics

The challenge layer works only if lying is unprofitable in expectation. The bond
sizing is what makes that true.

Consider a proposer who wants to steal the pool by reporting a false outcome. If
nobody disputes, they win nothing extra from the contract directly — the payoff to
lying comes from a *position* they hold that the false outcome would settle in
their favor. The most that position can be worth is bounded by the pool's
liquidity. So the house rule **`bond ≥ initial_liquidity`** (finding M-1) ensures
the bond at risk is at least as large as the pool a liar could hope to move.

Now add the dispute path. If an honest watcher disputes a lie and the arbiters
rule against the liar, the liar forfeits its bond: the winner takes `bond + bond/2`
and the remaining `bond/2` goes to the protocol. The liar is down a full bond; the
honest disputer is up half a bond. Because the bond is sized to the liquidity, the
expected gain from lying — discounted by any real probability of being disputed —
is negative. Truth-telling, by contrast, costs only the temporary escrow of a bond
that is returned on `finalize`.

This is why the watcher matters so much: it is the thing that makes the
probability of a dispute non-trivial, which is what turns the bond math from a
threat into a deterrent.

## 6. Limits and risks

We would rather understate this than oversell it.

- **The arbiter set is a trust assumption, not trustlessness.** Final say on a
  disputed market rests with a 2-of-3 multisig. That is a real, named trust
  boundary (threat-model finding H-1, accepted for the testnet phase). Orakel
  reduces trust from "one unchallenged reporter" to "one reporter, plus an
  independent challenger, plus a 2-of-3 override" — it does not remove it.
- **Watcher liveness.** The deterrent depends on the watcher being online and
  correct during the dispute window. If the watcher is down, a lie proposed at the
  right moment can pass to `finalize`. A longer window mitigates this; the current
  worker must be monitored continuously during every active dispute window.
- **Reflector dependency.** Both bots and the whole outcome derivation rest on the
  Reflector oracle being available and honest for the queried timestamp. An oracle
  failure is an availability and correctness risk outside the contract.
- **Dispute-window tradeoff.** A short window (down to the 15-minute floor)
  settles markets fast but gives less time to catch a lie; a long window (≥ 2h
  recommended) is safer but slower. This is a genuine tradeoff, set per market.
- **Testnet only.** Everything here runs on Stellar testnet in test-USDC. It has
  not been through an independent security review, and the threat model is an
  internal document, not a third-party audit.

## 7. Roadmap

- **Leverage / margin.** An isolated Soroban pool contract now handles LP
  funding, borrower collateral, custodied positions, liquidation, and settlement
  without changing the feature-frozen market contract. It enforces a 3× hard
  cap, a 5% fee ceiling, utilization and per-market exposure limits, and a
  24-hour risk-configuration delay. Binary outcomes can still gap to zero after
  lock, so LP principal remains at risk. The pool must be independently audited
  and separately deployed before this feature is treated as live.
- **Normalized indexer schema.** The indexer currently mirrors raw
  `contract_events`; a normalized schema would make portfolio, activity, and
  leaderboard queries cheaper and more robust.
- **Additional resolver sources.** A second, independent price source
  (e.g. a public market-data API cross-checked against Reflector) would harden the
  watcher against a single-oracle failure.

## 8. Glossary and references

**Glossary**

- **Complete set** — one unit of collateral minted as exactly one YES and one NO;
  keeps the two sides balanced (`yes_outstanding == no_outstanding`).
- **Dispute window** — the interval after a proposal during which anyone may
  challenge it by matching the bond. Floor: 15 minutes.
- **Void** — a cancelled/abandoned outcome that pays 0.5 collateral per share to
  both sides.
- **Keeper** — the reporting bot that proposes an outcome against a bond.
- **Watcher** — an independent bot that disputes proposals it disagrees with.
- **Finalizer** — a permissionless bot that finalizes cleanly undisputed markets.
- **Bond** — collateral escrowed to propose or dispute; forfeited by the losing
  side of an arbitrated dispute.

**References**

- Reflector oracle — <https://reflector.network>
- Soroban documentation — <https://developers.stellar.org/docs/build/smart-contracts>
- Stellar Community Fund handbook — <https://communityfund.stellar.org>
