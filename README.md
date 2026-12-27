# Valantyr · Full Orbit testnet edition

![Valantyr](docs/valantyr/11-brand/wordmark.svg)

**Every outcome has a record.** Valantyr extends Orakel for market operators and traders who need to verify a disputed prediction-market payout. Follow the incorrect NO proposal, signed challenge, 2-of-3 YES correction and VUSD redemption on Stellar testnet. Test assets have no monetary value.

[Open local review](docs/valantyr/13-submission/review.html) · [Start here](docs/valantyr/README.md) · [Release audit](docs/valantyr/03-orakel-audit/release-audit.md) · [Setup and tests](docs/valantyr/12-validation/README.md) · [Scope and eligibility](docs/valantyr/01-hackathon/eligibility-scoring.md)

[Market #3 validation](docs/valantyr/12-validation/market-3.md) covers native Varial signing, a 33.9879598 test VUSD claim and hosted Supabase reconciliation. The trader did not deposit liquidity before lock. The seed provider redeemed separately.

## Run the testnet demo

Use Node 22.14+ in the 22 series. The launcher selects the verified testnet contract, VUSD asset and local archive without a wallet or database. In a new checkout run the following from the root.

```sh
npm --prefix bots/shared ci
npm --prefix frontend ci
node scripts/valantyr-preflight.mjs --source-only
node scripts/valantyr-web.mjs p1 dev
```

Open [the local demo](http://127.0.0.1:3000). Select **Challenged**, then **Verify evidence**. Both hashes should match even though the original proposal was wrong. Repeat with **Uncontested**. Each transaction row links to Stellar Expert. Live market routes need testnet RPC access. The homepage replays archived data. Next.js may download IBM Plex at build time.

The default testnet app uses P1 and its VUSD token. Open **#0** for the overturned decision and **#1** for ordinary finalization. When live reads fail, saved records remain available with wallet actions disabled. See the [release audit](docs/valantyr/03-orakel-audit/release-audit.md) for legacy configuration. Recording is paused.

## Replay without the frontend

```sh
# In a fresh checkout with Node 22.14+
npm --prefix bots/shared ci
node bots/shared/scripts/replay.js p1
# Optional earlier testnet rehearsal.
node bots/shared/scripts/replay.js rehearsal
```

[P1 settlement receipts and transactions](docs/valantyr/12-validation/p1.md) are on `CARA5PS75JBCNKQREP752JZ74X6KNELGCXJMSDT5PJ2YJMGB7K6NTMOT`. The optional rehearsal replays the original instance `CBHZH7E4B57MMKJ7ENQZFXWWQCLNRCHDOHDHSDL4NQHRBFGCBAH2UAL7`. Offline replay checks archived data. Use `--live` while the RPC and oracle retain their history. The deployment uses real testnet signatures under a single operator's control. Mainnet remains on the legacy ABI.

---

## Historical Orakel project

The material below documents the pre-existing Orakel implementation and its earlier submission. Its test counts, missing screenshot placeholders, older addresses, deployment advice and incomplete transaction table describe that earlier release. Use the links above for Valantyr and its separate rehearsal.

<div align="center">

# Orakel

### Turn belief into a price.

**On-chain prediction markets on Stellar/Soroban — with a resolution layer you don't have to trust one account to run.**

[![CI](https://github.com/aditya-17-eth/Orakel/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/aditya-17-eth/Orakel/actions/workflows/ci.yml)
[![Network](https://img.shields.io/badge/network-Stellar%20Testnet%20%2B%20Mainnet-7b74ff)](https://stellar.expert/explorer/public/contract/CDWO75XQFF5DDPBDZKYYN2INFRX3PY4N6XW45WGASE3MVLGZOQXJ5EHF)
[![Contract](https://img.shields.io/badge/contract-Soroban-black)](contracts/orakel-contracts/contracts/prediction-market)
[![Tests](https://img.shields.io/badge/tests-53%20passing-3fb950)](#21-test-results--testing-documentation)
![Status](https://img.shields.io/badge/status-testnet%20live%20·%20mainnet%20deployed-e8b84b)

**[Live app](https://orakel-one.vercel.app/) · [Demo video](https://drive.google.com/file/d/1_dNSuaSFdRzRp9vqipunaRKh39AmaYEP/view?usp=sharing) · [Whitepaper](frontend/content/whitepaper.md) · [Valantyr settlement](docs/valantyr/05-architecture/settlement-spec.md) · [Valantyr threat model](docs/valantyr/09-privacy-security/threat-model.md)**

</div>

---

## Submission index

Every required artifact, and exactly where it lives. Rows marked 🔲 are placeholders waiting on data that does not exist yet — each one says what to paste and where.

| # | Required | Status | Where |
| --: | --- | :---: | --- |
| 1 | Project overview / complete documentation | ✅ | [§1](#1-project-overview) |
| 2 | Technical architecture | ✅ | [§2](#2-technical-architecture) |
| 3 | Smart contract details | ✅ | [§3](#3-smart-contract-details) |
| 4 | Smart contract deployment addresses | ✅ | [§4](#4-smart-contract-deployment-addresses) |
| 5 | Transaction hash / contract interaction proof | ⚠️ | [§5](#5-transaction-hashes--contract-interaction-proof) |
| 6 | Setup and installation instructions | ✅ | [§6](#6-setup-and-installation) |
| 7 | Production deployment instructions | ✅ | [§7](#7-production-deployment) |
| 8 | Live application / demo link | ✅ | [§8](#8-live-application) |
| 9 | User guide | ✅ | [§9](#9-user-guide) |
| 10 | Technical documentation | ✅ | [§10](#10-technical-documentation) |
| 11 | User onboarding process | ✅ | [§11](#11-user-onboarding-process) |
| 12 | Google Form link | 🔲 | [§12](#12-user-feedback-form) |
| 13 | Exported feedback spreadsheet | 🔲 | [§13](#13-exported-feedback-spreadsheet) |
| 14 | User feedback analysis / summary | 🔲 | [§14](#14-user-feedback-analysis) |
| 15 | Feedback-driven product improvements | 🔲 | [§15](#15-feedback-driven-improvements) |
| 16 | Git commit links proving improvements | 🔲 | [§16](#16-commit-proof-of-improvements) |
| 17 | Future improvements / evolution plan | ✅ | [§17](#17-future-improvements--evolution-plan) |
| 18 | Analytics and monitoring setup | ⚠️ | [§18](#18-analytics-and-monitoring) |
| 19 | Security audit / security review proof | ✅ | [§19](#19-security-review) |
| 20 | Advanced feature documentation | ✅ | [§20](#20-advanced-features) |
| 21 | Test results / testing documentation | ✅ | [§21](#21-test-results--testing-documentation) |
| 22 | Demo video link | ✅ | [§22](#22-demo-video) |
| 23 | Pitch deck / PPT link | 🔲 | [§23](#23-pitch-deck) |
| 24 | Proof of 50+ testnet users | 🔲 | [§24](#24-testnet-user-proof-50) |
| 25 | Proof of 20+ verified mainnet users | 🔲 | [§25](#25-mainnet-user-proof-20-verified) |
| 26 | Transaction activity proof / screenshots | 🔲 | [§26](#26-transaction-activity-proof) |
| 27 | Twitter / X launch post | 🔲 | [§27](#27-launch-post-on-x) |
| 28 | Ecosystem contribution link | 🔲 | [§28](#28-ecosystem-contribution) |
| 29 | Mainnet deployment information | ✅ | [§29](#29-mainnet-deployment-information) |
| 30 | CI/CD pipeline green badge | ✅ | [§30](#30-cicd-pipeline) |

✅ complete · ⚠️ partially complete, gap stated in the section · 🔲 placeholder, awaiting data

---

## 1. Project overview

A prediction market turns belief into a price. The pricing part is well understood — an automated market maker does it without an order book. The fragile part is the **last mile: someone has to say what actually happened.**

In most designs that someone is a single account, reporting once, unchallenged. If it's wrong — by mistake or on purpose — the market pays out on a falsehood and everyone finds out too late. The AMM can't save you there; it settles whatever outcome it's handed.

**Orakel's contribution is the resolution layer, not the AMM.**

### How it works

A market moves in one direction only:

```
Open  →  (trading locks by time)  →  Proposed  →  [Disputed]  →  Resolved
```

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

- **Propose** — after the resolve time, anyone posts an outcome and a **bond**.
- **Dispute** — during a fixed window, anyone can challenge it by matching the bond.
- **Settle** — undisputed proposals `finalize` and return the bond; disputed ones go to a **2-of-3 arbiter** (native Stellar multisig). The losing side **forfeits its bond**.

Prices come from a Gnosis-style constant-product YES/NO pool, settled in USDC, with per-market position caps and a hard lock time. Read the full mechanism in the **[Whitepaper](frontend/content/whitepaper.md)** or on the in-app `/whitepaper` page.

### The proof — it caught a lie on testnet

We told the reporting bot to lie (`LIE_MODE`). On **market 2**, the keeper proposed the wrong outcome; an independent watcher, re-deriving the result from the same oracle reading, disputed it inside the window; the finalizer correctly skipped the disputed market; and the 2-of-3 arbiters overturned it — the keeper forfeited its bond.

The run is recorded in [`docs/adversarial-run.json`](docs/adversarial-run.json) and renders on the landing page and Whitepaper §4. **See [§5](#5-transaction-hashes--contract-interaction-proof) — the transaction hashes in that file are still `TODO` and must be backfilled.**

### Feature list

- 🎯 **Binary markets** on any objectively verifiable event (crypto price, forex, sports), USDC-settled
- 📈 **Constant-product AMM** — buy/sell YES/NO with live pricing and slippage protection
- 💧 **Liquidity provision** — add/remove liquidity per market, earn the LP fee
- 🏆 **Claim winnings** — one-click settlement of winning positions and LP payouts
- ⚖️ **Optimistic bonded resolution** — propose → dispute → 2-of-3 arbiter override
- 🤖 **Keeper / watcher / finalizer bots** re-deriving outcomes from byte-identical oracle reads
- 🔮 **Reflector oracle** (crypto + FX feeds) for tamper-evident historical prices
- 👤 **Wallet-signed user profiles**, 🥇 **leaderboard**, 📊 **portfolio & P&L**
- 🛠️ **Admin market creation** (2-of-3 multisig)
- 🔀 **One-variable network switch** — the whole stack moves between testnet and mainnet from a single env var

### Screenshots

The original Orakel screenshots were never added to this checkout. See the [Valantyr review](docs/valantyr/13-submission/review.html) for the two P1 settlement paths.

---

## 2. Technical architecture

The P1 source and verification records remain frozen. The separate
`prediction-market-hardened` and `leverage-pool` crates are for development.
See [release hardening](HARDENING.md) and the [isolated pool testnet record](docs/testnet-leverage-deployment.json).

| Component | What it does | Status |
| --- | --- | --- |
| **Contract** (`contracts/…/prediction-market`) | The only trusted component. Holds funds, enforces the state machine + invariants. | ✅ Built (frozen) |
| **Leverage pool** (`contracts/…/leverage-pool`) | Isolated LP pool, collateral, custodied leverage, liquidation, and settlement. | ✅ Built; separate testnet deployment |
| **Liquidator** (`bots/liquidator`) | Scans the pool's active-position index and permissionlessly closes positions whose executable exit value breaches maintenance margin. | ✅ Built; starts after pool deployment |
| **Keeper** (`bots/keeper`) | Reads the oracle after resolve time, pins evidence to IPFS, posts the bonded proposal. | ✅ Built |
| **Watcher** (`bots/watcher`) | Independent key; re-derives the outcome and disputes any proposal it disagrees with. | ✅ Built |
| **Finalizer** (`bots/finalizer`) | Permissionlessly finalizes cleanly-undisputed markets. | ✅ Built |
| **Reflector** | External oracle sampled at `resolve_time` floored to a 5-min grid (crypto + FX). | 🔗 Integrated |
| **Indexer** (`bots/shared`) | Streams contract events into Supabase for the app. | ✅ Built |
| **Web app** (`frontend`) | Next.js trading UI, portfolio, leaderboard, profiles, whitepaper. | ✅ Built |

Why keeper and watcher agree when the truth is the same: **both sample the same Reflector reading at the same floored timestamp and compare with exact integer math**, so honest agreement never produces a false dispute — only genuine disagreement does.

### Data flow

```mermaid
flowchart LR
  subgraph Client
    W[Browser + Freighter<br/>Stellar Wallets Kit]
  end
  subgraph Web[Next.js on Vercel]
    P[Pages]
    R[Route handlers<br/>service-role key]
  end
  subgraph Chain[Stellar / Soroban]
    C[Prediction-market contract]
    U[USDC SAC]
    O[Reflector oracle]
  end
  subgraph Off[Node.js bots]
    K[Keeper] --> C
    V[Watcher] --> C
    F[Finalizer] --> C
    I[Indexer]
  end
  DB[(Supabase Postgres)]
  IPFS[(IPFS / Pinata)]

  W -->|signed tx| C
  W -->|live reads: price, position| C
  P --> R --> DB
  C -->|events| I --> DB
  O --> K
  O --> V
  K --> IPFS
  C <--> U
```

**Trust boundary:** the contract is the only component that must be trusted. Bots and the indexer are conveniences, not custodians — if every off-chain process dies at once, user funds remain safe and withdrawable via `claim` / `claim_lp`, which `pause` can never block (invariant I6).

**Read/write split in the web app:** anything live (current price, your position) is read directly from the contract by free simulation; anything historical or listable (trades, timeline, activity, leaderboard) is read from Supabase through Next.js route handlers, because `contract_events` is RLS-locked to the service role and testnet RPC retains only ~7 days of events.

### Repository layout

```
Orakel/
├─ .github/workflows/ci.yml          # CI: contract tests, bot tests, web build
├─ contracts/orakel-contracts/       # Soroban prediction-market contract (Rust, no_std)
├─ bots/
│  ├─ keeper/                        # AI Result Agent — proposes outcomes + bond
│  ├─ watcher/                       # independent disputer (H-3 mitigation)
│  ├─ finalizer/                     # finalizes undisputed markets
│  ├─ liquidator/                    # permissionless leverage maintenance
│  └─ shared/                        # Stellar plumbing, event indexer, scripts, tests
├─ frontend/                         # Next.js web app
│  ├─ content/whitepaper.md          # the whitepaper (rendered at /whitepaper)
│  └─ supabase/profiles.sql          # profiles table migration
├─ supabase/migrations/              # indexer schema, activity index, leaderboard + faucet
├─ docs/                             # architecture, diagrams, security review, criteria docs
├─ mainnet.json                      # authoritative mainnet deploy record
└─ scripts/                          # admin-tx.sh · arbiter-tx.sh (multisig helpers)
```

### Tech stack

**Contract:** Rust · `soroban-sdk` 21.7.7 · Soroban (`no_std`)
**Bots:** Node.js ≥ 20 · `@stellar/stellar-sdk` · Reflector · Supabase · IPFS (Pinata) · Telegram
**Web:** Next.js 16 · React 19 · TypeScript · Tailwind v4 · Stellar Wallets Kit · Recharts · Framer Motion

Full prose walkthrough: `docs/ORAKEL_ARCHITECTURE.md` (local only). Diagram companion: `docs/ARCHITECTURE_DIAGRAM.md` (local only).

---

## 3. Smart contract details

**Source:** [`contracts/orakel-contracts/contracts/prediction-market/src/lib.rs`](contracts/orakel-contracts/contracts/prediction-market/src/lib.rs)
**SDK:** `soroban-sdk` 21.7.7 · edition 2021 · `crate-type = ["cdylib", "rlib"]`
**Release profile:** `opt-level = "z"`, `lto = true`, `panic = "abort"`, **`overflow-checks = true`** — arithmetic overflow traps, never wraps.

### Design

Binary (YES/NO) markets settled in a SEP-41 collateral token (USDC SAC). Gnosis-style constant-product market maker for pricing. Optimistic resolution: bonded proposal → dispute window → permissionless finalize, with a 2-of-3 multisig Stellar account as arbiter. Outcomes: **Yes / No / Void** (Void pays 0.5 per share to both sides).

### Entrypoints

**Admin:** `initialize(admin, arbiter, token, protocol_fee_bps, lp_fee_bps, min_bond)` · `create_market(…)` · `set_paused` · `set_arbiter` · `set_fees` · `withdraw_protocol_fees`

**Trading:** `buy(market_id, from, side, amount, min_shares_out)` · `sell(market_id, from, side, shares, min_amount_out)` · `add_liquidity(market_id, from, amount)` · `remove_liquidity(market_id, from, lp_amount)`

**Resolution:** `propose(market_id, proposer, outcome)` · `dispute(market_id, disputer)` · `finalize(market_id)` · `arbiter_resolve(market_id, outcome)`

**Settlement:** `claim(market_id, user)` · `claim_lp(market_id, user)`

**Free reads** (used by the frontend and indexer, no transaction): `get_market` · `get_user_position` · `get_user_lp` · `yes_price_bps` · `market_count`

**Events** consumed by the indexer: `mkt_new, buy, sell, liq_add, liq_rem, propose, dispute, final, arb_res, claim, claim_lp, paused, arbiter, feeswd`.

### Market parameters

| Parameter | Meaning |
| --- | --- |
| `criteria_ref` | IPFS CID of the resolution-criteria document, committed on-chain **before** trading opens |
| `lock_time` | Trading stops here. Enforced against ledger time, independent of any flag (I5) |
| `resolve_time` | Proposals allowed after this |
| `dispute_window` | Seconds a proposal can be challenged (7200 in production; 900 for the demo market) |
| `position_cap` | Max cumulative buy spend per address (sells do not free the cap) |
| `bond` | Posted by the proposer and matched by a disputer. House rule: `bond ≥ initial_liquidity` |
| `initial_liquidity` | Admin-seeded USDC that mints the first YES/NO reserves |

**Decimals:** USDC on Stellar uses 7 decimals. `10000000000` = 1,000 USDC. `min_bond` on mainnet is `500000000` = 50 USDC.

### Invariants — enforced by construction, verified in tests

| # | Invariant |
|---|---|
| I1 | `token_balance(contract) ≥ collateral_locked + escrowed_bonds + protocol_fees` |
| I2 | Every share pair (1 YES + 1 NO) is backed by exactly 1 unit of collateral |
| I3 | `yes_reserve × no_reserve` never decreases on a trade (all rounding favors the pool) |
| I4 | The state machine cannot be skipped; claims only when `Resolved` |
| I5 | Trading reverts at/after `lock_time` based on ledger time, independent of any flag |
| I6 | `pause` blocks new risk only — `finalize`, `arbiter_resolve`, `claim`, `claim_lp` can never be blocked by the admin |

Contract-level README: [`contracts/orakel-contracts/README.md`](contracts/orakel-contracts/README.md).

---

## 4. Smart contract deployment addresses

Orakel runs on either network from one switch — `NETWORK` in `.env` for the bots, `NEXT_PUBLIC_STELLAR_NETWORK` for the web app. Addresses, RPC hosts and explorer links all follow from it ([`bots/shared/networks.js`](bots/shared/networks.js) and [`frontend/src/lib/networks.ts`](frontend/src/lib/networks.ts)).

### Stellar Mainnet (public)

| Contract | Address |
| --- | --- |
| Prediction market | [`CDWO75XQFF5DDPBDZKYYN2INFRX3PY4N6XW45WGASE3MVLGZOQXJ5EHF`](https://stellar.expert/explorer/public/contract/CDWO75XQFF5DDPBDZKYYN2INFRX3PY4N6XW45WGASE3MVLGZOQXJ5EHF) |
| USDC (SAC) | [`CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75`](https://stellar.expert/explorer/public/contract/CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75) |
| Reflector oracle (crypto) | [`CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN`](https://stellar.expert/explorer/public/contract/CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN) |
| Reflector oracle (FX) | *not verified yet — forex markets are skipped on mainnet* |
| Admin / arbiter | [`GC47JBR3Q6W4TSVGCQD5N65IEHGRSHNJEDRAYHAIJFZEXRSNPW522C4J`](https://stellar.expert/explorer/public/account/GC47JBR3Q6W4TSVGCQD5N65IEHGRSHNJEDRAYHAIJFZEXRSNPW522C4J) |
| Deployer | [`GD7FWI6ZSREFYUUVRAN7WNAGBHAG4V3PI37KI2X644XJSABODNNSOFJC`](https://stellar.expert/explorer/public/account/GD7FWI6ZSREFYUUVRAN7WNAGBHAG4V3PI37KI2X644XJSABODNNSOFJC) |

### Stellar Testnet — the live demo and the default for local development

| Contract | Address |
| --- | --- |
| Prediction market | [`CCSSW2PLSWIF67GPHUUK64LBSPAPVL3PZH2OEZWCCQIGUUN475ZH55UY`](https://stellar.expert/explorer/testnet/contract/CCSSW2PLSWIF67GPHUUK64LBSPAPVL3PZH2OEZWCCQIGUUN475ZH55UY) |
| Test USDC (SAC) | [`CDI5NQEKCZ67GAL57E3CUFQ3P6WCB3O4Q4DQIJDLP3UCLEJLFCYGXKKX`](https://stellar.expert/explorer/testnet/contract/CDI5NQEKCZ67GAL57E3CUFQ3P6WCB3O4Q4DQIJDLP3UCLEJLFCYGXKKX) |
| Reflector oracle (crypto) | [`CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63`](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) |
| Reflector oracle (FX) | [`CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W`](https://stellar.expert/explorer/testnet/contract/CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W) |

Indexer start ledger (testnet deploy): `3546205`.

> **Note on mainnet:** the contract is live and initialized but has **no markets yet** (`market_count = 0`), and `min_bond` is fixed at 50 USDC by `initialize` (there is no setter), so each proposal bond is 50 real USDC. Trading on mainnet uses real funds.

---

## 5. Transaction hashes / contract interaction proof

### Mainnet deployment transactions — verified

Full record with wasm hashes and toolchain: [`mainnet.json`](mainnet.json).

| Step | Transaction | Fee (XLM) |
| --- | --- | --: |
| Upload wasm | [`26f6a239767ff0454bcaa3b0b998d2f33f8b82e694899cd96b48e9685e95a1f9`](https://stellar.expert/explorer/public/tx/26f6a239767ff0454bcaa3b0b998d2f33f8b82e694899cd96b48e9685e95a1f9) | 29.0116466 |
| Deploy contract | [`ba78255eaea0f3bdf422cf757de11de029aee60c73b06aca5bb4987aefc95ac6`](https://stellar.expert/explorer/public/tx/ba78255eaea0f3bdf422cf757de11de029aee60c73b06aca5bb4987aefc95ac6) | 0.0183204 |
| `initialize` | [`adea5eebeca22bdeb98e2ff432eb2b051db80f8cf12e5d9bbbd250fd4f7e636c`](https://stellar.expert/explorer/public/tx/adea5eebeca22bdeb98e2ff432eb2b051db80f8cf12e5d9bbbd250fd4f7e636c) | 0.0800883 |

**Reproducible build:** raw wasm `sha256 = 8d7b6bb0…78cd9` (30,255 bytes); optimized wasm `sha256 = 6ce35873…9c6b66` (26,183 bytes, −13.46%). The optimized hash matches `wasm_hash_onchain`. A `cargo clean -p` + rebuild reproduced a byte-identical raw wasm.

**Post-init read-back:** `Admin`, `Arbiter`, `Token` as configured · `Paused = false` · `ProtocolFeeBps = 100` · `LpFeeBps = 100` · `MinBond = 500000000` · `MarketCount = 0`.

**Oracle verification (mainnet, 2026-07-25):** Reflector crypto oracle returns `decimals = 14`, `resolution = 300`, BTC `lastprice` raw `6407581196670239801` ≈ $64,075.81 — matching testnet scaling exactly, so `reflector.js` / `parse.js` needed no change. Verdict: **PASS**.

### Testnet interaction proof — the adversarial run

> 🔲 **PENDING — this is the highest-value missing artifact.**
> [`docs/adversarial-run.json`](docs/adversarial-run.json) is the single source that feeds both the landing page and Whitepaper §4, and every hash in it is still `TODO`:
>
> ```json
> { "marketId": 2,
>   "propose":  { "txHash": "TODO", "closedAt": "TODO", "outcome": "NO",  "actor": "keeper (LIE_MODE)" },
>   "dispute":  { "txHash": "TODO", "closedAt": "TODO", "outcome": "YES", "actor": "watcher" },
>   "resolve":  { "txHash": "TODO", "closedAt": "TODO", "outcome": "YES", "actor": "2-of-3 arbiters" },
>   "disputeDelaySeconds": "TODO", "keeperBondForfeited": "TODO", "watcherPayout": "TODO" }
> ```
>
> **To fill it:** pull the three transaction hashes for market 2 from [stellar.expert](https://stellar.expert/explorer/testnet/contract/CCSSW2PLSWIF67GPHUUK64LBSPAPVL3PZH2OEZWCCQIGUUN475ZH55UY) (or the keeper/watcher logs in `bots/*.out.log`), replace each `TODO`, and the timeline renders automatically everywhere. No code change needed.

### Live contract activity

Browse all testnet interactions — market creation, buys, sells, proposals, disputes, claims — on the explorer:
**[stellar.expert → Orakel testnet contract](https://stellar.expert/explorer/testnet/contract/CCSSW2PLSWIF67GPHUUK64LBSPAPVL3PZH2OEZWCCQIGUUN475ZH55UY)**

---

## 6. Setup and installation

### Prerequisites

- [Rust](https://rustup.rs/) 1.90+ with the `wasm32v1-none` target, and the [`stellar` CLI](https://developers.stellar.org/docs/tools/cli/stellar-cli) 23.x — for the contract
- **Node.js ≥ 20** — frontend and bots
- A Stellar wallet ([Freighter](https://freighter.app/) recommended) on the network you select — Testnet by default

### 1. Clone

```bash
git clone https://github.com/aditya-17-eth/Orakel.git
cd Orakel
```

### 2. Contract

```bash
cd contracts/orakel-contracts/contracts/prediction-market
cargo test                 # 14 unit tests
stellar contract build     # produces the wasm
```

### 3. Web app

```bash
cd frontend
npm install
cp .env.example .env.local   # pick NEXT_PUBLIC_STELLAR_NETWORK (see Configuration)
npm run dev                  # http://localhost:3000
```

The app runs without Supabase — indexed views (charts, timeline, activity) simply show empty states.

### 4. Bots (optional — for live resolution)

```bash
cp .env.example .env         # at the repo root; pick NETWORK, fill in the keys

cd bots/shared    && npm install
cd ../keeper      && npm start          # proposes outcomes
cd ../watcher     && npm start          # disputes wrong proposals
cd ../finalizer   && npm start          # finalizes undisputed markets
cd ../shared      && npm run indexer    # streams events → Supabase
```

> The legacy inversion switch is now restricted. Use the [dedicated v1 rehearsal](docs/valantyr/12-validation/) for an adversarial test.

### 5. Database (optional — required for indexed views)

Apply the migrations in [`supabase/migrations/`](supabase/migrations/) to a Supabase project, in order:

```
001_contract_events.sql        # event store, RLS-locked to service_role
002_activity_topics_index.sql  # index for portfolio/activity queries
003_leaderboard_faucet.sql     # leaderboard view + faucet rate-limit slots
```

Plus [`frontend/supabase/profiles.sql`](frontend/supabase/profiles.sql) for wallet-signed profiles. See [`SUPABASE_SETUP.md`](SUPABASE_SETUP.md).

### Configuration

Copy [`.env.example`](.env.example) → `.env` (bots) and [`frontend/.env.example`](frontend/.env.example) → `frontend/.env.local` (web app).

**Choosing a network is one variable.** RPC hosts, network passphrase, contract id, USDC SAC, Reflector oracles, explorer links and the indexer start ledger all come from the matching preset — you never set them by hand:

| Variable | Purpose |
| --- | --- |
| `NETWORK` | `testnet` \| `mainnet` — selects the bot preset (`bots/shared/networks.js`) |
| `NEXT_PUBLIC_STELLAR_NETWORK` | The same switch for the web app (`frontend/src/lib/networks.ts`) |

Then fill in what the presets can't know — secrets and your own services:

| Variable | Purpose |
| --- | --- |
| `KEEPER_SECRET` / `FINALIZER_SECRET` / `WATCHER_SECRET` | Bot signing keys |
| `ADMIN_SECRET` (+ `ADMIN_COSIGNER_SECRET` if the admin is a multisig) | Creating markets |
| `PINATA_JWT` | Pinning criteria + evidence bundles to IPFS |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Server-side indexer / profile / leaderboard reads |
| `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` | Bot alerts (optional; falls back to console) |
| `WATCHER_DIVERGENCE_BPS` | Alert threshold when Reflector and CoinGecko disagree (default 300 = 3%) |
| `NEXT_PUBLIC_ADMIN_ADDRESS` | Reveals the in-app admin link for the admin wallet |

Every preset value can still be overridden individually (`RPC_URL`, `CONTRACT_ID`, `SUBMIT_RPC_URL`, …) — see the commented block in `.env.example`.

### Verify your setup

```bash
cd bots/shared
npm run smoke      # end-to-end reachability check against the configured network
npm run status     # current market states, balances, bot readiness
```

---

### Isolated leverage configuration

Copy `frontend/.env.example` to `frontend/.env.local` and set
`NEXT_PUBLIC_LEVERAGE_CONTRACT_ID` only for a matching market and pool.
Set `LEVERAGE_CONTRACT_ID` and `LIQUIDATOR_SECRET` in the root `.env` for
the liquidator. Install its dependencies with `npm ci --prefix bots/liquidator`
and start with `npm start --prefix bots/liquidator`.

| Contract | Address |
| --- | --- |
| Prediction market | [`CCSSW2PL…H55UY`](https://stellar.expert/explorer/testnet/contract/CCSSW2PLSWIF67GPHUUK64LBSPAPVL3PZH2OEZWCCQIGUUN475ZH55UY) |
| Leverage factory | [`CB7ZMQOD…LE53V`](https://stellar.expert/explorer/testnet/contract/CB7ZMQOD2PZOXYHRBIDGJPXC6RD3M7ORRHSBZTLRK3G4CMBZOD5LE53V) |
| Leverage pool | [`CC4OTGPF…DCCB`](https://stellar.expert/explorer/testnet/contract/CC4OTGPFX3Q4LWNU55RIJWNAGWNN67A3TATVRVWZP3KVBNHITTNJDCCB) |
| Test USDC (SAC) | [`CDI5NQEK…GXKKX`](https://stellar.expert/explorer/testnet/contract/CDI5NQEKCZ67GAL57E3CUFQ3P6WCB3O4Q4DQIJDLP3UCLEJLFCYGXKKX) |
| Reflector oracle | [`CCYOZJCO…RN63`](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) |

## 7. Production deployment

### Web app — Vercel

The live app is deployed on Vercel from `master`.

1. Import the repo; set **Root Directory** to `frontend/`.
2. Environment variables (Production):

   | Variable | Value |
   | --- | --- |
   | `NEXT_PUBLIC_STELLAR_NETWORK` | `testnet` or `mainnet` |
   | `SUPABASE_URL` | your Supabase project URL |
   | `SUPABASE_SERVICE_ROLE_KEY` | service-role key — **server-only, never `NEXT_PUBLIC_`** |
   | `NEXT_PUBLIC_ADMIN_ADDRESS` | admin `G…` address (cosmetic; the on-chain `require_admin()` is the real gate) |

3. Build command `npm run build`, output handled by the Next.js adapter. Deploy.

> `contract_events` is RLS-locked to `service_role`, so all indexed reads flow through Next.js route handlers in [`frontend/src/app/api/`](frontend/src/app/api/). The service key never reaches the browser.

### Bots + indexer — always-on host

The bots need a long-lived process (not serverless cron — the watcher needs low-latency polling). A `$5` VPS, Railway, or Fly.io all work. A Dockerfile ships at [`bots/shared/Dockerfile`](bots/shared/Dockerfile) and [`docker-compose.yml`](docker-compose.yml) at the root; see [`DEPLOY_INDEXER.md`](DEPLOY_INDEXER.md).

```bash
docker compose up -d          # indexer
# or, per-bot, under systemd / pm2:
node bots/keeper/index.js
node bots/watcher/index.js
node bots/finalizer/index.js
```

Funding requirements per bot:

| Bot | Needs |
| --- | --- |
| Keeper | XLM for fees **+ USDC ≥ bond × concurrently-resolving markets** |
| Watcher | XLM for fees **+ USDC ≥ bond** (each dispute matches the proposer's bond) |
| Finalizer | XLM only (`finalize` is permissionless and bond-free) |
| Indexer | Nothing — read-only |

### Contract — mainnet deploy

The exact sequence that produced the live mainnet contract is recorded in [`mainnet.json`](mainnet.json) and reproduced in [§29](#29-mainnet-deployment-information).

### Pre-mainnet checklist

- [x] Contract deployed and initialized on mainnet
- [x] Reproducible wasm hash recorded and matched on-chain
- [x] Reflector oracle scaling verified against mainnet
- [ ] Admin account converted to a multisig (currently a single key on mainnet — finding **H-2**)
- [ ] Independent arbiters, not the deploying team (finding **H-1**)
- [ ] Timelock on `set_arbiter` / `set_fees` (finding **M-2**)
- [ ] Third-party audit
- [ ] Mainnet FX oracle verified (`node bots/shared/scripts/fx-check.js`) before enabling forex markets

---

## 8. Live application

**🌐 <https://orakel-one.vercel.app/>**

Pointed at **Stellar Testnet** — no real funds at risk. Connect Freighter, get free testnet XLM from Friendbot, and trade.

Routes: `/` landing · `/markets` · `/market/[id]` · `/portfolio` · `/leaderboard` · `/profile/[address]` · `/whitepaper` · `/leverage` (preview) · `/admin`.

---

## 9. User guide

### Trading

1. **Connect** — click *Connect wallet* in the navbar. Stellar Wallets Kit offers Freighter, xBull and others. Confirm the network matches (Testnet by default).
2. **Pick a market** — `/markets` lists everything open. Each card shows the live YES price in basis points (5,000 bps = 50¢ = "the market thinks it's a coin flip").
3. **Read the criteria first** — every market's detail page links its `criteria_ref` IPFS document. It names the exact data source, defines what YES means, and states the Void rule. **This is the contract's source of truth, not the question text.**
4. **Buy** — choose YES or NO, enter a USDC amount. The panel simulates the trade against the RPC (free, exact) and shows the shares you'd receive; the transaction is submitted with `min_shares_out = quote × 0.985`, a 1.5% slippage guard. Sign in your wallet.
5. **Sell any time before `lock_time`** — the mirror of buy, guarded by `min_amount_out`.
6. **Trading locks at `lock_time`** — the contract refuses every trade at or after that ledger time. No exceptions, no override.

### Providing liquidity

On any open market, *Add liquidity* deposits USDC into the CPMM and mints you LP shares that accrue the LP fee (100 bps by default). *Remove liquidity* burns them back. After resolution, `claim_lp` returns your share plus accrued fees.

### Claiming

Once a market is `Resolved`, the *Claim* panel pays **1 USDC per winning share** — or **0.50 per share on both sides** if the outcome is Void. LP claims are separate. Both are exempt from `pause`: the admin can freeze new risk but can never trap your funds.

> **Old positions:** Soroban storage entries have a TTL. Positions are extended 60 days on every touch, but a months-untouched position can be archived. Funds are never lost — the claim needs a `RestoreFootprint` first (finding M-6).

### Reading a resolution

The market page's **resolution timeline** shows each step with its transaction: who proposed what and with how much bond, whether anyone disputed, and how it settled. The proposer's evidence bundle (raw API response + parse + timestamp) is pinned to IPFS and linked, so you can check the reasoning yourself.

### Portfolio, leaderboard, profile

- **`/portfolio`** — open positions, realized/unrealized P&L, LP positions, full activity feed.
- **`/leaderboard`** — realized P&L per address across resolved markets.
- **`/profile/[address]`** — a wallet-signed display name and avatar. Setting one costs no gas: you sign a message, the route handler verifies the signature against the address.

### Interpreting a price

The YES price is the market's probability estimate. `yes_price_bps = 7200` means 72%. It moves as people trade, and the CPMM guarantees `yes_reserve × no_reserve` never decreases — every trade's rounding favors the pool, so the pool is never drained by round-tripping.

---

## 10. Technical documentation

| Document | What it covers |
| --- | --- |
| [`frontend/content/whitepaper.md`](frontend/content/whitepaper.md) | The mechanism in full — AMM math, bond economics, resolution game theory, the adversarial run (§4). Rendered in-app at `/whitepaper`. |
| `docs/ORAKEL_ARCHITECTURE.md` (local only) | Full system architecture in prose. §2 ("the life of one market") is the fastest way to understand the whole system. |
| `docs/ARCHITECTURE_DIAGRAM.md` (local only) | Mermaid companion — system topology, sequence diagrams, state machine. |
| `docs/SECURITY_REVIEW.md` (local only) | Internal threat model: invariants I1–I6, findings H-1…H-3, M-1…M-6, accepted risks. |
| `docs/criteria-template.md` (local only) | The template every market's resolution-criteria document is written from. |
| [`docs/criteria/`](docs/criteria/) | Live criteria documents for each deployed market (BTC, XLM, EUR/USD, GBP/USD). |
| [`contracts/orakel-contracts/README.md`](contracts/orakel-contracts/README.md) | Contract build, deploy and arbiter-multisig setup. |
| [`mainnet.json`](mainnet.json) | Authoritative mainnet deploy record — tx hashes, wasm hashes, toolchain, post-init read-back. |
| [`SUPABASE_SETUP.md`](SUPABASE_SETUP.md) · [`DEPLOY_INDEXER.md`](DEPLOY_INDEXER.md) | Database schema and indexer deployment. |
| [`BACKEND_HANDOFF.md`](BACKEND_HANDOFF.md) | Backend interface contract between the bots, indexer and web app. |
| `docs/ORAKEL_SPRINT_PLAN.md` (local only) | Build plan and delivery history. |

---

## 11. User onboarding process

A new user is trading in **under three minutes**, with no signup, no email and no custody.

```mermaid
flowchart LR
  A[Land on orakel-one.vercel.app] --> B[Install Freighter]
  B --> C[Connect wallet<br/>Stellar Wallets Kit]
  C --> D[Fund with testnet XLM<br/>Friendbot]
  D --> E[Receive test USDC]
  E --> F[Open a market<br/>read criteria doc]
  F --> G[Buy YES or NO]
  G --> H[Optional: set a profile<br/>signed message, no gas]
```

| Step | What the user does | What backs it |
| --: | --- | --- |
| 1 | Opens the [live app](https://orakel-one.vercel.app/) | Landing page explains the resolution model before asking for anything |
| 2 | Installs [Freighter](https://freighter.app/) (or any Stellar Wallets Kit wallet) | No account, no email, no KYC |
| 3 | Clicks *Connect wallet* | `WalletProvider` + Stellar Wallets Kit; the app never sees a key |
| 4 | Gets testnet XLM | [Friendbot](https://friendbot.stellar.org); server-side helper in [`bots/shared/faucet.js`](bots/shared/faucet.js) enforces a 24h per-wallet cooldown via Supabase slots |
| 5 | Gets test USDC | Transfer from the test-USDC SAC — see the note below |
| 6 | Reads the market's criteria document | IPFS CID committed on-chain before trading opened |
| 7 | Buys YES or NO | Simulated first, then signed; 1.5% slippage guard |
| 8 | Optionally sets a display name | Wallet-signed message verified server-side — no gas, no transaction |

> ⚠️ **Gap:** the faucet module (`bots/shared/faucet.js`, with its Supabase cooldown table in `003_leaderboard_faucet.sql`) is **not yet exposed as a frontend API route**, so step 4/5 currently needs a manual hand-off for test USDC. Wiring `POST /api/faucet` to `requestFaucet()` is the smallest fix that makes onboarding fully self-serve — tracked in [§17](#17-future-improvements--evolution-plan).

---

## 12. User feedback form

> 🔲 **PENDING — Google Form not created yet.**
>
> Paste the live link here once it exists:
>
> **📋 Feedback form:** `https://forms.gle/TODO`
>
> Suggested questions, so the responses map cleanly onto §14 and §15:
> 1. Wallet address (optional — used to verify you actually traded)
> 2. Which network did you use? (Testnet / Mainnet)
> 3. How long from landing on the site to your first trade?
> 4. Did you read the market's resolution-criteria document before trading? (Yes / No / Didn't know it existed)
> 5. Rate 1–5: clarity of pricing · trust in resolution · wallet connection · speed
> 6. Where did you get stuck? (free text)
> 7. What one thing would make you use this again? (free text)
> 8. Would you trade on this with real funds? (Yes / No / Not yet — why?)

---

## 13. Exported feedback spreadsheet

> 🔲 **PENDING — depends on [§12](#12-user-feedback-form).**
>
> Once responses are collected, export the Google Form responses to Sheets, then commit a snapshot so the evidence survives link rot:
>
> - **Live sheet:** `https://docs.google.com/spreadsheets/d/TODO`
> - **Committed export:** `docs/feedback/orakel-user-feedback.xlsx` *(file does not exist yet)*
> - **CSV mirror:** `docs/feedback/orakel-user-feedback.csv` *(file does not exist yet)*

---

## 14. User feedback analysis

> 🔲 **PENDING — depends on [§13](#13-exported-feedback-spreadsheet).**
>
> Fill this table in once responses land. Keep it quantitative; the point is to show the loop closed, not that everyone liked it.

| Theme | Reports | Severity | Representative quote | Action |
| --- | --: | --- | --- | --- |
| *e.g. couldn't find test USDC* | – | – | – | – |
| | | | | |

**Headline numbers to fill in:** total responses · % who completed a first trade · median time-to-first-trade · mean rating per dimension · top 3 drop-off points · % who would trade with real funds.

---

## 15. Feedback-driven improvements

> 🔲 **PENDING — depends on [§14](#14-user-feedback-analysis).**
>
> One row per shipped change, each traceable from a complaint to a commit:

| # | What users said | What we changed | Commit | Shipped |
| --: | --- | --- | --- | --- |
| 1 | – | – | – | – |
| 2 | – | – | – | – |
| 3 | – | – | – | – |

---

## 16. Commit proof of improvements

> 🔲 **PENDING — depends on [§15](#15-feedback-driven-improvements).**
>
> Link format: `https://github.com/aditya-17-eth/Orakel/commit/<sha>`
>
> For reference, these are the most recent product-facing commits already in history. They predate any collected feedback, so they are **not** yet evidence of a closed feedback loop — replace or annotate them once §14 exists:

| Commit | Change |
| --- | --- |
| [`2511f21`](https://github.com/aditya-17-eth/Orakel/commit/2511f21) | Forex market creation and validation scripts |
| [`d723916`](https://github.com/aditya-17-eth/Orakel/commit/d723916) | Landing: fill market tape width, unstack signal dial, brand footer links |
| [`1a1b134`](https://github.com/aditya-17-eth/Orakel/commit/1a1b134) | Scroll storytelling + mobile polish |
| [`9fe0825`](https://github.com/aditya-17-eth/Orakel/commit/9fe0825) | Whitepaper, leaderboard, profiles, liquidity, claims |
| [`f0cb459`](https://github.com/aditya-17-eth/Orakel/commit/f0cb459) | Watcher bot — the H-3 mitigation |
| [`85ef7d8`](https://github.com/aditya-17-eth/Orakel/commit/85ef7d8) | `arbiter-tx.sh` for the 2-of-3 arbiter multisig |

---

## 17. Future improvements / evolution plan

### Near term — unblocks the current gaps

| Item | Why |
| --- | --- |
| **Backfill `docs/adversarial-run.json`** | The flagship proof currently renders with `TODO` hashes ([§5](#5-transaction-hashes--contract-interaction-proof)) |
| **Wire `POST /api/faucet`** | Makes onboarding self-serve end to end ([§11](#11-user-onboarding-process)) |
| **Capture screenshots into `docs/assets/`** | Optional historical Orakel gallery |
| **Vercel Web Analytics + Sentry** | No product analytics or error tracking today ([§18](#18-analytics-and-monitoring)) |
| **Admin multisig on mainnet** | Finding H-2 — currently a single key on mainnet |

### Product

- **Leverage / margin** — a contract branch exists (unmerged); surfaced as a preview at `/leverage`
- **Normalized indexer schema** — cheaper portfolio / activity / leaderboard queries than scanning the event store
- **Forex markets on mainnet** — blocked on verifying the mainnet Reflector FX oracle (`fx-check.js`)
- **Market categories beyond price** — sports via football-data.org, weather via Open-Meteo (drivers specified, not built)

### Resolution layer — the part that matters

- **Additional resolver sources** — a second independent price feed to cross-check the oracle, promoting CoinGecko from alert-only to a dispute input
- **Dynamic bonds** — scale the bond with open interest instead of a fixed per-market amount (finding M-1)
- **Proposer rewards** — proposing is currently altruistic; pay it from market fees so honest reporting is self-sustaining
- **Decentralized arbitration** — independent arbiters, on-chain evidence requirements, or escalation to an external oracle court (finding H-1)
- **Timelock on `set_arbiter` / `set_fees`** (finding M-2)
- **Sybil-resistant position caps** — today's per-address cap is a speed bump, not a wall (finding M-4)

### Infrastructure

- Third-party audit before any meaningful mainnet volume
- Fuzz tests (proptest) asserting I1–I3 after random trade sequences
- Storage-archival handling in the claim flow — detect archived entries and submit `RestoreFootprint` transparently (finding M-6)

---

## 18. Analytics and monitoring

### In place today

| Layer | Mechanism |
| --- | --- |
| **Bot alerts** | Telegram via [`bots/shared/telegram.js`](bots/shared/telegram.js) — proposal posted, dispute fired, parse failure, oracle divergence beyond `WATCHER_DIVERGENCE_BPS`. Falls back to console when unconfigured. |
| **Bot heartbeats** | Each bot pings its Telegram channel on a fixed interval; a missing heartbeat is the page. |
| **Oracle cross-check** | The watcher compares Reflector against CoinGecko every cycle and alerts (never disputes) on ≥ 3% divergence — an independent oracle-failure detector. |
| **Operational status** | `npm run status` in `bots/shared` — market states, bot balances, readiness. `npm run smoke` for end-to-end reachability. |
| **Indexer health** | Checkpoint file `.orakel-indexer-checkpoint.<network>.json` records the last processed ledger; the loop retries on RPC retention gaps. |
| **On-chain analytics** | Every trade, proposal, dispute and claim is a public event, indexed into Supabase and queryable — volume, unique traders, resolution latency. |
| **Build/deploy** | GitHub Actions ([§30](#30-cicd-pipeline)) + Vercel deployment logs and per-commit previews. |

### Not yet wired

> 🔲 **PENDING** — there is **no product analytics or error tracking in the web app**. Nothing tracks page views, wallet-connect conversion, or client-side exceptions today.
>
> Recommended, in order:
> 1. `@vercel/analytics` — page views and Web Vitals, one component in `layout.tsx`
> 2. Sentry — client + server error tracking, sourcemaps from the Vercel build
> 3. A funnel dashboard over the indexed events: `visits → wallet connected → first trade → claim`
>
> Paste dashboard links here once they exist.

---

## 19. Security review

**`docs/SECURITY_REVIEW.md` (local only)** — an **internal threat model, not a third-party audit.**

> No self-produced document can honestly be called an audit report. This is stated up front in the document itself, and repeating it here is deliberate: several HIGH findings are **accepted risks for the testnet phase**, with the specific mitigation each one needs before real money.

### Findings summary

| ID | Severity | Finding | Status |
| --- | --- | --- | --- |
| H-1 | HIGH | Arbiter centralization — a malicious 2-of-3 can resolve a disputed market incorrectly | **Accepted (testnet).** Needs independent arbiters before mainnet volume |
| H-2 | HIGH | Admin key compromise chains into total loss (`set_arbiter` has no timelock) | **Accepted.** Admin must be a multisig at deploy time — still single-key on mainnet |
| H-3 | HIGH | A wrong, undisputed proposal finalizes irreversibly | **Mitigated** — the watcher bot ships ([`f0cb459`](https://github.com/aditya-17-eth/Orakel/commit/f0cb459)); production dispute window ≥ 2h |
| M-1 | MEDIUM | Bonds are static, not tied to open interest | Mitigated by house rule `bond ≥ initial_liquidity`; dynamic bonds on the roadmap |
| M-2 | MEDIUM | No timelock on parameter changes | Open. `set_fees` is hard-capped at 5% total, bounding the damage |
| M-3 | MEDIUM | Dispute griefing — anyone can force arbitration for half a bond | Open. Cannot steal funds; delays payouts. Multisig flow rehearsed to < 5 min |
| M-4 | MEDIUM | Position caps are per-address and sybil-trivial | Open, and stated plainly rather than overclaimed |
| M-5 | MEDIUM | Void redistributes value (0.5/share both sides) | Mitigated — mandatory in every `criteria_ref` document |
| M-6 | MEDIUM | Soroban storage archival can make an old position fail to claim | Open. Funds recoverable; needs `RestoreFootprint` handling in the claim flow |

### What the contract guarantees by construction

Invariants I1–I6 ([§3](#3-smart-contract-details)) are enforced in code and exercised by the test suite — fund solvency, complete-set backing, non-decreasing AMM product, a non-skippable state machine, a time-based trade lock, and an exit-safe pause.

> 🔲 **No third-party audit has been performed.** If one is commissioned, link the report here.

---

## 20. Advanced features

### Optimistic bonded resolution with an adversarial watcher

The headline feature. Rather than trusting one reporter, Orakel makes lying **cost money**: the proposer posts a bond, anyone can match it to dispute, and the loser forfeits. The watcher bot runs on a **separate key** and re-derives the outcome independently, so a compromised keeper does not compromise resolution. Proven end-to-end against a deliberately lying keeper ([§1](#1-project-overview)).

### Byte-identical oracle reads

Keeper and watcher both sample Reflector at `resolve_time` **floored to the oracle's 300-second grid**, and compare with exact integer math at 14 decimals. Two honest bots reading the same truth therefore *always* agree — the design produces zero false disputes, so a dispute is unambiguous evidence of real disagreement.

### IPFS-committed resolution criteria

The criteria document — exact data source, what YES means, void semantics — is pinned to IPFS and its CID committed on-chain **in `create_market`, before trading opens**. The question text is marketing; the CID is the contract. Template: `docs/criteria-template.md` (local only); live documents in [`docs/criteria/`](docs/criteria/).

The keeper likewise pins its **evidence bundle** (raw API response, its parse, timestamp) with every proposal, so any observer can audit the reasoning, not just the verdict.

### One-variable network switch

`NETWORK` (bots) / `NEXT_PUBLIC_STELLAR_NETWORK` (web) selects RPC hosts, passphrase, contract id, USDC SAC, both Reflector oracles, explorer paths and the indexer start ledger from a preset. Every value remains individually overridable. Indexed rows are filtered by contract id, so the two networks isolate automatically — no migration, no wipe. Presets: [`bots/shared/networks.js`](bots/shared/networks.js), mirrored in [`frontend/src/lib/networks.ts`](frontend/src/lib/networks.ts).

The mainnet preset also encodes a real operational quirk: the primary mainnet RPC serves reads but returns **HTTP 403 on `sendTransaction`**, so writes are routed through a gateway relay via a separate `submitRpcUrl`.

### Split read/write path with RLS

`contract_events` is RLS-locked to `service_role`. The browser can never read it; every indexed view goes through a Next.js route handler holding the service key server-side. Live data (price, your position) bypasses the database entirely and reads the contract by free simulation.

### Forex markets via the Reflector FX oracle

A second, distinct Reflector contract carries fiat feeds (EUR, GBP, …). Enabled on testnet; deliberately blank on mainnet until verified with `node bots/shared/scripts/fx-check.js` — an unverified oracle address silently disables forex rather than resolving wrongly. Seeding script: [`bots/shared/scripts/seed-forex-markets.js`](bots/shared/scripts/seed-forex-markets.js).

### Wallet-signed profiles, gaslessly

Display names and avatars are set by signing a message, verified server-side against the address. No transaction, no gas, no account system — the wallet *is* the identity.

### Multisig operations tooling

[`scripts/admin-tx.sh`](scripts/admin-tx.sh) and [`scripts/arbiter-tx.sh`](scripts/arbiter-tx.sh) build, collect and submit 2-of-3 signatures for market creation and arbiter resolution using native Stellar multisig — no custom multisig contract, and therefore no extra attack surface.

### Leverage / margin (preview)

A margin engine exists on an unmerged contract branch and is surfaced as a non-trading preview at `/leverage`, explicitly labelled as planned in `docs/ARCHITECTURE_DIAGRAM.md` (local only).

---

## 21. Test results / testing documentation

**53 automated tests, all passing** — last run 2026-08-31 on Node v22.14.0 / rustc 1.90.0.

| Suite | Command | Result |
| --- | --- | :---: |
| Contract unit tests | `cargo test` in `contracts/…/prediction-market` | **14 passed**, 0 failed |
| Shared bot library | `npm test` in `bots/shared` | **35 passed**, 0 failed |
| Watcher | `npm test` in `bots/watcher` | **4 passed**, 0 failed |
| Web lint | `npm run lint` in `frontend` | **0 errors**, 11 warnings |
| **Total** | | **53 passed / 53** |

### Contract tests — what each one proves

| Test | Invariant / behaviour |
| --- | --- |
| `happy_path_buy_propose_finalize_claim` | Full lifecycle: trade → propose → finalize → claim pays out |
| `dispute_overturns_bad_proposal` | A wrong proposal is disputed and the arbiter overturns it; bond forfeited |
| `cannot_trade_after_lock_time` | **I5** — trading reverts on ledger time alone |
| `position_cap_enforced` | Per-address cumulative-buy cap holds |
| `cannot_propose_before_resolve_time` | **I4** — state machine ordering |
| `cannot_finalize_during_window` | Dispute window cannot be short-circuited |
| `cannot_dispute_after_window` | Window is closed-ended |
| `void_pays_half_to_both_sides` | Void semantics (0.5/share) — **M-5** |
| `sell_roundtrip_never_profits_trader` | **I3** — `x·y` never decreases; rounding favors the pool |
| `pause_blocks_trading_but_not_exits` | **I6** — the admin can never trap funds |
| `pause_blocks_buys` | Pause blocks new risk |
| `lp_add_remove_roundtrip` | **I2** — LP accounting round-trips exactly |
| `proposer_cannot_dispute_self` | Self-dispute is rejected |
| `slippage_protection_reverts` | `min_shares_out` / `min_amount_out` guards fire |

### Bot tests

`bots/shared/test/` — 6 files, 35 tests: `scval.test.js` (XDR ↔ JS round-tripping, the fiddliest part of the indexer), `events.test.js` (event decoding), `parse.test.js` (oracle → outcome parsing), `portfolio.test.js` (P&L math), `invoke.test.js` (transaction assembly), `features.test.js` (config/network gating). `bots/watcher/test/coingecko.test.js` — 4 tests on nearest-price selection and symbol mapping. All pure units: no network, no env, no keys — which is why CI runs them without a single secret.

### Manual / integration testing

- **Adversarial run** — the full lie → dispute → arbitrate cycle executed live on testnet against market 2 ([§5](#5-transaction-hashes--contract-interaction-proof))
- **Mainnet post-deploy read-back** — every initialized parameter read back from the live contract and recorded in [`mainnet.json`](mainnet.json)
- **Mainnet oracle verification** — Reflector decimals/resolution/price checked against testnet scaling before any market creation
- **Smoke test** — `npm run smoke` exercises the configured network end to end

### Reproduce

```bash
cd contracts/orakel-contracts/contracts/prediction-market && cargo test
cd bots/shared  && npm ci && npm test
cd bots/watcher && npm test
cd frontend     && npm ci && npm run lint && npm run build
```

Or just read the [CI run](https://github.com/aditya-17-eth/Orakel/actions/workflows/ci.yml) — it does exactly this on every push.

---

## 22. Demo video

**▶️ <https://drive.google.com/file/d/1_dNSuaSFdRzRp9vqipunaRKh39AmaYEP/view?usp=sharing>**

Covers the market lifecycle end to end and the adversarial run — the keeper lying, the watcher disputing, the arbiters overturning.

---

## 23. Pitch deck

> 🔲 **PENDING — no deck committed yet.**
>
> - **Slides:** `https://docs.google.com/presentation/d/TODO`
> - **Committed PDF:** `docs/Orakel-pitch-deck.pdf` *(file does not exist yet)*
>
> The narrative is already written and can be lifted directly: the problem ([§1](#1-project-overview)), the mechanism (Whitepaper §§1–3), the proof (the adversarial run, Whitepaper §4), the honest risk list ([§19](#19-security-review)), and the roadmap ([§17](#17-future-improvements--evolution-plan)).

---

## 24. Testnet user proof (50+)

> 🔲 **PENDING — not yet compiled.**
>
> The data to prove this already exists on-chain and in Supabase; it just needs extracting. Every trade emits an event carrying the trader's address, and the indexer stores them.
>
> **How to produce it:**
>
> ```sql
> -- unique testnet traders
> select count(distinct trader) from trades;
>
> -- with first-touch dates, for a chart
> select trader, min(timestamp) as first_trade, count(*) as trades
> from trades group by trader order by first_trade;
> ```
>
> Then paste here: **unique-address count**, the address list (or a CSV at `docs/proof/testnet-users.csv`), a cumulative-users chart, and a [stellar.expert](https://stellar.expert/explorer/testnet/contract/CCSSW2PLSWIF67GPHUUK64LBSPAPVL3PZH2OEZWCCQIGUUN475ZH55UY) link as independent verification.
>
> ⚠️ Blocked today: the Supabase project backing the indexer is unreachable, so the query must be re-run after the database is restored — or reconstructed directly from contract events via `bots/shared/scripts/status.js`.

| Metric | Value |
| --- | --- |
| Unique testnet addresses that traded | `TODO` |
| Total testnet transactions | `TODO` |
| Markets traded | `TODO` |
| Evidence | `docs/proof/testnet-users.csv` *(not created)* |

---

## 25. Mainnet user proof (20+ verified)

> 🔲 **PENDING — and honestly blocked, not merely unwritten.**
>
> The mainnet contract is deployed and initialized, but **`market_count = 0`** — no markets have been created, so no user can have traded on mainnet yet. There is no way to show 20 verified mainnet users until markets exist there.
>
> **The unblock sequence:**
> 1. Convert the mainnet admin to a multisig (finding **H-2**) — it is a single key today
> 2. Fund the admin with USDC for `initial_liquidity` and the keeper with ≥ 50 USDC per concurrent market (mainnet `min_bond` is fixed at 50 USDC)
> 3. Create the first mainnet market (`node bots/shared/scripts/create-market.js` with `NETWORK=mainnet`)
> 4. Point the production web app at `NEXT_PUBLIC_STELLAR_NETWORK=mainnet`
> 5. Onboard users, then produce the same address-count evidence as [§24](#24-testnet-user-proof-50)

| Metric | Value |
| --- | --- |
| Mainnet markets created | **0** |
| Unique mainnet addresses that traded | **0** |
| Verified users | `TODO` — define what "verified" means for the submission (wallet + form response?) |

---

## 26. Transaction activity proof

> 🔲 **PENDING — screenshots not captured.**
>
> The underlying activity is real and publicly verifiable; what's missing is the packaging.
>
> **Already verifiable, no screenshot needed:** the three mainnet deployment transactions in [§5](#5-transaction-hashes--contract-interaction-proof), each linked to stellar.expert.
>
> **To capture into `docs/assets/`:**
> - `activity-explorer.png` — the [testnet contract's](https://stellar.expert/explorer/testnet/contract/CCSSW2PLSWIF67GPHUUK64LBSPAPVL3PZH2OEZWCCQIGUUN475ZH55UY) invocation history on stellar.expert
> - `activity-mainnet-deploy.png` — the mainnet deploy transaction
> - `activity-portfolio.png` — a funded portfolio page showing positions and P&L
> - `activity-timeline.png` — a market's resolution timeline with propose/dispute/resolve
> - `activity-volume.png` — cumulative volume / trade count over time
>
> Also worth committing: `docs/proof/transactions.csv` — one row per contract invocation (tx hash, ledger, function, caller), extractable from the indexed events or the Horizon operations endpoint.

---

## 27. Launch post on X

> 🔲 **PENDING — post not published.**
>
> Account: [@orakellabs](https://x.com/orakellabs)
>
> **Launch post:** `https://x.com/orakellabs/status/TODO`
>
> Suggested thread structure, since the material already exists:
> 1. The hook — *"Every prediction market has the same hole: one account decides what happened."*
> 2. The mechanism — propose → dispute → 2-of-3 arbiter, and the loser forfeits their bond
> 3. **The proof** — we told our own bot to lie on testnet, and the system caught it (screenshot of the resolution timeline)
> 4. Links: [live app](https://orakel-one.vercel.app/) · [demo video](https://drive.google.com/file/d/1_dNSuaSFdRzRp9vqipunaRKh39AmaYEP/view?usp=sharing) · this repo
> 5. Built on Stellar/Soroban with Reflector — tag `@StellarOrg` and `@reflector_network`

---

## 28. Ecosystem contribution

> 🔲 **PENDING — nothing upstreamed yet.**
>
> Paste links here as they land. Candidates from work already done in this repo, roughly by effort:
>
> | Candidate | Why it's genuinely useful to others |
> | --- | --- |
> | Write up the **mainnet RPC 403 on `sendTransaction`** finding | A real, undocumented operational trap; the split `rpcUrl` / `submitRpcUrl` pattern in [`networks.js`](bots/shared/networks.js) is the fix |
> | Publish `scval.js` / `events.js` as a small package | Soroban event XDR decoding is the fiddliest part of building any indexer, and this one is unit-tested |
> | Contribute the **Reflector floored-timestamp read pattern** | The exact-integer, 300s-grid technique that makes two independent bots agree deterministically |
> | Share `admin-tx.sh` / `arbiter-tx.sh` | Native Stellar 2-of-3 multisig for contract invocation, no custom multisig contract |
> | A Soroban Discord / Stellar Dev Docs post on optimistic bonded resolution | The design generalizes well beyond prediction markets |
>
> Also list here: PRs to other repos, issues filed upstream, docs contributions, talks, and community support given.

---

## 29. Mainnet deployment information

**Status:** contract deployed and initialized on Stellar Mainnet. **No markets created yet** — the mainnet contract is live but unused.

Authoritative record: [`mainnet.json`](mainnet.json). Git tag `mainnet-v1` at commit [`17e79ae`](https://github.com/aditya-17-eth/Orakel/commit/17e79aeb2f344d0fd00c35250f69b731e983d797).

### Network

| Field | Value |
| --- | --- |
| Passphrase | `Public Global Stellar Network ; September 2015` |
| Read RPC | `https://mainnet.sorobanrpc.com` |
| Submit RPC | `https://soroban-rpc.mainnet.stellar.gateway.fm` (the primary returns HTTP 403 on `sendTransaction`) |
| Contract | [`CDWO75XQFF5DDPBDZKYYN2INFRX3PY4N6XW45WGASE3MVLGZOQXJ5EHF`](https://stellar.expert/explorer/public/contract/CDWO75XQFF5DDPBDZKYYN2INFRX3PY4N6XW45WGASE3MVLGZOQXJ5EHF) |

### Build provenance

| Field | Value |
| --- | --- |
| `stellar` CLI | 23.1.4 (`4b99a259b43aef27ca0ca07134ffe293b3f748bc`) |
| `stellar-xdr` | 23.0.0 (`e83a6337204ecfdb0ac0d44ffb857130c1249b1b`) |
| `rustc` | 1.90.0 (`1159e78c4` 2025-09-14) |
| Target | `wasm32v1-none` |
| `soroban-sdk` | 21.7.7 |
| Raw wasm | 30,255 B · `sha256 8d7b6bb07aad3846902acc6d9ba458e036ff2a805558bf6cdd400fde57798cd9` |
| Optimized wasm | 26,183 B · `sha256 6ce358737803c08f60e02bb95d1377bf14412e4378d702ed137e6bbf189c6b66` (−13.46%) |
| On-chain wasm hash | `6ce358737803c08f60e02bb95d1377bf14412e4378d702ed137e6bbf189c6b66` ✅ matches |
| Reproducible? | Yes — `cargo clean -p` + rebuild produced a byte-identical raw wasm |

```bash
stellar contract build
stellar contract optimize --wasm target/wasm32v1-none/release/orakel_prediction_market.wasm
```

### Deploy transactions

See [§5](#5-transaction-hashes--contract-interaction-proof). Total deploy cost ≈ **29.11 XLM**, dominated by the wasm upload. Deploy salt `813ec81f5c0aaa86e34eeba2832fde480953178bb844d70ace162affcf7f1020`.

### Initialization

| Argument | Value |
| --- | --- |
| `admin` | `GC47JBR3Q6W4TSVGCQD5N65IEHGRSHNJEDRAYHAIJFZEXRSNPW522C4J` |
| `arbiter` | `GC47JBR3Q6W4TSVGCQD5N65IEHGRSHNJEDRAYHAIJFZEXRSNPW522C4J` |
| `token` | `CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75` (USDC SAC) |
| `protocol_fee_bps` | `100` (1%) |
| `lp_fee_bps` | `100` (1%) |
| `min_bond` | `500000000` = **50 USDC** — fixed at initialize, no setter |

**Key custody:** secrets live in the Stellar CLI keystore (Windows Secure Store) under identities `orakel-mainnet-deployer` and `orakel-mainnet-admin`; never exported to any file. See `docs/KEYS.md` (local only).

> ⚠️ **Known mainnet risks, stated plainly:** admin and arbiter are currently the **same single account** (findings H-1 and H-2). Converting the admin to a 2-of-3 multisig and appointing independent arbiters is a prerequisite for real volume, and is the first item on the [pre-mainnet checklist](#pre-mainnet-checklist).

---

## 30. CI/CD pipeline

[![CI](https://github.com/aditya-17-eth/Orakel/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/aditya-17-eth/Orakel/actions/workflows/ci.yml)

Workflow: [`.github/workflows/ci.yml`](.github/workflows/ci.yml). Runs on every push to `master`, every pull request, and on demand.

| Job | Steps |
| --- | --- |
| **Contract** | Rust 1.90.0 (the exact mainnet deploy toolchain) → `cargo fmt --check` → `cargo test --all-features` → `cargo build --release --target wasm32v1-none` |
| **Bots** | Node 20 → `npm ci` in `bots/shared` → `npm test` (shared) → `npm test` (watcher) |
| **Web** | Node 20 → `npm ci` → `npm run lint` → `npm run build` |

**No secrets required.** The contract tests run in the Soroban test environment, the bot tests are pure units with no network or env, and the web build degrades to empty states when Supabase is unconfigured — so any forker gets a green pipeline. That's a deliberate design constraint, not an accident.

**CD:** Vercel builds and deploys `frontend/` on every push to `master`, with a preview deployment per pull request.

> The badge above turns green after the first workflow run lands on `master`. Until then GitHub renders it as "no status".

---

## Disclaimer

Orakel's live demo runs on **Stellar Testnet** with test-USDC. A mainnet contract is deployed but carries no markets. This is a working preview — **not financial advice, not an offer or solicitation, and not audited**. Do not use with real funds.

<div align="center">

_Say what you mean. Then put a number on it._

</div>
