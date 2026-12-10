import asyncio
import json
from pathlib import Path

import pytest

from tests.runner.fakes import crawl_ok
from worker.m1.crawl.errors import CrawlErrorCode
from worker.m1.extract import service as extract_service
from worker.m1.extract.service import ExtractError, ExtractErrorCode, ExtractResult
from worker.produce.pipeline import ProduceResult
from worker.runner import steps
from worker.runner.steps import GeminiExtractStep, StepError


def call(crawl=None):  # type: ignore[no-untyped-def]
    return asyncio.run(GeminiExtractStep()(crawl or crawl_ok(), Path("/tmp/x")))


def test_success_maps_result(monkeypatch: pytest.MonkeyPatch) -> None:
    async def fake_extract(crawl, store, llm):  # type: ignore[no-untyped-def]
        return ExtractResult(
            data={"identity": {}},
            sources=[{"source_id": "src_01"}],
            cost_breakdown={"items": []},
            warnings=["w"],
        )

    seen_roles: list[object] = []

    def fake_make_llm(*, role=None):  # type: ignore[no-untyped-def]
        seen_roles.append(role)
        return object()

    monkeypatch.setattr(steps, "make_llm", fake_make_llm)
    monkeypatch.setattr(steps, "extract_product", fake_extract)
    out = call()
    assert seen_roles == ["extract"]
    assert out.data == {"identity": {}} and out.sources == [{"source_id": "src_01"}]
    assert out.cost_breakdown == {"items": []} and out.warnings == ["w"]


def test_extract_error_keeps_retryable_and_cost(monkeypatch: pytest.MonkeyPatch) -> None:
    async def boom(crawl, store, llm):  # type: ignore[no-untyped-def]
        raise ExtractError(ExtractErrorCode.NO_PAGES, "không có trang", retryable=True)

    monkeypatch.setattr(steps, "make_llm", lambda **_: object())
    monkeypatch.setattr(steps, "extract_product", boom)
    with pytest.raises(StepError) as e:
        call()
    assert e.value.retryable is True and "extract_no_pages" in e.value.message
    assert "items" in e.value.cost_breakdown


def test_bad_llm_config_is_not_retryable(monkeypatch: pytest.MonkeyPatch) -> None:
    def bad(**_):  # type: ignore[no-untyped-def]
        raise ValueError("LLM_PROVIDER=fixture cần LLM_FIXTURE_PATH")

    monkeypatch.setattr(steps, "make_llm", bad)
    with pytest.raises(StepError) as e:
        call()
    assert e.value.retryable is False and "LLM_FIXTURE_PATH" in e.value.message


def test_module_is_the_one_runner_imports() -> None:
    assert steps.extract_product is extract_service.extract_product


# --- ProduceVideoStep ------------------------------------------------------------------------


def _video_request(tmp_path: Path) -> steps.VideoRequest:
    return steps.VideoRequest(
        script={"scenes": []},
        m2_input={"schema_version": "x"},
        assets_path=tmp_path / "assets.json",
        out_dir=tmp_path / "out",
        mode="final",
        ratios=("16:9",),
    )


def _report(status: str = "completed", **over):  # type: ignore[no-untyped-def]
    rep = {
        "status": status,
        "mode": "final",
        "ratios": ["16:9"],
        "target_s": {"min": 40, "max": 45},
        "actual_s": 42.0,
        "outputs": [
            {
                "ratio": "16:9",
                "ok": True,
                "mp4": "a.mp4",
                "duration_s": 42.0,
                "size": [1920, 1080],
                "duration_check": "ok",
                "render_wall_s": 99.0,  # không đưa vào manifest
            }
        ],
        "warnings": ["w1"],
        "timings_s": {"total_s": 100.0},
        "error": None,
    }
    rep.update(over)
    return rep


def test_produce_video_step_writes_inputs_and_returns_manifest(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    seen: dict[str, object] = {}

    def fake_produce(script, input_, assets, out, **kw):  # type: ignore[no-untyped-def]
        seen.update(script=script, input=input_, assets=assets, out=out, kw=kw)
        return ProduceResult(_report(), out / "render_report.json")

    monkeypatch.setattr(steps, "produce", fake_produce)
    req = _video_request(tmp_path)
    outcome = asyncio.run(steps.ProduceVideoStep()(req))

    assert (tmp_path / "out" / "inputs" / "script.json").read_text(encoding="utf-8") == (
        '{"scenes": []}'
    )
    assert seen["assets"] == req.assets_path and seen["out"] == req.out_dir
    assert seen["kw"] == {"mode": "final", "ratios": ("16:9",), "cfg": None}
    m = outcome.manifest
    assert m["status"] == "completed" and m["actual_s"] == 42.0
    assert m["outputs"] == [
        {
            "ratio": "16:9",
            "ok": True,
            "mp4": "a.mp4",
            "duration_s": 42.0,
            "size": [1920, 1080],
            "duration_check": "ok",
            "error": None,
        }
    ]
    assert m["report_path"].endswith("render_report.json") and outcome.warnings == ["w1"]


def test_out_of_range_video_is_still_an_outcome(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(
        steps, "produce", lambda *a, **k: ProduceResult(_report("out_of_range"), Path("r"))
    )
    outcome = asyncio.run(steps.ProduceVideoStep()(_video_request(tmp_path)))
    assert outcome.manifest["status"] == "out_of_range"


def test_failed_produce_raises_step_error_with_code_and_report_path(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    rep = _report("failed", error={"code": "unsupported_scene", "message": "cảnh s05"})
    monkeypatch.setattr(
        steps, "produce", lambda *a, **k: ProduceResult(rep, Path("out/render_report.json"))
    )
    with pytest.raises(StepError) as e:
        asyncio.run(steps.ProduceVideoStep()(_video_request(tmp_path)))
    assert e.value.retryable is False
    assert (
        "unsupported_scene: cảnh s05" in e.value.message and "render_report.json" in e.value.message
    )


# --- Crawl4AICrawlStep (authenticated capture) ------------------------------------------------


def test_authenticated_capture_bypasses_robots_and_saves_page(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    auth_dir = tmp_path / "auth"
    media_dir = auth_dir / "captured-media"
    media_dir.mkdir(parents=True)
    storage_state = auth_dir / "storage_state.json"
    storage_state.write_text('{"cookies": []}', encoding="utf-8")
    (auth_dir / "authenticated-page.txt").write_text(
        "Google AI Studio Build your ideas with Gemini.", encoding="utf-8"
    )
    (media_dir / "metadata.json").write_text(
        json.dumps({"final_url": "https://aistudio.google.com/apps?source=showcase"}),
        encoding="utf-8",
    )

    async def fail_if_called(*_a, **_kw):  # type: ignore[no-untyped-def]
        raise AssertionError("crawl_product must not run for authenticated-page.txt")

    monkeypatch.setattr(steps, "crawl_product", fail_if_called)

    out_dir = tmp_path / "pages_out"
    result = asyncio.run(
        steps.Crawl4AICrawlStep()(
            "https://aistudio.google.com/apps", out_dir, storage_state=storage_state
        )
    )
    assert result.status == "completed"
    assert result.root_url == "https://aistudio.google.com/apps"
    assert result.pages_found == 1 and result.pages_used == 1
    page = result.pages[0]
    assert page.robots_rule == "authenticated_session"
    assert page.final_url == "https://aistudio.google.com/apps"
    assert page.fit_path == "pages/src_01-other-apps.md"
    assert (out_dir / "pages" / "src_01-other-apps.md").is_file()
    assert (out_dir / "pages" / "src_01-other-apps.raw.md").is_file()


def test_authenticated_capture_rejects_ssrf_and_empty_text(tmp_path: Path) -> None:
    auth_dir = tmp_path / "auth"
    auth_dir.mkdir(parents=True)
    storage_state = auth_dir / "storage_state.json"
    storage_state.write_text('{"cookies": []}', encoding="utf-8")
    captured = auth_dir / "authenticated-page.txt"
    captured.write_text("   \n  ", encoding="utf-8")

    empty_res = asyncio.run(
        steps.Crawl4AICrawlStep()(
            "https://aistudio.google.com/apps", tmp_path / "out1", storage_state=storage_state
        )
    )
    assert empty_res.status == "failed"
    assert empty_res.error_code == CrawlErrorCode.NO_CONTENT

    captured.write_text("ok content", encoding="utf-8")
    ssrf_res = asyncio.run(
        steps.Crawl4AICrawlStep()(
            "http://127.0.0.1/apps", tmp_path / "out2", storage_state=storage_state
        )
    )
    assert ssrf_res.status == "failed"
    assert ssrf_res.error_code == CrawlErrorCode.INVALID_URL
