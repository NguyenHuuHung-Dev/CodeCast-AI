"""Tests cho `light-grunge` (4 lớp biến thể, 12 cảnh, voiceover/music-sfx & E2E 9:16 + 16:9)."""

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

from worker.render.light_grunge import (
    _build_grunge_sfx_events,
    render_light_grunge,
)
from worker.render.light_grunge_script_gen import (
    GRUNGE_HISTORY_FILENAME,
    GRUNGE_PALETTE_PRESETS,
    LIGHT_GRUNGE_BLUEPRINTS,
    LIGHT_GRUNGE_ROTATING_BLUEPRINTS,
    LIGHT_GRUNGE_SCENE_TYPES,
    build_fallback_grunge_scenes,
    build_grunge_palette,
    default_scene_duration,
    extract_grunge_history_from_jobs,
    generate_light_grunge_script,
    load_local_grunge_history,
    pick_grunge_scene_blueprint,
    pick_grunge_visual_style,
    record_local_grunge_history,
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


def test_grunge_palette_auto_and_presets() -> None:
    p_red = build_grunge_palette("#E03A2E", palette_id="auto", variation_seed=1)
    assert p_red["id"] == "vermilion-paper"
    assert p_red["is_dark"] is False

    p_blue = build_grunge_palette("#1D4ED8", palette_id="auto", variation_seed=1)
    assert p_blue["id"] == "cream-cobalt"

    p_green = build_grunge_palette("#0F9D6B", palette_id="auto", variation_seed=1)
    assert p_green["id"] == "newsprint-emerald"

    p_plum = build_grunge_palette("#C2185B", palette_id="auto", variation_seed=1)
    assert p_plum["id"] == "blush-plum"

    for preset in GRUNGE_PALETTE_PRESETS:
        p = build_grunge_palette(None, palette_id=str(preset["id"]))
        assert p["id"] == preset["id"]
        assert p["is_dark"] is (preset["id"] == "ink-noir")


def test_grunge_visual_style_and_blueprint_rotate_across_runs() -> None:
    history: list[dict[str, Any] | str] = []
    seen_styles: list[dict[str, Any]] = []
    seen_bps: list[tuple[str, ...]] = []

    for step in range(1, 5):
        bp = pick_grunge_scene_blueprint("standard", variation_seed=step, recent_history=history)
        vs = pick_grunge_visual_style(
            "#E03A2E",
            palette_id="auto",
            variation_seed=step,
            recent_history=history,
            salt="prod-grunge-rotate",
        )
        if seen_styles:
            prev = seen_styles[-1]
            assert vs["palette_id"] != prev["palette_id"]
            assert vs["paper_texture"] != prev["paper_texture"]
            assert vs["brush_style"] != prev["brush_style"]
            assert vs["layout_variant"] != prev["layout_variant"]
            assert vs["fingerprint"] != prev["fingerprint"]
            assert bp != seen_bps[-1]
        seen_styles.append(vs)
        seen_bps.append(bp)
        history.append(
            {
                "palette_id": vs["palette_id"],
                "paper_texture": vs["paper_texture"],
                "brush_style": vs["brush_style"],
                "layout_variant": vs["layout_variant"],
                "blueprint_key": "|".join(bp),
                "fingerprint": vs["fingerprint"],
            }
        )

    assert len({s["palette_id"] for s in seen_styles}) == 4
    assert len({bp for bp in seen_bps}) == 4


def test_local_grunge_history_roundtrip_and_jobs_extract(tmp_path: Path) -> None:
    legacy_path = tmp_path / GRUNGE_HISTORY_FILENAME
    legacy_path.write_text(json.dumps({"prod-lg": ["cream-cobalt"]}), encoding="utf-8")
    loaded_legacy = load_local_grunge_history("prod-lg", store_dir=tmp_path)
    assert loaded_legacy == [{"palette_id": "cream-cobalt"}]

    record_local_grunge_history(
        "prod-lg",
        {
            "palette_id": "ink-noir",
            "paper_texture": "heavy-grain",
            "brush_style": "marker-slash",
            "layout_variant": "tilted-zine",
            "fingerprint": "ink-noir:heavy-grain:marker-slash:tilted-zine",
        },
        store_dir=tmp_path,
    )
    loaded = load_local_grunge_history("prod-lg", store_dir=tmp_path)
    assert len(loaded) == 2
    assert loaded[-1]["palette_id"] == "ink-noir"
    assert loaded[-1]["paper_texture"] == "heavy-grain"

    jobs = [
        {
            "result_manifest": {
                "template": "light-grunge",
                "palette": {"id": "newsprint-emerald"},
                "visual_style": {
                    "palette_id": "newsprint-emerald",
                    "paper_texture": "halftone-speck",
                    "brush_style": "ink-frame",
                    "layout_variant": "editorial-rtl",
                    "fingerprint": "newsprint-emerald:halftone-speck:ink-frame:editorial-rtl",
                },
                "scenes": [
                    {"scene_type": "grunge_title_intro"},
                    {"scene_type": "polaroid_tape_steps"},
                ],
            }
        }
    ]
    extracted = extract_grunge_history_from_jobs(jobs)
    assert len(extracted) == 1
    assert extracted[0]["palette_id"] == "newsprint-emerald"
    assert extracted[0]["blueprint_key"] == "grunge_title_intro|polaroid_tape_steps"


def test_generate_light_grunge_script_fallback_all_modes(monkeypatch: pytest.MonkeyPatch) -> None:
    def _boom(*_args: Any, **_kwargs: Any) -> Any:
        raise RuntimeError("offline")

    monkeypatch.setattr("worker.render.light_grunge_script_gen.make_llm", _boom)

    pkb = {
        "identity": {
            "name": {"value": "ZineFlow"},
            "tagline": {"value": "Biên tập nội dung nhanh sắc nét"},
        },
        "features": [
            {"name": "Dry Brush FX", "description": "Hiệu ứng cọ mực vẽ tay"},
            {"name": "Instant Layout", "description": "Bố cục 9:16 và 16:9 tự động"},
            {"name": "Fast Export", "description": "Xuất MP4 sắc nét"},
        ],
        "usp": [{"text": "Không cần plugin rời"}],
    }

    for fmt, expected in LIGHT_GRUNGE_BLUEPRINTS.items():
        for lang in ("vi", "en"):
            for mode in ("voiceover", "music-sfx"):
                res = asyncio.run(
                    generate_light_grunge_script(
                        pkb=pkb,
                        product={
                            "id": "p-lg",
                            "name": "ZineFlow",
                            "website_url": "https://zineflow.io",
                        },
                        format_length=fmt,
                        aspect_ratio="16:9" if lang == "en" else "9:16",
                        language=lang,
                        audio_mode=mode,
                        variation_seed=1,
                    )
                )
                assert res["template"] == "light-grunge"
                assert res["used_llm"] is False
                assert res["llm_used"] is False
                assert res["audio_mode"] == mode
                assert [s["scene_type"] for s in res["scenes"]] == list(expected)
                assert res["visual_style"]["paper_texture"]
                assert res["visual_style"]["brush_style"]
                assert res["visual_style"]["layout_variant"]

    # Nhịp music-sfx phải ngắn gọn hơn voiceover
    assert default_scene_duration("grunge_title_intro", "music-sfx") < default_scene_duration(
        "grunge_title_intro", "voiceover"
    )

    # Chạy lần 2 truyền lịch sử cũ phải đổi blueprint và visual_style
    first_res = asyncio.run(
        generate_light_grunge_script(
            pkb=pkb,
            product={"id": "p-lg", "name": "ZineFlow", "website_url": "https://zineflow.io"},
            format_length="standard",
            language="vi",
            variation_seed=1,
        )
    )
    second_res = asyncio.run(
        generate_light_grunge_script(
            pkb=pkb,
            product={"id": "p-lg", "name": "ZineFlow", "website_url": "https://zineflow.io"},
            format_length="standard",
            language="vi",
            variation_seed=2,
            recent_history=[first_res["visual_style"]],
        )
    )
    assert second_res["visual_style"]["palette_id"] != first_res["visual_style"]["palette_id"]
    assert second_res["visual_style"]["paper_texture"] != first_res["visual_style"]["paper_texture"]
    assert (
        tuple(s["scene_type"] for s in second_res["scenes"])
        in LIGHT_GRUNGE_ROTATING_BLUEPRINTS["standard"]
    )
    assert [s["scene_type"] for s in second_res["scenes"]] != [
        s["scene_type"] for s in first_res["scenes"]
    ]


def test_grunge_sfx_events_cover_all_12_scenes() -> None:
    for mode in ("voiceover", "music-sfx"):
        scenes = build_fallback_grunge_scenes(
            compact_pkb={"name": "ZineFlow", "features": []},
            domain="zineflow.io",
            format_length="standard",
            language="vi",
            audio_mode=mode,
            blueprint=LIGHT_GRUNGE_SCENE_TYPES,
        )
        assert len(scenes) == len(LIGHT_GRUNGE_SCENE_TYPES) == 12
        cursor = 0.0
        timeline = []
        for sc in scenes:
            dur = float(sc["duration_s"])
            timeline.append({**sc, "start": cursor, "end": cursor + dur, "duration_s": dur})
            cursor += dur
        events = _build_grunge_sfx_events(timeline, audio_mode=mode)
        assert len(events) >= len(LIGHT_GRUNGE_SCENE_TYPES) * 2


def test_render_light_grunge_e2e_9x16_music_sfx(tmp_path: Path) -> None:
    pages_dir = tmp_path / "pages"
    pages_dir.mkdir(parents=True, exist_ok=True)
    img1 = pages_dir / "hero.png"
    img2 = pages_dir / "ui.png"
    Image.new("RGB", (640, 360), color=(224, 58, 46)).save(img1)
    Image.new("RGB", (640, 360), color=(25, 32, 48)).save(img2)

    settings = Settings(
        video_output_dir=str(tmp_path / "videos"),
        page_store_dir=str(pages_dir),
        render_scene_workers=2,
        render_scene_cache_enabled=False,
    )
    first_six = LIGHT_GRUNGE_SCENE_TYPES[:6]
    custom_scenes = build_fallback_grunge_scenes(
        compact_pkb={"name": "ZineFlow", "features": [{"name": "Dry Brush"}]},
        domain="zineflow.io",
        language="vi",
        aspect_ratio="9:16",
        audio_mode="music-sfx",
        blueprint=first_six,
    )
    for sc in custom_scenes:
        sc["duration_s"] = 1.5

    custom_script = {
        "visual_style": {
            "palette_id": "cream-cobalt",
            "paper_texture": "halftone-speck",
            "brush_style": "rough-brush",
            "layout_variant": "editorial-ltr",
            "fingerprint": "cream-cobalt:halftone-speck:rough-brush:editorial-ltr",
        },
        "palette": build_grunge_palette(
            "#1D4ED8", palette_id="cream-cobalt", use_preset_accent=True
        ),
        "scenes": custom_scenes,
    }
    out_dir = tmp_path / "videos" / "lg_9x16_music"
    video_path, manifest = render_light_grunge(
        script={},
        options={
            "template": "light-grunge",
            "aspect_ratio": "9:16",
            "resolution": "720p",
            "language": "vi",
            "audio_mode": "music-sfx",
            "bgm_preset": "none",
            "sfx_preset": "dramatic",
            "product_id": "e2e-lg-music",
            "product_name": "ZineFlow",
            "website_url": "https://zineflow.io",
            "asset_paths": {"hero": str(img1), "ui": str(img2)},
            "light_grunge_script": custom_script,
        },
        output_dir=out_dir,
        settings=settings,
        tts=_FakeTts(),
    )
    assert video_path.is_file()
    assert video_path.stat().st_size > 15_000
    assert manifest["template"] == "light-grunge"
    assert manifest["audio_mode"] == "music-sfx"
    assert manifest["tts_provider"] == "none"
    assert (manifest["width"], manifest["height"]) == (720, 1280)
    assert manifest["qa"]["passed"] is True
    assert manifest["visual_style"]["palette_id"] == "cream-cobalt"
    streams = manifest["video_probe"].get("streams") or []
    v_stream = next(s for s in streams if s.get("codec_type") == "video")
    a_stream = next(s for s in streams if s.get("codec_type") == "audio")
    assert (int(v_stream["width"]), int(v_stream["height"])) == (720, 1280)
    assert int(a_stream["sample_rate"]) == 48_000


def test_render_light_grunge_e2e_16x9_voiceover(tmp_path: Path) -> None:
    pages_dir = tmp_path / "pages"
    pages_dir.mkdir(parents=True, exist_ok=True)
    img1 = pages_dir / "hero.png"
    img2 = pages_dir / "ui.png"
    Image.new("RGB", (640, 360), color=(240, 120, 40)).save(img1)
    Image.new("RGB", (640, 360), color=(18, 92, 68)).save(img2)

    settings = Settings(
        video_output_dir=str(tmp_path / "videos"),
        page_store_dir=str(pages_dir),
        render_scene_workers=2,
        render_scene_cache_enabled=False,
    )
    last_six = LIGHT_GRUNGE_SCENE_TYPES[6:]
    custom_scenes = build_fallback_grunge_scenes(
        compact_pkb={"name": "ZineFlow", "features": [{"name": "Ink Frames"}]},
        domain="zineflow.io",
        language="en",
        aspect_ratio="16:9",
        audio_mode="voiceover",
        blueprint=last_six,
    )
    custom_script = {
        "visual_style": {
            "palette_id": "ink-noir",
            "paper_texture": "heavy-grain",
            "brush_style": "ink-frame",
            "layout_variant": "tilted-zine",
            "fingerprint": "ink-noir:heavy-grain:ink-frame:tilted-zine",
        },
        "palette": build_grunge_palette("#FF4336", palette_id="ink-noir", use_preset_accent=True),
        "scenes": custom_scenes,
    }
    out_dir = tmp_path / "videos" / "lg_16x9_voice"
    video_path, manifest = render_light_grunge(
        script={},
        options={
            "template": "light-grunge",
            "aspect_ratio": "16:9",
            "resolution": "720p",
            "language": "en",
            "audio_mode": "voiceover",
            "bgm_preset": "none",
            "sfx_preset": "dramatic",
            "product_id": "e2e-lg-voice",
            "product_name": "ZineFlow",
            "website_url": "https://zineflow.io",
            "asset_paths": {"hero": str(img1), "ui": str(img2)},
            "light_grunge_script": custom_script,
        },
        output_dir=out_dir,
        settings=settings,
        tts=_FakeTts(),
    )
    assert video_path.is_file()
    assert video_path.stat().st_size > 15_000
    assert manifest["template"] == "light-grunge"
    assert manifest["audio_mode"] == "voiceover"
    assert manifest["tts_provider"] == "fake-tts"
    assert (manifest["width"], manifest["height"]) == (1280, 720)
    assert manifest["qa"]["passed"] is True
    assert manifest["visual_style"]["palette_id"] == "ink-noir"
    assert manifest["visual_style"]["paper_texture"] == "heavy-grain"
    assert manifest["visual_style"]["brush_style"] == "ink-frame"
    assert manifest["visual_style"]["layout_variant"] == "tilted-zine"
    streams = manifest["video_probe"].get("streams") or []
    v_stream = next(s for s in streams if s.get("codec_type") == "video")
    a_stream = next(s for s in streams if s.get("codec_type") == "audio")
    assert (int(v_stream["width"]), int(v_stream["height"])) == (1280, 720)
    assert int(a_stream["sample_rate"]) == 48_000
