# Provider integration

`backend/providers.py` owns model definitions, explicit capabilities and estimates.
The working provider is `firefly-manual`; unsupported operations return a reason and
false capability. The registry is persisted in SQLite settings and editable via API/UI.
Official image and video providers are separate disabled descriptors, not functioning
API adapters. No Adobe secret, token or session is stored by this application.

Add a real provider only after verifying official documentation and access. Implement
listModels, capability lookup, estimation, validation, preparation, submission, status
reconciliation, cancellation and result download individually. Only advertise operations
that have passing adapter/contract tests. Consumer credits must never be mapped onto
enterprise credentials without verified terms and user configuration.

For a cloud provider, store credentials server-side using the OS keyring. Add explicit
selection of reference uploads, a durable request journal, provider idempotency keys,
bounded backoff and a separate unknown-outcome state. Require reconciliation before
retrying a potentially charged request. Respect the configured reserve and queued-cost
reservations. Unknown pricing must block automatic paid submission.

The extension uses a separate scoped credential for prompt and reference previews, explicit handoffs, and form-preparation receipts. [Capabilities and verification](FIREFLY_INTEGRATION_STATUS.md). The side panel requests read-only data using POST so Chromium sends its extension Origin. Pairing codes expire after 120 seconds and are consumed once. Revocation clears the pairing and any outstanding code. Previously signed reference image URLs expire after ten minutes.

## Manual handoffs

The scheduler applies studio-wide concurrency and rolling one-minute start limits to explicit handoffs. Receiving a handoff records local progress. Each follow-up take is a separate idempotent task linked to its predecessor. Completion records actual credits, UTC completion month and scene. Old entries without completion timestamps appear under an unknown month.

## Local Director

The optional Ollama adapter reads installed tags, checks local model metadata and sends a user-triggered chat request with a storyboard JSON schema. The application validates the response and previews the draft before import. The adapter connects to the local service on port 11434. Its integration test uses an isolated HTTP fixture. [Model list](https://docs.ollama.com/api/tags) · [Chat API](https://docs.ollama.com/api/chat) · [Structured output](https://docs.ollama.com/capabilities/structured-outputs)
