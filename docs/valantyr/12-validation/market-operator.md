# Listing and operating a P1 testnet market

The P1 contract authorizes the admin account to create markets. The public `/admin` form accepts an admin-connected wallet and a published criteria digest. The separate trader wallet can use existing markets and the faucet.

On Aditya's Windows workstation, the local launcher uses the Windows-protected P1 testnet credential. It does not need Codex or a seed pasted into a terminal. Run the commands from the Orakel checkout.

## 1. Prepare the market

Choose a supported Reflector asset, a future observation on the five-minute UTC grid, a positive threshold, and amounts in whole test VUSD. The trading lock is one minute before observation. For example:

```powershell
pwsh -NoProfile -File scripts/valantyr-market.ps1 plan -ResolveAt '2027-01-10T12:00:00Z' -Asset BTC -Threshold 50000 -Liquidity 100 -Bond 100 -PositionCap 50 -DisputeWindow 900
```

Use `-Threshold auto` for BTC to use a rounded current feed price. The command checks the deployed contract and oracle, simulates creation, and saves the exact rule and a listing manifest in `docs/valantyr/12-validation`. Review the printed question, UTC timestamps, amounts, and `criteria_ref`.

## 2. Publish the rule

Run `pwsh -NoProfile -File scripts/valantyr-package.ps1`. It verifies the frozen contract source and includes listing rules whose digest matches their file bytes. Extract the resulting ZIP into a new staging directory and deploy it to the existing Vercel project, using the same P1 testnet public network and contract settings as the live deployment. Keep the private faucet and Supabase credentials in Vercel's existing protected project settings. Promote the ready deployment after checking it.

On the configured workstation, the existing authenticated Vercel CLI can publish a prepared release. Substitute the actual ZIP path printed by the package command and the deployment ID returned by Vercel.

```powershell
$stage = Join-Path $PWD ('target/release-' + (Get-Date -Format yyyyMMdd-HHmmss))
Expand-Archive -LiteralPath '<path-to-package.zip>' -DestinationPath $stage
$cli = Join-Path $PWD 'target/valantyr-vercel-tools/node_modules/.bin/vercel.cmd'
$network = 'NEXT_PUBLIC_STELLAR_NETWORK=testnet'
$contract = 'NEXT_PUBLIC_ORAKEL_CONTRACT_ID=CARA5PS75JBCNKQREP752JZ74X6KNELGCXJMSDT5PJ2YJMGB7K6NTMOT'
& $cli deploy --yes --prod --skip-domain --archive=tgz --scope adityasisodiya56412-3807s-projects --project prj_JVlkWF9B9HRb95Y82s3nXsTyjUSU --cwd $stage --build-env $network --build-env $contract --env $network --env $contract
& $cli inspect '<deployment-url>' --scope adityasisodiya56412-3807s-projects --cwd $stage
& $cli promote '<ready-deployment-id>' --yes --scope adityasisodiya56412-3807s-projects --cwd $stage
```

Open `https://orakel-one.vercel.app/api/criteria/<digest>` and check that the rule is available. Use the 64 hexadecimal characters after `sha256:` in the next command.

## 3. Create and verify

```powershell
pwsh -NoProfile -File scripts/valantyr-market.ps1 create -Listing '<digest>' -SubmitTestnet
pwsh -NoProfile -File scripts/valantyr-market.ps1 status -Listing '<digest>'
```

Creation verifies the exact published rule, the frozen contract, the expected market ID, the available admin liquidity and the fee. It records the transaction intent before submission. If confirmation is uncertain, repeat the same create command to reconcile its transaction hash. Inspect an explicitly failed transaction before preparing another attempt. The intent and receipt are local under `target/valantyr-listings`.

Alternatively, open [Admin](https://orakel-one.vercel.app/admin) with the authorized admin wallet, enter the same fields and published digest, and approve the transaction in the wallet. A fresh market ID and matching on-chain criteria are the acceptance checks.

## 4. Keep data current and settle the market

```powershell
pwsh -NoProfile -File scripts/valantyr-hosted.ps1 health
Get-ScheduledTask -TaskName 'Valantyr-P1-Testnet-Indexer'
```

The local scheduled task launches the event indexer when Aditya logs in and checks for a stopped process every two minutes. It also restarts failed executions. Keep Windows logged in, awake and online. The indexer reads events and maintains history. Its local output and error logs are in `target/valantyr-p1-index`. A keeper must independently capture the exact Reflector observation, publish its evidence, post the bond, and propose an outcome. Ensure the keeper and watcher can access the historical tick within the feed's retention period. Finalization follows the dispute window, with arbitration if there is a challenge.
