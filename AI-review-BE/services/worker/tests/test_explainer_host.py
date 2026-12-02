"""Tests cho template `explainer-host` (biến hóa nhân vật 2D, kịch bản & E2E 9:16 + 16:9)."""

from __future__ import annotations

import asyncio
import math
import struct
import wave
from pathlib import Path
from typing import Any

import pytest
from PIL import Image

from worker.render.explainer_host import (
    _build_explainer_sfx_events,
    _extract_rms_envelope,
    render_explainer_host,
)
from worker.render.explainer_script_gen import (
    EXPLAINER_FORMAT_BLUEPRINTS,
    EXPLAINER_ROTATING_BLUEPRINTS,
    EXPLAINER_SCENE_TYPES,
    build_fallback_explainer_scenes,
    describe_character_vi,
    generate_character_profile,
    generate_explainer_host_script,
    load_local_explainer_history,
    pick_explainer_scene_blueprint,
    record_local_explainer_history,
)
from worker.settings import Settings


def _make_voice_wav(path: Path, duration_s: float = 2.0, sample_rate: int = 48_000) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    n_frames = int(duration_s * sample_rate)
    buf = bytearray()
    for i in range(n_frames):
        t = i / float(sample_rate)
        amp = 0.2 + 0.65 * abs(math.sin(math.pi * 3.0 * t))
        val = int(max(-32767, min(32767, amp * 19000.0 * math.sin(2.0 * math.pi * 240.0 * t))))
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


def test_character_profile_varies_across_runs_and_respects_gender() -> None:
    history: list[dict[str, Any]] = []
    fingerprints: list[str] = []
    genders: list[str] = []
    themes: list[str] = []
    patterns: list[str] = []
    card_styles: list[str] = []
    layouts: list[str] = []
    blueprints: list[tuple[str, ...]] = []
    for seed in range(1, 7):
        bp = pick_explainer_scene_blueprint(
            format_length="standard", variation_seed=seed, recent_history=history
        )
        ch = generate_character_profile(
            variation_seed=seed,
            host_gender="auto",
            brand_accent="#E85D2A",
            recent_history=history,
            salt=f"run-{seed}",
        )
        ch["blueprint_key"] = ",".join(bp)
        assert ch["fingerprint"] not in fingerprints
        assert describe_character_vi(ch)
        if themes:
            assert ch["theme_id"] != themes[-1]
        if blueprints:
            assert bp != blueprints[-1]
        fingerprints.append(str(ch["fingerprint"]))
        genders.append(str(ch["gender"]))
        themes.append(str(ch["theme_id"]))
        patterns.append(str(ch["bg_pattern"]))
        card_styles.append(str(ch["card_style"]))
        layouts.append(str(ch["layout_variant"]))
        blueprints.append(bp)
        history.append(ch)

    # Tự động đảo giới tính, đổi màu nền, họa tiết, khung thẻ, bố cục & tổ hợp phần tử
    assert len(set(genders)) >= 2
    assert len(set(themes)) >= 3
    assert len(set(patterns)) >= 2
    assert len(set(card_styles)) >= 2
    assert len(set(layouts)) == 2
    assert len(set(blueprints)) >= 3

    # Khi khóa rõ giới tính cụ thể thì phải tuân thủ tuyệt đối
    for locked in ("female", "male", "neutral"):
        ch_locked = generate_character_profile(
            variation_seed=12, host_gender=locked, brand_accent="#16A85C"
        )
        assert ch_locked["gender"] == locked


def test_local_explainer_history_roundtrip(tmp_path: Path) -> None:
    ch = generate_character_profile(variation_seed=3, host_gender="female")
    record_local_explainer_history("prod-1", ch, store_dir=tmp_path)
    loaded = load_local_explainer_history("prod-1", store_dir=tmp_path)
    assert len(loaded) == 1
    assert loaded[0]["fingerprint"] == ch["fingerprint"]


def test_explainer_fallback_script_all_formats_and_languages(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def _boom(*_args: Any, **_kwargs: Any) -> Any:
        raise RuntimeError("offline")

    monkeypatch.setattr("worker.render.explainer_script_gen.make_llm", _boom)

    pkb = {
        "identity": {
            "name": {"value": "TallyFlow"},
            "tagline": {"value": "Tự động hóa gọn 1 bước"},
        },
        "features": [
            {"name": "AI Script", "description": "Viết kịch bản nhanh"},
            {"name": "Voice Sync", "description": "Khớp giọng đọc"},
            {"name": "Smart Cards", "description": "Thẻ UI sống động"},
            {"name": "Auto Export", "description": "Xuất đa nền tảng"},
        ],
        "pricing": {"has_free_tier": True, "plans": [{"name": "Free", "list_price": 0}]},
        "usp": [{"text": "Nhanh gấp 5 lần"}],
    }
    for fmt in EXPLAINER_FORMAT_BLUEPRINTS:
        valid_tuples = EXPLAINER_ROTATING_BLUEPRINTS[fmt]
        for lang in ("vi", "en"):
            res = asyncio.run(
                generate_explainer_host_script(
                    pkb=pkb,
                    product={
                        "id": "p1",
                        "name": "TallyFlow",
                        "website_url": "https://tallyflow.io",
                    },
                    format_length=fmt,
                    aspect_ratio="16:9" if lang == "en" else "9:16",
                    language=lang,
                    host_gender="auto",
                    variation_seed=2,
                )
            )
            assert res["template"] == "explainer-host"
            assert res["used_llm"] is False
            assert tuple(s["scene_type"] for s in res["scenes"]) in valid_tuples
            assert res["character"]["fingerprint"]


def test_rms_envelope_and_sfx_events(tmp_path: Path) -> None:
    settings = Settings(video_output_dir=str(tmp_path), page_store_dir=str(tmp_path))
    wav = _make_voice_wav(tmp_path / "voice.wav", duration_s=1.5)
    env = _extract_rms_envelope(wav, settings=settings, fps=30)
    assert len(env) >= 40
    assert max(env) >= 0.9
    assert min(env) >= 0.0

    scenes = build_fallback_explainer_scenes(
        compact_pkb={"name": "DemoApp", "features": []},
        domain="demo.app",
        format_length="full",
        language="vi",
        blueprint=EXPLAINER_SCENE_TYPES,
    )
    cursor = 0.0
    timeline = []
    for sc in scenes:
        timeline.append({**sc, "start": cursor, "end": cursor + 3.0, "duration_s": 3.0})
        cursor += 3.0
    events = _build_explainer_sfx_events(timeline)
    assert len(events) >= len(EXPLAINER_SCENE_TYPES)


@pytest.mark.parametrize("aspect_ratio,expected_wh", [("9:16", (720, 1280)), ("16:9", (1280, 720))])
def test_render_explainer_host_e2e_both_ratios(
    tmp_path: Path,
    aspect_ratio: str,
    expected_wh: tuple[int, int],
) -> None:
    pages_dir = tmp_path / "pages"
    pages_dir.mkdir(parents=True, exist_ok=True)
    img_path = pages_dir / "home.png"
    Image.new("RGB", (640, 360), color=(232, 93, 42)).save(img_path)

    settings = Settings(
        video_output_dir=str(tmp_path / "videos"),
        page_store_dir=str(pages_dir),
        render_scene_workers=2,
        render_scene_cache_enabled=False,
    )
    custom_script = {
        "scenes": [
            {
                "scene_id": "eh01_versus_compare",
                "scene_type": "versus_compare",
                "headline": "Khác biệt rõ rệt với CodeCast",
                "accent_word": "rõ rệt",
                "narration": "So sánh cách làm cũ và CodeCast AI.",
                "pose": "head_scratch",
                "duration_s": 1.2,
                "data": {
                    "old_title": "Cách cũ",
                    "new_title": "CodeCast AI",
                    "old_items": ["Thủ công", "Tốn giờ", "Rời rạc"],
                    "new_items": ["Tự động", "Nhanh gọn", "Đồng bộ"],
                },
            },
            {
                "scene_id": "eh02_metric_cards",
                "scene_type": "metric_cards",
                "headline": "CodeCast lo trọn mọi thứ",
                "accent_word": "trọn",
                "narration": "Nhanh hơn gấp 3 lần và đồng bộ 100%.",
                "pose": "open_both",
                "duration_s": 1.2,
                "data": {
                    "metrics": [
                        {"value": "3x", "label": "Nhanh hơn"},
                        {"value": "13+", "label": "Loại thẻ UI"},
                        {"value": "100%", "label": "Tự biến hóa"},
                    ]
                },
            },
            {
                "scene_id": "eh03_cta_outro",
                "scene_type": "cta_outro",
                "headline": "Bắt đầu miễn phí ngay",
                "accent_word": "miễn phí",
                "narration": "Truy cập codecast.ai ngay hôm nay.",
                "pose": "wave_hi",
                "duration_s": 1.2,
                "data": {"domain": "codecast.ai", "cta_badge": "Dùng thử miễn phí"},
            },
        ]
    }
    out_dir = tmp_path / "videos" / f"job_{aspect_ratio.replace(':', 'x')}"
    video_path, manifest = render_explainer_host(
        script={},
        options={
            "template": "explainer-host",
            "aspect_ratio": aspect_ratio,
            "resolution": "720p",
            "language": "vi",
            "audio_mode": "voiceover",
            "bgm_preset": "none",
            "sfx_preset": "ui-minimal",
            "product_id": "e2e-prod",
            "product_name": "CodeCast AI",
            "website_url": "https://codecast.ai",
            "asset_paths": {"home": str(img_path)},
            "explainer_script": custom_script,
        },
        output_dir=out_dir,
        settings=settings,
        tts=_FakeTts(),
    )
    assert video_path.is_file()
    assert video_path.stat().st_size > 15_000
    assert manifest["template"] == "explainer-host"
    assert (manifest["width"], manifest["height"]) == expected_wh
    assert manifest["qa"]["passed"] is True
    assert manifest["character"]["fingerprint"]
    streams = manifest["video_probe"].get("streams") or []
    v_stream = next(s for s in streams if s.get("codec_type") == "video")
    a_stream = next(s for s in streams if s.get("codec_type") == "audio")
    assert (int(v_stream["width"]), int(v_stream["height"])) == expected_wh
    assert int(a_stream["sample_rate"]) == 48_000
