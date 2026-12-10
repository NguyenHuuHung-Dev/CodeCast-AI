"""Unit tests cho chuẩn đa ngôn ngữ (5 ngôn ngữ: vi, en, zh, hi, es) và đồng bộ TTS."""

from __future__ import annotations

import asyncio
from pathlib import Path

import pytest
from PIL import Image, ImageDraw

from tests.m2.parity_cases import input_from_context, load
from worker.api.schemas import (
    BrandRibbonScriptRequest,
    ComposerScriptRequest,
    ExplainerHostScriptRequest,
    KineticScriptRequest,
    LightGrungeScriptRequest,
    ModularScriptRequest,
    MusicMvScriptRequest,
    ScriptGenerate,
    StompScriptRequest,
    SwissScriptRequest,
)
from worker.language_utils import (
    SUPPORTED_SCRIPT_LANGUAGES,
    edge_tts_voice_for_language,
    elevenlabs_language_code,
    gtts_lang_for_language,
    is_text_wrong_language,
    m2_language_mismatch_feedback,
    normalize_language,
    resolve_video_language,
    script_language_prompt_rule,
)
from worker.m1.llm import LLM, LLMSettings
from worker.m1.llm.fixture import FixtureTransport
from worker.m2.generate import generate_script
from worker.m2.prompt import build_system_prompt
from worker.render.canvas import (
    _load_font,
    _wrap_text,
    format_cta_button,
    reset_render_font_language,
    set_render_font_language,
    ui_label,
)
from worker.render.tts import align_beats_to_words, alignment_to_words


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("vi", "vi"),
        ("en", "en"),
        ("zh", "zh"),
        ("zh-CN", "zh"),
        ("hi", "hi"),
        ("hi-IN", "hi"),
        ("es", "es"),
        ("es-ES", "es"),
        ("unknown", "vi"),
        ("", "vi"),
    ],
)
def test_normalize_language(raw: str, expected: str) -> None:
    assert normalize_language(raw) == expected


def test_tts_mappings_for_all_supported_languages() -> None:
    for lang in SUPPORTED_SCRIPT_LANGUAGES:
        voice = edge_tts_voice_for_language(lang)
        assert voice.endswith("Neural")
        assert elevenlabs_language_code(lang) == lang
    assert gtts_lang_for_language("zh") == "zh-CN"
    assert gtts_lang_for_language("hi") == "hi"
    assert gtts_lang_for_language("es") == "es"
    assert gtts_lang_for_language("en") == "en"
    assert gtts_lang_for_language("vi") == "vi"


def test_resolve_video_language_priority() -> None:
    # 1. Explicit options.language wins over everything
    assert (
        resolve_video_language(
            {"language": "zh", "explainer_script": {"language": "en"}},
            {"language": "vi", "output_language": "es"},
        )
        == "zh"
    )
    # 2. Specialized template script language wins over base M2 script
    assert (
        resolve_video_language(
            {"brand_ribbon_script": {"language": "hi"}},
            {"language": "vi"},
        )
        == "hi"
    )
    # 3. M2 script output_language wins over frozen contract language="vi"
    assert (
        resolve_video_language(
            {},
            {"language": "vi", "output_language": "es"},
        )
        == "es"
    )
    # 4. Default fallback is vi
    assert resolve_video_language({}, None) == "vi"


@pytest.mark.parametrize("lang", ["en", "zh", "hi", "es"])
def test_m2_system_prompt_includes_mandatory_language_rule(lang: str) -> None:
    sample_inp = {
        "product_id": "prod-1",
        "knowledge_version": 1,
        "approved_pkb": {"data": {"facts": {"name": {"value": "Demo"}}}},
        "permitted_assets": [],
        "content_context": {"platform": "shorts"},
    }
    prompt = build_system_prompt(sample_inp, language=lang)
    assert "MANDATORY OUTPUT LANGUAGE" in prompt
    assert '"language": "vi"' in prompt
    assert script_language_prompt_rule(lang, for_m2_schema=True) in prompt


def test_api_script_request_schemas_accept_all_five_languages() -> None:
    for lang in SUPPORTED_SCRIPT_LANGUAGES:
        req = ScriptGenerate(knowledge_version=1, idempotency_key="k1", language=lang)  # type: ignore[arg-type]
        assert req.language == lang
        assert ModularScriptRequest(pkb_version=1, language=lang).language == lang  # type: ignore[arg-type]
        assert KineticScriptRequest(pkb_version=1, language=lang).language == lang  # type: ignore[arg-type]
        assert ComposerScriptRequest(pkb_version=1, language=lang).language == lang  # type: ignore[arg-type]
        assert StompScriptRequest(pkb_version=1, language=lang).language == lang  # type: ignore[arg-type]
        assert SwissScriptRequest(pkb_version=1, language=lang).language == lang  # type: ignore[arg-type]
        assert ExplainerHostScriptRequest(pkb_version=1, language=lang).language == lang  # type: ignore[arg-type]
        assert BrandRibbonScriptRequest(pkb_version=1, language=lang).language == lang  # type: ignore[arg-type]
        assert LightGrungeScriptRequest(pkb_version=1, language=lang).language == lang  # type: ignore[arg-type]
        assert MusicMvScriptRequest(pkb_version=1, language=lang).language == lang  # type: ignore[arg-type]
    assert MusicMvScriptRequest(pkb_version=1, language="bilingual").language == "bilingual"


def test_elevenlabs_alignment_handles_chinese_and_hindi() -> None:
    # Chinese (no spaces between characters)
    zh_chars = list("AI快速生成视频。")
    zh_starts = [i * 0.2 for i in range(len(zh_chars))]
    zh_ends = [(i + 1) * 0.2 for i in range(len(zh_chars))]
    zh_words = alignment_to_words(
        {
            "characters": zh_chars,
            "character_start_times_seconds": zh_starts,
            "character_end_times_seconds": zh_ends,
        }
    )
    assert [w.text for w in zh_words] == ["AI", "快", "速", "生", "成", "视", "频"]
    segs, by_id = align_beats_to_words([("s1", "AI快速"), ("s2", "生成视频")], zh_words, 1.8)
    assert len(by_id["s1"]) >= 2
    assert len(by_id["s2"]) >= 2
    assert segs["s1"][1] <= segs["s2"][1]

    # Hindi (Devanagari with combining vowel marks)
    hi_text = "यह वीडियो तेज़ है"
    hi_chars = list(hi_text)
    hi_starts = [i * 0.1 for i in range(len(hi_chars))]
    hi_ends = [(i + 1) * 0.1 for i in range(len(hi_chars))]
    hi_words = alignment_to_words(
        {
            "characters": hi_chars,
            "character_start_times_seconds": hi_starts,
            "character_end_times_seconds": hi_ends,
        }
    )
    assert len(hi_words) == 4
    hi_segs, hi_by_id = align_beats_to_words([("s1", "यह वीडियो"), ("s2", "तेज़ है")], hi_words, 2.0)
    assert len(hi_by_id["s1"]) == 2
    assert len(hi_by_id["s2"]) == 2
    assert hi_segs["s1"][1] <= hi_segs["s2"][1]


@pytest.mark.parametrize("lang", ["en", "zh", "hi", "es"])
def test_generate_script_non_vi_passes_frozen_schema_and_records_report_language(lang: str) -> None:
    inp = input_from_context(load("valid-script-p1-ac-03-vi.context.json"))
    script_out = load("valid-script-p1-ac-03-vi.json")
    script_out.pop("estimated_duration_s", None)
    usage = {"prompt_token_count": 1000, "candidates_token_count": 500, "thoughts_token_count": 0}
    transport = FixtureTransport([{"data": script_out, "usage": usage}])
    llm = LLM(transport, LLMSettings(provider="fixture"))

    res = asyncio.run(generate_script(inp, llm, repair=False, language=lang))

    assert res.status == "completed", res.errors
    assert res.data is not None
    assert "output_language" not in res.data
    assert res.stages["final"]["output_language"] == lang
    assert resolve_video_language({}, res.data, {"stages": res.stages}) == lang
    assert resolve_video_language({}, res.data, {"output_language": lang}) == lang


def test_canvas_cjk_and_hindi_font_and_wrapping() -> None:
    img = Image.new("RGBA", (640, 200), (255, 255, 255, 255))
    draw = ImageDraw.Draw(img)

    zh_tok = set_render_font_language("zh")
    try:
        zh_font = _load_font(42, bold=True)
        lines = _wrap_text(draw, "一个频道就能让团队和AI助手一起高效协作完成任务", zh_font, 300, 3)
        assert len(lines) >= 2
        assert all(line.strip() for line in lines)
    finally:
        reset_render_font_language(zh_tok)

    hi_tok = set_render_font_language("hi")
    try:
        hi_font = _load_font(42, bold=True)
        hi_lines = _wrap_text(draw, "एक ही चैनल में टीम और AI साथ काम करें", hi_font, 300, 3)
        assert len(hi_lines) >= 2
    finally:
        reset_render_font_language(hi_tok)


def test_localized_ui_labels_and_cta_button_all_5_languages() -> None:
    leaked_vi = ("Khám phá", "ĐIỂM NỔI BẬT", "TRẢI NGHIỆM", "GÓI BẮT ĐẦU", "TIN NHANH")
    keys = ("highlight", "try", "try_now", "explore", "starter", "pro", "metric", "news_badge")
    for lang in ("en", "zh", "hi", "es"):
        for key in keys:
            val = ui_label(key, lang)
            assert val.strip()
            for bad in leaked_vi:
                assert bad not in val

    assert format_cta_button("Google AI Studio", lang="hi") == "Google AI Studio जानें >"
    assert "→" not in format_cta_button("Google AI Studio", lang="hi")
    assert format_cta_button("Google AI Studio", lang="en") == "Explore Google AI Studio  →"
    assert format_cta_button("Google AI Studio", lang="vi") == "Khám phá Google AI Studio  →"


def test_graphic_cues_design_canvas_and_template_library_non_vi(tmp_path: Path) -> None:
    from worker.render.design import _fallback_headline
    from worker.render.ffmpeg import _graphic_cues
    from worker.render.layouts import SceneLayoutPlan
    from worker.render.offset_lite_canvas import build_offset_lite_layers
    from worker.render.review_pro_canvas import build_review_pro_layers
    from worker.render.social_canvas import build_social_media_layers
    from worker.render.template_library import SceneSpec, compose_scene_html, load_library

    tok = set_render_font_language("hi")
    try:
        assert _graphic_cues("feature", "AI", "Fast search engine")["badge"] == ui_label(
            "search", "hi"
        )
        assert _graphic_cues("feature", "Other", "Simple text")["badge"] == ui_label(
            "highlight", "hi"
        )

        cta_hl, cta_bdg = _fallback_headline(
            {"role": "cta", "narration_segments": []},
            "Google AI Studio",
            "",
            language="hi",
        )
        assert cta_hl == "Google AI Studio जानें"
        assert cta_bdg == ui_label("try", "hi")

        plan = SceneLayoutPlan(layout="cta-closer", surface="base")
        scene = {"role": "cta", "narration_segments": [{"segment_id": "s05-u01", "text": "जानें"}]}
        ol = build_offset_lite_layers(
            output_dir=tmp_path / "ol",
            scene_id="s05",
            width=1280,
            height=720,
            scene=scene,
            override={},
            headline="Google AI Studio और जानें",
            badge="",
            narration="आज ही शुरू करें",
            scene_index=5,
            scene_total=5,
            product_name="Google AI Studio",
            website_url="https://aistudio.google.com",
            bg_hex="0F766E",
            accent_hex="FACC15",
            card_hex="FFFFFF",
            media_size=None,
            is_video_media=False,
            layout_plan=plan,
        )
        assert ol.cta_btn_path is not None and ol.cta_btn_path.is_file()
        rp = build_review_pro_layers(
            output_dir=tmp_path / "rp",
            scene_id="s05",
            width=1280,
            height=720,
            scene=scene,
            override={},
            headline="Google AI Studio और जानें",
            badge="",
            narration="आज ही शुरू करें",
            scene_index=5,
            scene_total=5,
            product_name="Google AI Studio",
            website_url="https://aistudio.google.com",
            bg_hex="07110D",
            accent_hex="8EE8BC",
            card_hex="15231D",
            media_size=None,
            is_video_media=False,
            layout_plan=plan,
        )
        assert rp.cta_btn_path is not None and rp.cta_btn_path.is_file()
        sm = build_social_media_layers(
            output_dir=tmp_path / "sm",
            scene_id="s05",
            width=1280,
            height=720,
            scene=scene,
            override={},
            headline="Google AI Studio और जानें",
            badge="",
            narration="आज ही शुरू करें",
            scene_index=5,
            scene_total=5,
            product_name="Google AI Studio",
            website_url="https://aistudio.google.com",
            bg_hex="FFFFFF",
            accent_hex="E1306C",
            card_hex="FFFFFF",
            media_size=None,
            is_video_media=False,
            layout_plan=plan,
        )
        assert sm.cta_btn_path is not None and sm.cta_btn_path.is_file()
    finally:
        reset_render_font_language(tok)

    lib = load_library()
    spec = SceneSpec(
        scene_id="s01",
        role="hook",
        layout="hook",
        narration=[("s01-u01", "नमस्ते")],
        claims=[],
        subtitle="नमस्ते",
        props={"title": {"text": "Google AI Studio"}},
    )
    html_out = compose_scene_html(
        spec=spec,
        plan={"duration_s": 4.0, "segments": [{"id": "s01-u01", "start": 0.2}]},
        final={"layout": "hook", "transition": "none", "rank": None},
        tpl=lib["ban-tin"],
        ratio="16:9",
        zoom=1.0,
        scene_index=0,
        clip_info=None,
        lang="hi",
    )
    assert '<html lang="hi">' in html_out
    assert "ब्रेकिंग" in html_out
    assert "TIN NHANH" not in html_out


def test_wrong_language_detector_and_m2_auto_repair_feedback() -> None:
    leaked_en = (
        "Comprehensive model breadth (text, image, video, embeddings) within a single platform"
    )
    assert is_text_wrong_language(leaked_en, "hi") is True
    assert is_text_wrong_language(leaked_en, "zh") is True
    assert is_text_wrong_language(leaked_en, "vi") is True
    assert is_text_wrong_language(leaked_en, "es") is True
    assert is_text_wrong_language(leaked_en, "en") is False

    # Tên thương hiệu ngắn không bị báo nhầm
    assert is_text_wrong_language("Google AI Studio", "hi") is False
    assert is_text_wrong_language("Gemini 4 Pro", "zh") is False
    assert is_text_wrong_language("और वीडियो जनरेशन का परीक्षण कर सकते हैं", "hi") is False
    assert is_text_wrong_language("Google AI Studio में एक साथ टेक्स्ट और वीडियो बनाएं", "hi") is False
    assert is_text_wrong_language("Tiếng Việt bị lọt sang tiếng Anh", "en") is True

    script_with_leak = {
        "concept": {"title": "Google AI Studio डेमो"},
        "hook": {"text": "Google AI Studio में तेज़ी से प्रोटोटाइप बनाएं।"},
        "cta": {"text": "आज ही शुरू करें।"},
        "scenes": [
            {
                "scene_id": "s02",
                "role": "demo",
                "subtitle_text": "आप टेक्स्ट, इमेज और वीडियो जनरेशन का परीक्षण कर सकते हैं।",
                "narration_segments": [
                    {
                        "segment_id": "s02-u01",
                        "text": "आप टेक्स्ट, इमेज और वीडियो जनरेशन का परीक्षण कर सकते हैं।",
                    }
                ],
                "claims": [
                    {
                        "text": leaked_en,
                        "segment_ids": ["s02-u01"],
                    }
                ],
            }
        ],
    }
    fb = m2_language_mismatch_feedback(script_with_leak, "hi")
    assert len(fb) == 1
    assert fb[0]["path"] == "scenes[0].claims[0].text"
    assert fb[0]["scene_id"] == "s02"


def test_template_library_design_canvas_and_layouts_guard_leaked_claim_language() -> None:
    from worker.render.canvas import _extract_highlights
    from worker.render.design import _fallback_headline
    from worker.render.layouts import extract_compare_pair
    from worker.render.template_library import SceneSpec, build_props

    leaked_en = (
        "Comprehensive model breadth (text, image, video, embeddings) within a single platform"
    )
    hi_line = "आप एक ही जगह टेक्स्ट, इमेज और वीडियो जनरेशन का परीक्षण कर सकते हैं।"
    spec = SceneSpec(
        scene_id="s02",
        role="demo",
        layout="feature_clip",
        narration=[("s02-u01", hi_line)],
        claims=[{"text": leaked_en, "segment_ids": ["s02-u01"]}],
        subtitle=hi_line,
    )
    props = build_props(
        spec,
        brand="Google AI Studio",
        url="aistudio.google.com",
        cta_text="आज ही आज़माएं",
        hook_text="Google AI Studio जानें",
        target_lang="hi",
    )
    assert "Comprehensive model breadth" not in props["title"]["text"]
    assert "टेक्स्ट" in props["title"]["text"]

    scene_dict = {
        "role": "demo",
        "claims": [{"text": leaked_en}],
        "narration_segments": [{"segment_id": "s02-u01", "text": hi_line}],
    }
    hl, _ = _fallback_headline(scene_dict, "Google AI Studio", "", language="hi")
    assert "Comprehensive" not in hl
    assert "टेक्स्ट" in hl

    tok = set_render_font_language("hi")
    try:
        pts = _extract_highlights(scene_dict, {}, hi_line, hl)
        assert all("Comprehensive" not in p for p in pts)
        left, right = extract_compare_pair(
            role="problem",
            topic="feature",
            headline=hl,
            highlights=pts,
            narration=hi_line,
        )
        assert left[0] == ui_label("before", "hi")
        assert right[0] == ui_label("with_product", "hi")
        assert "TRƯỚC ĐÂY" not in left[0]
        assert "Tối ưu trải nghiệm" not in right[1]
    finally:
        reset_render_font_language(tok)
