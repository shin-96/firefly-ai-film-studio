import io
import shutil

import pytest
from PIL import Image

from backend import exports, media
from backend.schemas import Clip, Project


@pytest.fixture
def video(tmp_path):
    if not shutil.which("ffmpeg"):
        pytest.skip("FFmpeg not installed")
    path = tmp_path / "original.mp4"
    media.command(
        [
            "ffmpeg",
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            "testsrc2=size=160x90:rate=5:duration=2",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-y",
            str(path),
        ]
    )
    return path


def test_probe_frame_pts_and_contact_sheet(video):
    metadata = media.probe(video)
    assert metadata["width"] == 160
    assert metadata["height"] == 90
    stamps = media.timestamps(video, 0)
    assert stamps == sorted(stamps)
    assert stamps[1] == pytest.approx(0.2)
    image = Image.open(io.BytesIO(media.frame(video, stamps[2])))
    assert image.size == (160, 90)
    sheet = Image.open(io.BytesIO(media.contact_sheet(video, 4)))
    assert sheet.size == (960, 160)


def test_quality_is_bounded_and_labeled(video):
    result = media.analyze(video, 4)
    assert len(result["samples"]) == 4
    assert result["confidence"] == "heuristic"
    assert all(s["brightness"] >= 0 for s in result["samples"])


def test_real_render_and_upscale_guard(video, tmp_path, monkeypatch):
    import tempfile
    scratch = tmp_path / "Cảnh của O'Brien"
    scratch.mkdir()
    monkeypatch.setattr(tempfile, "tempdir", str(scratch))
    p = Project(name="Render test", resolution="720p", fps=24)
    asset = media.ingest(video.read_bytes(), "source.mp4", p.id)
    p.assets = [asset]
    p.timeline = [
        Clip(asset_id=asset.id, duration=0.8),
        Clip(asset_id=asset.id, start=0.8, in_point=0.8, duration=0.8),
    ]
    output = tmp_path / "render.mp4"
    with pytest.raises(ValueError, match="resolution|nguồn"):
        exports.render(p, output)
    exports.render(p, output, allow_upscale=True)
    result = media.probe(output)
    assert result["width"] == 1280
    assert result["duration"] == pytest.approx(1.6, abs=0.1)
    assert result["has_audio"]  # Sources without sound receive a consistent silent AAC track.


def test_render_mixes_delayed_audio_with_volume(video, tmp_path):
    import numpy as np

    audio = tmp_path / "voice.wav"
    media.command(
        ["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=2", "-y", str(audio)]
    )
    p = Project(name="Audio mix", resolution="720p", fps=24)
    visual = media.ingest(video.read_bytes(), "source.mp4", p.id)
    voice = media.ingest(audio.read_bytes(), "voice.wav", p.id)
    p.assets = [visual, voice]
    p.timeline = [
        Clip(asset_id=visual.id, duration=1.6),
        Clip(asset_id=voice.id, track=1, start=0.4, duration=0.8, volume=0.25),
    ]
    output = tmp_path / "mixed.mp4"
    exports.render(p, output, True)
    assert media.probe(output)["has_audio"]
    samples = media.command(
        ["ffmpeg", "-v", "error", "-i", str(output), "-vn", "-f", "f32le", "-ac", "1", "-ar", "48000", "-"],
        binary=True,
    )
    waveform = np.frombuffer(samples, dtype=np.float32)
    assert np.max(np.abs(waveform[24000:48000])) > 0.01
    assert np.max(np.abs(waveform[:10000])) < 0.001


def test_media_import_rejects_invalid_image():
    with pytest.raises((ValueError, OSError)):
        media.ingest(b"invalid", "bad.png", "test")
