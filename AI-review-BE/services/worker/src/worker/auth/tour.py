"""AI UI Tour (hỗ trợ Gemini Vision), con trỏ Trusted-Types-safe và quay CDP screencast 1:1.

Lập kế hoạch tương tác (Vision + DOM) TRƯỚC khi bấm máy quay để tránh khoảng chết đầu clip,
dùng con trỏ SVG thuần DOM (không `innerHTML` nên không bị Trusted Types CSP chặn) và
nén screencast ở tốc độ thực 1:1.
"""

from __future__ import annotations

import asyncio
import base64
import contextlib
import io
import json
import logging
import re
import shutil
import subprocess
import time
from collections.abc import Callable
from concurrent.futures import Future, ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal
from urllib.parse import urlparse

from google import genai
from google.genai import types
from playwright.async_api import BrowserContext, CDPSession, Page
from pydantic import BaseModel, Field, ValidationError

from worker.auth.playbooks import (
    PLAYBOOKS,
    TourPlaybook,
    TourPlaybookId,
    build_tour_system_prompt,
    resolve_playbook,
)
from worker.auth.slicer import TourSegmentMarker, infer_scene_role, infer_zone_from_bbox
from worker.m1.llm import make_llm

log = logging.getLogger("worker.auth.tour")

SMART_PRIVACY_CSS = (
    'input[type="password"], [data-private], [class*="avatar"], [class*="email"], '
    '[aria-label*="api key" i], [data-testid*="api-key" i], '
    'img[src*="googleusercontent.com"], [data-cc-private="1"]'
    "{filter:blur(10px)!important}"
)

PRIVACY_SCAN_JS = """
(() => {
  const emailRe = /[A-Za-z0-9._%+-]+@(?:[A-Za-z0-9.-]+\\.[A-Za-z]{2,}|g(?:mail)?\\.{0,3})/i;
  const nodes = document.querySelectorAll('span, div, p, a, button, strong, small');
  for (const el of nodes) {
    if (el.children.length > 2) continue;
    const tag = el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BODY' || tag === 'HTML') continue;
    const txt = (el.innerText || '').trim();
    if (txt && txt.length <= 64 && emailRe.test(txt)) {
      el.setAttribute('data-cc-private', '1');
    }
    const al = el.getAttribute('aria-label') || '';
    if (al && al.length <= 96 && emailRe.test(al)) {
      el.setAttribute('data-cc-private', '1');
    }
  }
  for (const img of document.querySelectorAll('img')) {
    const src = img.getAttribute('src') || '';
    const alt = img.getAttribute('alt') || '';
    if (
      src.includes('googleusercontent.com')
      || /avatar|profile/i.test(alt)
    ) {
      img.setAttribute('data-cc-private', '1');
    }
  }
})();
"""

# Thuần createElementNS + Web Animations API — hoàn toàn không dùng innerHTML để tương thích
# Trusted Types CSP trên Google AI Studio và các ứng dụng Angular/Google.
INTERACTIVE_CURSOR_JS = """
(() => {
  const ID = '__codecast_cursor';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const moveCursor = (x, y) => {
    const el = document.getElementById(ID);
    if (el) {
      el.style.transform = `translate(${x - 4}px,${y - 3}px)`;
    }
    try { sessionStorage.setItem('__cc_cursor', JSON.stringify([x, y])); } catch (e) {}
  };

  const spawnRipple = (x, y) => {
    const r = document.createElement('div');
    r.style.cssText = `position:fixed;left:${x - 20}px;top:${y - 20}px;`
      + 'width:40px;height:40px;border-radius:50%;'
      + 'background:rgba(59,130,246,.42);border:2.5px solid rgba(37,99,235,.92);'
      + 'z-index:2147483646;pointer-events:none;transform:scale(0.3);opacity:0.95';
    document.documentElement.appendChild(r);
    if (typeof r.animate === 'function') {
      const anim = r.animate(
        [
          { transform: 'scale(0.28)', opacity: 0.92 },
          { transform: 'scale(2.15)', opacity: 0 }
        ],
        { duration: 440, easing: 'ease-out', fill: 'forwards' }
      );
      anim.onfinish = () => r.remove();
    }
    setTimeout(() => r.remove(), 520);
  };

  window.__ccMoveCursor = moveCursor;
  window.__ccClickRipple = spawnRipple;

  const mount = () => {
    if (document.getElementById(ID)) return;
    const c = document.createElement('div');
    c.id = ID;
    c.style.cssText = 'position:fixed;left:0;top:0;width:30px;height:30px;z-index:2147483647;'
      + 'pointer-events:none;will-change:transform;transition:transform 70ms ease-out;'
      + 'filter:drop-shadow(0 2px 4px rgba(0,0,0,.45))';
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', '30');
    svg.setAttribute('height', '30');
    svg.setAttribute('viewBox', '0 0 24 24');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', 'M3 2l7 19 2.8-7.7L21 11z');
    path.setAttribute('fill', '#111827');
    path.setAttribute('stroke', '#ffffff');
    path.setAttribute('stroke-width', '2');
    path.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(path);
    c.appendChild(svg);
    document.documentElement.appendChild(c);

    let pos = [240, 180];
    try {
      const saved = JSON.parse(sessionStorage.getItem('__cc_cursor') || 'null');
      if (Array.isArray(saved) && saved.length === 2) pos = saved;
    } catch (e) {}
    moveCursor(pos[0], pos[1]);

    if (!window.__ccCursorEventsBound) {
      window.__ccCursorEventsBound = true;
      window.addEventListener('mousemove', (e) => {
        moveCursor(e.clientX, e.clientY);
      }, true);
      window.addEventListener('mousedown', (e) => {
        moveCursor(e.clientX, e.clientY);
        spawnRipple(e.clientX, e.clientY);
      }, true);
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
})();
"""

_ASCII_BLOCKED_RE = re.compile(
    r"\b("
    r"logout|sign[\s_-]*out|signout|delete|remove|billing|payment|checkout|"
    r"purchase|buy|revoke|reset|deactivate|upgrade|pay|publish"
    r")\b",
    re.IGNORECASE,
)
_PHRASE_BLOCKED_RE = re.compile(
    r"create[\s_-]*api[\s_-]*key|copy[\s_-]*(?:api[\s_-]*)?key|close[\s_-]*account|"
    r"send[\s_-]*(?:money|payment|email|invite)|"
    r"submit[\s_-]*(?:order|payment|billing|invoice|form)|"
    r"đăng\s*xuất|thanh\s*toán|(?:^|[^\w])(?:xóa|xoá|mua)(?:$|[^\w])",
    re.IGNORECASE,
)

BLOCKED_ACTION_PATTERNS: tuple[re.Pattern[str], ...] = (
    _ASCII_BLOCKED_RE,
    _PHRASE_BLOCKED_RE,
)

_SUBMIT_ACTION_RE = re.compile(r"(?:\b(?:send|submit)\b|\bgửi\b)", re.IGNORECASE)
_PROMPT_SUBMIT_RE = re.compile(
    r"(?:\b(?:run|send|submit|ask|generate)\b|\bgửi\b|\bchạy\b)",
    re.IGNORECASE,
)

ALLOWED_PRESS_KEYS: frozenset[str] = frozenset(
    {"Escape", "Tab", "ArrowDown", "ArrowUp", "Enter", "Control+Enter"}
)


def is_prompt_submit_control(text: str, selector: str = "") -> bool:
    """Nhận diện nút Gửi / Run / Send an toàn ngay sau khi nhập thử prompt."""
    haystack = " ".join(part for part in (text, selector) if part).strip()
    if not haystack or not is_safe_element(text, selector, ""):
        return False
    return bool(_PROMPT_SUBMIT_RE.search(haystack))


def is_safe_element(text: str, selector: str = "", href: str = "") -> bool:
    """Chặn mọi nút/hành động có rủi ro ghi, xóa, thanh toán, đăng xuất hoặc lộ key."""
    haystack = " ".join(part for part in (text, selector, href) if part).strip()
    if not haystack:
        return True
    return not any(pattern.search(haystack) for pattern in BLOCKED_ACTION_PATTERNS)


def _slugify(value: str, default: str = "step") -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug[:32] or default


def _ease_in_out_cubic(t: float) -> float:
    return 4 * t**3 if t < 0.5 else 1 - (-2 * t + 2) ** 3 / 2


def _mouse_path(
    x0: float, y0: float, x1: float, y1: float, steps: int
) -> list[tuple[float, float]]:
    return [
        (
            x0 + (x1 - x0) * _ease_in_out_cubic(i / steps),
            y0 + (y1 - y0) * _ease_in_out_cubic(i / steps),
        )
        for i in range(1, steps + 1)
    ]


_SPA_SNAPSHOT_JS = """
(maxElements) => {
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;
  const sel = [
    'a[href]', 'button', '[role="button"]', '[role="tab"]', '[role="menuitem"]',
    '[role="switch"]', '[role="combobox"]', '[role="option"]', 'mat-select',
    'summary', 'select', 'textarea', 'input[type="text"]', 'input[type="search"]',
    'input:not([type])', '[contenteditable="true"]', '[role="textbox"]'
  ].join(',');

  const vis = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width >= 10 && r.height >= 10
      && cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0'
      && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
  };

  const label = (el) => (
    el.getAttribute('aria-label') || el.innerText || el.value
    || el.getAttribute('placeholder') || el.getAttribute('title') || ''
  ).replace(/\\s+/g, ' ').trim();

  const isUniqueCss = (css) => {
    try { return document.querySelectorAll(css).length === 1; } catch (e) { return false; }
  };

  const buildFallbackSelector = (el, textLabel) => {
    const tid = el.getAttribute('data-testid');
    if (tid) {
      const css = `[data-testid=${JSON.stringify(tid)}]`;
      if (isUniqueCss(css)) return css;
    }
    if (el.id && !/\\d{3,}/.test(el.id)) {
      const css = `#${CSS.escape(el.id)}`;
      if (isUniqueCss(css)) return css;
    }
    if (el.tagName === 'A') {
      const rawHref = (el.getAttribute('href') || '').trim();
      if (rawHref && rawHref.startsWith('/') && !rawHref.includes('?')) {
        const css = `a[href=${JSON.stringify(rawHref)}]`;
        if (isUniqueCss(css)) return css;
      }
    }
    const al = el.getAttribute('aria-label');
    if (al && al.length <= 80) {
      const css = `${el.tagName.toLowerCase()}[aria-label=${JSON.stringify(al)}]`;
      if (isUniqueCss(css)) return css;
    }
    const role = el.getAttribute('role')
      || ({BUTTON: 'button', A: 'link', SELECT: 'combobox', SUMMARY: 'button'}[el.tagName] || '');
    const shortTxt = textLabel.slice(0, 48);
    if (role && shortTxt) {
      return `role=${role}[name=${JSON.stringify(shortTxt)}]`;
    }
    if (shortTxt && (el.tagName === 'BUTTON' || el.tagName === 'A')) {
      return `${el.tagName.toLowerCase()}:has-text(${JSON.stringify(shortTxt)})`;
    }
    if (al) return `${el.tagName.toLowerCase()}[aria-label=${JSON.stringify(al)}]`;
    return el.tagName.toLowerCase();
  };

  const regionOf = (r) => {
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    if (cx < vw * 0.24) return 'left_sidebar';
    if (cy < vh * 0.14) return 'top_bar';
    if (cx > vw * 0.72) return 'right_panel';
    return 'main';
  };

  for (const prev of document.querySelectorAll('[data-cc-el]')) {
    prev.removeAttribute('data-cc-el');
  }

  const elements = [];
  const seenBox = new Set();
  let elIdx = 0;
  for (const el of document.querySelectorAll(sel)) {
    if (!vis(el)) continue;
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') continue;
    if (el.hasAttribute('data-private') || el.hasAttribute('data-cc-private')) continue;
    const inputType = (el.type || '').toLowerCase();
    if (el.tagName === 'INPUT' && ['password', 'hidden', 'file'].includes(inputType)) continue;
    const isInput = el.tagName === 'TEXTAREA'
      || el.tagName === 'INPUT'
      || el.getAttribute('contenteditable') === 'true'
      || el.getAttribute('role') === 'textbox';
    const text = label(el).slice(0, 80);
    const href = el.tagName === 'A' ? (el.getAttribute('href') || '').slice(0, 120) : '';
    if (!isInput && !text && !el.getAttribute('aria-label') && !el.getAttribute('data-testid')) {
      continue;
    }
    const r = el.getBoundingClientRect();
    const cx = Math.round(r.left + r.width / 2);
    const cy = Math.round(r.top + r.height / 2);
    const boxKey = `${Math.round(r.left / 4)}:${Math.round(r.top / 4)}:${text.slice(0, 24)}`;
    if (seenBox.has(boxKey)) continue;
    seenBox.add(boxKey);

    const token = `e${elIdx}`;
    el.setAttribute('data-cc-el', token);
    const fallbackSelector = buildFallbackSelector(el, text);
    elements.push({
      id: token,
      tag: el.tagName.toLowerCase(),
      text: text || (isInput ? 'prompt input' : ''),
      selector: `[data-cc-el="${token}"]`,
      fallback_selector: fallbackSelector,
      is_input: isInput || undefined,
      href: href || undefined,
      region: regionOf(r),
      box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
      center: [cx, cy],
    });
    elIdx += 1;
    if (elements.length >= maxElements) break;
  }

  for (const prev of document.querySelectorAll('[data-cc-scroll]')) {
    prev.removeAttribute('data-cc-scroll');
  }
  const scrollPanels = [];
  let pIdx = 0;
  for (const el of document.querySelectorAll('div, main, section, aside, nav')) {
    if (pIdx >= 6) break;
    const cs = getComputedStyle(el);
    if (!['auto', 'scroll'].includes(cs.overflowY)) continue;
    if (el.scrollHeight <= el.clientHeight + 80) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 150 || r.height < 150 || cs.visibility === 'hidden' || cs.display === 'none') {
      continue;
    }
    const token = `p${pIdx}`;
    el.setAttribute('data-cc-scroll', token);
    scrollPanels.push({
      selector: `[data-cc-scroll="${token}"]`,
      region: regionOf(r),
      scrollHeight: Math.round(el.scrollHeight),
      clientHeight: Math.round(el.clientHeight),
      box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
    });
    pIdx += 1;
  }

  const headings = [...document.querySelectorAll('h1, h2, h3')]
    .filter(vis)
    .map((e) => (e.innerText || '').replace(/\\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 8);

  const textParts = [];
  const seenTxt = new Set();
  for (const el of document.querySelectorAll('h1,h2,h3,h4,p,li,button,a,[role=tab],label')) {
    if (!vis(el)) continue;
    const t = (el.innerText || '').replace(/\\s+/g, ' ').trim();
    if (t.length < 2 || seenTxt.has(t)) continue;
    seenTxt.add(t);
    textParts.push(t);
    if (textParts.join(' \\n ').length >= 3500) break;
  }

  return {
    title: document.title || '',
    url: location.href,
    viewport: { width: vw, height: vh },
    headings,
    visible_text: textParts.join(' \\n ').slice(0, 3500),
    elements,
    scroll_panels: scrollPanels,
  };
}
"""

_VISIBLE_TEXT_JS = """
() => {
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;
  const parts = [];
  const seen = new Set();
  for (const el of document.querySelectorAll(
    'h1,h2,h3,h4,p,li,button,a,[role=tab],[role=menuitem],[role=option],label'
  )) {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    if (r.width < 4 || r.height < 4 || cs.visibility === 'hidden' || cs.display === 'none') {
      continue;
    }
    if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) continue;
    const t = (el.innerText || '').replace(/\\s+/g, ' ').trim();
    if (t.length < 2 || seen.has(t)) continue;
    seen.add(t);
    parts.push(t);
    if (parts.join('\\n').length >= 3500) break;
  }
  return parts.join('\\n').slice(0, 3500);
}
"""


async def extract_visible_text(page: Page) -> str:
    """Đọc tóm tắt text đang hiển thị trong viewport hiện tại (tối đa 3500 ký tự)."""
    try:
        raw = await page.evaluate(_VISIBLE_TEXT_JS)
        return str(raw or "").strip()[:3500]
    except Exception:
        return ""


async def snapshot_spa_dom(page: Page, max_elements: int = 80) -> dict[str, Any]:
    """Chụp cấu trúc DOM SPA kèm gắn thẻ `[data-cc-el]` tức thì, đã lọc nút nguy hiểm."""
    raw = await page.evaluate(_SPA_SNAPSHOT_JS, max_elements)
    if not isinstance(raw, dict):
        return {
            "title": "",
            "url": page.url,
            "viewport": {"width": 1280, "height": 720},
            "headings": [],
            "visible_text": "",
            "elements": [],
            "scroll_panels": [],
        }
    safe_elements = [
        el
        for el in raw.get("elements") or []
        if isinstance(el, dict)
        and is_safe_element(
            str(el.get("text") or ""),
            str(el.get("fallback_selector") or el.get("selector") or ""),
            str(el.get("href") or ""),
        )
    ]
    raw["elements"] = safe_elements[:max_elements]
    return raw


class TourStep(BaseModel):
    op: Literal["hover", "click", "type", "scroll_panel", "scroll", "wait", "press"]
    selector: str = ""
    text: str = ""
    dy: int = 0
    ms: int = 850
    key: str = ""
    label: str = ""
    capture: bool = False


class TourPlan(BaseModel):
    summary: str = ""
    steps: list[TourStep] = Field(default_factory=list)
    planner_mode: Literal["gemini_vision", "text_llm", "fallback"] = "fallback"
    playbook: str = ""


_UNSAFE_TYPE_RE = re.compile(
    r"(@|AIza[0-9A-Za-z_-]{10,}|sk-[0-9A-Za-z_-]{10,}|\bpassword\b)",
    re.IGNORECASE,
)


_TOUR_SYSTEM = build_tour_system_prompt(PLAYBOOKS["ai-workspace"], auto_detected=False)

_TOUR_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "playbook_used": {
            "type": "string",
            "enum": ["ai-workspace", "saas-dashboard", "creative-editor", "landing-product"],
        },
        "summary": {"type": "string"},
        "steps": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "op": {
                        "type": "string",
                        "enum": [
                            "hover",
                            "click",
                            "type",
                            "scroll_panel",
                            "scroll",
                            "wait",
                            "press",
                        ],
                    },
                    "selector": {"type": "string"},
                    "text": {"type": "string"},
                    "dy": {"type": "integer"},
                    "ms": {"type": "integer"},
                    "key": {"type": "string"},
                    "label": {"type": "string"},
                    "capture": {"type": "boolean"},
                },
                "required": ["op"],
            },
        },
    },
    "required": ["summary", "steps"],
}


def _same_host_or_relative(href: str, base_url: str) -> bool:
    if not href or href.startswith(("#", "/")):
        return True
    parsed_href = urlparse(href)
    if parsed_href.scheme in {"javascript", "mailto", "tel"}:
        return False
    if not parsed_href.netloc:
        return True
    return parsed_href.netloc == urlparse(base_url).netloc


def build_fallback_tour(
    snap: dict[str, Any], *, max_steps: int = 8, playbook: TourPlaybookId = "auto"
) -> TourPlan:
    """Kịch bản dự phòng theo đúng bộ mẫu sản phẩm khi LLM không khả dụng."""
    pb = resolve_playbook(playbook, snap)
    base_url = str(snap.get("url") or "")
    elements = [
        el
        for el in snap.get("elements") or []
        if isinstance(el, dict)
        and el.get("selector")
        and is_safe_element(
            str(el.get("text") or ""),
            str(el.get("fallback_selector") or el.get("selector") or ""),
            str(el.get("href") or ""),
        )
        and _same_host_or_relative(str(el.get("href") or ""), base_url)
    ]

    input_el = next((el for el in elements if el.get("is_input")), None)
    right_els = [
        el for el in elements if not el.get("is_input") and el.get("region") == "right_panel"
    ]
    main_inline = [
        el
        for el in elements
        if not el.get("is_input")
        and el.get("region") in {"main", "top_bar"}
        and not el.get("href")
        and not is_prompt_submit_control(
            str(el.get("text") or ""),
            str(el.get("fallback_selector") or el.get("selector") or ""),
        )
    ]
    top_links = [
        el
        for el in elements
        if not el.get("is_input") and el.get("region") == "top_bar" and el.get("href")
    ]
    left_els = [
        el for el in elements if not el.get("is_input") and el.get("region") == "left_sidebar"
    ]
    panels = [
        p for p in snap.get("scroll_panels") or [] if isinstance(p, dict) and p.get("selector")
    ]
    panels.sort(key=lambda p: 0 if p.get("region") in {"right_panel", "main"} else 1)

    steps: list[TourStep] = []
    seen_selectors: set[str] = set()

    def _add_click(el: dict[str, Any], ms: int = 850) -> None:
        if len(steps) >= max_steps:
            return
        sel = str(el["selector"])
        if sel in seen_selectors:
            return
        seen_selectors.add(sel)
        steps.append(
            TourStep(
                op="click",
                selector=sel,
                ms=ms,
                label=str(el.get("text") or sel)[:60],
                capture=True,
            )
        )

    def _add_type(el: dict[str, Any], label: str) -> None:
        if len(steps) >= max_steps:
            return
        sel = str(el["selector"])
        if sel in seen_selectors:
            return
        seen_selectors.add(sel)
        steps.append(
            TourStep(
                op="type",
                selector=sel,
                text=pb.sample_prompt_text,
                ms=800,
                label=label,
                capture=True,
            )
        )

    def _add_panel_scroll() -> None:
        if panels and len(steps) < max_steps:
            panel = panels[0]
            steps.append(
                TourStep(
                    op="scroll_panel",
                    selector=str(panel["selector"]),
                    dy=380,
                    ms=750,
                    label=f"Cuộn {panel.get('region', 'panel')}",
                    capture=True,
                )
            )

    if pb.id == "landing-product":
        for el in main_inline[:2]:
            _add_click(el, ms=800)
        for dy, lbl in (
            (560, "Cuộn xem phần tính năng"),
            (580, "Cuộn xem showcase & bảng giá"),
        ):
            if len(steps) < max_steps:
                steps.append(TourStep(op="scroll", dy=dy, ms=750, label=lbl, capture=True))
        for el in top_links[:1]:
            _add_click(el, ms=900)
        summary = "Khám phá tab tính năng, cuộn giới thiệu sản phẩm và bảng giá"

    elif pb.id == "saas-dashboard":
        for el in main_inline[:2]:
            _add_click(el, ms=800)
        _add_panel_scroll()
        if input_el is not None:
            _add_type(input_el, "Lọc tìm dữ liệu mẫu")
        for el in left_els[:2]:
            _add_click(el, ms=850)
        summary = "Chuyển bộ lọc dữ liệu, cuộn báo cáo và duyệt menu bên trái"

    elif pb.id == "creative-editor":
        for el in left_els[:2]:
            _add_click(el, ms=800)
        if input_el is not None:
            _add_type(input_el, "Tìm kiếm mẫu thiết kế")
        for el in right_els[:2]:
            _add_click(el, ms=800)
        _add_panel_scroll()
        summary = "Mở công cụ bên trái, tìm mẫu và duyệt bảng thuộc tính bên phải"

    else:  # ai-workspace
        for el in (right_els + main_inline)[:3]:
            _add_click(el, ms=800)
        _add_panel_scroll()
        if input_el is not None:
            _add_type(input_el, "Nhập thử prompt vào thanh chat")
            submit_el = next(
                (
                    el
                    for el in elements
                    if el is not input_el
                    and not el.get("is_input")
                    and not el.get("href")
                    and el.get("region") in {"main", "right_panel", "top_bar"}
                    and is_prompt_submit_control(
                        str(el.get("text") or ""),
                        str(el.get("fallback_selector") or el.get("selector") or ""),
                    )
                ),
                None,
            )
            if submit_el is not None and len(steps) < max_steps:
                submit_sel = str(submit_el["selector"])
                if submit_sel not in seen_selectors:
                    seen_selectors.add(submit_sel)
                    steps.append(
                        TourStep(
                            op="click",
                            selector=submit_sel,
                            ms=2000,
                            label="Bấm gửi / chạy prompt để xem kết quả",
                            capture=True,
                        )
                    )
            elif len(steps) < max_steps:
                steps.append(
                    TourStep(
                        op="press",
                        key="Enter",
                        ms=2000,
                        label="Gửi prompt để xem kết quả",
                        capture=True,
                    )
                )
        for el in left_els[:2]:
            _add_click(el, ms=950)
        summary = "Chỉnh cấu hình bên phải, gửi thử prompt xem kết quả và mở menu bên trái"

    if not steps:
        steps.append(
            TourStep(
                op="scroll",
                dy=420,
                ms=750,
                label="Cuộn xem nội dung",
                capture=True,
            )
        )

    return TourPlan(
        summary=summary,
        steps=steps[:max_steps],
        planner_mode="fallback",
        playbook=pb.id,
    )


def _sanitize_plan(
    raw_data: dict[str, Any],
    max_steps: int,
    *,
    planner_mode: Literal["gemini_vision", "text_llm", "fallback"],
    element_lookup: dict[str, dict[str, Any]] | None = None,
    default_playbook: str = "ai-workspace",
    allow_playbook_override: bool = False,
) -> TourPlan:
    parsed = TourPlan.model_validate(raw_data)
    valid_steps: list[TourStep] = []
    prev_was_type = False
    for step in parsed.steps:
        el_info = (element_lookup or {}).get(step.selector.strip())
        check_text = " ".join(
            part
            for part in (
                step.label,
                str(el_info.get("text") or "") if el_info else "",
            )
            if part
        )
        check_sel = (
            str(el_info.get("fallback_selector") or step.selector) if el_info else step.selector
        )
        check_href = str(el_info.get("href") or "") if el_info else ""
        if not is_safe_element(check_text, check_sel, check_href):
            continue
        if step.op == "click" and _SUBMIT_ACTION_RE.search(check_text) and not prev_was_type:
            continue
        if step.op == "press":
            if step.key not in ALLOWED_PRESS_KEYS:
                continue
            if step.key in {"Enter", "Control+Enter"} and not prev_was_type:
                continue
        if step.op in {"hover", "click", "type", "scroll_panel"} and not step.selector.strip():
            continue
        clean_type_text = ""
        if step.op == "type":
            clean_type_text = " ".join(step.text.split())[:160]
            if not clean_type_text or _UNSAFE_TYPE_RE.search(clean_type_text):
                continue
        valid_steps.append(
            TourStep(
                op=step.op,
                selector=step.selector.strip()[:300],
                text=clean_type_text,
                dy=max(-1000, min(1000, int(step.dy))),
                ms=max(250, min(2800, int(step.ms))),
                key=step.key.strip() if step.op == "press" else "",
                label=step.label.strip()[:120],
                capture=bool(step.capture),
            )
        )
        prev_was_type = step.op == "type"
        if len(valid_steps) >= max_steps:
            break
    raw_pb = str(raw_data.get("playbook_used") or "").strip()
    final_pb = raw_pb if (allow_playbook_override and raw_pb in PLAYBOOKS) else default_playbook
    return TourPlan(
        summary=parsed.summary.strip()[:200],
        steps=valid_steps,
        planner_mode=planner_mode,
        playbook=final_pb,
    )


def _build_tour_prompt(
    snap: dict[str, Any],
    *,
    focus: str | None,
    max_steps: int,
    playbook: TourPlaybook,
) -> tuple[str, dict[str, dict[str, Any]]]:
    elements = (snap.get("elements") or [])[:65]
    lookup: dict[str, dict[str, Any]] = {}
    compact_elements: list[dict[str, Any]] = []
    for el in elements:
        if not isinstance(el, dict) or not el.get("selector"):
            continue
        sel = str(el["selector"])
        lookup[sel] = el
        item: dict[str, Any] = {
            "selector": sel,
            "tag": el.get("tag", ""),
            "text": el.get("text", ""),
            "region": el.get("region", "main"),
        }
        if el.get("is_input"):
            item["is_input"] = True
        if el.get("center"):
            item["center"] = el["center"]
        if el.get("href"):
            item["href"] = el["href"]
        compact_elements.append(item)

    compact_snap = {
        "title": snap.get("title", ""),
        "url": snap.get("url", ""),
        "headings": (snap.get("headings") or [])[:8],
        "scroll_panels": (snap.get("scroll_panels") or [])[:6],
        "elements": compact_elements,
    }
    snap_json = json.dumps(compact_snap, ensure_ascii=False, separators=(",", ":"))
    prompt_parts = [
        f"Active playbook: {playbook.id} ({playbook.label_vi})",
        f"Target max_steps: {max_steps}",
        f"User focus / feature highlight: {focus.strip()}"
        if focus and focus.strip()
        else f"User focus: Follow the {playbook.id} playbook cleanly across key UI zones",
        f"Live SPA DOM snapshot: {snap_json}",
    ]
    return "\n\n".join(prompt_parts), lookup


async def _call_gemini_vision_tour(
    *,
    api_key: str,
    model: str,
    screenshot_bytes: bytes,
    system_prompt: str,
    prompt_text: str,
) -> dict[str, Any]:
    client = genai.Client(api_key=api_key)
    cfg_kwargs: dict[str, Any] = {
        "system_instruction": system_prompt,
        "max_output_tokens": 2048,
        "response_mime_type": "application/json",
        "response_json_schema": _TOUR_SCHEMA,
    }
    if not model.startswith(("gemini-4-", "gemini-3.8-")):
        cfg_kwargs["temperature"] = 0.2
    resp = await client.aio.models.generate_content(
        model=model,
        contents=[
            types.Part.from_bytes(data=screenshot_bytes, mime_type="image/jpeg"),
            prompt_text,
        ],
        config=types.GenerateContentConfig(**cfg_kwargs),
    )
    data = json.loads(resp.text or "")
    if not isinstance(data, dict):
        raise ValueError("Gemini Vision trả về JSON không phải object")
    return data


async def plan_ai_tour(
    snap: dict[str, Any],
    *,
    screenshot_bytes: bytes | None = None,
    focus: str | None = None,
    max_steps: int = 10,
    playbook: TourPlaybookId = "auto",
    llm: Any | None = None,
    gemini_api_key: str = "",
    tour_model: str = "gemini-4-hydrogen",
    tour_provider: str = "auto",
) -> TourPlan:
    """Lập kế hoạch AI UI Tour theo bộ mẫu sản phẩm, ưu tiên Gemini Vision."""
    max_steps = max(1, min(12, int(max_steps)))
    pb = resolve_playbook(playbook, snap)
    is_auto = playbook == "auto"
    system_prompt = build_tour_system_prompt(pb, auto_detected=is_auto)
    prompt_text, element_lookup = _build_tour_prompt(
        snap, focus=focus, max_steps=max_steps, playbook=pb
    )

    use_gemini_vision = (
        llm is None
        and screenshot_bytes is not None
        and bool(gemini_api_key.strip())
        and tour_provider in {"auto", "gemini"}
    )
    if use_gemini_vision and screenshot_bytes is not None:
        try:
            raw_data = await _call_gemini_vision_tour(
                api_key=gemini_api_key.strip(),
                model=tour_model or "gemini-4-hydrogen",
                screenshot_bytes=screenshot_bytes,
                system_prompt=system_prompt,
                prompt_text=prompt_text,
            )
            plan = _sanitize_plan(
                raw_data,
                max_steps=max_steps,
                planner_mode="gemini_vision",
                element_lookup=element_lookup,
                default_playbook=pb.id,
                allow_playbook_override=is_auto,
            )
            if plan.steps:
                return plan
            log.warning("plan_ai_tour: Gemini Vision trả về 0 bước hợp lệ, thử text LLM")
        except Exception as exc:  # noqa: BLE001
            log.warning("plan_ai_tour Gemini Vision lỗi, fallback: %s", exc)

    try:
        active_llm = llm or make_llm(role="extract")
        res = await active_llm.generate_json(
            step="ai_ui_tour",
            system=system_prompt,
            prompt=prompt_text,
            response_schema=_TOUR_SCHEMA,
        )
        plan = _sanitize_plan(
            res.data,
            max_steps=max_steps,
            planner_mode="text_llm",
            element_lookup=element_lookup,
            default_playbook=pb.id,
            allow_playbook_override=is_auto,
        )
        if plan.steps:
            return plan
        log.warning("plan_ai_tour: text LLM không trả về bước hợp lệ nào, dùng fallback tour")
    except (Exception, ValidationError) as exc:
        log.warning("plan_ai_tour text LLM fallback do lỗi: %s", exc)

    return build_fallback_tour(snap, max_steps=max_steps, playbook=pb.id)


def _write_b64_jpeg(path: Path, data_b64: str) -> None:
    path.write_bytes(base64.b64decode(data_b64))


def _save_jpeg_bytes_as_png(jpg_bytes: bytes, out_path: Path) -> bool:
    from PIL import Image

    with Image.open(io.BytesIO(jpg_bytes)) as im:
        im.save(out_path, format="PNG", compress_level=1)
    return out_path.is_file()


async def _type_fast(page: Page, text: str) -> None:
    """Gõ nhanh theo cụm 3 ký tự (~0.3–0.5s) mà vẫn giữ hiệu ứng chữ chạy tự nhiên."""
    chunk_size = 3
    try:
        for i in range(0, len(text), chunk_size):
            await page.keyboard.insert_text(text[i : i + chunk_size])
            if i + chunk_size < len(text):
                await page.wait_for_timeout(20)
        return
    except Exception:  # noqa: BLE001
        await page.keyboard.type(text, delay=6)


async def _move_mouse_smooth(
    page: Page, start: tuple[float, float], end: tuple[float, float]
) -> tuple[float, float]:
    x0, y0 = start
    x1, y1 = end
    dist = ((x1 - x0) ** 2 + (y1 - y0) ** 2) ** 0.5
    steps = max(3, min(4, int(dist / 220) + 2))
    duration_ms = max(45.0, min(95.0, 35.0 + dist * 0.05))
    per_step_ms = duration_ms / steps
    for px, py in _mouse_path(x0, y0, x1, y1, steps):
        await page.mouse.move(px, py)
        await page.wait_for_timeout(per_step_ms)
    return (x1, y1)


async def _inject_page_helpers(page: Page, *, privacy_blur: bool) -> None:
    with contextlib.suppress(Exception):
        await page.evaluate(INTERACTIVE_CURSOR_JS)
        if privacy_blur:
            await page.evaluate(PRIVACY_SCAN_JS)
            await page.add_style_tag(content=SMART_PRIVACY_CSS)


async def run_ai_tour(
    page: Page,
    plan: TourPlan,
    *,
    capture_dir: Path,
    start_index: int = 1,
    privacy_blur: bool = True,
    fallback_selectors: dict[str, str] | None = None,
    clock_fn: Callable[[], float] | None = None,
    element_regions: dict[str, str] | None = None,
    frame_snapshot_fn: Callable[[], bytes | None] | None = None,
) -> dict[str, Any]:
    """Thực thi nhanh từng bước AI UI Tour, tận dụng frame screencast & ít chờ đồng bộ."""
    capture_dir.mkdir(parents=True, exist_ok=True)
    await _inject_page_helpers(page, privacy_blur=privacy_blur)

    viewport_dims = (1280, 720)
    vp = page.viewport_size
    if vp and vp.get("width") and vp.get("height"):
        viewport_dims = (int(vp["width"]), int(vp["height"]))
    else:
        with contextlib.suppress(Exception):
            dims = await page.evaluate(
                "() => [Number(window.innerWidth) || 1280, Number(window.innerHeight) || 720]"
            )
            if isinstance(dims, list) and len(dims) == 2:
                viewport_dims = (max(320, int(dims[0])), max(240, int(dims[1])))

    cursor_pos = (240.0, 180.0)
    with contextlib.suppress(Exception):
        await page.mouse.move(*cursor_pos)
        await page.evaluate(
            "([x, y]) => window.__ccMoveCursor && window.__ccMoveCursor(x, y)",
            [cursor_pos[0], cursor_pos[1]],
        )

    executed: list[dict[str, Any]] = []
    segments: list[TourSegmentMarker] = []
    screenshots: list[dict[str, str]] = []
    texts: list[tuple[str, str]] = []
    pending_shot_tasks: list[asyncio.Task[bool]] = []
    shot_idx = start_index
    base_url = page.url
    last_text_url = base_url
    prev_step_op = ""

    async def _resolve_locator(selector: str) -> Any | None:
        candidates = [selector]
        fb = (fallback_selectors or {}).get(selector)
        if fb and fb != selector:
            candidates.append(fb)
        for cand in candidates:
            loc = page.locator(cand).first
            try:
                await loc.wait_for(state="visible", timeout=650)
                return loc
            except Exception:
                continue
        return None

    for idx, step in enumerate(plan.steps, start=1):
        step_label = step.label or step.selector or step.op
        did_step = False
        is_submit_action = False
        step_start_s = float(clock_fn()) if clock_fn is not None else 0.0
        step_bbox: tuple[float, float, float, float] | None = None
        try:
            if step.op in {"hover", "click"}:
                loc = await _resolve_locator(step.selector)
                if loc is None:
                    log.debug("AI tour bỏ qua selector không thấy: %s", step.selector)
                    continue
                live_meta = await loc.evaluate(
                    """(el) => ({
                      text: (el.innerText || el.getAttribute('aria-label') || '').trim(),
                      href: el.getAttribute('href') || ''
                    })"""
                )
                live_text = str((live_meta or {}).get("text") or "")
                live_href = str((live_meta or {}).get("href") or "")
                if not is_safe_element(live_text, step.selector, live_href):
                    log.info("Bỏ qua bước không an toàn: %s (%s)", step.selector, live_text)
                    continue
                if (
                    step.op == "click"
                    and _SUBMIT_ACTION_RE.search(live_text)
                    and prev_step_op != "type"
                ):
                    log.info("Bỏ qua nút gửi không theo sau bước gõ: %s", live_text)
                    continue
                if (
                    step.op == "click"
                    and live_href
                    and not _same_host_or_relative(live_href, base_url)
                ):
                    log.info("Bỏ qua liên kết ngoài domain: %s", live_href)
                    continue
                with contextlib.suppress(Exception):
                    await loc.scroll_into_view_if_needed(timeout=900)
                box = await loc.bounding_box(timeout=1_000)
                if not box:
                    continue
                step_bbox = (
                    float(box["x"]),
                    float(box["y"]),
                    float(box["width"]),
                    float(box["height"]),
                )
                target = (box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
                cursor_pos = await _move_mouse_smooth(page, cursor_pos, target)
                if step.op == "hover":
                    await page.wait_for_timeout(max(160, min(int(step.ms * 0.35), 320)))
                else:
                    prev_url = page.url
                    step_zone_hint = (element_regions or {}).get(
                        step.selector
                    ) or infer_zone_from_bbox(step_bbox, viewport_dims)
                    is_submit_action = prev_step_op == "type" and (
                        is_prompt_submit_control(live_text, step.selector)
                        or is_prompt_submit_control(step_label, "")
                    )
                    await page.wait_for_timeout(40)
                    await loc.click(timeout=2_000 if is_submit_action else 1_200)
                    if is_submit_action:
                        settle_ms = max(2_600, min(step.ms + 1_200, 3_800))
                    elif step_zone_hint == "left_sidebar":
                        settle_ms = max(1_300, min(step.ms + 500, 1_800))
                    elif step_zone_hint == "right_panel":
                        settle_ms = max(1_050, min(step.ms + 300, 1_500))
                    else:
                        settle_ms = max(1_000, min(step.ms + 300, 1_500))
                    await page.wait_for_timeout(settle_ms)
                    if page.url != prev_url:
                        if settle_ms < 1_600:
                            await page.wait_for_timeout(1_600 - settle_ms)
                        await _inject_page_helpers(page, privacy_blur=privacy_blur)
                did_step = True

            elif step.op == "type":
                loc = await _resolve_locator(step.selector)
                if loc is None:
                    log.debug("AI tour bỏ qua input không thấy: %s", step.selector)
                    continue
                is_pw = await loc.evaluate(
                    "(el) => el.tagName === 'INPUT' && (el.type || '').toLowerCase() === 'password'"
                )
                if is_pw:
                    continue
                with contextlib.suppress(Exception):
                    await loc.scroll_into_view_if_needed(timeout=900)
                box = await loc.bounding_box(timeout=1_000)
                if not box:
                    continue
                step_bbox = (
                    float(box["x"]),
                    float(box["y"]),
                    float(box["width"]),
                    float(box["height"]),
                )
                target = (box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
                cursor_pos = await _move_mouse_smooth(page, cursor_pos, target)
                await loc.click(timeout=1_200)
                await page.wait_for_timeout(35)
                await _type_fast(page, step.text)
                await page.wait_for_timeout(max(260, min(int(step.ms * 0.45), 450)))
                did_step = True

            elif step.op == "scroll_panel":
                loc = page.locator(step.selector).first
                box = await loc.bounding_box(timeout=1_000)
                if box:
                    step_bbox = (
                        float(box["x"]),
                        float(box["y"]),
                        float(box["width"]),
                        float(box["height"]),
                    )
                    target = (box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
                    cursor_pos = await _move_mouse_smooth(page, cursor_pos, target)
                dy = step.dy or 380
                scrolled = await loc.evaluate(
                    """(el, d) => new Promise((resolve) => {
                      const start = el.scrollTop;
                      const t0 = performance.now();
                      const dur = 220;
                      function step(now) {
                        const p = Math.min(1, (now - t0) / dur);
                        const ease = 1 - Math.pow(1 - p, 3);
                        el.scrollTop = start + d * ease;
                        if (p < 1) {
                          requestAnimationFrame(step);
                        } else {
                          resolve(el.scrollTop !== start);
                        }
                      }
                      requestAnimationFrame(step);
                    })""",
                    dy,
                )
                if not scrolled:
                    for _ in range(3):
                        await page.mouse.wheel(0, dy / 3)
                        await page.wait_for_timeout(25)
                await page.wait_for_timeout(max(650, min(step.ms, 1_000)))
                did_step = True

            elif step.op == "scroll":
                dy = step.dy or 400
                moved_win = await page.evaluate(
                    """(d) => new Promise((resolve) => {
                      const start = window.scrollY;
                      const t0 = performance.now();
                      const dur = 240;
                      function step(now) {
                        const p = Math.min(1, (now - t0) / dur);
                        const ease = 1 - Math.pow(1 - p, 3);
                        window.scrollTo(0, start + d * ease);
                        if (p < 1) {
                          requestAnimationFrame(step);
                        } else {
                          resolve(window.scrollY !== start);
                        }
                      }
                      requestAnimationFrame(step);
                    })""",
                    dy,
                )
                if not moved_win:
                    for _ in range(3):
                        await page.mouse.wheel(0, dy / 3)
                        await page.wait_for_timeout(25)
                await page.wait_for_timeout(max(650, min(step.ms, 1_000)))
                did_step = True

            elif step.op == "press":
                if step.key in ALLOWED_PRESS_KEYS:
                    if step.key in {"Enter", "Control+Enter"} and prev_step_op != "type":
                        continue
                    await page.keyboard.press(step.key)
                    if step.key in {"Enter", "Control+Enter"}:
                        is_submit_action = True
                        await page.wait_for_timeout(max(2_600, min(step.ms + 1_200, 3_800)))
                    else:
                        await page.wait_for_timeout(max(180, min(int(step.ms * 0.4), 380)))
                    did_step = True

            elif step.op == "wait":
                await page.wait_for_timeout(max(180, min(int(step.ms * 0.45), 600)))
                did_step = True

        except Exception as exc:  # noqa: BLE001 - lỗi 1 phần tử không làm đứt cả tour
            log.debug("AI tour step %d (%s) bỏ qua: %s", idx, step_label, exc)
            continue

        if not did_step:
            continue

        prev_step_op = step.op
        step_end_s = float(clock_fn()) if clock_fn is not None else 0.0
        zone = (element_regions or {}).get(step.selector) or infer_zone_from_bbox(
            step_bbox, viewport_dims
        )
        if is_submit_action:
            scene_role, section_type = ("prompt_submit", "demo")
        else:
            scene_role, section_type = infer_scene_role(step.op, zone, step_label)
        shot_filename: str | None = None

        executed.append({"index": idx, "op": step.op, "label": step_label})
        if step.op in {"click", "type"} or (step.capture and scene_role not in {"dismiss", "wait"}):
            slug = _slugify(step_label, default=f"step-{shot_idx:02d}")
            shot_name = f"tour-{shot_idx:02d}-{slug}.png"
            shot_path = capture_dir / shot_name
            jpg_bytes = frame_snapshot_fn() if frame_snapshot_fn is not None else None
            if jpg_bytes:
                pending_shot_tasks.append(
                    asyncio.create_task(
                        asyncio.to_thread(_save_jpeg_bytes_as_png, jpg_bytes, shot_path)
                    )
                )
                shot_filename = shot_name
            else:
                with contextlib.suppress(Exception):
                    await page.screenshot(path=str(shot_path), full_page=False)
                    if shot_path.is_file():
                        shot_filename = shot_name

            if shot_filename is not None:
                screenshots.append(
                    {
                        "name": f"tour-{shot_idx:02d}",
                        "filename": shot_name,
                        "path": str(shot_path),
                        "label": step_label or f"AI Tour bước {shot_idx}",
                        "page_url": page.url,
                        "section_type": section_type,
                        "zone": zone,
                        "scene_role": scene_role,
                    }
                )
                shot_idx += 1

            if page.url != last_text_url:
                visible = await extract_visible_text(page)
                if visible:
                    texts.append((f"AI Tour: {step_label} ({page.url})", visible))
                last_text_url = page.url

        segments.append(
            TourSegmentMarker(
                index=idx,
                op=step.op,
                label=step_label,
                scene_role=scene_role,
                section_type=section_type,
                zone=zone,
                start_s=round(step_start_s, 3),
                end_s=round(max(step_start_s, step_end_s), 3),
                page_url=page.url,
                viewport=viewport_dims,
                bbox=step_bbox,
                screenshot_filename=shot_filename,
            )
        )

    if pending_shot_tasks:
        await asyncio.gather(*pending_shot_tasks, return_exceptions=True)

    valid_shots = [s for s in screenshots if Path(s["path"]).is_file()]
    valid_names = {s["filename"] for s in valid_shots}
    final_segments = [
        TourSegmentMarker(
            index=s.index,
            op=s.op,
            label=s.label,
            scene_role=s.scene_role,
            section_type=s.section_type,
            zone=s.zone,
            start_s=s.start_s,
            end_s=s.end_s,
            page_url=s.page_url,
            viewport=s.viewport,
            bbox=s.bbox,
            screenshot_filename=(
                s.screenshot_filename if s.screenshot_filename in valid_names else None
            ),
        )
        for s in segments
    ]

    return {
        "summary": plan.summary,
        "planner_mode": plan.planner_mode,
        "playbook": plan.playbook,
        "executed": executed,
        "segments": final_segments,
        "screenshots": valid_shots,
        "texts": texts,
    }


@dataclass(frozen=True)
class RecordingResult:
    path: Path
    duration_s: float
    frame_count: int


def build_concat_manifest(frames: list[tuple[Path, float]], stop_ts: float) -> tuple[str, float]:
    """Tạo concat demuxer giữ đúng tốc độ thực 1:1 từ các frame JPEG và timestamp."""
    if not frames:
        raise ValueError("không có khung hình nào để ghép video")
    lines: list[str] = []
    total_duration = 0.0
    for idx, (frame_path, ts) in enumerate(frames):
        next_ts = frames[idx + 1][1] if idx + 1 < len(frames) else stop_ts
        dur = max(0.016, min(4.0, float(next_ts - ts)))
        total_duration += dur
        posix_path = frame_path.resolve().as_posix().replace("'", "'\\''")
        lines.append(f"file '{posix_path}'")
        lines.append(f"duration {dur:.4f}")
    last_posix = frames[-1][0].resolve().as_posix().replace("'", "'\\''")
    lines.append(f"file '{last_posix}'")
    return "\n".join(lines) + "\n", round(total_duration, 3)


class CdpScreencastRecorder:
    """Quay màn hình tab Chrome qua CDP `Page.startScreencast` rồi dựng `.mp4` bằng FFmpeg."""

    def __init__(self) -> None:
        self._cdp: CDPSession | None = None
        self._page: Page | None = None
        self._frames_dir: Path | None = None
        self._frames: list[tuple[Path, float]] = []
        self._frame_idx = 0
        self._started_at = 0.0
        self._last_saved_at = 0.0
        self._min_frame_interval_s = 0.065
        self._active = False
        self._pending_acks: set[asyncio.Task[Any]] = set()
        self._latest_b64: str | None = None
        self._write_pool: ThreadPoolExecutor | None = None
        self._write_futures: list[Future[None]] = []

    def latest_frame_jpeg(self) -> bytes | None:
        raw = self._latest_b64
        if not raw:
            return None
        try:
            return base64.b64decode(raw)
        except Exception:  # noqa: BLE001
            return None

    @property
    def active(self) -> bool:
        return self._active

    @property
    def elapsed_s(self) -> float:
        if not self._active or self._started_at <= 0:
            return 0.0
        return max(0.0, time.monotonic() - self._started_at)

    @property
    def frame_count(self) -> int:
        return len(self._frames)

    def current_video_time_s(self) -> float:
        """Thời lượng tích lũy khớp công thức `build_concat_manifest` tại thời điểm gọi."""
        if not self._frames:
            return 0.0
        now = time.monotonic()
        total = 0.0
        frames = self._frames
        for idx, (_, ts) in enumerate(frames):
            next_ts = frames[idx + 1][1] if idx + 1 < len(frames) else now
            total += max(0.016, min(4.0, float(next_ts - ts)))
        return round(total, 3)

    async def start(
        self,
        context: BrowserContext,
        page: Page,
        frames_dir: Path,
        *,
        width: int = 1280,
        height: int = 720,
        quality: int = 88,
        min_frame_interval_s: float = 0.065,
    ) -> None:
        if self._active:
            return
        frames_dir.mkdir(parents=True, exist_ok=True)
        for existing in frames_dir.glob("f_*.jpg"):
            existing.unlink(missing_ok=True)
        self._frames_dir = frames_dir
        self._frames = []
        self._frame_idx = 0
        self._started_at = time.monotonic()
        self._last_saved_at = 0.0
        self._min_frame_interval_s = max(0.0, float(min_frame_interval_s))
        self._page = page
        self._latest_b64 = None
        self._write_futures = []
        self._write_pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="cdp-frame-io")
        cdp = await context.new_cdp_session(page)
        self._cdp = cdp
        self._active = True

        def _on_frame(params: dict[str, Any]) -> None:
            if not self._active or self._frames_dir is None:
                return
            data_b64 = params.get("data")
            session_id = params.get("sessionId")
            now = time.monotonic()
            should_save = (not self._frames) or (
                now - self._last_saved_at >= self._min_frame_interval_s
            )
            if should_save and isinstance(data_b64, str) and data_b64:
                self._frame_idx += 1
                self._latest_b64 = data_b64
                out_file = self._frames_dir / f"f_{self._frame_idx:06d}.jpg"
                self._frames.append((out_file, now))
                self._last_saved_at = now
                if self._write_pool is not None:
                    with contextlib.suppress(Exception):
                        self._write_futures.append(
                            self._write_pool.submit(_write_b64_jpeg, out_file, data_b64)
                        )
                else:
                    with contextlib.suppress(Exception):
                        _write_b64_jpeg(out_file, data_b64)
            if session_id is not None and self._cdp is not None:
                task = asyncio.create_task(self._ack_frame(int(session_id)))
                self._pending_acks.add(task)
                task.add_done_callback(self._pending_acks.discard)

        cdp.on("Page.screencastFrame", _on_frame)
        await cdp.send(
            "Page.startScreencast",
            {
                "format": "jpeg",
                "quality": quality,
                "maxWidth": width,
                "maxHeight": height,
                "everyNthFrame": 2,
            },
        )

    async def _ack_frame(self, session_id: int) -> None:
        if self._cdp is None or not self._active:
            return
        with contextlib.suppress(Exception):
            await self._cdp.send("Page.screencastFrameAck", {"sessionId": session_id})

    @staticmethod
    def encode_frames(
        frames: list[tuple[Path, float]],
        output_mp4: Path,
        *,
        stop_ts: float | None = None,
        ffmpeg_bin: str = "ffmpeg",
    ) -> RecordingResult:
        """Ghép danh sách JPEG + mốc thời gian thành MP4 1280×720 CFR 24fps."""
        if not frames:
            raise RuntimeError("không thu được khung hình nào từ phiên quay")
        end_ts = time.monotonic() if stop_ts is None else stop_ts
        manifest_text, duration_s = build_concat_manifest(frames, end_ts)
        output_mp4.parent.mkdir(parents=True, exist_ok=True)
        list_path = frames[0][0].parent / "concat_list.txt"
        list_path.write_text(manifest_text, encoding="utf-8")

        tmp_mp4 = output_mp4.with_name(f"{output_mp4.stem}.tmp{output_mp4.suffix}")
        cmd = [
            ffmpeg_bin,
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(list_path),
            "-vf",
            (
                "scale=1280:720:force_original_aspect_ratio=decrease,"
                "pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=#0f172a,setsar=1"
            ),
            "-r",
            "24",
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "21",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            str(tmp_mp4),
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
        if proc.returncode != 0 or not tmp_mp4.is_file():
            tmp_mp4.unlink(missing_ok=True)
            stderr_tail = (proc.stderr or "").strip()[-400:]
            raise RuntimeError(f"FFmpeg không ghép được video thô: {stderr_tail}")
        tmp_mp4.replace(output_mp4)
        return RecordingResult(
            path=output_mp4,
            duration_s=duration_s,
            frame_count=len(frames),
        )

    async def stop(self, output_mp4: Path, *, ffmpeg_bin: str = "ffmpeg") -> RecordingResult:
        """Dừng screencast, ghép khung hình thành MP4 và dọn thư mục tạm."""
        if not self._active:
            raise RuntimeError("phiên quay không còn hoạt động")
        self._active = False
        stop_ts = time.monotonic()

        if self._cdp is not None:
            with contextlib.suppress(Exception):
                await self._cdp.send("Page.stopScreencast")
        if self._pending_acks:
            await asyncio.gather(*list(self._pending_acks), return_exceptions=True)
            self._pending_acks.clear()
        if self._cdp is not None:
            with contextlib.suppress(Exception):
                await self._cdp.detach()
            self._cdp = None

        pool = self._write_pool
        self._write_pool = None
        futures = list(self._write_futures)
        self._write_futures.clear()
        self._latest_b64 = None
        for fut in futures:
            with contextlib.suppress(Exception):
                fut.result(timeout=10.0)
        if pool is not None:
            pool.shutdown(wait=True)
        self._frames = [(p, ts) for p, ts in self._frames if p.is_file()]

        frames_dir = self._frames_dir
        if frames_dir is not None and self._page is not None and len(self._frames) < 2:
            self._frame_idx += 1
            fb_path = frames_dir / f"f_{self._frame_idx:06d}.jpg"
            with contextlib.suppress(Exception):
                await self._page.screenshot(path=str(fb_path), type="jpeg", quality=88)
                if fb_path.is_file():
                    ts = self._started_at if not self._frames else stop_ts
                    self._frames.append((fb_path, ts))

        frames = list(self._frames)
        self._frames = []
        self._page = None
        self._frames_dir = None

        try:
            return await asyncio.to_thread(
                self.encode_frames,
                frames,
                output_mp4,
                stop_ts=time.monotonic(),
                ffmpeg_bin=ffmpeg_bin,
            )
        finally:
            if frames_dir is not None:
                shutil.rmtree(frames_dir, ignore_errors=True)
