# Full Orbit submission desk

**Valantyr · Every outcome has a record.** An administrator lists a binary market. Participants trade on Stellar. A bonded proposal commits to the exact file behind an outcome. A separate watcher account detects a mismatch, and the arbitration account corrects it. A trader can then trace the final payment all the way back to the stated rule.

## Current review candidate

[Live testnet app](https://orakel-one.vercel.app/) · [Compare both markets](review.html) · [P1 receipts](../12-validation/p1.md) · [Market 5 validation](../12-validation/market-5.md) · [Entry draft](entry.md) · [Judging criteria](../01-hackathon/eligibility-scoring.md)

The frozen P1 release uses a 900-second dispute window. Open the two records without a wallet, replay them locally and compare the proposed decision with the archived price. The planned 24-hour run has no receipts. No overnight job is scheduled.

Run `./scripts/valantyr-package.ps1` in the source checkout with PowerShell 7, Git, the verified optimized binary and the shared Node dependencies installed. It checks the freeze and replay, collects source and public evidence through an allowlist, checks common secret patterns, creates a new local ZIP under `target` and verifies every entry against `SHA256SUMS`. It never uploads files. Review that list manually before approving release. The P1 ZIP omits environment files, test credentials, Git history, dependency folders and live operator checkpoints. It excludes video drafts, scene sheets, production scripts, calendars, logs and the incomplete July market record. A public source repository is a separate deliverable.

## Release status and remaining work

1. The testnet app was promoted to the existing production domain. Desktop/mobile QA, native Varial trading and liquidity, both payouts, the signed profile, 126 automated tests, 49 indexed transactions and all 16 public evidence/criteria files were verified.
2. The 141-second narrated walkthrough using captured deployed screens and verified transaction records is published as a [GitHub release asset](https://github.com/aditya-17-eth/Orakel/releases/tag/valantyr-full-orbit-testnet-2026). The uploaded video digest matches the reviewed local export.
3. The six historical markets are settled. [Market 6](https://orakel-one.vercel.app/market/6) is open for judge trading until January 3, 2027 at 11:59 UTC. Its creation event, public rule and starting liquidity are verified. The local indexer is running with scheduled restarts, and the Windows host must remain awake and online.
4. The [final source revision](https://github.com/aditya-17-eth/Orakel/tree/50219392c6afbb62d6c983b1d10e58bcd4ae5a6a) is public, with the verified source and open-market records on the dedicated release branch. Confirm the official rules and reuse disclosure, and obtain the owner's authorization before submitting the entry.

Target 28 December 23:59 IST. Official cutoff 30 December 01:30 IST, equivalent to 29 December 20:00 UTC. This leaves 25 hours and 31 minutes. Treat 29 December as contingency only. A local receipt, draft or video is not portal confirmation.

## Disclosure copy

Built on the pre-existing Orakel market and bot stack. Full Orbit work adds proposal evidence binding and replay, exact-price criteria, invariant and liability repairs, better quote and event handling, and independently checkable testnet receipts. This is a solo rehearsal using test assets. The multisig threshold is real and its keys are managed by one operator. The price source, active challenges and arbiter remain trust dependencies. No real-money product, audited release, private trading, UMA deployment or CCTP funding is claimed.
