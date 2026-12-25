# Full Orbit submission desk

**Valantyr · Every outcome has a record.** An administrator lists a binary market. Participants trade on Stellar. A bonded proposal commits to the exact file behind an outcome. A separate watcher account detects a mismatch, and the arbitration account corrects it. A trader can then trace the final payment all the way back to the stated rule.

## Current review candidate

[Compare both markets](review.html) · [P1 receipts](../12-validation/p1.md) · [Entry draft](entry.md) · [Release audit](../03-orakel-audit/release-audit.md) · [Judging criteria](../01-hackathon/eligibility-scoring.md)

The frozen P1 release uses a 900-second dispute window. Open the two records without a wallet, replay them locally and compare the proposed decision with the archived price. The planned 24-hour run has no receipts. No overnight job is scheduled.

Run `./scripts/valantyr-package.ps1` in the source checkout with PowerShell 7, Git, the verified optimized binary and the shared Node dependencies installed. It checks the freeze and replay, collects source and public evidence through an allowlist, checks common secret patterns, creates a new local ZIP under `target` and verifies every entry against `SHA256SUMS`. It never uploads files. Review that list manually before approving release. The P1 ZIP omits environment files, test credentials, Git history, dependency folders and live operator checkpoints. It excludes video drafts, scene sheets, production scripts, calendars, logs and the incomplete July market record. A public source repository is a separate deliverable.

## Remaining decisions

1. Review the packaged app on desktop and mobile. Check the disconnected wallet, server errors and each evidence file. Before a real launch, test signing and cancellation with the intended wallet on testnet.
2. Keep [the operator plan](overnight.md) paused. Record a new video only after the whole app is ready. Retain existing media locally.
3. Check portal requirements and public links, confirm the reuse disclosure and obtain explicit permission before publishing or submitting.

Target 28 December 23:59 IST. Official cutoff 30 December 01:30 IST, equivalent to 29 December 20:00 UTC. This leaves 25 hours and 31 minutes. Treat 29 December as contingency only. A local receipt, draft or video is not portal confirmation.

## Disclosure copy

Built on the pre-existing Orakel market and bot stack. Full Orbit work adds proposal evidence binding and replay, exact-price criteria, invariant and liability repairs, better quote and event handling, and independently checkable testnet receipts. This is a solo rehearsal using test assets. The multisig threshold is real and its keys are managed by one operator. The price source, active challenges and arbiter remain trust dependencies. No real-money product, audited release, private trading, UMA deployment or CCTP funding is claimed.
