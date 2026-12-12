# Firefly AI Film Studio

Independent local-first monorepo. Read PROGRESS.md and TASKS.md before continuing.
Keep all interface strings available in Vietnamese; technical prose and code use English.
Backend owns prompt compilation, timing, pricing, validation, imports and exports.
Run `uv run pytest`, `uv run ruff check backend tests`, `pnpm typecheck`, `pnpm lint`,
`pnpm test`, `pnpm build`, and `pnpm test:e2e` after material changes.
Use `uv run uvicorn apps.api.main:app --host 127.0.0.1 --port 8765` plus `pnpm dev`.
Never claim real provider generation without verified responses. Manual tasks await import.
Unknown model prices remain null; no consumer subscription is an API entitlement.
Never overwrite approved media. Changes use project revision checks and version history.
Keep credentials out of renderer, browser storage, source control and logs.
Media stays in the managed data root; imports copy originals. Never delete source files.
Destructive UI actions require confirmation. No pushes, publishing or real paid requests.
Do not copy upstream code. Research sources and licensing are in docs/research.md.
