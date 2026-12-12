import io
import zipfile
from pathlib import Path

from PIL import Image
from backend import storage
from backend.database import Session, TaskRecord, put_setting
from backend.providers import registry


def png(color="green"):
    buffer = io.BytesIO()
    Image.new("RGB", (13, 11), color).save(buffer, format="PNG")
    return buffer.getvalue()


def attach(client, url, shot_id=None):
    return client.post(
        url + "/assets",
        files={"file": ("mèo.png", png(), "image/png")},
        data={"shot_id": shot_id} if shot_id else {},
    ).json()


def test_batch_merge_preserves_media_timing_and_versions(client, project):
    p = project["project"]
    url = f"/api/projects/{p['id']}"
    state = attach(client, url, "S002")
    asset = state["asset"]["id"]
    state = client.post(url + "/rough-cut").json() if state["asset"]["approved"] else state
    p = state["project"]
    p["timeline"].append({"id": "clip", "asset_id": asset, "shot_id": "S002", "duration": 2})
    old = client.put(url, json={"project": p, "revision": state["revision"]}).json()
    request = {"revision": old["revision"], "operation": "merge", "shot_ids": ["S002", "S001"]}
    result = client.post(url + "/shots/batch", json=request)
    assert result.status_code == 200, result.text
    state = result.json()
    p = state["project"]
    assert len(p["shots"]) == 59 and p["shots"][0]["duration"] == 6
    assert p["shots"][0]["id"] == "S001" and p["shots"][0]["needs_review"]
    assert p["assets"][0]["shot_id"] == p["timeline"][0]["shot_id"] == "S001"
    assert asset in p["shots"][0]["asset_ids"]
    assert client.post(url + "/shots/batch", json=request).status_code == 409
    history = client.get(url + "/shots/S001/prompt-history").json()
    assert history[0]["revision"] == old["revision"] and history[0]["video_prompt"]
    restored = client.get(url + "/versions").json()[0]
    assert len(client.post(url + "/versions/" + restored["id"] + "/restore").json()["project"]["shots"]) == 60


def test_batch_checks_selection_and_active_task(client, project):
    url = "/api/projects/" + project["project"]["id"]

    def batch(ids, op, value=""):
        return client.post(
            url + "/shots/batch",
            json={"revision": project["revision"], "shot_ids": ids, "operation": op, "value": value},
        )

    assert batch(["S001", "S003"], "merge").status_code == 422
    assert batch(["S001"], "reference", "missing").status_code == 422
    client.post(url + "/queue", json={"shot_ids": ["S002"]}).raise_for_status()
    assert batch(["S001", "S002"], "merge").status_code == 409
    assert batch(["S001", "S003"], "duration", "601").status_code == 422
    state = batch(["S001", "S003"], "duration", "4.5").json()
    assert [s["duration"] for s in state["project"]["shots"][:3]] == [4.5, 3, 4.5]


def test_templates_references_storage_and_recovery(client, project, tmp_path, monkeypatch):
    p = project["project"]
    url = "/api/projects/" + p["id"]
    monkeypatch.setattr(storage, "pick_directory", lambda: tmp_path)
    folder = Path(client.post(url + "/media-folder").json()["directory"])
    assert folder.parent == tmp_path and client.get(url + "/media-folder").json()["directory"] == str(folder)
    state = attach(client, url)
    asset = state["asset"]
    p = state["project"]
    path = storage.asset_path(asset["path"])
    assert path.parent == folder and path.read_bytes() == png()
    p["assets"][0]["approved"] = True
    record = p["characters"][0]
    record.update(
        master_asset_id=asset["id"],
        reference_ids=[asset["id"]],
        reference_labels={asset["id"]: ["Front", "Happy"]},
    )
    p["prompt_blocks"] = [
        {
            "name": "Continuity",
            "kind": "image",
            "model_id": p["shots"][0]["image_model_id"],
            "text": "Hold {camera} / {lens} mm",
        }
    ]
    client.put(url, json={"revision": state["revision"], "project": p}).raise_for_status()
    prompts = client.get(url + "/prompts/S001").json()
    assert f"Hold {p['shots'][0]['camera']}" in prompts["image"] and "Hold {" not in prompts["video"]
    sheet = client.get(url + f"/bibles/characters/{record['id']}/sheet")
    assert Image.open(io.BytesIO(sheet.content)).size == (280, 262)
    template = client.post(
        "/api/projects", params={"template_id": p["id"]}, json={"name": "Next film"}
    ).json()["project"]
    assert template["prompt_blocks"] and template["characters"][0]["master_asset_id"] is None
    assert not template["shots"] and not template["assets"] and not template["actual_credits"]
    assert template["characters"][0]["reference_labels"] == {}
    backup = client.get(url + "/export/zip")
    assert any(
        zipfile.ZipFile(io.BytesIO(backup.content)).read(n) == png()
        for n in zipfile.ZipFile(io.BytesIO(backup.content)).namelist()
        if n.startswith("media/")
    )
    path.unlink()
    assert client.get(url + "/missing-assets").json() == [asset["id"]]

    def relink(data):
        return client.post(
            url + f"/assets/{asset['id']}/relink", files={"file": ("original.png", data, "image/png")}
        )

    assert relink(png("red")).status_code == 422 and not path.exists()
    assert (
        relink(png()).status_code == 200 and path.read_bytes() == png() and relink(png()).status_code == 422
    )
    assert (
        client.get(url + "/missing-assets").json() == []
        and client.get(url).json()["project"]["assets"][0]["approved"]
    )


def test_optimizer_image_queue_reservations_and_take_ledger(client, project):
    p = project["project"]
    url = "/api/projects/" + p["id"]
    old = [m.model_dump() for m in registry()]
    try:
        configs = [
            {**m, "available": True, "price": 2, "price_unit": "per_image", "quality_rank": 5}
            if m["id"] == p["shots"][0]["image_model_id"]
            else {
                **m,
                "available": True,
                "price_unit": "unlimited",
                "unlimited_confirmed": True,
                "promotion_expires": "2099-12-31",
                "quality_rank": 1,
            }
            if m["id"] == "adobe-firefly-image"
            else m
            for m in old
        ]
        put_setting("models", configs)

        def recommendations(mode):
            return client.get(
                url + "/shots/S001/recommendations", params={"mode": mode, "kind": "image"}
            ).json()

        assert recommendations("economy")["items"][0]["id"] == "adobe-firefly-image"
        assert recommendations("quality")["items"][0]["quality"] == 5
        req = {"shot_ids": ["S001"], "kind": "image"}
        first = client.post(url + "/queue", json=req).json()["task_ids"][0]
        with Session() as db:
            task = db.get(TaskRecord, first)
            assert (
                task.payload["model_id"] == p["shots"][0]["image_model_id"]
                and task.payload["estimated_credits"] == 2
            )
        assert recommendations("balanced")["available"] == 7998
        req["previous_task_id"] = first
        assert client.post(url + "/queue", json=req).status_code == 409
        a = attach(client, url, "S001")["asset"]

        def finish(id, cost):
            client.post(
                f"/api/tasks/{id}/result", json={"asset_id": a["id"], "actual_credits": cost}
            ).raise_for_status()

        finish(first, 3)
        second = client.post(url + "/queue", json=req).json()["task_ids"][0]
        assert second != first and client.post(url + "/queue", json=req).json()["task_ids"] == [second]
        finish(second, 4)
        report = client.get(url + "/credit-report").json()
        assert (
            report["total"] == 7
            and report["repeat_credits"] == 4
            and report["groups"]["version"] == {"v1": 3, "v2": 4}
        )
        assert sum(report["groups"]["month"].values()) == 7
        assert report["unattributed"] == 0
    finally:
        put_setting("models", old)
