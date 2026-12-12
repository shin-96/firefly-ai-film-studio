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

The extension's pairing token is separate from the studio token. It can only request
the read-only `/api/extension/projects` view. Code pairing expires after 120 seconds and
is consumed once. Tokens are stored in Chrome session storage and can be revoked in
studio settings. No content scripts or Adobe browser permissions are needed.
