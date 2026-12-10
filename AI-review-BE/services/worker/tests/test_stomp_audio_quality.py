from __future__ import annotations

import array
import math
import shutil
import wave
from pathlib import Path

import pytest

from worker.render.elevenlabs_audio import _trim_and_normalize_oneshot
from worker.render.sfx import SAMPLE_RATE, _render_clip, build_sfx_track
from worker.render.stomp_typo import _assemble_stomp_audio, _plan_stomp_sfx_events
from worker.settings import Settings


def test_trim_and_normalize_rejects_near_silent_noise_and_caps_gain() -> None:
    # Mô phỏng file ElevenLabs lỗi gần như im lặng (peak ~0.005 như perc_accent thực tế)
    quiet_noise = [
        0.0045 * math.sin(2.0 * math.pi * 440.0 * i / SAMPLE_RATE) for i in range(24_000)
    ]
    assert _trim_and_normalize_oneshot(quiet_noise, "perc_accent") is None

    # Mẫu hợp lệ nhưng hơi nhỏ (peak 0.12) chỉ được nâng tối đa 3.0x (<= 0.36), không ép 10x..180x
    modest_hit = [
        0.12 * math.sin(2.0 * math.pi * 90.0 * i / SAMPLE_RATE) * math.exp(-i / 3000.0)
        for i in range(16_000)
    ]
    trimmed = _trim_and_normalize_oneshot(modest_hit, "bass_hit")
    assert trimmed is not None
    assert max(abs(x) for x in trimmed) <= 0.37


def test_all_stomp_and_swiss_sfx_kinds_have_dedicated_synths() -> None:
    pop_clip = _render_clip("pop")
    for kind in (
        "bass_hit",
        "stomp_kick",
        "perc_hit",
        "clap_hit",
        "perc_accent",
        "digital_tick",
        "slash_cut",
        "flash_impact",
        "impact_tail",
        "tech_kick",
        "tech_clap",
        "glitch_blip",
        "synth_chord",
    ):
        clip = _render_clip(kind)
        assert clip != pop_clip, f"{kind} không được rơi về _synth_pop()"
        assert len(clip) >= int(SAMPLE_RATE * 0.03)
        assert 0.15 <= max(abs(x) for x in clip) <= 0.95


def test_stomp_planner_uses_pure_drums_and_taps_without_transition_whooshes() -> None:
    scene_types = [
        "curtain_word",
        "slash_swap",
        "micro_echo_word",
        "echo_stack",
        "media_stomp",
        "frame_split_media",
        "video_stomp",
        "split_clap",
        "ticker_slam",
        "grid_flash",
        "zoom_punch",
        "black_flash_lockup",
    ]
    timeline = [
        {"id": f"s{i}", "type": st, "start": i * 1.2, "end": (i + 1) * 1.2}
        for i, st in enumerate(scene_types)
    ]
    events = _plan_stomp_sfx_events(timeline, "dramatic", tempo_bpm=128, include_groove=True)
    kinds = {ev.kind for ev in events}
    assert kinds <= {"bass_hit", "perc_hit", "perc_accent", "digital_tick"}
    assert kinds == {"bass_hit", "perc_hit", "perc_accent", "digital_tick"}


def test_build_sfx_track_prevents_hard_clipping_on_dense_stomp_groove(tmp_path: Path) -> None:
    timeline = [
        {"id": "s1", "type": "curtain_word", "start": 0.0, "end": 1.4},
        {"id": "s2", "type": "slash_swap", "start": 1.4, "end": 2.8},
        {"id": "s3", "type": "echo_stack", "start": 2.8, "end": 4.2},
        {"id": "s4", "type": "black_flash_lockup", "start": 4.2, "end": 5.8},
    ]
    events = _plan_stomp_sfx_events(timeline, "dramatic", tempo_bpm=128, include_groove=True)
    assert len(events) > 30

    wav_out = build_sfx_track(tmp_path / "stomp_seq.wav", 5.8, events)
    assert wav_out is not None and wav_out.is_file()
    with wave.open(str(wav_out), "rb") as wf:
        pcm = array.array("h")
        pcm.frombytes(wf.readframes(wf.getnframes()))
    clipped = sum(1 for s in pcm if abs(s) >= 32_760)
    assert clipped == 0
    assert max(abs(s) for s in pcm) <= int(0.90 * 32_767)


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="ffmpeg chưa cài")
def test_assemble_stomp_audio_clean_procedural_master(tmp_path: Path) -> None:
    settings = Settings(_env_file=None)
    timeline = [
        {"id": "s1", "type": "curtain_word", "start": 0.0, "end": 1.4},
        {"id": "s2", "type": "slash_swap", "start": 1.4, "end": 2.8},
        {"id": "s3", "type": "black_flash_lockup", "start": 2.8, "end": 4.5},
    ]
    master_wav, source = _assemble_stomp_audio(
        timeline,
        4.5,
        tmp_path,
        settings,
        sfx_preset="dramatic",
        bgm_preset="stomp-percussion",
        use_elevenlabs_audio=False,
        force_refresh_sfx=False,
        music_prompt=None,
        tempo_bpm=128,
        vocal_tag_text=None,
    )
    assert source == "local_procedural"
    assert master_wav.is_file()
    with wave.open(str(master_wav), "rb") as wf:
        assert wf.getnchannels() == 2
        assert wf.getframerate() == SAMPLE_RATE
        pcm = array.array("h")
        pcm.frombytes(wf.readframes(wf.getnframes()))
    clipped = sum(1 for s in pcm if abs(s) >= 32_760)
    assert clipped == 0
