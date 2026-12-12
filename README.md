# Firefly AI Film Studio

A local-first Vietnamese filmmaking workspace for Windows. React + FastAPI + SQLite,
with an independent 60-shot animal comedy example and a manual Adobe Firefly workflow.

This is a working initial release, **not the completed production application described
in the full product brief**. The functional core is implemented; advanced editing, ML,
official paid provider adapters and installer validation remain on the roadmap.

![Vietnamese storyboard workspace](docs/screenshots/studio.png)

## Launch on Windows

Install Node.js 24 LTS, pnpm 11, uv and FFmpeg, then run:

```powershell
.\setup.ps1
.\start.ps1
```

Open [the local studio](http://127.0.0.1:8765). The original sample **Hai con mèo và chiếc
cổng sắt** opens automatically. Use `stop.ps1` to stop the managed server. No account,
Docker, GPU or paid API key is required. See [installation](docs/installation.md).

## Working features

- Project creation, duplication, archiving, search, autosave, revision conflicts,
  version restoration, JSON import and portable ZIP backup/restore.
- Character, environment and prop bibles; identity prompts, locks, references and
  downstream review flags. Media is copied to disk, hashed and checked for duplicates.
- Grid, table, storyboard timeline and node graph; reorder, duplicate, split, delete,
  status filters and editable shot inspector. Cinematic camera and lens presets.
- XLSX/CSV preview with flexible column mapping; English image and timed video prompt
  compiler; Vietnamese script, dialogue and subtitles. Manual schema-validated AI Director.
- Configurable model entitlements/pricing; unknown prices remain unknown. Persistent,
  idempotent manual queue with actual-credit bookkeeping and restart reconciliation.
- Manifest V3 Firefly form assistant with one-time pairing, optional site access and confirmed local import. [Installation, capabilities and test results](docs/FIREFLY_INTEGRATION_STATUS.md).
- Video playback, presentation-timestamp frame stepping, native-size PNG extraction,
  contact sheets and clearly labeled sampled quality heuristics. No cloud upload.
- Non-destructive clip manifest, approved-media rough cut, clip trims/splits, SRT/VTT
  editing/export, sequential V1 H.264/AAC rendering with audio mixing and portable editor fallback.
- Vietnamese/English interface, dark/light modes, undo/redo, keyboard shortcuts,
  original SVG previs and an Electron shell with Windows packaging configuration.

Demo illustrations are original SVG placeholders, **not generated production assets**.
The sample has 60 original shots totaling 180 seconds; no generation credits were spent.

## Development and checks

```powershell
uv sync --python 3.13 --locked
pnpm install --frozen-lockfile
uv run uvicorn apps.api.main:app --host 127.0.0.1 --port 8765
# In another terminal:
pnpm dev
```

```powershell
uv run pytest -q
uv run ruff check backend apps/api tests scripts
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm --filter @firefly/extension test
pnpm --filter @firefly/web exec playwright install chromium
pnpm test:e2e
```

End-to-end tests use separate ports 5174 and 8766 with an isolated temporary data
directory, leaving the running studio on 8765 available. Unit tests also use a separate database.

## Documentation

[Architecture](docs/architecture.md) · [Research](docs/research.md) ·
[Integration feasibility](docs/integration-feasibility.md) ·
[Vietnamese user guide](docs/user-guide-vi.md) · [Workflow](docs/workflow.md) ·
[Development](docs/development.md) · [Provider integration](docs/provider-integration.md) ·
[Roadmap](docs/roadmap.md) · [Verified progress](PROGRESS.md)

Original application code is MIT licensed. No upstream project code or assets were
copied. Adobe Firefly is an Adobe trademark; this independent application is not an
Adobe product. Consumer subscriptions do not imply API access.
