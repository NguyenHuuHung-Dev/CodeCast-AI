"""Cổng (port) của các bước nặng và adapter mặc định cho crawl.

Runner chỉ biết các Protocol này nên test bằng fake, không cần trình duyệt hay LLM. Provider đổi
chỉ sửa adapter (ADR-0005).
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import re
import shutil
import time
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Protocol
from urllib.parse import urljoin, urlparse

from worker.auth.tour import SMART_PRIVACY_CSS
from worker.m1.config import CrawlOptions, CrawlSettings
from worker.m1.crawl.content import content_hash, normalize_text
from worker.m1.crawl.errors import CrawlErrorCode
from worker.m1.crawl.fetcher import Crawl4AIFetcher
from worker.m1.crawl.firecrawl import (
    capture_screenshots_with_firecrawl,
    crawl_site_with_firecrawl,
    firecrawl_configured,
    should_retry_crawl_with_firecrawl,
    wrap_with_firecrawl_fallback,
)
from worker.m1.crawl.service import crawl_product
from worker.m1.crawl.store import LocalPageStore
from worker.m1.extract.service import ExtractError, extract_product
from worker.m1.llm import make_llm
from worker.m1.models import CrawlResult, PageRecord
from worker.m1.url import InvalidUrlError, normalize_page_url, normalize_product_url
from worker.m2.assets_match import classify_section
from worker.produce.config import ProduceConfig
from worker.produce.pipeline import produce


class StepError(Exception):
    """Lỗi của một bước. `retryable` quyết định runner xếp lại hàng hay đánh `failed`."""

    def __init__(
        self, message: str, *, retryable: bool = False, cost_breakdown: dict[str, Any] | None = None
    ) -> None:
        super().__init__(message)
        self.message = message
        self.retryable = retryable
        self.cost_breakdown = cost_breakdown or {}


@dataclass
class ExtractOutcome:
    data: dict[str, Any]  # product_knowledge.data (PKB v0.3)
    sources: list[dict[str, Any]]  # product_knowledge.sources
    cost_breakdown: dict[str, Any] = field(default_factory=dict)
    warnings: list[str] = field(default_factory=list)


class CrawlStep(Protocol):
    async def __call__(
        self, url: str, out_dir: Path, storage_state: Path | None = None
    ) -> CrawlResult:
        """Crawl `url`, ghi markdown vào `out_dir`. Lỗi crawl nằm trong `CrawlResult`."""
        ...


class ExtractStep(Protocol):
    async def __call__(self, crawl: CrawlResult, out_dir: Path) -> ExtractOutcome:
        """Dựng PKB v0.3 từ kết quả crawl. Lỗi thì raise `StepError`."""
        ...


class MediaStep(Protocol):
    async def __call__(
        self, url: str, out_dir: Path, storage_state: Path | None = None
    ) -> list[dict[str, Any]]:
        """Thu tư liệu có nguồn/quyền rõ; lỗi không được làm mất PKB đã crawl."""
        ...


def _crawl_result_from_authenticated_capture(
    url: str,
    captured_text: Path,
    out_dir: Path,
    settings: CrawlSettings,
) -> CrawlResult:
    """Đóng gói trực tiếp nội dung đã thu từ phiên đăng nhập Chrome thật thành `CrawlResult`.

    Phiên đăng nhập do chủ sở hữu trực tiếp mở và thao tác trên trình duyệt nên không chạy
    lại crawler công khai (tránh bị `robots_disallow` chặn ở đường dẫn sau đăng nhập như `/apps`).
    """
    t0 = time.monotonic()
    started_at = datetime.now(UTC).isoformat(timespec="milliseconds")
    try:
        root_url = normalize_product_url(url)
    except InvalidUrlError as exc:
        now = datetime.now(UTC).isoformat(timespec="milliseconds")
        return CrawlResult(
            status="failed",
            error_code=CrawlErrorCode.INVALID_URL,
            error_message=str(exc),
            retryable=False,
            root_url=url,
            started_at=started_at,
            finished_at=now,
            crawl_seconds=round(time.monotonic() - t0, 2),
        )

    raw_md = normalize_text(captured_text.read_text(encoding="utf-8"))
    if not raw_md.strip():
        now = datetime.now(UTC).isoformat(timespec="milliseconds")
        return CrawlResult(
            status="failed",
            error_code=CrawlErrorCode.NO_CONTENT,
            error_message="không có nội dung trang sau đăng nhập",
            retryable=False,
            root_url=root_url,
            started_at=started_at,
            finished_at=now,
            crawl_seconds=round(time.monotonic() - t0, 2),
        )

    final_url = root_url
    meta_file = captured_text.parent / "captured-media" / "metadata.json"
    if meta_file.is_file():
        try:
            meta = json.loads(meta_file.read_text(encoding="utf-8"))
            raw_final = meta.get("final_url") if isinstance(meta, dict) else None
            if isinstance(raw_final, str) and raw_final.strip():
                final_url = normalize_page_url(raw_final)
        except Exception:  # noqa: BLE001 - fallback về root_url nếu metadata lỗi
            final_url = root_url

    title = "Trang sản phẩm sau đăng nhập"
    stored = LocalPageStore(out_dir).save_page(
        source_id="src_01",
        url=root_url,
        page_type="other",
        fetched_at=started_at,
        raw_md=raw_md,
        fit_md=raw_md,
        title=title,
    )
    raw_hash = content_hash(raw_md)
    page = PageRecord(
        source_id="src_01",
        url=root_url,
        page_type="other",
        content_hash=raw_hash,
        fetched_at=started_at,
        region=settings.region,
        locale=settings.locale,
        raw_path=stored.raw_path,
        fit_path=stored.fit_path,
        raw_hash=raw_hash,
        fit_hash=raw_hash,
        final_url=final_url,
        score=100,
        found_via="home",
        http_status=200,
        robots_rule="authenticated_session",
        raw_chars=len(raw_md),
        fit_chars=len(raw_md),
        title=title,
    )
    return CrawlResult(
        status="completed",
        root_url=root_url,
        pages=[page],
        pages_found=1,
        pages_used=1,
        started_at=started_at,
        finished_at=datetime.now(UTC).isoformat(timespec="milliseconds"),
        crawl_seconds=round(time.monotonic() - t0, 2),
    )


class Crawl4AICrawlStep:
    """Adapter mặc định: `crawl_product` của M1 với Crawl4AI. Cần `playwright install chromium`."""

    def __init__(self, settings: CrawlSettings | None = None) -> None:
        self._settings = settings or CrawlSettings.from_env()

    async def __call__(
        self, url: str, out_dir: Path, storage_state: Path | None = None
    ) -> CrawlResult:
        captured_text = storage_state.parent / "authenticated-page.txt" if storage_state else None
        if captured_text is not None and captured_text.is_file():
            return _crawl_result_from_authenticated_capture(
                url, captured_text, out_dir, self._settings
            )
        store = LocalPageStore(out_dir)
        async with Crawl4AIFetcher(self._settings, storage_state) as raw_fetcher:
            fetcher = wrap_with_firecrawl_fallback(raw_fetcher, self._settings)
            result = await crawl_product(
                url,
                CrawlOptions(),
                fetcher,
                store,
                settings=self._settings,
            )
        if should_retry_crawl_with_firecrawl(result):
            rescued = await crawl_site_with_firecrawl(
                url,
                store,
                self._settings,
                options=CrawlOptions(),
            )
            if rescued is not None:
                return rescued
        return result


class GeminiExtractStep:
    """Adapter mặc định: `extract_product` của M1 (1 lời gọi LLM), provider theo
    `LLM_EXTRACT_PROVIDER` (fallback `LLM_PROVIDER`)."""

    async def __call__(self, crawl: CrawlResult, out_dir: Path) -> ExtractOutcome:
        try:
            llm = make_llm(role="extract")
        except ValueError as e:  # cấu hình LLM sai (vd. fixture thiếu đường dẫn): không retry
            raise StepError(f"cấu hình LLM không hợp lệ: {e}") from e
        try:
            res = await extract_product(crawl, LocalPageStore(out_dir), llm)
        except ExtractError as e:
            raise StepError(
                e.message, retryable=e.retryable, cost_breakdown=e.cost_breakdown
            ) from e
        return ExtractOutcome(
            data=res.data,
            sources=res.sources,
            cost_breakdown=res.cost_breakdown,
            warnings=res.warnings,
        )


class HomepageCaptureStep:
    """Thu ảnh theo từng section (có gắn nhãn ngữ nghĩa) và clip thao tác tách riêng theo trang."""

    _COOKIE_SELECTORS = (
        "button:has-text('Accept All')",
        "button:has-text('Accept all')",
        "button:has-text('Reject Non-Essential')",
        "button:has-text('Reject all')",
        "button:has-text('Chấp nhận')",
        "button[aria-label='Close']",
    )
    _PRIVACY_CSS = SMART_PRIVACY_CSS
    _CURSOR_JS = """() => {
      if (document.querySelector('#__p1_agent_cursor')) return;
      const cursor = document.createElement('div');
      cursor.id = '__p1_agent_cursor';
      cursor.style.cssText = 'position:fixed;z-index:2147483647;'
        + 'width:24px;height:24px;border:3px solid #7c3aed;border-radius:50%;'
        + 'box-shadow:0 0 0 7px rgba(124,58,237,.22);pointer-events:none;'
        + 'left:50%;top:50%;transition:left .35s ease,top .35s ease';
      document.documentElement.appendChild(cursor);
    }"""
    _VIEWPORT_TEXT_JS = """() => {
      const vh = window.innerHeight || 720;
      const parts = [];
      const seen = new Set();
      const els = document.querySelectorAll('h1, h2, h3, h4, p, li, button, a');
      for (const el of els) {
        const rect = el.getBoundingClientRect();
        if (rect.width < 12 || rect.height < 8) continue;
        if (rect.bottom < 0 || rect.top > vh) continue;
        const txt = (el.innerText || '').replace(/\\s+/g, ' ').trim();
        if (!txt || txt.length < 3 || seen.has(txt)) continue;
        seen.add(txt);
        parts.push(txt);
        if (parts.join(' | ').length >= 240) break;
      }
      return parts.join(' | ').slice(0, 220);
    }"""

    @classmethod
    async def _dismiss_cookies(cls, page: Any) -> None:
        for cookie_sel in cls._COOKIE_SELECTORS:
            try:
                btn = page.locator(cookie_sel).first
                if await btn.is_visible(timeout=450):
                    await btn.click(timeout=1_500)
                    await page.wait_for_timeout(350)
                    break
            except Exception:
                continue

    @classmethod
    async def _viewport_text(cls, page: Any) -> str:
        try:
            raw = await page.evaluate(cls._VIEWPORT_TEXT_JS)
            return " ".join(str(raw or "").split())[:220]
        except Exception:
            return ""

    @staticmethod
    async def _find_section_y(page: Any, pattern: str) -> int | None:
        try:
            y = await page.evaluate(
                """(pat) => {
                  const re = new RegExp(pat, 'i');
                  const docH = Math.max(document.body.scrollHeight, 720);
                  const nodes = document.querySelectorAll(
                    'section, [id], h1, h2, h3'
                  );
                  for (const el of nodes) {
                    const idCls = ((el.id || '') + ' ' + (el.className || '')).toString();
                    const txt = (el.innerText || '').slice(0, 140);
                    if (!re.test(idCls) && !re.test(txt)) continue;
                    const rect = el.getBoundingClientRect();
                    if (rect.width < 40 || rect.height < 16) continue;
                    const absY = Math.round(rect.top + window.scrollY);
                    if (absY < 160 || absY > docH - 220) continue;
                    return Math.max(0, absY - 40);
                  }
                  return null;
                }""",
                pattern,
            )
            return int(y) if isinstance(y, (int, float)) else None
        except Exception:
            return None

    async def __call__(
        self, url: str, out_dir: Path, storage_state: Path | None = None
    ) -> list[dict[str, Any]]:
        try:
            return await self._capture_playwright(url, out_dir, storage_state)
        except Exception:
            if storage_state is None and firecrawl_configured():
                fc_captured = await capture_screenshots_with_firecrawl(url, out_dir / "media")
                if fc_captured:
                    return self._assets(fc_captured, [])
            raise

    async def _capture_playwright(
        self, url: str, out_dir: Path, storage_state: Path | None = None
    ) -> list[dict[str, Any]]:
        from PIL import Image, ImageStat
        from playwright.async_api import async_playwright

        media = out_dir / "media"
        media.mkdir(parents=True, exist_ok=True)
        captured: list[tuple[str, Path, dict[str, Any]]] = []
        recordings: list[tuple[str, Path, dict[str, Any]]] = []
        seen: set[str] = set()
        captured_dir = storage_state.parent / "captured-media" if storage_state else None
        meta_data: dict[str, Any] = {}
        meta_shots: dict[str, dict[str, Any]] = {}
        if captured_dir is not None and captured_dir.is_dir():
            meta_file = captured_dir / "metadata.json"
            if meta_file.is_file():
                try:
                    loaded_meta = json.loads(meta_file.read_text(encoding="utf-8"))
                    if isinstance(loaded_meta, dict):
                        meta_data = loaded_meta
                        for shot_entry in loaded_meta.get("screenshots") or []:
                            if isinstance(shot_entry, dict) and shot_entry.get("filename"):
                                meta_shots[str(shot_entry["filename"])] = shot_entry
                except Exception:
                    meta_data = {}

            for source in sorted(captured_dir.glob("*.png")):
                target = media / f"homepage-{source.stem}.png"
                shutil.copy2(source, target)
                with Image.open(target) as image:
                    stat = ImageStat.Stat(image.convert("RGB"))
                variance = sum(stat.var) / len(stat.var)
                digest = hashlib.sha256(target.read_bytes()).hexdigest()
                if variance < 4 or digest in seen:
                    target.unlink(missing_ok=True)
                    continue
                seen.add(digest)
                hint = source.stem.replace("owner-", "")
                shot_meta = meta_shots.get(source.name) or {}
                shot_url = str(shot_meta.get("page_url") or url)
                sec_type, sec_label = classify_section(url=shot_url, position_hint=hint)
                if shot_meta.get("section_type"):
                    sec_type = str(shot_meta["section_type"])
                if shot_meta.get("label"):
                    sec_label = str(shot_meta["label"])
                shot_meta_payload: dict[str, Any] = {
                    "section_type": sec_type,
                    "label": sec_label,
                    "page_url": shot_url,
                    "visible_text": "",
                }
                if shot_meta.get("zone"):
                    shot_meta_payload["zone"] = str(shot_meta["zone"])
                if shot_meta.get("scene_role"):
                    shot_meta_payload["scene_role"] = str(shot_meta["scene_role"])
                captured.append((source.stem, target, shot_meta_payload))

            for raw_name in ("raw-walkthrough.mp4", "raw-walkthrough.webm"):
                src_video = captured_dir / raw_name
                if src_video.is_file() and src_video.stat().st_size > 10_000:
                    target_video = media / f"browser-agent-guided{src_video.suffix.lower()}"
                    shutil.copy2(src_video, target_video)
                    recordings.append(
                        (
                            "guided",
                            target_video,
                            {
                                "section_type": "hero",
                                "label": "Video thô thao tác thực tế (Chrome)",
                                "page_url": str(meta_data.get("final_url") or url),
                                "visible_text": "",
                            },
                        )
                    )
                    break

            for raw_clip in meta_data.get("scene_clips") or []:
                if not isinstance(raw_clip, dict):
                    continue
                clip_name = str(raw_clip.get("name") or raw_clip.get("id") or "").strip()
                if not clip_name:
                    continue
                sec_type = str(raw_clip.get("section_type") or "demo")
                clip_label = str(raw_clip.get("label") or clip_name)
                clip_url = str(raw_clip.get("page_url") or meta_data.get("final_url") or url)
                scene_role = str(raw_clip.get("scene_role") or "feature_action")
                zone = str(raw_clip.get("zone") or "main")
                zoom_mode = str(raw_clip.get("zoom_mode") or "none")
                dur_s = round(float(raw_clip.get("duration_s") or 0.0), 3)

                vid_rel = str(raw_clip.get("video_filename") or "").strip()
                vid_src = (
                    captured_dir / vid_rel
                    if vid_rel
                    else Path(str(raw_clip.get("video_path") or ""))
                )
                if vid_src.is_file() and vid_src.stat().st_size > 5_000:
                    target_clip_mp4 = media / f"browser-agent-{clip_name}.mp4"
                    shutil.copy2(vid_src, target_clip_mp4)
                    recordings.append(
                        (
                            clip_name,
                            target_clip_mp4,
                            {
                                "section_type": sec_type,
                                "label": clip_label,
                                "page_url": clip_url,
                                "visible_text": "",
                                "scene_role": scene_role,
                                "zone": zone,
                                "zoom_mode": zoom_mode,
                                "duration_s": dur_s,
                                "is_sliced_clip": True,
                            },
                        )
                    )

                img_rel = str(raw_clip.get("image_filename") or "").strip()
                img_src = (
                    captured_dir / img_rel
                    if img_rel
                    else Path(str(raw_clip.get("image_path") or ""))
                )
                if img_src.is_file() and img_src.stat().st_size > 1_000:
                    target_clip_png = media / f"homepage-{clip_name}.png"
                    shutil.copy2(img_src, target_clip_png)
                    with Image.open(target_clip_png) as image:
                        stat = ImageStat.Stat(image.convert("RGB"))
                    variance = sum(stat.var) / len(stat.var)
                    digest = hashlib.sha256(target_clip_png.read_bytes()).hexdigest()
                    if variance < 4 or digest in seen:
                        target_clip_png.unlink(missing_ok=True)
                    else:
                        seen.add(digest)
                        captured.append(
                            (
                                clip_name,
                                target_clip_png,
                                {
                                    "section_type": sec_type,
                                    "label": clip_label,
                                    "page_url": clip_url,
                                    "visible_text": "",
                                    "scene_role": scene_role,
                                    "zone": zone,
                                    "zoom_mode": zoom_mode,
                                    "paired_clip_id": f"crawl:screen-recording:{clip_name}",
                                },
                            )
                        )

            if storage_state is not None and (
                recordings or (captured and bool(meta_data.get("skip_headless_recapture")))
            ):
                return self._assets(captured, recordings)

        pricing_page_url: str | None = None
        pricing_section_y: int | None = None
        storage_arg = str(storage_state) if storage_state is not None else None

        async with async_playwright() as playwright:
            browser = await playwright.chromium.launch(headless=True)
            try:
                # 1. Context tĩnh (không quay video) để chụp ảnh sạch theo từng vùng/section.
                shot_context = await browser.new_context(
                    viewport={"width": 1280, "height": 720},
                    storage_state=storage_arg,
                )
                page = await shot_context.new_page()
                response = await page.goto(url, wait_until="domcontentloaded", timeout=45_000)
                if response is not None and response.status in {401, 403}:
                    raise RuntimeError(f"trang yêu cầu đăng nhập (HTTP {response.status})")
                try:
                    await page.wait_for_load_state("networkidle", timeout=10_000)
                except Exception:
                    pass
                await page.wait_for_timeout(1_600)
                if await page.locator("input[type=password]:visible").count() > 0:
                    raise RuntimeError("phiên đăng nhập chưa hợp lệ hoặc đã hết hạn")
                await self._dismiss_cookies(page)
                body_text = (await page.locator("body").inner_text()).strip()
                if len(body_text) < 20:
                    raise RuntimeError("trang không hiển thị đủ nội dung để làm tư liệu")
                await page.add_style_tag(content=self._PRIVACY_CSS)

                async def _snap(
                    name: str,
                    filename: str,
                    *,
                    page_url: str,
                    label_hint: str = "",
                    position_hint: str = "",
                    force_section: str = "",
                ) -> None:
                    target = media / filename
                    await page.screenshot(path=str(target), full_page=False)
                    with Image.open(target) as image:
                        stat = ImageStat.Stat(image.convert("RGB"))
                    variance = sum(stat.var) / len(stat.var)
                    digest = hashlib.sha256(target.read_bytes()).hexdigest()
                    if variance < 4 or digest in seen:
                        target.unlink(missing_ok=True)
                        return
                    seen.add(digest)
                    vtext = await self._viewport_text(page)
                    sec_type, sec_label = classify_section(
                        url=page_url,
                        label=label_hint,
                        visible_text=vtext,
                        position_hint=position_hint,
                    )
                    if force_section:
                        sec_type = force_section
                    captured.append(
                        (
                            name,
                            target,
                            {
                                "section_type": sec_type,
                                "label": label_hint or sec_label,
                                "page_url": page_url,
                                "visible_text": vtext,
                            },
                        )
                    )

                height = int(await page.evaluate("Math.max(document.body.scrollHeight, 720)"))
                # Giữ đủ top / middle / bottom (footer được giữ nguyên và gắn nhãn footer rõ ràng).
                positions = [
                    ("top", 0),
                    ("middle", max(0, height // 2 - 360)),
                    ("bottom", max(0, height - 720)),
                ]
                for pos_name, y in positions:
                    await page.evaluate("y => window.scrollTo(0, y)", y)
                    await page.wait_for_timeout(650)
                    await _snap(
                        pos_name,
                        f"homepage-{pos_name}.png",
                        page_url=page.url,
                        position_hint=pos_name,
                    )

                # Quét thêm section bảng giá / tính năng ngay trên trang chủ (nếu có).
                pricing_section_y = await self._find_section_y(
                    page, r"pricing|bảng giá|chi phí|\bplans?\b|gói dịch vụ"
                )
                if pricing_section_y is not None:
                    await page.evaluate("y => window.scrollTo(0, y)", pricing_section_y)
                    await page.wait_for_timeout(650)
                    await _snap(
                        "section-pricing",
                        "homepage-section-pricing.png",
                        page_url=page.url,
                        label_hint="Bảng giá & chi phí",
                        force_section="pricing",
                    )

                features_section_y = await self._find_section_y(
                    page, r"features?|tính năng|how it works|cách hoạt động"
                )
                if features_section_y is not None:
                    await page.evaluate("y => window.scrollTo(0, y)", features_section_y)
                    await page.wait_for_timeout(650)
                    await _snap(
                        "section-features",
                        "homepage-section-features.png",
                        page_url=page.url,
                        label_hint="Tính năng sản phẩm",
                        force_section="features",
                    )

                raw_links = await page.locator("a[href]:visible").evaluate_all(
                    """els => els.slice(0, 120).map(el => ({
                      href: el.getAttribute('href') || '',
                      label: (el.innerText || el.getAttribute('aria-label') || '').trim()
                    }))"""
                )
                base_host = urlparse(page.url).netloc
                blocked_tokens = (
                    "logout",
                    "sign out",
                    "delete",
                    "remove",
                    "checkout",
                    "payment",
                    "purchase",
                    "buy",
                    "cart",
                    "đăng xuất",
                    "xóa",
                    "mua",
                    "thanh toán",
                )
                priority_tokens = (
                    "pricing",
                    "bảng giá",
                    "feature",
                    "tính năng",
                    "product",
                    "sản phẩm",
                    "demo",
                    "tool",
                    "dashboard",
                    "lesson",
                    "course",
                    "about",
                )
                navigation: list[tuple[int, str, str]] = []
                visited_urls = {page.url.rstrip("/")}
                for item in raw_links:
                    href = str(item.get("href") or "").strip()
                    label = str(item.get("label") or "").strip()
                    if not href or href.startswith(("#", "javascript:", "mailto:", "tel:")):
                        continue
                    absolute = urljoin(page.url, href)
                    parsed = urlparse(absolute)
                    haystack = f"{parsed.path} {label}".lower()
                    if (
                        parsed.scheme not in {"http", "https"}
                        or parsed.netloc != base_host
                        or any(token in haystack for token in blocked_tokens)
                        or absolute.rstrip("/") in visited_urls
                    ):
                        continue
                    score = sum(1 for token in priority_tokens if token in haystack)
                    if "pricing" in haystack or "bảng giá" in haystack:
                        score += 2
                    navigation.append((score, absolute, label))
                    visited_urls.add(absolute.rstrip("/"))
                navigation.sort(key=lambda item: (-item[0], len(urlparse(item[1]).path)))
                for nav_index, (_score, target_url, label) in enumerate(navigation[:4], start=1):
                    try:
                        response = await page.goto(
                            target_url, wait_until="domcontentloaded", timeout=20_000
                        )
                        if response is not None and response.status >= 400:
                            continue
                        await page.wait_for_timeout(900)
                        if await page.locator("input[type=password]:visible").count() > 0:
                            continue
                        body = (await page.locator("body").inner_text()).strip()
                        if len(body) < 40:
                            continue
                        await page.add_style_tag(content=self._PRIVACY_CSS)
                        slug = re.sub(
                            r"[^a-z0-9]+", "-", (label or urlparse(target_url).path).lower()
                        )
                        slug = slug.strip("-")[:36] or f"page-{nav_index}"
                        nav_sec, nav_label = classify_section(url=target_url, label=label)
                        if nav_sec == "pricing" and pricing_page_url is None:
                            pricing_page_url = target_url
                        await _snap(
                            f"tab-{nav_index}-{slug}",
                            f"navigation-{nav_index}-{slug}.png",
                            page_url=page.url,
                            label_hint=label or nav_label,
                        )
                    except Exception:
                        continue
                await shot_context.close()

                # 2. Clip thao tác vùng đầu & tính năng trang chủ (không nhảy xuống footer).
                video_dir = media / "browser-agent-video"
                rec_context = await browser.new_context(
                    viewport={"width": 1280, "height": 720},
                    storage_state=storage_arg,
                    record_video_dir=str(video_dir),
                    record_video_size={"width": 1280, "height": 720},
                )
                rec_page = await rec_context.new_page()
                await rec_page.goto(url, wait_until="domcontentloaded", timeout=35_000)
                await rec_page.wait_for_timeout(900)
                await self._dismiss_cookies(rec_page)
                await rec_page.add_style_tag(content=self._PRIVACY_CSS)
                await rec_page.evaluate(self._CURSOR_JS)
                rec_height = int(
                    await rec_page.evaluate("Math.max(document.body.scrollHeight, 720)")
                )
                await rec_page.evaluate(
                    """() => { const c=document.querySelector('#__p1_agent_cursor');
                    if(c){c.style.left='24%';c.style.top='32%';} }"""
                )
                await rec_page.wait_for_timeout(1_100)
                guided_vtext = await self._viewport_text(rec_page)
                # Chỉ cuộn tối đa 42% chiều cao trang để giữ khung hình ở vùng hero/tính năng.
                safe_scroll = max(320, min(820, int(rec_height * 0.42)))
                if rec_height > 900:
                    await rec_page.mouse.wheel(0, safe_scroll)
                    await rec_page.evaluate(
                        """() => { const c=document.querySelector('#__p1_agent_cursor');
                        if(c){c.style.left='68%';c.style.top='52%';} }"""
                    )
                    await rec_page.wait_for_timeout(1_400)
                video = rec_page.video
                await rec_context.close()
                if video is not None:
                    recorded = Path(await video.path())
                    if recorded.is_file() and recorded.stat().st_size > 10_000:
                        target = media / "browser-agent-guided.webm"
                        shutil.move(str(recorded), target)
                        recordings.append(
                            (
                                "guided",
                                target,
                                {
                                    "section_type": "hero",
                                    "label": "Clip thao tác (Trang chủ & tính năng)",
                                    "page_url": url,
                                    "visible_text": guided_vtext,
                                },
                            )
                        )

                # 3. Nếu website có trang/vùng Bảng giá riêng, quay thêm clip Bảng giá độc lập.
                if pricing_page_url or pricing_section_y is not None:
                    try:
                        p_dir = media / "browser-agent-pricing-video"
                        p_ctx = await browser.new_context(
                            viewport={"width": 1280, "height": 720},
                            storage_state=storage_arg,
                            record_video_dir=str(p_dir),
                            record_video_size={"width": 1280, "height": 720},
                        )
                        p_page = await p_ctx.new_page()
                        target_pricing_url = pricing_page_url or url
                        await p_page.goto(
                            target_pricing_url, wait_until="domcontentloaded", timeout=25_000
                        )
                        await p_page.wait_for_timeout(800)
                        await self._dismiss_cookies(p_page)
                        await p_page.add_style_tag(content=self._PRIVACY_CSS)
                        if pricing_page_url is None and pricing_section_y is not None:
                            await p_page.evaluate("y => window.scrollTo(0, y)", pricing_section_y)
                            await p_page.wait_for_timeout(500)
                        await p_page.evaluate(self._CURSOR_JS)
                        await p_page.evaluate(
                            """() => { const c=document.querySelector('#__p1_agent_cursor');
                            if(c){c.style.left='30%';c.style.top='45%';} }"""
                        )
                        await p_page.wait_for_timeout(1_200)
                        pricing_vtext = await self._viewport_text(p_page)
                        await p_page.evaluate(
                            """() => { const c=document.querySelector('#__p1_agent_cursor');
                            if(c){c.style.left='68%';c.style.top='52%';} }"""
                        )
                        await p_page.wait_for_timeout(1_200)
                        p_video = p_page.video
                        await p_ctx.close()
                        if p_video is not None:
                            p_recorded = Path(await p_video.path())
                            if p_recorded.is_file() and p_recorded.stat().st_size > 10_000:
                                p_target = media / "browser-agent-pricing.webm"
                                shutil.move(str(p_recorded), p_target)
                                recordings.append(
                                    (
                                        "pricing",
                                        p_target,
                                        {
                                            "section_type": "pricing",
                                            "label": "Clip bảng giá & chi phí",
                                            "page_url": target_pricing_url,
                                            "visible_text": pricing_vtext,
                                        },
                                    )
                                )
                    except Exception:
                        pass
            finally:
                await browser.close()
        if not captured and not recordings:
            raise RuntimeError("ảnh chụp trang sản phẩm bị trắng hoặc trùng hoàn toàn")
        return self._assets(captured, recordings)

    @staticmethod
    def _assets(captured: list[Any], recordings: list[Any] | None = None) -> list[dict[str, Any]]:
        def _unpack(entry: Any) -> tuple[str, Path, dict[str, Any]]:
            if len(entry) == 3:
                name, target, meta = entry
                return str(name), target, dict(meta or {})
            name, target = entry
            return str(name), target, {}

        extra_keys = (
            "section_type",
            "label",
            "page_url",
            "visible_text",
            "scene_role",
            "zone",
            "zoom_mode",
            "duration_s",
            "is_sliced_clip",
            "paired_clip_id",
        )
        assets: list[dict[str, Any]] = []
        for entry in captured:
            name, target, meta = _unpack(entry)
            item: dict[str, Any] = {
                "asset_id": f"crawl:screenshot:{name}",
                "kind": "screenshot",
                "path": str(target.resolve()),
                "allowed_use": ["internal_demo"],
                "rights_basis": (
                    "Ảnh chụp từ URL do owner cung cấp; chỉ dùng demo nội bộ, "
                    "phát hành công khai cần xác nhận quyền."
                ),
            }
            for key in extra_keys:
                if key in meta and meta[key] not in (None, ""):
                    item[key] = meta[key]
            assets.append(item)

        for entry in recordings or []:
            name, target, meta = _unpack(entry)
            item = {
                "asset_id": f"crawl:screen-recording:{name}",
                "kind": "screen_recording",
                "path": str(target.resolve()),
                "allowed_use": ["internal_demo"],
                "rights_basis": (
                    "Clip thao tác đọc-only trên URL do owner cung cấp; không chứa thao tác ghi, "
                    "phát hành công khai cần owner xác nhận quyền và kiểm tra dữ liệu riêng tư."
                ),
            }
            for key in extra_keys:
                if key in meta and meta[key] not in (None, ""):
                    item[key] = meta[key]
            assets.append(item)
        return assets


@dataclass
class VideoRequest:
    script: dict[str, Any]  # script_revisions.content (đã duyệt)
    m2_input: dict[str, Any]  # input M2 dựng lại từ PKB đã duyệt + `report["input"]` của revision
    assets_path: Path  # assets.json (bảng asset_id → file, TẠM THỜI trên máy render)
    out_dir: Path
    mode: str = "preview"  # preview = `-q draft`, final = `-q looks`
    ratios: tuple[str, ...] = ("16:9", "9:16")


@dataclass
class VideoOutcome:
    manifest: dict[str, Any]  # vào generation_jobs.result_manifest
    warnings: list[str] = field(default_factory=list)


class VideoStep(Protocol):
    async def __call__(self, req: VideoRequest) -> VideoOutcome:
        """Dựng MP4 từ kịch bản đã duyệt. Không ra MP4 nào thì raise `StepError`."""
        ...


def video_manifest(report: dict[str, Any], report_path: Path) -> dict[str, Any]:
    """Phần `render_report.json` đủ để đọc kết quả mà không mở file (đường dẫn, độ dài, mốc)."""
    return {
        "status": report["status"],  # completed | out_of_range
        "mode": report["mode"],
        "ratios": report["ratios"],
        "target_s": report.get("target_s"),
        "actual_s": report.get("actual_s"),
        "outputs": [
            {
                k: o.get(k)
                for k in ("ratio", "ok", "mp4", "duration_s", "size", "duration_check", "error")
            }
            for o in report.get("outputs", [])
        ],
        "warnings": report.get("warnings", []),
        "timings_s": report.get("timings_s"),
        "report_path": str(report_path),
    }


class ProduceVideoStep:
    """Adapter mặc định: `worker.produce.produce` (P1-08/P1-09). TTS VieNeu và HyperFrames chạy
    cục bộ qua venv của spike (biến `PRODUCE_*`), nên runner này chỉ chạy trên máy render."""

    def __init__(self, cfg: ProduceConfig | None = None) -> None:
        self._cfg = cfg

    async def __call__(self, req: VideoRequest) -> VideoOutcome:
        inputs = req.out_dir / "inputs"
        inputs.mkdir(parents=True, exist_ok=True)
        script_path, input_path = inputs / "script.json", inputs / "input.json"
        script_path.write_text(json.dumps(req.script, ensure_ascii=False), encoding="utf-8")
        input_path.write_text(json.dumps(req.m2_input, ensure_ascii=False), encoding="utf-8")
        res = await asyncio.to_thread(
            produce,
            script_path,
            input_path,
            req.assets_path,
            req.out_dir,
            mode=req.mode,
            ratios=req.ratios,
            cfg=self._cfg,
        )
        if not res.ok:
            err = res.report.get("error") or {}
            raise StepError(
                f"{err.get('code', 'produce_failed')}: {err.get('message', 'không dựng được MP4')}"
                f" (xem {res.report_path})"
            )
        return VideoOutcome(
            manifest=video_manifest(res.report, res.report_path),
            warnings=list(res.report.get("warnings", [])),
        )
