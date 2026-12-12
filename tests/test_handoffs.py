import io

from PIL import Image

from backend import storage
from backend.database import get_setting, put_setting


def test_authorized_inbox_detects_changed_files_and_attaches_result(client, project, monkeypatch, tmp_path):
    url = "/api/projects/" + project["project"]["id"]
    monkeypatch.setattr(storage, "pick_directory", lambda: tmp_path)
    client.post(url + "/inbox/select").raise_for_status()
    assert client.get(url + "/inbox").json()["files"] == []
    source = tmp_path / "mèo.png"

    def make(color):
        buf = io.BytesIO()
        Image.new("RGB", (20, 20), color).save(buf, format="PNG")
        source.write_bytes(buf.getvalue())

    make("red")
    initial = client.get(url + "/inbox").json()["files"][0]
    make("green")
    assert client.post(url + "/inbox/import", json={"id": initial["id"]}).status_code == 422
    entry = client.get(url + "/inbox").json()["files"][0]
    response = client.post(url + "/inbox/import", json={"id": entry["id"]})
    assert response.status_code == 200, response.text
    state = response.json()
    assert state["asset"]["shot_id"] is None and source.is_file()
    assert client.post(url + "/inbox/import", json={"id": entry["id"]}).json()["duplicate"]
    task = client.post(url + "/queue", json={"shot_ids": ["S001"], "kind": "image"}).json()["task_ids"][0]
    result = client.post(
        f"/api/tasks/{task}/result", json={"asset_id": state["asset"]["id"], "actual_credits": 0}
    ).json()
    assert result["project"]["assets"][0]["shot_id"] == "S001"
    assert state["asset"]["id"] in result["project"]["shots"][0]["asset_ids"]
    client.delete(url + "/inbox").raise_for_status()
    assert source.is_file() and client.get(url + "/inbox").json()["directory"] is None


def test_priority_dependencies_cycles_rate_and_restart_blocking(client, project):
    url = "/api/projects/" + project["project"]["id"]
    default = client.get("/api/handoff-limits").json()
    times = get_setting("handoff-times", [])
    try:
        # Other tests intentionally leave an unknown task behind; choose enough global capacity.
        client.put("/api/handoff-limits", json={"concurrency": 32, "per_minute": 1}).raise_for_status()
        put_setting("handoff-times", [])
        ids = client.post(url + "/queue", json={"shot_ids": ["S001", "S002", "S003"]}).json()["task_ids"]

        def order(i, priority, deps):
            return client.put(
                f"/api/tasks/{ids[i]}/ordering", json={"priority": priority, "dependencies": deps}
            )

        order(0, 9, [ids[1]]).raise_for_status()
        assert order(1, 8, [ids[0]]).status_code == 422
        order(1, 3, []).raise_for_status()
        assert client.post(url + "/claim-handoff").status_code == 409
        for i in ids:
            client.post(f"/api/tasks/{i}/actions/approve").raise_for_status()
        assert client.post(url + "/claim-handoff").json()["id"] == ids[1]
        assert client.post(url + "/claim-handoff").status_code == 429
        client.put("/api/handoff-limits", json={"concurrency": 1, "per_minute": 120}).raise_for_status()
        assert client.post(url + "/claim-handoff").status_code == 409
        # Actual completion is also gated by the predecessor.
        assert (
            client.post(
                f"/api/tasks/{ids[0]}/result", json={"asset_id": "missing", "actual_credits": 0}
            ).status_code
            == 409
        )
    finally:
        put_setting("handoff-limits", default)
        put_setting("handoff-times", times)
