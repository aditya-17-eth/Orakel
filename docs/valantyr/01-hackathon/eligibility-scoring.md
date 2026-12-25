# Full Orbit submission checklist

[Official event](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) · [Rules §§2–5](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules) · checked 22 December 2026.

The event runs from 14 December 16:00 UTC to 29 December 20:00 UTC. The portal countdown controls. Aim for 28 December 23:59 IST, 25 hours and 31 minutes early. The entrant must verify age, location, sanctions, affiliation, rights and payee eligibility. Registration, publication and submission require the owner's participation or authorization. The video is optional.

**Predecessor.** [Orakel at 61f7eea](https://github.com/aditya-17-eth/Orakel/commit/61f7eead857dec4b4900d64365c3851bfa033ed0) predates the event. It already had admin creation, an automated market maker, bonded proposals, a watcher, multisig arbitration, claims, an indexer and web UI. It is the baseline for this branch. Only work done within the submission window earns points. Disclose reuse, compare the submitted commit against that baseline and retain original attribution. The rules do not guarantee the organizer's acceptance of a derivative entry.

| Criterion | Points | What to show | How a judge checks it |
|---|---:|---|---|
| Working product | 30 | Create, quote, trade, propose, dispute, resolve and redeem | Rebuild from lockfiles, replay the receipt, open each testnet transaction |
| Innovation | 25 | Commitment to the exact proposer evidence and a reproducible disagreement | Modify a byte, then restore it and recompute the threshold decision |
| Market fit | 25 | A market operator investigating a contested payment and a trader checking the result | Walk through the published rule, source precision, bond redistribution and resulting payment |
| Code quality | 20 | Rounding and liability regressions, ABI compatibility, fail-closed automation | Run Rust and Node tests and inspect the change from the baseline |

Before submission require a public source link, a README with intended users, clean setup, environment names and a start command or live link, and a running Stellar deployment identifiable by contract ID or hashes. Mark simulations, blocked checks, reused work and unfinished features. Confirm public links in a clean checkout. Never present the old placeholder replay as evidence. The judges evaluate the repository at the deadline.
