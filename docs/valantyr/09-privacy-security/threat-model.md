# Trust boundaries and failure response

The contract validates authorization, state transitions, bonds, integer arithmetic and a nonzero commitment. It neither retrieves the file nor decides what is true. A public price source can be wrong. A watcher reading the same source independently detects mismatches with that source, not corruption of the source itself.

| Risk | Control and verification | Remaining exposure and action |
|---|---|---|
| Public initializer or wrong address | Fresh deployment, read back executable hash, admin, token and arbiter before creating a market | An initializer can be front-run. Abandon a mismatched deployment. Require atomic deployment and initialization before production. |
| Unavailable or rewritten bytes | Commit SHA-256 over UTF-8 with final LF. Keep content-addressed copies and independent backup. | A digest cannot recover lost bytes. Request the original and compare against the contract. Keep watchers checking the price. |
| False but well-formed proposal | Independent call at the exact tick, bonded challenge, visible arbitration | No active watcher means a false result can finalize. A larger position can outweigh a fixed bond. Size bonds and caps together. |
| Missing price | Skip, retry, alert, preserve RPC observations and outage duration | Escalate at one hour. After six hours a human reviews a possible VOID. No synthetic price, automatic VOID, deadline extension or unbonded refund. |
| Correlated keys | Demo uses separate accounts with real 2-of-3 Stellar thresholds | One local operator controls all disposable signers. Production requires independent custody, rotation, emergency availability and approval records. |
| Deadline, feed or storage expiry | Monitor ledger clock, oracle retention and entry TTL. Archive the observation promptly. | Keep a copy before retention ends. TTL restoration and testnet resets can interrupt service. Review before funding or promising uptime. |
| Indexer gap or RPC timeout | Scope cursor by network and contract. Use deterministic event keys and idempotent ingestion. | Check transaction status before submitting again. Mark incomplete history and restore from an archive if the RPC no longer covers it. |
| Secret disclosure | Public files contain public keys, signed public operations and prices. Local test keys remain encrypted with Windows DPAPI outside tracked paths. | Do not commit environment files, key material or debug logs. Keep contact details, identity and off-chain evidence with personal data out of immutable storage. |

## Privacy experiment boundary

Transparent Stellar balances, addresses, bonds and event history remain visible. A confidential transfer example would still leave allocation, timing, wallet linkage and AMM behavior to analyze. Before claiming private trading, specify the observer, commitments, proof statement, supply conservation, audit rights, witness recovery, cancellation and redemption. A post-quantum signature verifier would cover a separate authorization problem. It would not conceal positions or replace existing wallet signatures.

## Incident checklist

Stop affected automation, confirm the network and executable, save transaction and ledger identifiers, compare public rules with the raw feed, and calculate challenge time remaining. Escalate to an independent operator while the challenge is open. Keep existing withdrawal and resolution paths available. Reconcile all token movements, record user impact and publish a corrected incident record after authorization. Preserve the original evidence.
