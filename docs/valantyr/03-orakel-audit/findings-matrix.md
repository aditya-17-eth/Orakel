# Orakel findings and migration record

Baseline 61f7eea, 22 December 2026. Findings describe the original code. Verification results belong in [validation](../12-validation/). This is an internal review.

| Order | Disposition and risk | Baseline observation | Dependencies, migration and rollback |
|---|---|---|---|
| 1 | Repair · high | The sell formula subtracts a floor root. The [regression fixture](../06-protocol/mathematics.md) decreases the reserve product by 5,043,841,443 raw units squared. | Rebuild WASM. Compare the invariant on both sides. Stop new trading on regression and leave exits open. |
| 2 | Repair · high | LP fees enter pool value without entering recorded settlement liabilities. The existing example can end at −9,999,088 raw units of recorded collateral. | Reconcile token balances, trading funds, fees and bonds before and after every redemption. Preserve old markets on their original contract. |
| 3 | Extend · high | Keeper evidence was pinned privately by workflow and only its link went to chat. The proposal has no binding. | New testnet contract, new market field and versioned keeper. Use legacy client only with the old ID. Preserve old event payloads. |
| 4 | Repair · medium | Both reserves are zero after resolution. The price view divides by zero. | Derive post-resolution values from outcome. Legacy reads need the same guard. |
| 5 | Repair · high | BTC criteria use the first later reading, cent rounding and a CoinGecko fallback. The bots floor the time and compare raw integers, with CoinGecko advisory. | New criteria only. Reject inconsistent input and quarantine the market for operator review. Never rewrite old rules. |
| 6 | Repair · medium | History fetches a capped global result before filtering. Unrelated rows can hide activity. | Filter by deployment and market or participant before paging. Verify ordering and same-ledger events. Keep prior schema readable. |
| — | Keep | Admin and creator auth, complete sets, watcher, equal bonds, 2-of-3 Stellar arbitration, wallet flows | Check actual account weights. Existing Rust fixtures use mock auth. An approval mock alone is insufficient proof. |
| — | Contain | The original inversion switch affects all eligible markets. Initialization and admin rotation also require trust. | Isolated testnet demo only. Verify initialized roles before funding. Do not grant new admin powers. |
| — | Review for retirement | Generated bot logs, stale claims in the legacy submission index, preview-only leverage UI | Logs are tracked and two have local edits. Audit consumers, preserve local copies and old links, then request owner approval before removal or untracking. No retirement approved. |

## P1 follow-up

The [P1 validation record](../12-validation/p1.md) links each market action to its ledger transaction and explains how to verify the resulting receipt.

| Risk | Dependency and repair | Verification and rollback |
|---|---|---|
| Unrepresentable deadlines | Check addition at creation and proposal before accepting funds. Dispute and finalize use the same checked arithmetic. | Test the last representable second and a late overflow. Keep the existing ledger unit of seconds. |
| Historical payout or arbiter misreported | Capture a separate immutable receipt at resolution. The mutable market still accounts for claims. | Compare before and after redemptions and after a signer address change. If the new view is unavailable, continue serving original market data without inventing a receipt. |
| Event consumers interpreting a tuple as YES | Keep the scalar proposal. Publish evidence under its own topic. | Pair events within the same contract, transaction and market. Old readers can ignore the additional event. |

The new instance has its own accounts, token, keys and event stream. No legacy deployment is migrated or retired. Roll the reader back by pointing it to the corresponding historical deployment and checkpoint. Keep any remaining claims on the originating contract accessible.

## Release boundary

Leave mainnet, the other worktree, historical criteria, old JSON receipts and local notes alone. Do not import the leverage branch wholesale. It includes unrelated product and schema changes. Bind the client, RPC, token, contract, indexer start ledger and evidence version together. Never deploy this layout over a populated legacy market store.

On failure stop new writers for the affected deployment, record its last successful ledger and reconcile submitted hashes. Restore the previous client settings only for its original contract and checkpoint. Keep any outstanding new-market dispute and claim paths serviced. Changing the client cannot undo a ledger transaction.
