<div align="center">

# Orakel

### Turn belief into a price.

**On-chain prediction markets on Stellar/Soroban — with a resolution layer you don't have to trust one account to run.**

[![Network](https://img.shields.io/badge/network-Stellar%20Testnet-7b74ff)](https://stellar.expert/explorer/testnet/contract/CCSSW2PLSWIF67GPHUUK64LBSPAPVL3PZH2OEZWCCQIGUUN475ZH55UY)
[![Contract](https://img.shields.io/badge/contract-Soroban-black)](contracts/orakel-contracts/contracts/prediction-market)
![Status](https://img.shields.io/badge/status-testnet%20preview-e8b84b)

</div>

---

## 🎬 Demo


- **▶️ Demo video:** https://drive.google.com/file/d/1_dNSuaSFdRzRp9vqipunaRKh39AmaYEP/view?usp=sharing


- **🌐 Live demo:** https://orakel-one.vercel.app/

<!-- Optionally embed a clickable thumbnail once the video is up:
[![Watch the demo](docs/assets/demo-thumbnail.png)](https://TODO-demo-video)
-->

### Screenshots

| Markets | Market detail | Portfolio |
| :---: | :---: | :---: |
| ![Markets](docs/assets/markets.png) <!-- TODO --> | ![Market detail](docs/assets/market.png) <!-- TODO --> | ![Portfolio](docs/assets/portfolio.png) <!-- TODO --> |

| Leaderboard | Whitepaper | Resolution timeline |
| :---: | :---: | :---: |
| ![Leaderboard](docs/assets/leaderboard.png) <!-- TODO --> | ![Whitepaper](docs/assets/whitepaper.png) <!-- TODO --> | ![Resolution](docs/assets/resolution.png) <!-- TODO --> |

---

## The problem

A prediction market turns belief into a price. The pricing part is well understood — an automated market maker does it without an order book. The fragile part is the **last mile: someone has to say what actually happened.**

In most designs that someone is a single account, reporting once, unchallenged. If it's wrong — by mistake or on purpose — the market pays out on a falsehood and everyone finds out too late. The AMM can't save you there; it settles whatever outcome it's handed.

**Orakel's contribution is the resolution layer, not the AMM.**

## How it works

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

## The proof — it caught a lie on testnet

We told the reporting bot to lie (`LIE_MODE`). On **market 2**, the keeper proposed the wrong outcome; an independent watcher, re-deriving the result from the same oracle reading, disputed it inside the window; the finalizer correctly skipped the disputed market; and the 2-of-3 arbiters overturned it — the keeper forfeited its bond.

The full adversarial run (tx hashes, timings) lives in [`docs/adversarial-run.json`](docs/adversarial-run.json) and renders on the landing page and Whitepaper §4.

---

## Features

- 🎯 **Binary markets** on any objectively verifiable event (crypto price, sports, …), USDC-settled
- 📈 **Constant-product AMM** — buy/sell YES/NO with live pricing and slippage protection
- 💧 **Liquidity provision** — add/remove liquidity per market, earn the LP fee
- 🏆 **Claim winnings** — one-click settlement of winning positions and LP payouts
- ⚖️ **Optimistic bonded resolution** — propose → dispute → 2-of-3 arbiter override
- 🤖 **Keeper / watcher / finalizer bots** re-deriving outcomes from byte-identical oracle reads
- 🔮 **Reflector oracle** for tamper-evident historical prices
- 👤 **Wallet-signed user profiles**, 🥇 **leaderboard**, 📊 **portfolio & P&L**
- 🔔 **Local watchlists and in-app lifecycle alerts** with explicit preferences
- 🔎 **Public discovery analytics** — trending, closing/resolving soon, volume, trades, and traders
- 🧾 **Wallet-signed market reports** with rate limits and an immutable review audit trail
- 🟢 **Public protocol status** and abuse-resistant Stellar Testnet onboarding
- 🛠️ **Admin market creation** (2-of-3 multisig)

## Architecture

| Component | What it does | Status |
| --- | --- | --- |
| **Contract** (`contracts/…/prediction-market`) | The only trusted component. Holds funds, enforces the state machine + invariants. | ✅ Built (frozen) |
| **Keeper** (`bots/keeper`) | Reads the oracle after resolve time, pins evidence, posts the bonded proposal. | ✅ Built |
| **Watcher** | Independent key + data source; disputes any proposal it disagrees with. | ◻️ Specified (account provisioned) |
| **Finalizer** (`bots/finalizer`) | Permissionlessly finalizes cleanly-undisputed markets. | ✅ Built |
| **Reflector** | External oracle sampled at `resolve_time` floored to a 5-min grid. | 🔗 Integrated |
| **Indexer** (`bots/shared`) | Streams contract events into Supabase for the app. | ✅ Built |
| **Web app** (`frontend`) | Next.js trading UI, portfolio, leaderboard, profiles, whitepaper. | ✅ Built |

Why keeper and watcher agree when the truth is the same: **both sample the same Reflector reading at the same floored timestamp and compare with exact integer math**, so honest agreement never produces a false dispute — only genuine disagreement does.

## Repository layout

```
Orakel/
├─ contracts/orakel-contracts/       # Soroban prediction-market contract (Rust, no_std)
├─ bots/
│  ├─ keeper/                        # AI Result Agent — proposes outcomes
│  ├─ finalizer/                     # finalizes undisputed markets
│  └─ shared/                        # shared Stellar plumbing + event indexer
├─ frontend/                         # Next.js web app
│  ├─ content/whitepaper.md          # the whitepaper (rendered at /whitepaper)
│  └─ supabase/profiles.sql          # profiles table migration
├─ docs/                             # architecture, security review, adversarial run
└─ scripts/admin-tx.sh               # 2-of-3 admin multisig helper
```

## Deployed on Stellar Mainnet

| Contract | Address |
| --- | --- |
| Prediction market | [`CDWO75XQ…J5EHF`](https://stellar.expert/explorer/public/contract/CDWO75XQFF5DDPBDZKYYN2INFRX3PY4N6XW45WGASE3MVLGZOQXJ5EHF) |
| USDC (SAC) | [`CCW67TSZ…JMI75`](https://stellar.expert/explorer/public/contract/CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75) |
| Reflector oracle | [`CAFJZQWS…34DLN`](https://stellar.expert/explorer/public/contract/CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN) |

---

## Getting started

### Prerequisites
- [Rust](https://rustup.rs/) + `wasm32-unknown-unknown` target and the [`stellar` CLI](https://developers.stellar.org/docs/tools/cli/stellar-cli) (for the contract)
- Node.js ≥ 20 (frontend + bots)
- A Stellar Testnet wallet (e.g. [Freighter](https://freighter.app/))

### 1. Contract

```bash
cd contracts/orakel-contracts/contracts/prediction-market
cargo test                 # unit tests
stellar contract build     # produces the wasm
```

### 2. Web app

```bash
cd frontend
npm install
cp .env.example .env.local   # then fill in the values (see below)
npm run dev                  # http://localhost:3000
```

### 3. Bots (optional — for live resolution)

```bash
cp .env.example .env         # at the repo root; fill in keys + contract id

cd bots/keeper    && npm install && npm start     # proposes outcomes
cd bots/finalizer && npm install && npm start     # finalizes undisputed markets
cd bots/shared    && npm install && npm run indexer   # streams events → Supabase
```

> Set `LIE_MODE=true` on the keeper **only** to reproduce the adversarial test.

### Configuration

Copy [`.env.example`](.env.example) and set at least:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_ORAKEL_CONTRACT_ID` | Prediction-market contract id |
| `NEXT_PUBLIC_TEST_USDC_SAC` | Test-USDC Stellar Asset Contract |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Server-side indexer/profile/leaderboard reads |
| `NEXT_PUBLIC_ADMIN_ADDRESS` | Reveals the in-app admin link for the admin wallet |
| `RPC_URL` / `NETWORK_PASSPHRASE` / `CONTRACT_ID` | Bot runtime |

Apply the Supabase migrations in numeric order. Migration
`005_public_market_reports.sql` adds the report audit trail and efficient
server-side discovery metrics used by the public-market pages.

## Tech stack

**Contract:** Rust · `soroban-sdk` · Soroban (`no_std`)
**Bots:** Node.js · `@stellar/stellar-sdk` · Reflector · Supabase · IPFS (Pinata)
**Web:** Next.js · React 19 · TypeScript · Tailwind v4 · Stellar Wallets Kit · Recharts

---

## 🐦 On X / Twitter


<!-- TODO: replace with your post -->
> _"…"_ — [@adity0ux](https://x.com/orakellabs) · `TODO: link to post`

## 💬 User feedback


---

## Roadmap

- **Leverage / margin** — a contract branch exists (unmerged); surfaced as a preview in the app
- **Normalized indexer schema** — cheaper portfolio / activity / leaderboard queries
- **Additional resolver sources** — a second independent price feed to cross-check the oracle
- **Watcher bot** — land the independent disputer described in the whitepaper

## Security

`docs/SECURITY_REVIEW.md` is an **internal threat model, not a third-party audit.** Several HIGH findings (arbiter centralization, admin-key compromise) are **accepted risks for the testnet phase** with stated mitigations. The contract enforces six invariants (fund solvency, complete-set balance, non-decreasing AMM product, non-skippable state machine, time-based trade lock, exit-safe pause) by construction and in tests.

## Disclaimer

Orakel runs on **Stellar Testnet** with test-USDC. This is a working preview, **not financial advice, not an offer or solicitation, and not audited**. Do not use with real funds.

<div align="center">

_Say what you mean. Then put a number on it._

</div>
