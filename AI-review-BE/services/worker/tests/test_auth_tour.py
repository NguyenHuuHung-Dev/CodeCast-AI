from __future__ import annotations

import asyncio
import io
import json
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from tests.api.fakes import OWNER_JWT, PRODUCT_ID, FakeDb
from worker.api import routes
from worker.api.deps import get_db, get_settings
from worker.auth import tour as tour_mod
from worker.auth.playbooks import (
    PLAYBOOKS,
    build_tour_system_prompt,
    detect_playbook_from_dom,
)
from worker.auth.tour import (
    INTERACTIVE_CURSOR_JS,
    CdpScreencastRecorder,
    TourPlan,
    TourStep,
    build_concat_manifest,
    build_fallback_tour,
    is_prompt_submit_control,
    is_safe_element,
    plan_ai_tour,
    run_ai_tour,
)
from worker.main import app
from worker.runner.steps import HomepageCaptureStep
from worker.settings import Settings

OWNER_HEADERS = {"Authorization": f"Bearer {OWNER_JWT}"}
PRODUCT = {"id": PRODUCT_ID, "website_url": "https://aistudio.google.com", "status": "draft"}


def test_is_safe_element_chan_hanh_dong_nguy_hiem() -> None:
    unsafe = [
        ("Sign out", "button", ""),
        ("Logout", "a", "/logout"),
        ("Delete project", "button", ""),
        ("Billing & Payments", "a", "/billing"),
        ("Create API key", "button", ""),
        ("Copy key", "button", ""),
        ("Send payment", "button", ""),
        ("Send email invite", "button", ""),
        ("Submit order", "button", ""),
        ("Đăng xuất tài khoản", "button", ""),
        ("Xóa ngay", "button", ""),
        ("Thanh toán gói Pro", "a", ""),
    ]
    for text, selector, href in unsafe:
        assert is_safe_element(text, selector, href) is False, f"Phải chặn: {text}"
        assert is_prompt_submit_control(text, selector) is False

    safe = [
        ("Gemini 3.8 Flash", 'button[aria-label="Model selector"]', ""),
        ("System Instructions", 'button:has-text("System Instructions")', ""),
        ("Stream", 'role=tab[name="Stream"]', "/app/prompts/new_chat"),
        ("Temperature", 'button[aria-label="Temperature"]', ""),
        ("Build", 'a[href="/apps"]', "/apps"),
        ("Run", 'button[aria-label="Run"]', ""),
        ("Send prompt", 'button[aria-label="Send"]', ""),
    ]
    for text, selector, href in safe:
        assert is_safe_element(text, selector, href) is True, f"Phải cho phép: {text}"
    assert is_prompt_submit_control("Run", 'button[aria-label="Run"]') is True
    assert is_prompt_submit_control("Gửi", 'button[aria-label="Send"]') is True


@dataclass
class _FakeLLMResult:
    data: dict[str, Any]


class _FakeTourLLM:
    def __init__(self, payload: dict[str, Any] | None = None, *, fail: bool = False) -> None:
        self._payload = payload or {}
        self._fail = fail

    async def generate_json(self, **_kwargs: Any) -> _FakeLLMResult:
        if self._fail:
            raise RuntimeError("LLM tạm gián đoạn")
        return _FakeLLMResult(data=self._payload)


def _sample_snap() -> dict[str, Any]:
    return {
        "title": "Google AI Studio",
        "url": "https://aistudio.google.com/prompts/new_chat",
        "headings": ["Create new prompt"],
        "elements": [
            {
                "tag": "a",
                "text": "Chat",
                "selector": 'a[aria-label="Chat"]',
                "href": "/prompts/new_chat",
                "region": "left_sidebar",
                "box": [16, 120, 140, 36],
            },
            {
                "tag": "button",
                "text": "Gemini 3.8 Flash",
                "selector": 'button[aria-label="Model selector"]',
                "region": "right_panel",
                "box": [1020, 110, 220, 40],
            },
            {
                "tag": "button",
                "text": "System Instructions",
                "selector": 'button[aria-label="System Instructions"]',
                "region": "main",
                "box": [420, 90, 210, 38],
            },
            {
                "tag": "textarea",
                "text": "Start typing a prompt",
                "selector": '[data-cc-el="e3"]',
                "is_input": True,
                "region": "main",
                "box": [320, 560, 540, 80],
            },
        ],
        "scroll_panels": [
            {
                "selector": '[data-cc-scroll="p0"]',
                "region": "right_panel",
                "scrollHeight": 1400,
                "clientHeight": 620,
                "box": [960, 80, 310, 620],
            }
        ],
    }


def test_detect_playbook_from_dom_4_nhom_san_pham() -> None:
    assert detect_playbook_from_dom(_sample_snap()) == "ai-workspace"

    dashboard_snap = {
        "title": "Acme Analytics Dashboard",
        "url": "https://app.acme.io/dashboard",
        "headings": ["Revenue Overview", "Customer Pipeline"],
        "elements": [
            {"tag": "a", "text": "Overview", "region": "left_sidebar"},
            {"tag": "a", "text": "Analytics", "region": "left_sidebar"},
            {"tag": "a", "text": "Customers", "region": "left_sidebar"},
            {"tag": "button", "text": "Last 30 days", "region": "top_bar"},
            {"tag": "button", "text": "Filter", "region": "top_bar"},
        ],
        "scroll_panels": [{"selector": '[data-cc-scroll="p0"]', "region": "main"}],
    }
    assert detect_playbook_from_dom(dashboard_snap) == "saas-dashboard"

    editor_snap = {
        "title": "Design Studio Editor",
        "url": "https://studio.example.com/design",
        "headings": ["Canvas Artboard"],
        "elements": [
            {"tag": "button", "text": "Templates", "region": "left_sidebar"},
            {"tag": "button", "text": "Layers", "region": "left_sidebar"},
            {"tag": "button", "text": "Effects", "region": "right_panel"},
            {"tag": "button", "text": "Palette", "region": "right_panel"},
        ],
        "scroll_panels": [{"selector": '[data-cc-scroll="p0"]', "region": "right_panel"}],
    }
    assert detect_playbook_from_dom(editor_snap) == "creative-editor"

    landing_snap = {
        "title": "CodeCast AI — Product Video Generator",
        "url": "https://codecast.example.com",
        "headings": ["Turn websites into launch videos", "Pricing plans"],
        "elements": [
            {"tag": "a", "text": "Features", "region": "top_bar", "href": "/features"},
            {"tag": "a", "text": "Pricing", "region": "top_bar", "href": "/pricing"},
            {"tag": "button", "text": "Get started", "region": "main"},
        ],
        "scroll_panels": [],
    }
    assert detect_playbook_from_dom(landing_snap) == "landing-product"


def test_build_tour_system_prompt_du_4_bo_mau() -> None:
    for pb_id, pb in PLAYBOOKS.items():
        prompt = build_tour_system_prompt(pb, auto_detected=True)
        assert pb.zone_strategy in prompt
        assert "Hard safety & selector rules" in prompt
        assert f"Few-shot output pattern for {pb_id}" in prompt
        assert '"playbook_used"' in prompt


def test_build_fallback_tour_theo_tung_playbook() -> None:
    ai_plan = build_fallback_tour(_sample_snap(), max_steps=8, playbook="ai-workspace")
    assert ai_plan.playbook == "ai-workspace"
    assert any(s.op == "type" for s in ai_plan.steps)
    type_idx = next(i for i, s in enumerate(ai_plan.steps) if s.op == "type")
    assert ai_plan.steps[type_idx + 1].op == "press"
    assert ai_plan.steps[type_idx + 1].key == "Enter"
    assert any(s.selector == 'a[aria-label="Chat"]' for s in ai_plan.steps)

    snap_with_run = _sample_snap()
    snap_with_run["elements"].append(
        {
            "tag": "button",
            "text": "Run",
            "selector": 'button[aria-label="Run"]',
            "region": "main",
            "box": [880, 580, 96, 40],
        }
    )
    run_plan = build_fallback_tour(snap_with_run, max_steps=8, playbook="ai-workspace")
    run_type_idx = next(i for i, s in enumerate(run_plan.steps) if s.op == "type")
    assert run_plan.steps[run_type_idx + 1].op == "click"
    assert run_plan.steps[run_type_idx + 1].selector == 'button[aria-label="Run"]'

    landing_snap = {
        "title": "Product Showcase",
        "url": "https://product.example.com",
        "headings": ["Features", "Pricing"],
        "elements": [
            {
                "tag": "button",
                "text": "Interactive Demo",
                "selector": '[data-cc-el="e0"]',
                "region": "main",
            },
            {
                "tag": "a",
                "text": "Pricing",
                "selector": '[data-cc-el="e1"]',
                "href": "/pricing",
                "region": "top_bar",
            },
        ],
        "scroll_panels": [],
    }
    lp_plan = build_fallback_tour(landing_snap, max_steps=6, playbook="landing-product")
    assert lp_plan.playbook == "landing-product"
    assert sum(1 for s in lp_plan.steps if s.op == "scroll" and s.dy >= 500) >= 2
    assert lp_plan.steps[-1].selector == '[data-cc-el="e1"]'


def test_cursor_js_tuong_thich_trusted_types() -> None:
    assert "innerHTML" not in INTERACTIVE_CURSOR_JS
    assert "createElementNS" in INTERACTIVE_CURSOR_JS
    assert "__ccMoveCursor" in INTERACTIVE_CURSOR_JS
    assert "__ccClickRipple" in INTERACTIVE_CURSOR_JS


def test_plan_ai_tour_gemini_vision(monkeypatch: Any) -> None:
    snap = {
        "title": "Google AI Studio",
        "url": "https://aistudio.google.com/prompts/new_chat",
        "headings": ["Build with Gemini 4 Hydrogen"],
        "elements": [
            {
                "id": "e0",
                "tag": "button",
                "text": "Gemini 4 Hydrogen",
                "selector": '[data-cc-el="e0"]',
                "fallback_selector": 'button[aria-label="Model selector"]',
                "region": "right_panel",
                "center": [1120, 120],
            },
            {
                "id": "e1",
                "tag": "button",
                "text": "System instructions",
                "selector": '[data-cc-el="e1"]',
                "fallback_selector": 'button:has-text("System instructions")',
                "region": "right_panel",
                "center": [1120, 210],
            },
            {
                "id": "e2",
                "tag": "button",
                "text": "Delete prompt",
                "selector": '[data-cc-el="e2"]',
                "fallback_selector": 'button:has-text("Delete prompt")',
                "region": "top_bar",
                "center": [820, 40],
            },
            {
                "id": "e3",
                "tag": "textarea",
                "text": "Start typing a prompt",
                "selector": '[data-cc-el="e3"]',
                "fallback_selector": "textarea",
                "is_input": True,
                "region": "main",
                "center": [540, 620],
            },
            {
                "id": "e4",
                "tag": "a",
                "text": "Gallery",
                "selector": '[data-cc-el="e4"]',
                "fallback_selector": 'a[href="/apps"]',
                "href": "/apps",
                "region": "left_sidebar",
                "center": [90, 260],
            },
        ],
        "scroll_panels": [],
    }
    captured_args: dict[str, Any] = {}

    class _FakeAioModels:
        async def generate_content(self, **kwargs: Any) -> Any:
            captured_args.update(kwargs)
            return type(
                "_Resp",
                (),
                {
                    "text": json.dumps(
                        {
                            "playbook_used": "ai-workspace",
                            "summary": "Mở panel phải, nhập chat và mở Gallery",
                            "steps": [
                                {
                                    "op": "click",
                                    "selector": '[data-cc-el="e0"]',
                                    "label": "Mở danh sách Model",
                                    "capture": True,
                                },
                                {
                                    "op": "click",
                                    "selector": '[data-cc-el="e2"]',
                                    "label": "Xóa",
                                    "capture": True,
                                },
                                {
                                    "op": "type",
                                    "selector": '[data-cc-el="e3"]',
                                    "text": "sk-secret1234567890",
                                    "label": "Nhập key bí mật",
                                },
                                {
                                    "op": "type",
                                    "selector": '[data-cc-el="e3"]',
                                    "text": "Design an interactive metrics page",
                                    "label": "Nhập thử thanh chat",
                                    "capture": True,
                                },
                                {
                                    "op": "click",
                                    "selector": '[data-cc-el="e4"]',
                                    "label": "Mở Gallery",
                                    "capture": True,
                                },
                            ],
                        }
                    )
                },
            )()

    class _FakeGenaiClient:
        def __init__(self, api_key: str) -> None:
            captured_args["api_key"] = api_key
            self.aio = type("_Aio", (), {"models": _FakeAioModels()})()

    monkeypatch.setattr(tour_mod.genai, "Client", _FakeGenaiClient)
    plan = asyncio.run(
        plan_ai_tour(
            snap,
            screenshot_bytes=b"\xff\xd8\xff\xd9",
            focus="Both sidebars and chat prompt",
            max_steps=8,
            gemini_api_key="test-gemini-key",
            tour_model="gemini-4-hydrogen",
        )
    )
    assert captured_args["api_key"] == "test-gemini-key"
    assert captured_args["model"] == "gemini-4-hydrogen"
    assert plan.planner_mode == "gemini_vision"
    assert plan.playbook == "ai-workspace"
    assert [(s.op, s.selector) for s in plan.steps] == [
        ("click", '[data-cc-el="e0"]'),
        ("type", '[data-cc-el="e3"]'),
        ("click", '[data-cc-el="e4"]'),
    ]
    assert plan.steps[1].text == "Design an interactive metrics page"

    explicit_plan = asyncio.run(
        plan_ai_tour(
            snap,
            screenshot_bytes=b"\xff\xd8\xff\xd9",
            playbook="saas-dashboard",
            max_steps=8,
            gemini_api_key="test-gemini-key",
            tour_model="gemini-4-hydrogen",
        )
    )
    assert explicit_plan.playbook == "saas-dashboard"


def test_plan_ai_tour_loc_bo_buoc_nguy_hiem_va_fallback() -> None:
    fake_llm = _FakeTourLLM(
        {
            "summary": "Khám phá model và tham số",
            "steps": [
                {
                    "op": "click",
                    "selector": 'button[aria-label="Model selector"]',
                    "label": "Mở danh sách Model",
                    "capture": True,
                },
                {
                    "op": "click",
                    "selector": 'button:has-text("Delete project")',
                    "label": "Delete project",
                    "capture": True,
                },
                {
                    "op": "scroll_panel",
                    "selector": '[data-cc-scroll="p0"]',
                    "dy": 420,
                    "label": "Cuộn bảng thông số",
                },
            ],
        }
    )
    plan = asyncio.run(plan_ai_tour(_sample_snap(), focus="model", max_steps=6, llm=fake_llm))
    assert plan.summary == "Khám phá model và tham số"
    assert len(plan.steps) == 2
    assert all("Delete" not in s.label for s in plan.steps)

    fallback = asyncio.run(plan_ai_tour(_sample_snap(), max_steps=6, llm=_FakeTourLLM(fail=True)))
    assert len(fallback.steps) >= 4
    assert any(s.op == "scroll_panel" for s in fallback.steps)
    assert any(s.op == "type" and s.selector == '[data-cc-el="e3"]' for s in fallback.steps)
    assert fallback.steps[-1].selector == 'a[aria-label="Chat"]'


def test_build_concat_manifest_giu_toc_do_thuc_1_1(tmp_path: Path) -> None:
    f1 = tmp_path / "f1.jpg"
    f2 = tmp_path / "f2.jpg"
    f1.write_bytes(b"a")
    f2.write_bytes(b"b")
    manifest, dur = build_concat_manifest([(f1, 10.00), (f2, 10.02)], stop_ts=10.04)
    assert "duration 0.0200" in manifest
    assert dur == 0.04


def test_cdp_screencast_encode_frames_ra_mp4_1280x720(tmp_path: Path) -> None:
    frames_dir = tmp_path / "frames"
    frames_dir.mkdir(parents=True, exist_ok=True)
    frames: list[tuple[Path, float]] = []
    colors = [(30, 64, 175), (15, 118, 110), (180, 83, 9)]
    for i, color in enumerate(colors):
        frame_path = frames_dir / f"f_{i + 1:06d}.jpg"
        img = Image.new("RGB", (640, 360), color=color)
        draw = ImageDraw.Draw(img)
        draw.rectangle([40 + i * 60, 40, 220 + i * 60, 180], fill=(255, 255, 255))
        img.save(frame_path, format="JPEG", quality=88)
        frames.append((frame_path, 100.0 + i * 0.5))

    manifest, dur = build_concat_manifest(frames, stop_ts=101.6)
    assert "duration 0.5000" in manifest
    assert dur > 1.0

    out_mp4 = tmp_path / "raw-walkthrough.mp4"
    res = CdpScreencastRecorder.encode_frames(frames, out_mp4, stop_ts=101.6)
    assert res.path == out_mp4
    assert out_mp4.is_file()
    assert res.duration_s > 1.0

    probe = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=codec_name,width,height:format=duration",
            "-of",
            "json",
            str(out_mp4),
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    info = json.loads(probe.stdout)
    stream = info["streams"][0]
    assert stream["codec_name"] == "h264"
    assert int(stream["width"]) == 1280
    assert int(stream["height"]) == 720
    assert float(info["format"]["duration"]) > 1.0


def test_homepage_capture_step_dung_raw_walkthrough_khong_mo_headless(tmp_path: Path) -> None:
    auth_dir = tmp_path / "auth" / PRODUCT_ID
    captured_dir = auth_dir / "captured-media"
    captured_dir.mkdir(parents=True, exist_ok=True)
    storage_state = auth_dir / "storage_state.json"
    storage_state.write_text('{"cookies": [], "origins": []}', encoding="utf-8")

    # Tạo ảnh PNG có tương phản rõ để vượt kiểm tra variance >= 4.
    shot_path = captured_dir / "tour-01-model.png"
    img = Image.new("RGB", (640, 360), color=(248, 250, 252))
    draw = ImageDraw.Draw(img)
    draw.rectangle([20, 20, 300, 320], fill=(37, 99, 235))
    draw.rectangle([340, 60, 610, 280], fill=(15, 23, 42))
    img.save(shot_path, format="PNG")

    raw_mp4 = captured_dir / "raw-walkthrough.mp4"
    raw_mp4.write_bytes(b"\x00" * 16_384)

    (captured_dir / "metadata.json").write_text(
        json.dumps(
            {
                "mode": "chrome_profile",
                "final_url": "https://aistudio.google.com/prompts/new_chat",
                "skip_headless_recapture": True,
                "has_recording": True,
                "screenshots": [
                    {
                        "filename": "tour-01-model.png",
                        "label": "Bảng chọn Model",
                        "page_url": "https://aistudio.google.com/prompts/new_chat",
                        "section_type": "features",
                    }
                ],
            }
        ),
        encoding="utf-8",
    )

    out_dir = tmp_path / "crawl-out"
    assets = asyncio.run(
        HomepageCaptureStep()("https://aistudio.google.com", out_dir, storage_state=storage_state)
    )
    by_kind = {item["kind"]: item for item in assets}
    assert "screenshot" in by_kind
    assert "screen_recording" in by_kind
    assert by_kind["screenshot"]["label"] == "Bảng chọn Model"
    assert Path(by_kind["screen_recording"]["path"]).name == "browser-agent-guided.mp4"


class _FakeLoginWindows:
    def __init__(self, auth_dir: Path) -> None:
        self.auth_dir = auth_dir
        self.calls: list[tuple[str, Any]] = []

    def open(self, key: str, url: str, **_kwargs: Any) -> dict[str, Any]:
        self.calls.append(("open", url))
        return {
            "status": "browser_open",
            "mode": "chrome_profile",
            "current_url": url,
            "recording": False,
            "recording_seconds": 0.0,
            "has_recording": False,
            "recording_duration_s": 0.0,
            "ai_tour_running": False,
            "ai_steps_completed": 0,
            "captured_screenshots": 0,
            "last_message": "Đã mở Chrome thật",
        }

    def status_detail(self, _key: str, _auth_dir: Path | None = None) -> dict[str, Any]:
        return {
            "status": "browser_open",
            "mode": "chrome_profile",
            "current_url": "https://aistudio.google.com/prompts/new_chat",
            "recording": True,
            "recording_seconds": 5.2,
            "has_recording": False,
            "recording_duration_s": 0.0,
            "ai_tour_running": False,
            "ai_steps_completed": 3,
            "captured_screenshots": 2,
            "last_message": "Đang ghi",
        }

    def start_recording(self, _key: str, *, privacy_blur: bool = True) -> dict[str, Any]:
        self.calls.append(("start_recording", privacy_blur))
        return {
            "status": "browser_open",
            "mode": "chrome_profile",
            "recording": True,
            "recording_seconds": 0.1,
            "has_recording": False,
            "captured_screenshots": 1,
        }

    def stop_recording(self, _key: str) -> dict[str, Any]:
        media = self.auth_dir / "captured-media"
        media.mkdir(parents=True, exist_ok=True)
        (media / "raw-walkthrough.mp4").write_bytes(b"ftypmp42" * 2000)
        return {
            "recording": False,
            "has_recording": True,
            "duration_s": 6.4,
            "frame_count": 48,
            "captured_screenshots": 3,
        }

    def run_ai_tour(self, _key: str, **kwargs: Any) -> dict[str, Any]:
        self.calls.append(("run_ai_tour", kwargs))
        auto_stop = bool(kwargs.get("auto_stop", True))
        return {
            "summary": "Mở sidebar và bảng Model",
            "planner_mode": "gemini_vision",
            "playbook": str(kwargs.get("playbook") or "ai-workspace"),
            "steps_executed": 4,
            "captured_screenshots": 3,
            "has_recording": auto_stop,
            "recording": not auto_stop,
            "duration_s": 14.5 if auto_stop else 0.0,
            "scene_clips_count": 1 if kwargs.get("slice_clips", True) and auto_stop else 0,
            "scene_clips": (
                [
                    {
                        "id": "clip-01-overview",
                        "label": "Toàn cảnh Workspace",
                        "scene_role": "overview",
                        "zone": "main",
                        "zoom_mode": "none",
                        "duration_s": 3.0,
                        "playback_speed": round(float(kwargs.get("playback_speed") or 1.0), 2),
                        "video_filename": "clip-01-overview.mp4",
                        "image_filename": "clip-01-overview.png",
                    }
                ]
                if kwargs.get("slice_clips", True) and auto_stop
                else []
            ),
        }

    def capture_snapshot(
        self, _key: str, *, label: str | None = None, **_kwargs: Any
    ) -> dict[str, Any]:
        return {
            "captured_screenshots": 4,
            "label": label or "Mốc 4",
            "filename": "manual-04.png",
        }

    def finish(self, _key: str, _state_path: Path) -> dict[str, Any]:
        return {
            "ok": True,
            "final_url": "https://aistudio.google.com/prompts/new_chat",
            "has_recording": True,
            "captured_screenshots": 4,
        }


def test_login_recording_and_tour_routes(tmp_path: Path, monkeypatch: Any) -> None:
    db = FakeDb()
    db.tables["products"] = [PRODUCT]
    auth_dir = tmp_path / "auth" / PRODUCT_ID
    fake_win = _FakeLoginWindows(auth_dir)
    settings = Settings(
        allow_local_login_browser=True,
        local_auth_dir=str(tmp_path / "auth"),
    )
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_settings] = lambda: settings
    monkeypatch.setattr(routes, "_login_windows", lambda: fake_win)
    try:
        client = TestClient(app)
        r_open = client.post(
            f"/products/{PRODUCT_ID}/login/browser",
            json={"login_url": "https://aistudio.google.com", "use_chrome_profile": True},
            headers=OWNER_HEADERS,
        )
        assert r_open.status_code == 200
        assert r_open.json()["mode"] == "chrome_profile"

        r_status = client.get(f"/products/{PRODUCT_ID}/login/browser", headers=OWNER_HEADERS)
        assert r_status.status_code == 200
        assert r_status.json()["recording"] is True

        r_start = client.post(
            f"/products/{PRODUCT_ID}/login/record/start",
            json={"privacy_blur": True},
            headers=OWNER_HEADERS,
        )
        assert r_start.status_code == 200
        assert r_start.json()["recording"] is True

        r_tour = client.post(
            f"/products/{PRODUCT_ID}/login/ai-tour",
            json={
                "focus": "Model selector",
                "max_steps": 6,
                "playbook": "creative-editor",
                "enable_smart_zoom": True,
                "slice_clips": True,
                "playback_speed": 1.35,
            },
            headers=OWNER_HEADERS,
        )
        assert r_tour.status_code == 200
        tour_body = r_tour.json()
        assert tour_body["steps_executed"] == 4
        assert tour_body["planner_mode"] == "gemini_vision"
        assert tour_body["playbook"] == "creative-editor"
        assert tour_body["has_recording"] is True
        assert tour_body["duration_s"] == 14.5
        assert tour_body["scene_clips_count"] == 1
        assert tour_body["scene_clips"][0]["video_filename"] == "clip-01-overview.mp4"
        assert tour_body["scene_clips"][0]["playback_speed"] == 1.35
        tour_call = next(c for c in fake_win.calls if c[0] == "run_ai_tour")
        assert tour_call[1]["playback_speed"] == 1.35

        clips_dir = auth_dir / "captured-media" / "clips"
        clips_dir.mkdir(parents=True, exist_ok=True)
        (clips_dir / "clip-01-overview.mp4").write_bytes(b"ftypmp42" * 500)
        (clips_dir / "clip-01-overview.png").write_bytes(b"\x89PNG\r\n\x1a\n" + b"\x00" * 64)

        r_clip_mp4 = client.get(
            f"/products/{PRODUCT_ID}/login/clips/clip-01-overview.mp4",
            headers=OWNER_HEADERS,
        )
        assert r_clip_mp4.status_code == 200
        assert r_clip_mp4.headers["content-type"] == "video/mp4"

        r_clip_png = client.get(
            f"/products/{PRODUCT_ID}/login/clips/clip-01-overview.png",
            headers=OWNER_HEADERS,
        )
        assert r_clip_png.status_code == 200
        assert r_clip_png.headers["content-type"] == "image/png"

        r_clip_bad = client.get(
            f"/products/{PRODUCT_ID}/login/clips/bad.txt",
            headers=OWNER_HEADERS,
        )
        assert r_clip_bad.status_code == 400

        r_snap = client.post(
            f"/products/{PRODUCT_ID}/login/snapshot",
            json={"label": "System Prompt"},
            headers=OWNER_HEADERS,
        )
        assert r_snap.status_code == 200
        assert r_snap.json()["label"] == "System Prompt"

        r_stop = client.post(f"/products/{PRODUCT_ID}/login/record/stop", headers=OWNER_HEADERS)
        assert r_stop.status_code == 200
        assert r_stop.json()["has_recording"] is True

        r_rec = client.get(f"/products/{PRODUCT_ID}/login/recording", headers=OWNER_HEADERS)
        assert r_rec.status_code == 200
        assert r_rec.headers["content-type"] == "video/mp4"
        assert len(r_rec.content) > 1000

        r_finish = client.post(f"/products/{PRODUCT_ID}/login/finish", headers=OWNER_HEADERS)
        assert r_finish.status_code == 200
        body = r_finish.json()
        assert body["authenticated"] is True
        assert body["has_recording"] is True
        assert body["captured_screenshots"] == 4
    finally:
        app.dependency_overrides.clear()


def test_recorder_current_video_time_matches_concat_manifest(tmp_path: Path) -> None:
    rec = CdpScreencastRecorder()
    f1 = tmp_path / "f1.jpg"
    f2 = tmp_path / "f2.jpg"
    f3 = tmp_path / "f3.jpg"
    for p in (f1, f2, f3):
        p.write_bytes(b"jpg")
    rec._frames = [(f1, 10.0), (f2, 10.5), (f3, 11.2)]
    cur_t = rec.current_video_time_s()
    _, manifest_dur = build_concat_manifest(rec._frames, stop_ts=rec._frames[-1][1] + 0.1)
    assert cur_t >= manifest_dur - 0.2
    assert cur_t <= 5.5


def test_run_ai_tour_uses_screencast_snapshot_and_fast_typing(tmp_path: Path) -> None:
    buf = io.BytesIO()
    Image.new("RGB", (640, 360), color=(37, 99, 235)).save(buf, format="JPEG", quality=85)
    jpg_bytes = buf.getvalue()

    typed_chunks: list[str] = []
    screenshot_calls: list[Any] = []
    eval_scripts: list[str] = []

    class _FakeMouse:
        async def move(self, _x: float, _y: float) -> None:
            return None

        async def wheel(self, _dx: float, _dy: float) -> None:
            return None

    class _FakeKeyboard:
        async def insert_text(self, chunk: str) -> None:
            typed_chunks.append(chunk)

        async def type(self, text: str, delay: int = 0) -> None:
            typed_chunks.append(f"fallback:{delay}:{text}")

        async def press(self, _key: str) -> None:
            return None

    class _FakeLocator:
        @property
        def first(self) -> _FakeLocator:
            return self

        async def wait_for(self, **_kwargs: Any) -> None:
            return None

        async def evaluate(self, script: str, _arg: Any = None) -> Any:
            eval_scripts.append(script)
            if "tagName === 'INPUT'" in script:
                return False
            return {"text": "Gemini", "href": ""}

        async def scroll_into_view_if_needed(self, **_kwargs: Any) -> None:
            return None

        async def bounding_box(self, **_kwargs: Any) -> dict[str, float]:
            return {"x": 200.0, "y": 500.0, "width": 520.0, "height": 48.0}

        async def click(self, **_kwargs: Any) -> None:
            return None

    class _FakePage:
        url = "https://aistudio.google.com/prompts/new_chat"
        viewport_size = {"width": 1280, "height": 720}
        mouse = _FakeMouse()
        keyboard = _FakeKeyboard()

        def locator(self, _sel: str) -> _FakeLocator:
            return _FakeLocator()

        async def evaluate(self, script: str, _arg: Any = None) -> Any:
            eval_scripts.append(script)
            return True

        async def add_style_tag(self, **_kwargs: Any) -> None:
            return None

        async def wait_for_timeout(self, _ms: float) -> None:
            return None

        async def screenshot(self, **kwargs: Any) -> None:
            screenshot_calls.append(kwargs)
            raise AssertionError("Không được gọi page.screenshot khi đã có frame screencast")

    plan = TourPlan(
        summary="Click và gõ nhanh",
        planner_mode="fallback",
        playbook="ai-workspace",
        steps=[
            TourStep(
                op="click", selector='button[aria-label="Model"]', label="Model", capture=True
            ),
            TourStep(
                op="type",
                selector="textarea",
                text="Hello AI Studio",
                label="Prompt",
                capture=True,
            ),
        ],
    )
    res = asyncio.run(
        run_ai_tour(
            _FakePage(),  # type: ignore[arg-type]
            plan,
            capture_dir=tmp_path,
            privacy_blur=False,
            clock_fn=lambda: 1.5,
            frame_snapshot_fn=lambda: jpg_bytes,
        )
    )
    assert not screenshot_calls
    assert len(res["screenshots"]) == 2
    assert all(Path(s["path"]).is_file() for s in res["screenshots"])
    assert "".join(typed_chunks) == "Hello AI Studio"
    assert len(typed_chunks) >= 4
    assert res["texts"] == []


def test_plan_ai_tour_allows_send_only_immediately_after_type() -> None:
    snap = _sample_snap()
    snap["elements"].append(
        {
            "tag": "button",
            "text": "Send",
            "selector": 'button[aria-label="Send"]',
            "region": "main",
        }
    )
    llm = _FakeTourLLM(
        {
            "summary": "Chặn Send/Enter đứng lẻ, giữ Send ngay sau type",
            "steps": [
                {"op": "click", "selector": 'button[aria-label="Send"]', "label": "Send"},
                {"op": "press", "key": "Enter", "label": "Enter lẻ"},
                {
                    "op": "type",
                    "selector": '[data-cc-el="e3"]',
                    "text": "Compare models cleanly",
                    "label": "Gõ prompt",
                    "capture": True,
                },
                {
                    "op": "click",
                    "selector": 'button[aria-label="Send"]',
                    "label": "Send prompt",
                    "ms": 2000,
                    "capture": True,
                },
            ],
        }
    )
    plan = asyncio.run(plan_ai_tour(snap, max_steps=6, llm=llm))
    assert [(s.op, s.label) for s in plan.steps] == [
        ("type", "Gõ prompt"),
        ("click", "Send prompt"),
    ]


def test_ai_tour_budget_10_and_skips_dismiss_screenshots(tmp_path: Path) -> None:
    import inspect

    from worker.api.schemas import LoginAiTourRequest

    assert inspect.signature(plan_ai_tour).parameters["max_steps"].default == 10
    assert LoginAiTourRequest().max_steps == 10
    prompt = build_tour_system_prompt(PLAYBOOKS["ai-workspace"], auto_detected=True)
    assert "7 to 10 meaningful steps" in prompt
    assert 'Avoid wasteful "press" ("Escape") steps' in prompt

    class _FakeKeyboard:
        async def insert_text(self, _chunk: str) -> None:
            return None

        async def type(self, _text: str, delay: int = 0) -> None:
            return None

        async def press(self, _key: str) -> None:
            return None

    class _FakeMouse:
        async def move(self, _x: float, _y: float) -> None:
            return None

    class _FakePage:
        url = "https://aistudio.google.com/apps"
        viewport_size = {"width": 1280, "height": 720}
        mouse = _FakeMouse()
        keyboard = _FakeKeyboard()

        async def evaluate(self, _script: str, _arg: Any = None) -> Any:
            return True

        async def add_style_tag(self, **_kwargs: Any) -> None:
            return None

        async def wait_for_timeout(self, _ms: float) -> None:
            return None

        async def screenshot(self, **_kwargs: Any) -> None:
            raise AssertionError("Không được chụp ảnh riêng cho bước dismiss Escape")

    plan = TourPlan(
        summary="Kiểm tra dismiss không lưu ảnh rác",
        planner_mode="fallback",
        playbook="ai-workspace",
        steps=[
            TourStep(op="press", key="Escape", label="Đóng menu", ms=350, capture=True),
        ],
    )
    res = asyncio.run(
        run_ai_tour(
            _FakePage(),  # type: ignore[arg-type]
            plan,
            capture_dir=tmp_path,
            privacy_blur=False,
            clock_fn=lambda: 2.0,
        )
    )
    assert res["screenshots"] == []
    assert len(res["segments"]) == 1
    assert res["segments"][0].scene_role == "dismiss"
