# Run from the repository with both npm dependency trees installed.
$ErrorActionPreference = 'Stop'
$server = $PSScriptRoot
$client = Join-Path (Split-Path $server) 'client'
$tmp = (New-Item -Force -ItemType Directory (Join-Path $server 'dist/tmp')).FullName
$env:TEMP = $env:TMP = $tmp
$env:npm_config_cache = Join-Path $tmp 'npm'
$browser = Join-Path $tmp 'browser'
$lk = (New-Item -Force -ItemType Directory (Join-Path $tmp 'livekit')).FullName
$exe = Join-Path $lk 'livekit-server.exe'
if (!(Test-Path $exe)) {
    $zip = Join-Path $lk 'lk.zip'
    Invoke-WebRequest 'https://github.com/livekit/livekit/releases/download/v1.14.1/livekit_1.14.1_windows_amd64.zip' -OutFile $zip
    if ((Get-FileHash $zip).Hash -ne 'E97E314CDE8907ED0A99AEBCA43F569F9E1DDB0A04E995C37BD04C4ACF202734') { throw 'LiveKit release hash mismatch' }
    Expand-Archive -LiteralPath $zip -DestinationPath $lk -Force
}
if ((Get-FileHash $exe).Hash -ne '7A01A65B6BDA14CC832A309998C41976A290364B2D55DF5615B25AF461B7A9B9') { throw 'LiveKit binary hash mismatch' }
if (!(Test-Path "$browser/node_modules/playwright-core/package.json")) {
    npm.cmd install --prefix $browser playwright-core@1.66.1 --ignore-scripts --no-fund --no-audit
    if ($LASTEXITCODE) { throw 'Playwright installation failed' }
}
$env:REACT_APP_SUPABASE_URL = 'http://127.0.0.1:3302'
$env:REACT_APP_SUPABASE_ANON_KEY = 'fixture-anon'
$env:REACT_APP_API_URL = 'http://127.0.0.1:3301'
$env:REACT_APP_LIVEKIT_URL = 'ws://127.0.0.1:7880'
$env:BUILD_PATH = Join-Path $tmp 'browser-ui'
npm.cmd --prefix $server run build
if ($LASTEXITCODE) { throw 'Server build failed' }
npm.cmd --prefix $client run build
if ($LASTEXITCODE) { throw 'Client build failed' }
$livekit = Start-Process -FilePath $exe -WorkingDirectory $server -ArgumentList '--dev --config livekit-local.yaml --bind 127.0.0.1 --port 7880' -WindowStyle Hidden -PassThru
try {
    Start-Sleep -Seconds 2
    if ($livekit.HasExited) { throw 'LiveKit failed to start' }
    node (Join-Path $server 'browser-test.cjs')
    if ($LASTEXITCODE) { throw 'Browser QA failed' }
} finally {
    if (!$livekit.HasExited) { $livekit.Kill(); $livekit.WaitForExit() }
}
