# Valantyr · Full Orbit entry draft

**Every outcome has a record.**

## Short description

Valantyr helps prediction market traders check a disputed payout on Stellar. Replay the original proposal, compare the evidence to the rule and trace the correction through redemption.

## What we built

A market can settle incorrectly even when every signature is valid. A trader needs to know what the market promised, what the proposer saw, who objected and how much the contract paid.

Valantyr brings those questions together. An administrator lists a binary market and a creator seeds its liquidity. Traders preview their order before committing to a minimum output. After trading locks, a keeper saves the exact price evidence, commits its SHA-256 digest on Stellar and posts a bond. A watcher can compare the original rule against a fresh historical reading and challenge a mismatch. If nobody challenges, anyone can finalize after the deadline. A disputed market requires arbitration.

Our test deliberately proposed NO on a BTC/USD market whose rule implied YES. A separate watcher account challenged it. Two signatures authorized the correction. The original proposal remained visible through both claims. A second, correct proposal completed the ordinary settlement path.

## Why this matters

A trader can inspect a payout without trusting a screenshot. An operator can share a reproducible case file when a user contests a result. The first intended users are teams running objective price markets. We have demonstrated the workflow with test assets. Commercial demand and operating costs remain to be validated.

## Judge walkthrough

1. Open the [local review page](review.html) and compare the two settlement paths.
2. Start the [local web client](../../../README.md#run-the-testnet-demo). On the homepage select **Challenged** and **Verify evidence**. Expect two matching file hashes and a proposal that contradicts the price. Switch to **Uncontested** and repeat. Both decisions should settle YES.
3. Compare [the original proposal](https://stellar.expert/explorer/testnet/tx/49fe0a76d50bc66ee4d6685cf352f2ed949939852187420d390ce63247c2a396), [the challenge](https://stellar.expert/explorer/testnet/tx/289d53afeb42b6c92a0f5e4ee56b14658fa1e3071888283f5b8ee3dbb48a0be8), [the correction](https://stellar.expert/explorer/testnet/tx/bd0dd50de64c7f6b2ced46eb6e2442aa57819e88c01bd5c9fe4ccea213520e49) and [the trader claim](https://stellar.expert/explorer/testnet/tx/b7d11cc573dfad25093d791e6e718fe008d8eb1526450212aa26eaca6192005c). Compare [ordinary finalization](https://stellar.expert/explorer/testnet/tx/768cc5cf567355b984dbba528f653fee2706914184cbe718fe41574098fbbc10) on market 1.
4. Run `node bots/shared/scripts/replay.js p1` to check all 15 market actions. See the [verification report](../12-validation/p1.md) for balances and retention limits.

**Stellar testnet contract** [CARA5PS75JBCNKQREP752JZ74X6KNELGCXJMSDT5PJ2YJMGB7K6NTMOT](https://stellar.expert/explorer/testnet/contract/CARA5PS75JBCNKQREP752JZ74X6KNELGCXJMSDT5PJ2YJMGB7K6NTMOT)

## Development history and limitations

Solo entry built on [Orakel at 61f7eea](https://github.com/aditya-17-eth/Orakel/commit/61f7eead857dec4b4900d64365c3851bfa033ed0). Existing components included the trading engine, bonded disputes, bots, multisig settlement and frontend. New work includes evidence binding, replay, persistent receipts, exact observation rules, AMM and LP accounting fixes, event history repairs, quote previews and the Valantyr interface.

The saved transactions are from a testnet rehearsal with valueless VUSD. The operator controls all three test signers. The file check detects changed bytes. It cannot prove a price was correct, keep a watcher online or guarantee an independent ruling. No independent audit, production deployment, private trading, policy-based arbiter or cross-chain settlement is claimed.

## Owner review before sending

- Confirm eligibility, registration and derivative-project disclosure against the [portal rules](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules). The entrant must personally confirm any legal declarations.
- Use the final approved source revision and compare it against the baseline. The predecessor link alone cannot reproduce Valantyr.
- Video work is paused. When the app is approved for recording, use transactions from a single verified run. Check the final links after publication is authorized.
- Do not paste this review section into the public entry. No source release, media upload or application has been submitted.
