import io
import json
from zipfile import ZipFile

from PIL import Image
from backend import exports, imports, storage
from backend.core.config import DATA
from backend.database import put_setting
from backend.providers import registry
from backend.schemas import Project
from backend.prompt_engine import continuity


def test_csv_export_can_be_reimported_with_prompts_and_scene(project):
    p=Project.model_validate(project["project"])
    restored=imports.spreadsheet(exports.shot_csv(p),"shots.csv")
    assert not restored["errors"]
    assert [(r["scene_id"],r["image_prompt"],r["video_prompt"],r["camera"],r["model_id"]) for r in restored["shots"]]==[(s.scene_id,s.image_prompt,s.video_prompt,s.camera,s.model_id) for s in p.shots]


def test_identity_continuity_includes_scene_openers(project):
    p=Project.model_validate(project["project"])
    openers=[s for i,s in enumerate(p.shots) if not i or p.shots[i-1].scene_id!=s.scene_id]
    for shot in openers:
        shot.needs_review=True
    flagged={w["shot_id"] for w in continuity(p) if w["rule"]=="identity"}
    assert flagged=={s.id for s in openers}


def test_no_rough_cut_from_unreviewed_identity_or_empty_selection(client,project):
    url="/api/projects/"+project["project"]["id"]
    buf=io.BytesIO()
    Image.new("RGB",(4,4)).save(buf,format="PNG")
    imported=client.post(url+"/assets",files={"file":("a.png",buf.getvalue())},data={"shot_id":"S002"}).json()
    p=imported["project"]
    p["assets"][0]["approved"]=True
    p["characters"][0]["identity_prompt"]+=" Updated markings"
    p["timeline"]=[{"asset_id":p["assets"][0]["id"],"duration":1.5,"start":0,"track":0}]
    saved=client.put(url,json={"revision":imported["revision"],"project":p}).json()
    assert saved["project"]["shots"][1]["needs_review"]
    assert client.post(url+"/rough-cut").status_code==422
    assert client.get(url).json()==saved


def test_failed_zip_import_rolls_back_media(client,project):
    buf=io.BytesIO()
    Image.new("RGB",(4,4)).save(buf,format="PNG")
    url="/api/projects/"+project["project"]["id"]
    imported=client.post(url+"/assets",files={"file":("a.png",buf.getvalue())}).json()
    p=imported["project"]
    a=p["assets"][0]
    p["assets"]=[{**a,"path":"one.png"},{**a,"id":"second","path":"two.png","sha256":"0"*64}]
    archive=io.BytesIO()
    with ZipFile(archive,"w") as output:
        output.writestr("project.json",json.dumps(p))
        for name in ("one.png","two.png"):
            output.writestr(name,buf.getvalue())
    before=set(DATA.rglob("*.png"))
    response=client.post("/api/projects/import",files={"file":("broken.zip",archive.getvalue())})
    assert response.status_code==422
    assert set(DATA.rglob("*.png"))==before


def test_missing_file_cannot_complete_or_charge_task(client,project):
    url="/api/projects/"+project["project"]["id"]
    buf=io.BytesIO()
    Image.new("RGB",(4,4)).save(buf,format="PNG")
    a=client.post(url+"/assets",files={"file":("a.png",buf.getvalue())},data={"shot_id":"S001"}).json()["asset"]
    job=client.post(url+"/queue",json={"shot_ids":["S001"],"kind":"image"}).json()["task_ids"][0]
    storage.asset_path(a["path"]).unlink()
    assert client.post(f"/api/tasks/{job}/result",json={"asset_id":a["id"],"actual_credits":50}).status_code==422
    assert client.get(url).json()["project"]["actual_credits"]==0


def test_dangling_clip_and_duplicate_subtitle_rejected(client,project):
    p=project["project"]
    url="/api/projects/"+p["id"]
    p["timeline"]=[{"asset_id":"not-in-project","duration":1}]
    assert client.put(url,json=project).status_code==422
    p["timeline"]=[]
    p["subtitles"].append(p["subtitles"][0])
    assert client.put(url,json=project).status_code==422


def test_project_cost_includes_both_generation_stages(client,project):
    original=[m.model_dump() for m in registry()]
    try:
        configs=[{**m,"price_unit":"per_generation","price":3 if m["kind"]=="image" else 7,"available":True} for m in original]
        put_setting("models",configs)
        url="/api/projects/"+project["project"]["id"]
        cost=client.get(url+"/cost").json()
        assert cost["known_estimate"]==600 and cost["unknown_shots"]==0
        put_setting("models",[m for m in configs if m["kind"]=="video"])
        cost=client.get(url+"/cost").json()
        assert cost["known_estimate"]==420 and cost["unknown_shots"]==60
    finally:
        put_setting("models",original)

