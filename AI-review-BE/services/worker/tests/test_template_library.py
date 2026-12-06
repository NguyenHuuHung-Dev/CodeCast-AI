"""Tests cho thư viện template preset (`dem-nguoc`, `ban-tin`, `neon`, `pixel`, `chia-doi`)."""

from __future__ import annotations

import json
import math
import re
import struct
import subprocess
import wave
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

import pytest
from PIL import Image

from worker.render import ffmpeg as ffmpeg_mod
from worker.render.template_library import (
    LIBRARY_DIR,
    LIBRARY_TEMPLATE_IDS,
    SceneSpec,
    TemplateLibraryError,
    _pick_highlight,
    apply_template,
    build_captions,
    build_props,
    build_scene_specs,
    compose_scene_html,
    load_library,
    plan_timeline,
    render_template_library,
    transition_for,
)
from worker.render.tts import ContinuousAudio
from worker.settings import Settings


def _write_wav(path: Path, duration_s: float, sample_rate: int = 48_000) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    n = int(duration_s * sample_rate)
    frames = b"".join(
        struct.pack("<hh", v, v)
        for v in (int(9000 * math.sin(2 * math.pi * 220 * i / sample_rate)) for i in range(n))
    )
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(frames)
    return path


class _FakeTts:
    provider = "fake-tts"

    def synthesize(self, scene_id: str, text: str, output_dir: Path) -> tuple[Path, float]:
        dur = max(1.0, 0.18 * len(text.split()))
        return _write_wav(output_dir / f"{scene_id}.wav", dur), dur


def _seg(scene: int, n: int, text: str) -> dict[str, str]:
    return {"segment_id": f"s{scene:02}-u{n:02}", "text": text}


def _script() -> dict[str, Any]:
    return {
        "hook": {"text": "Gộp PDF không cần phần mềm", "type": "pain"},
        "cta": {"text": "Thử PDFCraft ngay", "destination": "https://www.pdfcraft.app/start"},
        "scenes": [
            {
                "scene_id": "s01",
                "role": "hook",
                "narration_segments": [
                    _seg(1, 1, "Gộp PDF không cần phần mềm."),
                    _seg(1, 2, "Thử nhé."),
                ],
                "subtitle_text": "Gộp PDF không cần phần mềm",
                "visual_plan": {"kind": "product_asset", "asset_id": "hero"},
                "claims": [],
            },
            {
                "scene_id": "s02",
                "role": "demo",
                "narration_segments": [
                    _seg(2, 1, "Kéo thả nhiều file rồi gộp lại."),
                    _seg(2, 2, "Chạy ngay trên máy bạn."),
                ],
                "subtitle_text": "Kéo thả và gộp",
                "visual_plan": {"kind": "screen_recording", "asset_id": "demo"},
                "claims": [
                    {"text": "Gộp nhiều PDF", "type": "feature", "segment_ids": ["s02-u01"]},
                    {"text": "Chạy trên máy bạn", "type": "feature", "segment_ids": ["s02-u02"]},
                ],
            },
            {
                "scene_id": "s03",
                "role": "proof",
                "narration_segments": [_seg(3, 1, "Hơn một trăm công cụ.")],
                "subtitle_text": "100+ công cụ",
                "visual_plan": {"kind": "text_card", "text": "100+"},
                "claims": [
                    {
                        "text": "Hơn 100 công cụ PDF",
                        "type": "feature",
                        "segment_ids": ["s03-u01"],
                        "stat_display": {
                            "value": "100+",
                            "label": "công cụ PDF",
                            "unit": None,
                            "scope": "PDFCraft",
                        },
                    }
                ],
            },
            {
                "scene_id": "s04",
                "role": "cta",
                "narration_segments": [_seg(4, 1, "Thử PDFCraft ngay.")],
                "subtitle_text": "Thử ngay",
                "visual_plan": {"kind": "text_card", "text": "PDFCraft"},
                "claims": [],
            },
        ],
    }


@pytest.fixture
def pages(tmp_path: Path) -> Path:
    root = tmp_path / "pages"
    root.mkdir()
    Image.new("RGB", (640, 360), color=(220, 120, 40)).save(root / "hero.png")
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "testsrc=size=640x360:rate=30",
         "-t", "2", "-pix_fmt", "yuv420p", str(root / "demo.mp4")],
        check=True,
    )  # fmt: skip
    return root


def _settings(tmp_path: Path, pages: Path) -> Settings:
    return Settings(
        video_output_dir=str(tmp_path / "videos"),
        page_store_dir=str(pages),
        render_scene_workers=2,
        render_scene_cache_enabled=False,
    )


def _options(pages: Path, template: str, ratio: str = "16:9") -> dict[str, Any]:
    return {
        "template": template,
        "aspect_ratio": ratio,
        "resolution": "720p",
        "product_name": "PDFCraft",
        "website_url": "https://pdfcraft.app",
        "asset_paths": {"hero": str(pages / "hero.png"), "demo": str(pages / "demo.mp4")},
    }


# ---------------------------------------------------------------------------
# Thư viện và đăng ký
# ---------------------------------------------------------------------------


class _LayoutParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.layouts: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        for name, value in attrs:
            if name == "data-layout" and value:
                self.layouts.append(value)


def test_library_templates_match_ids_and_have_assets() -> None:
    library = load_library()
    assert tuple(library) == LIBRARY_TEMPLATE_IDS
    for tid, tpl in library.items():
        assert (LIBRARY_DIR / "presets" / f"{tpl['preset']}.css").is_file(), tid
        for target in (tpl.get("layouts") or {}).values():
            assert (LIBRARY_DIR / "layouts" / f"{target}.html").is_file(), (tid, target)


def test_every_layout_file_is_self_consistent() -> None:
    files = sorted((LIBRARY_DIR / "layouts").glob("*.html"))
    assert len(files) >= 15
    for f in files:
        text = f.read_text(encoding="utf-8")
        parser = _LayoutParser()
        parser.feed(text)
        assert parser.layouts == [f.stem], f.name
        assert f'TPL.mount("{f.stem}")' in text, f.name


def test_library_fonts_and_licenses_are_shipped() -> None:
    fonts = LIBRARY_DIR / "fonts"
    for name in ("BeVietnamPro-Regular.ttf", "Anton-Regular.ttf", "VT323-Regular.ttf"):
        assert (fonts / name).is_file(), name
    assert (fonts / "OFL-Anton.txt").is_file()
    assert (fonts / "OFL-VT323.txt").is_file()
    assert (LIBRARY_DIR / "icons" / "LICENSE").is_file()


def test_templates_registered_in_render_video_tables() -> None:
    for tid in LIBRARY_TEMPLATE_IDS:
        assert tid in ffmpeg_mod.SUPPORTED_TEMPLATES
        assert tid in ffmpeg_mod.PRO_TEMPLATES
        assert tid in ffmpeg_mod.TEMPLATE_DEFAULT_TRANSITION
        assert tid in ffmpeg_mod.TEMPLATE_DEFAULT_CAPTION_STYLE
        assert tid in ffmpeg_mod.TEMPLATE_DEFAULT_BGM_PRESET
        assert tid in ffmpeg_mod.TEMPLATE_PALETTES


# ---------------------------------------------------------------------------
# Template: đổi layout, chuyển cảnh, đếm ngược
# ---------------------------------------------------------------------------


def _specs(layouts: list[str]) -> list[SceneSpec]:
    return [
        SceneSpec(f"s{i + 1:02}", "demo", lay, [(f"s{i + 1:02}-u01", "x")], [], "x")
        for i, lay in enumerate(layouts)
    ]


def test_transition_rotation_skips_first_scene() -> None:
    tpl = {"transitions": ["zoom", "slide"]}
    assert [transition_for(tpl, i) for i in range(5)] == ["none", "zoom", "slide", "zoom", "slide"]
    assert transition_for({}, 3) == "none"


def test_dem_nguoc_swaps_layouts_and_counts_down() -> None:
    tpl = load_library()["dem-nguoc"]
    finals = apply_template(_specs(["hook", "feature_clip", "claim", "feature_clip", "cta"]), tpl)
    assert [f["layout"] for f in finals] == [
        "count_hook", "count_clip", "count_card", "count_clip", "count_cta",
    ]  # fmt: skip
    assert [f["rank"] for f in finals] == [None, "3", "2", "1", None]
    assert [f["transition"] for f in finals] == ["none", "skew", "skew", "skew", "skew"]


def test_chia_doi_uses_split_layouts_for_every_scene_kind() -> None:
    tpl = load_library()["chia-doi"]
    finals = apply_template(_specs(["hook", "stat", "feature_clip", "claim", "cta"]), tpl)
    assert [f["layout"] for f in finals] == [
        "split_hook", "split_stat", "split_clip", "split_claim", "split_cta",
    ]  # fmt: skip


# ---------------------------------------------------------------------------
# Kịch bản M2 → cảnh và props
# ---------------------------------------------------------------------------


def test_build_scene_specs_classifies_scenes(tmp_path: Path, pages: Path) -> None:
    specs = build_scene_specs(_script(), _options(pages, "neon"), _settings(tmp_path, pages))
    assert [s.layout for s in specs] == ["hook", "feature_clip", "stat", "cta"]
    assert specs[0].image is not None and specs[1].clip is not None


def test_scene_without_assets_falls_back_to_text_layouts(tmp_path: Path, pages: Path) -> None:
    opts = _options(pages, "neon")
    opts["asset_paths"] = {}
    specs = build_scene_specs(_script(), opts, _settings(tmp_path, pages))
    # hook không ảnh → chữ; cảnh demo không có clip → chữ (không bịa khung clip)
    assert [s.layout for s in specs] == ["claim", "claim", "stat", "cta"]


def test_missing_narration_is_rejected(tmp_path: Path, pages: Path) -> None:
    script = _script()
    script["scenes"][0]["narration_segments"] = []
    with pytest.raises(TemplateLibraryError, match="lời đọc"):
        build_scene_specs(script, _options(pages, "neon"), _settings(tmp_path, pages))


def test_props_claim_points_follow_segments_and_stay_verbatim(tmp_path: Path, pages: Path) -> None:
    specs = build_scene_specs(_script(), _options(pages, "neon"), _settings(tmp_path, pages))
    props = build_props(specs[1], brand="PDFCraft", url="pdfcraft.app", cta_text="", hook_text="")
    assert props["title"]["text"] == "Gộp nhiều PDF"
    assert props["steps"][0]["text"] == "Chạy trên máy bạn"
    assert props["steps"][0]["at"] == "s02-u02"
    assert props["url"] == "pdfcraft.app"
    stat = build_props(specs[2], brand="PDFCraft", url="", cta_text="", hook_text="")
    assert (stat["value"]["text"], stat["label"]["text"]) == ("100+", "công cụ PDF")
    cta = build_props(
        specs[3], brand="PDFCraft", url="pdfcraft.app", cta_text="Thử ngay", hook_text=""
    )
    assert cta["button"]["text"] == "Thử ngay"


def test_long_text_is_clipped_on_word_boundary() -> None:
    spec = SceneSpec("s01", "demo", "claim", [("s01-u01", "x")], [], "x")
    spec.claims = [{"text": "từ " * 80, "segment_ids": []}]
    props = build_props(spec, brand="B", url="", cta_text="", hook_text="")
    text = props["claim"]["text"]
    assert len(text) <= 91 and text.endswith("…")


# ---------------------------------------------------------------------------
# Mốc thời gian, phụ đề, trang cảnh
# ---------------------------------------------------------------------------


def _voice(spec_segments: list[tuple[str, float, float]], total: float) -> ContinuousAudio:
    return ContinuousAudio(
        Path("x.wav"), total, "fake", {sid: (a, b) for sid, a, b in spec_segments}, {}
    )


def test_timeline_cuts_in_the_middle_of_the_gap(tmp_path: Path, pages: Path) -> None:
    specs = build_scene_specs(_script(), _options(pages, "neon"), _settings(tmp_path, pages))
    voice = _voice(
        [
            ("s01-u01", 0.0, 1.5), ("s01-u02", 1.6, 2.2),
            ("s02-u01", 2.6, 4.0), ("s02-u02", 4.1, 5.0),
            ("s03-u01", 5.4, 6.4), ("s04-u01", 6.8, 7.8),
        ],
        7.8,
    )  # fmt: skip
    timeline = plan_timeline(specs, voice)
    assert [t["start"] for t in timeline] == [0.0, 2.4, 5.2, 6.6]
    assert timeline[-1]["end"] == pytest.approx(7.8 + 0.5)
    assert timeline[1]["segments"][1] == {"id": "s02-u02", "start": 1.7, "end": 2.6}
    assert sum(t["duration_s"] for t in timeline) == pytest.approx(timeline[-1]["end"], abs=0.01)


def test_captions_chunk_long_sentences(tmp_path: Path, pages: Path) -> None:
    spec = SceneSpec(
        "s01", "demo", "claim", [("s01-u01", " ".join(f"w{i}" for i in range(15)))], [], ""
    )
    plan = {"segments": [{"id": "s01-u01", "start": 1.0, "end": 4.0}], "words": {}}
    caps = build_captions(spec, plan, max_words=7)
    assert [len(c["text"].split()) for c in caps] == [7, 7, 1]
    assert caps[0]["s"] == 1.0 and caps[-1]["e"] == pytest.approx(4.02)
    assert all(a["e"] <= b["s"] + 0.05 for a, b in zip(caps, caps[1:], strict=False))


def test_compose_scene_html_embeds_preset_data_and_swaps_video(tmp_path: Path, pages: Path) -> None:
    tpl = load_library()["chia-doi"]
    specs = build_scene_specs(_script(), _options(pages, "chia-doi"), _settings(tmp_path, pages))
    spec = specs[1]
    spec.props = build_props(spec, brand="PDFCraft", url="", cta_text="", hook_text="")
    plan = {
        "start": 2.4, "end": 5.2, "duration_s": 2.8,
        "segments": [
            {"id": "s02-u01", "start": 0.2, "end": 1.5},
            {"id": "s02-u02", "start": 1.6, "end": 2.6},
        ],
    }  # fmt: skip
    clip_info = {"base": "file:///x/frames/", "aspect": "640 / 360", "ar": 1.77778}
    page = compose_scene_html(
        spec=spec, plan=plan, final={"layout": "split_clip", "transition": "split", "rank": None},
        tpl=tpl, ratio="9:16", zoom=720 / 1080, scene_index=1, clip_info=clip_info,
    )  # fmt: skip
    assert 'class="r916 preset-chia-doi tpl-chia-doi words-on"' in page
    assert "<video" not in page and "data-clip-frames" in page
    assert "presets/chia-doi.css" in page and "zoom: 0.666667" in page
    vars_attr = re.search(r'data-vars="([^"]+)"', page)
    assert vars_attr is not None
    data = json.loads(vars_attr.group(1).replace("&quot;", '"').replace("&#x27;", "'"))
    assert data["css"]["--b2"] == "1.600s" and data["seg_at"]["s02-u02"] == 1.6
    assert data["props"]["clip"]["src"] == "file:///x/frames/0001.jpg"
    assert data["transition"] == "split"


# ---------------------------------------------------------------------------
# E2E: dựng thật 1 video cho mỗi nhóm layout (cần Chromium + ffmpeg, CI đã cài)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("template", "ratio"),
    [("dem-nguoc", "16:9"), ("chia-doi", "9:16")],
)
def test_render_end_to_end(template: str, ratio: str, tmp_path: Path, pages: Path) -> None:
    settings = _settings(tmp_path, pages)
    out = tmp_path / "out"
    video, manifest = render_template_library(
        _script(), _options(pages, template, ratio), out, settings, _FakeTts()
    )
    assert video.is_file() and video.stat().st_size > 10_000
    assert manifest["template"] == template and manifest["scene_count"] == 4
    assert manifest["clip_scenes"] == 1
    assert manifest["qa"]["passed"] is True and manifest["qa"]["product_media_present"] is True
    width, height = (1280, 720) if ratio == "16:9" else (720, 1280)
    assert (manifest["width"], manifest["height"]) == (width, height)
    # khung clip tạm đã dọn, trang từng cảnh còn lại để gỡ lỗi
    assert not (out / "clip_frames").exists()
    assert len(list((out / "stages").glob("*.html"))) == 4
    persisted = json.loads((out / "result_manifest.json").read_text(encoding="utf-8"))
    assert persisted["scenes"][1]["layout"] in {"count_clip", "split_clip"}


def test_render_video_dispatches_library_templates(tmp_path: Path, pages: Path) -> None:
    settings = _settings(tmp_path, pages)
    result = ffmpeg_mod.render_video(
        _script(), _options(pages, "neon"), tmp_path / "out", settings, _FakeTts()
    )
    assert result.manifest["template"] == "neon"
    assert result.video.is_file()


def test_unknown_template_is_a_clear_error(tmp_path: Path, pages: Path) -> None:
    with pytest.raises(TemplateLibraryError, match="không có trong thư viện"):
        render_template_library(
            _script(),
            _options(pages, "khong-co"),
            tmp_path / "out",
            _settings(tmp_path, pages),
            _FakeTts(),
        )


def test_highlight_number_does_not_split_vietnamese_words() -> None:
    assert _pick_highlight("Tạo video review từ 1 đường link trong 60 giây") == "1"
    assert _pick_highlight("Giảm 50% chỉ còn 99đ hôm nay") == "50%"
    assert _pick_highlight("Giá chỉ 99 đ một tháng") == "99 đ"
    assert _pick_highlight("Nhanh gấp 10x quy trình cũ") == "10x"
