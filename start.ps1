param([switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$studioRoot = $PSScriptRoot
Set-Location -LiteralPath $studioRoot
$pythonPath = Join-Path $studioRoot '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $pythonPath)) { throw 'Run .\setup.ps1 first.' }
if (-not (Test-Path -LiteralPath (Join-Path $studioRoot 'apps\web\dist\index.html'))) { throw 'Run .\setup.ps1 to build the interface first.' }
$runtimePath = Join-Path $studioRoot '.runtime'
New-Item -Path $runtimePath -ItemType Directory -Force | Out-Null
$address = 'http://127.0.0.1:8765'
$alreadyRunning = Get-NetTCPConnection -LocalPort 8765 -State Listen -ErrorAction SilentlyContinue
if ($alreadyRunning) {
    try { $existingHealth = Invoke-RestMethod "$address/api/health" -TimeoutSec 2 } catch { throw 'Port 8765 is occupied by another service. Close it before starting the studio.' }
    if ($existingHealth.version -ne '0.1.0' -or -not $existingHealth.local_only) { throw 'Port 8765 is occupied by an unrecognized service.' }
    Write-Host 'The local studio is already running.'
    if (-not $NoBrowser) { Start-Process $address }
    return
}
$process = Start-Process -FilePath $pythonPath -ArgumentList @('-m','uvicorn','apps.api.main:app','--host','127.0.0.1','--port','8765') -WorkingDirectory $studioRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $runtimePath 'api.log') -RedirectStandardError (Join-Path $runtimePath 'api-error.log')
@{ processId = $process.Id; started = $process.StartTime.ToUniversalTime().ToString('o'); executable = $pythonPath } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $runtimePath 'process.json') -Encoding utf8
for ($attempt = 0; $attempt -lt 60; $attempt++) {
    try {
        $health = Invoke-RestMethod "$address/api/health" -TimeoutSec 2
        if ($health.status -eq 'ok') {
            if (-not $NoBrowser) { Start-Process $address }
            Write-Host "Firefly Film Studio: $address" -ForegroundColor Green
            return
        }
    } catch { Start-Sleep -Milliseconds 250 }
    if ($process.HasExited) { throw "Backend exited. Read $runtimePath\api-error.log" }
}
throw "Backend startup timed out. Read $runtimePath\api-error.log"
