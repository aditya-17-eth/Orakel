# P1 testnet only. The protected admin credential is read only for create.
param(
  [Parameter(Mandatory, Position=0)][ValidateSet('plan','create','status','observe')][string]$Mode,
  [string]$ResolveAt,
  [ValidateSet('crypto_price','forex','tokenized_stock')][string]$Category = 'crypto_price',
  [string]$Asset = 'BTC',
  [string]$Threshold = 'auto',
  [ValidateRange(1,10000)][int]$Liquidity = 100,
  [ValidateRange(1,10000)][int]$Bond = 100,
  [ValidateRange(1,10000)][int]$PositionCap = 50,
  [ValidateRange(60,86400)][int]$DisputeWindow = 900,
  [ValidatePattern('^[a-f0-9]{64}$')][string]$Listing,
  [switch]$SubmitTestnet
)
$ErrorActionPreference = 'Stop'
if (($Mode -eq 'create') -ne $SubmitTestnet.IsPresent) { throw 'Use -SubmitTestnet only to authorize creation.' }
$root = Split-Path -Parent $PSScriptRoot
$previous = $env:VALANTYR_TEST_RUN
$env:VALANTYR_TEST_RUN = $null
Push-Location -LiteralPath $root
try {
  if ($Mode -eq 'create') {
    $secret = ConvertTo-SecureString -String ([IO.File]::ReadAllText((Join-Path $root 'target/valantyr-testnet/p1.dpapi')).Trim())
    $env:VALANTYR_TEST_RUN = [Net.NetworkCredential]::new('', $secret).Password
  }
  if ($Mode -eq 'plan') {
    if (!$ResolveAt) { throw 'Supply -ResolveAt as an ISO UTC timestamp.' }
    node bots/shared/scripts/judge-market.js plan $ResolveAt $Asset $Threshold $Liquidity $Bond $PositionCap $DisputeWindow $Category
  } else {
    if (!$Listing) { throw 'Supply the listing digest from plan.' }
    node bots/shared/scripts/judge-market.js $Mode $Listing
  }
  if ($LASTEXITCODE) { throw "Market $Mode stopped. Inspect the reported error and saved intent before retrying." }
} finally {
  $env:VALANTYR_TEST_RUN = $previous
  if ($secret) { $secret.Dispose() }
  Pop-Location
}
