# Reproducible validation

Use Node 22.14 or later in the 22 series, npm, Rust 1.90.0 with `wasm32v1-none`, Stellar CLI 23.1.4 and PowerShell 7. Run from the repository root. Keep the original deployment settings untouched. No wallet, private keys, Supabase or notifications are needed to replay the archived run.

## Worker reliability and hosted checks

The [five-market release check](worker-recovery.md#five-market-release-check--26-december-2026) covers all 43 events, 38 transactions and 14 public record files on the local production build against Mumbai. The figures below describe earlier, narrower checks.

See [market 3 with Varial](market-3.md) for the later native wallet run, signed trade receipts and the limits of its liquidity coverage.

[Market 4](market-4.md) verified the admin seed payout and hosted settlement history. The native wallet disconnected before the deposit.

[Market 5](market-5.md) covers the new native Varial rehearsal, including signed trades, liquidity deposits and withdrawals, and the updated wallet-session checks.

[Market 6](market-6.md) is the open judge market. The [market operator guide](market-operator.md) documents independent testnet listing and indexer operation.

The [recovery guide](worker-recovery.md) covers the Mumbai testnet database, local indexer, keeper checks, native Varial verification and rollback. The baseline check covers 29 events across 26 transactions. Including the separate market 3 check brings the total to 38 events across 34 market transactions. Run `node bots/shared/scripts/check-p1-workers.js` for the isolated Stellar read. On the configured Windows host use `pwsh -NoProfile -File scripts/valantyr-hosted.ps1 verify` for the hosted read. Compare the full digests.

## Frozen release and frontend checks

The [P1 freeze](freeze.json) pins the normalized Rust and Cargo sources and 45,237-byte optimized WASM. Run `node scripts/valantyr-preflight.mjs` with the optimized binary, or `node scripts/valantyr-preflight.mjs --source-only` from a fresh source checkout. Both replay P1. Source-only mode skips the binary comparison. Neither sends a transaction.

Start with the [market 2 testnet audit](wallet-2.md) for the connected wallet run, all 11 public transactions, 12 indexed events and three payouts. Run `node bots/shared/scripts/verify-wallet-run.js` to check its saved records. The optional `--live` flag also verifies each transaction against Stellar RPC while available. The [preliminary checks](connected-wallet.md) describe the earlier read-only session and local WASM rehearsal.

The suite contains 22 contract tests, 71 shared tests, 4 watcher tests and 29 frontend tests. All 126 tests, frontend lint and the P1 integrity check passed in the 26 December release validation. The contract suite ran in an isolated copy of the frozen release. No contract source was changed for the frontend. The web tests reject changed bytes, a mismatched contract or market, and a stale observation. The final raw price unit decides a threshold comparison even beyond JavaScript's safe integer range.

In the local production app, the challenged example reported matching files with a contradictory proposal. The uncontested example reported matching files and outcome. The new browser tests exercise network selection, exact market IDs, the lock boundary, both archive matches, listing validation and raw payout rounding. That earlier run did not include extension signing or a database migration. The later hosted checks are recorded above. Use the [launcher](../../../README.md#run-the-testnet-demo) to avoid changing persistent network settings.

In an earlier extracted review copy, both lockfile installs, all 61 JavaScript tests, P1 live replay and the production build passed on 23 December IST. The Trezor plugin reported a peer dependency mismatch with Stellar SDK 16. Hardware-wallet support remains unverified. Recording is paused. The current review bundle excludes drafts.

## Start with the archived trail

```powershell
npm --prefix bots/shared ci
node bots/shared/scripts/replay.js p1
# Optional earlier deployment.
node bots/shared/scripts/replay.js rehearsal
```

Look for agreement **false** followed by corrected settlement for market 0 and agreement **true** for market 1. Compare transaction identifiers with the [P1 ledger report](p1.md) or, for `rehearsal`, the [rehearsal manifest](runs/rehearsal.json). The P1 verifier also checks event order and XDR types, the resolution ledger and time, and the receipt captured on both sides of claims. To verify against a still-available public ledger, append `--live`. The live check deliberately fails when RPC transaction history or the exact historical price has expired. Reproduce from a new run when necessary. The account names identify roles, not separate people.

The offline verifier checks signed transaction envelopes, sources, actions, contract identity, order minima, raw rules, evidence bytes, outcome comparison, replayed resolutions and the archived balance equation. It trusts the local snapshot for execution success, price and balances. An envelope alone cannot prove ledger inclusion. A malicious replacement of an entire archive is possible. Compare the contract address, hashes and ledger with an independent source. Online mode asks the public RPC again. Production should retain a separate historical archive.

## Local build and checks

```powershell
Push-Location contracts/orakel-contracts/contracts/prediction-market
rustup target add wasm32v1-none
cargo test --locked --all-features
cargo build --locked --release --target wasm32v1-none
stellar contract optimize --wasm target/wasm32v1-none/release/orakel_prediction_market.wasm
Pop-Location
npm --prefix bots/shared test
# Watcher tests use the shared install above.
npm --prefix bots/watcher test
npm --prefix frontend ci
npm --prefix frontend test
npm --prefix frontend run lint
npm --prefix frontend run build
```

Run install commands in a fresh checkout. Google Fonts may require network access during the Next.js build. Rust tests cover both paths using ledger time controls. See [accounting](../06-protocol/mathematics.md), [operator trust](../09-privacy-security/threat-model.md) and [testnet costs](measurements.md).

## View the existing web client against this instance

```powershell
$r = Get-Content docs/valantyr/12-validation/runs/p1.json -Raw | ConvertFrom-Json
$env:NEXT_PUBLIC_STELLAR_NETWORK = "testnet"
$env:NEXT_PUBLIC_ORAKEL_CONTRACT_ID = $r.contract
$env:NEXT_PUBLIC_TEST_USDC_SAC = $r.token
$env:NEXT_PUBLIC_TEST_ASSET = "VUSD"
npm --prefix frontend run dev
```

Open [market 0](http://localhost:3000/market/0) and [market 1](http://localhost:3000/market/1). Some legacy labels assume USDC. This deployment uses a valueless seven-decimal test asset. Set public variables **before** building. The P1 timeline reads the market and stored receipt from Stellar together. An indexer populated for this contract supplies transaction links and trade history. The replay CLI works independently. Evidence downloads use local copies at build or server runtime. The preset mainnet and old testnet contracts retain the old ABI.

## Fresh testnet run

Only the isolated runner writes to Stellar testnet. Use a **new run ID** each time. The supplied wrapper encrypts a fresh random seed with Windows DPAPI under ignored `target/valantyr-testnet`. Keep it available for the same profile until claims finish. This separation is for a disposable rehearsal only. Do not reuse these identities for other purposes. The Node implementation ignores application secrets and enforces the Stellar testnet passphrase.

```powershell
$run = "review-" + (Get-Date -Format yyyyMMddHHmmss)
./scripts/valantyr-testnet.ps1 -Step setup -Run $run
./scripts/valantyr-testnet.ps1 -Step open -Run $run
./scripts/valantyr-testnet.ps1 -Step status -Run $run
# Wait for the printed UTC observation plus one feed publication interval if needed.
./scripts/valantyr-testnet.ps1 -Step propose -Run $run
./scripts/valantyr-testnet.ps1 -Step challenge -Run $run
./scripts/valantyr-testnet.ps1 -Step resolve -Run $run
# After the honest market proposal time plus 900 seconds, with a ledger margin
./scripts/valantyr-testnet.ps1 -Step finalize -Run $run
node bots/shared/scripts/replay.js $run --archive
node bots/shared/scripts/replay.js $run
```

Each run generates receipts in `runs`, proposal mappings in `receipts`, plus `criteria` and `evidence`. Preserve exact bytes. Use `--archive` once, only after completion. If an invocation times out, first query its printed transaction hash and read the market. Never repeat funding or a trade blindly. The runner skips confirmed operations. If interrupted after confirmation but before saving derived fields, reconstruct the record from the confirmed transaction and pre/post balances before resuming. A fresh reset invalidates old accounts and storage.

The test issuer and admin initially receive Friendbot funding. Setup adds test trustlines, issues VUSD, creates a threshold account, uploads the optimized contract, extends its TTL, initializes it and checks the stored configuration. The runner simulates each buy and signs an explicit minimum. For a manual preview with a separate funded CLI identity, supply actual market and account values. Never import the disposable DPAPI seed into another tool.

```bash
stellar contract invoke --id "$CONTRACT_ID" --source "$TRADER" --network testnet --send=no -- buy \
  --market_id "$MARKET_ID" --from "$TRADER_ADDRESS" --buy_yes \
  --amount_in 200000000 --min_shares_out 0
```

Consult the built contract's argument help before running a CLI preview. The verified demonstration uses the equivalent SDK simulation and a separately signed buy.

## P1 checks on 23 December IST

22 Rust tests, 49 shared tests, 4 watcher tests and 4 frontend tests passed. The release WASM, TypeScript check and production build succeeded. ESLint reported 12 warnings and zero errors. Without Supabase the production page showed the corrected outcome, resolution ledger, arbiter and original LP payout. Both market pages and all four evidence and criteria downloads returned HTTP 200. Download hashes matched. See [the P1 verification record](p1.md) for ledger references, trust assumptions and replay instructions.

## Original rehearsal checks on 22 December

| Check | Result and boundary |
|---|---|
| Contract | 20 passing Rust tests. Includes separate creator and admin authorization, authorized arbitration, duplicate claims, two-sided sell rounding and LP order across all outcomes. Release build succeeded. |
| Automation | 45 shared Node tests and 4 watcher tests passed. Separate signed testnet actions exercised shared decisions. No production daemons or Telegram channels were started. |
| Frontend | 3 Node tests passed. TypeScript and production build succeeded. ESLint passed with 12 warnings. Both market HTTP pages and all four record downloads returned 200, and each downloaded digest matched. Wallet-extension signing and a live Supabase migration were not exercised. |
| Reproduction | Local Git clone with pending implementation overlaid, clean lockfile install of shared dependencies, offline receipt replay, all 52 JavaScript tests, and local documentation links verified. Public Git hosting needs an authorized commit and push before independent remote cloning. |
| Testnet | 24 confirmed operations in the receipt file. The audit verified 15 market-action envelopes, threshold signatures on the arbitration call, both oracle observations and all terminal balances against public RPC. Setup transactions are referenced in the run file. |
| Media | Paused until the app is ready. The saved evidence and receipts are available independently. |

## Feasibility commands

The hello path used `stellar contract init target/hello-cached`, the existing SDK version and lockfile, `cargo build --offline --manifest-path target/hello-cached/Cargo.toml --release --target wasm32v1-none`, then `node bots/shared/scripts/hello-testnet.js target/hello-cached/target/wasm32v1-none/release/hello_world.wasm`. This path creates a testnet contract. The generated lab is intentionally absent from public source. Use the market deployment instructions above for the reproducible product.

For a later isolated experiment build `docs/valantyr/12-validation/spikes/ml-dsa/Cargo.toml` with SDK 30 or run `cargo build --target wasm32v1-none --release --manifest-path examples/confidential/compliant-token/Cargo.toml` in the official OpenZeppelin v0.8.0 tree. These are attempted build commands. See [the capability matrix](../07-stellar/protocol-support.md) for failed gates.
