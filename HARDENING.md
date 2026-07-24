# Orakel hardening status

This file records the release-hardening work applied to the current Testnet
codebase. It is not a third-party security audit and does not authorize use
with real funds.

## Completed in this hardening pass

- Wallet integration is loaded client-side so browser storage is never touched
  during Next.js server rendering.
- Contract-bound decimal inputs are converted with exact integer arithmetic.
- Buy execution uses an authoritative contract simulation and enforces 1.5%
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

## Explicitly deferred to parallel work

- Dependency-tree upgrades and wallet-kit transitive vulnerability remediation.
- Atomic/authenticated contract initialization.
- Soroban position/LP TTL extension and restore-footprint recovery.
- Arbiter governance/timelock redesign.
- Stronger on-chain market validation and duplicate prevention.

Do not merge parallel implementations blindly. Rebase, resolve each overlapping
file deliberately, and rerun `scripts/verify.sh`.
