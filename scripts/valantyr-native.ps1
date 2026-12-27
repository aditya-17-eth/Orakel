# PowerShell 7. The P1 test roles may sign only the named, bounded operations.
# Wallet signatures happen in the Varial extension, never in this process.
param(
  [Parameter(Mandatory, Position=0)]
  [ValidateSet('preflight','trustline','baseline','fund','create','status','propose','finalize','claim-seed','audit')]
  [string]$Step,
  [ValidatePattern('^[a-f0-9]{64}$')][string]$TrustlineHash,
  [switch]$SubmitTestnet,
  [switch]$LiquidityOnly,
  [switch]$FullRehearsal
)
$ErrorActionPreference='Stop'
if ($LiquidityOnly -and $FullRehearsal) { throw 'Select one rehearsal.' }
$writer=$Step -in @('fund','create','propose','finalize','claim-seed')
if ($writer -ne $SubmitTestnet.IsPresent) { throw 'Use -SubmitTestnet only for an authorized public testnet write.' }
if (($Step -eq 'trustline') -ne [bool]$TrustlineHash) { throw 'Supply a confirmed trustline transaction hash for the trustline step only.' }
$root=Split-Path -Parent $PSScriptRoot
$previous=$env:VALANTYR_TEST_RUN
$env:VALANTYR_TEST_RUN=$null
Push-Location -LiteralPath $root
try {
  if ($writer) {
    $secret=ConvertTo-SecureString -String ([IO.File]::ReadAllText((Join-Path $root 'target/valantyr-testnet/p1.dpapi')).Trim())
    $env:VALANTYR_TEST_RUN=[Net.NetworkCredential]::new('', $secret).Password
  }
  if ($FullRehearsal) {
    node bots/shared/scripts/native-varial.js $Step '--full5'
  } elseif ($LiquidityOnly) {
    node bots/shared/scripts/native-varial.js $Step '--lp4'
  } else {
    node bots/shared/scripts/native-varial.js $Step $TrustlineHash
  }
  if ($LASTEXITCODE) { throw "P1 native $Step stopped. Check the saved receipts before retrying." }
} finally {
  $env:VALANTYR_TEST_RUN=$previous
  if ($secret) { $secret.Dispose() }
  Pop-Location
}
