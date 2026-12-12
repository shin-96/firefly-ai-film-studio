# Progress — 2026-12-12

## Result

An independently implemented, runnable local film-production workspace is available.
Foundation and the main Phase 1 workflow are implemented, with usable manual/local
slices of Phases 2–5 and an Electron shell. **The full product brief is not complete;
this is not yet a production-qualified desktop release.** See TASKS.md and docs/roadmap.md.

The interface defaults to Vietnamese with English and dark/light switching. The
original 60-shot sample totals 180 seconds, with bibles, camera data, dialogue,
prompts, XLSX/CSV/SRT and SVG previs. No external generation ran or spent credits.
Requested model names remain unverified registry entries until confirmed by the user.

## Delivered

- SQLite WAL/Alembic, revision-conflict protection, serialized autosave/history,
  approved-media immutability, checksum-verified portable backup and restore.
- Bibles, references/review flags, four storyboard views, Excel mapping/preview,
  image/motion prompt compilation, bilingual camera presets and real media previews.
- Persistent idempotent manual Firefly queue, budget reservations, atomic actual-credit
  recording and restart reconciliation. No automated external submission.
- MV3 prompt assistant with one-time pairing/scoped read-only API and manual AI Director.
- Local PTS/VFR inspection, native PNGs, contact sheets and bounded labeled QC heuristics.
- Non-destructive clips, approved-media rough cut, subtitles and real H.264/AAC render
  with source audio plus trimmed/delayed/time-stretched/volume-adjusted audio tracks.
- Portable editor fallback, same-origin production serving, Windows scripts, CI,
  Electron shell and documentation. No native CapCut compatibility is claimed.

## Verification notes

Final counts are recorded after the final check pass below. Backend/media tests run
against temporary data with original FFmpeg fixtures. E2E owns isolated servers/data.
Autosave tests cover in-flight edits and a clean flush followed by editing.
The actual production UI opened in the in-app browser. Browser screenshot capture was
unavailable; visual inspection used the E2E harness's own 1536×960 rendered screenshot.
Windows start and stop were exercised successfully.

Fixed during verification: returned-envelope timestamp validation, empty end-of-video
samples, a settled clean-save promise blocking later autosaves, live FileList clearing
before async upload, and implicit FFmpeg audio-format conversion adding DC offset to
silence. Explicit planar-float conversion now passes the audio-delay waveform test.

Current Starlette emits one upstream TestClient/httpx deprecation warning; tests pass.
The extension's actual Chrome installation and the frozen sidecar/installer have not
been runtime-validated. No publishing, push or paid generation was performed.

## Exact next tasks

1. Validate PyInstaller + Electron installer on clean Windows before distribution.
2. Generate TypeScript contracts; split growing views/routers, add relation validation,
   pagination, thumbnails/proxies and streaming import cleanup.
3. Expand reference taxonomy, comparisons/contact sheets, bulk edits, templates and relinking.
4. Add verified official provider/LLM adapters only with authorized credentials,
   OS-keyring storage, explicit uploads, budget consent and reconciliation tests.
5. Add priority/dependency/rate-limit scheduling, optimizer modes and cost reporting.
6. Expand full-video analysis, visual multitrack editing, subtitle burn-in, fades/WAV
   stems, open interchange and accessibility/performance coverage.
7. Harden pairing rate limits/token expiry, import rollback cleanup and render-process
   shutdown; stress-test concurrent task completions.

Never mark remaining features complete without implementation and verification.

## Final verified checks

- Backend: 38 tests passed, including real frame/PTS/VFR/contact-sheet/render/audio checks.
- Frontend: 7 tests passed for history, locales, shot search/selection and autosave.
- Browser E2E: 5 tests passed, including 60-shot import/reopen, media approval/rough-cut
  ZIP export, Director/bible/theme/locale workflows and compact navigation.
- Extension: 1 message-validation test passed; TypeScript build passed.
- `pnpm typecheck`, `pnpm lint`, Python Ruff and `pnpm build` passed.
- `setup.ps1` and managed `start.ps1`/`stop.ps1` were exercised on this Windows host.
- Reviewed desktop and 390×844 compact screenshots. The screenshot fixture's imported
  one-pixel image is intentionally plain; no fake production media was substituted.

Desktop screenshot: docs/screenshots/studio.png. All test fixtures and storage are
separate from the user's production data directory.

## Storyboard usability follow-up

User reported the storyboard region was too short and difficult to scroll/use.
Replaced nested storyboard scrolling with one full-height main scroll surface and
a wider, contrasting scrollbar. The heading scrolls away while view/scene controls
remain sticky. Timeline starts collapsed. Added an expanded storyboard mode that
hides surrounding panels and restores them with the same button or Escape. Enlarged
storyboard text and interaction targets. E2E now uses separate 5174/8766 ports so
verification does not stop the running studio or touch its data.

Verified this follow-up with 6 passing E2E workflows, including a 1280×600 window:
End reaches the last shot, filters remain visible, expansion adds over 350 px of
width and Escape restores panels. Existing 7 frontend and 38 backend tests, lint,
type checks and builds also passed. No project content or user media was changed.
