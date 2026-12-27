# PowerShell 7. Local review copy only. No network access or repository mutations.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Push-Location $root
try {
  node scripts/valantyr-preflight.mjs
  if ($LASTEXITCODE) { throw 'P1 verification failed' }
  $freeze = Get-Content docs/valantyr/12-validation/freeze.json -Raw | ConvertFrom-Json
  $wasm = $freeze.crate + '/target/wasm32v1-none/release/orakel_prediction_market.optimized.wasm'
  $source = git ls-files --cached --others --exclude-standard -- frontend bots docs/valantyr scripts supabase/migrations
  if ($LASTEXITCODE) { throw 'Run in the source checkout' }
  $files = @('README.md',$wasm)
  $files += $freeze.sourceLF.PSObject.Properties.Name | ForEach-Object { $freeze.crate + '/' + $_ }
  $files += $source | Where-Object {
    # The legacy seeder requires Orakel criteria outside the P1 review scope.
    if ($_ -eq 'bots/shared/scripts/seed-forex-markets.js') { return $false }
    # Keep previous recordings, production scripts and scene drafts local.
    if ($_ -match '^scripts/valantyr-(film|frames)' -or $_ -match '^docs/valantyr/13-submission/(p1-)?scenes\.md$') { return $false }
    $_ -match '^frontend/(src/.*\.(ts|tsx|css|ico|svg)|test/.*\.mjs|content/whitepaper\.md|public/.*\.svg|package(-lock)?\.json|postcss\.config\.mjs|eslint\.config\.mjs|next\.config\.ts|tsconfig\.json|components\.json)$' -or
    $_ -match '^bots/(shared|keeper|watcher|finalizer)/([a-z0-9_./-]+\.js|package(-lock)?\.json)$' -or
    $_ -match '^scripts/valantyr-[a-z-]+\.(mjs|cjs|ps1)$' -or
    $_ -match '^supabase/migrations/[a-z0-9_]+\.sql$' -or
    $_ -match '^docs/valantyr/([^/]+/)?[A-Za-z0-9_.-]+\.md$' -or
    $_ -match '^docs/valantyr/11-brand/(tokens\.json|concept\.html|wordmark\.svg|valantyr\.svg)$' -or
    $_ -match '^docs/valantyr/12-validation/(freeze\.json|hello-C[A-Z0-9]+\.json|\.gitattributes|spikes/ml-dsa/(Cargo\.(toml|lock)|probe\.rs)|runs/(rehearsal|p1)(\.audit)?\.json)$' -or
    $_ -match '^docs/valantyr/13-submission/(\.gitattributes|review\.html)$'
  }
  foreach ($run in @('p1','rehearsal')) {
    $r=Get-Content -LiteralPath "docs/valantyr/12-validation/runs/$run.json" -Raw | ConvertFrom-Json
    foreach ($item in $r.markets.PSObject.Properties) {
      $m=$item.Value
      $tx=$r.tx.($item.Name+'-propose').hash
      $files += "docs/valantyr/12-validation/criteria/$($m.criteria_ref.Substring(7)).json"
      $files += "docs/valantyr/12-validation/evidence/$($m.evidence_hash).json"
      $files += "docs/valantyr/12-validation/receipts/$tx.json"
    }
  }
  # The hosted and offline checks share the three-market archive.
  node bots/shared/scripts/verify-wallet-run.js
  if ($LASTEXITCODE) { throw 'Market 2 verification failed' }
  $wallet = Get-Content -LiteralPath 'docs/valantyr/12-validation/runs/wallet-2.json' -Raw | ConvertFrom-Json
  $proposal = $wallet.steps | Where-Object { $_.method -eq 'propose' }
  $files += 'docs/valantyr/12-validation/runs/wallet-2.json'
  $files += 'docs/valantyr/12-validation/valantyr-index.sql'
  $files += "docs/valantyr/12-validation/criteria/$($wallet.market.criteria_ref.Substring(7)).json"
  $files += "docs/valantyr/12-validation/evidence/$($wallet.receipt.evidence_hash).json"
  $files += "docs/valantyr/12-validation/receipts/$($proposal.hash).json"
  # Include only the public market 3 commitments. Local wallet snapshots stay private.
  $records = 'docs/valantyr/12-validation'
  $tx3 = '737c9dc1f9c4c8e213ca79ad7bf08491797a3d8ba44099605359e87095ce4d76'
  $receipt3 = Get-Content -LiteralPath "$records/receipts/$tx3.json" -Raw | ConvertFrom-Json
  if ($receipt3.transaction -cne $tx3 -or $receipt3.market_id -ne '3' -or
      $receipt3.contract -cne $wallet.contract -or $receipt3.network -ne 'testnet' -or
      $receipt3.evidence_hash -cnotmatch '^[a-f0-9]{64}$') { throw 'Unexpected market 3 receipt' }
  $files += "$records/receipts/$tx3.json"
  $hash3 = $receipt3.evidence_hash
  foreach ($kind in @('evidence','criteria')) {
    $path3 = "$records/$kind/$hash3.json"
    if ((Get-FileHash -LiteralPath $path3 -Algorithm SHA256).Hash -ne $hash3) { throw "Invalid market 3 $kind" }
    $files += $path3
    if ($kind -eq 'evidence') {
      $bundle3 = Get-Content -LiteralPath $path3 -Raw | ConvertFrom-Json
      if ($bundle3.market_id -ne '3' -or $bundle3.criteria_ref -cnotmatch '^sha256:[a-f0-9]{64}$') { throw 'Unexpected market 3 evidence' }
      $hash3 = $bundle3.criteria_ref.Substring(7)
    }
  }
  $sorted = $files | Sort-Object -Unique
  $sums = [Collections.Generic.List[string]]::new()
  foreach ($file in $sorted) {
    if ($file -match '(^/|\\|\.\.|:|\.env|\.dpapi|\.(log|mp4|vtt|ics)$|adversarial-run\.json|node_modules|\.next/|\.git/)') { throw "Invalid package name $file" }
    $item=Get-Item -LiteralPath $file -Force
    if ($item.LinkType -or $item.PSIsContainer) { throw "Non-regular file $file" }
    if ($file -notmatch '\.(wasm|ico)$') {
      $body = [IO.File]::ReadAllText($item.FullName)
      if ($body -cmatch '(\bS[A-Z2-7]{55}\b|-----BEGIN [A-Z ]*PRIVATE KEY-----|sb_secret_[A-Za-z0-9_-]{20,}|gh[pousr]_[a-zA-Z0-9]{32,}|eyJ[a-zA-Z0-9_-]{16,}\.eyJ[a-zA-Z0-9_-]{20,}\.)') {
        throw "Review possible secret in $file"
      }
    }
    $sums.Add((Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash.ToLowerInvariant() + '  ' + $file)
  }
  $name = 'Valantyr-P1-' + (Get-Date -Format 'yyyyMMdd-HHmmss')
  $dest=Join-Path $root "target/$name.zip"
  [IO.Directory]::CreateDirectory((Split-Path -Parent $dest))|Out-Null
  $zip=[IO.Compression.ZipFile]::Open($dest,[IO.Compression.ZipArchiveMode]::Create)
  try {
    foreach ($file in $sorted) {
      [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,(Join-Path $root $file),$file) | Out-Null
    }
    $writer=[IO.StreamWriter]::new($zip.CreateEntry('SHA256SUMS').Open(),[Text.UTF8Encoding]::new($false))
    try { foreach($sum in $sums){$writer.WriteLine($sum)} } finally { $writer.Dispose() }
  } finally { $zip.Dispose() }
  $check=[IO.Compression.ZipFile]::OpenRead($dest)
  try {
    if ($check.Entries.Count -ne $sums.Count+1) {throw 'Unexpected archive size'}
    foreach($sum in $sums){
      $stream=$check.GetEntry($sum.Substring(66)).Open()
      try { if ((Get-FileHash -InputStream $stream).Hash -ne $sum.Substring(0,64)) {throw 'Archive hash mismatch'} }
      finally { $stream.Dispose() }
    }
  } finally { $check.Dispose() }
  Write-Output "$($sums.Count) files verified plus SHA256SUMS"
  Write-Output $dest
  Write-Output (Get-FileHash -LiteralPath $dest).Hash
} finally {Pop-Location}
