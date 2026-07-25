# Atomic prediction-market deployment

Use this factory for every public deployment. It deploys the prediction-market
WASM and calls `initialize` in the same transaction. The salt is bound to the
intended admin and the admin must authorize the complete invocation tree.

Do not deploy a bare prediction-market instance and initialize it later.

1. Build and deploy this stateless factory.
2. Upload the prediction-market WASM and retain its hash.
3. Call `deploy_and_initialize` with the intended admin, verified arbiter
   multisig, collateral SAC, fee configuration, minimum bond, WASM hash, and a
   fresh random 32-byte salt.
4. Verify the emitted `mkt_depl` event and compare the returned address with
   `predicted_address`.

Mainnet deployment remains blocked until `scripts/mainnet-preflight.sh` passes
and the arbiter account passes `scripts/verify-arbiter.mjs`.
