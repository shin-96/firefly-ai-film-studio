$ErrorActionPreference = 'Stop'
$studioRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $studioRoot
$api = Start-Process -FilePath (Join-Path $studioRoot '.venv\Scripts\python.exe') -ArgumentList @('-m','uvicorn','apps.api.main:app','--host','127.0.0.1','--port','8765','--reload') -WorkingDirectory $studioRoot -WindowStyle Hidden -PassThru
try { pnpm dev } finally { if (-not $api.HasExited) { Stop-Process -Id $api.Id } }
