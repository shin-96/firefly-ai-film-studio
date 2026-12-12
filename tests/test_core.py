import io
import json
import zipfile

import pytest
from PIL import Image
from sqlalchemy import select

from backend import exports, imports
from backend.core.config import managed_path
from backend.database import Session, TaskRecord, engine, put_setting
from backend.projects import read_project, recover_tasks
from backend.prompt_engine import compile_prompt, continuity
from backend.providers import ManualProvider, estimate, registry
from backend.sample import sample_project
from backend.schemas import Model, Project, Shot


def png():
    output = io.BytesIO()
    Image.new("RGB", (160, 90), "#858354").save(output, format="PNG")
    return output.getvalue()


def test_sample_timing_and_distinct_story():
    p = sample_project()
    assert len(p.shots) == 60
    assert sum(s.duration for s in p.shots) == 180
    assert len({s.title for s in p.shots}) == 60
    assert p.shots[-1].dialogue == "Chuyên gia tăng phí nhé."
    assert all(s.image_prompt and s.video_prompt for s in p.shots)
    assert all(0 <= s.start < s.end <= 180 for s in p.subtitles)


def test_migration_wal_and_schema(client):
    with engine.connect() as db:
        assert db.exec_driver_sql("PRAGMA journal_mode").scalar() == "wal"
        assert db.exec_driver_sql("SELECT version_num FROM alembic_version").scalar() == "0001"


def test_project_crud_conflicts_duplicate_archive(client):
    response = client.post("/api/projects", json={"name": "Phim của tôi"})
    assert response.status_code == 200
    state = response.json()
    p = state["project"]
    p["description"] = "Unicode: Mập và Vằn"
    saved = client.put(f"/api/projects/{p['id']}", json={"project": p, "revision": 1})
    assert saved.status_code == 200
    assert saved.json()["revision"] == 2
    assert client.put(f"/api/projects/{p['id']}", json={"project": p, "revision": 1}).status_code == 409
    copy = client.post(f"/api/projects/{p['id']}/duplicate").json()
    assert copy["project"]["id"] != p["id"]
    assert copy["project"]["description"] == p["description"]
    assert client.delete(f"/api/projects/{p['id']}").json()["project"]["archived"]


def test_identity_change_flags_assets_without_regeneration(client, project):
    project["project"]["characters"][0]["identity_prompt"] += "; new approved reference"
    response = client.put(f"/api/projects/{project['project']['id']}", json=project)
    assert response.status_code == 200
    assert all(
        s["needs_review"] == ("map" in s["character_ids"]) for s in response.json()["project"]["shots"]
    )
    assert response.json()["project"]["assets"] == []


def test_bibles_and_version_restore(client, project):
    p = project["project"]
    p["environments"][0]["attributes"]["weather"] = "Rain"
    p["props"][0]["description"] = "Cổng đen vẫn giữ bản lề trái."
    state = client.put(f"/api/projects/{p['id']}", json=project).json()
    versions = client.get(f"/api/projects/{p['id']}/versions").json()
    assert versions[0]["revision"] == 1
    restored = client.post(f"/api/projects/{p['id']}/versions/{versions[0]['id']}/restore").json()
    assert restored["project"]["environments"][0]["attributes"]["weather"] == "Clear"
    assert restored["revision"] > state["revision"]


def test_prompt_identity_and_motion_are_separate():
    p = sample_project()
    s = p.shots[10]
    prompt = compile_prompt(p, s)
    assert "four white paws" in prompt["image"]
    assert "no white paws" in prompt["image"]
    assert "0.0–0.8s" in prompt["video"]
    assert "CHARACTER IDENTITY" not in prompt["video"]
    assert prompt["warnings"]


def test_continuity_is_recommendation():
    p = sample_project()
    p.shots[1].screen_direction = "right-to-left"
    warnings = continuity(p)
    assert any(w["rule"] == "screen_direction" and w["confidence"] == "recommendation" for w in warnings)


def test_spreadsheet_60_shot_roundtrip():
    p = sample_project()
    result = imports.spreadsheet(exports.workbook(p), "storyboard.xlsx")
    assert not result["errors"]
    assert len(result["shots"]) == 60
    assert sum(s["duration"] for s in result["shots"]) == 180
    assert result["shots"][4]["video_prompt"] == p.shots[4].video_prompt
    assert result["shots"][4]["dialogue"] == p.shots[4].dialogue


def test_flexible_columns_preview_reports_invalid_row():
    result = imports.spreadsheet(
        "Tên,Độ dài\nTest,4\nInvalid,-3".encode(), "x.csv", {"Tên": "title", "Độ dài": "duration"}
    )
    assert len(result["shots"]) == 1
    assert result["shots"][0]["duration"] == 4
    assert result["errors"][0]["row"] == 3


@pytest.mark.parametrize(
    "data",
    [
        {"shots": [{"title": "Test", "duration": -1}]},
        {"shots": []},
        {"shots": [{"title": "Test", "unexpected": 1}]},
    ],
)
def test_director_rejects_bad_json(data):
    with pytest.raises(ValueError):
        imports.director_import(json.dumps(data))


def test_manual_director_schema_import():
    shots = imports.director_import('```json\n{"shots":[{"title":"Mèo nhìn cổng","duration":4}]}\n```')
    assert shots[0]["title"] == "Mèo nhìn cổng"
    assert "SCRIPT:" in imports.director_instruction("Mèo đi ngang.")


def test_unknown_pricing_and_expired_promotions():
    m = Model(id="m", name="Test", kind="video", available=True)
    assert estimate(m, 5)["credits"] is None
    m.price_unit, m.unlimited_confirmed, m.promotion_expires = "unlimited", True, "2020-01-01"
    assert estimate(m, 5)["credits"] is None
    m.promotion_expires = "2099-01-01"
    assert estimate(m, 5)["credits"] == 0
    m.price_unit, m.price = "per_second", 5
    assert estimate(m, 6)["credits"] == 30


def test_provider_does_not_pretend_to_submit():
    assert not ManualProvider.capabilities["submitGeneration"]
    assert ManualProvider().unsupported("getCreditBalance")["supported"] is False
    assert all(m.price is None and not m.available for m in registry())


def test_queue_persistence_idempotency_and_restart_recovery(client, project):
    p = project["project"]
    url = f"/api/projects/{p['id']}/queue"
    first = client.post(url, json={"shot_ids": ["S001"]}).json()
    second = client.post(url, json={"shot_ids": ["S001"]}).json()
    assert first["task_ids"] == second["task_ids"]
    with Session.begin() as db:
        task = db.get(TaskRecord, first["task_ids"][0])
        assert task.status == "waiting_for_approval"
        task.status = "running"
    recover_tasks()
    with Session() as db:
        assert db.get(TaskRecord, first["task_ids"][0]).status == "unknown"
    assert client.post(f"/api/tasks/{first['task_ids'][0]}/actions/retry").status_code == 409


def test_budget_counts_existing_queue_reservations(client, project):
    original = [m.model_dump() for m in registry()]
    try:
        models = original.copy()
        models = [
            {**m, "available": True, "price": 4500, "price_unit": "per_generation"}
            if m["id"] == "kling-2.5-turbo"
            else m
            for m in models
        ]
        put_setting("models", models)
        url = f"/api/projects/{project['project']['id']}/queue"
        assert client.post(url, json={"shot_ids": ["S001"]}).status_code == 200
        assert client.post(url, json={"shot_ids": ["S002"]}).status_code == 409
    finally:
        put_setting("models", original)


def test_media_dedup_approval_roughcut_and_portable_restore(client, project):
    p = project["project"]
    url = f"/api/projects/{p['id']}/assets"
    result = client.post(
        url, files={"file": ("reference.png", png(), "image/png")}, data={"shot_id": "S001"}
    ).json()
    assert not result["duplicate"]
    again = client.post(
        url, files={"file": ("reference.png", png(), "image/png")}, data={"shot_id": "S001"}
    ).json()
    assert again["duplicate"]
    asset_id = result["asset"]["id"]
    state = read_project(p["id"])
    state["project"]["assets"][0]["approved"] = True
    assert client.put(f"/api/projects/{p['id']}", json=state).status_code == 200
    historical = next(v for v in client.get(f"/api/projects/{p['id']}/versions").json() if v["revision"] == 2)
    restored = client.post(f"/api/projects/{p['id']}/versions/{historical['id']}/restore")
    assert restored.status_code == 200
    assert restored.json()["project"]["assets"][0]["approved"]
    state = read_project(p["id"])
    state["project"]["assets"] = []
    assert client.put(f"/api/projects/{p['id']}", json=state).status_code == 409
    rough = client.post(f"/api/projects/{p['id']}/rough-cut").json()
    assert len(rough["project"]["timeline"]) == 1
    assert rough["project"]["timeline"][0]["asset_id"] == asset_id
    data = client.get(f"/api/projects/{p['id']}/export/zip").content
    imported = client.post("/api/projects/import", files={"file": ("backup.zip", data)}).json()
    assert imported["project"]["id"] != p["id"]
    assert imported["project"]["assets"][0]["sha256"] == result["asset"]["sha256"]
    assert managed_path(imported["project"]["assets"][0]["path"]).is_file()


def test_result_requires_real_media_and_is_charged_once(client, project):
    p = project["project"]
    task_id = client.post(
        f"/api/projects/{p['id']}/queue", json={"shot_ids": ["S001"], "kind": "image"}
    ).json()["task_ids"][0]
    assert (
        client.post(
            f"/api/tasks/{task_id}/result", json={"asset_id": "fake", "actual_credits": 20}
        ).status_code
        == 422
    )
    result = client.post(
        f"/api/projects/{p['id']}/assets", files={"file": ("result.png", png())}, data={"shot_id": "S001"}
    ).json()
    assert (
        client.post(
            f"/api/tasks/{task_id}/result", json={"asset_id": result["asset"]["id"], "actual_credits": 20}
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/tasks/{task_id}/result", json={"asset_id": result["asset"]["id"], "actual_credits": 20}
        ).status_code
        == 409
    )
    assert read_project(p["id"])["project"]["actual_credits"] == 20


def test_srt_unicode_vtt_roundtrip():
    p = sample_project()
    text = imports.subtitles_text(p.subtitles)
    result = imports.parse_srt(text)
    assert len(result) == len(p.subtitles)
    assert result[0]["text"] == p.subtitles[0].text
    assert imports.subtitles_text(p.subtitles, True).startswith("WEBVTT")
    with pytest.raises(ValueError):
        imports.parse_srt("1\n00:00:05,000 --> 00:00:01,000\nInvalid")


def test_api_security_bootstrap_hosts_and_assets(client, project):
    assert client.get("/api/projects", headers={"Authorization": ""}).status_code == 401
    assert client.get("/api/bootstrap", headers={"Origin": "https://evil.invalid"}).status_code == 403
    assert client.get("/api/bootstrap", headers={"Origin": "http://127.0.0.1:5173"}).status_code == 200
    assert client.get("/api/health", headers={"Host": "evil.invalid"}).status_code == 400
    p = project["project"]
    p["assets"] = [
        {"id": "x", "name": "x", "path": "../../secret", "sha256": "x", "size": 0, "media_type": "image"}
    ]
    assert client.put(f"/api/projects/{p['id']}", json={"project": p, "revision": 1}).status_code == 422
    assert client.get(f"/api/media/{p['id']}/x?expires=9999999999&signature=wrong").status_code == 401


@pytest.mark.parametrize(
    "name", ["../outside", "/absolute", "C:/secret", "a/../../outside", "a\\..\\outside"]
)
def test_archive_traversal_rejected(name):
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w") as archive:
        archive.writestr(name, "bad")
    with pytest.raises(ValueError):
        imports.safe_archive(output.getvalue())


def test_managed_path_guard():
    with pytest.raises(ValueError):
        managed_path("../../secret")


def test_malformed_archive_is_a_validation_error(client):
    assert client.post("/api/projects/import", files={"file": ("bad.zip", b"invalid")}).status_code == 422
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w") as archive:
        archive.writestr("readme.txt", "No project")
    assert (
        client.post("/api/projects/import", files={"file": ("bad.zip", output.getvalue())}).status_code == 422
    )


def test_extension_one_time_pairing_and_scoped_auth(client):
    code = client.post("/api/extension/pairing-code").json()["code"]
    origin = "chrome-extension://" + "a" * 32
    headers = {"Origin": origin, "Authorization": ""}
    result = client.post("/api/extension/pair", json={"code": code}, headers=headers)
    assert result.status_code == 200
    assert client.post("/api/extension/pair", json={"code": code}, headers=headers).status_code == 403
    headers["Authorization"] = f"Bearer {result.json()['token']}"
    assert client.get("/api/extension/projects", headers=headers).status_code == 200
    assert client.get("/api/projects", headers=headers).status_code == 401
    assert client.get("/api/bootstrap", headers=headers).status_code == 403
    client.delete("/api/extension/pair")
    assert client.get("/api/extension/projects", headers=headers).status_code == 401


def test_exports_have_real_payloads(client, project):
    for kind in ["xlsx", "csv", "srt", "vtt", "json", "markdown", "zip"]:
        response = client.get(f"/api/projects/{project['project']['id']}/export/{kind}")
        assert response.status_code == 200
        assert len(response.content) > 100


def test_project_rejects_duplicate_ids():
    with pytest.raises(ValueError):
        Project(name="Test", shots=[Shot(id="same", title="One"), Shot(id="same", title="Two")])


def test_queue_cancel_pause_resume(client, project):
    task = client.post(f"/api/projects/{project['project']['id']}/queue", json={"shot_ids": ["S001"]}).json()[
        "task_ids"
    ][0]
    assert client.post(f"/api/tasks/{task}/actions/pause").json()["status"] == "paused"
    assert client.post(f"/api/tasks/{task}/actions/resume").json()["status"] == "waiting_for_provider"
    assert client.post(f"/api/tasks/{task}/actions/cancel").json()["status"] == "cancelled"
    with Session() as db:
        assert db.scalar(select(TaskRecord).where(TaskRecord.id == task)).status == "cancelled"
