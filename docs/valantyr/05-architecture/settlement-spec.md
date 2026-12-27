# Settlement specification v1

## Trust boundary

The operator publishes a price question and immutable criteria reference before accepting trades. Admin and creator authorize the existing create_market call. The contract holds collateral and bonds. The indexer, website and messaging notifications can be rebuilt from state and events. Losing the evidence file still prevents independent replay. Keep redundant byte-identical copies.

```mermaid
stateDiagram-v2
    [*] --> Open : admin and creator authorize
    Open --> Open : buy or sell before lock
    Open --> Proposed : after resolve time, signed proposal and bond
    Proposed --> Disputed : different signer matches bond before deadline
    Proposed --> Resolved : finalize at or after deadline
    Disputed --> Resolved : arbiter account authorization
    Resolved --> Resolved : claim position or LP once
```

## Contract and client compatibility

- The new testnet ABI is `propose(market_id: u64, proposer: Address, outcome: Outcome, evidence_hash: BytesN<32>)`. Reject a zero digest. No evidence-free overload.
- `Market.evidence_hash` uses `Option<Bytes>` internally for SDK 21’s optional-field conversion. It starts at `None`. The only write takes a nonzero `BytesN<32>` through `propose`. Settlement converts it back to `BytesN<32>` for the receipt and aborts on a malformed or missing commitment.
- Expose the commitment through `get_market().evidence_hash`, empty until proposal. It persists after arbitration and claims. Keep the event topics (propose, market ID, proposer) and numeric event payload (YES 0, NO 1, VOID 2).
- Preserve existing create_market, dispute, finalize, arbiter_resolve and claim interfaces. A versioned deployment selects the ABI. Never retry a rejected v1 proposal without evidence.
- At ledger time equal to proposal time plus the dispute window, challenges are closed. Finalization applies only to undisputed proposals. Arbiter authorization remains necessary after a dispute.

## P1 extension on a fresh deployment

See the [P1 transactions and both receipt snapshots](../12-validation/p1.md). The [four-feed proposal](oracle-median.md) is research for future markets. P1 uses only Reflector.

The ABI of the trading and resolution methods is unchanged. The extension adds one event and one read method. Earlier v1 contracts remain usable with their existing market view and proposal event. Do not infer receipt support from the presence of an evidence hash.

- Use whole Unix seconds for ledger time, including on [Protocol 30](https://developers.stellar.org/docs/learn/fundamentals/stellar-data-structures/ledgers). The contract checks unsigned 64-bit addition at creation using the earliest proposal time and again using the actual proposal time before collecting the bond. An overflow returns `InvalidTimes` (6). A proposal can be disputed strictly before the deadline. At equality only the uncontested finalize path opens. Contract ledger time has final authority.
- The original event remains `(propose, market_id, proposer) → outcome:u32`. Immediately after it, the contract emits `(evidence, market_id) → BytesN<32>` in the same transaction. Correlate by network, emitting contract, market ID and transaction hash. Use distinct event IDs for persistence. Store the digest as 64 lowercase hexadecimal digits. Never feed the bytes to an outcome parser.
- `get_resolution_receipt(market_id: u64) → ResolutionReceipt` reads a separate persistent entry. An unknown ID returns `MarketNotFound` (5). An existing open, proposed or disputed market returns `NotResolved` (18). A resolved market missing its receipt signals an invariant violation. Keep the entry live or restore it from persistent storage when archived.
- Both settlement paths save the receipt atomically with the move to Resolved. There is no receipt mutation method. Claims reduce outstanding pool liabilities. They never modify the initial payout in the receipt.

| Field | Source at settlement |
|---|---|
| market_id, proposer, proposal_time, bond | Original market ID, proposer address, actual proposal time in seconds and escrowed bond per side |
| proposed_outcome, final_outcome, evidence_hash | Two u32 values and the original 32-byte commitment, including when overturned |
| disputer, arbiter | Both absent for ordinary finalization. A dispute records the challenging account and the arbiter address that authorized resolution. Later admin rotation cannot rewrite this address. |
| resolved_at, resolution_ledger | Closing ledger's timestamp in seconds and its sequence number, captured exactly once |
| initial_pool_payout | Pool reserve redemption value plus remaining LP fees in raw collateral units before any claims |

The public transaction record carries the hash and signer evidence. The on-chain receipt attests to the contract's decision. A receipt alone cannot establish whether the price was correct or whether a later payment reached a specific wallet.

## Evidence protocol

1. Validate the question and criteria, including network, contract, category, asset, comparator, exact decimal threshold, oracle, sampling interval and resolution timestamp. Use a fixed UTC grid point for the demo. Compare integers at feed precision. Equality satisfies “at or above”.
2. Require a positive historical price at exactly the selected boundary. Never replace that quote with a newer value. CoinGecko is an alert source only. Retry missing observations. On persistent absence escalate to a human before feed retention expires. A manual VOID proposal must document the failure and follow the same bond, challenge and arbitration process. There is no automatic timeout refund.
3. Save UTF-8 JSON bytes containing a schema version, deployment and market identifiers, proposer, criteria reference, exact inputs, raw observation, precision, selected timestamp and proposed outcome. Treat raw amounts as decimal strings. Commit SHA-256 of those exact bytes. Preserve bytes without formatting or line-ending conversion. File persistence must succeed before proposing.
4. Store the transaction hash separately following confirmation. Index the file by its lowercase hex digest. If posting to IPFS use file bytes, since reserializing JSON can change the hash. Supply a repository copy of public demonstration evidence.
5. Replay against trusted market state, compare identities and hash, then recompute the expected outcome. Report digest integrity and outcome agreement independently. A valid digest can document a wrong outcome. A fresh historical oracle read is stronger evidence than a recording, and is possible only during retention.

A watcher rereads the feed independently. A challenge requires a confident mismatch, a different funded account and an open window. Missing evidence prompts investigation, never an invented price. A false proposal may stand if nobody challenges. Two independent signers of the configured 2-of-3 arbiter account can overturn a proposal. A stalled arbiter delays payouts. Neither the hash nor the market contract independently authenticates the oracle.

## Byte-level reference

The implementation in [settlement.js](../../../bots/shared/settlement.js) uses `Buffer.from(JSON.stringify(value) + '\n', 'utf8')`. Field insertion order matters. No indentation, byte order mark, Unicode normalization step or CRLF conversion. The verifier receives the expected digest independently from `get_market`. Compare a file as bytes before parsing it. Do not generate new bytes by sorting its keys.

| Field | Type and rule |
|---|---|
| version, market_id, proposer | Integer 1, unsigned decimal ID string, Stellar address |
| criteria_ref | `sha256:` followed by the lowercase 64-digit digest of the rule file |
| rules | Exact rule object including network, contract, question, category, times, window, oracle, resolution, decimals, asset, comparator, decimal threshold, sampling, advisory source and missing-data and VOID policy |
| observed_at, raw_price | UTC epoch seconds matching the grid, positive decimal integer string within i128 |
| proposed_outcome, demo_inversion | 0 YES or 1 NO in automatic v1 price events, and a boolean test marker. The marker never determines truth. |

[Exact proposal bytes](../12-validation/evidence/895763baec1ae4d5e73a017230c7a14f025cc3f643d983ff8ec6ed4210c89856.json) · [Rule bytes](../12-validation/criteria/4e22beb6ffd947f1a7496a07f39f785d2cd1bfae0c5382be438deb0c408ebe16.json) · [Receipt](../12-validation/receipts/685327a684c33cefa8a2243f77947bca20079e4b8f59f5f469b2823775aacdae.json).

The automatic schema is for positive observations. A missing-data incident has no valid raw price and needs a separately documented manual review record. The contract permits a bonded VOID decision with a nonzero digest. The v1 positive-price replay CLI deliberately does not certify a missing-data incident. The arbiter can resolve a disputed market to VOID. No operator may presume that timeout by itself changes the contract state.
