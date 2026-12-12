$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
pnpm build
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
uv run --with pyinstaller pyinstaller --noconfirm --name firefly-api --onedir --collect-submodules backend --collect-submodules apps.api --add-data 'apps/web/dist;apps/web/dist' --add-data 'backend/migrations;backend/migrations' --add-data 'alembic.ini;.' scripts/desktop-entry.py
if ($LASTEXITCODE -ne 0) { throw 'Backend packaging failed' }
pnpm --filter @firefly/desktop package:win
if ($LASTEXITCODE -ne 0) { throw 'Installer packaging failed' }
Write-Host 'Unsigned installer written to release/. FFmpeg must be installed separately.'
