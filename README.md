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

The app is configured for local Testnet use. A public demo URL and walkthrough
will be added only after the release configuration and security gates pass.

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
- 🛠️ **Admin market creation** (2-of-3 multisig)

## Architecture

| Component | What it does | Status |
| --- | --- | --- |
| **Contract** (`contracts/…/prediction-market`) | The only trusted component. Holds funds, enforces the state machine + invariants. | ✅ Built (frozen) |
| **Leverage pool** (`contracts/…/leverage-pool`) | Isolated LP pool, collateral, custodied leverage, liquidation, and settlement. | ✅ Built; not deployed |
| **Keeper** (`bots/keeper`) | Reads the oracle after resolve time, pins evidence, posts the bonded proposal. | ✅ Built |
| **Watcher** (`bots/watcher`) | Independent key + oracle cross-check; disputes incorrect proposals. | ✅ Built |
| **Finalizer** (`bots/finalizer`) | Permissionlessly finalizes cleanly-undisputed markets. | ✅ Built |
| **Liquidator** (`bots/liquidator`) | Scans the pool's active-position index and permissionlessly closes positions whose executable exit value breaches maintenance margin. | ✅ Built; starts after pool deployment |
| **Reflector** | External oracle sampled at `resolve_time` floored to a 5-min grid. | 🔗 Integrated |
| **Indexer** (`bots/shared`) | Streams contract events into Supabase for the app. | ✅ Built |
| **Web app** (`frontend`) | Next.js trading UI, portfolio, leaderboard, profiles, whitepaper. | ✅ Built |

Why keeper and watcher agree when the truth is the same: **both sample the same Reflector reading at the same floored timestamp and compare with exact integer math**, so honest agreement never produces a false dispute — only genuine disagreement does.

## Repository layout

```
Orakel/
├─ contracts/orakel-contracts/       # Prediction-market + isolated leverage contracts
├─ bots/
│  ├─ keeper/                        # AI Result Agent — proposes outcomes
│  ├─ watcher/                       # independent oracle check + disputes
│  ├─ finalizer/                     # finalizes undisputed markets
│  ├─ liquidator/                    # permissionless leverage maintenance
│  └─ shared/                        # shared Stellar plumbing + event indexer
├─ frontend/                         # Next.js web app
│  ├─ content/whitepaper.md          # the whitepaper (rendered at /whitepaper)
│  └─ supabase/profiles.sql          # profiles table migration
├─ docs/                             # architecture, security review, adversarial run
└─ scripts/admin-tx.sh               # 2-of-3 admin multisig helper
```

## Deployed on Stellar Testnet

| Contract | Address |
| --- | --- |
| Prediction market | [`CCSSW2PL…H55UY`](https://stellar.expert/explorer/testnet/contract/CCSSW2PLSWIF67GPHUUK64LBSPAPVL3PZH2OEZWCCQIGUUN475ZH55UY) |
| Leverage factory | [`CB7ZMQOD…LE53V`](https://stellar.expert/explorer/testnet/contract/CB7ZMQOD2PZOXYHRBIDGJPXC6RD3M7ORRHSBZTLRK3G4CMBZOD5LE53V) |
| Leverage pool | [`CC4OTGPF…DCCB`](https://stellar.expert/explorer/testnet/contract/CC4OTGPFX3Q4LWNU55RIJWNAGWNN67A3TATVRVWZP3KVBNHITTNJDCCB) |
| Test USDC (SAC) | [`CDI5NQEK…GXKKX`](https://stellar.expert/explorer/testnet/contract/CDI5NQEKCZ67GAL57E3CUFQ3P6WCB3O4Q4DQIJDLP3UCLEJLFCYGXKKX) |
| Reflector oracle | [`CCYOZJCO…RN63`](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) |

The deployment record, risk parameters, transaction hashes, and latest smoke
test are recorded in
[`docs/testnet-leverage-deployment.json`](docs/testnet-leverage-deployment.json).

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

cd ../leverage-pool
cargo test                 # integrated leverage/pool tests
stellar contract build     # separate leverage wasm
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

npm ci --prefix bots/shared
npm start --prefix bots/keeper       # proposes outcomes
npm start --prefix bots/watcher      # independently checks + disputes
npm start --prefix bots/finalizer    # finalizes undisputed markets
npm start --prefix bots/liquidator   # liquidates unhealthy leverage positions
npm run indexer --prefix bots/shared # streams events → Supabase
```

> Set `LIE_MODE=true` on the keeper **only** to reproduce the adversarial test.

### Configuration

Copy [`.env.example`](.env.example) and set at least:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_ORAKEL_CONTRACT_ID` | Prediction-market contract id |
| `NEXT_PUBLIC_LEVERAGE_CONTRACT_ID` | Separately deployed leverage-pool contract id |
| `NEXT_PUBLIC_TEST_USDC_SAC` | Test-USDC Stellar Asset Contract |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Server-side indexer/profile/leaderboard reads |
| `NEXT_PUBLIC_ADMIN_ADDRESS` | Reveals the in-app admin link for the admin wallet |
| `RPC_URL` / `NETWORK_PASSPHRASE` / `CONTRACT_ID` | Bot runtime |
| `LEVERAGE_CONTRACT_ID` / `LIQUIDATOR_SECRET` | Separate leverage-pool address and permissionless liquidator signer |

For the frontend, copy `frontend/.env.example` to `frontend/.env.local`.
For all backend workers, copy the repository-level `.env.example` to `.env`.

## Tech stack

**Contract:** Rust · `soroban-sdk` · Soroban (`no_std`)
**Bots:** Node.js · `@stellar/stellar-sdk` · Reflector · Supabase · IPFS (Pinata)
**Web:** Next.js · React 19 · TypeScript · Tailwind v4 · Stellar Wallets Kit · Recharts

---

## Roadmap

- **Leverage / margin rollout** — independently audit and deploy the isolated pool on Testnet
- **Additional resolver sources** — a second independent price feed to cross-check the oracle

## Security

See [`HARDENING.md`](HARDENING.md) for the current release-hardening status
and explicitly deferred risks. It is an internal engineering record, **not a
third-party audit**. The contract tests cover fund settlement, complete-set
accounting, the AMM product, lifecycle transitions, time-based locking, and
exit-safe pausing.

## Disclaimer

Orakel runs on **Stellar Testnet** with test-USDC. This is a working preview, **not financial advice, not an offer or solicitation, and not audited**. Do not use with real funds.

<div align="center">

_Say what you mean. Then put a number on it._

</div>
