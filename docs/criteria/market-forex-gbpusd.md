# Resolution Criteria — Will GBP/USD be at or above $1.30 at 2026-08-08 16:00:00 UTC?

**Market ID:** [fill after create_market] · **Category:** forex
**Created:** 2026-07-25 · **Template version:** 1.0

This document is pinned to IPFS and its CID is committed on-chain in this market's
`criteria_ref` at creation. It cannot be changed after trading begins. It is the
single authoritative definition of how this market resolves. If this document and
any other description of the market disagree, this document wins.

---

## 1. The question

> Will GBP/USD be at or above $1.30 at 2026-08-08 16:00:00 UTC?

"GBP/USD" is the price of one pound sterling in US dollars (USD per 1 GBP).

## 2. Resolution source (authoritative)

- **Primary source (the keeper reads this):** Reflector **Foreign-Exchange** oracle,
  Stellar testnet — the contract configured in `REFLECTOR_FX_CONTRACT`, asset GBP,
  price sampled at the market's resolve timestamp floored to the oracle's 300-second
  grid (the first grid boundary at or before resolve time).
- **Verification source (the watcher reads this — independent):** _not yet wired for
  forex._ The watcher still independently re-derives the outcome from the Reflector
  FX oracle and disputes a wrong proposal; a second independent FX price source
  (e.g. Frankfurter/exchangerate.host) is a planned addition.
- If the primary source is unavailable for more than 60 minutes after resolve
  time, resolution waits. If it is unavailable for more than 24 hours, the market
  resolves **Void**.

## 3. YES means, exactly

The primary source reports a GBP/USD price **greater than or equal to 1.30** at the
sampled grid boundary at or before the resolve timestamp in §1.

Edge rules:
- **Equality counts as YES** (price exactly 1.30 → YES).
- Timezone for all times in this document: **UTC**.
- The comparison uses the oracle's reported price at its native precision; the
  threshold is scaled to the same integer precision exactly (no rounding).

## 4. NO means, exactly

Everything that is not YES and not Void — i.e., the sampled reading is below 1.30.

## 5. Void means, exactly — READ THIS BEFORE TRADING

This market resolves **Void** only if the data source in §2 is unavailable for more
than 24 hours after the resolve timestamp.

**Void pays 0.50 USDC per share to BOTH sides, regardless of the price you paid.**
If you bought YES at 0.90, a Void resolution returns 0.50 per share — a loss of 0.40
per share. If you bought at 0.10, Void returns 0.50 — a gain. This is standard
prediction-market practice. By trading, you accept it.

## 6. Timeline

| Event | Time (UTC) |
|---|---|
| Trading locks (`lock_time`) | 2026-08-07 16:00:00 UTC |
| Earliest resolution proposal (`resolve_time`) | 2026-08-08 16:00:00 UTC |
| Dispute window | 7200 s (2 h) after proposal |

## 7. Process

After `resolve_time`, a bonded proposer (normally the Orakel keeper) submits an
outcome with an IPFS-pinned evidence bundle (raw source response + parse +
timestamp). An independent watcher re-derives from the §2 primary source and
disputes any mismatch. Undisputed proposals finalize after the dispute window;
disputed markets are decided by the on-chain 2-of-3 arbiter multisig, which must
follow §§3–5 of this document. Anyone may dispute during the window by posting the
bond.

## 8. Testnet notice

This market runs on Stellar **testnet** with test-USDC that has no monetary value.
It is a technology demonstration.
