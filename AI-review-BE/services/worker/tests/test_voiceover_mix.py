from __future__ import annotations

import inspect
import shutil
import wave
from pathlib import Path
from typing import Any

import pytest

from worker.render import ffmpeg as ffmpeg_mod
from worker.render.modular_saas import render_modular_saas
from worker.render.stomp_typo import render_stomp_typo
from worker.render.swiss_lab import render_swiss_lab
from worker.render.tts import ContinuousAudio, WordTiming, duration_s
from worker.render.voiceover_mix import (
    VOICE_SAMPLE_RATE,
    extract_voiceover_segments,
    mix_voiceover_over_bed,
    synthesize_timeline_voiceover,
)
from worker.settings import Settings


def _write_test_wav(path: Path, seconds: float = 1.0, rate: int = 24_000) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    frames = max(1, int(seconds * rate))
    with wave.open(str(path), "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(rate)
        wav.writeframes(b"\x00\x00" * frames)
    return path


class _ContinuousFakeTts:
    provider = "elevenlabs"

    def synthesize(self, scene_id: str, text: str, output_dir: Path) -> tuple[Path, float]:
        del text
        wav = _write_test_wav(output_dir / f"{scene_id}.wav", seconds=1.1)
        return wav, 1.1

    def synthesize_continuous(
        self, items: list[tuple[str, str]], output_dir: Path
    ) -> ContinuousAudio:
        wav = _write_test_wav(output_dir / "full.wav", seconds=4.2)
        segs = {sid: (0.0, 1.0) for sid, _ in items}
        words = {items[0][0]: [WordTiming(text="Demo", start_s=0.0, end_s=0.4)]}
        return ContinuousAudio(
            audio_path=wav,
            total_duration_s=4.2,
            provider="elevenlabs",
            segments=segs,
            words_by_id=words,
        )


class _SegmentOnlyTts:
    provider = "edge"

    def synthesize(self, scene_id: str, text: str, output_dir: Path) -> tuple[Path, float]:
        del text
        wav = _write_test_wav(output_dir / f"{scene_id}.wav", seconds=0.8)
        return wav, 0.8


def test_extract_voiceover_segments_full_vs_short_budget_and_fallback() -> None:
    scenes = [
        {
            "scene_id": "s01",
            "narration_segments": [
                {
                    "text": (
                        "Stop wasting hours debugging UI flows manually when one workflow "
                        "records and narrates every step automatically."
                    )
                }
            ],
        },
        {
            "scene_id": "s02",
            "narration_segments": [
                {
                    "text": (
                        "First feature captures authenticated browser interactions, clicks "
                        "buttons, fills forms, and highlights active workspaces cleanly."
                    )
                }
            ],
        },
        {
            "scene_id": "s03",
            "narration_segments": [
                {
                    "text": (
                        "Second feature pairs motion typography with real product demos, "
                        "matching voiceover timing and background music ducking."
                    )
                }
            ],
        },
        {
            "scene_id": "s04",
            "narration_segments": [
                {
                    "text": (
                        "Third feature exports crisp 16:9 and 9:16 launch videos ready for "
                        "social channels and landing pages."
                    )
                }
            ],
        },
        {
            "scene_id": "s05",
            "narration_segments": [{"text": "Try Reviewlab now to ship faster."}],
        },
    ]
    full = extract_voiceover_segments({"scenes": scenes}, [], max_target_s=None)
    assert len(full) == 5

    # Stomp/Swiss ngắn ~12s => giữ câu mở (Hook) + câu kết (CTA) và các câu giữa vừa ngân sách
    short = extract_voiceover_segments({"scenes": scenes}, [], max_target_s=12.0)
    assert short[0][0] == "s01"
    assert short[-1][0] == "s05"
    assert len(short) < len(full)

    # Kịch bản chỉ có scene data (custom JSON) => fallback sang text của timeline scene
    tl_only = [
        {"id": "tl1", "data": {"word": "FAST", "title": "Ship Faster"}},
        {"id": "tl2", "data": {"brand": "CodeCast", "cta": "Start Free"}},
    ]
    fb = extract_voiceover_segments({}, tl_only, product_name="CodeCast")
    assert fb == [("tl1", "Ship Faster. FAST"), ("tl2", "CodeCast. Start Free")]


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="ffmpeg chưa cài")
def test_synthesize_timeline_voiceover_continuous_and_concat(tmp_path: Path) -> None:
    settings = Settings(_env_file=None)
    cont_wav, cont_dur, cont_provider = synthesize_timeline_voiceover(
        [("s01", "Xin chào"), ("s02", "Khám phá ngay")],
        tmp_path / "cont",
        settings,
        _ContinuousFakeTts(),
    )
    assert cont_wav.is_file()
    assert cont_dur >= 4.0
    assert cont_provider == "elevenlabs"

    seg_wav, seg_dur, seg_provider = synthesize_timeline_voiceover(
        [("s01", "First line"), ("s02", "Second line")],
        tmp_path / "seg",
        settings,
        _SegmentOnlyTts(),
    )
    assert seg_wav.is_file()
    assert abs(seg_dur - 1.6) < 0.25
    assert seg_provider == "edge"


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="ffmpeg chưa cài")
def test_mix_voiceover_over_bed_in_place(tmp_path: Path) -> None:
    settings = Settings(_env_file=None)
    bed = _write_test_wav(tmp_path / "master_audio.wav", seconds=3.5, rate=VOICE_SAMPLE_RATE)
    voice = _write_test_wav(tmp_path / "voice.wav", seconds=2.0, rate=24_000)

    mixed = mix_voiceover_over_bed(
        bed, voice, bed, 3.5, settings, bed_gain_db=-10.0, voice_delay_ms=200
    )
    assert mixed == bed
    assert mixed.is_file()
    assert abs(duration_s(mixed) - 3.5) < 0.1
    with wave.open(str(mixed), "rb") as wav:
        assert wav.getnchannels() == 2
        assert wav.getframerate() == VOICE_SAMPLE_RATE


@pytest.mark.parametrize("fn", [render_modular_saas, render_stomp_typo, render_swiss_lab])
def test_motion_renderers_accept_optional_tts(fn: Any) -> None:
    sig = inspect.signature(fn)
    assert "tts" in sig.parameters
    assert sig.parameters["tts"].default is None


def test_render_video_passes_tts_to_modular_stomp_and_swiss(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    settings = Settings(_env_file=None)
    stub_tts = _SegmentOnlyTts()
    seen: list[tuple[str, Any]] = []

    def _make_stub(tpl: str):
        def _fake(
            script: dict[str, Any],
            options: dict[str, Any],
            output_dir: Path,
            cfg: Settings,
            tts: Any = None,
        ) -> tuple[Path, dict[str, Any]]:
            del script, options, cfg
            seen.append((tpl, tts))
            out = output_dir / "video.mp4"
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_bytes(b"mp4")
            return out, {"video_path": str(out), "qa": {"passed": True}}

        return _fake

    monkeypatch.setattr(ffmpeg_mod, "render_modular_saas", _make_stub("modular-saas"))
    monkeypatch.setattr(ffmpeg_mod, "render_stomp_typo", _make_stub("stomp-typo"))
    monkeypatch.setattr(ffmpeg_mod, "render_swiss_lab", _make_stub("swiss-lab"))

    for tpl in ("modular-saas", "stomp-typo", "swiss-lab"):
        ffmpeg_mod.render_video(
            {"scenes": []}, {"template": tpl}, tmp_path / tpl, settings, stub_tts
        )

    assert seen == [
        ("modular-saas", stub_tts),
        ("stomp-typo", stub_tts),
        ("swiss-lab", stub_tts),
    ]
