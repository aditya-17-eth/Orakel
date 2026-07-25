# Orakel isolated leverage pool

This Soroban contract adds up to 3× prediction-market leverage without changing
the prediction-market contract. LPs deposit USDC into this contract. A borrower
escrows collateral, this contract lends the additional capital, and the combined
amount is atomically spent on a prediction-market position custodied by this
contract. Borrowed USDC is never transferred to the borrower.

## Risk model

Binary positions can settle at zero after trading has locked. Pre-lock
liquidation reduces risk but cannot prevent that gap risk. LPs can therefore
lose principal. The contract bounds, but does not eliminate, that exposure with:

- a hard 3× leverage ceiling;
- a hard 5% ceiling on origination fees and liquidation bonuses;
- configurable global utilization and per-market exposure caps;
- executable-value liquidation using the nested market sale result;
- a minimum interval between opening and market lock;
- a 24-hour timelock for risk-parameter changes;
- emergency pausing that never blocks exits;
- an O(1) active-position index for permissionless liquidator workers;
- 365-day persistent-entry TTL extensions and permissionless position keepalive.

This is Testnet software and has not received an independent audit.

## Build and test

```bash
cd contracts/orakel-contracts/contracts/leverage-pool
cargo test
stellar contract build
```

The unit suite integrates against the actual prediction-market Rust contract,
including deposits, 3× opens, closes, winning and losing settlement, exposure
caps, LP liquidity checks, active-index swap removal, pausing, and risk
timelocks.

## Testnet deployment

Do not deploy the pool and call `initialize` as two separate transactions. SDK
21 does not have contract constructors, and that sequence can be front-run. Use
the included admin-bound factory so deployment and initialization are atomic:

```bash
# Build and deploy the stateless factory once.
cd ../leverage-deployer
stellar contract build
stellar contract deploy \
  --wasm target/wasm32v1-none/release/orakel_leverage_deployer.wasm \
  --source deployer \
  --network testnet

# Upload the pool WASM without creating an uninitialized instance.
cd ../leverage-pool
stellar contract upload \
  --wasm target/wasm32v1-none/release/orakel_leverage_pool.wasm \
  --source deployer \
  --network testnet

# Invoke deploy_and_initialize on the factory with the returned WASM hash,
# intended admin, USDC SAC, market contract, risk object, and a random
# 32-byte salt. The returned address is the initialized pool contract.
```

Direct deployment is shown below only to make the distinction explicit; do not
use it for a live pool:

```bash
stellar contract deploy \
  --wasm target/wasm32v1-none/release/orakel_leverage_pool.wasm \
  --source deployer \
  --network testnet
```

The factory initializer uses the same USDC SAC and prediction-market contract
used by the frontend. The recommended conservative Testnet risk object is:

```json
{
  "max_leverage_bps": 30000,
  "origination_fee_bps": 100,
  "max_utilization_bps": 5000,
  "market_exposure_bps": 1000,
  "maintenance_margin_bps": 1250,
  "liquidation_bonus_bps": 200,
  "min_time_to_lock": 300
}
```

The factory derives the deployment salt from the intended admin and requires
that admin's authorization. Another account cannot front-run the same address
with itself as admin. After initialization, set
`NEXT_PUBLIC_LEVERAGE_CONTRACT_ID` in `frontend/.env.local`, set
`LEVERAGE_CONTRACT_ID` and a dedicated `LIQUIDATOR_SECRET` in the backend
worker environment, and rebuild the frontend. Public `NEXT_PUBLIC_` values are
embedded at build time.

## Important integration constraint

The prediction-market contract records the leverage vault as the position
owner, so its `position_cap` applies to all leveraged positions in that market
collectively. This is deliberately more restrictive, not a cap bypass. A future
market-contract version can add a purpose-built vault adapter if per-user
on-chain caps are required.
