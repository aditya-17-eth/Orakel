param(
  [string]$Url = 'http://127.0.0.1:3689/api/x402/market-report?market=6',
  [switch]$SubmitTestnet
)
$ErrorActionPreference = 'Stop'
if (-not $IsWindows -or !$SubmitTestnet) { throw 'Use -SubmitTestnet for the isolated 0.01 test VUSD payment.' }
$endpoint = [Uri]$Url
$production = $endpoint.Scheme -eq 'https' -and $endpoint.Host -eq 'orakel-one.vercel.app'
$local = $endpoint.Scheme -eq 'http' -and $endpoint.Host -in @('localhost','127.0.0.1')
if (!$production -and !$local) { throw 'Use the Valantyr deployment or a local test server.' }
$root = Split-Path -Parent $PSScriptRoot
$directory = Join-Path $root $(if ($production) { 'target/valantyr-x402-production' } else { 'target/valantyr-x402' })
[void][IO.Directory]::CreateDirectory($directory)
$keyFile = Join-Path $directory 'buyer.dpapi'
$previous = $env:VALANTYR_X402_BUYER
Push-Location -LiteralPath $root
try {
  if (!(Test-Path -LiteralPath $keyFile)) {
    $bytes = [Security.Cryptography.RandomNumberGenerator]::GetBytes(32)
    $generated = ConvertTo-SecureString -String ([Convert]::ToBase64String($bytes)) -AsPlainText -Force
    try {
      $encrypted = [Text.Encoding]::ASCII.GetBytes((ConvertFrom-SecureString -SecureString $generated))
      $file = [IO.File]::Open($keyFile,'CreateNew','Write','None')
      try { $file.Write($encrypted,0,$encrypted.Length); $file.Flush($true) } finally { $file.Dispose() }
    } finally { $generated.Dispose(); [Array]::Clear($bytes,0,$bytes.Length) }
  }
  $secured = ConvertTo-SecureString -String ([IO.File]::ReadAllText($keyFile).Trim())
  $env:VALANTYR_X402_BUYER = [Net.NetworkCredential]::new('', $secured).Password
  node --experimental-strip-types frontend/test/x402-live.mjs $Url
  if ($LASTEXITCODE) { throw 'The x402 test stopped. Inspect the local receipt journal before retrying.' }
} finally {
  $env:VALANTYR_X402_BUYER = $previous
  if ($secured) { $secured.Dispose() }
  Pop-Location
}
