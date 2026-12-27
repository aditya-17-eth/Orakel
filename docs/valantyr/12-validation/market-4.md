# Market 4 · Seed liquidity settlement

**Partial coverage.** Stellar testnet and the hosted Mumbai index recorded five events across four signed transactions. Only the isolated administrator provided liquidity. Varial displayed the expected account and balance, then its adapter reported a disconnected session at the network check. The wallet did not submit a deposit before lock. The intended 5 VUSD deposit, 1 LP withdrawal, outcome claim and LP claim remain unverified for this native wallet.

| Action on 25 December 2026 (UTC) | Ledger | Test VUSD |
| --- | ---: | --- |
| [Create market](https://stellar.expert/explorer/testnet/tx/510e3b49523497b7773d12296001407f1d4d91bc3b6c8a5c7d1d029150d72486) | 6440262 | 100 from the admin |
| [Propose NO and commit evidence](https://stellar.expert/explorer/testnet/tx/2d76eb5afdfb13c77252d38b25cbe5b168040f0cd139f92b2e3481e215ac961d) | 6440495 | 10 from the keeper |
| [Finalize NO](https://stellar.expert/explorer/testnet/tx/b55ec7a68c8e72ecc0fc03a504d019fb56f61ba1d89a58b6d44cfff8ba5b9e48) | 6440678 | 10 returned to the keeper |
| [Redeem seed shares](https://stellar.expert/explorer/testnet/tx/c1c749f1bba8baa62651b22cf533d21964f9c46dd50b803ef4ae6213a8150142) | 6440689 | 99.9999 to the admin |

Trading locked at 19:14 UTC. The [criteria](criteria/a458cea1df4963d39b9e0d1078791b1c334fe097d88689e18d67ba331bccc1b1.json) required BTC/USD at or above $49,500 at 19:15 UTC. The [Reflector observation](evidence/c243ad57dc55f6769cd9e3d5eb45241fd95d8638609e253b6f06fd4221973438.json) was 4935802753519444267 with 14 decimals, or $49,358.02753519444267. The [proposal receipt](receipts/2d76eb5afdfb13c77252d38b25cbe5b168040f0cd139f92b2e3481e215ac961d.json) binds that evidence to the transaction. The 900-second dispute period ended at 19:30:34 UTC. Finalization followed at 19:30:49 UTC without a challenge.

The personal wallet started and ended with 55.0297744 test VUSD, zero LP shares and zero outcome positions. No trading fees accrued. The remaining 0.0001 VUSD corresponds to 1,000 permanently locked raw LP units.

On the original host, while testnet history remains available, use `pwsh -NoProfile -STA -File scripts/valantyr-hosted.ps1 seed-history` to compare the signed transactions with Supabase and balances. This check requires the local pre-run snapshots, protected hosted profile and frozen build. It verifies the seed-only outcome separately from the full wallet audit. Subsequent account activity can change live balances.

For a future run, verify a fresh read of the wallet network and account immediately before creation, with the signer available through settlement. The UI now distinguishes a pre-signature network failure from an uncertain submission.
