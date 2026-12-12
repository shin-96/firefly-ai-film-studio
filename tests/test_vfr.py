import io
import shutil

import numpy as np
import pytest
from PIL import Image

from backend import media


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="FFmpeg not installed")
@pytest.mark.parametrize("offset", [0,5])
def test_vfr_navigation_uses_real_presentation_timestamps(tmp_path,offset):
    path = tmp_path / "vfr.mp4"
    media.command(
        [
            "ffmpeg",
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            "testsrc2=size=160x90:rate=30:duration=3",
            "-vf",
            "select='not(mod(n,3))+not(mod(n,7))'",
            "-output_ts_offset",str(offset),
            "-fps_mode",
            "vfr",
            "-c:v",
            "libx264",
            "-y",
            str(path),
        ]
    )
    pts = media.timestamps(path, 0)
    assert len(set(round(b - a, 3) for a, b in zip(pts, pts[1:]))) > 1
    assert pts[0] == 0
    index = 8
    actual = np.array(Image.open(io.BytesIO(media.frame(path, pts[index]))))
    expected_bytes = media.command(
        [
            "ffmpeg",
            "-v",
            "error",
            "-i",
            str(path),
            "-vf",
            f"select=eq(n\\,{index})",
            "-frames:v",
            "1",
            "-fps_mode",
            "passthrough",
            "-f",
            "image2pipe",
            "-vcodec",
            "png",
            "-",
        ],
        binary=True,
    )
    expected = np.array(Image.open(io.BytesIO(expected_bytes)))
    assert np.array_equal(actual, expected)
    # A narrow late window must not end early because the preceding keyframe is old.
    late = media.timestamps(path, 2.1, 0.5)
    assert late and all(2.1 - 0.00001 <= t <= 2.6 for t in late)
