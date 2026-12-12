$ErrorActionPreference = 'Stop'
$recordPath = Join-Path $PSScriptRoot '.runtime\process.json'
if (-not (Test-Path -LiteralPath $recordPath)) { Write-Host 'No managed studio process recorded.'; return }
$record = Get-Content -LiteralPath $recordPath -Raw -Encoding utf8 | ConvertFrom-Json
$process = Get-Process -Id $record.processId -ErrorAction SilentlyContinue
if ($process) {
    $sameTime = [Math]::Abs(($process.StartTime.ToUniversalTime() - [DateTime]::Parse($record.started).ToUniversalTime()).TotalSeconds) -lt 2
    $expectedExecutable = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '.venv\Scripts\python.exe'))
    if (-not $sameTime -or $process.Path -ne $expectedExecutable) { throw 'Process identity changed; refusing to stop an unrelated process.' }
    Stop-Process -Id $process.Id
}
Remove-Item -LiteralPath $recordPath
Write-Host 'Studio stopped. Project data and media are retained.'
