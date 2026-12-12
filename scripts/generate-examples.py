import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.exports import shot_csv, workbook  # noqa: E402
from backend.imports import subtitles_text  # noqa: E402
from backend.sample import sample_project  # noqa: E402
from backend.schemas import Project, Shot  # noqa: E402
import json  # noqa: E402

p = sample_project()
directory = Path(__file__).resolve().parents[1] / "examples/two-cats"
directory.mkdir(parents=True, exist_ok=True)
(directory / "project.json").write_text(p.model_dump_json(indent=2), encoding="utf-8")
(directory / "screenplay-vi.md").write_text(f"# {p.name}\n\n{p.script}", encoding="utf-8")
(directory / "storyboard.xlsx").write_bytes(workbook(p))
(directory / "shots.csv").write_bytes(shot_csv(p))
(directory / "subtitles.srt").write_text(subtitles_text(p.subtitles), encoding="utf-8")
contracts = directory.parents[1] / "packages/contracts"
contracts.mkdir(parents=True, exist_ok=True)
for name, model in [("project", Project), ("shot", Shot)]:
    (contracts / f"{name}.schema.json").write_text(
        json.dumps(model.model_json_schema(), ensure_ascii=False, indent=2), encoding="utf-8"
    )
print("Examples and canonical JSON schemas generated.")
