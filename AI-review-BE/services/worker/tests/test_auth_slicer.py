from __future__ import annotations

import asyncio
import json
import shutil
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw

from worker.auth.slicer import (
    TourSegmentMarker,
    compute_zoom_level,
    decide_zoom_policy,
    infer_scene_role,
    infer_zone_from_bbox,
    map_viewport_bbox_to_canvas,
    plan_scene_segments,
    slice_walkthrough_media,
)
from worker.runner.steps import HomepageCaptureStep


def _ffmpeg_bin() -> str:
    found = shutil.which("ffmpeg")
    assert found, "ffmpeg phải có sẵn trên PATH để chạy test slicer"
    return found


def test_decide_zoom_policy_selective_rules() -> None:
    # 1. Toàn cảnh / cuộn / trang con / thao tác lớn / thiếu bbox -> giữ nguyên (none)
    overview = TourSegmentMarker(
        index=1,
        op="overview",
        label="Toàn cảnh ban đầu",
        scene_role="overview",
        section_type="hero",
        zone="main",
        start_s=0.0,
        end_s=2.8,
        bbox=(40.0, 40.0, 900.0, 500.0),
    )
    assert decide_zoom_policy(overview).zoom_mode == "none"

    scroll_seg = TourSegmentMarker(
        index=2,
        op="scroll",
        label="Cuộn xem trang",
        scene_role="scroll",
        section_type="features",
        zone="main",
        start_s=3.0,
        end_s=5.0,
        bbox=(200.0, 200.0, 200.0, 40.0),
    )
    assert decide_zoom_policy(scroll_seg).zoom_mode == "none"

    large_target = TourSegmentMarker(
        index=3,
        op="click",
        label="Khung dashboard lớn",
        scene_role="feature_action",
        section_type="demo",
        zone="main",
        start_s=5.0,
        end_s=7.0,
        bbox=(120.0, 100.0, 820.0, 460.0),
    )
    assert decide_zoom_policy(large_target).zoom_mode == "none"

    no_bbox = TourSegmentMarker(
        index=4,
        op="click",
        label="Nút không có tọa độ",
        scene_role="tool_action",
        section_type="demo",
        zone="right_panel",
        start_s=7.0,
        end_s=9.0,
        bbox=None,
    )
    assert decide_zoom_policy(no_bbox).zoom_mode == "none"

    # 2. Vùng nhỏ/hẹp (panel phải, menu trái, ô gõ prompt) -> smart_zoom
    right_toggle = TourSegmentMarker(
        index=5,
        op="click",
        label="Bật Code execution",
        scene_role="tool_action",
        section_type="demo",
        zone="right_panel",
        start_s=9.0,
        end_s=11.5,
        bbox=(1080.0, 440.0, 160.0, 38.0),
    )
    d_right = decide_zoom_policy(right_toggle)
    assert d_right.zoom_mode == "smart_zoom"
    assert d_right.return_to_wide is True
    assert d_right.z_start < 1.1
    assert d_right.z_end >= 2.0
    assert compute_zoom_level(0.0, d_right) < 1.1
    assert compute_zoom_level(0.35, d_right) >= 2.0
    assert compute_zoom_level(0.90, d_right) == 1.0

    # Khi tắt enable_smart_zoom -> luôn về none
    assert decide_zoom_policy(right_toggle, enable_smart_zoom=False).zoom_mode == "none"

    left_menu = TourSegmentMarker(
        index=6,
        op="click",
        label="Mở History",
        scene_role="navigation",
        section_type="features",
        zone="left_sidebar",
        start_s=12.0,
        end_s=14.2,
        bbox=(20.0, 220.0, 170.0, 36.0),
    )
    d_left = decide_zoom_policy(left_menu)
    assert d_left.zoom_mode == "smart_zoom"
    assert d_left.return_to_wide is True
    assert compute_zoom_level(0.90, d_left) == 1.0

    chat_input = TourSegmentMarker(
        index=7,
        op="type",
        label="Gõ prompt vào thanh chat",
        scene_role="prompt_input",
        section_type="demo",
        zone="main",
        start_s=14.5,
        end_s=17.5,
        bbox=(240.0, 620.0, 720.0, 52.0),
    )
    d_chat = decide_zoom_policy(chat_input)
    assert d_chat.zoom_mode == "smart_zoom"
    assert d_chat.return_to_wide is True
    assert d_chat.cx < 500.0


def test_map_bbox_and_plan_segments_for_tour_and_manual() -> None:
    bx, by, bw, bh = map_viewport_bbox_to_canvas((0.0, 0.0, 640.0, 400.0), (1280, 800))
    assert bx > 0.0 and by == 0.0 and bw < 640.0 and bh < 400.0

    assert infer_zone_from_bbox((30.0, 200.0, 120.0, 40.0)) == "left_sidebar"
    assert infer_zone_from_bbox((1050.0, 300.0, 150.0, 40.0)) == "right_panel"
    assert infer_scene_role("click", "right_panel", "Chọn Model Gemini 4") == (
        "config_panel",
        "features",
    )
    assert infer_scene_role("press", "right_panel", "Đóng menu chọn chế độ") == (
        "dismiss",
        "demo",
    )
    assert infer_scene_role("wait", "main", "Chờ phản hồi") == ("wait", "demo")

    # AI tour markers (step đầu bắt đầu ở 1.8s -> tự chèn overview ở đầu, tối đa 6 cảnh)
    markers = [
        TourSegmentMarker(
            index=i,
            op="click" if i % 2 else "type",
            label=f"Bước {i}",
            scene_role="tool_action" if i % 2 else "prompt_input",
            section_type="demo",
            zone="right_panel" if i % 2 else "main",
            start_s=1.8 + i * 2.2,
            end_s=3.2 + i * 2.2,
            bbox=(1050.0, 300.0, 140.0, 40.0),
        )
        for i in range(1, 9)
    ]
    planned = plan_scene_segments(markers, total_duration_s=22.0, max_clips=6)
    assert len(planned) == 6
    assert planned[0].scene_role == "overview"
    assert planned[0].start_s == 0.0

    # Quay thủ công không có AI marker -> tự chia toàn cảnh full-frame (bbox=None)
    manual = plan_scene_segments([], total_duration_s=12.6, max_clips=6)
    assert 2 <= len(manual) <= 6
    assert all(m.bbox is None for m in manual)
    assert all(decide_zoom_policy(m).zoom_mode == "none" for m in manual)

    # Gõ prompt + bấm nút Gửi/Run ngay sau đó -> gộp chung 1 cảnh để xem kết quả AI trả về
    prompt_and_submit = [
        TourSegmentMarker(
            index=1,
            op="type",
            label="Nhập thử prompt",
            scene_role="prompt_input",
            section_type="demo",
            zone="main",
            start_s=2.0,
            end_s=3.0,
            bbox=(240.0, 610.0, 620.0, 50.0),
            screenshot_filename="tour-01-type.png",
        ),
        TourSegmentMarker(
            index=2,
            op="click",
            label="Bấm gửi / Run",
            scene_role="prompt_submit",
            section_type="demo",
            zone="main",
            start_s=3.1,
            end_s=5.1,
            bbox=(880.0, 610.0, 90.0, 44.0),
            screenshot_filename="tour-02-result.png",
        ),
    ]
    merged = plan_scene_segments(prompt_and_submit, total_duration_s=7.0, max_clips=6)
    type_segs = [m for m in merged if m.op == "type"]
    assert len(type_segs) == 1
    assert type_segs[0].end_s >= 5.1
    assert type_segs[0].screenshot_filename == "tour-02-result.png"
    assert "kết quả" in type_segs[0].label

    # Lọc bỏ bước Escape/dismiss/wait đứng lẻ;
    # giữ nguyên trọn phần hiện kết quả của prompt_input (~10s).
    with_dismiss_and_long_prompt = [
        TourSegmentMarker(
            index=1,
            op="click",
            label="Mở menu Model",
            scene_role="config_panel",
            section_type="features",
            zone="right_panel",
            start_s=1.0,
            end_s=2.0,
            bbox=(1040.0, 200.0, 180.0, 42.0),
        ),
        TourSegmentMarker(
            index=2,
            op="press",
            label="Đóng menu chọn chế độ",
            scene_role="dismiss",
            section_type="demo",
            zone="main",
            start_s=2.2,
            end_s=2.8,
        ),
        TourSegmentMarker(
            index=3,
            op="wait",
            label="Chờ ổn định",
            scene_role="wait",
            section_type="demo",
            zone="main",
            start_s=3.0,
            end_s=3.6,
        ),
        TourSegmentMarker(
            index=4,
            op="type",
            label="Nhập prompt tạo dashboard",
            scene_role="prompt_input",
            section_type="demo",
            zone="main",
            start_s=4.5,
            end_s=6.5,
            bbox=(260.0, 620.0, 620.0, 48.0),
        ),
        TourSegmentMarker(
            index=5,
            op="click",
            label="Bấm nút Send để chạy",
            scene_role="prompt_submit",
            section_type="demo",
            zone="main",
            start_s=6.6,
            end_s=12.6,
            bbox=(900.0, 620.0, 80.0, 42.0),
        ),
    ]
    clean_long = plan_scene_segments(
        with_dismiss_and_long_prompt, total_duration_s=15.0, max_clips=6
    )
    assert all(m.op not in {"press", "wait"} for m in clean_long)
    assert all(m.scene_role not in {"dismiss", "wait"} for m in clean_long)
    long_prompt = next(m for m in clean_long if m.scene_role == "prompt_input")
    assert (long_prompt.end_s - long_prompt.start_s) >= 9.5
    assert long_prompt.end_s >= 13.8

    # Các thao tác click/nav/feature ngắn (~0.8-1.2s) trên video 20s phải được nới lên >= 3.5s
    short_clicks = [
        TourSegmentMarker(
            index=1,
            op="click",
            label="Mở công cụ Search",
            scene_role="tool_action",
            section_type="demo",
            zone="right_panel",
            start_s=2.0,
            end_s=2.9,
            bbox=(1060.0, 220.0, 160.0, 38.0),
        ),
        TourSegmentMarker(
            index=2,
            op="click",
            label="Chuyển tab History",
            scene_role="navigation",
            section_type="features",
            zone="left_sidebar",
            start_s=6.5,
            end_s=7.5,
            bbox=(20.0, 200.0, 140.0, 36.0),
        ),
        TourSegmentMarker(
            index=3,
            op="click",
            label="Mở ứng dụng mẫu",
            scene_role="feature_action",
            section_type="demo",
            zone="main",
            start_s=12.0,
            end_s=13.2,
            bbox=(420.0, 260.0, 220.0, 140.0),
        ),
    ]
    expanded = plan_scene_segments(short_clicks, total_duration_s=20.0, max_clips=6)
    assert len(expanded) == 4  # overview + 3 thao tác
    for seg in expanded:
        span = round(seg.end_s - seg.start_s, 3)
        assert 3.5 <= span <= 6.0, f"Clip quá ngắn hoặc quá dài: {seg.label} ({span}s)"


def test_slice_walkthrough_media_and_ingest_crawl_assets(tmp_path: Path) -> None:
    ffmpeg = _ffmpeg_bin()
    auth_dir = tmp_path / "auth" / "prod-1"
    captured_dir = auth_dir / "captured-media"
    captured_dir.mkdir(parents=True, exist_ok=True)
    raw_mp4 = captured_dir / "raw-walkthrough.mp4"

    subprocess.run(
        [
            ffmpeg,
            "-y",
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            "testsrc2=size=1280x720:rate=24:duration=5.4",
            "-c:v",
            "libx264",
            "-preset",
            "ultrafast",
            "-pix_fmt",
            "yuv420p",
            str(raw_mp4),
        ],
        check=True,
    )

    markers = [
        TourSegmentMarker(
            index=1,
            op="click",
            label="Mở bảng Model",
            scene_role="config_panel",
            section_type="features",
            zone="right_panel",
            start_s=1.6,
            end_s=3.2,
            page_url="https://aistudio.google.com/prompts/new_chat",
            bbox=(1040.0, 260.0, 180.0, 48.0),
            screenshot_filename="tour-01-model.png",
        ),
        TourSegmentMarker(
            index=2,
            op="type",
            label="Gõ prompt thanh chat",
            scene_role="prompt_input",
            section_type="demo",
            zone="main",
            start_s=3.4,
            end_s=5.0,
            page_url="https://aistudio.google.com/prompts/new_chat",
            bbox=(240.0, 610.0, 640.0, 48.0),
        ),
    ]

    clips_dir = captured_dir / "clips"
    sliced = slice_walkthrough_media(
        raw_mp4,
        clips_dir,
        markers,
        total_duration_s=5.4,
        enable_smart_zoom=True,
        max_clips=6,
        ffmpeg_bin=ffmpeg,
    )
    assert len(sliced) == 3  # overview (auto-prepended) + 2 steps
    assert sliced[0]["zoom_mode"] == "none"
    assert sliced[1]["zoom_mode"] == "smart_zoom"
    assert sliced[2]["zoom_mode"] == "smart_zoom"
    for item in sliced:
        vpath = Path(item["video_path"])
        ipath = Path(item["image_path"])
        assert vpath.is_file() and vpath.stat().st_size > 1_000
        assert ipath.is_file() and ipath.stat().st_size > 1_000
        with Image.open(ipath) as im:
            assert im.size == (1280, 720)

    # Tạo 1 ảnh toàn cảnh có chi tiết khác biệt (variance >= 4) và lưu metadata/storage_state
    init_png = captured_dir / "manual-00-initial.png"
    canvas = Image.new("RGB", (640, 360), (245, 247, 250))
    draw = ImageDraw.Draw(canvas)
    draw.rectangle([20, 20, 220, 340], fill=(26, 115, 232))
    draw.rectangle([260, 80, 600, 280], fill=(15, 23, 42))
    canvas.save(init_png)

    state_file = auth_dir / "storage_state.json"
    state_file.write_text('{"cookies":[],"origins":[]}', encoding="utf-8")
    (captured_dir / "metadata.json").write_text(
        json.dumps(
            {
                "mode": "chrome_profile",
                "final_url": "https://aistudio.google.com/prompts/new_chat",
                "skip_headless_recapture": True,
                "has_recording": True,
                "recording_file": "raw-walkthrough.mp4",
                "recording_duration_s": 5.4,
                "screenshots": [
                    {
                        "name": "manual-00-initial",
                        "filename": "manual-00-initial.png",
                        "path": str(init_png),
                        "label": "Toàn cảnh ban đầu",
                        "page_url": "https://aistudio.google.com/prompts/new_chat",
                        "section_type": "hero",
                    }
                ],
                "scene_clips": sliced,
            },
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )

    step = HomepageCaptureStep()
    out_dir = tmp_path / "crawl_out"
    assets = asyncio.run(
        step(
            url="https://aistudio.google.com/prompts/new_chat",
            out_dir=out_dir,
            storage_state=state_file,
        )
    )

    asset_ids = {a["asset_id"]: a for a in assets}
    # Có video tổng guided + 3 video cắt theo phân cảnh
    assert "crawl:screen-recording:guided" in asset_ids
    # Có ảnh toàn cảnh + 3 ảnh tương ứng từng phân cảnh
    assert "crawl:screenshot:manual-00-initial" in asset_ids
    for item in sliced:
        cid = item["id"]
        rec_asset = asset_ids[f"crawl:screen-recording:{cid}"]
        img_asset = asset_ids[f"crawl:screenshot:{cid}"]
        assert rec_asset["kind"] == "screen_recording"
        assert rec_asset["is_sliced_clip"] is True
        assert rec_asset["zoom_mode"] == item["zoom_mode"]
        assert Path(rec_asset["path"]).is_file()
        assert img_asset["kind"] == "screenshot"
        assert img_asset["paired_clip_id"] == f"crawl:screen-recording:{cid}"
        assert Path(img_asset["path"]).is_file()


def test_slice_walkthrough_media_playback_speed(tmp_path: Path) -> None:
    ffmpeg = _ffmpeg_bin()
    raw_mp4 = tmp_path / "raw-speed.mp4"
    subprocess.run(
        [
            ffmpeg,
            "-y",
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            "testsrc2=size=1280x720:rate=24:duration=4.0",
            "-c:v",
            "libx264",
            "-preset",
            "ultrafast",
            "-pix_fmt",
            "yuv420p",
            str(raw_mp4),
        ],
        check=True,
    )

    markers = [
        TourSegmentMarker(
            index=1,
            op="click",
            label="Mở panel",
            scene_role="config_panel",
            section_type="features",
            zone="right_panel",
            start_s=1.4,
            end_s=3.8,
            page_url="https://aistudio.google.com/prompts/new_chat",
            bbox=(1040.0, 260.0, 180.0, 48.0),
        ),
    ]
    sliced = slice_walkthrough_media(
        raw_mp4,
        tmp_path / "clips-fast",
        markers,
        total_duration_s=4.0,
        enable_smart_zoom=True,
        playback_speed=1.35,
        max_clips=6,
        ffmpeg_bin=ffmpeg,
    )
    assert len(sliced) == 2
    for item in sliced:
        assert item["playback_speed"] == 1.35
        vpath = Path(item["video_path"])
        ipath = Path(item["image_path"])
        assert vpath.is_file() and vpath.stat().st_size > 1_000
        assert ipath.is_file() and ipath.stat().st_size > 1_000
        raw_span = item["end_s"] - item["start_s"]
        assert item["duration_s"] < raw_span * 0.85

    # Video 6s ở tốc độ 1.35x: clip giữ thời lượng phát ra >= 3.4s nhờ bù theo playback_speed
    raw_mp4_6s = tmp_path / "raw-speed-6s.mp4"
    subprocess.run(
        [
            ffmpeg,
            "-y",
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            "testsrc2=size=1280x720:rate=24:duration=6.0",
            "-c:v",
            "libx264",
            "-preset",
            "ultrafast",
            "-pix_fmt",
            "yuv420p",
            str(raw_mp4_6s),
        ],
        check=True,
    )
    sliced_6s = slice_walkthrough_media(
        raw_mp4_6s,
        tmp_path / "clips-fast-6s",
        markers,
        total_duration_s=6.0,
        enable_smart_zoom=True,
        playback_speed=1.35,
        max_clips=6,
        ffmpeg_bin=ffmpeg,
    )
    assert len(sliced_6s) == 2
    assert all(float(item["duration_s"]) >= 3.4 for item in sliced_6s)
