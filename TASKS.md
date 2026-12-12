# Implementation tracker

Checkboxes describe specific verified deliverables, not entire production phases.

## Phase 0

- [x] Research all three references and official Adobe docs; independent architecture/licensing
- [x] pnpm/uv monorepo, locked dependencies, FastAPI, SQLite WAL and frozen Alembic migration
- [x] Authenticated loopback API, scoped pairing, managed media/archive boundaries
- [x] Windows scripts, CI and English/Vietnamese documentation

## Phase 1

- [x] Project CRUD, duplicate/archive/search, autosave, revisions/restore and ZIP/JSON import/export
- [x] Character/environment/prop bibles, identity/reference editing and downstream review flags
- [x] Four storyboard views, reorder/duplicate/split/delete/filter/search and shot inspector
- [x] Full-height single storyboard scroll surface, sticky controls, larger targets and expanded focus mode
- [x] XLSX/CSV mapping/preview; original 60-shot/180-second screenplay, bibles, prompts, dialogue and SRT
- [x] Structured prompt compiler, bilingual camera presets, disk media/hash/deduplication/approvals
- [x] Character poses/angles/expressions, environment views, side-by-side reference comparison, master preview and paginated PNG contact sheets
- [x] Project media-folder picker for future imports and checksum-verified missing-file relinking
- [x] Filtered multi-selection, bulk framing/duration/models/references/prompt compilation and adjacent same-scene merge with undo and revision history
- [x] Project templates from bibles/settings, reusable model-specific prompt blocks with variables and saved-revision prompt diffs

## Phases 2–3

- [x] Manual Firefly handoff and explicit provider capabilities
- [x] Persistent queue, idempotency, pause/resume/cancel, real results, atomic credits and restart recovery
- [x] Editable model registry, unknown prices, reserve-aware estimates and actual credit ledger
- [x] MV3 side-panel build, one-time pairing, read-only messages and validation test
- [x] Manual AI Director schema instruction/import, TXT/MD/DOCX scripts and continuity recommendations
- [x] Manual handoff scheduling with priorities, acyclic dependencies, global concurrency and rolling per-minute limits
- [x] Separate image/video models, three recommendation modes, quality ratings, reserve-aware comparisons and actual usage by scene/model/month/take
- [x] Idempotent follow-up takes, repeat costs and opt-in polling/import from a selected download folder
- [x] Unpacked MV3 panel in Chromium with pairing, reference previews, model switching and revocation
- [x] Optional Ollama Director adapter with local model discovery and schema-validated draft review
- [ ] Live Ollama inference with installed weights, authorized official Adobe and additional LLM adapters
- [ ] External provider scheduling/reconciliation, closed-library background ingestion and installed Chrome toolbar validation

## Phases 4–5

- [x] FFprobe metadata, bounded PTS stepping with VFR regression and native PNG extraction
- [x] Playback speed, fit/native zoom/pan, contact sheets and labeled sampled QC/cut proposals
- [x] Approved-media rough cut, clip trim/split/duplicate/speed/volume and non-destructive manifest
- [x] Vietnamese SRT editing/import/export, VTT export and audio-to-timeline assignment
- [x] Actual V1 H.264/AAC render with source audio and trimmed/delayed/volume-adjusted audio mixing
- [x] Explicit upscaling choice, portable media/timeline/subtitle fallback
- [ ] Full optical-flow/scene/audio/semantic analysis, thumbnail cache and HTML/PDF reports
- [ ] Full visual multitrack editor, ripple/snapping/transitions/keyframes, subtitle burn-in/WAV stems
- [ ] Validated native CapCut exporter; current UI correctly declines compatibility claims

## Phase 6

- [x] Sandboxed Electron shell and Windows sidecar/NSIS packaging configuration
- [x] Backend/frontend/extension/E2E tests, actual FFmpeg fixtures, lint/types/production builds
- [x] Actual local UI opened, rendered screenshot visually reviewed, Windows startup/shutdown exercised
- [ ] Frozen sidecar/installer execution on clean Windows, signing and release qualification
- [ ] Full brief completion, performance/accessibility/security release review

## Firefly browser integration

- [x] Paired shot dispatch, optional Firefly site permission, form diagnostics and explicit preparation receipts.
- [x] Local result import, thumbnail review, confirmed shot association and follow-up take history.
- [ ] Qualify signed-in account variants and the live Vietnamese interface. Document observations by model and locale.
