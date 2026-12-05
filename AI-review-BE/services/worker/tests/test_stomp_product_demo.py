from __future__ import annotations

import io
import json
import shutil
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw

from worker.render.scene_renderer import (
    SceneJob,
    _build_scene_ffmpeg_cmd,
    compute_scene_cache_key,
)
from worker.render.stomp_typo import (
    STOMP_STAGE_HTML,
    _collect_video_demo_clips,
    _inject_product_demo_scenes,
    _plan_stomp_sfx_events,
    _stomp_video_rect,
    build_stomp_scenes_from_p1,
)
from worker.settings import Settings


def _ffmpeg_bin() -> str:
    found = shutil.which("ffmpeg")
    assert found, "ffmpeg phải có sẵn trên PATH để chạy test stomp product demo"
    return found


def _make_test_mp4(ffmpeg: str, path: Path, duration_s: float = 2.4) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            ffmpeg,
            "-y",
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            f"testsrc2=size=1280x720:rate=24:duration={duration_s:.2f}",
            "-c:v",
            "libx264",
            "-preset",
            "ultrafast",
            "-pix_fmt",
            "yuv420p",
            str(path),
        ],
        check=True,
    )


def test_stomp_video_rect_even_coords_for_all_ratios() -> None:
    assert _stomp_video_rect(1920, 1080) == (144, 120, 1632, 918)
    assert _stomp_video_rect(1280, 720) == (96, 80, 1088, 612)
    assert _stomp_video_rect(1080, 1920) == (36, 648, 1008, 576)
    assert _stomp_video_rect(720, 1280) == (24, 432, 672, 384)
    for w, h in ((1920, 1080), (1280, 720), (1080, 1920), (720, 1280)):
        rx, ry, rw, rh = _stomp_video_rect(w, h)
        assert rx % 2 == 0 and ry % 2 == 0 and rw % 2 == 0 and rh % 2 == 0
        assert rx + rw <= w and ry + rh <= h


def test_collect_video_demo_clips_prioritizes_sliced_then_master(tmp_path: Path) -> None:
    ffmpeg = _ffmpeg_bin()
    store = tmp_path / "pages"
    media = store / "job1" / "media"
    clip2 = media / "browser-agent-clip-02-model.mp4"
    clip1 = media / "browser-agent-clip-01-overview.mp4"
    guided = media / "browser-agent-guided.mp4"
    _make_test_mp4(ffmpeg, clip1, duration_s=2.0)
    _make_test_mp4(ffmpeg, clip2, duration_s=2.5)
    _make_test_mp4(ffmpeg, guided, duration_s=10.0)

    settings = Settings(page_store_dir=str(store), ffmpeg_bin=ffmpeg)
    options = {
        "asset_paths": {
            "crawl:screen-recording:guided": str(guided),
            "crawl:screen-recording:clip-02-model": str(clip2),
            "crawl:screen-recording:clip-01-overview": str(clip1),
        },
        "crawl_assets": [
            {
                "asset_id": "crawl:screen-recording:clip-01-overview",
                "label": "Toàn cảnh Workspace",
                "scene_role": "overview",
                "duration_s": 2.0,
                "is_sliced_clip": True,
            },
            {
                "asset_id": "crawl:screen-recording:clip-02-model",
                "label": "Mở bảng chọn Model",
                "scene_role": "config_panel",
                "duration_s": 2.5,
                "is_sliced_clip": True,
            },
        ],
    }

    clips = _collect_video_demo_clips(options, settings)
    assert [c["asset_id"] for c in clips] == [
        "crawl:screen-recording:clip-01-overview",
        "crawl:screen-recording:clip-02-model",
    ]
    assert all(c["start_s"] == 0.0 for c in clips)

    # Khi không có clip tách -> tự chia lát từ video guided tổng
    master_only = _collect_video_demo_clips(
        {"asset_paths": {"crawl:screen-recording:guided": str(guided)}},
        settings,
    )
    assert 2 <= len(master_only) <= 4
    assert master_only[0]["start_s"] == 0.0
    assert master_only[-1]["start_s"] > 0.0


def test_inject_product_demo_scenes_interleaves_and_preserves_default(tmp_path: Path) -> None:
    base_scenes = build_stomp_scenes_from_p1(
        {"scenes": []},
        {
            "product_name": "AI Studio",
            "website_url": "https://aistudio.google.com",
            "format_length": "ads",
            "story_angle": "launch-punch",
            "language": "vi",
        },
    )
    # Mặc định (không bật include_product_demo) -> tuyệt đối không có video_stomp
    assert all(sc["type"] != "video_stomp" for sc in base_scenes)

    fake_clips = [
        {
            "asset_id": f"crawl:screen-recording:clip-0{i}",
            "path": tmp_path / f"clip-0{i}.mp4",
            "label": lbl,
            "scene_role": "demo",
            "duration_s": 2.2,
            "start_s": 0.0,
        }
        for i, lbl in enumerate(
            ("Toàn cảnh Workspace", "Chọn Model Gemini", "Gõ Prompt & Kết Quả", "Mở History"),
            start=1,
        )
    ]

    intercut = _inject_product_demo_scenes(
        base_scenes,
        fake_clips,
        format_length="ads",
        tempo_bpm=128,
        brand_name="AI Studio",
    )
    vid_indices = [i for i, sc in enumerate(intercut) if sc["type"] == "video_stomp"]
    assert len(vid_indices) == 4
    # Giữ ít nhất 2 beat chữ mở đầu và khóa outro black_flash_lockup ở cuối
    assert vid_indices[0] >= 2
    assert intercut[-1]["type"] == "black_flash_lockup"
    # Kiểm tra SFX có nhận beat video_stomp
    tl = []
    cur = 0.0
    for sc in intercut:
        d = float(sc.get("_fixed_duration_s") or sc.get("duration_s") or 1.2)
        tl.append({"id": sc["id"], "type": sc["type"], "start": cur, "end": cur + d})
        cur += d
    sfx = _plan_stomp_sfx_events(tl, "dramatic", tempo_bpm=128)
    assert any(ev.kind == "bass_hit" for ev in sfx)


def test_scene_renderer_bg_video_rect_ffmpeg_compositing(tmp_path: Path) -> None:
    ffmpeg = _ffmpeg_bin()
    clip_mp4 = tmp_path / "clip.mp4"
    _make_test_mp4(ffmpeg, clip_mp4, duration_s=2.0)

    # Kiểm tra khóa cache khác nhau khi đổi bg_video_rect / bg_video_start_s
    job_a = SceneJob(
        index=0,
        scene_id="vd01",
        stage_html=STOMP_STAGE_HTML,
        payload={"timeline": []},
        start_s=0.0,
        end_s=0.5,
        width=1280,
        height=720,
        fps=30,
        bg_video_path=clip_mp4,
        bg_video_rect=(96, 80, 1088, 612),
        bg_video_start_s=0.0,
        transparent_bg=True,
    )
    job_b = SceneJob(
        index=0,
        scene_id="vd01",
        stage_html=STOMP_STAGE_HTML,
        payload={"timeline": []},
        start_s=0.0,
        end_s=0.5,
        width=1280,
        height=720,
        fps=30,
        bg_video_path=clip_mp4,
        bg_video_rect=(96, 80, 1088, 612),
        bg_video_start_s=0.5,
        transparent_bg=True,
    )
    assert compute_scene_cache_key(job_a, 0, 15) != compute_scene_cache_key(job_b, 0, 15)

    # Test thật FFmpeg 1-pass compositing cho cả 16:9 (1280x720) và 9:16 (720x1280)
    for w, h, start_s in ((1280, 720, 0.0), (720, 1280, 0.4)):
        rect = _stomp_video_rect(w, h)
        out_mp4 = tmp_path / f"out_{w}x{h}.mp4"
        cmd, use_alpha = _build_scene_ffmpeg_cmd(
            ffmpeg_bin=ffmpeg,
            width=w,
            height=h,
            fps=30,
            num_frames=15,
            out_mp4=out_mp4,
            bg_video_path=clip_mp4,
            bg_video_speed=1.0,
            transparent_bg=True,
            bg_video_rect=rect,
            bg_video_start_s=start_s,
        )
        assert use_alpha is True

        # Tạo 1 frame PNG RGBA có khung màu đặc bên ngoài & lỗ trong suốt đúng rect
        overlay = Image.new("RGBA", (w, h), (29, 14, 75, 255))
        draw = ImageDraw.Draw(overlay)
        rx, ry, rw, rh = rect
        draw.rectangle([rx, ry, rx + rw - 1, ry + rh - 1], fill=(0, 0, 0, 0))
        buf = io.BytesIO()
        overlay.save(buf, format="PNG")
        png_bytes = buf.getvalue()

        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE)
        assert proc.stdin is not None
        for _ in range(15):
            proc.stdin.write(png_bytes)
        proc.stdin.close()
        err = proc.stderr.read() if proc.stderr is not None else b""
        if proc.stderr is not None:
            proc.stderr.close()
        proc.wait(timeout=30)
        assert proc.returncode == 0, err.decode(errors="ignore")
        assert out_mp4.is_file() and out_mp4.stat().st_size > 1_000

        probe = subprocess.run(
            [
                "ffprobe",
                "-v",
                "error",
                "-select_streams",
                "v:0",
                "-show_entries",
                "stream=codec_name,width,height",
                "-of",
                "json",
                str(out_mp4),
            ],
            check=True,
            capture_output=True,
            text=True,
        )
        stream = json.loads(probe.stdout)["streams"][0]
        assert stream["codec_name"] == "h264"
        assert int(stream["width"]) == w
        assert int(stream["height"]) == h
