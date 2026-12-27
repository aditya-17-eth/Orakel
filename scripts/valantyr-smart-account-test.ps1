param([switch]$SubmitTestnet)
$ErrorActionPreference='Stop'
if (!$IsWindows -or !$SubmitTestnet) { throw 'Use -SubmitTestnet for the isolated smart-account pilot.' }
$root=Split-Path -Parent $PSScriptRoot
$directory=Join-Path $root 'target/valantyr-smart-account'
[void][IO.Directory]::CreateDirectory($directory)
$keyFile=Join-Path $directory 'pilot.dpapi'
$previous=$env:VALANTYR_SMART_ACCOUNT_PILOT
Push-Location -LiteralPath $root
try {
  if (!(Test-Path -LiteralPath $keyFile)) {
    $bytes=[Security.Cryptography.RandomNumberGenerator]::GetBytes(32)
    $generated=ConvertTo-SecureString -String ([Convert]::ToBase64String($bytes)) -AsPlainText -Force
    try {
      $encrypted=[Text.Encoding]::ASCII.GetBytes((ConvertFrom-SecureString -SecureString $generated))
      $file=[IO.File]::Open($keyFile,'CreateNew','Write','None')
      try {$file.Write($encrypted,0,$encrypted.Length);$file.Flush($true)}finally{$file.Dispose()}
    }finally{$generated.Dispose();[Array]::Clear($bytes,0,$bytes.Length)}
  }
  $secured=ConvertTo-SecureString -String ([IO.File]::ReadAllText($keyFile).Trim())
  $env:VALANTYR_SMART_ACCOUNT_PILOT=[Net.NetworkCredential]::new('', $secured).Password
  node --experimental-strip-types integrations/smart-account/pilot.mjs
  if($LASTEXITCODE){throw 'Smart-account pilot stopped. Inspect the saved receipts before retrying.'}
}finally{
  $env:VALANTYR_SMART_ACCOUNT_PILOT=$previous
  if($secured){$secured.Dispose()}
  Pop-Location
}
