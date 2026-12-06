"""Unit tests cho chuẩn đa ngôn ngữ (5 ngôn ngữ: vi, en, zh, hi, es) và đồng bộ TTS."""

from __future__ import annotations

import asyncio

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
    reset_render_font_language,
    set_render_font_language,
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
