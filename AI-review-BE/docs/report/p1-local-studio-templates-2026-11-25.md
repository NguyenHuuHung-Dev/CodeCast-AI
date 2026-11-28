# P1 Local Flow, Studio 6 bước & Bộ 8 Template Dựng Video — Báo cáo

- **Ngày:** 2026-11-25 · **Người thực hiện:** @NguyenHuuHung-Dev
- **PR đã merge vào `dev`:** [AI-review-BE#134](https://github.com/PotatoMine725/AI-review-BE/pull/134) (`7c5c77f`) · [AI-review-FE#23](https://github.com/PotatoMine725/AI-review-FE/pull/23) (`de80978`)
- **Đặc tả liên quan:** `docs/specs/p1-template-effects.md`

## Đã làm

### 1. Backend (`AI-review-BE` — PR #134)

#### Luồng P1 Local end-to-end (`LOCAL_P1_MODE=1`)
- Bổ sung lớp lưu trữ cục bộ `services/worker/src/worker/api/local_db.py` (kèm cơ chế retry khi khoá file trên Windows) để chạy trọn vẹn luồng P1 local mà không ảnh hưởng các luồng Supabase / HyperFrames hiện có trên `dev` (mặc định tắt `LOCAL_P1_MODE=0`).
- Bổ sung `services/worker/src/worker/auth/browser.py` hỗ trợ phiên đăng nhập trình duyệt khi crawl trang yêu cầu xác thực.
- Bổ sung provider OpenAI-compatible `services/worker/src/worker/m1/llm/openai_compatible.py` (`LLM_PROVIDER=freemodel`, `LLM_BASE_URL`, `FREEMODEL_API_KEY`).
- Mở rộng API (`api/routes.py`, `api/deps.py`, `api/schemas.py`) và bộ chạy job (`runner/steps.py`, `runner/runner.py`, `runner/video.py`, `runner/__main__.py`):
  - Hỗ trợ `GET /products/by-url`, `DELETE /products/{id}`, `discovery/preflight`, `login/*`, `pkb/{v}/revise`, `jobs/{id}/assets/{index}`, `scripts/{r}/design-suggest`.
  - `GET /jobs/{id}/video` hỗ trợ song song cả `outputs[]` (HyperFrames) lẫn `video_path` (P1 local).
- Bổ sung khớp asset tự động từ catalog (`m2/assets_match.py`) và cấu hình linh hoạt thời lượng video / độ dài lời đọc M2 (`VIDEO_MAX_DURATION_S`, `M2_NARRATION_MIN_SYLLABLES`, `M2_NARRATION_MAX_SYLLABLES`), đồng thời liệt kê rõ các đường dẫn PKB xung đột trong prompt sinh và sửa kịch bản (`m2/prompt.py`, `m2/repair.py`, `m2/generate.py`).

#### Bộ 8 template dựng video & AI Script / Design Suggest (`services/worker/src/worker/render/`)
| Template ID | Module chính | Điểm nổi bật |
|---|---|---|
| `offset-shadow` | `canvas.py`, `ffmpeg.py` | Thẻ viền đậm, bóng cứng lệch góc, bảng màu trích xuất từ ảnh sản phẩm (`design.py`). |
| `offset-shadow-lite` | `offset_lite_canvas.py` | Tách riêng phong cách số thứ tự lớn rỗng viền, 1 thẻ trắng tâm điểm, bố cục thoáng. |
| `social-media` | `social_canvas.py` | Thiết kế lại dạng Instagram Story Poster + thẻ Post nổi, sticker Icons8 và minh hoạ Storyset/unDraw theo ngữ cảnh. |
| `review-pro` | `review_pro_canvas.py` | Khung trình duyệt macOS tối giản tập trung demo màn hình sản phẩm. |
| `kinetic-promo` | `kinetic_promo.py`, `kinetic_script_gen.py`, `assets/kinetic_stage.html` | Kịch bản AI câu ngắn theo nhịp beat từ PKB, hỗ trợ chế độ `music-sfx`, bộ theme preset và tinh chỉnh BGM/ducking. |
| `modular-saas` | `modular_saas.py`, `modular_script_gen.py`, `assets/modular_saas_stage.html` | Kịch bản AI từ dữ liệu crawl đầy đủ, biến thể bố cục/nhịp độ cho sản phẩm SaaS. |
| `stomp-typo` | `stomp_typo.py`, `stomp_script_gen.py`, `assets/stomp_stage.html` | Typography đánh nhịp nhanh, sequencer beat dùng ElevenLabs và sinh kịch bản PKB tiếng Anh. |
| `swiss-lab` | `swiss_lab.py`, `swiss_script_gen.py`, `assets/swiss_stage.html` | Phong cách Swiss Motion Lab với sequencer ElevenLabs 120 BPM. |

#### Engine dựng hình & âm thanh
- **6-layout scene engine** (`layouts.py`) hỗ trợ cả khung dọc **9:16** và ngang **16:9**, tự chia cảnh dài thành nhịp 3–5 giây giữ nguyên ranh giới câu, luân phiên asset và chuyển động, giữ nền đồng bộ bảng màu và cá nhân hoá CTA theo tên sản phẩm + tên miền.
- **Template effects & chuyển cảnh** (`ffmpeg.py`, `docs/specs/p1-template-effects.md`): animation vào cảnh mượt không rung jitter, chuyển cảnh `xfade`, bộ SFX (`sfx.py`) và nhạc nền BGM (`assets/bgm/*.wav`) kèm sidechain ducking.
- **TTS & Audio** (`tts.py`, `elevenlabs_audio.py`): hỗ trợ **Edge TTS** (căn chỉnh liên tục, giữ nhịp thở tự nhiên, tôn trọng `tts_voice` theo từng job), **ElevenLabs** (TTS + SFX/beat sequencer) và **Gemini TTS**.

---

### 2. Frontend (`AI-review-FE` — PR #23)

- **Redesign P1 Studio 6 bước** (`src/features/p1-local/flow.tsx`, `local-p1.css`, `studio.css`): thanh tiến trình gọn gàng, Studio 2 cột kèm live preview cố định ở bước 5, chế độ **Manual / Automation**, bộ chọn giọng đọc (`tts_voice`), hiển thị tên dự án đang làm và giao diện sidebar-header liền mạch (`workspace/header.tsx`).
- **Live preview & cấu hình riêng cho đầy đủ bộ template**:
  - Giữ gọn bộ 4 mẫu cổ điển (`Offset Shadow`, `Offset Shadow Lite`, `Social Media` Instagram Story Poster, `Review Pro` macOS) — bỏ 9 preset lặp cũ.
  - Bổ sung Studio UI & cấu hình chuyên biệt cho **Kinetic Promo** (`kinetic-config.ts`), **Modular SaaS** (`modular-config.ts`), **Stomp Typo** (`stomp-config.ts`) và **Swiss Motion Lab** (`swiss-config.ts`, kèm 3D carousel media picker và HUD preview).
- **Điều khiển hiệu ứng & tương thích dữ liệu**: điều khiển template effects, 6-layout scene preview cho **9:16 & 16:9**, gửi thông tin sản phẩm (tên + website) vào `content_context` cho CTA, tự migrate `draft.style` cũ và bổ sung nút đặt lại cache trình duyệt khi `localStorage` cũ không tương thích.

## Số liệu kiểm tra

- **BE (`AI-review-BE#134`):** 134 files changed (`+31,140 / -68`), gồm unit tests mới (`test_local_db.py`, `test_assets_match.py`, `test_local_video.py`, `test_kinetic_promo.py`, `test_settings.py`). CI `CI worker / ruff + pyright + pytest`: **PASS**.
- **FE (`AI-review-FE#23`):** 17 files changed (`+5,417 / -477`). CI `CI web / eslint + tsc` & `corepack pnpm test`: **PASS**.

## Khác với plan

- Mở rộng từ 2 template ban đầu (`Offset Shadow`, `Social Media`) lên đầy đủ **8 template** (bổ sung `Offset Shadow Lite`, `Review Pro`, `Kinetic Promo`, `Modular SaaS`, `Stomp Typo`, `Swiss Motion Lab`) kèm AI script generator chuyên biệt và hỗ trợ ElevenLabs audio/beat sequencer để phục vụ đa dạng phong cách video review/promo.

## Việc còn lại

- Cập nhật hướng dẫn cài đặt & chạy local chi tiết trong `README.md` của cả `AI-review-BE` và `AI-review-FE`.
- Tiếp tục nghiệm thu chất lượng video đầu ra trên bộ sản phẩm thực tế và chuẩn bị promote `dev → staging`.
