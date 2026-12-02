"""Tests cho template `brand-ribbon` (biến thể 4 lớp, 12 cảnh, SFX & E2E 16:9 + 9:16)."""

from __future__ import annotations

import asyncio
import json
import math
import struct
import wave
from pathlib import Path
from typing import Any

import pytest
from PIL import Image

from worker.render.brand_ribbon import (
    _build_ribbon_sfx_events,
    render_brand_ribbon,
)
from worker.render.brand_ribbon_script_gen import (
    BRAND_RIBBON_BLUEPRINTS,
    BRAND_RIBBON_ROTATING_BLUEPRINTS,
    BRAND_RIBBON_SCENE_TYPES,
    RIBBON_HISTORY_FILENAME,
    build_fallback_ribbon_scenes,
    build_ribbon_palette,
    extract_ribbon_history_from_jobs,
    generate_brand_ribbon_script,
    load_local_ribbon_history,
    pick_ribbon_scene_blueprint,
    pick_ribbon_visual_style,
    record_local_ribbon_history,
)
from worker.settings import Settings


def _make_voice_wav(path: Path, duration_s: float = 1.2, sample_rate: int = 48_000) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    n_frames = int(duration_s * sample_rate)
    buf = bytearray()
    for i in range(n_frames):
        t = i / float(sample_rate)
        val = int(14000.0 * math.sin(2.0 * math.pi * 260.0 * t))
        buf.extend(struct.pack("<hh", val, val))
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(bytes(buf))
    return path


class _FakeTts:
    provider = "fake-tts"

    def synthesize(self, scene_id: str, text: str, output_dir: Path) -> tuple[Path, float]:
        wav = _make_voice_wav(output_dir / f"{scene_id}.wav", duration_s=1.2)
        return wav, 1.2


def test_ribbon_palette_auto_and_presets() -> None:
    p_red = build_ribbon_palette("#FF3008", palette_id="auto", variation_seed=1)
    assert p_red["id"] == "doordash-plum"
    assert len(p_red["ribbon_colors"]) == 5

    p_blue = build_ribbon_palette("#2563EB", palette_id="auto", variation_seed=1)
    assert p_blue["id"] == "studio-indigo"

    p_green = build_ribbon_palette("#16A85C", palette_id="auto", variation_seed=1)
    assert p_green["id"] == "editorial-emerald"

    for pid in ("warm-burgundy", "cobalt-pop", "terracotta-noir"):
        p_explicit = build_ribbon_palette("#FF3008", palette_id=pid)
        assert p_explicit["id"] == pid


def test_ribbon_visual_style_and_blueprint_rotate_across_runs() -> None:
    history: list[dict[str, Any] | str] = []
    seen_styles: list[dict[str, Any]] = []
    seen_bps: list[tuple[str, ...]] = []

    for step in range(1, 5):
        bp = pick_ribbon_scene_blueprint("standard", variation_seed=step, recent_history=history)
        vs = pick_ribbon_visual_style(
            "#FF3008",
            palette_id="auto",
            variation_seed=step,
            recent_history=history,
            salt="prod-rotate",
        )
        if seen_styles:
            prev = seen_styles[-1]
            assert vs["palette_id"] != prev["palette_id"]
            assert vs["bg_pattern"] != prev["bg_pattern"]
            assert vs["card_style"] != prev["card_style"]
            assert vs["layout_variant"] != prev["layout_variant"]
            assert vs["fingerprint"] != prev["fingerprint"]
            assert bp != seen_bps[-1]
        seen_styles.append(vs)
        seen_bps.append(bp)
        history.append(
            {
                "palette_id": vs["palette_id"],
                "bg_pattern": vs["bg_pattern"],
                "card_style": vs["card_style"],
                "layout_variant": vs["layout_variant"],
                "blueprint_key": "|".join(bp),
                "fingerprint": vs["fingerprint"],
            }
        )

    assert len({s["palette_id"] for s in seen_styles}) == 4
    assert len({bp for bp in seen_bps}) == 4


def test_local_ribbon_history_roundtrip_and_legacy_compat(tmp_path: Path) -> None:
    # Legacy list[str] format still loads cleanly
    legacy_path = tmp_path / RIBBON_HISTORY_FILENAME
    legacy_path.write_text(json.dumps({"prod-br": ["studio-indigo"]}), encoding="utf-8")
    loaded_legacy = load_local_ribbon_history("prod-br", store_dir=tmp_path)
    assert loaded_legacy == [{"palette_id": "studio-indigo"}]

    record_local_ribbon_history(
        "prod-br",
        {
            "palette_id": "cobalt-pop",
            "bg_pattern": "grid",
            "card_style": "brutal-ink",
            "layout_variant": "sweep-rtl",
            "fingerprint": "cobalt-pop:grid:brutal-ink:sweep-rtl",
        },
        store_dir=tmp_path,
    )
    loaded = load_local_ribbon_history("prod-br", store_dir=tmp_path)
    assert len(loaded) == 2
    assert loaded[-1]["palette_id"] == "cobalt-pop"
    assert loaded[-1]["bg_pattern"] == "grid"

    jobs = [
        {
            "result_manifest": {
                "template": "brand-ribbon",
                "palette": {"id": "terracotta-noir"},
                "visual_style": {
                    "palette_id": "terracotta-noir",
                    "bg_pattern": "dots",
                    "card_style": "outline-accent",
                    "layout_variant": "diagonal-bold",
                    "fingerprint": "terracotta-noir:dots:outline-accent:diagonal-bold",
                },
                "scenes": [{"scene_type": "ribbon_wipe_intro"}, {"scene_type": "ribbon_split_kpi"}],
            }
        }
    ]
    extracted = extract_ribbon_history_from_jobs(jobs)
    assert len(extracted) == 1
    assert extracted[0]["palette_id"] == "terracotta-noir"
    assert extracted[0]["blueprint_key"] == "ribbon_wipe_intro|ribbon_split_kpi"


def test_generate_brand_ribbon_script_fallback(monkeypatch: pytest.MonkeyPatch) -> None:
    def _boom(*_args: Any, **_kwargs: Any) -> Any:
        raise RuntimeError("offline")

    monkeypatch.setattr("worker.render.brand_ribbon_script_gen.make_llm", _boom)

    pkb = {
        "identity": {
            "name": {"value": "DashCraft"},
            "tagline": {"value": "Thiết kế kết nối mọi trải nghiệm"},
        },
        "features": [
            {"name": "Smart Dispatch", "description": "Điều phối tự động"},
            {"name": "Live Tracking", "description": "Theo dõi tức thì"},
            {"name": "Merchant Hub", "description": "Quản lý đơn hàng"},
            {"name": "Instant Insights", "description": "Báo cáo trực quan"},
        ],
        "audiences": [{"text": "khách hàng"}, {"text": "cửa hàng"}, {"text": "đối tác"}],
        "usp": [{"text": "Nhanh hơn 3 lần"}],
    }
    for fmt, expected in BRAND_RIBBON_BLUEPRINTS.items():
        for lang in ("vi", "en"):
            res = asyncio.run(
                generate_brand_ribbon_script(
                    pkb=pkb,
                    product={
                        "id": "p-br",
                        "name": "DashCraft",
                        "website_url": "https://dashcraft.io",
                    },
                    format_length=fmt,
                    aspect_ratio="16:9" if lang == "en" else "9:16",
                    language=lang,
                    variation_seed=1,
                )
            )
            assert res["template"] == "brand-ribbon"
            assert res["used_llm"] is False
            assert [s["scene_type"] for s in res["scenes"]] == list(expected)
            assert res["visual_style"]["bg_pattern"]
            assert res["visual_style"]["card_style"]
            assert res["visual_style"]["layout_variant"]

    # Second run with history picks a different rotating blueprint and visual style
    first_res = asyncio.run(
        generate_brand_ribbon_script(
            pkb=pkb,
            product={"id": "p-br", "name": "DashCraft", "website_url": "https://dashcraft.io"},
            format_length="standard",
            language="vi",
            variation_seed=1,
        )
    )
    second_res = asyncio.run(
        generate_brand_ribbon_script(
            pkb=pkb,
            product={"id": "p-br", "name": "DashCraft", "website_url": "https://dashcraft.io"},
            format_length="standard",
            language="vi",
            variation_seed=2,
            recent_history=[first_res["visual_style"]],
        )
    )
    assert second_res["visual_style"]["palette_id"] != first_res["visual_style"]["palette_id"]
    assert second_res["visual_style"]["bg_pattern"] != first_res["visual_style"]["bg_pattern"]
    assert (
        tuple(s["scene_type"] for s in second_res["scenes"])
        in (BRAND_RIBBON_ROTATING_BLUEPRINTS["standard"])
    )
    assert [s["scene_type"] for s in second_res["scenes"]] != [
        s["scene_type"] for s in first_res["scenes"]
    ]


def test_ribbon_sfx_events_cover_all_12_scenes() -> None:
    scenes = build_fallback_ribbon_scenes(
        compact_pkb={"name": "DashCraft", "features": []},
        domain="dashcraft.io",
        format_length="standard",
        language="vi",
        blueprint=BRAND_RIBBON_SCENE_TYPES,
    )
    assert len(scenes) == len(BRAND_RIBBON_SCENE_TYPES) == 12
    cursor = 0.0
    timeline = []
    for sc in scenes:
        timeline.append({**sc, "start": cursor, "end": cursor + 3.2, "duration_s": 3.2})
        cursor += 3.2
    events = _build_ribbon_sfx_events(timeline)
    assert len(events) >= len(BRAND_RIBBON_SCENE_TYPES) * 2


@pytest.mark.parametrize("aspect_ratio,expected_wh", [("16:9", (1280, 720)), ("9:16", (720, 1280))])
def test_render_brand_ribbon_e2e_both_ratios(
    tmp_path: Path,
    aspect_ratio: str,
    expected_wh: tuple[int, int],
) -> None:
    pages_dir = tmp_path / "pages"
    pages_dir.mkdir(parents=True, exist_ok=True)
    img1 = pages_dir / "hero.png"
    img2 = pages_dir / "ui.png"
    Image.new("RGB", (640, 360), color=(255, 48, 8)).save(img1)
    Image.new("RGB", (640, 360), color=(75, 4, 54)).save(img2)

    settings = Settings(
        video_output_dir=str(tmp_path / "videos"),
        page_store_dir=str(pages_dir),
        render_scene_workers=2,
        render_scene_cache_enabled=False,
    )
    custom_script = {
        "visual_style": {
            "palette_id": "cobalt-pop",
            "bg_pattern": "grid",
            "card_style": "brutal-ink",
            "layout_variant": "sweep-rtl",
            "fingerprint": "cobalt-pop:grid:brutal-ink:sweep-rtl",
        },
        "palette": build_ribbon_palette("#2563EB", palette_id="cobalt-pop", use_preset_accent=True),
        "scenes": [
            {
                "scene_id": "br01_ribbon_split_kpi",
                "scene_type": "ribbon_split_kpi",
                "narration": "CodeCast tăng tốc gấp ba lần cho đội ngũ hiện đại.",
                "duration_s": 1.2,
                "data": {
                    "headline": "Sức mạnh CodeCast",
                    "metrics": [
                        {"value": "3x", "label": "Tốc độ tạo video"},
                        {"value": "100%", "label": "Tự động hóa"},
                        {"value": "24/7", "label": "Sẵn sàng"},
                    ],
                },
            },
            {
                "scene_id": "br02_ticker_marquee_showcase",
                "scene_type": "ticker_marquee_showcase",
                "narration": "Giao diện trực quan sắc nét trên mọi khung hình.",
                "duration_s": 1.2,
                "data": {
                    "top_text": "CODECAST AI · KINETIC VIDEO",
                    "bottom_text": "16:9 & 9:16 · AUTO VARIATION",
                    "badge": "TRỰC QUAN",
                },
            },
            {
                "scene_id": "br03_cursor_checklist_build",
                "scene_type": "cursor_checklist_build",
                "narration": "Mọi mảnh ghép tự động khớp vào đúng vị trí.",
                "duration_s": 1.2,
                "data": {
                    "title": "Trọn bộ tính năng",
                    "items": ["Đổi màu tự động", "Xoay 12 phân cảnh", "Xuất 1080p mượt"],
                },
            },
            {
                "scene_id": "br04_heart_ribbon_mosaic",
                "scene_type": "heart_ribbon_mosaic",
                "narration": "Kết nối thương hiệu tại codecast.ai.",
                "duration_s": 1.2,
                "data": {
                    "headline": "Gắn kết cùng CodeCast",
                    "tags": ["Nhanh gọn", "Đa sắc", "Đồng nhất"],
                },
            },
        ],
    }
    out_dir = tmp_path / "videos" / f"br_{aspect_ratio.replace(':', 'x')}"
    video_path, manifest = render_brand_ribbon(
        script={},
        options={
            "template": "brand-ribbon",
            "aspect_ratio": aspect_ratio,
            "resolution": "720p",
            "language": "vi",
            "audio_mode": "voiceover",
            "bgm_preset": "none",
            "sfx_preset": "dramatic",
            "product_id": "e2e-br",
            "product_name": "CodeCast AI",
            "website_url": "https://codecast.ai",
            "asset_paths": {"hero": str(img1), "ui": str(img2)},
            "brand_ribbon_script": custom_script,
        },
        output_dir=out_dir,
        settings=settings,
        tts=_FakeTts(),
    )
    assert video_path.is_file()
    assert video_path.stat().st_size > 15_000
    assert manifest["template"] == "brand-ribbon"
    assert (manifest["width"], manifest["height"]) == expected_wh
    assert manifest["qa"]["passed"] is True
    assert manifest["visual_style"]["palette_id"] == "cobalt-pop"
    assert manifest["visual_style"]["bg_pattern"] == "grid"
    assert manifest["visual_style"]["card_style"] == "brutal-ink"
    assert manifest["visual_style"]["layout_variant"] == "sweep-rtl"
    streams = manifest["video_probe"].get("streams") or []
    v_stream = next(s for s in streams if s.get("codec_type") == "video")
    a_stream = next(s for s in streams if s.get("codec_type") == "audio")
    assert (int(v_stream["width"]), int(v_stream["height"])) == expected_wh
    assert int(a_stream["sample_rate"]) == 48_000
