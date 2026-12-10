"""Bộ mẫu thao tác (Playbook) theo 4 nhóm sản phẩm cho Gemini Vision AI UI Tour.

Mỗi nhóm sản phẩm có chiến lược thứ tự vùng, câu gõ mẫu an toàn và ví dụ JSON few-shot
chuẩn để Gemini Vision thao tác đúng trọng tâm (menu 2 bên, thanh chat, bộ lọc, cuộn trang...)
mà không phải hardcode selector cho riêng từng website.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from typing import Any, Literal

TourPlaybookId = Literal[
    "auto",
    "ai-workspace",
    "saas-dashboard",
    "creative-editor",
    "landing-product",
]
ConcretePlaybookId = Literal[
    "ai-workspace",
    "saas-dashboard",
    "creative-editor",
    "landing-product",
]


@dataclass(frozen=True)
class TourPlaybook:
    id: ConcretePlaybookId
    label_vi: str
    description: str
    zone_strategy: str
    sample_prompt_text: str
    few_shot_example: dict[str, Any]


PLAYBOOKS: dict[ConcretePlaybookId, TourPlaybook] = {
    "ai-workspace": TourPlaybook(
        id="ai-workspace",
        label_vi="AI Workspace / Chat Studio",
        description=(
            "Ứng dụng AI 3 cột có chọn Model/cấu hình bên phải, ô nhập prompt và menu trái."
        ),
        zone_strategy=(
            "PLAYBOOK: AI Workspace / Chat Studio (e.g., Google AI Studio, ChatGPT, Claude).\n"
            "Mandatory multi-zone order (target 7–10 meaningful clicks/types/scrolls):\n"
            "1) RIGHT PANEL (`right_panel`): 2–3 clicks/scrolls (toggle/select Model or "
            "System Instructions / temperature / tools / settings accordion, and "
            "scroll_panel on the right settings panel; avoid pressing Escape — click directly "
            "onto the next setting or button instead).\n"
            "2) MAIN CHAT / PROMPT INPUT (`is_input`: true) + SEND/RUN RESULT: 1 `type` step "
            "typing a short sample prompt (5–8 words), IMMEDIATELY followed by clicking the "
            "visible Send / Run / Gửi button (or `press` `Enter` if no Send/Run button is tagged) "
            'with `"ms": 2200` so the viewer sees the live AI output / app preview on screen.\n'
            "3) LEFT SIDEBAR (`left_sidebar`) / WORKSPACE TABS: 2–3 clicks on key workspace "
            "navigation tabs or preview toggles (e.g., History, My apps, Gallery, Preview/Code) "
            "placed LAST so users see inside multiple sections."
        ),
        sample_prompt_text="Build a sleek analytics dashboard with interactive charts",
        few_shot_example={
            "playbook_used": "ai-workspace",
            "summary": "Chỉnh Model bên phải, gõ & gửi prompt xem kết quả AI rồi mở menu trái",
            "steps": [
                {
                    "op": "click",
                    "selector": '[data-cc-el="e14"]',
                    "label": "Mở mục cấu hình Model",
                    "ms": 850,
                    "capture": True,
                },
                {
                    "op": "click",
                    "selector": '[data-cc-el="e18"]',
                    "label": "Bật công tắc hoặc mở mục công cụ",
                    "ms": 850,
                    "capture": True,
                },
                {
                    "op": "scroll_panel",
                    "selector": '[data-cc-scroll="p0"]',
                    "dy": 320,
                    "label": "Cuộn bảng tham số bên phải",
                    "ms": 750,
                },
                {
                    "op": "type",
                    "selector": '[data-cc-el="e9"]',
                    "text": "Build a sleek analytics dashboard with interactive charts",
                    "label": "Nhập thử prompt vào thanh chat",
                    "ms": 700,
                    "capture": True,
                },
                {
                    "op": "click",
                    "selector": '[data-cc-el="e10"]',
                    "label": "Bấm gửi / Run để xem kết quả AI",
                    "ms": 2200,
                    "capture": True,
                },
                {
                    "op": "click",
                    "selector": '[data-cc-el="e1"]',
                    "label": "Mở mục History trên menu trái",
                    "ms": 950,
                    "capture": True,
                },
                {
                    "op": "click",
                    "selector": '[data-cc-el="e4"]',
                    "label": "Mở Gallery / Apps trên menu trái",
                    "ms": 950,
                    "capture": True,
                },
            ],
        },
    ),
    "saas-dashboard": TourPlaybook(
        id="saas-dashboard",
        label_vi="SaaS Dashboard / Quản trị",
        description=(
            "Hệ thống quản trị, CRM, Analytics có thanh điều hướng trái, bộ lọc và bảng biểu."
        ),
        zone_strategy=(
            "PLAYBOOK: SaaS Dashboard / Admin Analytics (CRM, Metrics, Project Boards).\n"
            "Mandatory order:\n"
            "1) TOP BAR / MAIN FILTERS (`top_bar` / `main`): 2 clicks switching view tabs or "
            "opening a date/status filter dropdown (press Escape if an overlay blocks controls).\n"
            "2) DATA VIEWPORT SCROLL: 1 `scroll_panel` (or `scroll`) step across charts/tables.\n"
            "3) OPTIONAL SEARCH BOX (`is_input`: true): 1 `type` step if a safe filter/search box "
            "is visible (e.g., 'Q4 revenue'), without pressing Enter.\n"
            "4) LEFT SIDEBAR (`left_sidebar`): 2–3 clicks switching core modules/reports LAST."
        ),
        sample_prompt_text="Q4 revenue",
        few_shot_example={
            "playbook_used": "saas-dashboard",
            "summary": "Chuyển bộ lọc dữ liệu, cuộn bảng báo cáo và duyệt các phân hệ menu trái",
            "steps": [
                {
                    "op": "click",
                    "selector": '[data-cc-el="e6"]',
                    "label": "Chuyển tab chế độ xem chính",
                    "ms": 850,
                    "capture": True,
                },
                {
                    "op": "click",
                    "selector": '[data-cc-el="e8"]',
                    "label": "Mở bộ lọc thời gian",
                    "ms": 800,
                    "capture": True,
                },
                {"op": "press", "key": "Escape", "label": "Đóng dropdown bộ lọc", "ms": 350},
                {
                    "op": "scroll_panel",
                    "selector": '[data-cc-scroll="p0"]',
                    "dy": 420,
                    "label": "Cuộn xem biểu đồ và bảng số liệu",
                    "ms": 750,
                    "capture": True,
                },
                {
                    "op": "click",
                    "selector": '[data-cc-el="e1"]',
                    "label": "Mở phân hệ Analytics trên sidebar trái",
                    "ms": 900,
                    "capture": True,
                },
                {
                    "op": "click",
                    "selector": '[data-cc-el="e2"]',
                    "label": "Mở phân hệ Customers / Projects",
                    "ms": 900,
                    "capture": True,
                },
            ],
        },
    ),
    "creative-editor": TourPlaybook(
        id="creative-editor",
        label_vi="Creative / Editor Tool",
        description="Công cụ thiết kế, dựng video/ảnh có thanh công cụ trái và inspector bên phải.",
        zone_strategy=(
            "PLAYBOOK: Creative / Design / Media Editor (Canva, Figma, Video/Web Studio).\n"
            "Mandatory order:\n"
            "1) LEFT TOOL / ASSET SIDEBAR (`left_sidebar`): 2 clicks switching in-editor drawers "
            "(e.g., Templates, Elements, Text, Styles).\n"
            "2) OPTIONAL ASSET SEARCH (`is_input`: true): 1 `type` step searching templates if a "
            "safe search field exists (NEVER click Generate/Publish/Export/Download).\n"
            "3) RIGHT INSPECTOR / PROPERTIES (`right_panel`): 2 clicks/scrolls showing inspector "
            "controls (layers, typography, colors, properties) + `scroll_panel`.\n"
            "4) TOP BAR PREVIEW/VIEW (`top_bar`): 1 optional safe toggle (e.g., Zoom/Grid/Preview)."
        ),
        sample_prompt_text="minimal launch banner",
        few_shot_example={
            "playbook_used": "creative-editor",
            "summary": "Mở kho công cụ bên trái, tìm mẫu và duyệt bảng thuộc tính bên phải",
            "steps": [
                {
                    "op": "click",
                    "selector": '[data-cc-el="e1"]',
                    "label": "Mở tab Templates bên trái",
                    "ms": 850,
                    "capture": True,
                },
                {
                    "op": "type",
                    "selector": '[data-cc-el="e5"]',
                    "text": "minimal launch banner",
                    "label": "Gõ tìm mẫu thiết kế",
                    "ms": 800,
                    "capture": True,
                },
                {
                    "op": "click",
                    "selector": '[data-cc-el="e2"]',
                    "label": "Mở tab Elements / Components",
                    "ms": 850,
                    "capture": True,
                },
                {
                    "op": "click",
                    "selector": '[data-cc-el="e12"]',
                    "label": "Mở bảng thuộc tính bên phải",
                    "ms": 850,
                    "capture": True,
                },
                {
                    "op": "scroll_panel",
                    "selector": '[data-cc-scroll="p1"]',
                    "dy": 360,
                    "label": "Cuộn panel tùy chỉnh bên phải",
                    "ms": 700,
                },
            ],
        },
    ),
    "landing-product": TourPlaybook(
        id="landing-product",
        label_vi="Landing Page / Showcase",
        description="Trang giới thiệu sản phẩm, tab tính năng, showcase và bảng giá.",
        zone_strategy=(
            "PLAYBOOK: Landing Page / Product Showcase.\n"
            "Mandatory order:\n"
            "1) HERO / FEATURE TABS (`main` / `top_bar`): 1–2 clicks on interactive feature tabs, "
            "use-case pills, or demo switchers visible above the fold.\n"
            "2) PROGRESSIVE PAGE SCROLL: 2–3 smooth `scroll` steps (`dy=520..650`) showing key "
            "feature sections, customer proof, and pricing cards.\n"
            "3) SAFE TOP NAVIGATION (`top_bar`): 1 click LAST on a safe internal section link "
            "(e.g., Pricing, Features, Templates, or Docs) if available."
        ),
        sample_prompt_text="product demo",
        few_shot_example={
            "playbook_used": "landing-product",
            "summary": "Bấm tab tính năng nổi bật, cuộn giới thiệu sản phẩm và mở bảng giá",
            "steps": [
                {
                    "op": "click",
                    "selector": '[data-cc-el="e5"]',
                    "label": "Chọn tab tính năng tương tác",
                    "ms": 850,
                    "capture": True,
                },
                {
                    "op": "scroll",
                    "dy": 580,
                    "label": "Cuộn xuống khu vực tính năng chính",
                    "ms": 800,
                    "capture": True,
                },
                {
                    "op": "scroll",
                    "dy": 620,
                    "label": "Cuộn xuống khu vực showcase & bảng giá",
                    "ms": 800,
                    "capture": True,
                },
                {
                    "op": "click",
                    "selector": '[data-cc-el="e2"]',
                    "label": "Mở trang Pricing / Chi phí",
                    "ms": 900,
                    "capture": True,
                },
            ],
        },
    ),
}

_AI_KEYWORDS_RE = re.compile(
    r"\b(prompt|playground|model|gemini|gpt|claude|chat|llm|system\s+instructions|"
    r"thinking|tokens|temperature|grounding|ai\s+studio)\b",
    re.IGNORECASE,
)
_EDITOR_KEYWORDS_RE = re.compile(
    r"\b(canvas|layers?|timeline|keyframes?|artboard|templates?|elements|effects|"
    r"figma|canva|storyboard|studio|editor|palette|frame)\b",
    re.IGNORECASE,
)
_DASHBOARD_KEYWORDS_RE = re.compile(
    r"\b(dashboard|analytics|revenue|metrics|reports?|crm|pipeline|customers|orders|"
    r"invoices?|projects?|kanban|campaigns?|leads?|overview)\b",
    re.IGNORECASE,
)
_LANDING_KEYWORDS_RE = re.compile(
    r"\b(pricing|get\s+started|start\s+free|book\s+a\s+demo|trusted\s+by|"
    r"testimonials?|faq|how\s+it\s+works|features?)\b",
    re.IGNORECASE,
)


def detect_playbook_from_dom(snap: dict[str, Any]) -> ConcretePlaybookId:
    """Suy luận bộ mẫu phù hợp nhất từ cấu trúc DOM, vùng giao diện và từ khóa trên trang."""
    elements = [el for el in (snap.get("elements") or []) if isinstance(el, dict)]
    scroll_panels = [p for p in (snap.get("scroll_panels") or []) if isinstance(p, dict)]

    has_input = any(bool(el.get("is_input")) for el in elements)
    regions = [str(el.get("region") or "main") for el in elements]
    left_count = sum(1 for r in regions if r == "left_sidebar")
    right_count = sum(1 for r in regions if r == "right_panel")
    top_count = sum(1 for r in regions if r == "top_bar")

    text_chunks = [
        str(snap.get("title") or ""),
        str(snap.get("url") or ""),
        *(str(h) for h in (snap.get("headings") or [])),
        *(str(el.get("text") or "") for el in elements[:50]),
    ]
    blob = " ".join(text_chunks)

    scores: dict[ConcretePlaybookId, int] = {
        "ai-workspace": 0,
        "creative-editor": 0,
        "saas-dashboard": 0,
        "landing-product": 0,
    }

    if has_input:
        scores["ai-workspace"] += 4
    if right_count >= 2:
        scores["ai-workspace"] += 3
    if _AI_KEYWORDS_RE.search(blob):
        scores["ai-workspace"] += 4
    if left_count >= 2 and right_count >= 1:
        scores["ai-workspace"] += 1

    if _EDITOR_KEYWORDS_RE.search(blob):
        scores["creative-editor"] += 4
    if left_count >= 2 and right_count >= 2 and not has_input:
        scores["creative-editor"] += 3

    if left_count >= 3:
        scores["saas-dashboard"] += 3
    if _DASHBOARD_KEYWORDS_RE.search(blob):
        scores["saas-dashboard"] += 4
    if top_count >= 2 and scroll_panels:
        scores["saas-dashboard"] += 2

    if left_count <= 1 and right_count == 0:
        scores["landing-product"] += 3
    if _LANDING_KEYWORDS_RE.search(blob):
        scores["landing-product"] += 3
    if not has_input and not scroll_panels:
        scores["landing-product"] += 2

    best_id: ConcretePlaybookId = "landing-product"
    best_score = 2
    for candidate in ("ai-workspace", "creative-editor", "saas-dashboard", "landing-product"):
        if scores[candidate] > best_score:
            best_score = scores[candidate]
            best_id = candidate
    return best_id


def resolve_playbook(requested: str | None, snap: dict[str, Any]) -> TourPlaybook:
    """Trả về playbook được chỉ định hoặc tự phát hiện từ DOM snapshot."""
    if requested in PLAYBOOKS:
        return PLAYBOOKS[requested]
    detected = detect_playbook_from_dom(snap)
    return PLAYBOOKS[detected]


def build_tour_system_prompt(playbook: TourPlaybook, *, auto_detected: bool = False) -> str:
    """Ghép quy tắc an toàn, chiến lược vùng và ví dụ JSON few-shot cho Gemini Vision."""
    example_json = json.dumps(
        playbook.few_shot_example,
        ensure_ascii=False,
        separators=(",", ":"),
    )
    archetype_note = ""
    if auto_detected:
        archetype_note = (
            "Auto-detection tentatively picked "
            f'"{playbook.id}". Based on the live screenshot, confirm it or switch '
            '"playbook_used" among ["ai-workspace", "saas-dashboard", "creative-editor", '
            '"landing-product"] if another fits better.\n\n'
        )
    return (
        "You design a crisp, decisive, read-only interactive UI tour inside a live web app or "
        "website so a screen recording clearly demonstrates its key components and workflows in "
        "roughly 20 to 32 seconds.\n\n"
        "You will receive a live screenshot (when available) AND tagged DOM elements "
        '("selector" like "[data-cc-el=\\"e0\\"]", optional "is_input": true, "region", and '
        '"scroll_panels" like "[data-cc-scroll=\\"p0\\"]").\n\n'
        'Return ONE JSON object: {"playbook_used": "...", "summary": "...", "steps": [...]}.\n'
        'Allowed operations ("op"):\n'
        '- "click": click a SAFE control that opens a drawer, picker, dropdown, tab, or view.\n'
        '- "type": click a safe text input ("is_input": true) and type a short demo line '
        '("text"). In AI chat/prompt workspaces, follow it immediately with clicking the prompt '
        'Send / Run / Gửi button (or pressing "Enter" / "Control+Enter") to display the output.\n'
        '- "scroll_panel": smoothly scroll inside one of "scroll_panels".\n'
        '- "press": "Escape" (close a modal/dropdown), "Tab", "ArrowDown", "ArrowUp", or '
        '"Enter" / "Control+Enter" (ONLY right after a "type" step to submit a demo prompt).\n'
        '- "hover": briefly highlight an element (use sparingly, max 1 step).\n'
        '- "scroll": smoothly scroll the main window by "dy" (-1000..1000).\n'
        '- "wait": short pause "ms" (350..1000).\n\n'
        "Hard safety & selector rules:\n"
        "- NEVER click logout/sign out, delete/remove, billing/payment/checkout, create/copy "
        "API key, account/email button, revoke, reset, upgrade, publish, export, download, "
        "send email/payment, or order/form submit (Send/Run is allowed ONLY to submit the typed "
        "demo prompt).\n"
        '- Avoid wasteful "press" ("Escape") steps unless a blocking modal/overlay strictly '
        "prevents clicking the next control; clicking another tab or panel directly is cleaner "
        "and produces better demo clips.\n"
        '- Copy EXACT "selector" strings from "elements" or "scroll_panels" verbatim.\n'
        '- Target 7 to 10 meaningful steps, "ms" around 650 to 950, "capture": true on 5 to 7 '
        "key views.\n\n"
        f"{archetype_note}"
        f"{playbook.zone_strategy}\n\n"
        f"Few-shot output pattern for {playbook.id} (adapt to actual selectors on this page):\n"
        f"{example_json}\n"
    )
