# Orakel hardening status

This file records the release-hardening work applied to the current codebase.
It is not a third-party security audit and does not authorize use with real
funds.

## Completed in this hardening pass

- Wallet integration is loaded client-side so browser storage is never touched
  during Next.js server rendering.
- Contract-bound decimal inputs are converted with exact integer arithmetic.
- Buy and sell execution use an authoritative contract simulation and enforce 1%
  slippage protection.
- An isolated leverage-pool contract provides custodied leveraged positions,
  LP funding, collateral, executable-value liquidation, resolved settlement,
  3× leverage and 5% fee hard caps, exposure limits, risk timelocks, and TTL
  keepalive without modifying the prediction-market contract.
- The leverage UI performs authoritative simulations, applies output
  protection, displays pool risk, and remains disabled until a separate
  Testnet contract ID is configured.
- A permissionless liquidator scans a contract-maintained active-position
  index and relies on executable nested-sale proceeds rather than an off-chain
  spot-price estimate.
- Public API inputs are bounded and validated.
- Public APIs use a Supabase-backed distributed rate limiter when Supabase is
  configured.
- Indexed `market_id` and `wallet` event dimensions replace 5,000-row
  application-memory scans.
- Database errors are logged server-side without exposing provider internals to
  clients.
- Baseline browser security headers and route-level error/404 states are
  configured.
- A complete frontend environment template is included.
- Indexer, keeper, watcher, finalizer, and leverage liquidator can run together
  under Docker Compose.
- `scripts/verify.sh` runs bot tests, contract tests, lint, and the production
  frontend build.
- The production dependency gate has no known critical or high-severity
  findings. Next.js and its lint configuration are pinned to 16.2.11. The
  wallet UI registers only Freighter, xBull, and Albedo.
- Prediction-market initialization requires admin authorization. The
  `prediction-deployer` contract performs deployment and initialization in one
  transaction using an admin-bound salt.
- Position and LP reads refresh Soroban TTL. A signed maintenance entrypoint
  extends user state, and claim/leverage clients automatically construct and
  submit `RestoreFootprint` transactions when archived state is encountered.
- Arbiter replacement uses a 48-hour schedule/execute timelock. The Mainnet
  preflight verifies that the configured arbiter account has at least three
  positive-weight signers and that no single signer can meet its medium
  threshold.
- Market creation enforces bounded questions, an allowlisted category, valid
  bare/IPFS CID references, duplicate-question prevention, and a creator bond
  at least equal to initial liquidity.
- Mainnet builds fail closed unless an HTTPS RPC URL and explicit prediction,
  leverage, USDC SAC, and admin addresses are provided.
- `scripts/mainnet-preflight.sh` validates configuration, dependency severity,
  the arbiter account, and the complete repository verification suite.

## Residual release requirements

- Obtain an independent Soroban/security review before handling real value.
- Deploy each contract only through its atomic deployer and verify the deployed
  WASM hash and initialization values before exposing the address.
- Independently verify the Mainnet USDC SAC address with its issuer and Stellar
  network records.
- Configure the arbiter account as a real multisig before initialization; the
  contract cannot create or custody its off-chain signer keys.
- Keep signer keys in hardware-backed or institutional custody, use separate
  admin and arbiter accounts, and rehearse recovery procedures.
- The current wallet-kit release retains low-severity advisories in legacy,
  transitive wallet adapters even though Orakel does not register those
  adapters. Re-audit when upstream publishes a release that removes them.
- Rebase and resolve parallel implementations deliberately, then rerun
  `scripts/mainnet-preflight.sh` with production configuration.
