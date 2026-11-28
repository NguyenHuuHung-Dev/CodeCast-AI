"""Tests cho Modular / Scene-based Rendering, Fit-Text, Text Budget, Alpha Compositing & Cache."""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

from worker.render.composer_script_gen import (
    _compact_pkb,
    build_fallback_composer_scenes,
)
from worker.render.ffmpeg import PRO_TEMPLATES, SUPPORTED_TEMPLATES, TEMPLATE_DEFAULT_BGM_PRESET
from worker.render.modular_composer import MODULAR_SHELL_HTML
from worker.render.scene_registry import (
    SCENE_CATALOG,
    pick_non_repeating_scenes,
    resolve_composer_theme,
)
from worker.render.scene_renderer import (
    STAGE_UTILS_PATH,
    SceneJob,
    compute_scene_cache_key,
    compute_scene_frame_ranges,
    render_scenes_parallel,
    stitch_scenes_and_mix_audio,
)
from worker.render.text_budget import (
    apply_schema_max_lengths,
    enforce_text_budget,
    prompt_budget_rules,
)
from worker.settings import Settings


def test_text_budget_enforces_word_char_and_no_dangling_tail() -> None:
    # Khung 9:16 khóa tối đa 4 từ / 26 ký tự cho headline
    clipped = enforce_text_budget(
        "Công cụ tự động hóa quy trình làm việc cực kỳ nhanh chóng và tiện lợi",
        "headline",
        aspect_ratio="9:16",
    )
    assert len(clipped) <= 26
    assert len(clipped.split()) <= 4

    # Không để từ treo 'và' ở cuối
    no_dangle = enforce_text_budget(
        "Nhanh gọn và",
        "headline",
        max_words=3,
        max_chars=20,
    )
    assert not no_dangle.lower().endswith("và")

    rules = prompt_budget_rules("9:16")
    assert "9:16" in rules and "headline" in rules

    schema = {
        "type": "object",
        "properties": {
            "headline": {"type": "string"},
            "tags": {"type": "array", "items": {"type": "string"}},
        },
    }
    apply_schema_max_lengths(schema, {"headline": "headline", "tags": "badge"}, aspect_ratio="9:16")
    assert schema["properties"]["headline"]["maxLength"] == 26
    assert schema["properties"]["tags"]["items"]["maxLength"] == 18


def test_compute_scene_frame_ranges_global_and_local_modes() -> None:
    # Global contiguous timeline: zero frame drop or overlap
    global_ranges = compute_scene_frame_ranges([(0.0, 2.5), (2.5, 5.1), (5.1, 8.0)], fps=30)
    assert global_ranges == [(0, 75), (75, 153), (153, 240)]

    # Local independent per-scene timeline: each starts at frame 0
    local_ranges = compute_scene_frame_ranges([(0.0, 2.0), (0.0, 3.0), (0.0, 1.5)], fps=30)
    assert local_ranges == [(0, 60), (0, 90), (0, 45)]


def test_non_repeating_scene_picker_intra_and_cross_video() -> None:
    history: list[dict[str, object]] = []
    fingerprints: list[str] = []

    for seed in range(1, 11):
        plan = pick_non_repeating_scenes(
            format_length="standard",
            variation_seed=seed,
            has_video_clip=True,
            has_images=True,
            recent_history=history,
        )
        seq = plan.scene_sequence
        assert len(seq) == 5
        # Không trùng template_id trong cùng 1 video
        assert len(set(seq)) == len(seq)
        # Không trùng visual_family giữa 2 cảnh kề nhau
        for i in range(len(seq) - 1):
            assert SCENE_CATALOG[seq[i]].visual_family != SCENE_CATALOG[seq[i + 1]].visual_family

        fingerprints.append(plan.fingerprint)
        history.insert(0, plan.to_dict())

    # 10 video liên tiếp tạo ra tối thiểu 6 biến thể khác nhau rõ rệt
    assert len(set(fingerprints)) >= 6


def test_modular_composer_registration_and_fallback_scenes() -> None:
    assert "modular-composer" in PRO_TEMPLATES
    assert "modular-composer" in SUPPORTED_TEMPLATES
    assert TEMPLATE_DEFAULT_BGM_PRESET["modular-composer"] == "upbeat-social"
    assert MODULAR_SHELL_HTML.is_file()
    assert STAGE_UTILS_PATH.is_file()

    theme = resolve_composer_theme("#2563EB", theme_mode="brand-dark", texture="mesh")
    assert theme["accent_color"] == "#2563EB"
    assert theme["mode"] == "brand-dark"

    pkb = {
        "identity": {"name": {"value": "AcmeAI"}, "tagline": {"value": "Tự động hóa quy trình"}},
        "features": [
            {"name": "Lập lịch AI", "description": "Tự động xếp việc thông minh"},
            {"name": "Báo cáo nhanh", "description": "Biểu đồ trực quan theo tuần"},
        ],
        "pricing": {
            "plans": [
                {"name": "Free", "list_price": 0, "currency": "USD"},
                {"name": "Pro", "list_price": 9, "currency": "USD"},
            ]
        },
    }
    plan = pick_non_repeating_scenes(format_length="short", variation_seed=2)
    scenes = build_fallback_composer_scenes(
        _compact_pkb(pkb),
        plan,
        product_name="AcmeAI",
        host="acme.ai",
        aspect_ratio="9:16",
    )
    assert len(scenes) == 4
    for sc in scenes:
        assert sc["template_id"] in SCENE_CATALOG
        assert len(sc["data"]["headline"]) <= 26


def test_scene_cache_key_changes_only_when_scene_content_changes(tmp_path: Path) -> None:
    job_a = SceneJob(
        index=0,
        scene_id="c01",
        stage_html=MODULAR_SHELL_HTML,
        payload={"scene": {"template_id": "text_punch", "data": {"headline": "Xin Chào"}}},
        start_s=0.0,
        end_s=1.0,
        width=720,
        height=1280,
        fps=30,
    )
    job_b = SceneJob(
        index=0,
        scene_id="c01",
        stage_html=MODULAR_SHELL_HTML,
        payload={"scene": {"template_id": "text_punch", "data": {"headline": "Khác Rồi"}}},
        start_s=0.0,
        end_s=1.0,
        width=720,
        height=1280,
        fps=30,
    )
    k1 = compute_scene_cache_key(job_a, 0, 30)
    k2 = compute_scene_cache_key(job_a, 0, 30)
    k3 = compute_scene_cache_key(job_b, 0, 30)
    assert k1 == k2
    assert k1 != k3


def test_playwright_fit_text_parallel_render_alpha_overlay_and_cache(tmp_path: Path) -> None:
    """E2E thật với Playwright + FFmpeg: kiểm chứng fitText, overlay nền clip, concat và cache."""
    settings = Settings(
        video_output_dir=str(tmp_path / "videos"),
        render_scene_workers=2,
        render_scene_cache_enabled=True,
    )

    # 1. Tạo clip nền giả lập 1 giây và file audio 2 giây bằng FFmpeg lavfi
    bg_clip = tmp_path / "bg_demo.webm"
    master_wav = tmp_path / "master.wav"
    subprocess.run(
        [
            settings.ffmpeg_bin,
            "-y",
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            "testsrc2=size=640x360:rate=30:duration=1",
            "-c:v",
            "libvpx",
            "-b:v",
            "500k",
            str(bg_clip),
        ],
        check=True,
        timeout=60,
    )
    subprocess.run(
        [
            settings.ffmpeg_bin,
            "-y",
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            "anullsrc=r=48000:cl=stereo:d=1.2",
            str(master_wav),
        ],
        check=True,
        timeout=30,
    )

    theme = resolve_composer_theme("#16A85C", theme_mode="brand-light", texture="grid")
    scene1 = {
        "id": "s01",
        "template_id": "text_punch",
        "start": 0.0,
        "end": 0.6,
        "data": {
            "kicker": "TEST FIT TEXT",
            # Cố tình truyền chuỗi rất dài để kiểm chứng fitText co font không tràn khung
            "headline": "TIÊU ĐỀ RẤT DÀI ĐỂ KIỂM CHỨNG TỰ ĐỘNG CO CỠ CHỮ KHÔNG CẮT KHUNG",
            "subtitle": "Kiểm thử tự động khung dọc 9:16",
        },
    }
    scene2 = {
        "id": "s02",
        "template_id": "clip_hero_overlay",
        "start": 0.0,
        "end": 0.6,
        "data": {
            "kicker": "LIVE OVERLAY",
            "badge": "WEBM",
            "headline": "Chồng Lớp Trong Suốt",
            "subtitle": "FFmpeg overlay mượt mà",
        },
    }

    jobs = [
        SceneJob(
            index=0,
            scene_id="s01",
            stage_html=MODULAR_SHELL_HTML,
            payload={
                "width": 540,
                "height": 960,
                "theme": theme,
                "motion_profile": "snappy",
                "scene": scene1,
                "timeline": [scene1],
            },
            start_s=0.0,
            end_s=0.6,
            width=540,
            height=960,
            fps=15,
            cache_namespace="test-e2e",
        ),
        SceneJob(
            index=1,
            scene_id="s02",
            stage_html=MODULAR_SHELL_HTML,
            payload={
                "width": 540,
                "height": 960,
                "theme": theme,
                "motion_profile": "smooth",
                "scene": scene2,
                "timeline": [scene2],
            },
            start_s=0.0,
            end_s=0.6,
            width=540,
            height=960,
            fps=15,
            bg_video_path=bg_clip,
            bg_video_speed=1.2,
            cache_namespace="test-e2e",
        ),
    ]

    cache_dir = tmp_path / "_scene_cache"
    files_run1, stats1 = render_scenes_parallel(
        jobs, tmp_path / "run1", settings, cache_dir=cache_dir
    )
    assert len(files_run1) == 2
    assert stats1.rendered_scenes == 2
    assert stats1.cache_hits == 0

    # Lần 2 với cùng dữ liệu phải hit cache 100% (không mở Playwright)
    files_run2, stats2 = render_scenes_parallel(
        jobs, tmp_path / "run2", settings, cache_dir=cache_dir
    )
    assert len(files_run2) == 2
    assert stats2.cache_hits == 2
    assert stats2.rendered_scenes == 0

    final_mp4 = tmp_path / "final.mp4"
    stitch_scenes_and_mix_audio(files_run2, master_wav, final_mp4, settings, fps=15)
    assert final_mp4.is_file() and final_mp4.stat().st_size > 10_000

    probe = json.loads(
        subprocess.run(
            [
                settings.ffprobe_bin,
                "-v",
                "error",
                "-show_entries",
                "format=duration:stream=codec_type,codec_name,width,height,sample_rate",
                "-of",
                "json",
                str(final_mp4),
            ],
            check=True,
            capture_output=True,
            text=True,
            timeout=30,
        ).stdout
    )
    v_stream = next(s for s in probe["streams"] if s["codec_type"] == "video")
    a_stream = next(s for s in probe["streams"] if s["codec_type"] == "audio")
    assert v_stream["codec_name"] == "h264"
    assert v_stream["width"] == 540
    assert v_stream["height"] == 960
    assert a_stream["codec_name"] == "aac"
    assert str(a_stream["sample_rate"]) == "48000"
