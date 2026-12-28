<div align="center">

<img src="docs/valantyr/11-brand/app-wordmark.svg" alt="Valantyr" width="300">

# Valantyr

**Every outcome has a record.**

Prediction markets on Stellar with reproducible settlement, transparent trading, and verifiable payouts.

[![Network](https://img.shields.io/badge/Stellar-Testnet-20349c)](https://orakel-one.vercel.app/)
[![CI](https://github.com/aditya-17-eth/Orakel/actions/workflows/ci.yml/badge.svg?branch=master&event=push)](https://github.com/aditya-17-eth/Orakel/actions/workflows/ci.yml?query=branch%3Amaster)
[![Delivery](https://github.com/aditya-17-eth/Orakel/actions/workflows/delivery.yml/badge.svg?branch=master&event=push)](https://github.com/aditya-17-eth/Orakel/actions/workflows/delivery.yml?query=branch%3Amaster)
[![Contract](https://img.shields.io/badge/Soroban-Rust-101114)](#deployed-contracts)

**[Live app](https://orakel-one.vercel.app/) · [Trade a market](https://orakel-one.vercel.app/market/6) · [Get test VUSD](https://orakel-one.vercel.app/faucet)**

**[Launch video · 59 seconds](https://github.com/aditya-17-eth/Orakel/releases/download/valantyr-full-orbit-testnet-2026/Valantyr-launch.mp4) · [Full demo · 2 minutes 21 seconds](https://github.com/aditya-17-eth/Orakel/releases/download/valantyr-full-orbit-testnet-2026/Valantyr-demo.mp4)**

</div>

## Full Orbit scope and reuse disclosure

**Orakel predates Full Orbit. Valantyr is the solo hackathon entry built on that existing project.** The original Orakel contract was deployed on Stellar mainnet on July 25, 2026. The work described below runs on a separate Stellar testnet deployment. [Original deployment history](#original-orakel--stellar-mainnet) · [Full Orbit testnet contracts](#current-valantyr--stellar-testnet)

**Reused from Orakel.** The September 1, 2026 baseline already included the binary YES/NO AMM, liquidity and payout claims, bonded proposals and disputes, 2-of-3 multisig arbitration, Reflector price reads, keeper/watcher/finalizer bots and the Supabase event indexer. It also had a trading UI with charts, portfolio, signed profiles and leaderboard, plus faucet infrastructure and an earlier dispute demo. [Pre-hackathon source at `61f7eea`](https://github.com/aditya-17-eth/Orakel/tree/61f7eead857dec4b4900d64365c3851bfa033ed0)

**Built during Full Orbit.** The table maps each contribution to evidence a judge can check. [Source changes from Orakel to Valantyr at `80be629`](https://github.com/aditya-17-eth/Orakel/compare/61f7eead857dec4b4900d64365c3851bfa033ed0...80be6297745b4919dbc7367d170ed2bfac4189e0)

| Contribution | What changed during the event | How to verify |
| --- | --- | --- |
| Reproducible settlement | Committed the SHA-256 digest of the proposal evidence on-chain, published market rules by digest, and added persistent receipts that preserve the original proposal through finalization, arbitration and claims. Built a replay tool and a public explorer for both settlement paths. | [Archived transactions and replay](docs/valantyr/12-validation/p1.md) · [Live explorer](https://orakel-one.vercel.app/#records) |
| Trading and testnet experience | Corrected AMM sell rounding and liquidity accounting, added indexer recovery and stable history pagination, and redesigned the trading flow with explicit fees, minimum output and estimated payouts. Deployed the signed VUSD claim flow and verified trades, liquidity and payouts using Varial. | [AMM and rounding](docs/valantyr/06-protocol/mathematics.md) · [Native-wallet validation](docs/valantyr/12-validation/market-5.md) · [Live faucet](https://orakel-one.vercel.app/faucet) |
| New testnet markets | Listed BTC/USD, gold and Nvidia xStock for judges to trade. Added a Kraken NVDAx/USD observation adapter and published the exact observation rules for gold and Nvidia xStock. These listings have creation receipts and future settlement observations. | [BTC/USD listing](docs/valantyr/12-validation/market-6.md) · [Gold and Nvidia xStock rules and creation receipts](docs/valantyr/12-validation/non-crypto-markets.md) |
| x402 paid market data | Shipped a public market report endpoint using Stellar exact payments. The original test VUSD rehearsal unlocked the structured Market #6 report. | [Developer API](https://orakel-one.vercel.app/developers) · [Payment and response verification](docs/valantyr/12-validation/x402.md) |
| Smart Account Kit and Protocol 27 pilot | Built a separate testnet prototype with a software WebAuthn authenticator and an expiring delegated VUSD allowance. An on-chain transfer consumed the allowance and simulations rejected excess spending. The trading UI uses standard wallet signing. | [Pilot and on-chain receipts](docs/valantyr/12-validation/smart-account.md) |

![Valantyr homepage with featured markets and the evidence verification experience](docs/valantyr/screenshots/homepage.png)

## What is Valantyr?

Valantyr lets people trade YES and NO shares on binary events and independently inspect how a market was resolved. The application connects the market's published rules, the exact oracle observation, the original proposed outcome, any challenge, the final decision and the payout in a single verifiable record.

Traders can inspect live probabilities, receive execution quotes, buy or sell outcome shares, provide liquidity and redeem their positions after settlement. Market operators and developers can reproduce the settlement record from public data to investigate contested decisions.

Our first use case is an objective cryptocurrency price market. The project is a public Stellar testnet prototype with disposable VUSD tokens.

## Try the live application

1. Open the [Valantyr faucet](https://orakel-one.vercel.app/faucet) and connect a Stellar testnet wallet such as Varial.
2. Fund the wallet with [test XLM from Stellar Friendbot](https://lab.stellar.org/account/fund) for network fees, then request 25 test VUSD. Claims are available once per wallet every 24 hours while supplies last.
3. Visit [Market #6](https://orakel-one.vercel.app/market/6), choose YES or NO, review the execution quote and sign a trade.
4. Explore the chart, market statistics, portfolio, leaderboard and published resolution criteria.
5. Visit the [settlement explorer](https://orakel-one.vercel.app/#records), select **Challenged** or **Uncontested**, and press **Verify evidence**. This works without a connected wallet.

| Judge market | Details |
| --- | --- |
| Question | Will BTC/USD be at or above $50,000 on January 3, 2027 at 12:00 UTC? |
| Trading closes | January 3, 2027 at 11:59 UTC |
| Opening liquidity | 100 test VUSD |
| Dispute window | 15 minutes after a proposal |
| On-chain creation | [Stellar Expert transaction](https://stellar.expert/explorer/testnet/tx/5c0322e4afc5ed5ea71bdd4e667e1d2417263a2aad289919d6e7df35766e3e2c) |
| Published rule | [SHA-256 committed criteria](https://orakel-one.vercel.app/api/criteria/dd650ab4343bbde4ba98767e38c6a6656eb6c0481fc1a10ee4b41f62abc51fae) |

Two additional testnet markets cover [gold](https://orakel-one.vercel.app/market/7) and [Nvidia xStock](https://orakel-one.vercel.app/market/8). Their [resolution notes](docs/valantyr/12-validation/non-crypto-markets.md) show how to reproduce each observation from free public data.

## Feedback for users, testers, and judges

Tell us what worked, what was confusing, or what went wrong. If you hit an issue, include the market or page and the steps to reproduce it. [Leave feedback](https://docs.google.com/forms/d/e/1FAIpQLSdyXMkzMsuvVnhvkhEl5KIaklc4GChmdkSmF06heopTouQzug/viewform?usp=publish-editor) · [View feedback responses](https://docs.google.com/spreadsheets/d/1WE_Lx3fRY3-PhoXKgbeXTY54Zhi_1GRPWFHQ0nwzBdo/preview)

## Product

- **Markets and trading** — illustrated cards, market discovery and filters, live binary probabilities, buy and sell quotes, explicit market fees, slippage protection and estimated payouts.
- **Verifiable resolution** — exact historical Reflector observations, content-addressed rules and evidence, bonded challenges, on-chain resolution receipts and a public settlement timeline.
- **Liquidity and portfolio** — liquidity provision and withdrawal, outcome positions, activity, redemption and a wallet-linked profile.
- **Testnet onboarding** — VUSD faucet, Stellar wallet integration, responsive layouts, light and dark themes, loading states and a public leaderboard.

### App screenshots

Captured from the deployed application during the December 26–27 release validation, before Market #6 was listed.

| Market discovery | Mobile testnet onboarding |
| --- | --- |
| <img src="docs/valantyr/screenshots/markets.png" width="460" alt="Responsive Markets page with filters and illustrated cards"> | <img src="docs/valantyr/screenshots/faucet.png" width="460" alt="VUSD faucet and testnet wallet onboarding"> |

![Market details showing the settled outcome, liquidity, volume and resolution timeline](docs/valantyr/screenshots/market-detail.png)

![Verified settlement explorer showing an incorrect proposal, the oracle-implied outcome and the corrected payout](docs/valantyr/screenshots/settlement-proof.png)

<details>
<summary>View the leaderboard</summary>

![Leaderboard displaying confirmed testnet trading activity](docs/valantyr/screenshots/leaderboard.png)

</details>

## What makes settlement verifiable?

A prediction market can propose an incorrect outcome even when its transaction is valid. Valantyr commits to the exact criteria and evidence used, so anyone can check the bytes, reproduce the threshold calculation, inspect a challenge and trace the resulting payout.

```mermaid
flowchart LR
    A[Published market rule] --> B[Trading and liquidity]
    B --> C[Exact Reflector observation]
    C --> D[Bonded proposal + evidence hash]
    D --> E{Challenge window}
    E -->|Uncontested| F[Finalization]
    E -->|Challenged| G[Dispute resolution]
    G --> H[Persistent settlement receipt]
    F --> H
    H --> I[Trader and liquidity claims]
```

On testnet, we deliberately proposed NO for a BTC/USD market whose published rule implied YES. A bonded challenge corrected the result. A second market followed the ordinary settlement path. Both preserved the original proposal and its evidence through redemption.

| Step | Challenged market #0 | Uncontested market #1 |
| --- | --- | --- |
| Original proposal | [NO](https://stellar.expert/explorer/testnet/tx/49fe0a76d50bc66ee4d6685cf352f2ed949939852187420d390ce63247c2a396) | [YES](https://stellar.expert/explorer/testnet/tx/65c8de239e193fc20db943818f429b9c519b99111ed5d24a2f71f4a424de5ee8) |
| Historical oracle price | $45,285.43310216121470 | $45,285.43310216121470 |
| Threshold | $45,000 | $45,200 |
| Settlement | [Challenge](https://stellar.expert/explorer/testnet/tx/289d53afeb42b6c92a0f5e4ee56b14658fa1e3071888283f5b8ee3dbb48a0be8) → [YES](https://stellar.expert/explorer/testnet/tx/bd0dd50de64c7f6b2ced46eb6e2442aa57819e88c01bd5c9fe4ccea213520e49) | [YES](https://stellar.expert/explorer/testnet/tx/768cc5cf567355b984dbba528f653fee2706914184cbe718fe41574098fbbc10) |
| Trader payout | [38.8232247 VUSD](https://stellar.expert/explorer/testnet/tx/b7d11cc573dfad25093d791e6e718fe008d8eb1526450212aa26eaca6192005c) | [38.8232247 VUSD](https://stellar.expert/explorer/testnet/tx/32cf48d68c5ed3f7e6b980f13a5644174f0df97fe111e6b690ffaf25d8b81eff) |

[Complete settlement verification](docs/valantyr/12-validation/p1.md) · [Market #5 native wallet trading and payout evidence](docs/valantyr/12-validation/market-5.md)

The file digest establishes integrity of the committed evidence. Independent oracle retrieval and timely challenges remain important to determining whether the outcome was correct.

## Deployed contracts

### Current Valantyr · Stellar testnet

| Component | Public contract |
| --- | --- |
| Prediction market | [`CARA5PS75JBCNKQREP752JZ74X6KNELGCXJMSDT5PJ2YJMGB7K6NTMOT`](https://stellar.expert/explorer/testnet/contract/CARA5PS75JBCNKQREP752JZ74X6KNELGCXJMSDT5PJ2YJMGB7K6NTMOT) |
| VUSD token | [`CBORQKUZVGXANCLIIY23H2GXGO6ZFEHAEGQ7M3MJLB52LJLNKUAM2OZX`](https://stellar.expert/explorer/testnet/contract/CBORQKUZVGXANCLIIY23H2GXGO6ZFEHAEGQ7M3MJLB52LJLNKUAM2OZX) |
| Reflector BTC/USD | [`CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63`](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) |

The Full Orbit testnet deployment was verified on December 23, 2026 IST. Its optimized WASM SHA-256 is `9d7afc4f0f7546c5756f735839b92e0d37b69775a47e72017be6315186f6426a`.

[WASM upload](https://stellar.expert/explorer/testnet/tx/836e4c315fb1597b6eff6d83267fa1fa147d9e5eec74ee1c2c29d84aefe0ac8c) · [Deployment](https://stellar.expert/explorer/testnet/tx/1fa3ed60a3523ef0ef1a9e24913123b74b542deed1f356c382e4367675c89605) · [Initialization](https://stellar.expert/explorer/testnet/tx/7c34cc3e134e103f1291345fb54a94ad34f62091a4ac37e6b215ed9c55d84b63)

### Original Orakel · Stellar mainnet

Valantyr evolved from Orakel, the original Soroban prediction market built and deployed earlier in 2026. The July 25, 2026 deployment record documents the original mainnet contract, reproducible build and oracle verification.

| Component | Public contract |
| --- | --- |
| Original Orakel prediction market | [`CDWO75XQFF5DDPBDZKYYN2INFRX3PY4N6XW45WGASE3MVLGZOQXJ5EHF`](https://stellar.expert/explorer/public/contract/CDWO75XQFF5DDPBDZKYYN2INFRX3PY4N6XW45WGASE3MVLGZOQXJ5EHF) |
| USDC Stellar Asset Contract | [`CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75`](https://stellar.expert/explorer/public/contract/CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75) |
| Reflector crypto oracle | [`CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN`](https://stellar.expert/explorer/public/contract/CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN) |

| Historical deployment milestone | Verification |
| --- | --- |
| Source revision | [`mainnet-v1` · `17e79ae`](https://github.com/aditya-17-eth/Orakel/commit/17e79aeb2f344d0fd00c35250f69b731e983d797) |
| WASM upload | [`26f6a239…`](https://stellar.expert/explorer/public/tx/26f6a239767ff0454bcaa3b0b998d2f33f8b82e694899cd96b48e9685e95a1f9) |
| Contract deployment | [`ba78255e…`](https://stellar.expert/explorer/public/tx/ba78255eaea0f3bdf422cf757de11de029aee60c73b06aca5bb4987aefc95ac6) |
| Initialization | [`adea5eeb…`](https://stellar.expert/explorer/public/tx/adea5eebeca22bdeb98e2ff432eb2b051db80f8cf12e5d9bbbd250fd4f7e636c) |
| Optimized WASM | 26,183 bytes |
| On-chain WASM SHA-256 | `6ce358737803c08f60e02bb95d1377bf14412e4378d702ed137e6bbf189c6b66` |

The original mainnet deployment uses a legacy contract version and real USDC. The Full Orbit Valantyr release uses the separate testnet deployment and disposable VUSD. The public Valantyr application currently offers testnet trading.

## Stellar 2026 ecosystem

| Technology | Current evidence |
| --- | --- |
| Reflector | Exact historical BTC/USD observation used in verified settlements |
| Varial | Native wallet signatures verified for buys, sales, liquidity and claims |
| x402 | The developer API charges **0.001 test XLM per report** through Stellar exact payments. The test returned Market #6 after a fee-sponsored native XLM transfer. Market trading uses test VUSD. [Confirmed XLM payment](https://stellar.expert/explorer/testnet/tx/f2e778db63484df74b7773f95b8de82aa4f121fd43ed16601dd1c697d802324d) |
| Smart Account Kit and P27 delegation | A separate testnet pilot used software WebAuthn to install a VUSD spending rule. A delegated 0.01 VUSD transfer settled, and simulations rejected transfers above the allowance. [Pilot receipts](docs/valantyr/12-validation/smart-account.md) |
| Protocol 30 | Market contracts and a separate hello-world contract exercised on the upgraded testnet |
| Stellar CLI | Reproducible contract build and deployment workflow |
| [Stellar Registry](https://testnet.rgstry.xyz/contracts/unverified/valantyr) | The testnet name `unverified/valantyr` resolves to the live market contract. [Wasm v0.1.0](https://testnet.rgstry.xyz/wasms/unverified/valantyr/v/0.1.0) matches both the deployed code and a local rebuild. Two root Registry governance proposals are active and awaiting approval. [#27 · Wasm publication](https://testnet.tansu.dev/proposal/?id=27&name=stellarregistry) · [#28 · Contract registration](https://testnet.tansu.dev/proposal/?id=28&name=stellarregistry) · [Receipts and verification steps](docs/valantyr/12-validation/p1.md#stellar-registry) |

See the [Full Orbit Mixtape](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail#the-26-mixtape) and [protocol feasibility notes](docs/valantyr/07-stellar/protocol-support.md) for the scope of the experiments.

[Developer API](https://orakel-one.vercel.app/developers) · [x402 payment verification](docs/valantyr/12-validation/x402.md)

The launch video shows the original test VUSD price for the developer API.

## Architecture

| Layer | Technology |
| --- | --- |
| Trading and settlement | Rust, Soroban SDK, Stellar Asset Contracts |
| Wallet integration | Stellar Wallets Kit, Varial, Stellar SDK |
| Oracle | Reflector |
| Application | Next.js, React, TypeScript, Tailwind CSS |
| Indexed history | Stellar RPC, Node.js, Supabase |
| Deployment | Stellar testnet and Vercel |

- [Settlement specification](docs/valantyr/05-architecture/settlement-spec.md)
- [AMM mathematics and rounding](docs/valantyr/06-protocol/mathematics.md)
- [Contract implementation](contracts/orakel-contracts/contracts/prediction-market/src/lib.rs)
- [Whitepaper](frontend/content/whitepaper.md)

## How to run

Requirements include Node.js 22.14+ and npm. Rust 1.90.0 is required to run the contract test suite.

```bash
git clone --branch valantyr/full-orbit-release https://github.com/aditya-17-eth/Orakel.git
cd Orakel
npm --prefix bots/shared ci
npm --prefix frontend ci
node scripts/valantyr-preflight.mjs --source-only
node scripts/valantyr-web.mjs p1 dev
```

Open [localhost:3000](http://localhost:3000). The launcher selects the verified testnet deployment and the local settlement archive. A wallet is optional for browsing and verifying saved records. Live market reads require access to Stellar testnet RPC, and indexed history is available through the hosted app.

### Replay the settlement records

```bash
node bots/shared/scripts/replay.js p1
```

The replay checks the archived signed transactions, evidence and criteria digests, deterministic outcome, settlement receipt and payouts.

### Build the frontend

```bash
node scripts/valantyr-web.mjs p1 build
node scripts/valantyr-web.mjs p1 start
```

## Verification

The December release validation passed **126 automated tests**.

| Suite | Passed |
| --- | ---: |
| Soroban contract | 22 |
| Shared bot and settlement modules | 71 |
| Watcher | 4 |
| Frontend | 29 |
| **Total** | **126** |

```bash
cargo test --manifest-path contracts/orakel-contracts/contracts/prediction-market/Cargo.toml --locked --all-features
npm --prefix bots/shared test
npm --prefix bots/watcher test
npm --prefix frontend test
npm --prefix frontend run lint -- --quiet
node scripts/valantyr-preflight.mjs --source-only
node scripts/valantyr-verify-records.mjs
```

The live site check verified six settled markets, 49 historical transactions, 19 public evidence and criteria files, and the creation events and trading history for markets #6–8.

```bash
node scripts/valantyr-check-site.mjs https://orakel-one.vercel.app --judge-market-6
```

See [validation records](docs/valantyr/12-validation/README.md), [Market #5](docs/valantyr/12-validation/market-5.md) and [Market #6](docs/valantyr/12-validation/market-6.md).

### CI/CD

[Continuous integration](https://github.com/aditya-17-eth/Orakel/actions/workflows/ci.yml) runs on pull requests and pushes to `master` and `valantyr/**` release branches. It tests the frozen contract, builds WASM, runs bot and frontend tests, verifies the public settlement records and checks the frontend production build without credentials.

[Continuous delivery](https://github.com/aditya-17-eth/Orakel/actions/workflows/delivery.yml) uses the existing Vercel Git integration. Vercel creates previews for release branches and a production deployment for `master`. After a successful CI run, the delivery workflow waits for Vercel to report success for that commit. For production, it then runs the read-only smoke check against the live application. Protected previews require a separate authenticated page check.

Both workflows support manual runs in GitHub Actions. The badges report the actual status of pushes to the production branch (`master`). Vercel's Git integration currently starts builds when branches are pushed. Enforcing a CI gate before production promotion requires configuring the corresponding GitHub/Vercel protection settings.

## Roadmap

These are projected milestones for 2027. Timing depends on tester feedback, integration results, and security review.

| Target window | Planned work |
| --- | --- |
| January 2027 | Review feedback from users, testers, and judges. Use it to prioritize fixes to wallet onboarding, trade quotes, and settlement replay. Verify indexer recovery and the full settlement cycle for the Gold and Nvidia xStock markets. |
| February–March 2027 | Publish an SDK and examples for market data and the x402 API. Prototype passkey onboarding and scoped spending in the app using Smart Account Kit and Protocol 27 delegation on testnet. |
| April–June 2027 | Evaluate a four-source median for eligible price feeds. Test how settlement handles inconsistent prices and missing observations. Explore independent dispute review and prototype an MPP integration for market reports. |
| July 2027 onward | Assess cross-chain collateral and payments. Decide whether to pursue a limited Valantyr mainnet pilot after an external security review, independent dispute review, and testnet reliability checks. |
| Late 2027 onward | Prototype **zero-knowledge proofs for market resolution** on testnet. Evaluate Groth16 verification through RISC Zero and Noir with UltraHonk using Stellar's [Protocol 25 X-Ray and Protocol 26 Yardstick primitives](https://stellar.org/protocol-upgrades). The goal is to prove that a published rule was applied to committed inputs. |
| Late 2027 onward | Evaluate **post-quantum ML-DSA signature verification** for resolution attestations using Soroban's CAP-87 support in [Protocol 30 Bell](https://stellar.org/blog/developers/bell-protocol-30-upgrade-guide). |
| Late 2027 onward | Develop a **game-day prediction markets RFP concept** for the [Stellar Community Fund RFP track](https://stellar.org/blog/ecosystem/introducing-scf-v7). Prototype a testnet pick'em for one esports match using play tokens, a published official results source, a pre-match cutoff, and replayable settlement. |

## Current release

Valantyr demonstrates real testnet trading, liquidity, evidence-backed settlement, full wallet-signed redemption and transparent public records. The current test assets have no monetary value. The settlement rehearsals establish transaction authorization and reproducibility, while independent dispute adjudication and an external security audit remain future milestones.

[Live app](https://orakel-one.vercel.app/) · [Full Orbit demo and captions](https://github.com/aditya-17-eth/Orakel/releases/tag/valantyr-full-orbit-testnet-2026) · [Project documentation](docs/valantyr/README.md)
