"""Unit tests cho tầng dùng chung ghép video thao tác sản phẩm (`demo_clips.py`)
và nâng cấp `scene_renderer.py` + `modular-composer`."""

from __future__ import annotations

from pathlib import Path

from worker.render.demo_clips import (
    DEMO_DEFAULT_OFF_TEMPLATES,
    DEMO_DEFAULT_ON_TEMPLATES,
    DemoClip,
    assign_demo_clips_to_slots,
    collect_product_demo_clips,
    default_include_product_demo,
    resolve_include_product_demo,
    scale_virtual_rect,
)
from worker.render.modular_composer import _composer_window_rects
from worker.render.scene_renderer import SceneJob, _build_scene_ffmpeg_cmd, compute_scene_cache_key
from worker.settings import Settings


def _make_settings(tmp_path: Path) -> Settings:
    return Settings(
        page_store_dir=str(tmp_path),
        video_output_dir=str(tmp_path / "out"),
    )


def test_default_include_product_demo_plan_a() -> None:
    assert len(DEMO_DEFAULT_ON_TEMPLATES) == 12
    assert len(DEMO_DEFAULT_OFF_TEMPLATES) == 6
    assert DEMO_DEFAULT_ON_TEMPLATES.isdisjoint(DEMO_DEFAULT_OFF_TEMPLATES)

    for tid in DEMO_DEFAULT_ON_TEMPLATES:
        assert default_include_product_demo(tid) is True
        assert resolve_include_product_demo({}, tid) is True
        assert resolve_include_product_demo({"include_product_demo": False}, tid) is False

    for tid in DEMO_DEFAULT_OFF_TEMPLATES:
        assert default_include_product_demo(tid) is False
        assert resolve_include_product_demo({}, tid) is False
        assert resolve_include_product_demo({"include_product_demo": True}, tid) is True


def test_collect_prefers_sliced_clips_over_master(tmp_path: Path) -> None:
    settings = _make_settings(tmp_path)
    master = tmp_path / "guided.mp4"
    master.write_bytes(b"0" * 4096)
    clip1 = tmp_path / "clip-01-overview.mp4"
    clip2 = tmp_path / "clip-02-chat-prompt.mp4"
    clip1.write_bytes(b"1" * 4096)
    clip2.write_bytes(b"2" * 4096)

    options = {
        "asset_paths": {
            "crawl:screen-recording:guided": str(master),
            "crawl:screen-recording:clip-01": str(clip1),
            "crawl:screen-recording:clip-02": str(clip2),
        },
        "crawl_assets": [
            {
                "asset_id": "crawl:screen-recording:clip-01",
                "is_sliced_clip": True,
                "label": "Toàn cảnh",
                "scene_role": "overview",
                "duration_s": 3.0,
                "width": 1280,
                "height": 720,
            },
            {
                "asset_id": "crawl:screen-recording:clip-02",
                "is_sliced_clip": True,
                "label": "Gõ prompt AI",
                "scene_role": "interaction",
                "duration_s": 3.4,
                "width": 1280,
                "height": 720,
            },
        ],
    }

    clips = collect_product_demo_clips(options, settings)
    assert [c.asset_id for c in clips] == [
        "crawl:screen-recording:clip-01",
        "crawl:screen-recording:clip-02",
    ]
    assert all(c.is_sliced for c in clips)
    assert clips[0].scene_role == "overview"
    assert clips[1].scene_role == "interaction"


def test_collect_slices_master_when_no_sliced_clips(tmp_path: Path) -> None:
    settings = _make_settings(tmp_path)
    master = tmp_path / "guided.mp4"
    master.write_bytes(b"0" * 4096)
    options = {
        "asset_paths": {"crawl:screen-recording:guided": str(master)},
        "crawl_assets": [
            {
                "asset_id": "crawl:screen-recording:guided",
                "duration_s": 12.0,
                "width": 1280,
                "height": 720,
            }
        ],
    }

    clips = collect_product_demo_clips(options, settings)
    assert len(clips) == 4
    starts = [c.start_s for c in clips]
    assert starts == sorted(starts)
    assert len(set(starts)) == 4


def test_assign_demo_clips_avoids_duplicates_and_respects_roles(tmp_path: Path) -> None:
    p1 = tmp_path / "c1.mp4"
    p2 = tmp_path / "c2.mp4"
    p3 = tmp_path / "c3.mp4"
    clips = [
        DemoClip("c1", p1, "Overview", scene_role="overview"),
        DemoClip("c2", p2, "Chat Prompt", scene_role="interaction"),
        DemoClip("c3", p3, "Pricing", scene_role="pricing"),
    ]
    assigned = assign_demo_clips_to_slots(["hook", "demo", "pricing", "cta"], clips)
    assert assigned[0] is not None and assigned[0].asset_id == "c1"
    assert assigned[1] is not None and assigned[1].asset_id == "c2"
    assert assigned[2] is not None and assigned[2].asset_id == "c3"
    assert assigned[3] is None


def test_scale_virtual_rect_and_composer_rects_are_even() -> None:
    for tpl_id in ("ui_showcase", "split_reveal"):
        for w, h in ((1920, 1080), (1280, 720), (1080, 1920), (720, 1280)):
            rects = _composer_window_rects(tpl_id, w, h)
            assert rects is not None
            _vrect, (rx, ry, rw, rh) = rects
            assert rx % 2 == 0 and ry % 2 == 0 and rw % 2 == 0 and rh % 2 == 0
            assert rx + rw <= w and ry + rh <= h

    scaled = scale_virtual_rect(
        (368, 362, 1184, 666), virtual_w=1920, virtual_h=1080, target_w=1280, target_h=720
    )
    assert all(v % 2 == 0 for v in scaled)


def test_scene_renderer_bg_video_fit_contain_and_cache_key(tmp_path: Path) -> None:
    stage = tmp_path / "stage.html"
    stage.write_text("<html></html>", encoding="utf-8")
    vid = tmp_path / "demo.mp4"
    vid.write_bytes(b"0" * 2048)

    cmd_cover, alpha_cover = _build_scene_ffmpeg_cmd(
        ffmpeg_bin="ffmpeg",
        width=1280,
        height=720,
        fps=30,
        num_frames=90,
        out_mp4=tmp_path / "a.mp4",
        bg_video_path=vid,
        bg_video_speed=1.0,
        bg_video_rect=(100, 100, 640, 360),
        bg_video_start_s=1.5,
        bg_video_fit="cover",
    )
    cmd_contain, alpha_contain = _build_scene_ffmpeg_cmd(
        ffmpeg_bin="ffmpeg",
        width=1280,
        height=720,
        fps=30,
        num_frames=90,
        out_mp4=tmp_path / "b.mp4",
        bg_video_path=vid,
        bg_video_speed=1.0,
        bg_video_rect=(100, 100, 640, 360),
        bg_video_start_s=1.5,
        bg_video_fit="contain",
        bg_video_pad_color="#101828",
    )
    assert alpha_cover and alpha_contain
    assert "force_original_aspect_ratio=increase" in " ".join(cmd_cover)
    assert "force_original_aspect_ratio=decrease" in " ".join(cmd_contain)
    assert "#101828" in " ".join(cmd_contain)

    j_cover = SceneJob(
        0, "s1", stage, {}, 0.0, 3.0, 1280, 720, bg_video_path=vid, bg_video_fit="cover"
    )
    j_contain = SceneJob(
        0, "s1", stage, {}, 0.0, 3.0, 1280, 720, bg_video_path=vid, bg_video_fit="contain"
    )
    assert compute_scene_cache_key(j_cover, 0, 90) != compute_scene_cache_key(j_contain, 0, 90)


def test_offset_shadow_demo_mode_vs_pure_ad(tmp_path: Path) -> None:
    from worker.render.ffmpeg import _apply_p1_demo_clips_mode

    settings = _make_settings(tmp_path)
    c1 = tmp_path / "clip-01-overview.mp4"
    c2 = tmp_path / "clip-02-feature.mp4"
    c3 = tmp_path / "clip-03-chat.mp4"
    img1 = tmp_path / "shot-01.png"
    img2 = tmp_path / "shot-02.png"
    for p in (c1, c2, c3, img1, img2):
        p.write_bytes(b"X" * 2048)

    assets = {
        "crawl:screen-recording:clip-01": str(c1),
        "crawl:screen-recording:clip-02": str(c2),
        "crawl:screen-recording:clip-03": str(c3),
        "crawl:screenshot:shot-01": str(img1),
        "crawl:screenshot:shot-02": str(img2),
    }
    crawl_assets = [
        {
            "asset_id": "crawl:screen-recording:clip-01",
            "is_sliced_clip": True,
            "duration_s": 3.2,
            "width": 1280,
            "height": 720,
        },
        {
            "asset_id": "crawl:screen-recording:clip-02",
            "is_sliced_clip": True,
            "duration_s": 4.0,
            "width": 1280,
            "height": 720,
        },
        {
            "asset_id": "crawl:screen-recording:clip-03",
            "is_sliced_clip": True,
            "duration_s": 3.8,
            "width": 1280,
            "height": 720,
        },
    ]

    def _make_prepared() -> list[dict[str, object]]:
        return [
            {
                "id": "s01",
                "role": "hook",
                "scene": {"role": "hook"},
                "asset_id": "crawl:screenshot:shot-01",
                "asset": img1,
            },
            {
                "id": "s02",
                "role": "demo",
                "scene": {"role": "demo"},
                "asset_id": "crawl:screenshot:shot-02",
                "asset": img2,
            },
            {
                "id": "s03",
                "role": "feature",
                "scene": {"role": "feature"},
                "asset_id": "crawl:screenshot:shot-01",
                "asset": img1,
            },
            {"id": "s04", "role": "cta", "scene": {"role": "cta"}, "asset_id": None, "asset": None},
        ]

    # 1. Có thao tác sản phẩm (mặc định True) -> phân bổ 3 clip khác nhau, giữ CTA sạch
    for tpl_id in ("offset-shadow", "offset-shadow-lite", "social-media", "review-pro"):
        prep_demo = _make_prepared()
        enabled = _apply_p1_demo_clips_mode(
            prep_demo,
            assets,
            tmp_path,
            {"asset_paths": assets, "crawl_assets": crawl_assets, "include_product_demo": True},
            settings,
            tpl_id,
        )
        assert enabled is True
        used_clips = [it["asset_id"] for it in prep_demo[:3]]
        assert len(set(used_clips)) == 3
        assert all(str(aid).startswith("crawl:screen-recording:clip-") for aid in used_clips)
        assert prep_demo[3]["asset"] is None

        # 2. Thuần quảng cáo (False) -> thay toàn bộ video bằng ảnh tĩnh, không gắn demo_clip
        prep_ad = _make_prepared()
        prep_ad[0]["asset_id"] = "crawl:screen-recording:clip-01"
        prep_ad[0]["asset"] = c1
        disabled = _apply_p1_demo_clips_mode(
            prep_ad,
            assets,
            tmp_path,
            {"asset_paths": assets, "crawl_assets": crawl_assets, "include_product_demo": False},
            settings,
            tpl_id,
        )
        assert disabled is False
        assert all(
            it["asset"] is None or Path(str(it["asset"])).suffix.lower() == ".png" for it in prep_ad
        )
        assert all(it.get("demo_clip") is None for it in prep_ad)

    # 3. Nếu cảnh feature (như split-checklist) ban đầu asset=None
    # nhưng còn clip chưa dùng -> vẫn gán clip
    prep_sparse = _make_prepared()
    prep_sparse[2]["asset_id"] = None
    prep_sparse[2]["asset"] = None
    enabled_sparse = _apply_p1_demo_clips_mode(
        prep_sparse,
        assets,
        tmp_path,
        {"asset_paths": assets, "crawl_assets": crawl_assets, "include_product_demo": True},
        settings,
        "offset-shadow",
    )
    assert enabled_sparse is True
    assert prep_sparse[2]["demo_clip"] is not None
    assert prep_sparse[2]["asset"] is not None
    assert prep_sparse[3]["asset"] is None


def test_semantic_clip_matching_aligns_narration_to_action(tmp_path: Path) -> None:
    from worker.render.demo_clips import match_demo_clips_semantic

    clips = [
        DemoClip(
            "clip-01", tmp_path / "clip-01-overview.mp4", "Toàn cảnh Google AI Studio", "overview"
        ),
        DemoClip(
            "clip-02", tmp_path / "clip-02-model-selector.mp4", "Chọn mô hình Gemini", "feature"
        ),
        DemoClip(
            "clip-03", tmp_path / "clip-03-tools-toggle.mp4", "Bật công cụ Search & Code", "feature"
        ),
        DemoClip(
            "clip-04",
            tmp_path / "clip-04-chat-prompt.mp4",
            "Nhập prompt và chạy tức thì",
            "interaction",
        ),
        DemoClip(
            "clip-05", tmp_path / "clip-05-left-sidebar.mp4", "Điều hướng thanh bên trái", "demo"
        ),
        DemoClip("clip-06", tmp_path / "clip-06-history-view.mp4", "Xem lại lịch sử phiên", "demo"),
    ]
    slots = [
        {"role": "hook", "parent_id": "s01", "text": "Mở Google AI Studio ngay trên trình duyệt"},
        {"role": "hook", "parent_id": "s01", "text": "không cần cài đặt phức tạp"},
        {
            "role": "demo",
            "parent_id": "s02",
            "text": "Ở thanh bên phải, chọn phiên bản mô hình phù hợp",
        },
        {"role": "demo", "parent_id": "s02", "text": "và bật ngay các công cụ hỗ trợ"},
        {
            "role": "demo",
            "parent_id": "s03",
            "text": "Chỉ cần nhập yêu cầu vào khung chat, bấm chạy",
        },
        {"role": "demo", "parent_id": "s03", "text": "xem lại lịch sử phiên làm việc dễ dàng"},
        {"role": "pricing", "parent_id": "s04", "text": "Miễn phí bắt đầu, mở rộng theo nhu cầu"},
        {
            "role": "cta",
            "parent_id": "s05",
            "allow_video": False,
            "text": "Truy cập aistudio.google.com",
        },
    ]
    matched = match_demo_clips_semantic(slots, clips)
    assert matched[0] is not None and matched[0].asset_id == "clip-01"
    assert matched[1] is not None and matched[1].asset_id == "clip-01"
    assert matched[2] is not None and matched[2].asset_id == "clip-02"
    assert matched[3] is not None and matched[3].asset_id == "clip-03"
    assert matched[4] is not None and matched[4].asset_id == "clip-04"
    assert matched[5] is not None and matched[5].asset_id == "clip-06"
    assert matched[6] is None  # Không nhét bừa clip khác vào cảnh bảng giá
    assert matched[7] is None  # CTA giữ sạch

    # Trường hợp tách đôi 1 câu mà beat 2 mang từ khóa chính còn beat 1 chỉ là mệnh đề dẫn:
    # beat 1 phải giữ tiếp nối cùng clip với beat 2, không bị gán nhầm clip-05 (sidebar trái).
    split_slots = [
        {"role": "demo", "parent_id": "s02", "text": "Ở thanh điều khiển bên phải, bạn dễ dàng"},
        {"role": "demo", "parent_id": "s02", "text": "chọn phiên bản mô hình Gemini phù hợp"},
    ]
    split_matched = match_demo_clips_semantic(split_slots, clips)
    assert split_matched[0] is not None and split_matched[0].asset_id == "clip-02"
    assert split_matched[1] is not None and split_matched[1].asset_id == "clip-02"


def test_template_library_5_presets_demo_vs_pure_ad(tmp_path: Path) -> None:
    from worker.render.template_library import LIBRARY_TEMPLATE_IDS, build_scene_specs

    settings = _make_settings(tmp_path)
    c2 = tmp_path / "clip-02-model-selector.mp4"
    c3 = tmp_path / "clip-03-tools-toggle.mp4"
    c4 = tmp_path / "clip-04-chat-prompt.mp4"
    img = tmp_path / "hero.png"
    for p in (c2, c3, c4, img):
        p.write_bytes(b"Z" * 2048)

    assets = {
        "crawl:screenshot:hero": str(img),
        "crawl:screen-recording:clip-02": str(c2),
        "crawl:screen-recording:clip-03": str(c3),
        "crawl:screen-recording:clip-04": str(c4),
    }
    crawl_assets = [
        {
            "asset_id": "crawl:screen-recording:clip-02",
            "is_sliced_clip": True,
            "label": "Chọn mô hình Gemini",
            "duration_s": 4.0,
            "width": 1280,
            "height": 720,
        },
        {
            "asset_id": "crawl:screen-recording:clip-03",
            "is_sliced_clip": True,
            "label": "Bật công cụ Search & Code",
            "duration_s": 4.0,
            "width": 1280,
            "height": 720,
        },
        {
            "asset_id": "crawl:screen-recording:clip-04",
            "is_sliced_clip": True,
            "label": "Nhập prompt và chạy tức thì",
            "duration_s": 4.2,
            "width": 1280,
            "height": 720,
        },
    ]
    script = {
        "scenes": [
            {
                "scene_id": "s01",
                "role": "hook",
                "narration_segments": [
                    {"segment_id": "s01-u01", "text": "Mở Google AI Studio trên trình duyệt."}
                ],
                "visual_plan": {"asset_id": "crawl:screenshot:hero"},
                "claims": [],
            },
            {
                "scene_id": "s02",
                "role": "demo",
                "headline": "Chọn mô hình Gemini",
                "narration_segments": [
                    {
                        "segment_id": "s02-u01",
                        "text": "Chọn phiên bản mô hình phù hợp ngay thanh bên phải.",
                    }
                ],
                "visual_plan": {"asset_id": "crawl:screenshot:hero"},
                "claims": [{"text": "Chuyển đổi mô hình linh hoạt", "segment_ids": ["s02-u01"]}],
            },
            {
                "scene_id": "s03",
                "role": "demo",
                "headline": "Bật công cụ Search & Code",
                "narration_segments": [
                    {
                        "segment_id": "s03-u01",
                        "text": "Bật ngay các công cụ hỗ trợ tìm kiếm và chạy mã.",
                    }
                ],
                "visual_plan": {},
                "claims": [{"text": "Kích hoạt công cụ trong 1 chạm", "segment_ids": ["s03-u01"]}],
            },
            {
                "scene_id": "s04",
                "role": "demo",
                "headline": "Nhập prompt và chạy",
                "narration_segments": [
                    {
                        "segment_id": "s04-u01",
                        "text": "Nhập yêu cầu vào khung chat rồi bấm chạy ngay.",
                    }
                ],
                "visual_plan": {},
                "claims": [{"text": "Xem kết quả phản hồi tức thì", "segment_ids": ["s04-u01"]}],
            },
            {
                "scene_id": "s05",
                "role": "cta",
                "narration_segments": [
                    {"segment_id": "s05-u01", "text": "Truy cập aistudio.google.com ngay."}
                ],
                "visual_plan": {},
                "claims": [],
            },
        ]
    }

    for tid in LIBRARY_TEMPLATE_IDS:
        # 1. Có thao tác sản phẩm (mặc định True)
        specs_demo = build_scene_specs(
            script,
            {
                "template": tid,
                "asset_paths": assets,
                "crawl_assets": crawl_assets,
                "include_product_demo": True,
            },
            settings,
        )
        assert specs_demo[0].layout == "hook"
        assert specs_demo[1].demo_clip_id == "crawl:screen-recording:clip-02"
        assert specs_demo[2].demo_clip_id == "crawl:screen-recording:clip-03"
        assert specs_demo[3].demo_clip_id == "crawl:screen-recording:clip-04"
        assert all(s.layout == "feature_clip" for s in specs_demo[1:4])
        assert specs_demo[4].layout == "cta" and specs_demo[4].clip is None

        # 2. Thuần quảng cáo (False) -> 0 clip thao tác
        specs_ad = build_scene_specs(
            script,
            {
                "template": tid,
                "asset_paths": assets,
                "crawl_assets": crawl_assets,
                "include_product_demo": False,
            },
            settings,
        )
        assert all(s.clip is None for s in specs_ad)


def test_demo_showcase_3_templates_clip_planning(tmp_path: Path) -> None:
    from worker.render.explainer_host import _plan_explainer_demo_clips
    from worker.render.kinetic_promo import _plan_kinetic_demo_clips
    from worker.render.modular_saas import _plan_modular_demo_clips

    clips = [
        DemoClip("clip-01", tmp_path / "clip-01-overview.mp4", "Toàn cảnh trình duyệt", "overview"),
        DemoClip(
            "clip-02", tmp_path / "clip-02-model-selector.mp4", "Chọn mô hình Gemini", "feature"
        ),
        DemoClip("clip-03", tmp_path / "clip-03-tools-toggle.mp4", "Bật công cụ Search", "feature"),
        DemoClip(
            "clip-04", tmp_path / "clip-04-chat-prompt.mp4", "Nhập prompt khung chat", "interaction"
        ),
    ]

    # 1. explainer-host: khớp đúng từng micro-scene media & bỏ qua cảnh chữ/CTA
    exp_timeline = [
        {"scene_id": "e01", "scene_type": "comment_pills", "headline": "Mở đầu"},
        {
            "scene_id": "e02",
            "scene_type": "checklist_preview",
            "headline": "Chọn phiên bản mô hình Gemini",
            "data": {"items": ["Flash", "Pro"]},
        },
        {
            "scene_id": "e03",
            "scene_type": "fan_deck",
            "headline": "Tính năng chính",
            "data": {
                "cards": [
                    {"title": "Toàn cảnh giao diện", "subtitle": "Trình duyệt"},
                    {"title": "Bật công cụ Search", "subtitle": "1 chạm"},
                    {"title": "Nhập prompt chat", "subtitle": "Chạy ngay"},
                ]
            },
        },
        {
            "scene_id": "e04",
            "scene_type": "chat_demo",
            "headline": "Nhập prompt khung chat",
            "data": {"user_msg": "Chạy prompt", "reply_msg": "Phản hồi ngay"},
        },
        {"scene_id": "e05", "scene_type": "cta_outro", "headline": "Thử ngay"},
    ]
    exp_map, fan_map = _plan_explainer_demo_clips(exp_timeline, clips)
    assert 0 not in exp_map and 4 not in exp_map
    assert exp_map[1].asset_id == "clip-02"
    assert exp_map[3].asset_id == "clip-04"
    assert len(fan_map[2]) == 3
    assert [c.asset_id for c in fan_map[2]] == ["clip-01", "clip-03", "clip-04"]
    assert _plan_explainer_demo_clips(exp_timeline, []) == ({}, {})

    # 2. modular-saas: chỉ gắn vào 3 cảnh media (hero_modal, bento_showcase, ai_tree_builder)
    mod_scenes = [
        {"id": "m01", "type": "minimal_story", "data": {}},
        {"id": "m03", "type": "hero_modal", "data": {"title": "Toàn cảnh trên trình duyệt"}},
        {
            "id": "m04",
            "type": "bento_showcase",
            "data": {"top_left": "Chọn mô hình Gemini", "center": "Nhanh gọn"},
        },
        {"id": "m05", "type": "ai_prompt_modal", "data": {"label": "Prompt"}},
        {
            "id": "m07",
            "type": "ai_tree_builder",
            "data": {"header": "Bật công cụ Google Search", "prompt": "Code execution"},
        },
        {"id": "m11", "type": "skyline_outro", "data": {}},
    ]
    mod_map = _plan_modular_demo_clips(mod_scenes, clips)
    assert set(mod_map.keys()) == {1, 2, 4}
    assert mod_map[1].asset_id == "clip-01"
    assert mod_map[2].asset_id == "clip-02"
    assert mod_map[4].asset_id == "clip-03"
    assert _plan_modular_demo_clips(mod_scenes, []) == {}

    # 3. kinetic-promo (opt-in): nâng cấp tối đa 2 portfolio_flash với clip khác nhau, giữ hook/CTA
    kin_scenes = [
        {"id": "k01", "type": "cursor_pill_headline", "narration": "Google AI Studio"},
        {
            "id": "k02",
            "type": "portfolio_flash",
            "narration": "Chọn phiên bản mô hình Gemini",
            "data": {"slides": []},
        },
        {"id": "k03", "type": "eye_pillars", "narration": "Bật công cụ Search và Code", "data": {}},
        {
            "id": "k04",
            "type": "logo_grid_worldwide",
            "narration": "Nhập yêu cầu khung chat rồi chạy",
            "data": {},
        },
        {"id": "k05", "type": "cta_move", "narration": "Truy cập ngay"},
    ]
    kin_map = _plan_kinetic_demo_clips(kin_scenes, clips)
    assert len(kin_map) == 2
    assert kin_scenes[0]["type"] == "cursor_pill_headline"
    assert kin_scenes[4]["type"] == "cta_move"
    assert kin_scenes[3]["type"] == "portfolio_flash"
    all_kin_ids = [c.asset_id for grp in kin_map.values() for c in grp]
    assert len(all_kin_ids) == 4 and len(set(all_kin_ids)) == 4
    assert kin_map[1][0].asset_id == "clip-02"
    assert kin_map[3][0].asset_id == "clip-04"
    assert _plan_kinetic_demo_clips(kin_scenes, []) == {}


def test_final_4_opt_in_templates_clip_planning(tmp_path: Path) -> None:
    from worker.render.brand_ribbon import _plan_ribbon_demo_clips
    from worker.render.light_grunge import _plan_grunge_demo_clips
    from worker.render.music_mv import _plan_music_mv_demo_clips
    from worker.render.swiss_lab import _plan_swiss_demo_clips

    clips = [
        DemoClip("clip-01", tmp_path / "clip-01-overview.mp4", "Toàn cảnh trình duyệt", "overview"),
        DemoClip(
            "clip-02", tmp_path / "clip-02-model-selector.mp4", "Chọn mô hình Gemini", "feature"
        ),
        DemoClip("clip-03", tmp_path / "clip-03-tools-toggle.mp4", "Bật công cụ Search", "feature"),
        DemoClip(
            "clip-04", tmp_path / "clip-04-chat-prompt.mp4", "Nhập prompt khung chat", "interaction"
        ),
    ]

    # 1. brand-ribbon
    rib_tl = [
        {"scene_id": "r01", "scene_type": "ribbon_wipe_intro", "narration": "Intro"},
        {
            "scene_id": "r02",
            "scene_type": "quad_mask_gallery",
            "narration": "Toàn cảnh trên trình duyệt",
            "data": {},
        },
        {
            "scene_id": "r03",
            "scene_type": "dark_ui_strip",
            "narration": "Chọn phiên bản mô hình Gemini",
            "data": {},
        },
        {
            "scene_id": "r04",
            "scene_type": "ticker_marquee_showcase",
            "narration": "Bật công cụ Google Search",
            "data": {},
        },
        {"scene_id": "r05", "scene_type": "complex_to_simple_outro", "narration": "CTA"},
    ]
    rib_map, rib_cards = _plan_ribbon_demo_clips(rib_tl, clips)
    assert 0 not in rib_map and 4 not in rib_map
    assert rib_map[1].asset_id == "clip-01"
    assert rib_map[2].asset_id == "clip-02"
    assert rib_map[3].asset_id == "clip-03"
    assert len(rib_cards[1]) == 3
    assert _plan_ribbon_demo_clips(rib_tl, []) == ({}, {})

    # 2. light-grunge
    gr_tl = [
        {
            "scene_id": "g01",
            "scene_type": "grunge_title_intro",
            "narration": "Toàn cảnh trình duyệt",
            "data": {},
        },
        {"scene_id": "g02", "scene_type": "ink_stagger_problem", "narration": "Vấn đề", "data": {}},
        {
            "scene_id": "g03",
            "scene_type": "bracket_brush_reveal",
            "narration": "Chọn phiên bản mô hình Gemini",
            "data": {},
        },
        {
            "scene_id": "g04",
            "scene_type": "shattered_collage_ui",
            "narration": "Nhập yêu cầu khung chat",
            "data": {},
        },
        {"scene_id": "g05", "scene_type": "heart_outro_cta", "narration": "CTA", "data": {}},
    ]
    gr_map = _plan_grunge_demo_clips(gr_tl, clips)
    assert set(gr_map.keys()) == {0, 2, 3}
    assert gr_map[0].asset_id == "clip-01"
    assert gr_map[2].asset_id == "clip-02"
    assert gr_map[3].asset_id == "clip-04"
    assert _plan_grunge_demo_clips(gr_tl, []) == {}

    # 3. swiss-lab: depth_carousel gán clip cho các thẻ chẵn
    sw_scenes = [
        {"id": "sw01", "type": "init_radar", "data": {}},
        {
            "id": "sw05",
            "type": "depth_carousel",
            "data": {
                "cards": [
                    {"title": "Toàn cảnh trình duyệt"},
                    {"title": "Hình học"},
                    {"title": "Chọn mô hình Gemini"},
                    {"title": "Nhịp điệu"},
                    {"title": "Bật công cụ Search"},
                    {"title": "Khởi chạy"},
                ]
            },
        },
    ]
    sw_map = _plan_swiss_demo_clips(sw_scenes, clips)
    assert sw_map[(1, 0)].asset_id == "clip-01"
    assert sw_map[(1, 2)].asset_id == "clip-02"
    assert sw_map[(1, 4)].asset_id == "clip-03"
    assert (1, 1) not in sw_map
    assert _plan_swiss_demo_clips(sw_scenes, []) == {}

    # 4. music-mv: khớp clip vào các phân đoạn non-outro
    mv_sections = [
        {
            "id": "mv01",
            "section_name": "Intro",
            "character_mode": "rap-left",
            "lines": ["Mở Google AI Studio trên trình duyệt"],
            "flashcard": {"title": "Toàn cảnh giao diện", "show_product_image": True},
        },
        {
            "id": "mv02",
            "section_name": "Verse 1",
            "character_mode": "rap-right",
            "lines": ["Chọn nhanh phiên bản mô hình Gemini"],
            "flashcard": {"title": "Chọn mô hình", "show_product_image": True},
        },
        {
            "id": "mv03",
            "section_name": "Chorus",
            "character_mode": "duet-dance",
            "lines": ["Nhập prompt vào khung chat chạy tức thì"],
            "flashcard": {"title": "Khung chat prompt", "show_product_image": True},
        },
        {
            "id": "mv04",
            "section_name": "Outro",
            "character_mode": "outro-recap",
            "lines": ["Truy cập ngay"],
            "flashcard": {"title": "CTA", "show_product_image": False},
        },
    ]
    mv_map = _plan_music_mv_demo_clips(mv_sections, clips)
    assert set(mv_map.keys()) == {0, 1, 2}
    assert mv_map[0].asset_id == "clip-01"
    assert mv_map[1].asset_id == "clip-02"
    assert mv_map[2].asset_id == "clip-04"
    assert 3 not in mv_map
    assert _plan_music_mv_demo_clips(mv_sections, []) == {}


def test_collect_filters_dismiss_clips_and_ranks_chinese_smart_zoom(tmp_path: Path) -> None:
    from worker.render.demo_clips import match_demo_clips_semantic

    settings = _make_settings(tmp_path)
    p1 = tmp_path / "clip-01-overview.mp4"
    p2 = tmp_path / "clip-02-dismiss.mp4"
    p3 = tmp_path / "clip-03-prompt.mp4"
    p4 = tmp_path / "clip-04-tool.mp4"
    for p in (p1, p2, p3, p4):
        p.write_bytes(b"V" * 4096)

    options = {
        "asset_paths": {
            "crawl:screen-recording:clip-01": str(p1),
            "crawl:screen-recording:clip-02": str(p2),
            "crawl:screen-recording:clip-03": str(p3),
            "crawl:screen-recording:clip-04": str(p4),
        },
        "crawl_assets": [
            {
                "asset_id": "crawl:screen-recording:clip-01",
                "is_sliced_clip": True,
                "label": "Toàn cảnh Workspace ban đầu",
                "scene_role": "overview",
                "zoom_mode": "none",
                "duration_s": 3.0,
                "width": 1280,
                "height": 720,
            },
            {
                "asset_id": "crawl:screen-recording:clip-02",
                "is_sliced_clip": True,
                "label": "Đóng menu chọn chế độ",
                "scene_role": "dismiss",
                "zoom_mode": "none",
                "duration_s": 1.6,
                "width": 1280,
                "height": 720,
            },
            {
                "asset_id": "crawl:screen-recording:clip-03",
                "is_sliced_clip": True,
                "label": "Nhập prompt tạo app & xem kết quả",
                "scene_role": "prompt_input",
                "zoom_mode": "smart_zoom",
                "duration_s": 9.8,
                "width": 1280,
                "height": 720,
            },
            {
                "asset_id": "crawl:screen-recording:clip-04",
                "is_sliced_clip": True,
                "label": "Mở cài đặt mô hình bên phải",
                "scene_role": "tool_action",
                "zoom_mode": "smart_zoom",
                "duration_s": 4.2,
                "width": 1280,
                "height": 720,
            },
        ],
    }
    clips = collect_product_demo_clips(options, settings, max_clips=6)
    ids = [c.asset_id for c in clips]
    assert "crawl:screen-recording:clip-02" not in ids
    assert [c.zoom_mode for c in clips] == ["none", "smart_zoom", "smart_zoom"]

    slots = [
        {"role": "hook", "parent_id": "s01", "text": "打开浏览器上的开发工作台"},
        {"role": "feature", "parent_id": "s02", "text": "配置模型参数与工具开关"},
        {"role": "demo", "parent_id": "s03", "text": "输入提示词后立即生成应用预览效果"},
        {"role": "cta", "parent_id": "s04", "allow_video": False, "text": "立即体验"},
    ]
    matched = match_demo_clips_semantic(slots, clips)
    assert matched[0] is not None and matched[0].asset_id == "crawl:screen-recording:clip-01"
    assert matched[1] is not None and matched[1].asset_id == "crawl:screen-recording:clip-04"
    assert matched[2] is not None and matched[2].asset_id == "crawl:screen-recording:clip-03"
    assert matched[3] is None
