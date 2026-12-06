"""Quy chuẩn đa ngôn ngữ thống nhất cho sinh kịch bản (M2 + Motion templates) và TTS video."""

from __future__ import annotations

from typing import Any, Literal

ScriptLanguage = Literal["vi", "en", "zh", "hi", "es"]
SUPPORTED_SCRIPT_LANGUAGES: tuple[str, ...] = ("vi", "en", "zh", "hi", "es")

_DISPLAY_NAMES: dict[str, str] = {
    "vi": "Vietnamese (Tiếng Việt)",
    "en": "English",
    "zh": "Simplified Chinese (简体中文)",
    "hi": "Hindi (हिन्दी)",
    "es": "Spanish (Español)",
}

_EDGE_VOICES: dict[str, str] = {
    "vi": "vi-VN-HoaiMyNeural",
    "en": "en-US-JennyNeural",
    "zh": "zh-CN-XiaoxiaoNeural",
    "hi": "hi-IN-SwaraNeural",
    "es": "es-ES-ElviraNeural",
}

_GTTS_LANGS: dict[str, str] = {
    "vi": "vi",
    "en": "en",
    "zh": "zh-CN",
    "hi": "hi",
    "es": "es",
}


def normalize_language(raw: Any, *, default: str = "vi") -> str:
    val = str(raw or "").strip().lower()
    if val in _DISPLAY_NAMES:
        return val
    if val.startswith("zh"):
        return "zh"
    if val.startswith("en"):
        return "en"
    if val.startswith("hi"):
        return "hi"
    if val.startswith("es"):
        return "es"
    if val.startswith("vi"):
        return "vi"
    return default if default in _DISPLAY_NAMES else "vi"


def language_display_name(lang: str) -> str:
    return _DISPLAY_NAMES.get(normalize_language(lang), _DISPLAY_NAMES["vi"])


def edge_tts_voice_for_language(lang: str) -> str:
    return _EDGE_VOICES.get(normalize_language(lang), _EDGE_VOICES["vi"])


def gtts_lang_for_language(lang: str) -> str:
    return _GTTS_LANGS.get(normalize_language(lang), "vi")


def elevenlabs_language_code(lang: str) -> str:
    return normalize_language(lang)


def script_language_prompt_rule(lang: str, *, for_m2_schema: bool = False) -> str:
    norm = normalize_language(lang)
    if norm == "vi":
        return (
            "Write all spoken narration, headlines, on-screen text, badges, hooks, and CTAs "
            "in natural, concise Vietnamese (Tiếng Việt có dấu chuẩn)."
        )
    name = _DISPLAY_NAMES[norm]
    schema_note = (
        ' Keep the JSON schema field `"language": "vi"` unchanged for contract compatibility, '
        "but write EVERY human-readable text field "
        "(`title`, `hook.text`, `cta.text`, `narration_segments[].text`, `on_screen_text`, "
        "`visual_plan.headline`, `visual_plan.badge`, `claims`) strictly in "
        f"{name}."
        if for_m2_schema
        else (
            " Write EVERY human-readable text field "
            "(narration, headlines, subtitles, labels, hooks, CTAs) "
            f"strictly in natural, idiomatic {name}."
        )
    )
    return (
        f"MANDATORY OUTPUT LANGUAGE: {name}.{schema_note} "
        f"Translate facts from the product knowledge base naturally into {name} "
        "while preserving exact brand names, product names, URLs, and verified numbers."
    )


def resolve_video_language(
    options: dict[str, Any],
    script_content: dict[str, Any] | None,
    script_report: dict[str, Any] | None = None,
) -> str:
    """Suy ra ngôn ngữ đầu ra video từ options, specialized script payload hoặc script report/M2."""
    if options.get("language"):
        return normalize_language(options.get("language"))
    for key in (
        "explainer_script",
        "brand_ribbon_script",
        "light_grunge_script",
        "composer_script",
        "kinetic_script",
        "modular_script",
        "stomp_script",
        "swiss_script",
        "music_mv_script",
    ):
        payload = options.get(key)
        if isinstance(payload, dict) and payload.get("language"):
            raw_lang = str(payload.get("language") or "").strip().lower()
            if raw_lang != "bilingual":
                return normalize_language(raw_lang)
    if isinstance(script_report, dict):
        if script_report.get("output_language"):
            return normalize_language(script_report.get("output_language"))
        stages = script_report.get("stages")
        if isinstance(stages, dict):
            final = stages.get("final")
            if isinstance(final, dict) and final.get("output_language"):
                return normalize_language(final.get("output_language"))
    if isinstance(script_content, dict):
        if script_content.get("output_language"):
            return normalize_language(script_content.get("output_language"))
        if script_content.get("language"):
            return normalize_language(script_content.get("language"))
    return "vi"
