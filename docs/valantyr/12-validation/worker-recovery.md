# Keeper and indexer recovery

The initial read-only check ran on 25 December 2026 IST on the frozen P1 testnet deployment. The indexer runs locally against hosted Supabase. The keeper ran in read-only check mode. No new Stellar transaction was submitted.

The later [market 3 run](market-3.md) verified native Varial signatures and nine more events across eight transactions. The combined comparison covered 38 events across 34 market transactions. The earlier connection checks below describe the state before this run.

## Five-market release check · 26 December 2026

The production build running on loopback against Mumbai returned 43 events across 38 transactions for markets 0–4. The five timelines had 9, 8, 12, 9 and 5 events and the charts had 2, 2, 3, 3 and 0 trades. Two ranked accounts returned portfolio activity. Fourteen criteria and evidence downloads matched their SHA-256 filenames. The 29-event digest below covers only the original three markets.

The signed-out browser check exercised both homepage outcomes at 1360 and 390 pixels, a dark desktop view, and retries after simulated HTTP 503 responses on rankings and market 0 history. It did not sign transactions. The public deployment still returned unavailable history and a failed leaderboard at the audit. The former project hostname failed DNS locally. Check the deployment settings and server logs before attributing the public failure to that hostname.

### Reproduce locally

Use the existing Windows credential and a clean P1 build. The preview binds to loopback. No key is needed at build time.

```powershell
node scripts/valantyr-web.mjs p1 build
pwsh -NoProfile -File scripts/valantyr-hosted.ps1 preview -Port 3681
# In another terminal
node scripts/valantyr-check-site.mjs http://127.0.0.1:3681
pwsh -NoProfile -File scripts/valantyr-hosted.ps1 catchup
pwsh -NoProfile -File scripts/valantyr-hosted.ps1 health
```

The check command targets this five-market snapshot. Additional accounts or claims call for a fresh comparison. The catchup command needs an existing scoped checkpoint and the exclusive writer lock. It only advances the local cursor through empty pages. Pending events stop it before database writes. Do not reset the checkpoint. Review missing history and obtain approval for an actual sync.

Two read-only passes reached ledgers 6,455,368 and 6,455,372 without new events. A heartbeat in mode check or sync records one pass. Only mode watch with fresh advancing ledgers supports a claim of ongoing operation. The worker rechecks database access every minute, reports incomplete backfills as unhealthy and flags a stationary tip after at least 90 seconds or three polling intervals, whichever is longer.

### Production handoff

Use a dedicated server secret for the Mumbai project in `VALANTYR_SUPABASE_SECRET_KEY` on the P1 deployment. Set it in the hosting provider's private environment settings only. Never use a public prefix, commit a key, or paste one into chat. The server pairs this setting exclusively with the Mumbai origin. Without that setting, an existing matching server URL and key or a loopback database can still be used. A foreign hosted URL fails closed for P1. Other contract deployments keep their own configuration. A configured read failure returns HTTP 503. Missing configuration is reported separately.

Before release review the exact revision, all market 4 JSON files and frontend artwork. Obtain approval before changing production settings or deploying. Repeat the site check with the authorized deployment URL, inspect both settlement histories and confirm no secrets appear in responses. If verification fails, retain the last known working revision and configuration for rollback.

## Safe checks from the repository root

Use Node 22 with the dependencies in `bots/shared` installed. The first three checks work offline. The fourth reads Stellar and Reflector. The fifth runs on the configured Windows machine and queries the hosted P1 interval through the Supabase REST API.

```powershell
node scripts/valantyr-preflight.mjs --source-only
node bots/shared/scripts/verify-wallet-run.js
node --test bots/shared/test/recovery.test.js
node bots/shared/scripts/check-p1-workers.js
pwsh -NoProfile -File scripts/valantyr-hosted.ps1 verify
```

The worker diagnostic overrides the contract, RPC hosts, ABI and network for its own process. It clears signing, notification, Pinata and database credentials for that process. It checks the keeper scan and feed metadata and replays Stellar events into memory. It then starts a new indexer pass with the same cursor. The archive comparison stops at market 2’s final claim so later markets cannot change this test. An RPC with pruned history needs a source covering the original ledgers.

Both online checks reproduce the SHA-256 of the same 29 records. They sort by ledger and event ID, convert close times to UTC, and serialize event ID, transaction hash, close time, contract ID, name, topics, data and ledger in that order using two spaces and a final LF. The pinned digest covers the complete archived interval. The receipt comparison also checks proposal evidence and market references independently. A passing historical check does not prove that a worker is running.

## Evidence from this run

| Check | Observed result |
| --- | --- |
| Keeper | Three markets scanned and zero eligible. No signing or notification. |
| Reflector | BTC supported, 14 decimals and a 300-second grid. This check does not substitute a later BTC tick for an expired observation. |
| Stellar and Supabase | The live RPC scan through ledger 6,425,506 matched the REST digest. A later hosted sync reached 6,425,507 without replaying any rows. |
| Failure injection | A failed schema read, interrupted upsert, full page at the tip, empty windows, corrupted and foreign cursors, missing history and lost proposal acknowledgements were exercised offline. The mock RPC saw zero submissions after a failed journal write and one after a simulated lost response. |
| Deployment | P1 sources and optimized WASM matched the [freeze manifest](freeze.json). Only the new index database received schema changes. No new market, keeper signature or application deployment. |

## Mumbai project and local worker

[Valantyr testnet](https://supabase.com/dashboard/project/wjgrcwrzolutluwdinwn) is in `aditya-17-eth's Org`, region `ap-south-1`. The quoted cost at creation was USD 0 per month on the Free plan. No other project was migrated. This project holds the event index and leaderboard function only. Balances, claims and final decisions stay on Stellar.

| Market | Events | Unique transactions | What the audit checked |
| --- | ---: | ---: | --- |
| [0](runs/p1.json) | 9 | 8 | Incorrect proposal, dispute, arbitration and payouts |
| [1](runs/p1.json) | 8 | 7 | Uncontested finalization and payouts |
| [2](wallet-2.md) | 12 | 11 | Sell, liquidity changes, evidence and three payouts |
| Total | 29 | 26 | Two events share each proposal transaction |

The initial import inserted 29 rows. A second import inserted zero. The worker replayed the same events in pages of 17, 6 and 6 from deployment ledger 6,388,855 and reached ledger 6,425,461. A new process using the saved cursor returned zero more events. In watch mode the heartbeat advanced from ledger 6,425,523 to 6,425,527 with zero failures and zero lag. The database still contained 29 distinct event IDs across 26 transactions. The full REST and Stellar exports matched SHA-256 `b6a4265f70e94243164359cdc9487078f1706911c4692d4e84d0c29897a14301`.

The [applied schema](valantyr-index.sql) is a reference for a new empty event index. Do not run it on the old Orakel database. Row-level security is enabled with no browser policies. The service role has SELECT and INSERT on the event table. The leaderboard runs as the caller. A publishable-key GET was denied with HTTP 401 and database code `42501`. A grant review found no access for anonymous or authenticated roles. The security advisor reported the intentional absence of RLS policies at informational level. Keep the server key private because it may grant access to other project APIs.

### Local operation

Use PowerShell 7 on Windows from the repository root. Install dependencies in `bots/shared` and `frontend`. The launcher pins P1, Stellar testnet RPC and the Mumbai project. It leaves the existing `.env` and `frontend/.env.local` intact. The ordinary web launcher remains independent of hosted storage.

```powershell
pwsh -NoProfile -File scripts/valantyr-hosted.ps1 check
# First setup on this Windows account only. Skip if a credential is already present.
pwsh -NoProfile -STA -File scripts/valantyr-hosted.ps1 setup
pwsh -NoProfile -File scripts/valantyr-hosted.ps1 verify
# Choose sync for one pass or watch for polling. Use only one writer at a time.
pwsh -NoProfile -File scripts/valantyr-hosted.ps1 sync
pwsh -NoProfile -File scripts/valantyr-hosted.ps1 watch
```

Setup verifies an existing server secret against this project's populated archive before saving it with Windows DPAPI. Enter it only in the masked dialog. The encrypted file, cursor, heartbeat and exclusive writer lock are in the ignored `target/valantyr-p1-index` directory. Keep this folder intact. A build cleanup could remove local recovery state. The lock protects this checkout only. Use a single host. The watch process polls every ten seconds and ends when stopped or when the session exits. No scheduled service is installed.

In separate terminals while the worker is running, check the heartbeat and start the loopback app. If the preview is already running, use the audit command alone.

```powershell
pwsh -NoProfile -File scripts/valantyr-hosted.ps1 health
pwsh -NoProfile -File scripts/valantyr-hosted.ps1 web -Port 3676
# From another terminal once Next.js is ready
node scripts/valantyr-index-audit.mjs 3676
```

The API audit checked the three timelines, trade series, evidence digests, claims, 13 trader entries, 3 admin entries and the leaderboard. The trader recorded 7 trades across 3 markets totaling 910,418,146 raw units, or 91.0418146 VUSD. Later markets can increase those totals. The archived markets remain independently checkable.

For rollback, stop the local worker and preview, preserve the cursor and use the original local-only launcher. For a key replacement, confirm which clients use the old key. Verify the new one in a separate checkout before any revocation. Never paste a server secret in chat, a checkout, a URL or a command line. Do not revoke or remove credentials without owner approval.

## Keeper recovery

1. Run a single instance per deployment and signing identity under a process manager with restart on failure. Keep `KEEPER_STATE_DIR` on persistent storage. Its default is `bots/keeper/.valantyr-keeper`. Keep the local evidence and receipts directories persistent too. A second machine needs the same records before any failover. The journal is not a distributed lock.
2. Worker mode checks the read and submit RPC network before scanning. The market count and each eligible market are read anew. An unused oracle cannot block another category at startup. Each eligible asset list is loaded once per scan. A market error marks the heartbeat degraded while the scan continues for other markets.
3. Preserve the exact grid timestamp. A missing sample retries on the next scan. Escalate at one hour and document an outage for manual VOID review at six hours. The worker never substitutes the latest price. A missed observation requires intervention before historical retention expires.
4. For v1 the keeper saves exact evidence bytes, rechecks the open state and rule, and records the signed transaction’s public hash and expiry **before** submission. The journal contains no signed envelope or key. On restart a confirmed hash plus matching on-chain evidence repairs the receipt idempotently. A conflicting receipt blocks recovery. A known failure permits another attempt only on a fresh scan.
5. An unknown result stays pending until the submit RPC’s latest ledger is past the envelope expiry, the envelope’s validity window is retained, and the market is still open. When history has expired, retrieve the transaction from an independent archive and investigate the observed market state. Preserve the journal. A wall clock or one missing response cannot authorize a retry.
6. Use `node bots/keeper/index.js --check` for the configured deployment without signing or sending alerts. Use `node bots/keeper/index.js --health` to inspect a running worker's last heartbeat. Check mode cannot refresh worker health. The plain keeper entry point can sign and publish, so do not launch it for a read-only audit.

## Indexer recovery

* Indexing uses a unique key on contract ID and event ID. The database must acknowledge the entire page before the cursor is flushed to a sibling file and atomically renamed. Replayed rows use conflict-ignore. Counts represent rows processed and may include previously stored rows.
* The checkpoint is scoped by network, contract and a digest of the Supabase origin. For an older checkpoint without that origin, preserve it and configure a fresh `INDEXER_CHECKPOINT_PATH` for a verified backfill. Confirm storage coverage and the first available ledger before enabling writes. For P1 the deployment ledger is recorded under `tx.deploy.ledger` in [the archive](runs/p1.json). Existing environment presets can point elsewhere.
* A corrupt or foreign checkpoint, an out-of-order event, a stalled cursor before the tip and a gap outside RPC retention all halt progress. Do not jump to the first retained ledger. Reconstruct the gap from an archive, verify the event IDs and reconcile the database before resuming from a known checkpoint.
* The RPC scan cursor advances over empty windows. A full page at the tip requires another poll even if every event is in the same ledger. A retry never starts a second concurrent scan.
* Run `node bots/shared/scripts/status.js --worker` from the same working directory and environment as the indexer. Compose checks this health record. A missing, stale or degraded heartbeat is unhealthy. The plain status script checks connectivity separately. The indexer’s one-shot backfill is a **database writer**.

## Monitoring and rollback

Keep a host awake and reachable. Restart a crashed process externally. Continuous passes use jittered exponential backoff capped at 60 seconds. Actual Stellar and database requests are bounded at 15 seconds, Telegram at 8 seconds. Monitor keeper heartbeat age over 180 seconds, indexer heartbeat age over the larger of 90 seconds and three poll intervals, persistent degradation and chain-tip lag. A health check detects failures but does not itself restart an unhealthy container.

For rollback, stop the affected worker, preserve its state directory and logs, reconcile pending keeper hashes and record the last acknowledged event per deployment. Restore the previous application build with its own compatible checkpoint. Recheck the same event range and market state before any writer resumes. No contract change is required. Keep server keys and local runtime state out of Git.

## Legacy configuration and native wallet checks

**Legacy hosted access.** The legacy environment files point to the same project and their server key metadata agrees with the hostname. The project hostname returned `ENOTFOUND` outside the sandbox while both the Supabase parent domain and Stellar RPC resolved. The hosted audit stopped before sending credentials. The connected Supabase organization did not list this project and the project lookup denied access. This does not establish that the project was paused or removed. No other project was used as a substitute.

The original Orakel project belongs to another organization. It remains untouched. The new index was reconstructed from public testnet data. No users, profiles, sessions, faucet requests or private keys were migrated.

A local, Git-ignored snapshot of the P1 interval through ledger 6,414,888 was saved with SHA-256 `b6a4265f70e94243164359cdc9487078f1706911c4692d4e84d0c29897a14301`. It contains only public event records and is intended for recovery if the testnet RPC prunes the interval. Verify the digest and the archived records before any import. The snapshot alone does not establish chain inclusion.

**Wallet picker.** A browser without the extension displayed Freighter with an Install label. Closing the picker originally produced a misleading “Failed to connect” notification. After the fix, the modal closed, both Connect buttons became available again and the portfolio remained disconnected without an error. A unit test distinguishes picker dismissal from other errors sharing the same numeric code. A separate test checks changed, locked or revoked Freighter account responses. The app now checks the active Freighter address during restoration and before signing. The test data for these account changes was simulated.

**Native Varial Wallet.** [Varial’s changelog](https://varialwallet.com/changelog) confirms the extension was renamed from Freighter in 5.50.0. Chrome showed Varial Wallet in the developer profile. The picker now displays Varial Wallet while the adapter retains `freighter` as its session ID and uses `@stellar/freighter-api`. The browser without extensions showed the Install label. In the developer’s native Chrome profile, Varial appeared first with no Install label and opened its own connection dialog for the loopback origin on Test Net. The operator must choose whether to share account details. The connected account appeared in the native browser. After an initial disconnected state on reload, reconnecting returned the same masked account. A direct load of the Mumbai-backed portfolio restored it again. Refresh completed with the Testnet indicator visible. Native rejection, signing and transaction submission were not tested. No personal wallet identifier was recorded. The default development compiler stalled, so the visual check used Next.js in Webpack development mode. No hydration warning occurred on that run. Wallets Kit emitted a styling warning for `easy-in-out` when its picker opened. The [previous signing adapter test](wallet-2.md) covered portfolio changes and paid claims separately.

For an independent check without hosted storage, set `$env:PORT='3676'`, start `node scripts/valantyr-web.mjs p1 dev` and open `http://127.0.0.1:3676/portfolio` in the Chrome profile with Varial Wallet enabled. This launcher disables hosted storage. Use an isolated testnet account. Verify that cancel leaves the app disconnected, an approved connection displays the intended account, reload restores the same account and disconnect clears the portfolio. Never enter wallet recovery material in the app. A connection test requires no transaction or public market.
