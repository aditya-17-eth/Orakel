# Rehearsal measurements · 22 December 2026

The table below is for the original release. For the P1 contract including operations that persist the settlement record, see the [new deployment measurements](p1.md#resource-samples).

[Public run file](runs/rehearsal.json) · protocol 30 · Stellar testnet · SDK 21.7.7 contract. Measurements below are for this run only. Instruction and byte values come from preflight simulation. Disk reads exclude memory hits. Key counts cover read-only / read-write footprint. The final column is the charged fee from the confirmed transaction result in testnet stroops, including inclusion fee. Divide by 10,000,000 for test XLM. Classic transactions lack Soroban resource estimates. The upload and storage rent dominate and depend on network state and TTL. Never extrapolate these fees to mainnet.

| Operation | Ledger | Instructions | Disk B | Write B | Keys R/W | Min resource fee | Charged |
|---|---:|---:|---:|---:|---:|---:|---:|
| [provision](https://stellar.expert/explorer/testnet/tx/e34cdf1d46b5abbcfc8bd8068215cb213fcc231a3e1a5ef55025989ea1dd486e) | 6385383 | — | — | — | — | — | 500 |
| [trustlines](https://stellar.expert/explorer/testnet/tx/293e0ef9752c00b0f34a7b5cbfcd209ffdec582cf095726501a432e945b543c0) | 6385384 | — | — | — | — | — | 400 |
| [issue](https://stellar.expert/explorer/testnet/tx/55eac986308cdcf8ffdee871a549046c08d4fb1d312ae4c50f91791ac00a396d) | 6385385 | — | — | — | — | — | 400 |
| [multisig](https://stellar.expert/explorer/testnet/tx/33d560482e8fdc794ac365c9b9dd1f061fd47e0e1260d8ae2b60d570b2894a4e) | 6385386 | — | — | — | — | — | 200 |
| [token](https://stellar.expert/explorer/testnet/tx/1f97439c2984d603bc420eabe2bc2bcac451441d112c9bf64f03d6fc6b3263bd) | 6385387 | 174238 | 0 | 476 | 0/1 | 138219995 | 120187586 |
| [upload](https://stellar.expert/explorer/testnet/tx/58be65ea1e2ad28e3931b0ab97d4351704d0d020096792a3533f5f1723dd2c4f) | 6385389 | 36669160 | 0 | 42404 | 0/1 | 87925948058 | 76457350854 |
| [deploy](https://stellar.expert/explorer/testnet/tx/0ae0b4465970568f621f6b2381ebfc9da145dccd6d4ed17db6bdd588d628a6a5) | 6385391 | 547753 | 0 | 104 | 1/1 | 30206930 | 26263239 |
| [storage](https://stellar.expert/explorer/testnet/tx/531e455ac443484e3bdbc16c6e08a9aaf6a1d3f49d289da47204f2f38e3c9e89) | 6385416 | 0 | 0 | 0 | 2/0 | 21416769429 | 18624555396 |
| [initialize](https://stellar.expert/explorer/testnet/tx/124577d98e5960041b4e3fb56299023ddc3b087bb2fa957fc02fcc743803a480) | 6385417 | 781710 | 0 | 580 | 1/1 | 173684053 | 151024976 |
| [challenge-create](https://stellar.expert/explorer/testnet/tx/133c6ee7d94f643c4856450c1146f9e3b24eac3c3b612dc0a3813902eaa79c63) | 6385423 | 1329175 | 260 | 2048 | 3/5 | 3127222009 | 2719321274 |
| [challenge-buy-yes](https://stellar.expert/explorer/testnet/tx/ce8dfd493a25dc990715621f0c5a191839520352f4add74a5e9bd3f646dfc207) | 6385426 | 1488417 | 116 | 2140 | 2/5 | 635546386 | 552646479 |
| [challenge-buy-no](https://stellar.expert/explorer/testnet/tx/e9f6784cb99bcbd02ed880b62effa9f0b48db284b122875bcdf4a26239ba0e1f) | 6385428 | 1519059 | 116 | 2140 | 2/5 | 17749 | 12883 |
| [honest-create](https://stellar.expert/explorer/testnet/tx/c68802bfe440de071a3d606947d7905f2a6ad2152eacf3d6ee5a23be7ec6d4b1) | 6385430 | 1329263 | 116 | 2048 | 2/5 | 2844762849 | 2473704496 |
| [honest-buy-yes](https://stellar.expert/explorer/testnet/tx/7694d0c9626d440568a0392d699104e592cf6c12aba0e80437e81d7692b76174) | 6385432 | 1488417 | 116 | 2140 | 2/5 | 635546386 | 552646479 |
| [honest-buy-no](https://stellar.expert/explorer/testnet/tx/201ca49b9ee5f4e22a393ce4fe142cf188f5874c0d1b8ea28e843d9ae7b0e551) | 6385435 | 1519059 | 116 | 2140 | 2/5 | 17749 | 12883 |
| [challenge-propose](https://stellar.expert/explorer/testnet/tx/685327a684c33cefa8a2243f77947bca20079e4b8f59f5f469b2823775aacdae) | 6385545 | 1160941 | 116 | 1388 | 3/3 | 207131136 | 180110716 |
| [honest-propose](https://stellar.expert/explorer/testnet/tx/7814e6c46c3c686c7fbc7cc37b3d445d8381f46d1f59add67a18305c158309a6) | 6385547 | 1160941 | 116 | 1388 | 3/3 | 207131935 | 180111585 |
| [challenge-dispute](https://stellar.expert/explorer/testnet/tx/c124233598a6cca561ae123b619de115d764ace2f10546317d871ab88dfcfb1a) | 6385551 | 1158581 | 116 | 1428 | 3/3 | 103571844 | 90059394 |
| [challenge-arbitrate](https://stellar.expert/explorer/testnet/tx/49f78c92fedeeca424da732ce4dc3abe35fd359c746d44e7c1c483dcc894a6fb) | 6385558 | 1269749 | 116 | 2012 | 2/4 | 10370814 | 9015394 |
| [challenge-claim](https://stellar.expert/explorer/testnet/tx/b416f85cdfe7c3efd24d667084c7b515f67c4f975ce5228d30583af3cff758c4) | 6385560 | 1307205 | 116 | 1684 | 3/4 | 15592 | 10739 |
| [challenge-lp](https://stellar.expert/explorer/testnet/tx/b062f2c631bc62ff48811eebc9c4601804f54b1211638c95c2ad1db4f47b8fd9) | 6385563 | 1289454 | 116 | 1592 | 3/4 | 15547 | 10694 |
| [honest-finalize](https://stellar.expert/explorer/testnet/tx/a5b593c099a370476c72c1ffad2755dc3a25b033c672265ce5f475dd773536d2) | 6385735 | 1134419 | 116 | 1392 | 3/3 | 10784401 | 9374633 |
| [honest-claim](https://stellar.expert/explorer/testnet/tx/a7b951fd4495ed27a1377f84e6839d39040477a83f643ae3dfc17445dad89049) | 6385739 | 1303167 | 116 | 1644 | 3/4 | 15573 | 10720 |
| [honest-lp](https://stellar.expert/explorer/testnet/tx/00b5943c3442defee35c5f171184989903fba59671b28376ebd4d5cf78ebb376) | 6385741 | 1285572 | 116 | 1552 | 3/4 | 15529 | 10676 |

The first buy creates storage. Its cost differs from a later update. Setup used a fee-bump envelope for high rent and extended the instance and code to 150,000 ledgers before initialization. A new invocation always needs a fresh simulation. Where the quoted fee exceeds the disposable balance, stop and review the network and budget before retrying.

## Reconciliation

The issuer distributed 5,000 VUSD to each of four accounts. Per market, the admin seeded 1,000 VUSD and a single trader spent 20 and 10. The protocol earned 0.3 per market. The winning trader received 38.8232247 and pool provider received 990.8766762. Residual locked collateral of 0.0000991 per market covers the permanently locked LP fraction and integer rounding. Those four buckets total 1,030 per market. The uncontested bond was returned. In the contested market the keeper lost 10, the challenger earned 5 net and the protocol retained 5.

| Terminal location | VUSD |
|---|---:|
| Admin and LP | 4,981.7533524 |
| Trader | 5,017.6464494 |
| Keeper | 4,990.0000000 |
| Watcher | 5,005.0000000 |
| Contract, including 5.6 protocol fees and 0.0001982 residual | 5.6001982 |
| **Total** | **20,000.0000000** |

Measured operations include ordinary admin creation, binary buys, single-oracle proposal, dispute, resolution, finalize, trader claim and LP redemption. Muxed creation, confidential buy, ZK verification, multi-oracle resolution, ML-DSA, CCTP and UMA have no market cost measurements. No zero-cost inference is justified.
