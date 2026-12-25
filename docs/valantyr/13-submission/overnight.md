# Paused overnight runbook · no actions scheduled

**Prepared locally. No unattended jobs.** All times below are IST. A local rehearsal with a 900-second window already exists. The proposed run is a fresh test with one market, one incorrect bonded proposal and a full 86,400-second window. Do not present the rehearsal as the overnight run. The live sequence has no receipts until its transactions succeed.

## Ready now · no keys required

In a new checkout with Node 22.14+ and PowerShell 7, run the following from the root. These checks read the P1 archive. The public preview needs no wallet. Use the [build instructions](../12-validation/README.md) if the optimized WASM is absent, or use `--source-only` to check sources and replay without a binary.

```powershell
npm --prefix bots/shared ci
npm --prefix frontend ci
node scripts/valantyr-preflight.mjs
node scripts/valantyr-web.mjs p1 dev
```

Verify both homepage examples on [localhost](http://127.0.0.1:3000). Press **Verify evidence** for each. Expect contradictory evidence in the first example and matching evidence in the second. Check market 0's original NO, YES correction, ledger 6388967 and initial pool of 990.8767753 test VUSD. A disconnected indexer can leave chart and timeline transaction links empty. The homepage archive provides the explorer links. The preset mainnet and legacy testnet configuration remain unchanged.

## Before any future run

The [freeze manifest](../12-validation/freeze.json) covers Cargo metadata, Rust sources and optimized WASM. `node scripts/valantyr-preflight.mjs` verifies the binary, normalized sources, archived signatures, economic reconciliation and projected margins. A mismatch stops setup. Do not edit the manifest to bypass a mismatch. The freeze is a release check and does not lock on-chain admin permissions.

**Get explicit owner approval before publishing or submitting any new transaction or artifact.** The commands below write to public testnet except the status, preview and replay commands. Use Windows PowerShell 7 from the same user profile throughout. Do not share the DPAPI file. Keep bots, notification channels and automated watchers off this instance. Do not expose keys, private dashboards or browser profiles in footage.

## Day 1 · 27 December

1. Morning. Confirm source and binary digests, enough test XLM for rent, the actual oracle grid and retention, and that no old run owns the ID. Setup generates isolated identities and reads back the initialized testnet contract. Keep the contract ID, upload, deployment, initialization and signer-setting hashes.
2. At 18:00 open the market. Record the exact question, rules file, simulated quote, minimum and submitted trades. The runner executes both buys immediately. Record its output before switching to the application. Never submit a second order for a retake. Trading locks at 18:55.
3. At 19:00 capture the BTC/USD observation for 13:30 UTC. If the feed has not published it yet, wait and check again. Never substitute a nearby price. Propose only on this designated instance. Confirm digest integrity, disagreement with the rule, original proposal event, evidence event and a recorded proposal time.

```powershell
# Morning, only after approval
./scripts/valantyr-testnet.ps1 -Step setup -Run full-orbit -Overnight
./scripts/valantyr-testnet.ps1 -Step status -Run full-orbit -Overnight

# Separate terminal for the live market route /market/0
node scripts/valantyr-web.mjs full-orbit dev

# 18:00 IST
./scripts/valantyr-testnet.ps1 -Step open -Run full-orbit -Overnight

# After the 19:00 IST observation is available
./scripts/valantyr-testnet.ps1 -Step propose -Run full-orbit -Overnight
./scripts/valantyr-testnet.ps1 -Step status -Run full-orbit -Overnight
```

During capture the live market route uses the new contract. The homepage stays on the explicitly labeled P1 archive until the new replay has passed. Keep the archive and live route clearly labeled.

## Day 2 · 28 December

1. At 08:30 check proposal time, ledger status, stored file and actual feed horizon. At 09:00 challenge if still Proposed. If already Disputed, recover the actual signed dispute transaction and verify the disputer before continuing. Never manufacture a second challenge or placeholder receipt. An unexpected signer needs a separate audit and the scripted balance equation may no longer apply.
2. Between 10:00 and noon authorize the correct outcome using the two test signers. The runner takes snapshots before and after claims. Expect no change in the receipt. Confirm the winner and actual received amount rather than copying P1 numbers.
3. By noon archive the signed actions and fresh oracle comparison. Run `--archive` once, then verify offline. Leave media production paused.

```powershell
./scripts/valantyr-testnet.ps1 -Step status -Run full-orbit -Overnight
./scripts/valantyr-testnet.ps1 -Step challenge -Run full-orbit -Overnight
./scripts/valantyr-testnet.ps1 -Step resolve -Run full-orbit -Overnight
node bots/shared/scripts/replay.js full-orbit --archive
node bots/shared/scripts/replay.js full-orbit
# Separate process after archive verification. Use the same selection at build and start.
$env:VALANTYR_REPLAY_RUN = "full-orbit"
node scripts/valantyr-web.mjs full-orbit build
node scripts/valantyr-web.mjs full-orbit start
```

## Stop conditions

- The deadline is the **actual proposal ledger timestamp + 86,400 seconds**. The observation expires relative to **the oracle tick**, independently of proposal time. With 24-hour retention and an immediate proposal, both limits are around 19:00 IST on 28 December. The 09:00 challenge has ten hours of headroom, but a noon archive has only seven. Recheck live retention. Missing or changed evidence, a wrong feed point or a different contract requires investigation before further signing.
- If a transaction times out, read its printed hash and resulting ledger state before retrying. If finalization already won the race, report what happened. Never relabel an uncontested result as an arbitration.
- If a new capture fails, use the complete P1 set with the short window disclosed. No secret material belongs in Git or an upload.
- At 18:00 test the approved candidate from a fresh extraction, compare hashes, captions, disclosure and links. The local package script deliberately includes only P1 and the original rehearsal. A new overnight public candidate requires a separately reviewed file list, matching receipts and owner approval. Aim to submit by 23:59 IST. No upload, registration or submission is automatic.
