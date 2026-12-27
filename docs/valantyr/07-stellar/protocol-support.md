# Stellar compatibility and feasibility

Checked 22 December 2026. The public [testnet RPC](https://soroban-testnet.stellar.org) returned protocolVersion 30. Runtime support alone does not establish that a client or compiled WASM uses the feature. The existing application targets soroban-sdk 21.7.7, Rust 1.90.0, Stellar CLI 23.1.4 and Node 22.14.0 on this workstation. Keep it separate from experimental SDKs. Refresh this table after a testnet reset.

| Network milestone | Relevance | Evidence and fallback |
|---|---|---|
| P25 X-Ray | BN254 and Poseidon primitives for proofs | Available at protocol level. No position privacy in the market. Avoid adding a verifier to escrow. |
| P26 Yardstick | Contract trustline operations | Keep explicit test-asset setup. Verify balances before invoking. |
| P27 Zipper | Delegated smart-account authorization | Research capped agent actions and passkeys separately. Continue using Stellar signatures. |
| P28 Adapter | Contract maintenance options | No dependency. Keep fresh deployments and explicit version selection. |
| P29 | No distinct P29 capability verified in this review | No feature dependency. Use RPC protocol checks and simulation rather than inferring a fee or execution budget. |
| P30 Bell | ML-DSA verification in contract code | Run an isolated SDK 30 wrapper with one valid and one invalid vector. No post-quantum security claim for this app. |

[Stellar meetings](https://developers.stellar.org/meetings) · [Assets and trustlines](https://developers.stellar.org/docs/tokens/anatomy-of-an-asset) · [Host signature verification](https://developers.stellar.org/docs/learn/fundamentals/contract-development/authorization) · [Resource limits](https://developers.stellar.org/docs/build/guides/fees/resource-limits)

## Primary checks

Unsigned RPC simulations at ledger 6384741 returned 14 decimals and 300 seconds for the configured Reflector crypto oracle. At ledger 6384761 its historical BTC observation for 1797947100 (13:45 UTC) returned raw 4515900849492950288, exactly 45159.00849492950288. Chainlink BTC/USD round 2648 returned 45193.197002300620000000 at 12:49:29 UTC. The 55m31s gap rules out using these as simultaneous observations. At ledger 6384954 Reflector reported 86400 seconds of history. Check again before recording.

| Integration | Validation | Decision |
|---|---|---|
| [Reflector](https://reflector.network/docs/interface) | price(Other(BTC), timestamp), decimals(), resolution(), history_retention_period() succeeded | Use the exact tick. Halt automatic proposals on failure. |
| [Chainlink](https://docs.chain.link/data-feeds/stellar/using-data-feeds-off-chain) | latest_round simulation succeeded, timestamp differs | Advisory research only |
| [RedStone](https://www.redstone.finance/blog/reliability-at-scale-redstone-and-the-data-standard-for-stellars-rwa-moment/) | Documented SEP-40 adoption, no verified matching testnet feed | Exclude from consensus |
| [Pyth](https://docs.pyth.network/price-feeds/pro/use-prices-on-blockchain/stellar) | Signed payload and verifier required. No payload tested | Exclude from consensus |
| [Smart accounts](https://developers.stellar.org/docs/build/apps/guestbook) | No device enrollment, recovery or delegation run | Existing wallet kit |
| [OpenZeppelin confidential tokens](https://docs.openzeppelin.com/stellar-contracts/tokens/confidential/build-with-the-sdk) | Isolated feasibility check only | Public balances and transfers |
| [Scaffold and Registry](https://developers.stellar.org/docs/tools/stellar-scaffold) | Stellar Registry CLI v0.3.3 published the Wasm hash and registered the existing testnet address on 27 December UTC. | [Registry receipts and build comparison](../12-validation/p1.md#stellar-registry) |

The experiment budget is 20 minutes for hello world, 35 for ML-DSA, 45 for confidential tokens and 20 for oracle precision. A failed or incomplete experiment freezes the app at the essential settlement scope. Record actual attempts in [validation](../12-validation/). A successful compile is not a deployment.

## Execution log and fallback decisions

- **Verified on testnet.** A CLI-generated hello contract, built with cached SDK 21.7.7 for `wasm32v1-none`, returned Hello and Valantyr on protocol 30. [Receipt and WASM hash](../12-validation/hello-CD7MJWFAOOHP3NPCYDV4V2DT4YWDJ5KRMPQNBWTDFLGR3SJK3QU7FJVF.json). This validates the existing toolchain and direct RPC route. The separate CLI-generated SDK 23 dependency download stalled. The initial CLI 23.1.4 installation lacked the Scaffold and Registry plugins. The subsequent market registration used the standalone Registry CLI. Scaffold remains untested.
- **Verified market feed.** The December 22 14:55 UTC testnet price was 4540358648224877068 at 14 decimals, or 45403.58648224877068. The keeper, challenge runner and independent live audit queried the same timestamp. This is a testnet observation, unsuitable for use as a real-world benchmark.
- **Experimental only.** Stellar's [Bell announcement](https://stellar.org/blog/developers/introducing-bell-protocol-30-on-stellar) describes CAP-0087. The [SDK 30 wrapper](../12-validation/spikes/ml-dsa/probe.rs) targets ML-DSA-44. Registry fetches stalled on soroban-env-macros and then time-macros despite an isolated Rust 1.100.1 environment. No deployed wrapper and no valid or invalid vector execution. Do not infer working post-quantum authorization from the ledger protocol number.
- **Excluded from P0.** The [OpenZeppelin v0.8.0 compliant example](https://github.com/OpenZeppelin/stellar-contracts/tree/v0.8.0/examples/confidential/compliant-token) targets SDK 28. The first attempt stalled installing optional toolchain components. A direct build with isolated Cargo 1.100.1 lacked `soroban-poseidon` in the offline index. Its time-limited online retry stalled updating crates.io before producing a WASM. No deployment, confidential transfer, proof benchmark or independent privacy review. The escrow remains public.
- **Research only.** For Smart Account Kit use the [passkey guestbook guide](https://developers.stellar.org/docs/build/apps/guestbook) on a separate origin. Require a device ceremony, relayed test transfer, user cancellation, cross-device recovery and independent sponsor limits before considering integration. An enrollment or device challenge was not performed. For RedStone and Pyth require authoritative Stellar testnet addresses, feed-specific identifiers and a reproduced historical value with a verified timestamp first. Do not average fresh and stale prices.

The failed feasibility gates kept implementation at the frozen core scope. Preserve the contract toolchain. Retry optional experiments in independent directories after submission.
