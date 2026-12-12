$ErrorActionPreference = 'Stop'
$recordPath = Join-Path $PSScriptRoot '.runtime\process.json'
if (-not (Test-Path -LiteralPath $recordPath)) { Write-Host 'No managed studio process recorded.'; return }
$record = Get-Content -LiteralPath $recordPath -Raw -Encoding utf8 | ConvertFrom-Json
$process = Get-Process -Id $record.processId -ErrorAction SilentlyContinue
if ($process) {
    # PowerShell 7 can deserialize ISO dates as DateTime; Windows PowerShell returns text.
    $startedUtc = if ($record.started -is [DateTime]) { $record.started.ToUniversalTime() } else { [DateTimeOffset]::Parse($record.started).UtcDateTime }
    $sameTime = [Math]::Abs(($process.StartTime.ToUniversalTime() - $startedUtc).TotalSeconds) -lt 2
    $expectedExecutable = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '.venv\Scripts\python.exe'))
    if (-not $sameTime -or $process.Path -ne $expectedExecutable) { throw 'Process identity changed; refusing to stop an unrelated process.' }
    # A Windows venv may start a base-Python child that owns the listening socket.
    $listener = Get-NetTCPConnection -LocalPort 8765 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($listener -and $listener.OwningProcess -ne $process.Id) {
        $child = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
        $parentInfo = Get-CimInstance Win32_Process -Filter "ProcessId=$($process.Id)"
        if ($child.ParentProcessId -ne $process.Id -or $child.CommandLine -ne $parentInfo.CommandLine) { throw 'The listener is not the recorded studio process or its Python child.' }
        Stop-Process -Id $child.ProcessId
    }
    $process.Refresh()
    if (-not $process.HasExited) { Stop-Process -InputObject $process }
}
Remove-Item -LiteralPath $recordPath
Write-Host 'Studio stopped. Project data and media are retained.'
