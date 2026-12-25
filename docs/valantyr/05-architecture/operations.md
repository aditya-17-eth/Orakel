# Runtime architecture and deployment boundary

```mermaid
flowchart LR
    UI[Wallet and web quote] -->|simulate and sign| S[Stellar market]
    A[Admin and creator] -->|rule digest| S
    O[Reflector] --> K[Keeper]
    O --> W[Watcher]
    K -->|bytes| R[Public record copies]
    K -->|bond and commitment| S
    W -->|challenge bond| S
    F[Finalizer] -->|uncontested elapsed window| S
    Q[Arbiter multisig] -->|dispute verdict| S
    S -->|events| I[Indexer]
    I --> D[(Supabase)]
    D --> UI
    S -->|market and token balances| V[Verifier]
    R --> V
    S -->|claims| UI
```

The isolated runner drives the same rule engine through explicitly signed operations. It does not require running daemons, Supabase, a wallet extension or notifications. It records a deliberately incorrect proposal for exactly one selected market. Existing bots keep their independent signing configuration and legacy ABI by default.

## Run an operator deployment

1. Start from the example environment. Set the network, passphrase, RPCs, contract, collateral SAC, oracle, indexer start ledger and `MARKET_ABI=v1` together. Compare the public configuration with the signed deployment. Keep `LIE_MODE=false` outside the isolated demonstration. Reject old stored market layouts.
2. For a new price market use `bots/shared/scripts/create-market.js` with `--question`, `--category crypto_price`, `--lock`, `--resolve`, `--dispute-window`, `--bond`, `--liquidity` and `--position-cap`. Use the exact question grammar from a [rule file](../12-validation/criteria/). The v1 CLI derives the reference and validates any supplied value. Legacy uses the original CID. The existing web admin form is a legacy workflow.
3. Run keeper, watcher and finalizer with separate accounts, balances and permissions. Archive the rule before funding. Keeper stores the evidence before signing. Make the file available to the website or redeploy with a current evidence directory. A digest does not upload a file. Optional Pinata requires configured credentials and successful pinning. No CID is claimed for the rehearsal.
4. Use the indexer for display only. Apply [the optional index migration](../../../supabase/migrations/004_history_keysets.sql) in a reviewed environment. The web history query filters contract and topic before the row limit and breaks ledger ties by event ID. A database outage must not decide a market.
5. Rehearse the live checklist before allowing a long window. Keep the historical quote for the full challenge period. The December demo window equals the observed feed retention. The last minutes of that window are too late to rely on a fresh historical lookup.

## Receipt-aware clients

Use `MARKET_ABI=v1` for both evidence-enabled deployments. The original v1 deployment has a numeric proposal and market commitment. P1 also emits an `evidence` event and stores a per-market resolution receipt. New rehearsal manifests specify `settlementVersion: "p1"`. The archived original is recognized by its exact WASM hash.

- The web market detail query reads both persistent keys, `Market(id)` and `Receipt(id)`, in one RPC request. It matches keys explicitly because an entry can be absent. Listings keep the single market read. The UI checks the receipt's market, proposal, result, addresses and amounts before showing its ledger, initial pool payout and arbiter. Missing receipts remain compatible with older markets.
- The indexer stores the new evidence event's bytes as lowercase hex in the existing JSONB data field. Its distinct event ID prevents collisions with the proposal. The timeline checks the transaction, ledger and digest after filtering on deployment and market ID. Numeric outcomes retain the original encoding. No additional table or migration is required.
- Preserve the raw signed envelopes, typed event values, evidence bytes and receipt snapshots in the audit run. An offline reviewer can check their agreement and the original signatures. RPC confirmation is independent evidence of inclusion while network history remains available.
- If the web app or indexer fails, query the receipt through the contract and check the market directly. Do not reconstruct an arbiter address or timestamp from current configuration. Deployments without P1 must keep their original archives for this information.

## Monitoring signals

Check proposal age, seconds to challenge expiry, feed timestamp and precision, pending transaction hashes, actor funding, overdue disputes, storage leases, indexer checkpoint lag and evidence retrieval. Treat missing records, source mismatches and signature failures as separate incident types. Obtain the original bytes before asserting that tampering occurred.
