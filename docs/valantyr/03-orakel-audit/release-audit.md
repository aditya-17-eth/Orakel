# Valantyr P1 release audit · 23 December 2026

**Local review only.** Keep P1 frozen. Publishing, signing new transactions, removing files and changing tracking each require owner approval. Video production is paused until the app is ready.

## Intake before frontend changes

Base `61f7eead857dec4b4900d64365c3851bfa033ed0`. The worktree contained 67 modified tracked files and 89 new files, none staged or deleted. The 156 paths comprised 16 contract paths (including 14 regenerated snapshots), 25 bot paths, 45 frontend paths, 58 docs, six scripts, one migration and five root or CI paths. A checkout of HEAD alone cannot reproduce this worktree.

* `git diff --check` passed. The pattern scan of changed text found no Stellar seeds, private key headers, JWTs or common service tokens. This is a limited screen. Review the actual file manifest before sharing. Root and frontend local environment files, DPAPI keys and non-Valantyr private docs are ignored. The Valantyr docs folder is visible to Git. Keep private notes elsewhere.
* `node scripts/valantyr-preflight.mjs` matched normalized contract sources and optimized WASM `9d7afc4f0f7546c5756f735839b92e0d37b69775a47e72017be6315186f6426a`. Offline P1 replay checked both paths including stable receipts at ledgers 6388967 and 6389148. This does not prove current RPC availability.
* The two large files were local MP4 drafts. The two modified bot error logs and the tracked output logs may contain operator data. Exclude all of them from the review bundle. Never stage the entire worktree.

## Dependency review and rollback

| Finding | Risk and dependencies | Disposition and reversal |
|---|---|---|
| Normal testnet UI uses the original Orakel preset while the launcher uses P1 | High. Numeric market IDs collide. Market reads, token balances, activity and the leaderboard must address the same deployment. | Default the browser and API to P1 with its VUSD token. Keep explicit legacy selection and the mainnet preset. To restore the original testnet set `NEXT_PUBLIC_ORAKEL_CONTRACT_ID=CCSSW2PLSWIF67GPHUUK64LBSPAPVL3PZH2OEZWCCQIGUUN475ZH55UY`, clear test asset, SAC and admin overrides, rebuild and restart. Bots have independent settings. Check them separately before enabling a writer. |
| July `docs/adversarial-run.json` contains placeholder hashes | Medium. The optional historic API and whitepaper can display an unrelated market. | Omit from the package and suppress incomplete or mismatched records. Keep the original file. A future approved deletion would only affect this optional archive once readers handle absence. Restore its bytes from the base commit if needed. |
| Historical criteria, original deployments and event rows | High. Seeding scripts read criteria, legacy links and account history depend on them. Public ledger history cannot be erased. | Preserve all. Scope every indexed query to its contract. Never truncate shared tables. A separate DB migration would require a row inventory, dependency review, restorable backup and approval. |
| Rehearsal and P1 evidence, receipts and signed actions | High. Replays use exact bytes and CI exercises both deployments. | Keep both archives. Link current markets only to receipts matching their deployment, market and evidence. The old rehearsal is separate from the Orakel seed data. |
| Optional indexer, logs and draft media | Medium. Missing activity is different from zero activity. Draft captions, film scripts and calendar entries are coupled to old recordings. | Provide a functioning unindexed path. Use an allowlist for local packaging. Preserve original files and Git tracking. Resume production only after a new app review. |

## Before external release

1. Run the frozen preflight, both offline replays, browser tests, lint and production build. Check mobile and desktop, unavailable RPC and disconnected wallet states.
2. Generate a new local review archive with `./scripts/valantyr-package.ps1`. Inspect `SHA256SUMS`, extract to an unused directory and repeat the checks without local configuration. This archive is a review subset, not a git clone or a deployment backup.
3. Review the staged paths manually if a future release is approved. Keep prior media, local logs, credentials and temporary runs private. Verify any portal requirements and obtain separate permission before publication.

## Frontend review

* P1 is now the testnet default. Explicit legacy and mainnet selection have separate regression cases. Both real markets loaded in the browser. Filtering for open markets returned no matches. Searching for #0 returned just the overturned market.
* The local production build showed a matching receipt for each live market. The browser compared both file pairs. Market #0 showed a NO proposal contradicted by the price and a final YES. Market #1 showed a YES proposal in agreement with the price. The recorded trader received 38.8232247 VUSD in each case.
* The refreshed test suite has 51 shared, 4 watcher and 13 frontend tests. Frontend lint runs with zero warnings allowed. The frozen Rust suite was not rerun because its snapshots are tracked.
* Unverified operations include signing with an extension or hardware wallet, sending a new trade and migrating a live indexer. The saved markets have already settled. P1 listing validation checks the question, timestamp, amounts and digest format. The operator must still publish the canonical criteria and verify their exact hash before creation.
