$ErrorActionPreference = 'Stop'
$studioRoot = $PSScriptRoot
Set-Location -LiteralPath $studioRoot
foreach ($dependency in @('node', 'pnpm', 'uv')) {
    if (-not (Get-Command $dependency -ErrorAction SilentlyContinue)) {
        throw "Missing $dependency. Install Node.js 24 LTS, pnpm 11 and uv. See docs/installation.md."
    }
}
if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
    Write-Warning 'FFmpeg is missing. Install with: winget install Gyan.FFmpeg . Project and prompt workflows still work.'
}
uv sync --python 3.13 --locked
if ($LASTEXITCODE -ne 0) { throw 'Python dependency installation failed.' }
pnpm install --frozen-lockfile
if ($LASTEXITCODE -ne 0) { throw 'Frontend dependency installation failed.' }
pnpm build
if ($LASTEXITCODE -ne 0) { throw 'Production build failed.' }
uv run python scripts/bootstrap.py
if ($LASTEXITCODE -ne 0) { throw 'Database initialization failed.' }
Write-Host 'Setup complete. Run .\start.ps1 to open Firefly Film Studio.' -ForegroundColor Green
