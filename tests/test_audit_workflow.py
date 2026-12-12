"""Full two-cats local workflow through HTTP, with locally authored audit media."""
import hashlib
import io
import json
import shutil
import time
from pathlib import Path
from zipfile import ZipFile

import pytest
from PIL import Image, ImageDraw
from sqlalchemy import text

from backend import media
from backend.database import Session


@pytest.mark.skipif(not shutil.which("ffmpeg") or not shutil.which("ffprobe"), reason="requires FFmpeg tools")
def test_two_cats_full_workflow(client,tmp_path):
    example=Path(__file__).resolve().parents[1]/"examples/two-cats"
    def upload(url,name,data,fields=None):
        response=client.post(url,files={"file":(name,data)},data=fields)
        response.raise_for_status()
        return response.json()
    state=upload("/api/projects/import","project.json",(example/"project.json").read_bytes())
    p=state["project"]
    url="/api/projects/"+p["id"]
    workbook=upload("/api/import/spreadsheet","storyboard.xlsx",(example/"storyboard.xlsx").read_bytes())
    assert len(workbook["shots"])==60 and not workbook["errors"]
    assert [s["description"] for s in workbook["shots"]]==[s["description"] for s in p["shots"]]
    subs=upload("/api/import/subtitles","subtitles.srt",(example/"subtitles.srt").read_bytes())
    assert [s["text"] for s in subs]==[s["text"] for s in p["subtitles"]]
    p.update(resolution="720p",fps=24,subtitles=subs)
    client.put(url,json=state).raise_for_status()
    source=tmp_path/"take.mp4"
    media.command(["ffmpeg","-v","error","-f","lavfi","-i","testsrc2=size=320x180:rate=24:duration=3","-f","lavfi","-i","sine=frequency=440:duration=3","-c:v","libx264","-c:a","aac","-shortest",str(source)])
    queued=client.post(url+"/queue",json={"shot_ids":["S001"],"kind":"video"}).json()["task_ids"][0]
    # Every shot gets a real media file. Numbered slates stand in for unavailable production footage.
    for n,shot in enumerate(p["shots"]):
        if n==0:
            data=source.read_bytes()
            name=source.name
        else:
            image=Image.new("RGB",(320,180),(n*3,80,105))
            ImageDraw.Draw(image).text((20,70),f"TWO CATS / AUDIT SLATE {n+1:02}",fill="white")
            buf=io.BytesIO()
            image.save(buf,format="PNG")
            data=buf.getvalue()
            name=f"slate-{n+1}.png"
        state=upload(url+"/assets",name,data,{"shot_id":shot["id"]})
        if n==0:
            client.post(f"/api/tasks/{queued}/result",json={"asset_id":state["asset"]["id"],"actual_credits":0}).raise_for_status()
    state=client.get(url).json()
    p=state["project"]
    for a in p["assets"]:
        a["approved"]=True
    p["characters"][0]["master_asset_id"]=p["assets"][1]["id"]
    client.put(url,json=state).raise_for_status()
    state=client.post(url+"/compile").json()
    assert any(p["characters"][0]["master_asset_id"] in s["image_prompt"] for s in state["project"]["shots"])
    for shot in state["project"]["shots"]:
        shot.update(status="approved", needs_review=False)
    client.put(url,json=state).raise_for_status()
    state=client.post(url+"/rough-cut").json()
    assert len(state["project"]["timeline"])==60 and sum(c["duration"] for c in state["project"]["timeline"])==180
    clip_url=url+"/assets/"+p["assets"][0]["id"]
    assert len(client.get(clip_url+"/timestamps").json())==72
    assert Image.open(io.BytesIO(client.get(clip_url+"/frame?timestamp=1.125").content)).size==(320,180)
    assert len(client.get(clip_url+"/analysis?samples=2").json()["samples"])==2
    start=time.monotonic()
    job=client.post(url+"/render?allow_upscale=true").json()["task_id"]
    while time.monotonic()-start<480:
        tasks=client.get("/api/tasks",params={"project_id":p["id"]}).json()
        task=next(t for t in tasks if t["id"]==job)
        if task["status"] in {"completed","failed","unknown"}:
            break
        time.sleep(1)
    assert task["status"]=="completed",task
    rendered=tmp_path/"two-cats-audit.mp4"
    result=client.get(f"/api/tasks/{job}/download")
    result.raise_for_status()
    rendered.write_bytes(result.content)
    info=media.probe(rendered)
    assert (info["codec"],info["width"],info["height"],info["has_audio"])==("h264",1280,720,True)
    assert any(s["codec_name"]=="aac" for s in info["streams"])
    assert int(info["frame_count"])==4320
    assert abs(info["duration"]-180)<=1/24,info["duration"]
    backup=client.get(url+"/export/zip")
    backup.raise_for_status()
    with ZipFile(io.BytesIO(backup.content)) as bundle:
        doc=json.loads(bundle.read("project.json"))
        assert all(hashlib.sha256(bundle.read(a["path"])).hexdigest()==a["sha256"] for a in doc["assets"])
        assert bundle.read("subtitles.srt")==client.get(url+"/export/srt").content
    restored=upload("/api/projects/import","backup.zip",backup.content)
    reopened=client.get("/api/projects/"+restored["project"]["id"]).json()["project"]
    assert reopened["shots"]==state["project"]["shots"] and reopened["timeline"]==state["project"]["timeline"]
    assert reopened["subtitles"]==p["subtitles"] and len(reopened["assets"])==60
    with Session() as db:
        assert db.execute(text("PRAGMA integrity_check")).scalars().all()==["ok"]
        assert not db.execute(text("PRAGMA foreign_key_check")).all()
    print(f"Verified {info['frame_count']} frames, {info['duration']:.3f}s, {rendered.stat().st_size} bytes; render/download {time.monotonic()-start:.1f}s")

