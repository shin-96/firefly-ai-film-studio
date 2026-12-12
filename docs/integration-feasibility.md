# Integration feasibility

Reviewed 2026-12-12. See linked primary sources in [research](research.md).

| Surface | Implemented behavior | Limitation |
|---|---|---|
| Firefly consumer website | Review a shot, fill supported visible controls, import a downloaded result | Creator verifies settings and generates on Adobe |
| Chrome MV3 | Paired panel receives sends, inspects an authorized Firefly tab and acknowledges preparation | Panel must be open. See [tested coverage](FIREFLY_INTEGRATION_STATUS.md) |
| Adobe image Services API | Explicit unavailable capability descriptor | Adapter and customer credentials not implemented/verified |
| Adobe audio/video API | Separate explicit unavailable descriptor | No partner model or consumer-credit entitlement inferred |
| ChatGPT/other chat subscription | Generate schema instruction, manually paste JSON | Subscription is not an API key |
| OpenAI/Gemini/Anthropic/Ollama APIs | Roadmap only | Manual workflow remains fully functional |
| CapCut Desktop | Media + timeline JSON + SRT + instructions ZIP | No validated native CapCut draft exporter |
| FFmpeg | Probe, PTS windows, PNG, contact sheets, sampled QC, V1 render + audio mix | FFmpeg must be on PATH |
| Electron/NSIS | Secure shell and build recipe | Unsigned installer is not release-qualified |

Every requested model name is an editable registry seed, initially unavailable with
unknown price and unverified capabilities. This includes future-sounding model names;
their presence in a menu is not an availability statement. Promotions require user
confirmation and a nonexpired date. The application never spends generation credits.

The provider interface advertises individual operations. Unsupported submission,
cancellation, status queries, downloads and balances have explicit capability flags.
Manual queue actions only control local handoff records. They cannot cancel work
already launched by the user on Adobe's website.

Production API work must add server-side OS-keyring credentials, explicit cloud upload
selection, documented request/response schemas, capability validation, cost consent,
provider idempotency and unknown-outcome reconciliation tests before enabling submission.
Never use private endpoints, session cookies, CAPTCHA bypass or inferred subscription
entitlements. Retain manual import as the default fallback.
