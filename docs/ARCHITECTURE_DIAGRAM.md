# Orakel — Architecture Diagrams

Visual companion to [`ORAKEL_ARCHITECTURE.md`](ORAKEL_ARCHITECTURE.md). Diagrams are
[Mermaid](https://mermaid.js.org/) and render on GitHub and in most Markdown viewers.

**Legend:** solid = built & deployed · <span title="planned">dashed amber</span> = **planned / preview** (not yet on-chain): the margin/leverage engine, the standalone watcher bot, and the in-app leverage preview.

---

## 1. System architecture

```mermaid
flowchart TB
  subgraph Actors["👤 Actors"]
    Trader["Trader<br/>browser wallet"]
    Admin["Admin<br/>2-of-3 multisig"]
    Arbiters["Arbiters<br/>2-of-3 multisig"]
  end

  subgraph Web["🖥️ Web App — Next.js (frontend/)"]
    direction TB
    Pages["Pages<br/>Markets · Market · Portfolio<br/>Leaderboard · Profile · Whitepaper · Admin"]
    Lev["Leverage (preview)"]
    Kit["Stellar Wallets Kit<br/>Freighter / xBull / …"]
    Routes["Server route handlers<br/>service-role key"]
  end

  subgraph Chain["⛓️ Stellar Testnet · Soroban"]
    direction TB
    Market["Prediction-Market Contract<br/>AMM · state machine · holds funds"]
    USDC["Test-USDC (SAC)"]
    Reflector["Reflector Oracle<br/>price(asset, ts)"]
    Margin["Margin / Leverage Engine<br/>unmerged branch"]
  end

  subgraph Bots["🤖 Off-chain services (bots/, Node.js)"]
    direction TB
    Keeper["Keeper<br/>propose + bond · LIE_MODE flag"]
    Watcher["Watcher<br/>independent dispute"]
    Finalizer["Finalizer<br/>finalize undisputed"]
    Indexer["Event Indexer"]
  end

  subgraph Data["🗄️ Data & external"]
    direction TB
    Supabase[("Supabase Postgres<br/>events · profiles · leaderboard")]
    IPFS["IPFS / Pinata<br/>evidence bundle"]
    CoinGecko["CoinGecko<br/>2nd price source"]
  end

  %% ---- user + web ----
  Trader -->|browse / trade| Pages
  Trader --> Lev
  Pages -->|sign tx| Kit
  Kit -->|buy · sell · add/remove_liq · claim · propose · dispute · finalize| Market
  Pages -.->|read: get_market, prices via RPC sim| Market
  Pages -.-> Routes
  Routes -->|leaderboard / profiles / activity| Supabase

  %% ---- privileged ----
  Admin -->|create_market · set_fees · set_arbiter| Market
  Arbiters -->|arbiter_resolve| Market

  %% ---- contract wiring ----
  Market <-->|collateral transfer| USDC
  Market ==>|events| Indexer
  Indexer ==> Supabase

  %% ---- bots ----
  Keeper -->|price at resolve_time floored to 300s| Reflector
  Keeper -->|pin evidence| IPFS
  Keeper -->|propose| Market
  Watcher -->|price| Reflector
  Watcher -->|cross-check| CoinGecko
  Watcher -->|dispute| Market
  Finalizer -->|finalize| Market

  %% ---- planned leverage ----
  Lev -.->|preview only: live entry price| Market
  Margin -.->|planned: leveraged positions| Market
  Margin -.-> USDC

  classDef planned stroke:#e8b84b,stroke-width:1px,stroke-dasharray:5 5,color:#e8b84b,fill:transparent;
  class Lev,Margin,Watcher planned;
```

**The trust boundary:** only the **Prediction-Market Contract** is trusted — it holds all
funds and enforces every invariant. Everything else (bots, indexer, web app, Supabase) is
untrusted convenience: if it misbehaves, the worst case is degraded UX, never lost funds.

---

## 2. Market lifecycle (state machine)

```mermaid
stateDiagram-v2
  [*] --> Open: create_market · admin
  Open --> Open: buy / sell / add_liquidity / remove_liquidity
  Open --> Proposed: propose · bond, after resolve_time
  Proposed --> Disputed: dispute · equal bond, within window
  Proposed --> Resolved: finalize · window closed, no dispute
  Disputed --> Resolved: arbiter_resolve · 2-of-3
  Resolved --> [*]: claim / claim_lp

  note right of Open
    Trading locks at lock_time —
    time is the source of truth (I5)
  end note
  note right of Disputed
    Loser forfeits its bond;
    winner gets bond + half
  end note
```

The state can never be skipped, and claims are only possible once `Resolved`.

---

## 3. Resolution & the anti-lie mechanism

The adversarial run (`docs/adversarial-run.json`): the keeper was told to lie; the watcher,
reading the **same oracle value at the same floored timestamp**, disagreed and disputed.

```mermaid
sequenceDiagram
  autonumber
  participant K as Keeper LIE_MODE
  participant R as Reflector Oracle
  participant C as Market Contract
  participant W as Watcher
  participant F as Finalizer
  participant A as Arbiters 2of3

  Note over K,W: both sample the SAME price at resolve_time floored to 300s
  K->>R: price(BTC, resolve_time)
  R-->>K: raw price
  K->>K: derive outcome, then INVERT (the lie)
  K->>C: propose wrong outcome + bond
  W->>R: price(BTC, resolve_time)
  R-->>W: identical raw price
  W->>W: derive TRUE outcome → mismatch
  W->>C: dispute + equal bond
  F->>C: finalize()
  C-->>F: revert — market is Disputed, skipped
  A->>C: arbiter_resolve true outcome
  C->>C: overturn → Resolved · keeper bond forfeited
```

Because both bots derive the outcome from byte-identical reads with exact integer math,
**honest agreement never produces a false dispute** — only genuine disagreement does.

---

## 4. Leverage / margin

Today the `/leverage` page is a **transparent preview**: entry probability + chart are live
from chain, but sizing is computed client-side and **no on-chain order is placed**. The
on-chain margin engine is a separate, unmerged contract branch.

```mermaid
flowchart LR
  subgraph Now["Today — /leverage (built, preview only)"]
    direction TB
    U1["User"] --> UI["Leverage UI<br/>side · collateral · leverage 1–20×"]
    UI -.->|live entry probability| Cread["Market Contract<br/>read-only via RPC"]
    UI --> Calc["Client-side math<br/>size = L·C · borrow = (L-1)·C<br/>liquidation probability · health factor"]
    Calc --> Disabled["Margin trading — coming soon<br/>no tx submitted"]
  end

  subgraph Planned["Planned — on-chain margin engine"]
    direction TB
    U2["User"] -->|deposit collateral| ME["Margin Engine<br/>unmerged contract branch"]
    ME -->|borrow · open leveraged YES/NO| Market2["Market Contract<br/>AMM"]
    ME -->|track health · liquidation price| ME
    LIQ["Liquidator / keeper"] -->|liquidate underwater positions| ME
    ME <-->|collateral · repay| USDC2["Test-USDC (SAC)"]
  end

  classDef planned stroke:#e8b84b,stroke-width:1px,stroke-dasharray:5 5,color:#e8b84b,fill:transparent;
  class U2,ME,Market2,LIQ,USDC2 planned;
```

Position parameters surfaced in the preview: `borrow = (L−1)·C`, `size = L·C`,
`shares = size / entry_probability`, `max loss = collateral`, plus a liquidation
probability and health factor — the same quantities the on-chain engine would enforce.

---

## 5. Read vs. write paths

| Path | Mechanism | Trust |
| --- | --- | --- |
| **Trade / resolve / claim** (writes) | Wallet signs → Soroban RPC `sendTransaction` → contract | Contract-enforced |
| **Prices, positions, market state** (reads) | Soroban RPC **simulation** (free), no signature | Direct from chain |
| **Leaderboard, profiles, activity** | Next.js server routes (service key) → Supabase | Convenience index |
| **Outcome data** | Keeper/watcher read Reflector at a floored timestamp | Oracle-dependent |
| **Evidence** | Keeper pins a snapshot to IPFS before proposing | Public, tamper-evident |

## Component reference

| Component | Path | Role |
| --- | --- | --- |
| Prediction-market contract | `contracts/orakel-contracts/…/prediction-market` | Trusted core: AMM, state machine, funds |
| Keeper | `bots/keeper` | Proposes outcomes from Reflector (has `LIE_MODE`) |
| Finalizer | `bots/finalizer` | Finalizes undisputed markets |
| Watcher | *specified* | Independent disputer (bot pending) |
| Indexer | `bots/shared` | Streams events → Supabase |
| Web app | `frontend` | Trading UI, portfolio, leaderboard, profiles |
| Margin engine | *unmerged branch* | Planned on-chain leverage |
