"""Tách video thao tác (`raw-walkthrough.mp4`) thành 5–6 cặp clip `.mp4` + ảnh `.png` theo cảnh.

Áp dụng Smart-Zoom chọn lọc: chỉ phóng to mượt vào các vùng giao diện nhỏ/nhiều chữ
(panel cấu hình bên phải, thanh menu bên trái, ô gõ prompt thanh chat), còn các cảnh toàn cảnh
(`overview`), cuộn trang (`scroll`), chuyển trang lớn (`subpage`) hay phần tử kích thước lớn được
giữ nguyên khung hình (`zoom_mode="none"`).
"""

from __future__ import annotations

import logging
import re
import subprocess
from collections.abc import Sequence
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal

import numpy as np
from PIL import Image

log = logging.getLogger("worker.auth.slicer")

ZoomMode = Literal["none", "smart_zoom"]

CLIP_WIDTH = 1280
CLIP_HEIGHT = 720
CLIP_FPS = 24


@dataclass(frozen=True)
class TourSegmentMarker:
    index: int
    op: str
    label: str
    scene_role: str
    section_type: str
    zone: str
    start_s: float
    end_s: float
    page_url: str = ""
    viewport: tuple[int, int] = (CLIP_WIDTH, CLIP_HEIGHT)
    bbox: tuple[float, float, float, float] | None = None
    screenshot_filename: str | None = None


@dataclass(frozen=True)
class ZoomDecision:
    zoom_mode: ZoomMode
    cx: float
    cy: float
    z_start: float
    z_end: float
    reason: str
    return_to_wide: bool = False


def _slugify(value: str, *, default: str = "scene") -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug[:36] or default


def infer_zone_from_bbox(
    bbox: tuple[float, float, float, float] | None,
    viewport: tuple[int, int] = (CLIP_WIDTH, CLIP_HEIGHT),
) -> str:
    """Suy luận vùng giao diện (`left_sidebar`, `right_panel`, `top_nav`, `main`) từ bbox."""
    if bbox is None:
        return "main"
    vw = max(1, int(viewport[0]))
    vh = max(1, int(viewport[1]))
    cx = bbox[0] + bbox[2] * 0.5
    cy = bbox[1] + bbox[3] * 0.5
    if cx <= vw * 0.24:
        return "left_sidebar"
    if cx >= vw * 0.72:
        return "right_panel"
    if cy <= vh * 0.14:
        return "top_nav"
    return "main"


def infer_scene_role(op: str, zone: str, label: str) -> tuple[str, str]:
    """Ánh xạ `(op, zone, label)` sang `(scene_role, section_type)` cho pipeline dựng video."""
    norm_op = op.strip().lower()
    norm_zone = zone.strip().lower()
    lower_lbl = label.strip().lower()

    if norm_op == "overview":
        return ("overview", "hero")
    if norm_op == "wait":
        return ("wait", "demo")
    if norm_op == "press":
        return ("dismiss", "demo")
    if norm_op == "type":
        return ("prompt_input", "demo")
    if norm_op in {"scroll", "scroll_panel"}:
        return ("scroll", "features")
    if norm_zone == "left_sidebar":
        if any(k in lower_lbl for k in ("price", "pricing", "plan", "billing", "giá", "credit")):
            return ("navigation", "pricing")
        return ("navigation", "features")
    if norm_zone == "right_panel":
        if any(k in lower_lbl for k in ("price", "pricing", "plan", "billing", "giá")):
            return ("config_panel", "pricing")
        if any(k in lower_lbl for k in ("model", "preset", "template", "cấu hình")):
            return ("config_panel", "features")
        if any(k in lower_lbl for k in ("tool", "toggle", "exec", "search", "code", "công cụ")):
            return ("tool_action", "demo")
        return ("config_panel", "features")
    if any(k in lower_lbl for k in ("price", "pricing", "plan", "billing", "giá", "$")):
        return ("pricing", "pricing")
    return ("feature_action", "demo")


def map_viewport_bbox_to_canvas(
    bbox: tuple[float, float, float, float],
    viewport: tuple[int, int],
    out_w: int = CLIP_WIDTH,
    out_h: int = CLIP_HEIGHT,
) -> tuple[float, float, float, float]:
    """Quy đổi bbox CSS từ kích thước viewport sang hệ tọa độ khung `out_w × out_h` có pad."""
    vw = max(1.0, float(viewport[0]))
    vh = max(1.0, float(viewport[1]))
    scale = min(float(out_w) / vw, float(out_h) / vh)
    pad_x = (float(out_w) - vw * scale) * 0.5
    pad_y = (float(out_h) - vh * scale) * 0.5
    return (
        pad_x + float(bbox[0]) * scale,
        pad_y + float(bbox[1]) * scale,
        max(1.0, float(bbox[2]) * scale),
        max(1.0, float(bbox[3]) * scale),
    )


def decide_zoom_policy(
    marker: TourSegmentMarker,
    *,
    enable_smart_zoom: bool = True,
    out_w: int = CLIP_WIDTH,
    out_h: int = CLIP_HEIGHT,
) -> ZoomDecision:
    """Quyết định có Smart-Zoom hay giữ nguyên toàn cảnh cho một phân cảnh."""
    mid_x = out_w * 0.5
    mid_y = out_h * 0.5
    if not enable_smart_zoom:
        return ZoomDecision("none", mid_x, mid_y, 1.0, 1.0, "smart_zoom_disabled")

    if marker.scene_role in {"overview", "scroll", "subpage", "dismiss", "wait"} or marker.op in {
        "overview",
        "scroll",
        "scroll_panel",
        "wait",
        "press",
    }:
        return ZoomDecision("none", mid_x, mid_y, 1.0, 1.0, f"{marker.scene_role}_full_frame")

    if marker.bbox is None:
        return ZoomDecision("none", mid_x, mid_y, 1.0, 1.0, "no_target_bbox")

    vw = max(1.0, float(marker.viewport[0]))
    vh = max(1.0, float(marker.viewport[1]))
    rel_w = float(marker.bbox[2]) / vw
    rel_h = float(marker.bbox[3]) / vh
    bx, by, bw, bh = map_viewport_bbox_to_canvas(
        marker.bbox, marker.viewport, out_w=out_w, out_h=out_h
    )

    # Ô gõ prompt dạng thanh ngang rộng vẫn zoom cận vùng bắt đầu gõ rồi nhả toàn cảnh xem kết quả.
    if (marker.op == "type" or marker.scene_role == "prompt_input") and rel_h < 0.28:
        anchor_x = bx + min(bw * 0.42, 240.0)
        anchor_y = by + bh * 0.5
        return ZoomDecision(
            "smart_zoom",
            anchor_x,
            anchor_y,
            1.02,
            1.72,
            "prompt_input_zoom_return",
            return_to_wide=True,
        )

    if rel_w >= 0.52 or rel_h >= 0.52:
        return ZoomDecision("none", mid_x, mid_y, 1.0, 1.0, "large_element_full_frame")

    if marker.zone == "right_panel":
        z_end = 2.10 if bh < 56.0 else 1.88
        cx = min(float(out_w) - 120.0, bx + bw * 0.5)
        cy = by + bh * 0.5
        return ZoomDecision(
            "smart_zoom", cx, cy, 1.04, z_end, "right_panel_zoom_return", return_to_wide=True
        )

    if marker.zone == "left_sidebar":
        cx = max(140.0, bx + bw * 0.5)
        cy = by + bh * 0.5
        return ZoomDecision(
            "smart_zoom", cx, cy, 1.04, 1.82, "left_sidebar_zoom_return", return_to_wide=True
        )

    if marker.zone == "top_nav" and rel_w < 0.30:
        return ZoomDecision(
            "smart_zoom",
            bx + bw * 0.5,
            by + bh * 0.5,
            1.04,
            1.65,
            "top_nav_zoom_return",
            return_to_wide=True,
        )

    if rel_w < 0.35 and rel_h < 0.25:
        return ZoomDecision(
            "smart_zoom",
            bx + bw * 0.5,
            by + bh * 0.5,
            1.04,
            1.68,
            "compact_target_zoom_return",
            return_to_wide=True,
        )

    return ZoomDecision("none", mid_x, mid_y, 1.0, 1.0, "medium_region_full_frame")


def _fit_window(
    start_s: float,
    end_s: float,
    total_duration_s: float,
    *,
    min_clip_s: float,
    max_clip_s: float,
    pre_pad_s: float = 0.55,
    post_pad_s: float = 0.8,
    preserve_end: bool = False,
) -> tuple[float, float]:
    s = max(0.0, float(start_s) - pre_pad_s)
    e = min(float(total_duration_s), max(s + 0.4, float(end_s) + post_pad_s))
    dur = e - s
    if dur > max_clip_s:
        if preserve_end:
            e = min(float(total_duration_s), e)
            s = max(0.0, e - max_clip_s)
        else:
            mid = (s + e) * 0.5
            s = max(0.0, mid - max_clip_s * 0.5)
            e = min(float(total_duration_s), s + max_clip_s)
    elif dur < min_clip_s and total_duration_s >= min_clip_s:
        need = min_clip_s - dur
        s = max(0.0, s - need * 0.25)
        e = min(float(total_duration_s), s + min_clip_s)
        if e - s < min_clip_s:
            s = max(0.0, e - min_clip_s)
    return (round(s, 3), round(e, 3))


def plan_scene_segments(
    markers: Sequence[TourSegmentMarker],
    total_duration_s: float,
    *,
    max_clips: int = 6,
    min_clip_s: float = 3.5,
    max_clip_s: float = 6.0,
) -> list[TourSegmentMarker]:
    """Chọn và căn chỉnh tối đa `max_clips` phân cảnh từ danh sách mốc thao tác."""
    if total_duration_s < 1.0 or max_clips <= 0:
        return []

    if not markers:
        count = max(1, min(max_clips, int(round(total_duration_s / 4.5))))
        step = total_duration_s / count
        fallback_list: list[TourSegmentMarker] = []
        for idx in range(count):
            seg_s = round(idx * step, 3)
            seg_e = round(min(total_duration_s, (idx + 1) * step), 3)
            if seg_e - seg_s > max_clip_s:
                seg_e = round(seg_s + max_clip_s, 3)
            is_first = idx == 0
            fallback_list.append(
                TourSegmentMarker(
                    index=idx + 1,
                    op="overview" if is_first else "scroll",
                    label="Toàn cảnh giao diện" if is_first else f"Thao tác sản phẩm #{idx}",
                    scene_role="overview" if is_first else "feature_action",
                    section_type="hero" if is_first else "demo",
                    zone="main",
                    start_s=seg_s,
                    end_s=seg_e,
                    screenshot_filename="manual-00-initial.png" if is_first else None,
                )
            )
        return fallback_list

    ordered = sorted(markers, key=lambda m: (m.start_s, m.index))
    coalesced: list[TourSegmentMarker] = []
    skip_next = False
    for idx, cur in enumerate(ordered):
        if skip_next:
            skip_next = False
            continue
        nxt = ordered[idx + 1] if idx + 1 < len(ordered) else None
        is_submit_next = (
            nxt is not None
            and cur.op == "type"
            and (
                nxt.scene_role == "prompt_submit"
                or (
                    nxt.op == "press"
                    and any(
                        k in nxt.label.lower()
                        for k in ("gửi", "send", "run", "submit", "enter", "kết quả")
                    )
                )
            )
        )
        if is_submit_next and nxt is not None:
            merged_label = f"{cur.label} & xem kết quả"
            if len(merged_label) > 64:
                merged_label = f"{cur.label[:46].rstrip()} & xem kết quả"
            coalesced.append(
                TourSegmentMarker(
                    index=cur.index,
                    op="type",
                    label=merged_label,
                    scene_role="prompt_input",
                    section_type="demo",
                    zone=cur.zone,
                    start_s=cur.start_s,
                    end_s=max(cur.end_s, nxt.end_s),
                    page_url=nxt.page_url or cur.page_url,
                    viewport=cur.viewport,
                    bbox=cur.bbox,
                    screenshot_filename=nxt.screenshot_filename or cur.screenshot_filename,
                )
            )
            skip_next = True
            continue
        coalesced.append(cur)

    meaningful = [
        m
        for m in coalesced
        if m.scene_role not in {"dismiss", "wait"} and m.op not in {"wait", "press"}
    ]
    ordered = meaningful if meaningful else coalesced
    selected: list[TourSegmentMarker] = []

    first = ordered[0]
    if first.scene_role != "overview" and first.start_s >= 1.2:
        ov_end = min(
            max(4.2, min_clip_s),
            max(min_clip_s, first.start_s + 0.4),
            total_duration_s,
        )
        selected.append(
            TourSegmentMarker(
                index=0,
                op="overview",
                label="Toàn cảnh Workspace ban đầu",
                scene_role="overview",
                section_type="hero",
                zone="main",
                start_s=0.0,
                end_s=round(ov_end, 3),
                page_url=first.page_url,
                viewport=first.viewport,
                bbox=None,
                screenshot_filename="manual-00-initial.png",
            )
        )

    def _priority(m: TourSegmentMarker) -> tuple[int, int]:
        op_rank = {
            "overview": 0,
            "type": 1,
            "click": 2,
            "scroll_panel": 3,
            "scroll": 4,
            "hover": 5,
        }.get(m.op, 6)
        return (op_rank, m.index)

    seen_keys: set[tuple[str, str]] = {(s.zone, s.scene_role) for s in selected}
    primary: list[TourSegmentMarker] = []
    secondary: list[TourSegmentMarker] = []
    for item in sorted(ordered, key=_priority):
        key = (item.zone, item.scene_role)
        if key not in seen_keys:
            seen_keys.add(key)
            primary.append(item)
        else:
            secondary.append(item)

    slots = max(0, max_clips - len(selected))
    picked_steps = (primary + secondary)[:slots]
    picked_steps.sort(key=lambda m: (m.start_s, m.index))
    selected.extend(picked_steps)

    final_segments: list[TourSegmentMarker] = []
    for new_idx, seg in enumerate(selected[:max_clips], start=1):
        reveal_roles = {
            "navigation",
            "config_panel",
            "tool_action",
            "prompt_input",
            "feature_action",
        }
        post_pad = (
            1.8
            if seg.scene_role == "prompt_input"
            else (1.25 if seg.scene_role in reveal_roles else 0.8)
        )
        eff_max = max(max_clip_s, 10.5) if seg.scene_role == "prompt_input" else max_clip_s
        s_fit, e_fit = _fit_window(
            seg.start_s,
            seg.end_s,
            total_duration_s,
            min_clip_s=min_clip_s,
            max_clip_s=eff_max,
            pre_pad_s=0.55,
            post_pad_s=post_pad,
            preserve_end=seg.scene_role in reveal_roles,
        )
        final_segments.append(
            TourSegmentMarker(
                index=new_idx,
                op=seg.op,
                label=seg.label,
                scene_role=seg.scene_role,
                section_type=seg.section_type,
                zone=seg.zone,
                start_s=s_fit,
                end_s=e_fit,
                page_url=seg.page_url,
                viewport=seg.viewport,
                bbox=seg.bbox,
                screenshot_filename=seg.screenshot_filename,
            )
        )
    return final_segments


def _ease_out_cubic(t: float) -> float:
    clamped = max(0.0, min(1.0, t))
    return 1.0 - (1.0 - clamped) ** 3


def _ease_in_out_cubic(t: float) -> float:
    c = max(0.0, min(1.0, t))
    return 4 * c**3 if c < 0.5 else 1 - (-2 * c + 2) ** 3 / 2


def compute_zoom_level(u: float, decision: ZoomDecision) -> float:
    """Tính hệ số zoom tại tiến độ `u` (0..1); hỗ trợ smart-zoom-smart nhả về 1.0x."""
    t = max(0.0, min(1.0, float(u)))
    if not decision.return_to_wide:
        zoom_p = _ease_out_cubic(min(1.0, t / 0.34))
        return decision.z_start + (decision.z_end - decision.z_start) * zoom_p + 0.04 * t
    if t < 0.18:
        return decision.z_start + (decision.z_end - decision.z_start) * _ease_out_cubic(t / 0.18)
    if t < 0.56:
        return decision.z_end + 0.03 * ((t - 0.18) / 0.38)
    if t < 0.78:
        p = _ease_in_out_cubic((t - 0.56) / 0.22)
        return (decision.z_end + 0.03) + (1.0 - (decision.z_end + 0.03)) * p
    return 1.0


def _render_plain_segment(
    raw_mp4: Path,
    out_mp4: Path,
    out_png: Path,
    start_s: float,
    dur_s: float,
    *,
    playback_speed: float = 1.0,
    ffmpeg_bin: str,
) -> float:
    speed = max(1.0, min(2.0, float(playback_speed)))
    out_dur_s = round(max(0.4, dur_s / speed), 3)
    speed_prefix = f"setpts=PTS/{speed:.4f}," if speed > 1.001 else ""
    cmd_mp4 = [
        ffmpeg_bin,
        "-y",
        "-v",
        "error",
        "-ss",
        f"{start_s:.3f}",
        "-t",
        f"{dur_s:.3f}",
        "-i",
        str(raw_mp4),
        "-vf",
        (
            f"{speed_prefix}"
            f"scale={CLIP_WIDTH}:{CLIP_HEIGHT}:force_original_aspect_ratio=decrease,"
            f"pad={CLIP_WIDTH}:{CLIP_HEIGHT}:(ow-iw)/2:(oh-ih)/2:color=#0f172a,setsar=1"
        ),
        "-c:v",
        "libx264",
        "-preset",
        "superfast",
        "-crf",
        "20",
        "-r",
        str(CLIP_FPS),
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        "-an",
        str(out_mp4),
    ]
    subprocess.run(cmd_mp4, check=True, capture_output=True, text=True)

    snap_at = min(out_dur_s * 0.65, max(0.05, out_dur_s - 0.1))
    cmd_png = [
        ffmpeg_bin,
        "-y",
        "-v",
        "error",
        "-ss",
        f"{snap_at:.3f}",
        "-i",
        str(out_mp4),
        "-vframes",
        "1",
        str(out_png),
    ]
    subprocess.run(cmd_png, check=True, capture_output=True, text=True)
    return out_dur_s


def _render_zoomed_segment(
    raw_mp4: Path,
    out_mp4: Path,
    out_png: Path,
    start_s: float,
    dur_s: float,
    decision: ZoomDecision,
    *,
    playback_speed: float = 1.0,
    ffmpeg_bin: str,
) -> float:
    speed = max(1.0, min(2.0, float(playback_speed)))
    speed_prefix = f"setpts=PTS/{speed:.4f}," if speed > 1.001 else ""
    decode_cmd = [
        ffmpeg_bin,
        "-v",
        "error",
        "-ss",
        f"{start_s:.3f}",
        "-t",
        f"{dur_s:.3f}",
        "-i",
        str(raw_mp4),
        "-vf",
        f"{speed_prefix}fps={CLIP_FPS},scale={CLIP_WIDTH}:{CLIP_HEIGHT}",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-",
    ]
    raw_bytes = subprocess.check_output(decode_cmd)
    frame_size = CLIP_WIDTH * CLIP_HEIGHT * 3
    n_frames = len(raw_bytes) // frame_size
    if n_frames <= 0:
        return _render_plain_segment(
            raw_mp4,
            out_mp4,
            out_png,
            start_s,
            dur_s,
            playback_speed=speed,
            ffmpeg_bin=ffmpeg_bin,
        )

    src_frames: list[Image.Image] = []
    for i in range(n_frames):
        arr = np.frombuffer(
            raw_bytes[i * frame_size : (i + 1) * frame_size], dtype=np.uint8
        ).reshape((CLIP_HEIGHT, CLIP_WIDTH, 3))
        src_frames.append(Image.fromarray(arr))

    encode_cmd = [
        ffmpeg_bin,
        "-y",
        "-v",
        "error",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-s",
        f"{CLIP_WIDTH}x{CLIP_HEIGHT}",
        "-r",
        str(CLIP_FPS),
        "-i",
        "-",
        "-c:v",
        "libx264",
        "-preset",
        "superfast",
        "-crf",
        "19",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        "-an",
        str(out_mp4),
    ]
    proc = subprocess.Popen(
        encode_cmd,
        stdin=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    assert proc.stdin is not None
    qa_frac = 0.90 if decision.return_to_wide else 0.72
    qa_idx = min(n_frames - 1, max(0, int(round((n_frames - 1) * qa_frac))))
    try:
        for f_idx, frame_im in enumerate(src_frames):
            u = f_idx / max(1, n_frames - 1)
            z = compute_zoom_level(u, decision)
            cw = CLIP_WIDTH / z
            ch = CLIP_HEIGHT / z
            left = max(0.0, min(float(CLIP_WIDTH) - cw, decision.cx - cw * 0.5))
            top = max(0.0, min(float(CLIP_HEIGHT) - ch, decision.cy - ch * 0.5))
            # Né dải viền đen ~14px trên/dưới (nếu có từ screencast) khi vùng cắt lọt gọn bên trong.
            if top < 14.0 and ch <= CLIP_HEIGHT - 28.0:
                top = min(float(CLIP_HEIGHT) - 14.0 - ch, 14.0)
            if top + ch > float(CLIP_HEIGHT) - 16.0 and ch <= CLIP_HEIGHT - 30.0:
                top = max(14.0, float(CLIP_HEIGHT) - 16.0 - ch)

            scale = cw / float(CLIP_WIDTH)
            zoomed = frame_im.transform(
                (CLIP_WIDTH, CLIP_HEIGHT),
                Image.Transform.AFFINE,
                (scale, 0.0, left, 0.0, scale, top),
                resample=Image.Resampling.BILINEAR,
            )
            proc.stdin.write(zoomed.tobytes())
            if f_idx == qa_idx:
                zoomed.save(out_png)
        proc.stdin.close()
    finally:
        if not proc.stdin.closed:
            proc.stdin.close()

    err_bytes = b""
    try:
        err_bytes = proc.stderr.read() if proc.stderr is not None else b""
    finally:
        if proc.stderr is not None:
            proc.stderr.close()
        proc.wait(timeout=120)
    if proc.returncode != 0:
        raise RuntimeError(
            f"FFmpeg encode failed for {out_mp4.name}: {err_bytes.decode(errors='ignore')}"
        )
    return round(n_frames / float(CLIP_FPS), 3)


def slice_walkthrough_media(
    raw_mp4: Path,
    clips_dir: Path,
    markers: Sequence[TourSegmentMarker],
    *,
    total_duration_s: float,
    enable_smart_zoom: bool = True,
    playback_speed: float = 1.0,
    max_clips: int = 6,
    min_clip_s: float = 3.5,
    max_clip_s: float = 6.0,
    ffmpeg_bin: str = "ffmpeg",
) -> list[dict[str, Any]]:
    """Tách `raw_mp4` song song thành tối đa `max_clips` cặp `.mp4` + `.png` cho từng phân cảnh."""
    if not raw_mp4.is_file():
        return []

    speed = max(1.0, min(2.0, float(playback_speed)))
    eff_min_s = min(total_duration_s, round(min_clip_s * speed, 3))
    eff_max_s = round(max_clip_s * speed, 3)
    planned = plan_scene_segments(
        markers,
        total_duration_s,
        max_clips=max_clips,
        min_clip_s=eff_min_s,
        max_clip_s=eff_max_s,
    )
    if not planned:
        return []

    clips_dir.mkdir(parents=True, exist_ok=True)
    for stale in clips_dir.glob("clip-*"):
        if stale.suffix.lower() in {".mp4", ".png"}:
            stale.unlink(missing_ok=True)

    def _render_one(seg: TourSegmentMarker) -> dict[str, Any] | None:
        raw_dur_s = round(max(0.5, seg.end_s - seg.start_s), 3)
        slug = _slugify(f"{seg.scene_role}-{seg.label}", default=f"scene-{seg.index:02d}")
        clip_name = f"clip-{seg.index:02d}-{slug}"
        mp4_name = f"{clip_name}.mp4"
        png_name = f"{clip_name}.png"
        out_mp4 = clips_dir / mp4_name
        out_png = clips_dir / png_name
        decision = decide_zoom_policy(seg, enable_smart_zoom=enable_smart_zoom)

        try:
            if decision.zoom_mode == "smart_zoom":
                out_dur_s = _render_zoomed_segment(
                    raw_mp4,
                    out_mp4,
                    out_png,
                    seg.start_s,
                    raw_dur_s,
                    decision,
                    playback_speed=speed,
                    ffmpeg_bin=ffmpeg_bin,
                )
            else:
                out_dur_s = _render_plain_segment(
                    raw_mp4,
                    out_mp4,
                    out_png,
                    seg.start_s,
                    raw_dur_s,
                    playback_speed=speed,
                    ffmpeg_bin=ffmpeg_bin,
                )
        except Exception as exc:  # noqa: BLE001 - 1 clip lỗi không làm đứt các phân cảnh còn lại
            log.warning("Bỏ qua clip %s do lỗi FFmpeg/Pillow: %s", clip_name, exc)
            out_mp4.unlink(missing_ok=True)
            out_png.unlink(missing_ok=True)
            return None

        if not out_mp4.is_file() or out_mp4.stat().st_size <= 0:
            return None

        return {
            "id": clip_name,
            "name": clip_name,
            "video_filename": f"clips/{mp4_name}",
            "video_path": str(out_mp4.resolve()),
            "image_filename": f"clips/{png_name}" if out_png.is_file() else None,
            "image_path": str(out_png.resolve()) if out_png.is_file() else None,
            "full_screenshot_filename": seg.screenshot_filename,
            "label": seg.label,
            "scene_role": seg.scene_role,
            "section_type": seg.section_type,
            "zone": seg.zone,
            "op": seg.op,
            "page_url": seg.page_url,
            "start_s": seg.start_s,
            "end_s": seg.end_s,
            "duration_s": out_dur_s,
            "playback_speed": round(speed, 2),
            "zoom_mode": decision.zoom_mode,
            "return_to_wide": decision.return_to_wide,
            "zoom_range": [round(decision.z_start, 2), round(decision.z_end, 2)],
            "focus_center": [round(decision.cx, 1), round(decision.cy, 1)],
            "zoom_reason": decision.reason,
        }

    with ThreadPoolExecutor(max_workers=min(4, len(planned))) as pool:
        rendered = list(pool.map(_render_one, planned))
    return [item for item in rendered if item is not None]
