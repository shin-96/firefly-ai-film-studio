# Architecture

## Runtime

`apps/web` is a Vite React/TypeScript workstation. Zustand manages selected shots and
bounded undo history. TanStack Query owns server reads and invalidation. React Flow
renders shot relationships; dnd-kit handles grid sorting. React Hook Form and Zod
validate project creation. Tailwind v4 is configured alongside semantic workstation
CSS. The small shadcn-style UI layer uses Radix Dialog, CVA, clsx and tailwind-merge.

`apps/api/main.py` composes the FastAPI API and serves the built web interface from
the same loopback origin. Domain modules under `backend` implement project persistence,
schemas, prompt compilation, model/pricing registry, imports, media and exports.
The current flat domain-module layout deliberately avoids empty abstraction packages.
`packages/contracts` contains generated canonical Pydantic JSON schemas. Frontend
transport types contain no provider, billing, import or prompt business logic.

`apps/extension` pairs a Manifest V3 side panel with the loopback API. With optional
Firefly host access, the service worker runs a bundled form assistant in an isolated world on the selected generation page. `apps/desktop` is an Electron host with isolated,
sandboxed web content. It starts a loopback Python sidecar and limits external URLs.

## Persistence and transactions

SQLite uses WAL, foreign-key enforcement and a busy timeout. Alembic migration 0001
creates project, version, task and settings tables. A project aggregate is validated
by Pydantic and stored as JSON with an indexed ID/name and monotonic revision.
This favors atomic cross-shot editing over prematurely distributing the domain.
Expected-revision conditional updates reject stale saves. Each successful update
stores the prior document in version history. Restoring a version keeps accumulated
assets and the actual credit ledger. It never deletes source media.

Assets live under `data/projects/<id>/assets`. Uploads are copied, decoded/probed,
hashed with SHA-256 and deduplicated per shot. Approved asset hashes and paths are
immutable. Changing a character identity prompt or master image flags affected shots.
Duplicate projects share immutable media paths; portable restore creates new files.
There is no media garbage collector or automatic source deletion.

Zustand keeps at most 40 edit snapshots. Debounced autosave serializes saves, updates
the revision and preserves any edits made while a request was in flight. Bulk server
operations flush edits first. Window close warns when unsaved changes remain.

## Queue and external side effects

Manual jobs persist independently from web sessions. A unique key hashes project,
shot, generation kind, model and prompt to avoid duplicate handoff records. They remain
waiting for approval/provider until a real imported asset is attached. Actual credits
are recorded with task completion in the same database transaction. Budget estimates
include active known-cost reservations and a configurable reserve. Unknown is null.

Local render work uses a two-worker thread pool. Tasks interrupted by process exit
become `unknown` on restart. Automatic retry is refused for unknown outcomes.
The API exposes authenticated SSE task snapshots; the current web client polls every
four seconds. There is no unattended Adobe generation scheduler in this release.

## Media pipeline

FFprobe extracts metadata and bounded PTS windows. FFmpeg decodes a selected frame;
the original width/height are retained for PNG output. Quality inspection sequentially
samples a bounded number of frames, scales the analysis copy, and computes brightness,
pixel differences and edge variance. Memory use does not scale with video duration.
Long-video I/O still scales with sample count; no persistent thumbnail cache exists yet.

The timeline stores clips with source in-point, start, duration, track, volume and
speed. Rough-cut assembly uses approved assets in shot order. Current MP4 output
accepts contiguous V1 clips, normalizes to user-selected dimensions/FPS and produces
H.264 with AAC. Source audio is retained, while additional audio clips are trimmed,
delayed, time-stretched and volume-adjusted before mixing. Visual overlays and gaps
are rejected. Upscaling requires an explicit flag. ZIP preserves all clip metadata.

## Security boundary

Loopback only by default; trusted Host validation prevents DNS rebinding. API calls
require a random bearer token. Bootstrap is restricted to allowed web origins or a
same-origin browser request. The web token remains in memory. Media elements receive
expiring HMAC-signed URLs rather than the bearer token. CORS permits specific local
web origins plus extension origins; extension routes require separately scoped tokens.
Pairing uses a one-time random code valid for 120 seconds, and can be revoked.

Only managed paths can be resolved. ZIP archives are inspected for traversal, symlinks,
member count and expansion limits before any file is read. Restored media is decoded
and checksum-verified. Upload size is bounded. Subprocesses use argument arrays and
never use a shell. There are no cloud uploads, analytics or stored API secrets.
OS keyring is a dependency reserved for future provider adapters, not a claim of a
currently implemented secret-management workflow. This is a local desktop trust
boundary, not a hardened multi-tenant server.
