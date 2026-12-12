# Development

Use Python 3.13 and Node 24 with committed uv/pnpm locks. Run backend on 8765 and
Vite on 5173. `scripts/dev.ps1` starts both; `start.ps1` serves the production web build.
Changes to the web production build require restarting the API so its static mount
is discovered. `pnpm build` checks Electron syntax, compiles the extension and builds web.

Backend modules are domain-oriented and should be split into packages when their
responsibilities grow. Keep API orchestration in apps/api and business rules in backend.
Use Alembic migrations for every future schema change. Initial migration freezes
explicit table definitions so future model changes cannot silently alter old migrations.

`scripts/generate-examples.py` regenerates original sample JSON/XLSX/CSV/SRT, screenplay
and canonical JSON contracts. Do not hand-edit generated examples. Frontend transport
interfaces live in apps/web/src/types.ts; they currently mirror Pydantic and should be
generated from contracts in a future tooling pass.

The verification commands are in README. Backend tests generate original video fixtures
with FFmpeg lavfi and run real media operations. They isolate data before importing the
application. Playwright owns test servers on 5174/8766 with temporary storage and
refuses to reuse existing servers. It does not interrupt the studio on 8765.

No upstream code, downloaded stock media or real external generation responses are
used as fixtures. The production runtime has no mock success path. Unit tests may use
in-memory records but do not turn mock providers into configured production entries.
