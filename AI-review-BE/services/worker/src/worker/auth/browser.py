"""Quản lý cửa sổ Chrome thật (qua CDP) để owner đăng nhập và quay video thao tác thô.

Mật khẩu không đi qua API/AI. Thay vì dùng Chromium đóng gói (thường bị Google chặn
với cờ `--enable-automation`), mở trực tiếp Chrome thật trên máy với hồ sơ riêng bền vững
(`<local_auth_dir>/chrome-profile`) hoặc gắn vào CDP URL do người dùng cung cấp, rồi quay
chung cả thao tác thủ công lẫn AI UI Tour thành một video thô `.mp4` duy nhất.
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import logging
import os
import re
import shutil
import socket
import subprocess
import threading
import time
import urllib.error
import urllib.request
from collections.abc import Callable, Coroutine
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal
from urllib.parse import urlparse

from playwright.async_api import Browser, BrowserContext, Page, Playwright, async_playwright

from worker.auth.playbooks import TourPlaybookId
from worker.auth.slicer import TourSegmentMarker, slice_walkthrough_media
from worker.auth.tour import (
    INTERACTIVE_CURSOR_JS,
    PRIVACY_SCAN_JS,
    SMART_PRIVACY_CSS,
    CdpScreencastRecorder,
    extract_visible_text,
    plan_ai_tour,
    snapshot_spa_dom,
)
from worker.auth.tour import (
    run_ai_tour as execute_ai_tour,
)

log = logging.getLogger("worker.auth.browser")

LOGIN_PATH = re.compile(
    r"(^|/)(log-?in|sign-?in|signin|auth|account/login|dang-?nhap|đăng-?nhập)(/|$|\.)",
    re.IGNORECASE,
)
LOGIN_HOSTS = frozenset({"accounts.google.com", "login.microsoftonline.com", "auth0.com"})
TIMEOUT_S = 600


def is_login_url(url: str) -> bool:
    parsed = urlparse(url)
    host = (parsed.hostname or "").lower()
    if host in LOGIN_HOSTS:
        return True
    return bool(LOGIN_PATH.search(parsed.path or "/"))


async def page_has_login(page: Page) -> bool:
    try:
        if await page.locator("input[type=password]:visible").count() > 0:
            return True
    except Exception:
        pass
    return is_login_url(page.url)


def find_chrome_executable(configured: str = "") -> str | None:
    """Tìm đường dẫn Google Chrome cài sẵn trên hệ điều hành."""
    env_or_cfg = (configured or os.environ.get("CHROME_EXECUTABLE_PATH", "")).strip()
    if env_or_cfg and Path(env_or_cfg).is_file():
        return env_or_cfg

    candidates: list[str] = []
    for env_key in ("ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"):
        root = os.environ.get(env_key, "").strip()
        if root:
            candidates.append(str(Path(root) / "Google" / "Chrome" / "Application" / "chrome.exe"))
    candidates.append("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")

    for path in candidates:
        if Path(path).is_file():
            return path

    for cmd in ("google-chrome", "google-chrome-stable", "chromium"):
        found = shutil.which(cmd)
        if found:
            return found
    return None


def _probe_cdp(cdp_url: str) -> bool:
    url = f"{cdp_url.rstrip('/')}/json/version"
    try:
        with urllib.request.urlopen(url, timeout=1.5) as resp:
            if resp.status != 200:
                return False
            data = json.loads(resp.read().decode("utf-8", errors="ignore"))
            return isinstance(data, dict) and bool(
                data.get("Browser") or data.get("webSocketDebuggerUrl")
            )
    except (urllib.error.URLError, TimeoutError, ValueError, OSError):
        return False


def _pick_free_port(preferred: int = 9222) -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        if probe.connect_ex(("127.0.0.1", preferred)) != 0:
            try:
                with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as test_bind:
                    test_bind.bind(("127.0.0.1", preferred))
                return preferred
            except OSError:
                pass
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _launch_real_chrome(
    chrome_exe: str, profile_dir: Path, port: int, start_url: str
) -> subprocess.Popen[bytes]:
    """Khởi chạy Chrome thật KHÔNG kèm `--enable-automation` với profile riêng & cổng CDP."""
    profile_dir.mkdir(parents=True, exist_ok=True)
    cmd = [
        chrome_exe,
        f"--user-data-dir={profile_dir}",
        f"--remote-debugging-port={port}",
        "--no-first-run",
        "--no-default-browser-check",
        "--window-size=1280,820",
        start_url,
    ]
    return subprocess.Popen(
        cmd,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


@dataclass(frozen=True)
class LoginProbe:
    requires_login: bool
    login_url: str | None = None
    reason: str | None = None


@dataclass
class _Window:
    browser: Browser
    context: BrowserContext
    page: Page
    mode: Literal["chrome_profile", "cdp_external", "playwright_fallback"]
    auth_dir: Path
    ffmpeg_bin: str = "ffmpeg"
    gemini_api_key: str = ""
    ai_tour_model: str = "gemini-4-hydrogen"
    ai_tour_provider: str = "auto"
    chrome_proc: subprocess.Popen[bytes] | None = None
    owned_page: bool = False
    cdp_port: int | None = None
    recorder: CdpScreencastRecorder | None = None
    recording_started_at: float | None = None
    recording_path: Path | None = None
    recording_duration_s: float = 0.0
    ai_tour_running: bool = False
    ai_steps_completed: int = 0
    privacy_blur: bool = True
    screenshots: list[dict[str, str]] = field(default_factory=list)
    segments: list[TourSegmentMarker] = field(default_factory=list)
    scene_clips: list[dict[str, Any]] = field(default_factory=list)
    enable_smart_zoom: bool = True
    slice_clips: bool = True
    playback_speed: float = 1.0
    collected_texts: list[tuple[str, str]] = field(default_factory=list)
    last_message: str = ""
    opened: float = field(default_factory=time.monotonic)


def _clip_summaries(clips: list[dict[str, Any]]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for item in clips:
        if not isinstance(item, dict):
            continue
        vid_raw = str(item.get("video_filename") or "").strip()
        img_raw = str(item.get("image_filename") or "").strip()
        out.append(
            {
                "id": str(item.get("id") or ""),
                "label": str(item.get("label") or ""),
                "scene_role": str(item.get("scene_role") or "feature_action"),
                "zone": str(item.get("zone") or "main"),
                "zoom_mode": str(item.get("zoom_mode") or "none"),
                "duration_s": round(float(item.get("duration_s") or 0.0), 2),
                "playback_speed": round(float(item.get("playback_speed") or 1.0), 2),
                "video_filename": Path(vid_raw).name if vid_raw else "",
                "image_filename": Path(img_raw).name if img_raw else "",
            }
        )
    return out


class LoginWindows:
    def __init__(self, timeout_s: float = TIMEOUT_S) -> None:
        self.timeout_s = timeout_s
        self._windows: dict[str, _Window] = {}
        self._status: dict[str, str] = {}
        self._ready = threading.Event()
        self._loop: asyncio.AbstractEventLoop | None = None
        self._playwright: Playwright | None = None
        self._stop_event: asyncio.Event | None = None
        self._startup_error: BaseException | None = None
        self._thread = threading.Thread(
            target=self._run_thread, name="p1-login-windows", daemon=True
        )
        self._thread.start()
        self._ready.wait(timeout=30)
        if self._startup_error is not None:
            raise RuntimeError(f"không khởi tạo được Playwright: {self._startup_error}")

    def _run_thread(self) -> None:
        try:
            asyncio.run(self._async_main())
        except BaseException as exc:  # noqa: BLE001
            self._startup_error = exc
            self._ready.set()

    async def _async_main(self) -> None:
        self._loop = asyncio.get_running_loop()
        self._stop_event = asyncio.Event()
        async with async_playwright() as playwright:
            self._playwright = playwright
            self._ready.set()
            try:
                while not self._stop_event.is_set():
                    try:
                        await asyncio.wait_for(self._stop_event.wait(), timeout=5.0)
                    except TimeoutError:
                        await self._expire()
            finally:
                for key in list(self._windows):
                    await self._close(key, "closed")
                self._playwright = None

    def _submit(
        self,
        coro_factory: Callable[[Playwright], Coroutine[Any, Any, Any]],
        *,
        timeout: float = 120.0,
    ) -> Any:
        loop = self._loop
        if loop is None or loop.is_closed():
            raise RuntimeError("luồng trình duyệt đăng nhập đã dừng")

        async def _runner() -> Any:
            pw = self._playwright
            if pw is None:
                raise RuntimeError("Playwright chưa sẵn sàng")
            return await coro_factory(pw)

        future = asyncio.run_coroutine_threadsafe(_runner(), loop)
        return future.result(timeout=timeout)

    @staticmethod
    def _active_page(window: _Window) -> Page:
        live_pages = [
            p
            for p in window.context.pages
            if not p.is_closed()
            and not p.url.startswith(("about:", "devtools:", "chrome://", "chrome-extension://"))
        ]
        if live_pages:
            return live_pages[-1]
        if not window.page.is_closed():
            return window.page
        all_live = [p for p in window.context.pages if not p.is_closed()]
        return all_live[-1] if all_live else window.page

    async def _close(self, key: str, status: str) -> None:
        window = self._windows.pop(key, None)
        if window is not None:
            if window.recorder is not None and window.recorder.active:
                window.recorder._active = False
                if window.recorder._cdp is not None:
                    with contextlib.suppress(Exception):
                        await window.recorder._cdp.send("Page.stopScreencast")
                    with contextlib.suppress(Exception):
                        await window.recorder._cdp.detach()
                    window.recorder._cdp = None
                if window.recorder._frames_dir is not None:
                    shutil.rmtree(window.recorder._frames_dir, ignore_errors=True)
                window.recorder = None

            if window.mode == "cdp_external":
                if window.owned_page and not window.page.is_closed():
                    with contextlib.suppress(Exception):
                        await window.page.close()
                with contextlib.suppress(Exception):
                    await window.browser.close()
            elif window.mode == "chrome_profile":
                with contextlib.suppress(Exception):
                    cdp = await window.browser.new_browser_cdp_session()
                    await cdp.send("Browser.close")
                with contextlib.suppress(Exception):
                    await window.browser.close()
                if window.chrome_proc is not None:
                    proc = window.chrome_proc
                    if proc.poll() is None:
                        with contextlib.suppress(Exception):
                            await asyncio.to_thread(proc.wait, 4.0)
                    if proc.poll() is None:
                        with contextlib.suppress(Exception):
                            proc.terminate()
                        with contextlib.suppress(Exception):
                            await asyncio.to_thread(proc.wait, 2.0)
            else:
                with contextlib.suppress(Exception):
                    await window.context.close()
                with contextlib.suppress(Exception):
                    await window.browser.close()

        self._status[key] = status

    async def _expire(self) -> None:
        now = time.monotonic()
        for key, window in list(self._windows.items()):
            if window.recorder is not None and window.recorder.active:
                continue
            if now - window.opened >= self.timeout_s:
                await self._close(key, "timeout")

    def _window_status_dict(self, key: str, auth_dir: Path | None = None) -> dict[str, Any]:
        window = self._windows.get(key)
        if window is not None and (
            (window.chrome_proc and window.chrome_proc.poll() is not None)
            or not window.browser.is_connected()
        ):
            window = None
        if window is None:
            resolved_dir = auth_dir
            has_rec = False
            shot_count = 0
            clips: list[dict[str, Any]] = []
            if resolved_dir is not None:
                media_dir = resolved_dir / "captured-media"
                has_rec = (media_dir / "raw-walkthrough.mp4").is_file()
                shot_count = len(list(media_dir.glob("*.png"))) if media_dir.is_dir() else 0
                meta_file = media_dir / "metadata.json"
                if meta_file.is_file():
                    with contextlib.suppress(Exception):
                        loaded = json.loads(meta_file.read_text(encoding="utf-8"))
                        if isinstance(loaded, dict) and isinstance(loaded.get("scene_clips"), list):
                            clips = _clip_summaries(loaded["scene_clips"])
            return {
                "status": self._status.get(key, "none"),
                "mode": None,
                "current_url": None,
                "recording": False,
                "recording_seconds": 0.0,
                "has_recording": has_rec,
                "recording_duration_s": 0.0,
                "ai_tour_running": False,
                "ai_steps_completed": 0,
                "captured_screenshots": shot_count,
                "scene_clips_count": len(clips),
                "scene_clips": clips,
                "last_message": None,
            }

        page = self._active_page(window)
        current_url = ""
        with contextlib.suppress(Exception):
            current_url = page.url
        recording = bool(window.recorder and window.recorder.active)
        rec_secs = (
            round(max(0.0, time.monotonic() - window.recording_started_at), 1)
            if recording and window.recording_started_at is not None
            else 0.0
        )
        has_recording = bool(window.recording_path and window.recording_path.is_file())
        clip_list = _clip_summaries(window.scene_clips)
        return {
            "status": "browser_open",
            "mode": window.mode,
            "current_url": current_url or None,
            "recording": recording,
            "recording_seconds": rec_secs,
            "has_recording": has_recording,
            "recording_duration_s": round(window.recording_duration_s, 2),
            "ai_tour_running": window.ai_tour_running,
            "ai_steps_completed": window.ai_steps_completed,
            "captured_screenshots": len(window.screenshots),
            "scene_clips_count": len(clip_list),
            "scene_clips": clip_list,
            "last_message": window.last_message or None,
        }

    def probe(self, url: str) -> LoginProbe:
        async def call(playwright: Playwright) -> LoginProbe:
            browser = await playwright.chromium.launch(headless=True)
            try:
                page = await browser.new_page(viewport={"width": 1280, "height": 800})
                response = await page.goto(url, wait_until="domcontentloaded", timeout=45_000)
                status = response.status if response is not None else None
                if status in {401, 403}:
                    target_url = url if "__cf_chl_" in page.url else page.url
                    return LoginProbe(True, target_url, f"http_{status}")
                if await page_has_login(page):
                    reason = "password_field" if not is_login_url(url) else "login_page"
                    return LoginProbe(True, page.url, reason)
                return LoginProbe(False)
            finally:
                await browser.close()

        return self._submit(call)  # type: ignore[no-any-return]

    def open(
        self,
        key: str,
        url: str,
        *,
        auth_dir: Path | None = None,
        cdp_url: str | None = None,
        use_chrome_profile: bool = True,
        chrome_executable: str = "",
        cdp_port: int = 9222,
        ffmpeg_bin: str = "ffmpeg",
        gemini_api_key: str = "",
        ai_tour_model: str = "gemini-4-hydrogen",
        ai_tour_provider: str = "auto",
    ) -> dict[str, Any]:
        async def call(playwright: Playwright) -> dict[str, Any]:
            resolved_auth_dir = (
                Path(auth_dir).resolve()
                if auth_dir is not None
                else (Path("./data/local-p1/auth") / key).resolve()
            )
            await self._close(key, "closed")

            clean_cdp = (cdp_url or "").strip().rstrip("/")
            chrome_proc: subprocess.Popen[bytes] | None = None
            owned_page = False
            chosen_port: int | None = None
            mode: Literal["chrome_profile", "cdp_external", "playwright_fallback"]

            if clean_cdp:
                if not await asyncio.to_thread(_probe_cdp, clean_cdp):
                    raise RuntimeError(
                        f"không kết nối được tới Chrome CDP tại {clean_cdp}; "
                        "hãy mở Chrome với --remote-debugging-port hoặc để trống để hệ thống tự mở"
                    )
                browser = await playwright.chromium.connect_over_cdp(clean_cdp)
                context = (
                    browser.contexts[0]
                    if browser.contexts
                    else await browser.new_context(no_viewport=True)
                )
                page = await context.new_page()
                owned_page = True
                mode = "cdp_external"
                await page.goto(url, wait_until="domcontentloaded", timeout=45_000)
            else:
                chrome_exe = (
                    find_chrome_executable(chrome_executable) if use_chrome_profile else None
                )
                if chrome_exe is not None:
                    profile_dir = resolved_auth_dir.parent / "chrome-profile"
                    chosen_port = _pick_free_port(cdp_port)
                    chrome_proc = _launch_real_chrome(chrome_exe, profile_dir, chosen_port, url)
                    cdp_endpoint = f"http://127.0.0.1:{chosen_port}"
                    deadline = time.monotonic() + 15.0
                    ready = False
                    while time.monotonic() < deadline:
                        if await asyncio.to_thread(_probe_cdp, cdp_endpoint):
                            ready = True
                            break
                        if chrome_proc.poll() is not None:
                            break
                        await asyncio.sleep(0.25)
                    if not ready:
                        if chrome_proc.poll() is None:
                            with contextlib.suppress(Exception):
                                chrome_proc.terminate()
                        raise RuntimeError(
                            "Chrome thật không mở được cổng CDP; thử đóng các cửa sổ Chrome hồ sơ "
                            "CodeCast cũ hoặc dán CDP URL thủ công"
                        )
                    browser = await playwright.chromium.connect_over_cdp(cdp_endpoint)
                    context = (
                        browser.contexts[0]
                        if browser.contexts
                        else await browser.new_context(no_viewport=True)
                    )
                    live_pages = [
                        p
                        for p in context.pages
                        if not p.is_closed() and not p.url.startswith("devtools://")
                    ]
                    if live_pages:
                        page = live_pages[-1]
                        if page.url in {"about:blank", "chrome://newtab/", ""}:
                            await page.goto(url, wait_until="domcontentloaded", timeout=45_000)
                    else:
                        page = await context.new_page()
                        await page.goto(url, wait_until="domcontentloaded", timeout=45_000)
                    mode = "chrome_profile"
                else:
                    try:
                        browser = await playwright.chromium.launch(channel="chrome", headless=False)
                    except Exception:  # noqa: BLE001
                        browser = await playwright.chromium.launch(headless=False)
                    context = await browser.new_context(no_viewport=True)
                    page = await context.new_page()
                    await page.goto(url, wait_until="domcontentloaded", timeout=45_000)
                    mode = "playwright_fallback"

            with contextlib.suppress(Exception):
                await page.wait_for_load_state("domcontentloaded", timeout=15_000)

            mode_label = {
                "chrome_profile": "Đã mở Chrome thật (hồ sơ lưu đăng nhập).",
                "cdp_external": f"Đã gắn vào Chrome đang mở ({clean_cdp}).",
                "playwright_fallback": "Đã mở trình duyệt dự phòng.",
            }[mode]
            self._windows[key] = _Window(
                browser=browser,
                context=context,
                page=page,
                mode=mode,
                auth_dir=resolved_auth_dir,
                ffmpeg_bin=ffmpeg_bin,
                gemini_api_key=gemini_api_key,
                ai_tour_model=ai_tour_model,
                ai_tour_provider=ai_tour_provider,
                chrome_proc=chrome_proc,
                owned_page=owned_page,
                cdp_port=chosen_port,
                last_message=mode_label,
            )
            self._status[key] = "browser_open"
            return self._window_status_dict(key, resolved_auth_dir)

        return self._submit(call)  # type: ignore[no-any-return]

    def status(self, key: str) -> str:
        window = self._windows.get(key)
        if window is not None:
            if (window.chrome_proc and window.chrome_proc.poll() is not None) or (
                not window.browser.is_connected()
            ):
                self._status[key] = "closed"
                return "closed"
            return "browser_open"
        return self._status.get(key, "none")

    def status_detail(self, key: str, auth_dir: Path | None = None) -> dict[str, Any]:
        async def call(_playwright: Playwright) -> dict[str, Any]:
            window = self._windows.get(key)
            if window is not None and (
                (window.chrome_proc and window.chrome_proc.poll() is not None)
                or not window.browser.is_connected()
            ):
                await self._close(key, "closed")
            return self._window_status_dict(key, auth_dir)

        return self._submit(call)  # type: ignore[no-any-return]

    async def _ensure_recording_started(
        self, window: _Window, *, privacy_blur: bool = True
    ) -> None:
        window.privacy_blur = privacy_blur
        if window.recorder is not None and window.recorder.active:
            return
        page = self._active_page(window)
        window.opened = time.monotonic()
        with contextlib.suppress(Exception):
            await window.context.add_init_script(INTERACTIVE_CURSOR_JS)
        with contextlib.suppress(Exception):
            await page.evaluate(INTERACTIVE_CURSOR_JS)
            if privacy_blur:
                await page.evaluate(PRIVACY_SCAN_JS)
                await page.add_style_tag(content=SMART_PRIVACY_CSS)

        capture_dir = window.auth_dir / "captured-media"
        capture_dir.mkdir(parents=True, exist_ok=True)
        window.segments.clear()
        window.scene_clips.clear()
        visible = await extract_visible_text(page)
        if visible:
            window.collected_texts.append((f"Màn hình mở đầu ({page.url})", visible))
        if not window.screenshots:
            init_shot = capture_dir / "manual-00-initial.png"
            with contextlib.suppress(Exception):
                await page.screenshot(path=str(init_shot), full_page=False)
                if init_shot.is_file():
                    window.screenshots.append(
                        {
                            "name": "manual-00-initial",
                            "filename": "manual-00-initial.png",
                            "path": str(init_shot),
                            "label": "Toàn cảnh ban đầu",
                            "page_url": page.url,
                            "section_type": "hero",
                        }
                    )

        recorder = CdpScreencastRecorder()
        frames_dir = window.auth_dir / "screencast-frames"
        await recorder.start(window.context, page, frames_dir)
        window.recorder = recorder
        window.recording_started_at = time.monotonic()
        window.last_message = "Đang ghi thao tác trên Chrome (hỗ trợ cả tay & AI)…"

    async def _stop_recording_locked(self, window: _Window) -> dict[str, Any]:
        if window.recorder is None or not window.recorder.active:
            if window.recording_path and window.recording_path.is_file():
                clip_list = _clip_summaries(window.scene_clips)
                return {
                    "recording": False,
                    "has_recording": True,
                    "duration_s": round(window.recording_duration_s, 2),
                    "frame_count": 0,
                    "captured_screenshots": len(window.screenshots),
                    "scene_clips_count": len(clip_list),
                    "scene_clips": clip_list,
                }
            raise RuntimeError("chưa bắt đầu ghi hình")

        page = self._active_page(window)
        visible = await extract_visible_text(page)
        if visible:
            window.collected_texts.append((f"Màn hình cuối ({page.url})", visible))
        out_mp4 = window.auth_dir / "captured-media" / "raw-walkthrough.mp4"
        res = await window.recorder.stop(out_mp4, ffmpeg_bin=window.ffmpeg_bin)
        window.recording_path = res.path
        window.recording_duration_s = res.duration_s
        window.recording_started_at = None
        if window.slice_clips and res.path.is_file() and res.duration_s >= 1.5:
            clips_dir = window.auth_dir / "captured-media" / "clips"
            with contextlib.suppress(Exception):
                window.scene_clips = await asyncio.to_thread(
                    slice_walkthrough_media,
                    res.path,
                    clips_dir,
                    list(window.segments),
                    total_duration_s=res.duration_s,
                    enable_smart_zoom=window.enable_smart_zoom,
                    playback_speed=window.playback_speed,
                    max_clips=6,
                    ffmpeg_bin=window.ffmpeg_bin,
                )
        if window.scene_clips:
            window.last_message = (
                f"Đã xuất video thô ({res.duration_s:.1f}s) và tách "
                f"{len(window.scene_clips)} phân cảnh (clip + ảnh)."
            )
        else:
            window.last_message = f"Đã xuất video thô ({res.duration_s:.1f}s)."
        # Lưu checkpoint sớm để nếu người dùng lỡ tay tắt cửa sổ Chrome sau khi dừng ghi,
        # bước Hoàn tất vẫn giữ được phiên và video thô.
        if not await page_has_login(page):
            await self._persist_session_artifacts(
                window,
                page,
                window.auth_dir / "storage_state.json",
                capture_extra_shots=False,
            )
        clip_list = _clip_summaries(window.scene_clips)
        return {
            "recording": False,
            "has_recording": True,
            "duration_s": res.duration_s,
            "frame_count": res.frame_count,
            "captured_screenshots": len(window.screenshots),
            "scene_clips_count": len(clip_list),
            "scene_clips": clip_list,
        }

    async def _persist_session_artifacts(
        self,
        window: _Window,
        page: Page,
        state_path: Path,
        *,
        capture_extra_shots: bool = True,
    ) -> tuple[str, bool, int]:
        state_path.parent.mkdir(parents=True, exist_ok=True)
        try:
            await window.context.storage_state(path=str(state_path), indexed_db=True)
        except Exception:  # noqa: BLE001 - một số ngữ cảnh CDP chặn đọc indexedDB trên origin khác
            state_path.write_text('{"cookies":[],"origins":[]}', encoding="utf-8")

        capture_dir = state_path.parent / "captured-media"
        capture_dir.mkdir(parents=True, exist_ok=True)

        body_text = ""
        with contextlib.suppress(Exception):
            body_text = (await page.locator("body").inner_text()).strip()
        sections: list[str] = []
        seen_blocks: set[str] = set()
        for heading, txt in window.collected_texts:
            clean = txt.strip()
            if clean and clean not in seen_blocks:
                seen_blocks.add(clean)
                sections.append(f"## {heading}\n{clean}")
        if body_text and body_text not in seen_blocks:
            sections.append(f"## Trang hiện tại ({page.url})\n{body_text}")
        if sections:
            (state_path.parent / "authenticated-page.txt").write_text(
                "\n\n".join(sections), encoding="utf-8"
            )
        with contextlib.suppress(Exception):
            (state_path.parent / "authenticated-page.html").write_text(
                await page.content(), encoding="utf-8"
            )

        if window.privacy_blur:
            with contextlib.suppress(Exception):
                await page.evaluate(PRIVACY_SCAN_JS)
                await page.add_style_tag(content=SMART_PRIVACY_CSS)

        if capture_extra_shots and len(window.screenshots) < 2:
            height = int(await page.evaluate("Math.max(document.body.scrollHeight, 720)"))
            positions: list[tuple[str, int]] = [("top", 0)]
            if height > 900:
                positions.append(("middle", max(0, height // 2 - 360)))
                positions.append(("bottom", max(0, height - 720)))
            for name, y in positions:
                filename = f"owner-{name}.png"
                target = capture_dir / filename
                if any(s.get("filename") == filename for s in window.screenshots):
                    continue
                with contextlib.suppress(Exception):
                    await page.evaluate("y => window.scrollTo(0, y)", y)
                    await page.wait_for_timeout(450)
                    await page.screenshot(path=str(target), full_page=False)
                    if target.is_file():
                        window.screenshots.append(
                            {
                                "name": f"owner-{name}",
                                "filename": filename,
                                "path": str(target),
                                "label": f"Ảnh giao diện ({name})",
                                "page_url": page.url,
                                "section_type": "footer" if name == "bottom" else "hero",
                            }
                        )

        rec_file = capture_dir / "raw-walkthrough.mp4"
        has_recording = rec_file.is_file() or bool(
            window.recording_path and window.recording_path.is_file()
        )
        final_url = page.url
        shot_list = list(window.screenshots)
        meta = {
            "mode": window.mode,
            "final_url": final_url,
            "skip_headless_recapture": True,
            "has_recording": has_recording,
            "recording_file": "raw-walkthrough.mp4" if has_recording else None,
            "recording_duration_s": round(window.recording_duration_s, 2),
            "screenshots": shot_list,
            "scene_clips": list(window.scene_clips),
        }
        (capture_dir / "metadata.json").write_text(
            json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        return final_url, has_recording, len(shot_list)

    def start_recording(self, key: str, *, privacy_blur: bool = True) -> dict[str, Any]:
        async def call(_playwright: Playwright) -> dict[str, Any]:
            window = self._windows.get(key)
            if window is None:
                raise RuntimeError("cửa sổ trình duyệt không còn mở")
            await self._ensure_recording_started(window, privacy_blur=privacy_blur)
            return self._window_status_dict(key, window.auth_dir)

        return self._submit(call)  # type: ignore[no-any-return]

    def stop_recording(self, key: str) -> dict[str, Any]:
        async def call(_playwright: Playwright) -> dict[str, Any]:
            window = self._windows.get(key)
            if window is None:
                raise RuntimeError("cửa sổ trình duyệt không còn mở")
            return await self._stop_recording_locked(window)

        return self._submit(call)  # type: ignore[no-any-return]

    def run_ai_tour(
        self,
        key: str,
        *,
        focus: str | None = None,
        max_steps: int = 10,
        playbook: TourPlaybookId = "auto",
        auto_stop: bool = True,
        privacy_blur: bool = True,
        enable_smart_zoom: bool = True,
        slice_clips: bool = True,
        playback_speed: float = 1.0,
    ) -> dict[str, Any]:
        async def call(_playwright: Playwright) -> dict[str, Any]:
            window = self._windows.get(key)
            if window is None:
                raise RuntimeError("cửa sổ trình duyệt không còn mở")
            page = self._active_page(window)
            window.privacy_blur = privacy_blur
            window.enable_smart_zoom = enable_smart_zoom
            window.slice_clips = slice_clips
            window.playback_speed = max(1.0, min(2.0, float(playback_speed)))
            window.ai_tour_running = True
            window.last_message = "AI đang chụp & phân tích các điểm click trên trang…"
            plan_summary = ""
            planner_mode = "fallback"
            playbook_used = ""
            steps_done = 0
            duration_s = 0.0
            try:
                # 1. Lập kế hoạch TRƯỚC khi bấm máy quay để tránh khoảng chết chờ LLM.
                with contextlib.suppress(Exception):
                    await page.evaluate(INTERACTIVE_CURSOR_JS)
                    if privacy_blur:
                        await page.evaluate(PRIVACY_SCAN_JS)
                        await page.add_style_tag(content=SMART_PRIVACY_CSS)

                snap = await snapshot_spa_dom(page)
                screenshot_bytes: bytes | None = None
                with contextlib.suppress(Exception):
                    screenshot_bytes = await page.screenshot(
                        type="jpeg", quality=80, full_page=False
                    )
                plan = await plan_ai_tour(
                    snap,
                    screenshot_bytes=screenshot_bytes,
                    focus=focus,
                    max_steps=max_steps,
                    playbook=playbook,
                    gemini_api_key=window.gemini_api_key,
                    tour_model=window.ai_tour_model,
                    tour_provider=window.ai_tour_provider,
                )
                plan_summary = plan.summary
                planner_mode = plan.planner_mode
                playbook_used = plan.playbook

                # 2. Chỉ bắt đầu quay khi đã có sẵn danh sách bước click.
                was_recording = bool(window.recorder and window.recorder.active)
                if not was_recording:
                    await self._ensure_recording_started(window, privacy_blur=privacy_blur)
                    await page.wait_for_timeout(150)

                window.last_message = (
                    f"AI ({planner_mode} · {playbook_used}) đang thao tác "
                    f"{len(plan.steps)} bước trên Chrome…"
                )
                capture_dir = window.auth_dir / "captured-media"
                initial_url = page.url

                def _snap_selector_hints(
                    source_snap: dict[str, Any],
                ) -> tuple[dict[str, str], dict[str, str]]:
                    elements = [
                        el for el in (source_snap.get("elements") or []) if isinstance(el, dict)
                    ]
                    return (
                        {
                            str(el["selector"]): str(el["fallback_selector"])
                            for el in elements
                            if el.get("selector") and el.get("fallback_selector")
                        },
                        {
                            str(el["selector"]): str(el["region"])
                            for el in elements
                            if el.get("selector") and el.get("region")
                        },
                    )

                async def _run_plan_pass(
                    round_plan: Any, round_snap: dict[str, Any]
                ) -> dict[str, Any]:
                    fallback_selectors, element_regions = _snap_selector_hints(round_snap)
                    tour_out = await execute_ai_tour(
                        page,
                        round_plan,
                        capture_dir=capture_dir,
                        start_index=len(window.screenshots) + 1,
                        privacy_blur=privacy_blur,
                        fallback_selectors=fallback_selectors,
                        clock_fn=(
                            window.recorder.current_video_time_s
                            if window.recorder is not None and window.recorder.active
                            else None
                        ),
                        element_regions=element_regions,
                        frame_snapshot_fn=(
                            window.recorder.latest_frame_jpeg
                            if window.recorder is not None and window.recorder.active
                            else None
                        ),
                    )
                    window.screenshots.extend(tour_out.get("screenshots") or [])
                    window.segments.extend(tour_out.get("segments") or [])
                    window.collected_texts.extend(tour_out.get("texts") or [])
                    return tour_out

                tour_res = await _run_plan_pass(plan, snap)
                steps_done = len(tour_res.get("executed") or [])
                window.ai_steps_completed += steps_done

                # Vòng 2 thích ứng: nếu vừa chuyển trang (vd: /apps -> /apps/<id>?showPreview=true)
                # làm selector cũ biến mất, hoặc số bước thực chất quá ít, chụp DOM mới và đi tiếp.
                r1_segments = tour_res.get("segments") or []
                meaningful_r1 = sum(
                    1
                    for seg in r1_segments
                    if seg.scene_role not in {"dismiss", "wait"} and seg.op not in {"wait", "press"}
                )
                remaining_steps = max_steps - steps_done
                elapsed_s = (
                    float(window.recorder.current_video_time_s())
                    if (window.recorder is not None and window.recorder.active)
                    else 0.0
                )
                if (
                    remaining_steps >= 2
                    and elapsed_s < 34.0
                    and (page.url != initial_url or meaningful_r1 < 6)
                ):
                    try:
                        window.last_message = "AI đang quét lại màn hình mới để quay tiếp vòng 2…"
                        await page.wait_for_timeout(700)
                        with contextlib.suppress(Exception):
                            await page.evaluate(INTERACTIVE_CURSOR_JS)
                            if privacy_blur:
                                await page.evaluate(PRIVACY_SCAN_JS)
                                await page.add_style_tag(content=SMART_PRIVACY_CSS)
                        snap2 = await snapshot_spa_dom(page)
                        screenshot_bytes2: bytes | None = None
                        with contextlib.suppress(Exception):
                            screenshot_bytes2 = await page.screenshot(
                                type="jpeg", quality=80, full_page=False
                            )
                        done_labels = [
                            str(item.get("label") or "").strip()
                            for item in (tour_res.get("executed") or [])
                            if isinstance(item, dict) and str(item.get("label") or "").strip()
                        ]
                        done_note = ", ".join(done_labels[:8])
                        follow_note = (
                            "Follow-up Round 2 on updated view: explore live preview/output, "
                            "switch remaining panels or sidebar tabs not yet shown"
                            + (f" (already done: {done_note})" if done_note else "")
                        )
                        focus2 = (
                            f"{focus.strip()}. {follow_note}"
                            if (focus and focus.strip())
                            else follow_note
                        )
                        plan2 = await plan_ai_tour(
                            snap2,
                            screenshot_bytes=screenshot_bytes2,
                            focus=focus2[:500],
                            max_steps=min(remaining_steps, 5),
                            playbook=playbook,
                            gemini_api_key=window.gemini_api_key,
                            tour_model=window.ai_tour_model,
                            tour_provider=window.ai_tour_provider,
                        )
                        if plan2.steps:
                            window.last_message = (
                                f"AI (vòng 2 · {plan2.planner_mode}) đang thao tác "
                                f"{len(plan2.steps)} bước tiếp theo trên Chrome…"
                            )
                            tour_res2 = await _run_plan_pass(plan2, snap2)
                            steps_r2 = len(tour_res2.get("executed") or [])
                            steps_done += steps_r2
                            window.ai_steps_completed += steps_r2
                            if plan2.summary and plan2.summary not in plan_summary:
                                plan_summary = f"{plan_summary} -> {plan2.summary}".strip(" ->")[
                                    :240
                                ]
                    except Exception as exc:  # noqa: BLE001
                        log.warning("AI tour vòng 2 bỏ qua do lỗi: %s", exc)

                if auto_stop and window.recorder is not None and window.recorder.active:
                    with contextlib.suppress(Exception):
                        await page.wait_for_timeout(1_200)

                tail = "đang hoàn tất video..." if auto_stop else "bạn có thể thao tác tiếp."
                window.last_message = f"AI đã hoàn thành {steps_done} bước khám phá; {tail}"
            finally:
                window.ai_tour_running = False

            if auto_stop and window.recorder is not None and window.recorder.active:
                stop_res = await self._stop_recording_locked(window)
                duration_s = float(stop_res.get("duration_s") or 0.0)
            elif window.recording_path and window.recording_path.is_file():
                duration_s = float(window.recording_duration_s or 0.0)

            clip_list = _clip_summaries(window.scene_clips)
            return {
                "summary": plan_summary,
                "planner_mode": planner_mode,
                "playbook": playbook_used,
                "steps_executed": steps_done,
                "captured_screenshots": len(window.screenshots),
                "has_recording": bool(window.recording_path and window.recording_path.is_file()),
                "recording": bool(window.recorder and window.recorder.active),
                "duration_s": round(duration_s, 2),
                "scene_clips_count": len(clip_list),
                "scene_clips": clip_list,
            }

        return self._submit(call, timeout=240.0)  # type: ignore[no-any-return]

    def capture_snapshot(
        self, key: str, *, label: str | None = None, privacy_blur: bool = True
    ) -> dict[str, Any]:
        async def call(_playwright: Playwright) -> dict[str, Any]:
            window = self._windows.get(key)
            if window is None:
                raise RuntimeError("cửa sổ trình duyệt không còn mở")
            page = self._active_page(window)
            window.opened = time.monotonic()
            window.privacy_blur = privacy_blur
            if privacy_blur:
                with contextlib.suppress(Exception):
                    await page.evaluate(PRIVACY_SCAN_JS)
                    await page.add_style_tag(content=SMART_PRIVACY_CSS)
            capture_dir = window.auth_dir / "captured-media"
            capture_dir.mkdir(parents=True, exist_ok=True)
            idx = len(window.screenshots) + 1
            filename = f"manual-{idx:02d}.png"
            target = capture_dir / filename
            await page.screenshot(path=str(target), full_page=False)
            clean_label = (label or "").strip() or f"Mốc giao diện {idx}"
            window.screenshots.append(
                {
                    "name": f"manual-{idx:02d}",
                    "filename": filename,
                    "path": str(target),
                    "label": clean_label,
                    "page_url": page.url,
                    "section_type": "features",
                }
            )
            visible = await extract_visible_text(page)
            if visible:
                window.collected_texts.append((f"Mốc: {clean_label} ({page.url})", visible))
            window.last_message = f"Đã chụp mốc: {clean_label}"
            return {
                "captured_screenshots": len(window.screenshots),
                "label": clean_label,
                "filename": filename,
            }

        return self._submit(call)  # type: ignore[no-any-return]

    def finish(self, key: str, state_path: Path) -> dict[str, Any]:
        async def call(_playwright: Playwright) -> dict[str, Any]:
            window = self._windows.get(key)
            if window is None:
                meta_path = state_path.parent / "captured-media" / "metadata.json"
                if state_path.is_file() and meta_path.is_file():
                    meta = json.loads(meta_path.read_text(encoding="utf-8"))
                    clip_list = (
                        _clip_summaries(meta["scene_clips"])
                        if isinstance(meta.get("scene_clips"), list)
                        else []
                    )
                    return {
                        "ok": True,
                        "final_url": str(meta.get("final_url") or ""),
                        "has_recording": bool(meta.get("has_recording")),
                        "captured_screenshots": len(meta.get("screenshots") or []),
                        "scene_clips_count": len(clip_list),
                        "scene_clips": clip_list,
                    }
                raise RuntimeError("cửa sổ đăng nhập không còn mở")

            if window.recorder is not None and window.recorder.active:
                await self._stop_recording_locked(window)

            page = self._active_page(window)
            if await page_has_login(page):
                return {
                    "ok": False,
                    "final_url": page.url,
                    "has_recording": False,
                    "captured_screenshots": 0,
                    "scene_clips_count": 0,
                    "scene_clips": [],
                }

            final_url, has_recording, shot_count = await self._persist_session_artifacts(
                window, page, state_path, capture_extra_shots=True
            )
            clip_list = _clip_summaries(window.scene_clips)
            await self._close(key, "closed")
            return {
                "ok": True,
                "final_url": final_url,
                "has_recording": has_recording,
                "captured_screenshots": shot_count,
                "scene_clips_count": len(clip_list),
                "scene_clips": clip_list,
            }

        return self._submit(call)  # type: ignore[no-any-return]

    def close(self, key: str) -> None:
        async def call(_playwright: Playwright) -> None:
            await self._close(key, "closed")

        self._submit(call)

    def shutdown(self) -> None:
        loop = self._loop
        stop_event = self._stop_event
        if loop is not None and stop_event is not None and not loop.is_closed():
            loop.call_soon_threadsafe(stop_event.set)
        self._thread.join(timeout=15)
