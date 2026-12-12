import io
from PIL import Image


def test_paired_shot_handoff_and_confirmed_file(client, project):
    pid = project["project"]["id"]
    root = f"/api/projects/{pid}"
    code = client.post("/api/extension/pairing-code").json()["code"]
    headers = {"Origin": "chrome-extension://" + "b" * 32}
    receipt = client.post("/api/extension/pair", headers=headers, json={"code": code})
    headers["Authorization"] = "Bearer " + receipt.json()["token"]
    assert client.get("/api/extension/connection").json() == {"paired": True, "online": False}

    def send():
        res = client.post(root + "/firefly-transfer", json={"shot_id": "S002", "kind": "image"})
        res.raise_for_status()
        return res.json()["id"]

    # Snapshot both references, then require explicit approval before disclosing them.
    state = project
    ids = []
    for color in ["red", "blue"]:
        buf = io.BytesIO()
        Image.new("RGB", (20, 16), color).save(buf, format="PNG")
        state = client.post(root + "/assets", files={"file": (color + ".png", buf.getvalue())}).json()
        ids.append(state["asset"]["id"])
    state["project"]["assets"][0]["approved"] = True
    state["project"]["shots"][1]["reference_ids"] = ids
    client.put(root, json={"project": state["project"], "revision": state["revision"]}).raise_for_status()
    job = send()
    assert send() == job
    assert client.post("/api/extension/transfers").status_code == 401
    items = client.post("/api/extension/transfers", headers=headers).json()
    assert any(i["id"] == job and i["shot_id"] == "S002" for i in items)
    assert client.get("/api/extension/connection").json()["online"]
    detail = client.post("/api/extension/transfers/" + job, headers=headers).json()
    assert detail["prompt"] and detail["model"] and detail["estimate"] is None
    assert [r["name"] for r in detail["references"]] == ["red.png"]
    assert client.get(detail["references"][0]["url"]).status_code == 200

    client.post("/api/extension/transfers/" + job + "/prepared", headers=headers).raise_for_status()
    queue = client.get("/api/tasks", params={"project_id": pid}).json()
    prepared = next(t for t in queue if t["id"] == job)
    assert prepared["browser_prepared_at"] and prepared["status"] == "waiting_for_approval"

    def upload():
        return client.post(
            f"/api/tasks/{job}/import-file", files={"file": ("result.png", buf.getvalue())}
        ).json()

    ingested = upload()
    asset = ingested["asset"]
    assert asset["shot_id"] == "S002" and asset["category"] == "firefly-download"
    assert upload()["duplicate"]
    items=client.post("/api/extension/transfers",headers=headers).json()
    assert next(i for i in items if i["id"]==job)["result_ready"]
    thumb = client.get(root + f"/assets/{asset['id']}/thumbnail")
    assert thumb.json()["src"].startswith("data:image/jpeg;base64,")
    client.post(f"/api/tasks/{job}/result", json={"asset_id": asset["id"]}).raise_for_status()
    tasks = client.get("/api/tasks", params={"project_id": pid}).json()
    finished = next(t for t in tasks if t["id"] == job)
    assert finished["status"] == "completed" and finished["actual_credits"] is None
    assert client.get(root).json()["project"]["shots"][1]["status"] == "image_review"
    assert client.post("/api/extension/transfers/" + job, headers=headers).status_code == 409
    client.get(root + "/credit-report").raise_for_status()
    follow_up = send()
    assert follow_up != job and send() == follow_up
    items = client.post("/api/extension/transfers", headers=headers).json()
    assert next(i for i in items if i["id"] == follow_up)["version"] == 2
    client.post("/api/extension/unpair", headers=headers).raise_for_status()
    assert client.post("/api/extension/transfers", headers=headers).status_code == 401
    assert not client.get("/api/extension/connection").json()["online"]
