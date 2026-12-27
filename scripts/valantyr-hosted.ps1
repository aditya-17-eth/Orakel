# Windows-only local launcher. Never supply a key on the command line.
[CmdletBinding()]
param(
    [Parameter(Mandatory,Position=0)]
    [ValidateSet('setup','sync','watch','verify','web','health','check','native-history','seed-history','catchup','preview')]
    [string]$Mode,
    [ValidateRange(1024,65535)][int]$Port = 3676
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$state = Join-Path $root 'target/valantyr-p1-index'
$project = 'wjgrcwrzolutluwdinwn'
$keyFile = Join-Path $state "$project.dpapi"
$run = Get-Content -LiteralPath (Join-Path $root 'docs/valantyr/12-validation/runs/p1.json') -Raw | ConvertFrom-Json
if ($env:OS -ne 'Windows_NT' -or $run.network -ne 'testnet' -or $run.run -ne 'p1' -or
    $run.contract -cne 'CARA5PS75JBCNKQREP752JZ74X6KNELGCXJMSDT5PJ2YJMGB7K6NTMOT' -or
    $run.tx.deploy.ledger -ne 6388855) { throw 'Expected the frozen Windows P1 testnet configuration.' }
$endpoint = 'https://soroban-testnet.stellar.org'
$settings = @{
    VALANTYR_HOSTED_PROJECT=$project
    SUPABASE_URL="https://$project.supabase.co"
    NETWORK='testnet'; MARKET_ABI='v1'; CONTRACT_ID=$run.contract; USDC_SAC=$run.token
    RPC_URL=$endpoint; SUBMIT_RPC_URL=$endpoint; NETWORK_PASSPHRASE='Test SDF Network ; September 2015'
    INDEXER_START_LEDGER=[string]$run.tx.deploy.ledger
    INDEXER_CHECKPOINT_PATH=(Join-Path $state "$project.checkpoint.json")
    INDEXER_POLL_MS='10000'
    LIE_MODE='false'; KEEPER_SECRET=''; PINATA_JWT=''; TELEGRAM_BOT_TOKEN=''; TELEGRAM_CHAT_ID=''
    NEXT_TELEMETRY_DISABLED='1'; PORT=[string]$Port
}
function Request-ValantyrServerKey {
    Add-Type -AssemblyName PresentationFramework
    $window = New-Object System.Windows.Window
    $window.Title = 'Valantyr - Local testnet indexer'
    $window.Width = 490
    $window.Height = 242
    $window.WindowStartupLocation = 'CenterScreen'
    $window.ResizeMode = 'NoResize'
    $panel = New-Object System.Windows.Controls.StackPanel
    $panel.Margin = 20
    $window.Content = $panel
    $info = New-Object System.Windows.Controls.TextBlock
    $info.TextWrapping = 'Wrap'
    $info.Text = "valantyr-testnet / Mumbai / $project. Paste the existing Supabase secret key. Verify the 29 public events and save the key encrypted for this Windows account only."
    $info.FontSize = 14
    [void]$panel.Children.Add($info)
    $field = New-Object System.Windows.Controls.PasswordBox
    $field.Height = 30
    $field.Margin = '0,14,0,14'
    [System.Windows.Automation.AutomationProperties]::SetName($field,'Supabase secret key')
    [void]$panel.Children.Add($field)
    $save = New-Object System.Windows.Controls.Button
    $save.Height = 32
    $save.Content = 'Verify and save locally'
    $save.IsDefault = $true
    $save.Add_Click({ $window.DialogResult = $true })
    [void]$panel.Children.Add($save)
    $window.Add_ContentRendered({ [void]$field.Focus() })
    if (!$window.ShowDialog()) { throw 'Setup cancelled.' }
    return $field.SecurePassword
}
if ($Mode -eq 'check') {
    Write-Output "P1 testnet, $project, ledger $($run.tx.deploy.ledger), encrypted key present: $(Test-Path -LiteralPath $keyFile)"
    return
}
if ($Mode -eq 'setup') {
    if (Test-Path -LiteralPath $keyFile) { throw 'An encrypted key already exists. Run verify.' }
    $secure = Request-ValantyrServerKey
} else {
    if (!(Test-Path -LiteralPath $keyFile)) { throw 'Run setup under the Windows account that will operate the indexer.' }
    $secure = ConvertTo-SecureString -String ([IO.File]::ReadAllText($keyFile))
}
$previous = @{}
$lease = $null
Push-Location -LiteralPath $root
try {
    $settings.SUPABASE_SERVICE_ROLE_KEY = [Net.NetworkCredential]::new('', $secure).Password
    if ($settings.SUPABASE_SERVICE_ROLE_KEY -cnotmatch '^sb_secret_[A-Za-z0-9_-]{20,}$') { throw 'Expected a Supabase server secret.' }
    foreach ($k in $settings.Keys) {
        $previous[$k] = [Environment]::GetEnvironmentVariable($k,'Process')
        [Environment]::SetEnvironmentVariable($k,$settings[$k],'Process')
    }
    if ($Mode -in @('setup','verify')) {
        node bots/shared/scripts/verify-hosted.js
        if ($LASTEXITCODE) { throw 'Hosted P1 verification failed.' }
        if ($Mode -eq 'setup') {
            [void][IO.Directory]::CreateDirectory($state)
            $bytes = [Text.Encoding]::ASCII.GetBytes((ConvertFrom-SecureString -SecureString $secure))
            $file = [IO.File]::Open($keyFile,'CreateNew','Write','None')
            try { $file.Write($bytes,0,$bytes.Length); $file.Flush($true) } finally { $file.Dispose() }
            Write-Output 'Verified and stored with Windows DPAPI.'
        }
        return
    }
    if ($Mode -in @('sync','watch','catchup')) {
        # The OS releases this lock even if a local writer exits unexpectedly.
        $lease = [IO.File]::Open((Join-Path $state "$project.writer.lock"),'OpenOrCreate','ReadWrite','None')
    }
    switch ($Mode) {
        'native-history' { node bots/shared/scripts/verify-native-history.js }
        'seed-history' { node bots/shared/scripts/verify-native-history.js --seed-history }
        'web'    { node scripts/valantyr-web.mjs p1 dev }
        'preview' { node scripts/valantyr-web.mjs p1 start }
        'catchup' { node bots/shared/scripts/indexer.js --once --read-only }
        'sync'   { node bots/shared/scripts/indexer.js --once }
        'watch'  {
            # Keep native stderr separate from PowerShell's terminating error stream.
            # A transient RPC warning should not stop the scheduled indexer.
            $worker = Start-Process -FilePath (Get-Command node.exe).Source `
                -ArgumentList 'bots/shared/scripts/indexer.js' -WorkingDirectory $root `
                -WindowStyle Hidden -Wait -PassThru `
                -RedirectStandardOutput (Join-Path $state 'indexer.stdout.log') `
                -RedirectStandardError (Join-Path $state 'indexer.stderr.log')
            if ($worker.ExitCode -ne 0) { throw "P1 watch worker exited with $($worker.ExitCode)." }
            $LASTEXITCODE = 0
        }
        'health' { node bots/shared/scripts/status.js --worker }
    }
    if ($LASTEXITCODE) { throw "P1 $Mode failed." }
} finally {
    if ($lease) { $lease.Dispose() }
    foreach ($k in $previous.Keys) { [Environment]::SetEnvironmentVariable($k,$previous[$k],'Process') }
    $settings.SUPABASE_SERVICE_ROLE_KEY = $null
    $secure.Dispose()
    Pop-Location
}
