# Valantyr · Full Orbit entry draft

**Every outcome has a record.**

## Short description

Valantyr helps prediction market traders check a disputed payout on Stellar. Replay the original proposal, compare the evidence to the rule and trace the correction through redemption.

## Pre-existing project and Full Orbit work

I built and deployed Orakel before Full Orbit. The September 1, 2026 baseline already had the binary AMM, liquidity and claims, bonded disputes and multisig arbitration, Reflector integration, settlement bots, an event indexer and a trading app. Its July 25 mainnet deployment is part of Orakel's history. [Pre-hackathon revision](https://github.com/aditya-17-eth/Orakel/tree/61f7eead857dec4b4900d64365c3851bfa033ed0) · [Original mainnet deployment](../../../README.md#original-orakel--stellar-mainnet)

For Full Orbit, I extended Orakel into Valantyr on a separate Stellar testnet deployment. The event work includes on-chain evidence commitments and persistent receipts, settlement replay, accounting and indexer fixes, the redesigned trading experience and live judge markets, plus the public x402 API and a separate Smart Account Kit and Protocol 27 pilot. [README disclosure and verification links](../../../README.md#full-orbit-scope-and-reuse-disclosure) · [Pinned source comparison](https://github.com/aditya-17-eth/Orakel/compare/61f7eead857dec4b4900d64365c3851bfa033ed0...4b0cc448a83b124adb3b2f5874a41fe2ec0e0192)

## Settlement demo

A market can settle incorrectly even when every signature is valid. A trader needs to know what the market promised, what the proposer saw, who objected and how much the contract paid.

Valantyr brings those questions together. Binary markets open with seeded liquidity, and traders preview their order before committing to a minimum output. After trading locks, a keeper saves the exact price evidence, commits its SHA-256 digest on Stellar and posts a bond. A watcher can compare the original rule against a fresh historical reading and challenge a mismatch. If nobody challenges, anyone can finalize after the deadline. A disputed market requires arbitration.

Our test deliberately proposed NO on a BTC/USD market whose rule implied YES. A separate watcher account challenged it. Two signatures authorized the correction. The original proposal remained visible through both claims. A second, correct proposal completed the ordinary settlement path.

Market 5 exercised the full trader and liquidity flow through a native Varial wallet. Seven signed operations covered a YES purchase, a NO purchase, a partial YES sale, a liquidity deposit, a partial LP withdrawal and both payout claims. The test wallet received 4.3852032 VUSD from winning shares and 3.9987324 VUSD from liquidity. The portfolio, signed profile and indexed leaderboard were verified against the live testnet account. All 126 automated tests passed. The [market 5 validation report](../12-validation/market-5.md) contains the signed transaction references and final reconciliation.

## Why this matters

A trader can inspect a payout without trusting a screenshot. An operator can share a reproducible case file when a user contests a result. The first intended users are teams running objective price markets. We have demonstrated the workflow with test assets. Commercial demand and operating costs remain to be validated.

## Judge walkthrough

1. Open the [deployed Valantyr app](https://orakel-one.vercel.app/). On the homepage select **Challenged** and **Verify evidence**. Expect two matching file hashes and a proposal that contradicts the price. Switch to **Uncontested** and repeat. Both decisions settled YES.
2. Claim 25 test VUSD from the [faucet](https://orakel-one.vercel.app/faucet) (one claim per wallet every 24 hours while funds remain), then open [market 6](https://orakel-one.vercel.app/market/6) to try trading. The BTC/USD market locks January 3, 2027 at 11:59 UTC. Its public rule was verified before creation. Review [market 5](https://orakel-one.vercel.app/market/5) for a completed trade and liquidity settlement with its timeline, criteria, evidence and indexed chart.
3. Compare [the original proposal](https://stellar.expert/explorer/testnet/tx/49fe0a76d50bc66ee4d6685cf352f2ed949939852187420d390ce63247c2a396), [the challenge](https://stellar.expert/explorer/testnet/tx/289d53afeb42b6c92a0f5e4ee56b14658fa1e3071888283f5b8ee3dbb48a0be8), [the correction](https://stellar.expert/explorer/testnet/tx/bd0dd50de64c7f6b2ced46eb6e2442aa57819e88c01bd5c9fe4ccea213520e49) and [the trader claim](https://stellar.expert/explorer/testnet/tx/b7d11cc573dfad25093d791e6e718fe008d8eb1526450212aa26eaca6192005c). Compare [ordinary finalization](https://stellar.expert/explorer/testnet/tx/768cc5cf567355b984dbba528f653fee2706914184cbe718fe41574098fbbc10) on market 1.
4. Run `node bots/shared/scripts/replay.js p1` to check all 15 archived market actions. Run `node scripts/valantyr-check-site.mjs https://orakel-one.vercel.app --settled-market-5` for the six-market site check. See the [verification report](../12-validation/p1.md) for balances and retention limits.

**Stellar testnet contract** [CARA5PS75JBCNKQREP752JZ74X6KNELGCXJMSDT5PJ2YJMGB7K6NTMOT](https://stellar.expert/explorer/testnet/contract/CARA5PS75JBCNKQREP752JZ74X6KNELGCXJMSDT5PJ2YJMGB7K6NTMOT)

**Public source** [Valantyr on GitHub](https://github.com/aditya-17-eth/Orakel)

**Videos** [59-second launch video](https://github.com/aditya-17-eth/Orakel/releases/download/valantyr-full-orbit-testnet-2026/Valantyr-launch.mp4) · [141-second narrated demo](https://github.com/aditya-17-eth/Orakel/releases/download/valantyr-full-orbit-testnet-2026/Valantyr-demo.mp4) · [Release and captions](https://github.com/aditya-17-eth/Orakel/releases/tag/valantyr-full-orbit-testnet-2026)

The testnet also offers [Gold #7](https://orakel-one.vercel.app/market/7) and [Nvidia xStock #8](https://orakel-one.vercel.app/market/8). Their [published rules](../12-validation/non-crypto-markets.md) pin the exact Reflector gold tick and the completed, traded Kraken NVDAx/USD hourly candle. These are open listings with future observation times.

## Stellar 2026 ecosystem relevance

The [official Full Orbit Mixtape](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail#the-26-mixtape) includes price oracles, wallet reach, agent payments and protocol upgrades. Valantyr directly uses Reflector historical prices, native Varial wallet signing and x402 Stellar exact payments. The [developer API](https://orakel-one.vercel.app/developers) charges 0.001 test XLM for a structured market report. A [confirmed XLM settlement](https://stellar.expert/explorer/testnet/tx/f2e778db63484df74b7773f95b8de82aa4f121fd43ed16601dd1c697d802324d) returned HTTP 200 and unlocked a report for Market #6. Its Soroban contract has been exercised on the current testnet protocol. Stellar CLI is part of the developer workflow. Post-quantum signature verification and cross-chain integrations remain research.

A separate [Smart Account Kit and Protocol 27 pilot](../12-validation/smart-account.md) deployed a wallet with a software WebAuthn test authenticator, installed an expiring VUSD rule, and settled a [0.01 VUSD delegated transfer](https://stellar.expert/explorer/testnet/tx/350be6cb5761ffe108c5d6316a9c6f2c163c9914f7fb25a71488019e62706527). RPC simulations rejected both a single over-limit transfer and a second transfer after the allowance was consumed.

## Release limitations

The saved transactions are from testnet rehearsals with valueless VUSD. The operator controls all three test arbitration signers. The deployed web app is a public testnet prototype. The file check detects changed bytes. It cannot prove a price was correct, keep a watcher online or guarantee an independent ruling. An independent audit, private trading, policy-based arbitration and cross-chain settlement remain outside this release.

## Owner review before sending

- Confirm eligibility and registration against the [portal rules](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules). The entrant must personally confirm any legal declarations.
- Use the default GitHub repository as the source link and include the reuse disclosure above in the portal entry.
- The narrated demo and optional captions are public release assets. The video digest matches the local export.
- The source release is public and the deployed app passed its historical and open-market checks. Portal submission remains pending.
- Market 6 is open and its creation event is indexed. Keep the Windows indexer host awake and online and ensure a keeper captures the exact January 3 observation.
