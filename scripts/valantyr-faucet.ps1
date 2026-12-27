# Windows DPAPI protected, dedicated testnet VUSD distributor.
param(
  [Parameter(Mandatory, Position=0)]
  [ValidateSet('provision','check','web')]
  [string]$Mode,
  [ValidateRange(1024,65535)][int]$Port = 3293,
  [switch]$SubmitTestnet
)
$ErrorActionPreference = 'Stop'
if (-not $IsWindows) { throw 'This local launcher requires Windows DPAPI.' }
if (($Mode -eq 'provision') -ne $SubmitTestnet.IsPresent) { throw 'Provision requires explicit testnet authorization.' }
$projectRoot = Split-Path -Parent $PSScriptRoot
$directory = Join-Path $projectRoot 'target/valantyr-faucet'
$faucetFile = Join-Path $directory 'distributor.dpapi'
$issuerFile = Join-Path $projectRoot 'target/valantyr-testnet/p1.dpapi'
$previousSeed = $env:VALANTYR_FAUCET_SEED
$previousIssuer = $env:VALANTYR_TEST_RUN
$previousFaucet = $env:VUSD_FAUCET_SECRET
$previousSupabaseUrl = $env:SUPABASE_URL
$previousSupabaseKey = $env:SUPABASE_SERVICE_ROLE_KEY
Push-Location -LiteralPath $projectRoot
try {
  if ($Mode -eq 'provision' -and !(Test-Path -LiteralPath $faucetFile)) {
    [void][IO.Directory]::CreateDirectory($directory)
    $bytes = [Security.Cryptography.RandomNumberGenerator]::GetBytes(32)
    $generated = ConvertTo-SecureString -String ([Convert]::ToBase64String($bytes)) -AsPlainText -Force
    try {
      $encrypted = [Text.Encoding]::ASCII.GetBytes((ConvertFrom-SecureString -SecureString $generated))
      $file = [IO.File]::Open($faucetFile, 'CreateNew', 'Write', 'None')
      try { $file.Write($encrypted,0,$encrypted.Length); $file.Flush($true) } finally { $file.Dispose() }
    } finally { $generated.Dispose(); [Array]::Clear($bytes,0,$bytes.Length) }
  }
  if (!(Test-Path -LiteralPath $faucetFile)) { throw 'The protected distributor is not provisioned.' }
  $secured = ConvertTo-SecureString -String ([IO.File]::ReadAllText($faucetFile).Trim())
  $env:VALANTYR_FAUCET_SEED = [Net.NetworkCredential]::new('', $secured).Password
  if ($Mode -eq 'provision') {
    $issuer = ConvertTo-SecureString -String ([IO.File]::ReadAllText($issuerFile).Trim())
    $env:VALANTYR_TEST_RUN = [Net.NetworkCredential]::new('', $issuer).Password
    node bots/shared/scripts/provision-faucet.js provision
  } elseif ($Mode -eq 'check') {
    node bots/shared/scripts/provision-faucet.js check
  } else {
    $env:VUSD_FAUCET_SECRET = (node bots/shared/scripts/provision-faucet.js secret)
    if ($LASTEXITCODE -ne 0 -or $env:VUSD_FAUCET_SECRET -cnotmatch '^S[A-Z2-7]{55}$') { throw 'Unable to read the protected distributor.' }
    $env:VALANTYR_FAUCET_SEED = $null
    # The frozen P1 app uses the verified Mumbai project. Keep legacy env files
    # untouched and supply the existing protected server credential at runtime.
    $hostedKey = Join-Path $projectRoot 'target/valantyr-p1-index/wjgrcwrzolutluwdinwn.dpapi'
    if (Test-Path -LiteralPath $hostedKey) {
      $hostedSecure = ConvertTo-SecureString -String ([IO.File]::ReadAllText($hostedKey).Trim())
      $env:SUPABASE_URL = 'https://wjgrcwrzolutluwdinwn.supabase.co'
      $env:SUPABASE_SERVICE_ROLE_KEY = [Net.NetworkCredential]::new('', $hostedSecure).Password
    }
    Set-Location -LiteralPath (Join-Path $projectRoot 'frontend')
    node node_modules/next/dist/bin/next start -H 127.0.0.1 -p $Port
  }
  if ($LASTEXITCODE -ne 0) { throw 'Faucet operation stopped. Review the receipt journal.' }
} finally {
  $env:VALANTYR_FAUCET_SEED = $previousSeed
  $env:VALANTYR_TEST_RUN = $previousIssuer
  $env:VUSD_FAUCET_SECRET = $previousFaucet
  $env:SUPABASE_URL = $previousSupabaseUrl
  $env:SUPABASE_SERVICE_ROLE_KEY = $previousSupabaseKey
  if ($hostedSecure) { $hostedSecure.Dispose() }
  if ($secured) { $secured.Dispose() }
  if ($issuer) { $issuer.Dispose() }
  Pop-Location
}
