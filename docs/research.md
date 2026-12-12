# Research notes

Reviewed 2026-12-12. Sources were reachable. This is a review of published workflows
and architecture descriptions, not a claim to have executed the reference products.
No upstream source, prompts, screenshots or media are incorporated into this repository.

## ArcReel

[Repository](https://github.com/ArcReel/ArcReel),
[README](https://raw.githubusercontent.com/ArcReel/ArcReel/main/README.md).
The repository advertises a self-hosted story-to-video workspace with character,
environment and prop assets, multi-provider generation, cost tracking and editable
video deliverables. Its repository includes backend, frontend and Alembic migration
areas. Useful design lessons: production artifacts should be persistent, provider
selection should be independent from the story, and continuity needs reusable assets.
The root repository identifies AGPL-3.0 and contains additional licensing material;
copying components would require a file-level license review. This implementation
uses only general architectural observations and independently written code.

## Dots Studio animation workflow

[Repository](https://github.com/edotheDev/ai-animation-workflow-by-dotsstudio),
[README](https://raw.githubusercontent.com/edotheDev/ai-animation-workflow-by-dotsstudio/main/README.md),
[license](https://raw.githubusercontent.com/edotheDev/ai-animation-workflow-by-dotsstudio/main/LICENSE).
The published workflow packages a painted-film production pipeline as agent skills
and documents that can also be followed manually. It emphasizes deliberate visual
direction and a progression from story through approved frames to motion. Adopted
principles: make handoff artifacts inspectable, allow manual participation and
separate frame approval from video approval. The published license is MIT; no
implementation or example assets were copied.

## Smy Seedance storyboard

[Repository](https://github.com/liangdabiao/smy-seedance-storyboard).
The published workflow turns a story into scripts, color palettes, asset lists and
timed Seedance prompts. The transferable lesson is that stable production bibles and
timing should precede generation. The current repository page did not expose a clear
root license indicator in the reviewed listing; reuse permission was not assumed.
This application's Vietnamese screenplay, camera data and prompt compiler are original.

## Adobe and editor interoperability

[Firefly API overview](https://developer.adobe.com/firefly-services/docs/firefly-api/),
[image authentication](https://developer.adobe.com/firefly-services/docs/firefly-api/getting-started/),
[image quickstart](https://developer.adobe.com/firefly-services/docs/firefly-api/guides/).
Official image documentation describes server-side authentication with a client ID,
client secret and IMS access token. The image API is a separate integration surface
from copying prompts into the consumer website. No consumer credit-sharing entitlement
was established, so it is never assumed.

[Audio/video authentication](https://developer.adobe.com/audio-video-firefly-services/getting-started/)
requires a Developer Console project with Audio/Video API OAuth Server-to-Server
credentials. The documentation expects the customer to have worked with an Adobe
representative. This is insufficient evidence to assert that any requested partner
model is available through these APIs.

[CapCut's project import help](https://www.capcut.com/help/import-a-previous-project-into-the-current-project)
describes rendered-video interchange and limitations on cross-draft editing.
[Premiere-to-CapCut help](https://www.capcut.com/help/how-to-export-pro-project)
provides rendered-video and original-media alternatives. No native project format
was validated here. The application therefore exports a portable media package,
timeline JSON, subtitles and import instructions without claiming native compatibility.

## Independent architecture decisions

Use SQLite WAL for project revisions, tasks and registry settings. Keep binaries on
disk, referenced by managed paths and hashes. Backend compilation owns English image
and motion prompt structure. Explicit manual review separates creative changes from
approved assets. Unknown request outcomes need reconciliation rather than an automatic
paid retry. Media analysis is bounded and local, with heuristics labeled as such.
