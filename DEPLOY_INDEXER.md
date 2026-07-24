# Deploying the indexer

The indexer has no public HTTP endpoint. Run it as a worker/container with the
same backend-only environment values used locally.

## Before deploying

1. Run every SQL migration in `supabase/migrations/` in numeric order.
2. Set `RPC_URL`, `NETWORK_PASSPHRASE`, `CONTRACT_ID`, `SUPABASE_URL`, and
   `SUPABASE_SERVICE_ROLE_KEY` as the worker's secret environment variables.
3. Never use `NEXT_PUBLIC_` for the service-role key.

## Docker Compose

From the repository root:

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f indexer
```

Compose starts the indexer, keeper, independent watcher, finalizer, and
leverage liquidator. Each worker restarts after a crash or host reboot. The
indexer persists its Stellar event cursor in the `indexer-state` Docker volume.

To check the dependencies manually:

```bash
docker compose exec indexer npm run status
```

Before enabling the signing workers, verify that `KEEPER_SECRET`,
`WATCHER_SECRET`, `FINALIZER_SECRET`, and `LIQUIDATOR_SECRET` are separate
funded Testnet accounts. Do not reuse the contract admin or arbiter signers.
Leave the liquidator service disabled until `LEVERAGE_CONTRACT_ID` points to an
atomically initialized and independently reviewed pool. The liquidator only
needs Testnet XLM for transaction fees; it never takes custody of pool funds.

The liquidator scans the contract-maintained active-position index. Each
liquidation uses the contract's nested market sale during simulation, so the
worker does not decide solvency from a client-provided price. Contract errors
for healthy, already-closed, or no-longer-tradable positions are expected;
other errors must remain visible in platform logs and alerts.

## Hosted worker

Any container host can run `bots/shared/Dockerfile` for the indexer or
`bots/Dockerfile` for the signing workers. Configure each as a long-running
worker (not a web service). The indexer uses `npm run indexer` and requires a
persistent disk at `/app/data` so its cursor survives deployments. The
liquidator command is `node bots/liquidator/index.js` and does not require a
persistent disk.
