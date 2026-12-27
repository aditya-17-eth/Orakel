# Windows, PowerShell 7. Isolate temporary TESTNET credentials from the app.
param(
  [Parameter(Mandatory)][ValidateSet('setup','open','propose','challenge','resolve','finalize','status')][string]$Step,
  [ValidatePattern('^[a-z0-9-]{1,40}$')][string]$Run = 'rehearsal',
  [switch]$Overnight
)
$ErrorActionPreference = 'Stop'
if (-not $IsWindows) { throw 'This wrapper requires Windows DPAPI.' }
$root = Split-Path -Parent $PSScriptRoot
$directory = Join-Path $root 'target/valantyr-testnet'
$path = Join-Path $directory "$Run.dpapi"
if (-not (Test-Path -LiteralPath $path)) {
  if ($Step -ne 'setup') { throw 'Run setup with the same run name and Windows profile first.' }
  [IO.Directory]::CreateDirectory($directory) | Out-Null
  $key = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
  $protectedKey = ConvertTo-SecureString $key -AsPlainText -Force | ConvertFrom-SecureString
  $protectedKey | Out-File -LiteralPath $path -NoClobber -Encoding ascii
}
$secured = Get-Content -LiteralPath $path | ConvertTo-SecureString
$env:VALANTYR_TEST_RUN = [Net.NetworkCredential]::new('', $secured).Password
try {
  $mode = if ($Overnight) { 'overnight' } else { 'rehearsal' }
  node (Join-Path $root 'bots/shared/scripts/testnet-lifecycle.js') $Run $Step $mode
  if ($LASTEXITCODE -ne 0) { throw "Testnet $Step stopped. Review the last confirmed receipt before retrying." }
} finally {
  $env:VALANTYR_TEST_RUN = $null
}
