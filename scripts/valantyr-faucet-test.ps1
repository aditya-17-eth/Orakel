param(
  [ValidateRange(1024,65535)][int]$Port = 3293,
  [switch]$SubmitTestnet
)
$ErrorActionPreference = 'Stop'
if (-not $IsWindows -or !$SubmitTestnet) { throw 'Requires the authorized Windows testnet QA run.' }
$projectRoot = Split-Path -Parent $PSScriptRoot
$directory = Join-Path $projectRoot 'target/valantyr-faucet'
$keyFile = Join-Path $directory 'qa-wallet.dpapi'
$previous = $env:VALANTYR_FAUCET_QA_SEED
Push-Location -LiteralPath $projectRoot
try {
  if (!(Test-Path -LiteralPath (Join-Path $directory 'receipt-fund.json'))) { throw 'Provision the testnet distributor first.' }
  if (!(Test-Path -LiteralPath $keyFile)) {
    $bytes = [Security.Cryptography.RandomNumberGenerator]::GetBytes(32)
    $generated = ConvertTo-SecureString -String ([Convert]::ToBase64String($bytes)) -AsPlainText -Force
    try {
      $encrypted = [Text.Encoding]::ASCII.GetBytes((ConvertFrom-SecureString -SecureString $generated))
      $file = [IO.File]::Open($keyFile, 'CreateNew', 'Write', 'None')
      try { $file.Write($encrypted,0,$encrypted.Length); $file.Flush($true) } finally { $file.Dispose() }
    } finally { $generated.Dispose(); [Array]::Clear($bytes,0,$bytes.Length) }
  }
  $secured = ConvertTo-SecureString -String ([IO.File]::ReadAllText($keyFile).Trim())
  $env:VALANTYR_FAUCET_QA_SEED = [Net.NetworkCredential]::new('', $secured).Password
  node --experimental-strip-types bots/shared/scripts/verify-faucet-claim.js $Port
  if ($LASTEXITCODE -ne 0) { throw 'The claim QA stopped. Check the receipt journal.' }
} finally {
  $env:VALANTYR_FAUCET_QA_SEED = $previous
  if ($secured) { $secured.Dispose() }
  Pop-Location
}
