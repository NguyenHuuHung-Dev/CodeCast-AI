# CodeCast AI — Project Memory & Work Log

> [!IMPORTANT]
> **QUY TẮC BẮT BUỘC CHO MỌI PHIÊN LÀM VIỆC AI:**
> 1. **Đầu mỗi phiên làm việc:** Đọc file `memory.md` này trước tiên (kết hợp `SYSTEM-OVERVIEW.md` khi cần chi tiết kiến trúc cũ) để nắm ngay hiện trạng code, cấu hình LLM, các tính năng mới nhất và môi trường chạy — **không đi dò lại từ đầu những gì đã ghi ở đây**.
> 2. **Cuối mỗi lần hoàn thành tác vụ:** Bắt buộc cập nhật mục **"Hiện trạng nhanh"** (nếu có thay đổi) và **thêm 1 mục mới lên đầu phần "Nhật ký công việc đã làm"** gồm: ngày, tóm tắt việc đã làm, danh sách file đã sửa/tạo, quyết định kỹ thuật, kết quả kiểm tra và lưu ý còn mở.
> 3. **Bảo mật:** **TUYỆT ĐỐI KHÔNG** ghi raw API key, token, mật khẩu hay secret vào file này (chỉ ghi tên biến môi trường và trạng thái).

---

## 1. Hiện trạng nhanh (Quick Context)

### A. Cấu hình LLM hiện tại (`AI-review-BE/services/worker/.env`)
Worker hỗ trợ tách riêng cả model lẫn API key cho M1 và M2 qua `LLMSettings.from_env(role=...)` (`DEEPSEEK_API_KEY` / `LLM_EXTRACT_API_KEY` / `FREEMODEL_API_KEY`):
- **M2 Kịch bản + `design-suggest` + 4 Motion Script Generators (mặc định `role=None`) — DeepSeek chính hãng:**
  - `LLM_PROVIDER=freemodel`
  - `LLM_MODEL=deepseek-flash` *(tương ứng `DeepSeek-V4.1-Flash-1017`: \$0.30/\$1.20 Peak, \$0.15/\$0.60 Off-Peak)*
  - `LLM_BASE_URL=https://api.deepseek.com/v1`
  - `LLM_MAX_OUTPUT_TOKENS=32768`
  - Key: `DEEPSEEK_API_KEY=` *(mở sẵn ở dòng 4 trong `.env` chờ dán key `sk-...`)*
  - `GEMINI_API_KEY=` *(đã gỡ trống theo yêu cầu người dùng)*
- **M1 Research / Cào & Extract PKB (`role="extract"`) — DeepSeek qua PGS Grove (0đ):**
  - `LLM_EXTRACT_PROVIDER=freemodel`
  - `LLM_EXTRACT_MODEL=deepseek-v4.1-flash-1017`
  - `LLM_EXTRACT_BASE_URL=https://api.pgsgrove.com/v1`
  - Key: `LLM_EXTRACT_API_KEY` *(đã giữ sẵn key PGS Grove 0đ ở dòng 15 trong `.env`)*
- **Search / Crawl bổ trợ:** `TAVILY_API_KEY` (Lần 2 Research) và `FIRECRAWL_API_KEY` (Lần 1 Fallback + Screenshot) đều đã được người dùng cấu hình trong `.env`.
- **TTS hiện tại:** `TTS_PROVIDER=elevenlabs` (`eleven_v4_turbo`, `vi`), có key sẵn trong `.env` (có thể đổi sang `edge` để tiết kiệm khi test số lượng lớn).
- **Lưu ý tham số Gemini:** `worker/m1/llm/gemini.py` tự bỏ `temperature` cho dòng `gemini-3.8-*` và `gemini-4-*` (vẫn giữ sẵn nếu sau này muốn bật lại).

### B. Tài khoản Google AI Studio / Billing đã kiểm tra (28/11/2026)
- Tài khoản: `huuhungstart@gmail.com` · Billing Account: `My Billing Account` (`0138E2-6D51C8-C39D1B`).
- Gói Free Trial ~\$300 cũ (12/10/2025 – 11/01/2026) và GenAI App Builder trial (đến 13/10/2026) **đều đã Expired** (`Active credits: 0`).
- Project **`mona`** (`gen-lang-client-0530551873`) ở **`Tier 1` (Paid)**, gắn `My Billing Account` có ví trả trước **`Prepay - AI Studio`** (người dùng đã nạp \$10), đã có sẵn API key tên `nano` (`...xkkc`).
- 5 project khác trên AI Studio (`Gemini API` `gen-lang-client-0082021168`, `adddress`, `My First Project`...) đang ở **`Free tier`** (dùng được Free Tier của `gemini-3.8-flash` / `gemini-4-hydrogen` nếu muốn test 0 đ).

### C. Định mức chi phí tham chiếu (theo số đo thật CodeCast AI)
- Giá API Gemini (tra `aistudio.google.com/docs/pricing` ngày 28/11/2026):
  - `gemini-3.5-flash-lite`: \$0.30 in / \$2.50 out
  - `gemini-3.8-flash`: \$0.75 in / \$3.75 out *(đến 31/12/2026; từ 01/01/2027 là \$1.50 / \$7.50)*
  - `gemini-4-hydrogen`: \$1.50 in / \$7.50 out *(output gồm thinking tokens)*
  - `gemini-3.1-pro-preview`: \$2.00 in / \$12.00 out *(đắt hơn Hydrogen, đời cũ — không khuyến nghị)*
- Với combo hiện tại (**DeepSeek PGS Grove cho M1 + `gemini-3.8-flash` cho M2/Design**):
  - Chi phí Gemini viết nội dung: ~\$0.023 – \$0.026 / video (~600–670 đ) → **\$10 chạy được ~380 – 430 video**.
  - Lưu ý: M2 **không gửi file video/ảnh** lên API Gemini — 100% chỉ gửi text (danh sách asset chỉ ~200–400 tokens).

### D. Tính năng Cào 2 lần (Direct Crawl + AI Research bổ sung)
- **Kiến trúc:**
  - **Lần 1 (Ưu tiên tuyệt đối):** Crawl4AI cào trực tiếp website trên máy → PKB v0.3 gốc (`src_01..`). Khi có `FIRECRAWL_API_KEY`, module `worker/m1/crawl/firecrawl.py` cung cấp đủ 3 tầng fallback:
    1. `FallbackPageFetcher`: tự động gọi Firecrawl `POST /v2/scrape` cứu từng trang bị lỗi render/timeout (`success=False`), HTTP `403`/`429`/`5xx`, hoặc trang trắng (`< min_home_chars`); vẫn bỏ qua `401`/`404`/`410`/`login_redirect` và giới hạn trần `FIRECRAWL_MAX_PAGES=10`.
    2. `crawl_site_with_firecrawl`: fallback cấp job trong `Crawl4AICrawlStep` & CLI nếu `crawl_product` dừng sớm do host chặn `urllib`/Crawl4AI (`WAF_CHALLENGE`, `ROBOTS_UNAVAILABLE`, `NO_CONTENT`, `HOME_UNREACHABLE` — trừ `ROBOTS_DISALLOW`, `INVALID_URL`, `LOGIN_REDIRECT`).
    3. `capture_screenshots_with_firecrawl`: fallback trong `HomepageCaptureStep` khi Playwright chụp trang chủ bị chặn/trắng — lấy ảnh full-page từ Firecrawl (1 credit) và cắt thành tối đa 3 khung 16:9 (`top`/`middle`/`bottom`) cho video.
  - **Cấu hình Firecrawl (`AI-review-BE/services/worker/.env`):** Đã mở sẵn biến `FIRECRAWL_API_KEY=` (dòng 23) và `FIRECRAWL_MAX_PAGES=10` (chờ người dùng dán key `fc-...`).
  - **Luồng đăng nhập FE (`creator.tsx`, `entry.tsx`, `flow.tsx`):**
    - **Chế độ Automation:** Đã bỏ nút chọn `Công khai / Cần đăng nhập` trên thanh nhập liệu; khi bấm chạy cho URL mới, hệ thống hiển thị **câu hỏi gợi ý dạng tin nhắn đoạn chat** kèm các nút chọn nhanh gọn nhẹ (`.local-p1-auto-chat-thread` / `.local-p1-auto-reply-pill`) ngay trong không gian Automation:
      - *Website này có cần đăng nhập không?* → Nếu chọn **Không cần đăng nhập**, chạy tự động một mạch cào → PKB → kịch bản → xuất video.
      - Nếu chọn **Cần đăng nhập**, giữ nguyên trong đoạn chat Automation (`useAutoChatWorkspace` giữ cả khi `session.loginRequired = true`), tự động mở cửa sổ Chrome thật (`startAuthenticatedAutomation` → `POST /login/browser`) và hiển thị nút **Đã đăng nhập, chạy tự động** + **Mở lại Chrome** + **Chọn lại**; khi bấm hoàn tất sẽ tự chạy `POST /login/ai-tour` (nếu chưa quay sẵn clip và không còn ở trang đăng nhập) + `POST /login/finish` rồi chạy tiếp hết luồng Automation.
    - **Chế độ Thủ công:** Giữ nguyên chọn `Website công khai` vs `Cần đăng nhập` ở Bước 1 (Intake) và bảng điều khiển Chrome thật (ghi thủ công + AI UI Tour) ở Bước 2.
  - **Chrome thật (CDP), Quay video thô hợp nhất & Tách cảnh kèm Smart-Zoom chọn lọc (`worker/auth/browser.py`, `worker/auth/tour.py`, `worker/auth/playbooks.py`, `worker/auth/slicer.py`):**
    - Mở trực tiếp Google Chrome thật trên máy với hồ sơ bền vững `<local_auth_dir>/chrome-profile` (không gắn `--enable-automation` nên Google không chặn đăng nhập) hoặc gắn vào `cdp_url` ngoài đang mở sẵn (`http://127.0.0.1:9222`).
    - **Bộ 4 mẫu thao tác theo nhóm sản phẩm (`playbooks.py`) + Gemini Vision (`gemini-4-hydrogen`):** Hỗ trợ `auto` (`detect_playbook_from_dom` tự nhận diện từ DOM và cho phép Gemini Vision xác nhận/điều chỉnh qua ảnh chụp) hoặc chọn tay 4 nhóm: `ai-workspace` (AI Workspace / Chat Studio), `saas-dashboard` (SaaS Dashboard / Quản trị), `creative-editor` (Creative / Editor Tool), `landing-product` (Landing Page / Showcase); mỗi mẫu kèm chiến lược vùng, câu gõ mẫu an toàn và ví dụ JSON few-shot riêng trước khi bật `CdpScreencastRecorder`.
    - **Tách 5–6 cặp clip video `.mp4` + ảnh `.png` theo cảnh, Smart-Zoom-Smart chọn lọc, gửi prompt xem kết quả & Tua nhẹ (`slicer.py`, `playbooks.py`, `tour.py`, `browser.py`, `demo_clips.py`, `ffmpeg.py`):** Sau khi dừng ghi (`raw-walkthrough.mp4`), `plan_scene_segments` (lọc bước `Escape`/`dismiss`/`wait` đứng lẻ, tự gộp `type` + `Run`/`Send`/`Gửi`/`Enter`, giữ sàn thời lượng clip `min_clip_s=3.5s` / `max_clip_s=6.0s`, nới `prompt_input` lên `eff_max=10.5s` / `post_pad=1.8s` và các `reveal_roles` gồm cả `feature_action` dùng `pre_pad=0.55s` / `post_pad=1.25s` + `preserve_end=True`) + `slice_walkthrough_media` tự bù `min_clip_s * speed` khi bật `playback_speed` (`1.0x`–`2.0x`) để thời lượng clip phát ra vẫn >= `3.5s`, tách song song tối đa 6 phân cảnh thành `clips/clip-XX-*.mp4` & `.png`. `decide_zoom_policy` + `compute_zoom_level` chạy **Smart-Zoom-Smart (`return_to_wide=True`)**: giữ nguyên `1.0x` ở đầu và vùng rộng/`overview`/`scroll`/`dismiss`/`wait`; phóng cận mượt `0.00–0.18` → giữ cận `0.18–0.56` → nhả mượt về toàn cảnh `1.0x` `0.56–0.78` → giữ toàn cảnh thấy kết quả `0.78–1.00`. `LoginAiTourRequest` / `run_ai_tour` / `plan_ai_tour` / FE dùng ngân sách mặc định `max_steps=10`, `tour.py:run_ai_tour` giữ thời gian chờ `1.0–1.8s` (tối thiểu `1.6s` khi đổi URL, `2.6–3.8s` sau submit, `0.65–1.0s` sau scroll) + nghỉ cuối `1.2s` trước khi dừng ghi và chạy **Vòng 2 thích ứng** (`elapsed_s < 34.0`). `collect_product_demo_clips` lọc clip `dismiss`/`wait` khi có clip thật, `score_clip_for_scene_text` hỗ trợ từ khóa tiếng Trung (`zh`) + vai trò slicer + `zoom_mode="smart_zoom"`, và `_apply_p1_demo_clips_mode` gán clip cho cả cảnh feature chưa có `asset` (chỉ chẻ đôi clip khi `duration_s >= 5.5s`). `HomepageCaptureStep` nạp đủ `crawl:screen-recording:clip-*` & `crawl:screenshot:clip-*`; route `GET /products/{product_id}/login/clips/{filename}` phục vụ xem trước ở Bước 2.
    - **Tương thích Trusted Types CSP, thao tác nhanh mượt & ghi frame không nghẽn event loop:** `INTERACTIVE_CURSOR_JS` vẽ con trỏ SVG thuần `createElementNS` (`transition: transform 70ms ease-out`) + ripple bằng sự kiện `mousedown` tự nhiên; `_move_mouse_smooth` lướt nhanh 45–95ms/chặng (3–4 điểm, bỏ `evaluate` thừa); `_type_fast` gõ theo cụm 3 ký tự (`insert_text`); `scroll`/`scroll_panel` cuộn mượt bằng 1 lệnh JS `requestAnimationFrame`; `run_ai_tour` tận dụng `CdpScreencastRecorder.latest_frame_jpeg()` lưu `.png` bất đồng bộ thay cho `page.screenshot()` gây khựng và chỉ quét `extract_visible_text`/bơm helper lại khi đổi URL. `CdpScreencastRecorder` giải mã base64 & ghi JPEG ra đĩa trên worker thread riêng (`ThreadPoolExecutor(max_workers=1)`), giữ nhịp ~15fps (`everyNthFrame: 2`) và sàn manifest `0.016s`.
    - Biến môi trường tùy chọn: `CHROME_EXECUTABLE_PATH`, `CHROME_CDP_PORT` (mặc định `9222`), `AI_TOUR_PROVIDER` (`auto` | `gemini` | `text`), `AI_TOUR_MODEL` (mặc định `gemini-4-hydrogen`), `AI_TOUR_API_KEY`.
  - **Lần 2 (AI Research bổ sung):** Module `worker/m1/research/service.py` dùng `make_llm(role="extract")` (DeepSeek PGS Grove) đọc thêm: (1) trang cục bộ đã crawl vượt top-10 (`research_extra`), (2) URL bổ sung người dùng nhập (`research_url` — ưu tiên **Tavily `/extract`** batch tối đa 5 URL khi có `TAVILY_API_KEY`, fallback `httpx`), (3) kết quả tìm kiếm web công khai (`research_web` — ưu tiên **Tavily `/search`** kèm `include_raw_content=True` khi có `TAVILY_API_KEY`, fallback DuckDuckGo HTML).
  - **Cấu hình Tavily (`AI-review-BE/services/worker/.env`):** Đã mở sẵn biến `TAVILY_API_KEY=` (dòng 17) cùng 2 tùy chọn `TAVILY_SEARCH_DEPTH=basic` và `TAVILY_EXTRACT_DEPTH=basic` (chờ người dùng dán key `tvly-...`). Nếu để trống hoặc lỗi/hết quota (`429`), hệ thống tự fallback về DuckDuckGo + `httpx`.
  - **Luật hợp nhất `merge_direct_priority`:** Mọi trường đơn (`name`, `description`, `tagline`, `category`, `company`, `pricing.*`) và mọi gói giá (`pricing.plans`) đã có từ Lần 1 được **giữ nguyên 100%**; Lần 2 chỉ điền trường còn thiếu và nối thêm mục mới chưa trùng (`features`, `plans` tên mới, `use_cases`, `audiences`, `usp`, `limitations`, `models`). Nếu Lần 2 lỗi, fallback an toàn về PKB Lần 1 từ máy.
- **API & Proxy:**
  - `POST /products/{product_id}/crawl` nhận thêm `enable_research`, `research_focus`, `research_urls`.
  - `POST /products/{product_id}/pkb/{version}/research` chạy Research bổ sung trực tiếp ở Bước 3, tạo PKB version mới và trả `version`, `report`, `warnings`, `cost_breakdown`.
  - Proxy FE (`AI-review-FE/src/app/api/p1/[...path]/route.ts`) đã cho phép `pkb/\d+/research`.
- **Giao diện Web (`AI-review-FE/src/features/p1-local/flow.tsx`):**
  - Bước 1 (Intake): Bật mặc định **Cào 2 lần: Máy + AI Research**, có ô nhập trọng tâm & tối đa 5 URL tham khảo (áp dụng cho cả Automation & Thủ công).
  - Bước 2 (Crawl): Pipeline hiển thị rõ 2 lượt cào + gộp ưu tiên máy.
  - Bước 3 (PKB): Có Panel Research hiển thị số nguồn `Trực tiếp từ máy` vs `AI Research`, nút chạy Research bổ sung, hiển thị đầy đủ Tính năng / Bảng giá / Use cases / USP / Khán giả / Nguồn kèm nhãn nguồn gốc.

### E. Trạng thái môi trường local trên máy hiện tại
- Workspace `D:\1.HKDN\CodeCast AI` tách từ `D:\1.HKDN\AI-review-BE` + `D:\1.HKDN\AI-review-FE` ngày 28/11/2026.
- **Đã cài xong đầy đủ dependencies cục bộ** ngày 28/11/2026:
  - Python worker `.venv`: `AI-review-BE/services/worker/.venv` (121 packages, CPython 3.12.12 qua `uv sync --frozen --link-mode copy`).
  - Frontend `node_modules`: `AI-review-FE/node_modules` (584 packages qua `corepack pnpm install --frozen-lockfile`) + đã có sẵn `AI-review-FE/.env.local`.
- Đã sẵn sàng chạy `start-reviewlab.bat` (chỉ cần điền `GEMINI_API_KEY` dòng 4, và tùy chọn `TAVILY_API_KEY` dòng 17, `FIRECRAWL_API_KEY` dòng 23 trong `AI-review-BE/services/worker/.env`).

### F. Kiến trúc Render Modular / Scene-based & Template `modular-composer` (28–30/11/2026)
- **Lõi render song song (`worker/render/scene_renderer.py`):** Chạy 2–4 Playwright workers (`RENDER_SCENE_WORKERS=3`), giữ `BrowserContext` theo từng kích thước `(width, height)` (hỗ trợ an toàn batch trộn nhiều tỷ lệ & `fps`), đóng/tái tạo `page` sau mỗi scene, pipe trực tiếp vào `scene_XX.mp4` chuẩn hóa (`WxH`, `fps`, `libx264`, `yuv420p`, `video_track_timescale=30000`), tách rạch ròi nguồn sự thật codec `-vcodec png` (`omitBackground: true` cho overlay nền `.webm` hoặc alpha `.webm` `libvpx-vp9`) vs `mjpeg`, bắt gọn `BrokenPipeError` giữ trọn log `stderr` FFmpeg, Content-Addressed Scene Cache SHA-256 (`_scene_cache/`), nối bằng `concat`/`xfade` và trộn audio 48kHz liền mạch cuối cùng.
- **Áp dụng cho cả 4 Motion template cũ + template mới `modular-composer`:** `kinetic-promo`, `modular-saas`, `stomp-typo`, `swiss-lab` đều đã chạy qua `scene_renderer.py`. `scene_renderer.py` hỗ trợ thêm `bg_video_rect=(x, y, w, h)` & `bg_video_start_s` để lồng clip quay màn hình vào khung cửa sổ alpha 1-pass; riêng `stomp-typo` có tùy chọn opt-in **`include_product_demo`** (mặc định `False`, giữ nguyên Stomp Typo gốc) cho phép bật nút **"+ Có thao tác sản phẩm"** để tự xen kẽ 3–5 cảnh cắt lát `video_stomp` từ `crawl:screen-recording:clip-*` (fallback cắt lát từ `guided`) vào giữa các beat chữ Stomp trên cả `16:9` và `9:16`.
- **Template mới `modular-composer`:** Kho **14 scene dùng chung** (`assets/modular_shell.html` + `scene_registry.py` + `composer_script_gen.py` + `modular_composer.py`), xoay vòng không hoàn lại 2 tầng, Dynamic Brand Theme (`--accent-color`), khóa thời lượng theo `WordTiming` TTS liền mạch (hoặc lưới 120 BPM), bù `xfade_pad_s` tự động chống lệch A/V khi bật chuyển cảnh `xfade`, trộn BGM tự động nén nền (`sidechaincompress`) khi có giọng đọc, và hỗ trợ `scene_overrides` tái sử dụng cache. Endpoint: `POST /products/{product_id}/composer-script`.
- **Template mới `explainer-host` & `brand-ribbon` (02/12/2026):** Cả hai hỗ trợ đầy đủ `16:9` & `9:16`, 1 giọng đọc TTS liền mạch (`synthesize_continuous`), tự biến hóa 4 lớp thị giác (màu sắc, họa tiết nền, khung thẻ, bố cục/hướng quét) + xoay vòng kho phân cảnh (`13` micro-scene cho `explainer-host`, `12` cảnh kinetic cho `brand-ribbon`) dựa trên lịch sử DB + local, kèm `qa` manifest chuẩn cho Job Runner. Endpoints: `POST /products/{product_id}/explainer-host-script` & `POST /products/{product_id}/brand-ribbon-script`.
- **Template mới `light-grunge` (03/12/2026):** Phong cách tạp chí giấy grunge chuyển động stop-motion nhẹ, chữ Serif đậm nét, vệt cọ sơn thương hiệu (`feDisplacementMap`), khung `[ ]` quét cọ lộ ảnh UI, thanh highlight đổi màu chữ, lưới ảnh cắt mảnh ghép khớp, ngoặc `{ }` xếp tầng, tường chữ lặp, thẻ Polaroid dán băng keo & màn kết trái tim vẽ tay; hỗ trợ cả `9:16` & `16:9`, cả 2 chế độ âm thanh (`voiceover` 1 giọng đọc TTS liền mạch + BGM auto-duck lẫn `music-sfx` nhịp nhanh không lời đọc), 4 lớp biến thể tự xoay chống lặp (6 bảng màu gồm cả dark `ink-noir`, 4 chất liệu giấy, 3 nét cọ/khung, 3 bố cục) + kho 12 phân cảnh xoay vòng. Endpoint: `POST /products/{product_id}/light-grunge-script`.
- **Thư viện 5 Template Preset (`dem-nguoc`, `ban-tin`, `neon`, `pixel`, `chia-doi`, merge 06/12/2026):** Chạy qua engine dùng chung `worker/render/template_library.py` + `assets/template_library/` (15 layout HTML, 5 preset CSS, 23 icon Lucide SVG, font OFL Be Vietnam Pro / Anton / VT323) trên lõi `scene_renderer.py`, dùng kịch bản M2 chuẩn (tự hưởng đa ngôn ngữ M2 + TTS), hỗ trợ cả `16:9` & `9:16`, tách khung JPEG 30fps cho clip thao tác thật, và đã có đủ 18 cặp clip/poster preview 6.5s trên khay chọn template ở cả Trang chủ (`creator.tsx`) lẫn Studio (`flow.tsx`).
- **Thanh toán Sandbox, Nâng gói & Mua thêm Credit (`PayOS` + `Polar`, 06/12/2026):** Hỗ trợ đồng thời **PayOS VietQR (VND)** cho nội địa và **Polar Sandbox (USD · Merchant of Record)** cho quốc tế với chế độ **Sandbox Simulator** tích hợp sẵn (demo 1-click không cần dán key hoặc kết nối API thật khi điền `PAYOS_*` / `POLAR_*` trong `AI-review-FE/.env.local`). Tách 2 ví `planCredits` (ưu tiên tiêu trước) + `topupCredits` (không hết hạn), ghi sổ cái idempotent (`AI-review-FE/.data/billing.json` + đồng bộ `app_metadata.studio` + migration Postgres sẵn sàng `20261206161000_billing_orders_and_credits.sql`), có giao diện `/billing`, `/billing/checkout`, `/admin/orders` và link nhanh trên Header, Studio & trang `/price`.
- **Landing Page kiểu Luma Editorial phân dải màu Đen–Trắng–Đen–Trắng–Đá ấm–Trắng thuần sắc, Hero video mặt nước `CREATIVE` 3 bảng màu & Navigation tự đổi màu theo section (07/12/2026):** Giao diện trang chủ (`/`) thiết kế lại theo bố cục tối giản tương phản cao (`reviewlab.`, font `Geist` không chân, không icon AI, không từ ngữ thừa), tách bảng giá sang trang riêng `/price`, **trắng ra trắng – đen ra đen – dải 5 nền đá ấm `#F3F1EC` hiển thị Số người dùng / Đánh giá / Số video tạo**. Gồm dải trắng mỏng đầu trang mời xem gói (`/price`), thanh điều hướng trong suốt trên Hero và **tự động lấy màu nền + đảo tương phản trắng/đen theo từng section đang cuộn qua** (`data-nav-tone="hero"|"white"|"black"|"stone"`), video nền Hero 1080p 25fps lặp mượt 20 giây (`public/media/hero-creative-water.mp4` + poster `hero-creative-water.jpg`, khung Hero `calc(56.25cqi - 50px)`) hiển thị chữ **`CREATIVE`** dưới lớp mặt nước gợn sóng khúc xạ chậm mượt + tia sáng caustic và đổi 4 bộ màu nền/chữ mỗi 5 giây (**Lagoon Aqua** → **Nền trắng – Chữ đen** → **Twilight Indigo** → **Sunset Plum**), tự đồng bộ đảo cực sáng/tối cho thanh điều hướng (`data-nav-tone="hero-light"`) & tiêu đề Hero theo thời gian thực khi chuyển sang pha nền trắng, kèm nút dừng/phát tôn trọng `prefers-reduced-motion` và thanh nhập URL tối giản nổi 50/50 và hộp nhập URL nổi 50/50 có hiệu ứng **gõ chữ tự chạy** nối thẳng vào Studio, dải marquee kỹ thuật (`Crawl4AI`, `FFmpeg`, `Playwright`,...), ảnh Studio 2x Retina nghiêng 3D (`studio-workspace-preview.png`), video 1080p giới thiệu thao tác Creator Studio (`reviewlab-creator-tour.mp4`), cặp định dạng `16:9` + `9:16` thực, thư viện đủ 18 mẫu và 2 ảnh editorial cuối trang (`landing-founders.jpg`, `landing-creators.jpg`). Đạt chuẩn tương phản AA (sáng/tối) và đồng bộ trọn vẹn 5 ngôn ngữ giống Settings Studio (`vi`, `en`, `zh`, `hi`, `es` qua `landing-translations.json`).
- **Ghép video thao tác sản phẩm theo chế độ *Có thao tác sản phẩm* vs *Thuần quảng cáo* (07/12/2026, nhánh `feat/template-product-demo-compositing` — HOÀN TẤT 18/18 MẪU):** Tầng nền dùng chung `worker/render/demo_clips.py` (thu thập `clip-*` / cắt lát fallback, khớp ngữ nghĩa lời thoại ↔ clip `match_demo_clips_semantic` có nối tiếp 2 chiều cho beat tách đôi & chống trùng nhầm trái/phải, tự căn tốc độ chạy hết clip `compute_clip_playback_speed`, tách khung hình JPEG Lanczos `extract_clip_frames_cached`, mặc định Phương án A: bật 12 mẫu Demo/Review/Preset, tắt opt-in 6 mẫu Motion/Editorial/MV), nâng cấp `scene_renderer.py` (`bg_video_fit`, `flags=lanczos`, `tpad=stop_mode=clone` không nhảy lặp giây 0, và chờ `img.decode()` mọi frame chống khung trống khi dựng lại DOM `innerHTML`) & `stage_utils.js` (sửa lỗi co chữ tiêu đề tiếng Việt xuống 14px), gắn bộ chọn 2 chế độ cho 18/18 mẫu trên FE (`creator.tsx`, `flow.tsx`, `i18n.ts` 5 ngôn ngữ). Đã hoàn thiện backend ghép video + kiểm tra trực quan 16:9 cho đủ **18/18 mẫu**: `stomp-typo`, `modular-composer`, `offset-shadow`, `offset-shadow-lite`, `social-media`, `dem-nguoc`, `ban-tin`, `neon`, `pixel`, `chia-doi`, `review-pro`, `explainer-host`, `modular-saas`, `kinetic-promo`, `brand-ribbon`, `light-grunge`, `swiss-lab`, `music-mv`.
- **Chống cắt chữ & lỗi PTS:** Đã thêm `assets/stage_utils.js` (`StageUtils.fitText` + `freezeCssAnimations`) vào toàn bộ stage HTML, `text_budget.py` khóa số từ/ký tự ở cả JSON Schema & prompt cho các script generator, và vá `setpts=...*(PTS-STARTPTS)` trong `ffmpeg.py`.
- **CI Monorepo:** Đã gom CI thống nhất lên [`.github/workflows/ci.yml`](.github/workflows/ci.yml) ở root (tự phát hiện thay đổi cho `worker` và `web`, chạy `ruff` + `pyright` + `pytest` và `eslint` + `tsc` + `pnpm test`).

---

## 2. Nhật ký công việc đã làm (Session Log)

### 2026-12-10 (lần 19) — Chặn triệt để lỗi lọt tiếng Anh/tiếng Việt trên video đa ngôn ngữ (`claims[].text` trong M2, Renderer Preset/Canvas và badge FE)
- **Tóm tắt:**
  - **Chẩn đoán từ ảnh thực tế (`ban-tin` tiếng Hindi):** Badge (`ब्रेकिंग`) và phụ đề (`और वीडियो जनरेशन...`) đã ra tiếng Hindi nhưng tiêu đề lớn bên phải lại hiện tiếng Anh (`Comprehensive model breadth (text, image, video, embeddings) within a...`). Nguyên nhân: prompt M2 (`script_language_prompt_rule`) chỉ nêu tên field cũ/chung chung thay vì chỉ đích danh `scenes[].claims[].text` & `stat_display.label/scope`, nên LLM dịch lời thoại sang Hindi nhưng chép nguyên văn câu tiếng Anh từ PKB vào `claims[].text`, rồi `template_library.py` lấy `claims[0]["text"]` đưa thẳng lên tiêu đề lớn.
  - **Tầng 1 — Siết prompt M2 & tự kiểm/tự sửa sai ngôn ngữ (`language_utils.py`, `m2/generate.py`):**
    - Cập nhật `script_language_prompt_rule(..., for_m2_schema=True)` chỉ đích danh toàn bộ field schema M2 (`concept.title`, `hook.text`, `cta.text`, `scenes[].narration_segments[].text`, `scenes[].subtitle_text`, `scenes[].visual_plan.text`, `scenes[].claims[].text`, `scenes[].claims[].stat_display.label/scope/unit`) và cấm chép nguyên văn câu tiếng Anh/Việt từ PKB vào `claims[].text`.
    - Bổ sung `is_text_wrong_language(text, lang)` và `m2_language_mismatch_feedback(script, lang)`, gắn thẳng vào vòng `feedback` của `generate_script` để tự động kích hoạt lượt sửa `repair` dịch lại mọi field bị dính sai ngôn ngữ.
  - **Tầng 2 — Chắn bảo vệ tại Renderer & bản địa hóa nốt `layouts.py` (`template_library.py`, `design.py`, `canvas.py`, `layouts.py`):**
    - `template_library.py`: truyền `target_lang` vào `_claim_items` và `build_props` — nếu `claims[].text` / `hook_text` / `cta_text` / `stat_display.label/scope` bị dính sai ngôn ngữ (kể cả kịch bản cũ trong DB), tự fallback sang câu thoại tương ứng (`at`) đã đúng ngôn ngữ đích.
    - `design.py` (`_fallback_headline`) và `canvas.py` (`_extract_highlights`): bỏ qua `claim` / `concept_title` bị dính sai ngôn ngữ, ưu tiên `narration` đúng ngôn ngữ.
    - `canvas.py` & `layouts.py`: bổ sung 5 nhãn còn sót (`before`, `with_product`, `highlight_01`, `highlight_02`, `web_experience`) vào `_CANVAS_LABELS` cho đủ 5 ngôn ngữ và thay toàn bộ chuỗi tiếng Việt cứng trong `extract_compare_pair`.
  - **Tầng 3 — Frontend (`AI-review-FE/src/features/p1-local/flow.tsx`):**
    - Bản địa hóa `defaultBadgeForRole(role, lang)` và `fallbackSceneHeadline(..., lang)` cho đủ 5 ngôn ngữ (`vi`, `en`, `zh`, `hi`, `es`) thay vì gửi nhãn badge tiếng Việt cứng vào `scene_overrides`.
- **File sửa:** `AI-review-BE/services/worker/src/worker/{language_utils.py,m2/generate.py,render/template_library.py,render/design.py,render/canvas.py,render/layouts.py}`, `AI-review-BE/services/worker/tests/test_language_utils.py`, `AI-review-FE/src/features/p1-local/flow.tsx`, `memory.md`.
- **Kết quả kiểm tra (sau chỉnh sửa cuối):**
  - Backend `ruff check .` & `ruff format --check .`: **All checks passed! / 225 files already formatted**.
  - Backend `pyright` (7 file sửa): **0 errors, 0 warnings, 0 informations**.
  - Backend `pytest tests/test_language_utils.py tests/m2 tests/test_template_library.py`: **170 passed in 50.61s** (`0 failed`).
  - Frontend (`AI-review-FE`): `eslint src/features/p1-local/flow.tsx` (**0 errors**, 2 cảnh báo có sẵn), `tsc --noEmit` (**exit 0**), `corepack pnpm test` (**63 passed, 0 failed**).
- **Lưu ý còn mở:** Cần khởi động lại Backend Worker (`worker.api` + `worker.runner`) và tải lại FE để áp dụng bản vá cho các video tạo mới.

### 2026-12-10 (lần 18) — Sửa lỗi CI fail trên `main` (2 test Stomp SFX cũ trong `test_kinetic_promo.py` + `cache-dependency-glob` của `setup-uv`)
- **Tóm tắt:**
  - Chẩn đoán log CI run `#48543408603` trên `main`: `Web` pass hoàn toàn, riêng job `Worker` fail 2 test cũ (`test_stomp_typo_registered_scripts_palettes_and_elevenlabs_sfx` và `test_stomp_slot_based_pool_and_anti_repetition_history`) do vẫn kiểm tra các loại SFX chuyển trang đã bỏ (`whoosh`, `slash_cut`, `flash_impact`, `impact_tail`) sau thay đổi đưa `stomp-typo` về thuần 4 lớp bộ gõ acoustic ở phiên `lần 16`.
  - Cập nhật 2 assertion trong `AI-review-BE/services/worker/tests/test_kinetic_promo.py` về đúng tập 4 lớp bộ gõ acoustic (`bass_hit`, `perc_hit`, `perc_accent`, `digital_tick`).
  - Sửa cảnh báo cache trong `.github/workflows/ci.yml`: đổi `cache-dependency-glob` từ `AI-review-BE/services/worker/uv.lock` sang `uv.lock` (do `setup-uv` đã đặt `working-directory: AI-review-BE/services/worker`, tránh lặp đường dẫn).
- **File sửa:** `AI-review-BE/services/worker/tests/test_kinetic_promo.py`, `.github/workflows/ci.yml`, `memory.md`.
- **Kết quả kiểm tra (sau chỉnh sửa cuối):**
  - Backend `ruff check .` & `ruff format --check .`: **All checks passed! / 225 files already formatted**.
  - Backend `pyright tests/test_kinetic_promo.py`: **0 errors, 0 warnings, 0 informations**.
  - Backend `pytest tests/test_kinetic_promo.py tests/test_stomp_audio_quality.py`: **18 passed in 6.58s** (`0 failed`).

### 2026-12-10 (lần 17) — Commit & push đợt âm thanh, popover `Âm thanh` 2 mục, xóa video job và merge nhánh `fix/subtitle-sync-cta-timeout-auth-crawl` vào `main`
- **Tóm tắt:**
  - Tổng hợp các thay đổi từ phiên `lần 11`–`lần 16` trên nhánh `fix/subtitle-sync-cta-timeout-auth-crawl`:
    - Bật tùy chọn **Giọng đọc + Nhạc** (mặc định ElevenLabs) cho đủ 8 mẫu đặc biệt qua `worker/render/voiceover_mix.py`, gộp chọn giọng & nguồn nhạc/SFX vào Popover 2 phần độc lập (`AudioConfigPopover`) và giữ độc lập dưới Backend.
    - Sửa triệt để lỗi rè/vỡ loa âm thanh `stomp-typo` & `swiss-lab`, đồng thời đưa `stomp-typo` về thuần bộ gõ acoustic (bỏ `whoosh` chuyển trang).
    - Bổ sung API `DELETE /jobs/{job_id}` (dọn DB, Supabase Storage và `data/videos/{job_id}`) cùng nút xóa video lỗi / video không đạt trên FE (`flow.tsx`, `local-p1.css`, proxy `route.ts`).
  - Commit sạch (loại trừ 3 file untracked cục bộ ngoài phạm vi: `AI-review-FE/public/images/studio-workspace-preview.jpg`, `From Klickpin.com-*.mp4`, `lumalabs_landing_full_v2.png`), đẩy lên `origin/fix/subtitle-sync-cta-timeout-auth-crawl`, sau đó merge nhánh `fix/subtitle-sync-cta-timeout-auth-crawl` vào `main` và push lên `origin/main`.
- **File tham gia commit:** `AI-review-BE/services/worker/src/worker/api/{db.py,local_db.py,routes.py}`, `AI-review-BE/services/worker/src/worker/render/{elevenlabs_audio.py,ffmpeg.py,kinetic_promo.py,modular_saas.py,sfx.py,stomp_typo.py,swiss_lab.py,voiceover_mix.py}`, `AI-review-BE/services/worker/tests/{api/fakes.py,api/test_delete_video_job.py,runner/fakes.py,test_stomp_audio_quality.py,test_voiceover_mix.py}`, `AI-review-FE/src/app/{api/p1/[...path]/route.ts,studio.css}`, `AI-review-FE/src/features/p1-local/{flow.tsx,local-p1.css,modular-config.ts}`, `AI-review-FE/src/features/studio/{audio-config-popover.tsx,creator.tsx,model.ts}`, `AI-review-FE/tests/voice-template-capabilities.test.mjs`, `memory.md`.

### 2026-12-10 (lần 16) — Đưa âm thanh `stomp-typo` về thuần bộ gõ acoustic (trống dậm, vỗ tay, gõ dùi gỗ, búng tay — bỏ `whoosh` chuyển trang)
- **Tóm tắt:**
  - Phân tích trực tiếp file tham chiếu người dùng gửi (`jthemesco_ssspin.io_1795533479.mp4`): âm thanh chuẩn Stomp Typo hoàn toàn dùng trống dậm, vỗ tay/snare, gõ dùi gỗ/woodblock và dải gõ nhanh 4 nhịp (`~0.08s`), **không** dùng tiếng `whoosh`/`slash_cut` chuyển trang hay tiếng boom điện tử.
  - `stomp_typo.py`: gỡ bỏ toàn bộ `whoosh`, `slash_cut`, `flash_impact`, `impact_tail` khỏi `_plan_stomp_sfx_events`; đồng bộ 100% cảnh chuyển chữ bằng 4 lớp bộ gõ (`bass_hit`, `perc_hit`, `perc_accent`, `digital_tick`) kèm chuỗi gõ dùi 4 nhịp và cú chốt trống + vỗ tay đôi ở `black_flash_lockup` (giảm từ 8 xuống 4 cuộc gọi ElevenLabs SFX).
  - `sfx.py`: nâng cấp `_synth_perc_accent` sang tiếng gõ dùi gỗ/woodblock (`760Hz + 1480Hz`) và `_synth_digital_tick` sang tiếng gõ dùi/búng tay acoustic khô gọn.
  - `elevenlabs_audio.py`: chỉnh lại 4 prompt `bass_hit`, `perc_hit`, `perc_accent`, `digital_tick` sang bộ gõ acoustic phòng thu khô (`foot stomp`, `layered handclap + snare`, `wooden drumstick rimshot / woodblock`, `drumstick click / finger snap`, `no synth`, `no reverb tail`).
  - `tests/test_stomp_audio_quality.py`: thêm test `test_stomp_planner_uses_pure_drums_and_taps_without_transition_whooshes` kiểm tra đủ 12 loại cảnh Stomp chỉ phát đúng 4 lớp bộ gõ, 0 tiếng chuyển trang.
- **File sửa:** `AI-review-BE/services/worker/src/worker/render/{stomp_typo.py,sfx.py,elevenlabs_audio.py}`, `AI-review-BE/services/worker/tests/test_stomp_audio_quality.py`, `memory.md`.
- **Kết quả kiểm tra (sau chỉnh sửa cuối):**
  - Backend `ruff check` & `ruff format --check` (4 file sửa): **All checks passed! / 4 files already formatted**.
  - Backend `pyright` (3 file nguồn sửa): **0 errors, 0 warnings, 0 informations**.
  - Backend `pytest tests/test_stomp_audio_quality.py tests/test_voiceover_mix.py`: **12 passed in 1.28s** (`0 failed`).

### 2026-12-10 (lần 15) — Thêm API `DELETE /jobs/{job_id}` & nút xóa video lỗi / video không đạt trên giao diện
- **Tóm tắt:**
  - **1. Backend (`db.py`, `local_db.py`, `routes.py`):**
    - Bổ sung phương thức `delete(table, filters)` vào `Database` protocol, `PostgrestDatabase`, `LocalDatabase` (và fakes test).
    - Thêm endpoint `DELETE /jobs/{job_id}` (`204 No Content`): kiểm tra quyền sở hữu qua `_read`, chỉ cho xóa job `video` đã kết thúc (`completed` / `failed` / `cancelled`, trả `409` nếu là job `crawl` hoặc đang chạy), xóa bản ghi trong `generation_jobs`, xóa object trên Supabase Storage (nếu có) và dọn thư mục `data/videos/{job_id}` cục bộ.
  - **2. Frontend (`route.ts`, `flow.tsx`, `local-p1.css`):**
    - `AI-review-FE/src/app/api/p1/[...path]/route.ts`: xử lý trả body `null` cho mã `204` an toàn trên Next.js/Undici.
    - `flow.tsx` & `local-p1.css`: xử lý `204` trong `api()`, bổ sung `deleteVideoJob(jobId?)` kèm xác nhận inline 2-click cho video đã xong và xóa ngay cho thẻ lỗi tại cả 3 vị trí:
      1. Thẻ video trong danh sách Automation (`Tải` · `Chỉnh` · **`Xóa`** → `Xác nhận?`).
      2. Thẻ báo lỗi tạo video ở Automation (`Thử lại` · `Thủ công` · **`Xóa video lỗi`**).
      3. Bước 6 Studio thủ công (`stage === "done"`, cả nhánh đạt QA **`Xóa video`** lẫn nhánh không đạt QA **`Xóa video lỗi`**).
- **File tạo/sửa:** `AI-review-BE/services/worker/src/worker/api/{db.py,local_db.py,routes.py}`, `AI-review-BE/services/worker/tests/api/{fakes.py,test_delete_video_job.py}` (mới), `AI-review-BE/services/worker/tests/runner/fakes.py`, `AI-review-FE/src/app/api/p1/[...path]/route.ts`, `AI-review-FE/src/features/p1-local/{flow.tsx,local-p1.css}`, `memory.md`.
- **Kết quả kiểm tra (sau chỉnh sửa cuối):**
  - Backend `ruff check` & `ruff format --check` (6 file sửa/mới): **All checks passed! / already formatted**.
  - Backend `pyright` (`db.py`, `local_db.py`, `routes.py`): **0 errors, 0 warnings, 0 informations**.
  - Backend `pytest tests/api`: **97 passed in 1.06s** (`0 failed`).
  - Frontend (`AI-review-FE`): `tsc --noEmit` (**exit 0**), `eslint` `src/app/api/p1` & `flow.tsx` (**0 errors**, 2 cảnh báo có sẵn tại `flow.tsx` 1396/1405), `corepack pnpm test` (**63 passed, 0 failed**).

### 2026-12-10 (lần 14) — Sửa triệt để lỗi âm thanh rè/vỡ loa trên `stomp-typo` (và `swiss-lab`)
- **Tóm tắt:**
  - **Chẩn đoán thực tế trên 2 job `stomp-typo` (`26c67e8b` & `f548ebd9`):**
    1. `elevenlabs_audio.py:_trim_and_normalize_oneshot` trước đây khuếch đại bất kỳ mẫu nào có `peak > 1e-4` lên `0.90` — khiến mẫu `perc_accent` lỗi gần im lặng (`peak=0.005`, `rms=0.000`) bị kéo gain **180x (+45 dB)** thành nhiễu nền rè nổ liên tục; đồng thời `duration_seconds=0.5` cho one-shot trống quá ngắn dễ ra mẫu lỗi.
    2. `sfx.py:_render_clip` thiếu toàn bộ 13 loại trống/SFX của `stomp-typo` & `swiss-lab` (`bass_hit`, `stomp_kick`, `perc_hit`, `clap_hit`, `perc_accent`, `digital_tick`, `slash_cut`, `flash_impact`, `impact_tail`, `tech_kick`, `tech_clap`, `glitch_blip`, `synth_chord`), làm chế độ `default`/fallback rơi hết về `_synth_pop()` bắn hàng trăm tiếng pop chồng nhau ở 128 BPM.
    3. `sfx.py:build_sfx_track` cắt cứng biên độ `max(-32767, min(32767, ...))` không có chuẩn hóa headroom khi 3–4 nhịp trống/SFX chồng cùng thời điểm, gây vỡ đỉnh sóng vuông (hard clipping).
    4. `stomp_typo.py` & `swiss_lab.py` gắn bộ lọc `aecho=0.88:0.82:38:0.12` + tăng EQ nặng (`+2.5dB/+1.8dB`, `makeup=2`) tạo hiệu ứng lọc lược (comb-filter) rè kim loại trên nền trống 16th-note.
  - **Cách sửa:**
    - `elevenlabs_audio.py`: tăng `duration_seconds` lên `0.6–0.65s` cho các one-shot trống, loại bỏ (trả `None` để fallback sang synth sạch) mọi mẫu có `peak < 0.08` hoặc `rms < 0.004`, thêm fade-in `2ms` + fade-out `25ms`, và giới hạn trần gain chuẩn hóa `<= 3.0x` (đỉnh tối đa `0.82`).
    - `sfx.py`: bổ sung đủ bộ tổng hợp trống/SFX sạch cho cả 13 loại Stomp & Swiss và thêm chuẩn hóa đỉnh tuyến tính (`peak > 0.88 -> scale = 0.88 / peak`) trong `build_sfx_track` để triệt tiêu hoàn toàn hard clipping.
    - `stomp_typo.py` & `swiss_lab.py`: giảm nhẹ mật độ gain groove (`0.60`), bỏ `aecho` + EQ gắt, thay bằng chuỗi lọc sạch (`highpass=f=32, lowpass=f=15500, acompressor=threshold=-16dB:ratio=2.2:attack=8:release=110:makeup=1`).
- **File tạo/sửa:** `AI-review-BE/services/worker/src/worker/render/{elevenlabs_audio.py,sfx.py,stomp_typo.py,swiss_lab.py}`, `AI-review-BE/services/worker/tests/test_stomp_audio_quality.py` (mới), `memory.md`.
- **Kết quả kiểm tra (sau chỉnh sửa cuối):**
  - Backend `ruff check` & `ruff format --check` (5 file sửa/mới): **All checks passed! / 5 files already formatted**.
  - Backend `pyright` (4 file nguồn sửa): **0 errors, 0 warnings, 0 informations**.
  - Backend `pytest tests/test_stomp_audio_quality.py tests/test_voiceover_mix.py`: **11 passed in 1.34s** (`0 failed`).
- **Lưu ý còn mở:** Cần khởi động lại Backend Worker (`worker.api` + `worker.runner`) để áp dụng bản vá âm thanh mới cho lần dựng `stomp-typo` / `swiss-lab` tiếp theo.

### 2026-12-10 (lần 13) — Chuyển ô `Âm thanh` sang Popover chọn đồng thời 2 phần độc lập (Giọng đọc + Nhạc/SFX) và giữ độc lập dưới Backend
- **Tóm tắt:**
  - **1. Frontend Popover chọn đồng thời 2 mục (`AudioConfigPopover`):**
    - Tạo `AI-review-FE/src/features/studio/audio-config-popover.tsx` và style `.composer-audio-trigger` / `.composer-audio-popover` trong `AI-review-FE/src/app/studio.css` (dùng Popover API `popover="auto"` + CSS Anchor Positioning `@supports (position-area: block-end)` kèm fallback `@supports not` theo Modern Web Guidance).
    - Trên thanh composer (`creator.tsx` & `flow.tsx`): vẫn chỉ chiếm **1 ô `Âm thanh` duy nhất** hiển thị tóm tắt cả 2 lựa chọn (VD: `ElevenLabs · Nhạc ElevenLabs`); bấm mở ra gồm 2 mục độc lập có dấu chọn (`✓`) riêng:
      1. **Giọng đọc:** mặc định ElevenLabs (`auto`), 9 giọng ElevenLabs, 1 giọng Edge miễn phí (`vi-VN-HoaiMyNeural`), và tùy chọn **Không dùng giọng đọc (Chỉ nhạc + SFX)** cho 8 mẫu đặc biệt.
      2. **Nhạc nền & SFX:** luôn hiển thị bên dưới với 2 lựa chọn **Nhạc + SFX · ElevenLabs** (`elevenlabs-fresh`) và **Nhạc + SFX · Mặc định** (`default`) — chọn giọng ở trên không làm mất lựa chọn ở dưới.
    - Cập nhật `flow.tsx` (cả Automation lẫn Bước 4 Studio cho `modular-saas`, `stomp-typo`, `swiss-lab`) và `creator.tsx` luôn gửi độc lập cả `audio_mode` + `tts_voice` lẫn `sfx_source` + `use_elevenlabs_audio`.
  - **2. Backend tôn trọng đồng thời cả Giọng đọc lẫn Nguồn nhạc/SFX:**
    - `modular_saas.py`, `stomp_typo.py`, `swiss_lab.py`, `kinetic_promo.py`: bỏ ép tắt `use_elevenlabs_audio` khi `audio_mode="voiceover"`, chỉ tắt ElevenLabs SFX/BGM khi `sfx_source == "default"` (hoặc `use_elevenlabs_audio=False`), giúp người dùng kết hợp đồng thời giọng đọc ElevenLabs/Edge với Nhạc + SFX ElevenLabs hoặc Mặc định.
- **File tạo/sửa:** `AI-review-FE/src/features/studio/audio-config-popover.tsx` (mới), `AI-review-FE/src/app/studio.css`, `AI-review-FE/src/features/studio/creator.tsx`, `AI-review-FE/src/features/p1-local/flow.tsx`, `AI-review-FE/tests/voice-template-capabilities.test.mjs`, `AI-review-BE/services/worker/src/worker/render/{modular_saas.py,stomp_typo.py,swiss_lab.py,kinetic_promo.py}`, `memory.md`.
- **Kết quả kiểm tra (sau chỉnh sửa cuối):**
  - Backend `ruff check` & `ruff format --check` (4 file sửa): **All checks passed! / 4 files already formatted**; `pyright`: **0 errors, 0 warnings, 0 informations**; `pytest tests/test_voiceover_mix.py`: **7 passed** (`0.68s`).
  - Frontend (`AI-review-FE`): `tsc --noEmit` (**exit 0**), `eslint` 4 file sửa/mới (**0 errors**, 2 cảnh báo có sẵn tại `flow.tsx` 1393/1402), `corepack pnpm test` (**63 passed, 0 failed**).

### 2026-12-10 (lần 12) — Gộp `Giọng đọc` vào chung 1 dropdown `Âm thanh`, mặc định ElevenLabs & giữ duy nhất 1 giọng Edge miễn phí
- **Tóm tắt:**
  - `AI-review-FE/src/features/studio/model.ts`: bỏ `vi-VN-NamMinhNeural` khỏi `videoVoices` — chỉ giữ `"auto"` (`Mặc định hệ thống (ElevenLabs)`), 9 giọng ElevenLabs (`el:*`) và duy nhất **1 giọng Edge miễn phí** (`vi-VN-HoaiMyNeural`); đổi fallback migrate giọng cũ trong `parseStudio` sang `"auto"`.
  - `AI-review-FE/src/features/p1-local/flow.tsx` & `AI-review-FE/src/features/studio/creator.tsx`: gộp 2 ô `Âm thanh` + `Giọng đọc` thành **1 dropdown `Âm thanh` duy nhất** với `<optgroup label="Giọng đọc + Nhạc">` (chứa `videoVoices`, mặc định `voice:auto` ElevenLabs) và `<optgroup label="Chỉ nhạc + SFX">` (`Nhạc + SFX · ElevenLabs`, `Nhạc + SFX · Mặc định`) cho cả 8 mẫu toggleable (`modular-saas`, `stomp-typo`, `swiss-lab`, `kinetic-promo`, `modular-composer`, `explainer-host`, `brand-ribbon`, `light-grunge`) ở thanh Automation, trang chủ Creator và Bước 4 Studio thủ công (3 mẫu mới); 9 mẫu classic dùng cùng 1 ô `Âm thanh` chọn trực tiếp từ `videoVoices`; `music-mv` giữ badge `Nhạc AI / Upload`. Đổi fallback `resolvedVoice` ở `flow.tsx` sang `"auto"` và cập nhật mô tả `modular-saas` trong `TEMPLATE_CATALOG`.
  - `AI-review-FE/tests/voice-template-capabilities.test.mjs`: bổ sung test kiểm tra `videoVoices` mặc định `"auto"` + giữ đúng 1 giọng Edge (`vi-VN-HoaiMyNeural`) và kiểm tra dropdown `Âm thanh` gộp chung `voice:` / `music-sfx:`.
- **File sửa:** `AI-review-FE/src/features/studio/{model.ts,creator.tsx}`, `AI-review-FE/src/features/p1-local/flow.tsx`, `AI-review-FE/tests/voice-template-capabilities.test.mjs`, `memory.md`.
- **Kết quả kiểm tra (sau chỉnh sửa cuối):**
  - Frontend (`AI-review-FE`): `tsc --noEmit` (với `--max-old-space-size=4096`, **exit 0**), `eslint` 4 file sửa (**0 errors**, 2 cảnh báo có sẵn tại `flow.tsx` 1392/1401), `corepack pnpm test` (**63 passed, 0 failed**).

### 2026-12-10 (lần 11) — Bật tùy chọn **Giọng đọc + Nhạc** (mặc định ElevenLabs) & bộ chọn **Giọng đọc** cho đủ 8 mẫu đặc biệt (trừ `music-mv`)
- **Tóm tắt:**
  - **1. Backend hỗ trợ voiceover cho `modular-saas`, `stomp-typo`, `swiss-lab`:**
    - Tạo module dùng chung `worker/render/voiceover_mix.py` gồm `extract_voiceover_segments` (trích lời đọc M2 hoặc fallback text từ scene; giữ Hook + CTA + phần giữa vừa ngân sách cho các nhịp ngắn `< 28s`), `synthesize_timeline_voiceover` (ưu tiên `synthesize_continuous`, fallback ghép đoạn FFmpeg 48kHz stereo) và `mix_voiceover_over_bed` (`sidechaincompress` tự giảm âm nhạc/SFX nền).
    - Nối tham số `tts: Synthesizer | None = None` từ `ffmpeg.py:_render_video_impl` vào `render_modular_saas`, `render_stomp_typo` và `render_swiss_lab`. Khi `audio_mode="voiceover"`, 3 renderer tự tổng hợp giọng đọc, co giãn nhẹ thời lượng cảnh nếu giọng dài hơn timeline gốc, tắt `vocal_tag` chồng lên lời thoại và trộn tự giảm âm nền (`tts_provider`, `audio_mode="voiceover"` trong manifest).
  - **2. Frontend mở chọn giọng đọc & đặt mặc định `Giọng đọc + Nhạc` cho đủ 8 mẫu (ngoại trừ `music-mv`):**
    - `modular-config.ts`: bật `usesTtsVoice: true` và `audioModeToggle: true` cho `"modular-saas"`, `"stomp-typo"`, `"swiss-lab"` (cùng với `kinetic-promo`, `modular-composer`, `explainer-host`, `brand-ribbon`, `light-grunge` là đủ **8 mẫu**; giữ nguyên `music-mv` `usesTtsVoice: false`).
    - `flow.tsx` & `creator.tsx`: đổi mặc định `kineticAudioMode` / `p1AudioMode` sang `"voiceover"`, đưa option `Giọng đọc + Nhạc` lên đầu danh sách `Âm thanh` (trên `Nhạc + SFX · ElevenLabs` và `Nhạc + SFX · Mặc định`) để ô chọn `Giọng đọc` (`videoVoices` ElevenLabs/Edge) hiển thị sẵn ngay cạnh; bỏ danh sách loại trừ 5 mẫu cũ khi gửi `tts_voice`, chỉ bật `use_elevenlabs_audio`/`sfx_source` khi ở chế độ `music-sfx`, truyền `audio_mode` cho `modular-saas`/`stomp-typo`/`swiss-lab`, và thêm mục `Chế độ âm thanh` + `Giọng đọc` vào Bước 4 Studio thủ công cho cả 3 mẫu.
    - `model.ts`: cập nhật mô tả `modular-saas` (bỏ chữ `không TTS`).
  - **3. Tests bổ sung:** `tests/test_voiceover_mix.py` (7 tests) và `AI-review-FE/tests/voice-template-capabilities.test.mjs` (2 tests).
- **File tạo/sửa:** `AI-review-BE/services/worker/src/worker/render/voiceover_mix.py` (mới), `AI-review-BE/services/worker/src/worker/render/{ffmpeg.py,modular_saas.py,stomp_typo.py,swiss_lab.py}`, `AI-review-BE/services/worker/tests/test_voiceover_mix.py` (mới), `AI-review-FE/src/features/p1-local/{modular-config.ts,flow.tsx}`, `AI-review-FE/src/features/studio/{creator.tsx,model.ts}`, `AI-review-FE/tests/voice-template-capabilities.test.mjs` (mới), `memory.md`.
- **Kết quả kiểm tra (sau chỉnh sửa cuối):**
  - Backend `ruff check` & `ruff format --check` (6 file nguồn/test sửa & tạo mới): **All checks passed! / already formatted**.
  - Backend `pyright` (5 file nguồn sửa & tạo mới): **0 errors, 0 warnings, 0 informations**.
  - Backend `pytest tests/test_voiceover_mix.py tests/runner/test_local_video.py tests/test_demo_clips.py`: **47 passed in 94.65s (0:01:34)** (`0 failed`).
  - Frontend (`AI-review-FE`): `tsc --noEmit` (với `--max-old-space-size=4096`, **exit 0**), `eslint` 5 file sửa/mới (**0 errors**, 2 cảnh báo có sẵn tại `flow.tsx` 1392/1401), `corepack pnpm test` (**62 passed, 0 failed**).
- **Lưu ý còn mở:** Cần khởi động lại Backend Worker (`worker.api` + `worker.runner`) và tải lại giao diện FE để áp dụng tùy chọn giọng đọc mới cho `modular-saas`, `stomp-typo`, `swiss-lab` (9 mẫu classic còn lại vẫn luôn bật ElevenLabs TTS; riêng `music-mv` giữ chế độ bài hát vocal).

### 2026-12-10 (lần 10) — Việt hóa/đa ngôn ngữ nhãn giao diện render & FE Studio preview (5 ngôn ngữ), sửa ô vuông ký tự Hindi và tăng thời lượng kịch bản lên ~42–55s
- **Tóm tắt:**
  - **1. Loại bỏ nhãn UI tiếng Việt bị dính khi chọn ngôn ngữ khác (`vi` / `en` / `zh` / `hi` / `es`) & sửa lỗi font mũi tên tiếng Hindi:**
    - `worker/render/canvas.py`: bổ sung bảng `_CANVAS_LABELS`, `ui_label(key, lang=None)` và `format_cta_button(product_name, max_len=20, lang=None)` cho cả 5 ngôn ngữ (`vi`, `en`, `zh`, `hi`, `es`); riêng `hi` dùng `"{clean_name} जानें >"` để tránh ô vuông thiếu glyph `▯` của ký tự `→` trên `Nirmala.ttc`, đồng thời thay 3 chuỗi cứng còn lại trong `canvas.py`.
    - Thay toàn bộ nhãn/CTA tiếng Việt cứng (`Khám phá`, `ĐIỂM NỔI BẬT`, `TRẢI NGHIỆM`, `GÓI BẮT ĐẦU`, `NÂNG CẤP PRO`, `SỐ LIỆU THẬT`, `DEMO THỰC TẾ`, `TÍNH NĂNG`, `BẢNG GIÁ`, v.v.) bằng `ui_label` / `format_cta_button` tại `offset_lite_canvas.py`, `review_pro_canvas.py`, `social_canvas.py`, `ffmpeg.py` (`ICON_RULES`, `_graphic_cues` và 5 fallback `"ĐIỂM NỔI BẬT"`), `kinetic_promo.py` (`line1_pre`, `prompt_pre`).
    - `worker/render/design.py`: cập nhật `_fallback_headline(..., language="vi")` theo `ui_label("explore", norm_lang)` và import `ui_label` cục bộ bên trong hàm để tránh circular import với `canvas.py`.
    - `assets/template_library/presets/ban-tin.css` & `worker/render/template_library.py`: đổi badge thành `content: var(--news-badge, "TIN NHANH");`, xác định `target_lang = resolve_video_language(options, script)` và truyền `lang` vào `compose_scene_html` (`<html lang="...">` + `--news-badge` theo `ui_label("news_badge", lang)`).
    - `AI-review-FE/src/features/p1-local/flow.tsx`: thêm `PREVIEW_UI_LABELS` theo `effectiveScriptLanguage` thay cho fallback tiếng Việt ở Studio preview (và dùng `>` cho CTA tiếng Hindi).
  - **2. Tăng mục tiêu thời lượng video từ ~26–28s lên ~42–55s:**
    - `AI-review-BE/services/worker/.env` & `.env.example`: cập nhật `M2_NARRATION_MIN_SYLLABLES=160`, `M2_NARRATION_MAX_SYLLABLES=210` (cũ `90`–`135`), và `.env` đặt `M2_SYLLABLES_PER_S=3.75` (cũ `2.5`).
    - `worker/m2/prompt.py`: cập nhật `build_system_prompt` hướng đến thời lượng ~42–55s với định mức ngôn ngữ cụ thể (`185–240` chữ Hán cho `zh`, `125–165` từ cho `en`/`hi`/`es`) và giữ nguyên luật `BẢO TOÀN CTA NGƯỜI DÙNG`.
  - **3. Tests bổ sung:** `test_localized_ui_labels_and_cta_button_all_5_languages`, `test_graphic_cues_design_canvas_and_template_library_non_vi` (`tests/test_language_utils.py`), và `test_system_prompt_targets_42_55s_and_localized_word_budget` (`tests/m2/test_generate.py`).
- **File sửa:** `AI-review-BE/services/worker/.env` (local), `AI-review-BE/services/worker/.env.example`, `AI-review-BE/services/worker/src/worker/render/{canvas.py,offset_lite_canvas.py,review_pro_canvas.py,social_canvas.py,ffmpeg.py,design.py,kinetic_promo.py,template_library.py}`, `AI-review-BE/services/worker/src/worker/render/assets/template_library/presets/ban-tin.css`, `AI-review-BE/services/worker/src/worker/m2/prompt.py`, `AI-review-BE/services/worker/tests/{test_language_utils.py,m2/test_generate.py}`, `AI-review-FE/src/features/p1-local/flow.tsx`, `memory.md`.
- **Kết quả kiểm tra (sau chỉnh sửa cuối của từng phần):**
  - Backend `ruff check` & `ruff format --check` (11 file Python sửa/test): **All checks passed! / 11 files already formatted**.
  - Backend `pyright` (9 file nguồn sửa): **0 errors, 0 warnings, 0 informations**.
  - Backend `pytest tests/test_language_utils.py tests/m2 tests/runner/test_local_video.py tests/test_demo_clips.py`: **188 passed, 0 failed** (`94.12s`).
  - Frontend (`AI-review-FE`): `tsc --noEmit` (**exit 0**), `eslint src/features/p1-local/flow.tsx` (**exit 0**, 2 cảnh báo có sẵn tại dòng 1392/1401), `corepack pnpm test` (**60 passed, 0 failed**).
- **Lưu ý còn mở:** Cần khởi động lại Backend Worker để nạp `.env` mới và **tạo lại kịch bản mới** để nhận độ dài ~42–55s (render lại bằng kịch bản cũ đã sinh trước đó vẫn giữ độ dài lời thoại cũ).
- **Git commit/push:** Tổng hợp các thay đổi từ phiên `lần 8`–`lần 10` (AI UI Tour & Smart-Zoom-Smart, sàn thời lượng clip cắt lát `3.5s–6.0s`, Việt hóa/đa ngôn ngữ nhãn UI & CTA 5 ngôn ngữ + sửa lỗi glyph tiếng Hindi `>`, và mục tiêu thời lượng kịch bản 42–55s) chuẩn bị commit và push lên nhánh `fix/subtitle-sync-cta-timeout-auth-crawl`.

### 2026-12-10 (lần 9) — Nâng sàn thời lượng clip cắt lát lên `3.5s–6.0s` & nới nhịp chờ AI UI Tour
- **Tóm tắt:**
  - **1. Sàn thời lượng & đệm cửa sổ trong `worker/auth/slicer.py`:**
    - Nâng `min_clip_s` mặc định của `plan_scene_segments` từ `1.6s` lên `3.5s` (`max_clip_s=6.0s`, fallback chia lát thủ công dùng `/ 4.5`); nâng giới hạn `overview` đầu lên `max(4.2, min_clip_s)`.
    - Bổ sung `pre_pad_s=0.55` trong `_fit_window` và khi nới các cửa sổ ngắn dưới `min_clip_s`, ưu tiên nới `25%` về trước / `75%` về sau để người xem kịp nhìn rõ phản hồi giao diện.
    - Thêm `feature_action` vào `reveal_roles` (cùng `navigation`, `config_panel`, `tool_action`, `prompt_input`), dùng `post_pad=1.8` cho `prompt_input` và `1.25` cho các `reveal_roles` khác.
    - Trong `slice_walkthrough_media`, nhân `min_clip_s` và `max_clip_s` theo `playback_speed` trước khi gọi `plan_scene_segments` để clip phát ra vẫn đạt >= `3.5s` ngay cả khi chọn tốc độ `1.25x`–`1.5x`.
  - **2. Nhịp chờ thực thi trong `worker/auth/tour.py` & `worker/auth/browser.py`:**
    - `run_ai_tour` (`tour.py`): nới `settle_ms` cho click `left_sidebar` (`1300–1800ms`), `right_panel` (`1050–1500ms`), vùng khác (`1000–1500ms`), giữ tối thiểu `1600ms` khi đổi URL và `650–1000ms` sau `scroll`/`scroll_panel`.
    - `BrowserWindowManager.run_ai_tour` (`browser.py`): nới ngưỡng Vòng 2 lên `elapsed_s < 34.0` và chờ thêm `1200ms` cuối phiên khi `auto_stop=True` trước khi dừng quay.
  - **3. Không chẻ đôi clip ngắn khi ghép video (`worker/render/ffmpeg.py`):**
    - Trong `_apply_p1_demo_clips_mode`, nâng ngưỡng chẻ đôi clip giữa 2 beat liên tiếp từ `clip.duration_s >= 2.0` lên `>= 5.5` để clip `3.5s–5.0s` không bị cắt làm đôi còn dưới `2.5s`.
- **File sửa:** `AI-review-BE/services/worker/src/worker/auth/{slicer.py,tour.py,browser.py}`, `AI-review-BE/services/worker/src/worker/render/ffmpeg.py`, `AI-review-BE/services/worker/tests/test_auth_slicer.py`, `memory.md`.
- **Kết quả kiểm tra (sau chỉnh sửa cuối):**
  - Backend `ruff check` & `ruff format --check` trên 5 file Python sửa/test: **All checks passed! / 5 files already formatted**.
  - Backend `pyright` trên 4 file nguồn sửa: **0 errors, 0 warnings, 0 informations**.
  - Backend `pytest tests/test_auth_slicer.py tests/test_auth_tour.py tests/test_demo_clips.py tests/runner/test_local_video.py`: **59 passed, 0 failed** (130.25s).
- **Lưu ý còn mở:** Cần khởi động lại Backend Worker (`worker.api` + `worker.runner`) để áp dụng tham số thời lượng và nhịp chờ mới cho phiên quay tiếp theo.

### 2026-12-10 (lần 8) — Sửa 4 nguyên nhân khiến AI UI Tour ít thao tác, cắt mất Smart-Zoom-Smart và render thiếu/lệch clip
- **Tóm tắt:**
  - **1. Lọc bước `Escape`/tiện ích khỏi danh sách clip (`slicer.py`, `tour.py`):**
    - `infer_scene_role` ánh xạ `op="press"` → `scene_role="dismiss"` và `op="wait"` → `scene_role="wait"`; `decide_zoom_policy` giữ `zoom_mode="none"` cho hai vai trò này.
    - `plan_scene_segments` lọc bỏ các marker `dismiss`/`wait`/`press`/`wait` đứng lẻ sau khi đã gộp cặp `type` + submit (`Run`/`Send`/`Enter`); `execute_ai_tour` (`tour.py:run_ai_tour`) không lưu ảnh PNG cho các bước `dismiss`/`wait` vô ích.
  - **2. Bảo toàn phần hiển thị kết quả & Smart-Zoom-Smart của `prompt_input` (`slicer.py`):**
    - Tăng mặc định `max_clip_s` từ `5.0s` → `6.0s`, nới `prompt_input` lên `eff_max=10.5s` & `post_pad=1.6s` (các `reveal_roles` khác `0.95s`).
    - Thêm `preserve_end=True` trong `_fit_window` cho `reveal_roles` để neo sát cuối sự kiện thay vì cắt giữa cửa sổ, giữ trọn pha hiện kết quả AI và pha nhả về `1.0x`.
    - Điều chỉnh pha `compute_zoom_level` (`return_to_wide=True`) thành: `0.00–0.18` zoom-in, `0.18–0.56` giữ cận, `0.56–0.78` nhả mượt về `1.0x`, `0.78–1.00` giữ toàn cảnh.
  - **3. Tăng ngân sách bước & bổ sung AI Tour Vòng 2 thích ứng (`browser.py`, `playbooks.py`, `tour.py`, `schemas.py`, `flow.tsx`):**
    - Tăng mặc định `max_steps` từ `8` → `10` (schema cho phép tối đa `12`) ở `LoginAiTourRequest`, `plan_ai_tour`, `BrowserWindowManager.run_ai_tour` và `AI-review-FE/src/features/p1-local/flow.tsx`.
    - Cập nhật `playbooks.py` (`build_tour_system_prompt` và `ai-workspace`): nhắm `7–10` bước thực chất (`20–32s`), bỏ ví dụ `Escape` khỏi `few_shot_example` và nhắc tránh `Escape` thừa; tăng thời gian chờ sau bước submit (`execute_ai_tour`) lên `2600–3800ms`.
    - Bổ sung **Vòng 2 thích ứng** trong `BrowserWindowManager.run_ai_tour` (`browser.py`) ngay trong cùng phiên ghi hình: khi trang đổi URL sau thao tác (vd `/apps` → `/apps/<id>?showPreview=true`) hoặc Vòng 1 đạt `< 6` bước thực chất trong ngân sách thời gian/bước còn lại, tự quét DOM + chụp ảnh mới và lập kế hoạch tiếp tối đa `min(remaining_steps, 5)` bước mà không lặp lại bước đã làm.
  - **4. Nâng cấp xếp hạng clip ngữ nghĩa & lấp đủ các cảnh chưa có media (`demo_clips.py`, `ffmpeg.py`):**
    - Thêm trường `zoom_mode` vào `DemoClip` (`demo_clips.py`), lọc bỏ clip `dismiss`/`wait` trong `collect_product_demo_clips` khi còn clip thao tác thật, bổ sung từ khóa tiếng Trung (`zh`) + vai trò slicer thật (`prompt_input`, `tool_action`, `config_panel`, `navigation`, `feature_action`) vào `_SEMANTIC_CONCEPTS` và hàm chấm điểm `score_clip_for_scene_text` (ưu tiên `prompt_input` & `smart_zoom`, trừ điểm mạnh clip `dismiss`/`wait`).
    - Sửa `_apply_p1_demo_clips_mode` (`ffmpeg.py`): bỏ điều kiện `or item.get("asset") is None` (chỉ bỏ qua `cta`/`outro`, còn `pricing` không có clip/ảnh bảng giá vẫn được giữ thẻ sạch ở logic tiếp theo) để các cảnh feature/checklist chưa có ảnh sẵn vẫn nhận được clip demo chưa dùng.
- **File sửa:** `AI-review-BE/services/worker/src/worker/auth/{slicer.py,tour.py,playbooks.py,browser.py}`, `AI-review-BE/services/worker/src/worker/api/schemas.py`, `AI-review-BE/services/worker/src/worker/render/{demo_clips.py,ffmpeg.py}`, `AI-review-BE/services/worker/tests/{test_auth_slicer.py,test_auth_tour.py,test_demo_clips.py}`, `AI-review-FE/src/features/p1-local/flow.tsx`, `memory.md`.
- **Kết quả kiểm tra (sau chỉnh sửa cuối):**
  - Backend `ruff check` & `ruff format --check` trên 10 file Python sửa/test: **All checks passed! / 10 files already formatted**.
  - Backend `pyright` trên 7 file nguồn sửa: **0 errors, 0 warnings, 0 informations**.
  - Backend `pytest tests/test_auth_slicer.py tests/test_auth_tour.py tests/test_demo_clips.py tests/runner/test_local_video.py`: **59 passed, 0 failed** (98.53s).
  - Frontend `tsc --noEmit`: **0 errors**; `eslint src/features/p1-local/flow.tsx`: **0 errors** (`2` warning `react-hooks/exhaustive-deps` có sẵn); `corepack pnpm test`: **60 passed, 0 failed**.
- **Lưu ý còn mở:** Cần khởi động lại Backend Worker (`worker.api` + `worker.runner`) và Frontend dev server (hoặc rebuild) trước khi chạy lại luồng quay chrome thật + dựng video trên URL mới.

### 2026-12-10 (lần 7) — Cho phép đóng gói trực tiếp phiên đăng nhập Chrome thật ở đường dẫn như `/apps` mà không bị `robots_disallow` chặn
- **Tóm tắt:**
  - **Nguyên nhân:** `Crawl4AICrawlStep.__call__` (`worker/runner/steps.py`) khi thấy `authenticated-page.txt` vẫn bọc qua `crawl_product(...)`, nên hệ thống vẫn tải `robots.txt` công khai và báo `robots_disallow` khi người dùng chủ động mở các đường dẫn ứng dụng sau đăng nhập (như `https://aistudio.google.com/apps`).
  - **Khắc phục (`worker/runner/steps.py`):** Thêm `_crawl_result_from_authenticated_capture` để đóng gói trực tiếp `authenticated-page.txt` (kèm `final_url` từ `captured-media/metadata.json` nếu có) qua `LocalPageStore` thành `CrawlResult` với `robots_rule="authenticated_session"` mà không gọi crawler công khai `crawl_product`; vẫn giữ nguyên kiểm tra `normalize_product_url` (chống SSRF) và từ chối nội dung rỗng (`NO_CONTENT`). Luồng crawl công khai khi chưa có `authenticated-page.txt` giữ nguyên kiểm tra `robots.txt` nghiêm ngặt.
- **File sửa:** `AI-review-BE/services/worker/src/worker/runner/steps.py`, `AI-review-BE/services/worker/tests/runner/test_steps.py`, `memory.md`.
- **Kết quả kiểm tra:**
  - `ruff check` & `ruff format --check` trên `steps.py` và `test_steps.py`: **All checks passed! / 2 files already formatted**.
  - `pyright src/worker/runner/steps.py`: **0 errors, 0 warnings, 0 informations**.
  - `pytest tests/runner/test_steps.py tests/runner/test_runner.py tests/m1/test_service.py tests/m1/test_firecrawl.py`: **75 passed, 0 failed** (trong 2.07s).
- **Lưu ý còn mở:** Cần khởi động lại Job Runner (`worker.runner`) để áp dụng thay đổi mới.

### 2026-12-10 (lần 6) — Sửa lỗi highlight phụ đề ASS trễ/lệch nhịp so với giọng đọc (CJK/URL/số/dấu câu)
- **Tóm tắt:**
  - **Nguyên nhân:** `_caption_chunks` chỉ tách từ theo khoảng trắng (`text.split()`), làm cả câu tiếng Trung dài bị gộp thành 1–2 token; đồng thời `_caption_chunk_spans` và `_align_chunk_word_timings` bỏ qua nội dung `WordTiming.text` mà chia đều theo tỷ lệ số token và đếm cả dấu câu rời (`{"text": "."}`), gây lệch nhịp highlight tới 2–4 giây (đặc biệt trên video tiếng Trung/CJK có URL/tên tiếng Anh hoặc khi TTS đọc tách số/dấu câu).
  - **Khắc phục (`worker/render/ffmpeg.py`):**
    - Thêm `_tokenize_caption_text` (giữ nguyên khoảng trắng gốc qua `(sep_before, token)`, tách cụm 2 chữ CJK liên tiếp không chèn khoảng trắng giả, giữ nguyên cụm Latin/số/URL như `aistudio.google.com` hay `100%`, gắn dấu câu đóng vào token đứng trước) và `_chunk_caption_tokens` (tách cụm hiển thị theo giới hạn trực quan và ưu tiên ngắt đúng dấu câu CJK).
    - Thêm `_align_tokens_to_word_timings`: lọc bỏ `WordTiming` chỉ chứa dấu câu, đối chiếu chuỗi ký tự hiển thị với chuỗi `WordTiming.text` qua `difflib.SequenceMatcher` + nội suy tuyến tính cho các phần mở rộng (như `100%` ↔ `một trăm phần trăm`), ánh xạ chính xác mốc `start_s`/`end_s` của từng token và từng cụm phụ đề trong `_ass(...)`.
    - Cập nhật kiểm tra khớp độ dài `subtitle_text` vs `narration` trong `render_video` sang `_tokenize_caption_text(...)` để xử lý đúng cả CJK.
- **File sửa:** `AI-review-BE/services/worker/src/worker/render/ffmpeg.py`, `AI-review-BE/services/worker/tests/runner/test_local_video.py`, `memory.md`.
- **Kết quả kiểm tra:**
  - `ruff check` & `ruff format --check` trên `src/worker/render/ffmpeg.py` và `tests/runner/test_local_video.py`: **All checks passed! / 2 files already formatted**.
  - `pyright src/worker/render/ffmpeg.py`: **0 errors, 0 warnings, 0 informations**.
  - `pytest tests/runner/test_local_video.py`: **28 passed, 0 failed** (trong 94.69s, gồm 2 test mới kiểm tra câu tiếng Trung có URL/Latin và câu tiếng Việt có `100%` + dấu chấm rời).
  - Đối chiếu thực tế với `audio/full.json` của job `072da05c-a87d-47b6-bb56-fdcc7a587fef` và kiểm tra 3 khung hình render từ FFmpeg (`打开`, `Playground，`, `aistudio.google.com`): timestamp highlight khớp sát từng token trong `WordTiming` và hiển thị cân đối không khoảng trắng thừa.
- **Lưu ý còn mở:** Cần khởi động lại Job Runner (`worker.runner`) nếu đang chạy sẵn để nhận mã render mới.

### 2026-12-10 (lần 5) — Khắc phục dứt điểm lỗi `cta.text không giữ nguyên nội dung người dùng cung cấp` & bổ sung log chẩn đoán M2
- **Tóm tắt:**
  - **Frontend (`flow.tsx`):** Đồng bộ `defaultProductCta(productName, websiteUrl, language?)` theo đủ 5 ngôn ngữ kịch bản (`vi`, `en`, `zh`, `hi`, `es`, mặc định `vi`) và truyền ngôn ngữ kịch bản tại cả 3 điểm gọi trong Automation & Thủ công, tránh gửi `cta.text` tiếng Việt khi chạy ngôn ngữ khác.
  - **Prompt & Repair (`worker/m2/prompt.py`, `worker/m2/repair.py`):** Bổ sung chỉ thị `BẢO TOÀN CTA NGƯỜI DÙNG` ngay sau quy tắc ngôn ngữ trong `build_system_prompt` khi có `content_context.cta.text`; mở rộng `validator_feedback(..., inp=...)` để trích dẫn nguyên văn `requested_cta.text` khi lỗi `cta.text` / kết câu cảnh `cta` xuất hiện.
  - **Cơ chế tự đồng bộ CTA an toàn (`worker/m2/generate.py`):** Thêm `_align_requested_cta` trong `_evaluate` (giữ nguyên `raw` trong `stages` và giữ nguyên kiểm tra nghiêm ngặt ở `validate.py`): khi LLM làm lệch dấu chấm/diễn đạt lại `cta.text` hoặc `cta.destination`, tự khôi phục đúng `content_context.cta` và đồng bộ đoạn kết cảnh cuối `role: "cta"` (giữ nguyên claim nếu segment cuối gắn claim bằng cách nối thêm segment mới), kèm cảnh báo `worker_enforced_requested_cta` / `worker_enforced_requested_cta_destination`.
  - **Log chẩn đoán (`worker/api/generator.py`):** Thêm `log.warning(...)` ghi `error_code`, `language`, `errors`, `requested_cta`, `initial_cta`, `repair_cta` khi sinh kịch bản M2 thất bại.
- **File sửa:** `AI-review-FE/src/features/p1-local/flow.tsx`, `AI-review-BE/services/worker/src/worker/m2/prompt.py`, `AI-review-BE/services/worker/src/worker/m2/repair.py`, `AI-review-BE/services/worker/src/worker/m2/generate.py`, `AI-review-BE/services/worker/src/worker/api/generator.py`, `AI-review-BE/services/worker/tests/m2/test_generate.py`, `AI-review-BE/services/worker/tests/m2/test_repair.py`, `memory.md`.
- **Kết quả kiểm tra:**
  - Backend: `ruff check` & `ruff format --check` trên 6 file Python đã sửa (**pass**, 6 files formatted); `pyright` trên 4 module nguồn (**0 errors, 0 warnings, 0 informations**); `pytest tests/m2 tests/api/test_generate_script.py` (**142 passed, 0 failed** trong 2.09s).
  - Frontend: `tsc --noEmit` (**0 errors**), `eslint src/features/p1-local/flow.tsx` (**0 errors**, còn 2 warning `exhaustive-deps` có sẵn), `corepack pnpm test` (**60 passed, 0 failed**).
- **Lưu ý còn mở:** Cần khởi động lại Backend Worker API & Frontend nếu đang chạy sẵn để nhận bản sửa mới.

### 2026-12-10 (lần 4) — Tăng giới hạn sinh kịch bản lên 5 phút & sửa lỗi phụ đề ASS bị lệch/che màu nền
- **Tóm tắt:**
  - **Tăng timeout mặc định sinh kịch bản lên 300 giây (5 phút):**
    - Đổi mặc định `script_generation_timeout_s` trong `Settings` và `Settings.from_env` (`SCRIPT_GENERATION_TIMEOUT_S`) từ `120.0` lên `300.0`; cập nhật `.env.example`, `p1-api-runtime-notes.md` và `tests/test_settings.py`.
  - **Sửa lỗi nền phụ đề `BorderStyle=3` bị lệch và đè vệt tối trong `worker/render/ffmpeg.py` (`_ass`, `_highlight_ass`):**
    - Nguyên nhân: Đổi `\3c` / `\rCaption` ngay trong một dòng `Caption` dùng `BorderStyle=3` khiến `libass` tách dòng thành nhiều run và vẽ hộp đệm `Outline=caption_pad` nối tiếp từ trái sang phải, làm hộp nền tối của cụm chữ phía sau đè lên nửa phải ô highlight màu vàng của từ đang đọc (kèm khoảng trắng thừa `" {esc} "` gây lệch).
    - Khắc phục: Thêm 2 style đồng hành khớp hệt thông số font/căn lề với `Caption` là `CaptionHL` (`BorderStyle=3`, `xbord`/`ybord` gọn cho ô highlight) và `CaptionText` (`BorderStyle=1`, không hộp). Đưa `Badge` lên Layer 5; tách Layer 3 (`Caption`) vẽ **1 run hộp nền liền mạch duy nhất** và Layer 4 (`CaptionHL` cho `highlight-box`, `CaptionText` cho `karaoke-pop` & fallback có hộp nền) vẽ chữ/pill nổi phía trên (ẩn prefix/suffix ở `CaptionHL` bằng `\1a&HFF&\3a&HFF&\4a&HFF&`, bỏ khoảng trắng thừa quanh từ đang đọc, và thêm `reset_style` cho `_highlight_ass` tránh `\rCaption` bật lại `BorderStyle=3`).
- **File sửa:** `AI-review-BE/services/worker/src/worker/settings.py`, `AI-review-BE/services/worker/.env.example`, `AI-review-BE/docs/specs/p1-api-runtime-notes.md`, `AI-review-BE/services/worker/src/worker/render/ffmpeg.py`, `AI-review-BE/services/worker/tests/test_settings.py`, `AI-review-BE/services/worker/tests/runner/test_local_video.py`, `memory.md`.
- **Kết quả kiểm tra:**
  - `ruff check` và `ruff format --check` trên các file Python đã sửa: **All checks passed! / 4 files already formatted**.
  - `pyright src/worker/settings.py src/worker/render/ffmpeg.py`: **0 errors, 0 warnings, 0 informations**.
  - `pytest tests/test_settings.py tests/api/test_generate_script.py tests/runner/test_local_video.py`: **57 passed, 0 failed** (88.30s).
  - Kiểm tra ảnh render thực tế qua FFmpeg từ hàm `_ass(...)` (16:9 `offset-shadow-lite`, `offset-shadow`, `social-media`, `review-pro` và 9:16 xuống 2 dòng): ô highlight vàng/accent cân đối, không bị vệt tối đè hay cắt dấu tiếng Việt.
- **Lưu ý còn mở:** Chưa chạy lại toàn bộ `pytest` ngoài 3 bộ test trọng tâm trên; cần khởi động lại worker API nếu đang chạy sẵn để nhận mặc định 300s mới.

### 2026-12-10 — Kiểm tra contract URL sản phẩm trùng (NOTE-05)
- Bổ sung test chế độ local trả sản phẩm cũ và mô tả sự khác biệt 200 local / 409 chế độ khác; không đổi hành vi API.

### 2026-12-10 — Làm rõ alias phiên bản PKB (BUG-04)
- Giữ hai alias đã hỗ trợ, bổ sung kiểm thử từ chối gửi đồng thời hai trường và tài liệu sử dụng.

### 2026-12-10 — Giới hạn thời gian sinh kịch bản (BUG-02)
- Giới hạn cấu hình `SCRIPT_GENERATION_TIMEOUT_S` (mặc định 120 giây), trả 504 khi quá thời gian; bổ sung kiểm thử và ghi chú contract. Đã test bộ sinh giả lập và video GenK local; chưa tái hiện 429 thật.

### 2026-12-09 (lần 3) — Khắc phục BUG-01, BUG-03 (SSRF) và BUG-04 từ báo cáo kiểm thử QA Cụm 1
- **Tóm tắt:**
  - **BUG-03 (Bảo mật SSRF — `url.py`, `routes.py`, `http.py`, `research/service.py`):**
    - Bổ sung `validate_public_host` và `validate_public_url` trong `worker/m1/url.py` (tích hợp trực tiếp vào `normalize_product_url`): chặn `localhost`, tên miền `.localhost`/`.local`/`.internal`/`.arpa`, single-label host nội bộ, mọi IPv4/IPv6 private/loopback/link-local/reserved/multicast/unspecified (gồm cả `127.0.0.1`, `169.254.169.254`, `192.168.1.1`, `::1`, `::ffff:127.0.0.1`, IPv4 viết tắt/octal/hex/int); hỗ trợ `resolve_dns=True` trước khi gửi request mạng thật để chống DNS rebinding.
    - Chặn `research_urls` nội bộ trả HTTP 422 ở `POST /products/{id}/crawl` và `POST /products/{id}/pkb/{version}/research`, đồng thời kiểm tra `resolve_dns=True` trước khi chạy `discovery_preflight`.
    - Bọc `_SafeRedirectHandler` trong `UrllibHttpClient._get_sync` (`worker/m1/crawl/http.py`) và kiểm tra từng hop redirect thủ công trong `_default_fetch_url` (`worker/m1/research/service.py`, đồng thời hợp nhất `_is_safe_public_url` về `validate_public_url`).
  - **BUG-01 (Tự động nạp `permitted_assets` & fallback media render — `routes.py`, `ffmpeg.py`):**
    - Trong `POST /products/{id}/scripts/generate` (`routes.py`), thêm `_permitted_assets_from_crawl`: khi caller bỏ trống `permitted_assets`, tự lấy danh sách tư liệu từ job crawl `completed` gần nhất nạp vào `m2_input`, `build_asset_catalog` và lưu đồng bộ vào `p_report["input"]["permitted_assets"]`.
    - Trong `render_video` (`worker/render/ffmpeg.py`), thêm `_fill_missing_scene_media` chạy trước `_apply_template_media_rhythm`: khi `unique_media` đang dưới ngưỡng QA (`min(2, len(prepared))`) mà `asset_paths` có tư liệu hợp lệ trên đĩa, tự động gán fallback (ưu tiên ảnh tĩnh không phải footer, rồi clip video, cuối cùng footer; ưu tiên cảnh non-CTA trước) — vẫn giữ `qa.passed=False` khi thật sự không có tư liệu nào.
  - **BUG-04 (Thống nhất `knowledge_version` / `pkb_version` — `schemas.py`):**
    - Dùng `AliasChoices` trong Pydantic trên `ScriptCreate`, `ScriptGenerate`, `VideoRequest` và toàn bộ 9 schema `*-script` (`ModularScriptRequest`, `KineticScriptRequest`, `StompScriptRequest`, `SwissScriptRequest`, `ComposerScriptRequest`, `MusicMvScriptRequest`, `ExplainerHostScriptRequest`, `BrandRibbonScriptRequest`, `LightGrungeScriptRequest`) để nhận cả `knowledge_version` lẫn `pkb_version`, vẫn giữ `extra="forbid"`.
- **File sửa:** `AI-review-BE/services/worker/src/worker/m1/url.py`, `AI-review-BE/services/worker/src/worker/m1/crawl/http.py`, `AI-review-BE/services/worker/src/worker/m1/research/service.py`, `AI-review-BE/services/worker/src/worker/api/routes.py`, `AI-review-BE/services/worker/src/worker/api/schemas.py`, `AI-review-BE/services/worker/src/worker/render/ffmpeg.py`, `AI-review-BE/services/worker/tests/m1/test_url.py`, `AI-review-BE/services/worker/tests/api/test_routes.py`, `AI-review-BE/services/worker/tests/api/test_generate_script.py`, `AI-review-BE/services/worker/tests/runner/test_local_video.py`, `memory.md`.
- **Kết quả kiểm tra:**
  - `ruff check src tests`: **All checks passed!**
  - `ruff format --check src tests`: **220 files already formatted**
  - `pyright`: **0 errors, 0 warnings, 0 informations**
  - `pytest` trọng tâm (`test_url.py`, `test_research.py`, `test_routes.py`, `test_generate_script.py`, `test_local_video.py`, `test_language_utils.py`): **166 passed, 0 failed**
  - Toàn bộ `pytest`: **1.624 passed, 10 skipped, 0 failed** (trong 244.13s).
- **Lưu ý còn mở:** `BUG-02` (tối ưu/tách async hoặc rút trần retry cho `POST /scripts/generate` trên Gemini Free Tier) và `NOTE-05` (chốt API spec idempotent 200 vs 409) chưa chỉnh theo phạm vi yêu cầu lần này.

### 2026-12-09 (lần 2) — Merge nhánh `feat/automation-chat-login-prompt` vào `main`
- **Tóm tắt:** Đồng bộ nhánh `main` lên `origin/main` (`cebe28c`, đã bao gồm các PR `feature/about-feedback-auth`, `fix/relative-sitemaps` và `fix/admin-login-and-performance`) và merge nhánh `feat/automation-chat-login-prompt` (`46294b2`) vào `main`; giữ đầy đủ nhật ký của cả hai bên khi giải quyết conflict duy nhất ở `memory.md`.
- **File tham gia merge:** `AI-review-FE/src/app/studio.css`, `AI-review-FE/src/features/p1-local/{entry.tsx,flow.tsx,local-p1.css}`, `AI-review-FE/src/features/studio/{creator.tsx,i18n.ts}`, `AI-review-FE/tests/feedback.test.mjs`, `memory.md`.
- **Kết quả kiểm tra trên cây đã merge:** `tsc --noEmit` (`NODE_OPTIONS=--max-old-space-size=4096`, **0 errors**), `corepack pnpm test` (**60 passed, 0 failed**), `pytest tests/test_sitemap_relative.py tests/test_auth_tour.py` (**15 passed, 0 failed**).

### 2026-12-09 (lần 1) — Bỏ nút `Công khai / Cần đăng nhập` trên thanh chat Automation và chuyển sang hỏi đăng nhập ngay trong đoạn chat (nhánh `feat/automation-chat-login-prompt`)
- **Tóm tắt:**
  - **Frontend gỡ nút `Công khai / Cần đăng nhập` & xử lý hỏi đăng nhập gọn trong đoạn chat Automation (`creator.tsx`, `entry.tsx`, `flow.tsx`, `studio.css`, `local-p1.css`, `i18n.ts`, `tests/feedback.test.mjs`):**
    - Gỡ bỏ hoàn toàn nút `.composer-url-access-pill` (`Công khai / Cần đăng nhập`), state `p1RequiresLogin` và CSS tương ứng khỏi thanh nhập liệu Automation (`creator.tsx`, `entry.tsx`, `studio.css`).
    - Trên **Automation (`flow.tsx`)**, khi bấm tạo/chạy cho URL mới, hiển thị câu hỏi gợi ý dạng tin nhắn đoạn chat (`.local-p1-auto-chat-thread` / `.local-p1-auto-reply-pill`): *Website này có cần đăng nhập không?*
      - Chọn **Không cần đăng nhập** → chạy tự động một mạch toàn bộ luồng cào → PKB → kịch bản → xuất video như bình thường.
      - Chọn **Cần đăng nhập** → giữ nguyên trong giao diện đoạn chat Automation (`useAutoChatWorkspace` vẫn bật khi `session.loginRequired = true`), tự động mở Chrome thật (`startAuthenticatedAutomation` → `POST /login/browser`) và hiển thị 3 nút pill ngay trong chat (**Đã đăng nhập, chạy tự động**, **Mở lại Chrome** / **Mở Chrome thật**, **Chọn lại**). Khi người dùng bấm **Đã đăng nhập, chạy tự động**, `finishLogin()` tự chạy `POST /login/ai-tour` (nếu chưa quay sẵn clip và không còn ở màn hình login), gọi `POST /login/finish` rồi chạy tiếp luồng Automation.
    - Theo quyết định của người dùng (bỏ tùy chọn *không thao tác* vì cần thao tác mới biết các trang bên trong web có gì), đã hoàn nguyên toàn bộ phần `view_only` / `interaction_mode` trên Backend (`git checkout HEAD -- AI-review-BE`) và gỡ phần chọn chế độ tương tác tương ứng trên Frontend (`sessions.ts`, `flow.tsx`, `local-p1.css`, `i18n.ts`).
    - Giữ đầy đủ bản dịch 5 ngôn ngữ (`vi`, `en`, `zh`, `hi`, `es`) cho các câu hỏi & nút trong đoạn chat Automation ở `i18n.ts` và kiểm tra trong `tests/feedback.test.mjs`.
- **File sửa:** `AI-review-FE/src/features/studio/{creator.tsx,i18n.ts}`, `AI-review-FE/src/features/p1-local/{entry.tsx,flow.tsx,local-p1.css}`, `AI-review-FE/src/app/studio.css`, `AI-review-FE/tests/feedback.test.mjs`, `memory.md` (`AI-review-BE` và `sessions.ts` sạch so với `HEAD`).
- **Kết quả kiểm tra:**
  - Backend (sau hoàn nguyên): `pytest tests/test_auth_tour.py` (**14 passed, 0 failed**).
  - Frontend: `tsc.cmd --noEmit` (với `NODE_OPTIONS=--max-old-space-size=4096`, **0 errors**), `eslint.cmd` trên `creator.tsx`, `i18n.ts`, `entry.tsx`, `sessions.ts`, `flow.tsx` (**0 errors**, còn 2 warning `exhaustive-deps` có sẵn ở `flow.tsx`), `corepack pnpm test` (**59 passed, 0 failed**).
- **Lưu ý còn mở:** Chưa chạy `pnpm build` để tránh xung đột `.next` nếu dev server đang chạy; chưa kiểm tra end-to-end với một website thật cần đăng nhập qua Chrome.

### 2026-12-08 — Đồng bộ nhật ký PR phản hồi và sitemap
- Giải quyết conflict `memory.md` bằng cách giữ nhật ký của cả hai nhánh; mã chức năng giữ theo hai nhánh đã có.

### 2026-12-08 — Sửa định dạng kiểm thử sitemap cho CI
- Định dạng `tests/test_sitemap_relative.py` theo Ruff; kiểm tra lint, format và kiểm thử sitemap tại local đều đạt.

### 2026-12-08 — Sửa sitemap tương đối khi thu thập website
- `AI-review-BE/services/worker/src/worker/m1/crawl/discover.py`: chuẩn hóa đường dẫn sitemap và sitemap con; bỏ qua URL sitemap không hợp lệ.
- `AI-review-BE/services/worker/tests/test_sitemap_relative.py`: kiểm thử sitemap tương đối; pytest và Ruff đạt. Người dùng đã chạy lại và thu thập được website Amway sau khi khởi động lại runner.

### 2026-12-08 — Sửa CI thiếu bản dịch phản hồi
- Bổ sung bản dịch tiếng Trung, Hindi và Tây Ban Nha cho khu vực phản hồi và thông báo đăng nhập.
- Tệp: `AI-review-FE/src/features/marketing/landing-translations.json`; toàn bộ 60 test frontend đã đạt.

### 2026-12-08 — Giao diện phản hồi trang Giới thiệu
- Thêm nút giữa trang, mở biểu mẫu cho tài khoản; khách thấy toast có thanh thời gian và nút đóng trước khi chuyển đăng nhập.
- Tệp: `AI-review-FE/src/features/marketing/about.tsx`, `public.css`, `src/features/feedback/feedback-modal.tsx`. Kiểm tra trình duyệt local và ESLint.

### 2026-12-08 — Bảo vệ API phản hồi
- Yêu cầu phiên Supabase hợp lệ, gắn danh tính người gửi từ phiên, giới hạn gửi trên kho local và báo lỗi thật thay vì lưu giả thành công.
- Tệp: `AI-review-FE/src/app/api/feedback/route.ts`, `src/features/feedback/client.ts`. Cần kho dùng chung để hỗ trợ serverless và nhiều instance.

### 2026-12-08 — Nút đóng thông báo phản hồi
- Thay chữ Hủy bằng nút × có nhãn hỗ trợ truy cập; đóng thông báo đồng thời hủy chuyển trang.
- Tệp: `AI-review-FE/src/features/marketing/about.tsx`, `public.css`. Kiểm tra trên local: bấm ×, sau 3,5 giây vẫn ở trang Giới thiệu.

### 2026-12-08 — Sửa thanh thời gian phản hồi đứng yên
- Thanh bị tắt bởi `prefers-reduced-motion`; giữ riêng chuyển động tuyến tính nhẹ vì nó thể hiện thời gian tự chuyển trang.
- Tệp: `AI-review-FE/src/features/marketing/public.css`. Kiểm tra trong trình duyệt khi bật giảm chuyển động: thanh thu từ 99% xuống 72% trong khoảng 0,8 giây.

### 2026-12-08 — Chỉnh thông báo đăng nhập phản hồi
- Đưa toast lên góc phải phía trên, bỏ số đếm, thanh thời gian chạy liên tục; vẫn cho hủy và chuyển đăng nhập sau 3 giây. Hỗ trợ giảm chuyển động.
- Tệp: `AI-review-FE/src/features/marketing/about.tsx`, `public.css`.
- Đã xem toast và kiểm tra chuyển sang trang đăng nhập trên local.

### 2026-12-08 — Phản hồi trên trang Giới thiệu
- Thêm khu vực phản hồi chính giữa, thông báo và đếm ngược tới đăng nhập với đường quay lại `/about#feedback`, dùng lại biểu mẫu phản hồi.
- API yêu cầu xác thực, lấy danh tính từ Supabase, giới hạn 5 phản hồi/tài khoản/giờ trên kho hiện có; client không còn báo gửi thành công khi chỉ lưu local.
- Tệp: `AI-review-FE/src/features/marketing/about.tsx`, `public.css`, `src/features/auth/model.ts`, `src/features/feedback/client.ts`, `feedback-modal.tsx`, `src/app/api/feedback/route.ts`, `tests/auth.test.mjs`.
- Kiểm tra: ESLint, TypeScript, 9 bài test; luồng khách hiển thị đếm ngược và tới đăng nhập, API khách trả 401. Cần kiểm tra gửi bằng tài khoản thật và chuyển kho tệp sang kho dùng chung trước khi triển khai nhiều instance/serverless. Postman CLI không hỗ trợ status; chưa tra được dependency ngoài repository.

### 2026-12-08 (lần 1) — Sửa điều hướng đăng nhập tài khoản Admin về Dashboard `/admin/users` & tối ưu triệt để độ trễ/lag khi click trang Admin (nhánh `fix/admin-login-and-performance`)
- **Tóm tắt:**
  - **Sửa điều hướng đăng nhập Admin (`auth/model.ts`, `workspace/header.tsx`, `studio/creator.tsx`, `marketing/public-layout.tsx`, `tests/auth.test.mjs`):**
    - Sửa `loginDestination(next, role)`: khi `role === "admin"`, luôn mở `/admin/users` (hoặc giữ nguyên đường dẫn `/admin/...` nội bộ), không còn bị đẩy sang `/creator/create` khi URL đăng nhập mang theo `?next=/creator/...` (sau khi đăng xuất từ trang Creator hoặc bấm `Sáng tạo` lúc chưa đăng nhập).
    - `logout()` trong `Header` điều hướng thẳng về `/login` gọn gàng; đồng bộ nhãn nút menu mobile `Mở trang quản trị` cho Admin; thêm fallback `user` trong `CreatorStudio` tránh crash `TypeError: Cannot read properties of undefined (reading 'tokens')` nếu Admin chủ động chuyển sang `Mở Creator`.
  - **Khử lag & độ trễ click trên toàn bộ trang Admin (`admin-workspace.tsx`, `app/admin/layout.tsx`, `header.tsx`, `preferences.tsx`, `auth/provider.tsx`, `studio/provider.tsx`, `admin.tsx`, `admin-orders.tsx`, `admin-feedback.tsx`, `feedback/client.ts`, `billing/client.ts`, `api/studio/sync/route.ts`, `api/feedback/route.ts`, `billing/auth.ts`):**
    - Đưa 6 tab Admin (`/admin/users`, `/admin/tokens`, `/admin/plans`, `/admin/orders`, `/admin/pkb`, `/admin/feedback`) và chi tiết `/admin/pkb/[id]` vào `AdminWorkspace` trong `src/app/admin/layout.tsx`, chuyển tab tức thì trên client qua `window.history.pushState` (giữ nguyên URL, F5 SSR, nút Back/Forward và mở tab mới), xóa bỏ round-trip `_rsc` 150–310ms mỗi lần bấm tab.
    - Ngừng gọi `/api/p1/products` thừa trên trang Admin (trước đó gọi 2 lần ~350–376ms mỗi lần tải); bỏ `pathname` khỏi effect đếm phản hồi chưa đọc trong `Header` (trước đó bắn `/api/feedback` mỗi lần đổi tab); tính lười `searchResults` chỉ khi ô tìm kiếm mở/có từ khóa.
    - Thêm SWR cache + gom request trùng (`in-flight deduplication`) trong `feedback/client.ts` và `billing/client.ts` (xóa 2–3 request trùng trên `/admin/orders` & `/admin/feedback`, loại bỏ màn hình nháy "Đang tải…" khi chuyển qua lại).
    - Memoize `PreferencesProvider` (`t`, `number`, `date`, setters), chống tạo lại object `account` không đổi trong `AuthProvider`, và thêm dedup/throttle 3s + chu kỳ poll 30s + bỏ qua `setState` khi dữ liệu server không đổi trong `StudioProvider`.
    - Cập nhật lạc quan (optimistic UI) + khóa theo từng dòng (`busyUserId`) trên `AdminManagement` (`Đổi gói`, `Reset token`) và `AdminFeedbackView` (`Đã đọc`, `Đã xử lý`, `Lưu ghi chú`, `Xóa`).
    - Dùng singleton Supabase Admin client cho `/api/studio/sync`, `/api/feedback`, `billing/auth.ts` và bỏ lượt `listUsers` thừa thứ 2 sau `updateUserById` trong `POST /api/studio/sync`.
- **File tạo/sửa:** `AI-review-FE/src/features/auth/model.ts`, `AI-review-FE/src/features/auth/provider.tsx`, `AI-review-FE/src/features/studio/admin-workspace.tsx` (mới), `AI-review-FE/src/app/admin/layout.tsx` (mới), `AI-review-FE/src/app/admin/{users,tokens,plans,orders,pkb,pkb/[id],feedback}/page.tsx`, `AI-review-FE/src/features/workspace/header.tsx`, `AI-review-FE/src/features/studio/admin.tsx`, `AI-review-FE/src/features/studio/creator.tsx`, `AI-review-FE/src/features/studio/preferences.tsx`, `AI-review-FE/src/features/studio/provider.tsx`, `AI-review-FE/src/features/billing/{admin-orders.tsx,auth.ts,client.ts}`, `AI-review-FE/src/features/feedback/{admin-feedback.tsx,client.ts}`, `AI-review-FE/src/features/marketing/public-layout.tsx`, `AI-review-FE/src/app/api/studio/sync/route.ts`, `AI-review-FE/src/app/api/feedback/route.ts`, `AI-review-FE/tests/auth.test.mjs`, `memory.md`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd` trên toàn bộ file sửa/tạo (**0 errors**), `corepack pnpm test` (**59 passed, 0 failed**); đo thực tế bằng Playwright trên server local: `/login?next=/creator/create` với `admin@gmail.com` chuyển thẳng sang `/admin/users`, số request khi mở Admin giảm từ 6 xuống 2 (0 request trùng/thừa), thời gian chuyển tab Admin giảm từ **150–311ms** (kèm `_rsc` + `/api/feedback`) xuống **44–56ms** (`net: []`, ~5–15ms phản hồi thực tế), nút Back trình duyệt và `/creator/create` hoạt động **0 lỗi**.
- **Lưu ý còn mở:** Chưa chạy `pnpm build` vì server `next dev` đang chạy sống trên cổng `3000` (tránh ghi đè thư mục `.next`).


### 2026-12-07 (lần 25) — Căn giữa dọc & ôm sát viền nút `Công khai / Cần đăng nhập`
- **Tóm tắt:** Hiển thị trực tiếp nhãn `.composer-url-access-label` + mũi tên `ChevronDown` bên trong `.composer-url-access-pill` (`height: 28px; line-height: 1; display: inline-flex; align-items: center`) và phủ `<select>` trong suốt (`position: absolute; inset: 0; opacity: 0`) trong `creator.tsx` + `studio.css`, giúp viên thuốc ôm khít đúng độ rộng chữ đang chọn (không còn khoảng thừa khi chọn `Công khai`) và chữ căn giữa tuyệt đối theo chiều dọc.
- **File sửa:** `AI-review-FE/src/features/studio/creator.tsx`, `AI-review-FE/src/app/studio.css`, `memory.md`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd src/features/studio/creator.tsx` (**0 errors**), `corepack pnpm test` (**59 passed, 0 failed**), `corepack pnpm build` (**pass**, 34/34 routes); đã kiểm tra cận cảnh bằng Playwright.

### 2026-12-07 (lần 24) — Bỏ icon thừa trong chọn truy cập URL, ẩn hoàn toàn khi vào giao diện dự án & giữ hàng đáy `Chất lượng 1080p` thẳng 1 dòng
- **Tóm tắt:**
  - Gỡ icon `Globe`/`Lock` khỏi `.composer-url-access-pill` trong `creator.tsx` (chỉ giữ chữ thuần `Công khai` / `Cần đăng nhập` và chỉ hiện khi tạo dự án mới `!projectId`).
  - Ẩn hoàn toàn mục chọn truy cập URL khi đã vào giao diện dự án trong `flow.tsx` (cho cả `Mặc định` lẫn `Dock gọn`).
  - Nới khung `.chat-composer` / `.chat-dock > *` lên `960px` và căn `flex-wrap: nowrap` + khoảng cách gọn trong `studio.css` để đủ 4 mục đáy (`Số lượng · Template · Thời gian · Chất lượng 1080p`) và nút `Tự động` nằm trọn trên **1 hàng ngang duy nhất**, không còn bị rớt dòng `Chất lượng`.
- **File sửa:** `AI-review-FE/src/features/studio/creator.tsx`, `AI-review-FE/src/features/p1-local/flow.tsx`, `AI-review-FE/src/app/studio.css`, `memory.md`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd` (**0 errors**), `corepack pnpm test` (**59 passed, 0 failed**), `corepack pnpm build` (**pass**, 34/34 routes); Playwright xác nhận đủ 4 mục đáy nằm đúng 1 dòng (`Y = [175, 176, 175, 175]`).

### 2026-12-07 (lần 23) — Bỏ mục `Kiểu video` thừa và đặt chọn `Công khai / Cần đăng nhập` theo đúng vị trí của từng kiểu thanh chat
- **Tóm tắt:**
  - Xóa dropdown `Kiểu video` (`Có thao tác sản phẩm` / `Thuần quảng cáo`) khỏi thanh nhập liệu `creator.tsx` để hàng tùy chọn đáy chỉ còn gọn 1 dòng duy nhất (`Số lượng · Template · Thời gian`).
  - Đặt viên thuốc chọn truy cập URL (`Công khai` / `Cần đăng nhập` kèm icon `Globe`/`Lock`, `.composer-url-access-pill`) đúng vị trí cho từng kiểu giao diện trong `creator.tsx`, `flow.tsx` và `studio.css`:
    - **Kiểu `Dock gọn`:** nằm ngay bên phải trên cùng dòng nhập đường link (`.composer-url-row`).
    - **Kiểu `Mặc định`:** nằm ngay bên cạnh nhãn `Automation` và nút `Tự động` (`.compact-build-controls`).
- **File sửa:** `AI-review-FE/src/features/studio/creator.tsx`, `AI-review-FE/src/features/p1-local/flow.tsx`, `AI-review-FE/src/app/studio.css`, `memory.md`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd` (**0 errors**), `corepack pnpm test` (**59 passed, 0 failed**), `corepack pnpm build` (**pass**, 34/34 routes); đã xác nhận trực quan cả 2 kiểu `Dock gọn` và `Mặc định` bằng Playwright.

### 2026-12-07 (lần 22) — Tinh chỉnh giao diện thanh chat `Dock gọn` khớp sát mẫu gốc & thêm chọn **Truy cập URL (`Công khai` / `Cần đăng nhập`)** cho chế độ Automation
- **Tóm tắt:**
  - **Khớp sát giao diện `Dock gọn` (`studio.css`, `creator.tsx`, `flow.tsx`):** Bọc vùng nhập + hàng tùy chọn dưới vào `.composer-dock-card` (vô hình `display: contents` ở chế độ `Mặc định` để không ảnh hưởng layout cũ; ở `[data-composer-style="dock"]` gom thành **1 khối trắng liền mạch viền đen sắc nét `1.35px` bo `20px`**, bỏ gạch ngang ngăn giữa, bỏ khung hộp xám quanh từng mục chọn dưới, đưa nhãn `Automation` + nút chàm **`Tự động`** xuống thẳng hàng đáy bên phải, dải chọn trên thành viên thuốc mảnh nổi có số token màu chàm `#4F46E5`, và bổ sung ô ghi chú tùy chọn cho AI ngay dưới ô URL ở `creator.tsx`).
  - **Chọn đăng nhập URL ngay trong chế độ Automation (`creator.tsx`, `entry.tsx`, `flow.tsx`, `sessions.ts`, `i18n.ts`):**
    - Thêm mục **`Truy cập URL`** (`Công khai` / `Cần đăng nhập`, dịch đủ 5 ngôn ngữ `vi`, `en`, `zh`, `hi`, `es`) trên cả màn hình khởi tạo Automation (`creator.tsx`) lẫn thanh chat Automation (`flow.tsx`).
    - Khi chọn **`Cần đăng nhập`** và bấm **`Tự động`**, hệ thống mở ngay phiên đăng nhập Chrome (`startAuthenticatedAutomation`, gắn `autoContinueAfterLogin: true`); sau khi người dùng đăng nhập xong và xác nhận (`finishLogin`), Automation tự động nhận `auth_session_id` và chạy tiếp trọn luồng cào → PKB → kịch bản → xuất video 1080p.
- **File sửa:** `AI-review-FE/src/features/studio/creator.tsx`, `AI-review-FE/src/features/studio/i18n.ts`, `AI-review-FE/src/features/p1-local/entry.tsx`, `AI-review-FE/src/features/p1-local/flow.tsx`, `AI-review-FE/src/features/p1-local/sessions.ts`, `AI-review-FE/src/app/studio.css`, `memory.md`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd` (**0 errors**), `corepack pnpm test` (**59 passed, 0 failed**), `corepack pnpm build` (**pass**, 34/34 routes); đã kiểm tra trực quan `Dock gọn` bằng Playwright.

### 2026-12-07 (lần 21) — Thống nhất đúng 5 ngôn ngữ như Settings Studio (`vi`, `en`, `zh`, `hi`, `es`) và vá toàn bộ chuỗi còn sót chưa dịch
- **Tóm tắt:**
  - Rút gọn bộ chọn ngôn ngữ trang công khai (`landing-language.tsx`, `landing-chrome.tsx`) về đúng 5 ngôn ngữ trùng khớp 100% với Settings Studio (`Tiếng Việt`, `English`, `中文`, `हिन्दी`, `Español`), đồng bộ trực tiếp vào `usePreferences().setLanguage` và tự migrate khóa cũ `reviewlab.landing-language` (`zh-CN`/`zh-TW` → `zh`).
  - Rút gọn `landing-translations.json` còn đúng 3 từ điển phụ (`zh`, `hi`, `es`) và bổ sung đầy đủ bản dịch cho các phần trước đây chưa dịch hoặc chỉ có 2 ngôn ngữ:
    - `landing.tsx`: cập nhật *"trên 13 ngôn ngữ"* → ***"trên 5 ngôn ngữ"***, định dạng số theo locale (`12.400+` / `12,400+`, `4,9 / 5` / `4.9 / 5`) và dịch tab `Automation`.
    - `template-gallery.tsx`: chuyển toàn bộ tên mẫu Việt hóa (`Đếm ngược`, `Bản tin`, `Chia đôi màn hình`), mô tả 18 mẫu, nhãn tỷ lệ, nhãn âm thanh & thời lượng sang `t(...)` để dịch đủ cả 5 ngôn ngữ.
    - `pricing.tsx` & `landing-chrome.tsx`: dịch đủ 3 mô tả gói (`BILLING_PLANS`), nhãn `token`, đơn vị `đ`/`VND` và các `aria-label` động.
    - `credits.tsx`: bọc `LandingLanguageProvider` và dịch trọn vẹn trang `/credits` sang đủ 5 ngôn ngữ.
  - Siết chặt `tests/landing-translations.test.mjs` kiểm tra đúng 3 locale phụ (`es`, `hi`, `zh`) và phủ 100% chuỗi tĩnh của 7 file marketing (gồm cả `credits.tsx`), mô tả `BILLING_PLANS` và 18 mẫu `TEMPLATE_PREVIEW_CATALOG`.
- **File sửa:** `AI-review-FE/src/features/marketing/landing-language.tsx`, `AI-review-FE/src/features/marketing/landing-chrome.tsx`, `AI-review-FE/src/features/marketing/landing.tsx`, `AI-review-FE/src/features/marketing/template-gallery.tsx`, `AI-review-FE/src/features/marketing/pricing.tsx`, `AI-review-FE/src/features/marketing/credits.tsx`, `AI-review-FE/src/features/marketing/landing-translations.json`, `AI-review-FE/tests/landing-translations.test.mjs`, `memory.md`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd` (**0 errors**), `corepack pnpm test` (**59 passed, 0 failed**), `corepack pnpm build` (**pass**, 34/34 routes).

### 2026-12-07 (lần 20) — Đẩy cụm tiêu đề Hero & thanh chat lên thêm `70px` sát dưới chân chữ `CREATIVE`
- **Tóm tắt:** Tăng `padding-block-end` của `.rl-hero-stage.has-hero-video` thêm `70px` (`182px`) và nâng `.rl-composer-bridge` lên `-148px` (đồng thời đặt `.rl-composer-examples` cách `48px` để dải *"Thử nhanh với..."* nằm gọn trên nền trắng ngay dưới mép Hero, không dính mép video) và hạ `.rl-hero-motion-btn` về góc dưới phải `24px`.
- **File sửa:** `AI-review-FE/src/features/marketing/design-foundation.css`, `memory.md`.
- **Kết quả kiểm tra:** `corepack pnpm test` (**59 passed, 0 failed**), `corepack pnpm build` (**pass**, 34/34 routes); Playwright xác nhận trực quan trên `1440×900` và `1366×720` (**0 errors, 0 overflow**, trọn bộ `CREATIVE` + tiêu đề + thanh nhập URL hiển thị gọn ngay màn hình đầu tiên).

### 2026-12-07 (lần 19) — Rút ngắn Hero `50px`, đẩy cụm tiêu đề & thanh chat lên và dựng video 20 giây đủ 4 tông màu (bỏ Đen/Trắng, khôi phục Chàm & Mận)
- **Tóm tắt:**
  - Chỉnh `.rl-hero-zone` (`container-type: inline-size`) và `.rl-hero-stage` sang `block-size: calc(56.25cqi - 50px)` (đo thực tế `760px` ở `1440px`, ngắn đúng `50px` so với `16:9` `810px`), đồng thời nâng `.rl-hero-content` và `.rl-composer-bridge` (`margin-block-start: -78px`) lên tương ứng để toàn bộ cụm Hero + thanh nhập URL + gợi ý nằm gọn trên màn hình đầu tiên.
  - Dựng lại `public/media/hero-creative-water.mp4` (`1920×1080`, `25fps`, `20.0s` lặp khít, `6.95 MB`) bỏ pha nền đen chữ trắng và khôi phục 2 tông màu Chàm & Mận, chạy mượt 4 tông mỗi 5 giây: **Lagoon Aqua (`0–5s`) → Nền trắng chữ đen (`5–10s`, tự đảo Navbar/Tiêu đề đen) → Twilight Indigo (`10–15s`) → Sunset Berry Plum (`15–20s`)**.
  - Cập nhật chu kỳ đồng bộ `syncHeroSurface` sang modulo `20s` trong `landing.tsx`.
- **File sửa:** `AI-review-FE/public/media/hero-creative-water.mp4`, `AI-review-FE/public/media/hero-creative-water.jpg`, `AI-review-FE/src/features/marketing/landing.tsx`, `AI-review-FE/src/features/marketing/design-foundation.css`, `memory.md`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd src/features/marketing/landing.tsx` (**0 errors**), `corepack pnpm test` (**59 passed, 0 failed**), `corepack pnpm build` (**pass**, 34/34 routes); Playwright xác nhận trực quan đủ 4 pha trên `1440×900` (`stage_h=760px`) & `1366×720` (`stage_h=718px`), **0 errors, 0 overflow**.

### 2026-12-07 (lần 18) — Trả khung Hero về đúng tỷ lệ `16:9` nguyên bản và tối giản thanh nhập URL nổi
- **Tóm tắt:**
  - Trả `.rl-hero-stage` trong `design-foundation.css` về đúng `aspect-ratio: 16 / 9` (`inline-size: 100%`) và `.rl-hero-bg-video` phủ kín `inset: 0` để video nền `16:9` hiển thị trọn vẹn khung hình gốc không bị cắt dọc trên desktop (vẫn giữ `min-block-size: 500px` cho mobile).
  - Tối giản thanh nhập liệu `.rl-glass-composer` trong `landing.tsx`: chỉ giữ dòng gợi ý *"Bạn muốn dựng video cho sản phẩm nào?"* và ô nhập URL (cùng nút gửi `↑`), xóa hàng nút `Khung hình` / `Có thao tác sản phẩm` / `Mẫu` cùng các state/constant không còn dùng.
- **File sửa:** `AI-review-FE/src/features/marketing/landing.tsx`, `AI-review-FE/src/features/marketing/design-foundation.css`, `memory.md`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd src/features/marketing/landing.tsx` (**0 errors**), `corepack pnpm test` (**59 passed, 0 failed**), `corepack pnpm build` (**pass**, 34/34 routes); Playwright xác nhận trực quan đủ 3 trạng thái trên `1440×900` (**0 errors, 0 overflow**).

### 2026-12-07 (lần 17) — Nâng cấp video nền Hero: bổ sung 2 kiểu Đen/Trắng & Trắng/Đen, làm chậm sóng nước mượt (15s · 5s/màu) và tự đảo màu Navbar/Tiêu đề theo pha
- **Tóm tắt:**
  - Nâng cấp shader mặt nước WebGL2 hỗ trợ cả mặt nước nền tối lẫn mặt nước nền trắng sứ (kết hợp bóng khúc xạ thung lũng sóng + tia sáng caustic phản chiếu trên chữ đen) và làm chậm tốc độ sóng nước xuống `0.6×`, tăng tổng chu kỳ lặp mượt tương ứng lên **`15.0s`** (`1920×1080`, `25fps`, `5.51 MB`, mỗi tổ hợp giữ **5 giây** kèm chuyển mượt `0.72s`):
    1. `0s–5s`: **Nền đen – Chữ trắng** (`CREATIVE` trắng trên mặt nước obsidian).
    2. `5s–10s`: **Nền trắng – Chữ đen** (`CREATIVE` đen tuyền dưới mặt nước trong suốt nền trắng).
    3. `10s–15s`: **Nền xanh hồ Aqua – Chữ chuyển sắc** (Vàng → Cam đào → Hồng san hô).
  - Đồng bộ thời gian thực trong `landing.tsx`, `public-layout.tsx` (`data-nav-tone="hero-light"`) và `design-foundation.css` (`0.42s ease`): khi video chuyển sang pha **Nền trắng – Chữ đen (`5s–10s`)**, toàn bộ thanh điều hướng trong suốt, tiêu đề Hero, mô tả, nút CTA và nút dừng/phát tự động chuyển sang tông đen tương phản cao rồi chuyển lại tông trắng mượt mà ở 2 pha còn lại.
- **File sửa:** `AI-review-FE/public/media/hero-creative-water.mp4`, `AI-review-FE/public/media/hero-creative-water.jpg`, `AI-review-FE/src/features/marketing/landing.tsx`, `AI-review-FE/src/features/marketing/public-layout.tsx`, `AI-review-FE/src/features/marketing/design-foundation.css`, `memory.md`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd` (**0 errors**), `corepack pnpm test` (**59 passed, 0 failed**), `corepack pnpm build` (**pass**, 34/34 routes); Playwright xác nhận trực quan sắc nét cả 3 pha (kể cả pha Nền trắng – Navbar/Tiêu đề đen) trên `1440×900` & `1366×720` (**0 errors, 0 overflow**).

### 2026-12-07 (lần 16) — Dựng video nền Hero 1080p hiệu ứng mặt nước `CREATIVE` đổi 3 bộ màu mỗi 3 giây
- **Tóm tắt:**
  - Dùng shader WebGL2 kết hợp Playwright + FFmpeg xuất video nền Hero `public/media/hero-creative-water.mp4` (`1920×1080`, `30fps`, `9.00s` lặp nối khít tuyệt đối, `5.01 MB`, `+faststart`) cùng poster `public/media/hero-creative-water.jpg`.
  - Hiển thị chữ **`CREATIVE`** bo tròn dày (`Fredoka 700` viền trắng nổi + đổ bóng chìm) bên dưới lớp **mặt nước gợn sóng khúc xạ, tia sáng caustic và ánh phản chiếu bề mặt**; màu nền và màu chữ chuyển mượt qua **3 tổ hợp mỗi 3 giây**:
    1. `0s–3s`: Xanh hồ Lagoon Aqua + chữ Vàng → Cam đào → Hồng san hô.
    2. `3s–6s`: Chàm Twilight Indigo + chữ Bạc hà → Xanh băng → Tím oải hương.
    3. `6s–9s`: Mận hoàng hôn Sunset Plum + chữ Vàng rực → Cam quýt → Hồng ngọc trai.
  - Gắn vào Hero trong `landing.tsx`, căn lại `.rl-hero-stage.has-hero-video` + `.rl-hero-scrim` trong `design-foundation.css` để chữ `CREATIVE` hiển thị trọn vẹn không bị đè bởi tiêu đề/navbar/khung chat trên cả `1440×900` lẫn `1366×720`, đồng thời thêm nút dừng/phát nhỏ ở góc dưới phải và tự dừng khi bật `prefers-reduced-motion`.
- **File tạo/sửa:** `AI-review-FE/public/media/hero-creative-water.mp4`, `AI-review-FE/public/media/hero-creative-water.jpg`, `AI-review-FE/src/features/marketing/landing.tsx`, `AI-review-FE/src/features/marketing/design-foundation.css`, `memory.md`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd src/features/marketing/landing.tsx` (**0 errors**), `corepack pnpm test` (**59 passed, 0 failed**), `corepack pnpm build` (**pass**, 34/34 routes); Playwright xác nhận trực quan đủ 3 trạng thái màu trên `1440×900` & `1366×720` (**0 errors, 0 overflow**).

### 2026-12-07 (lần 15) — Gỡ bỏ dải `.rl-band-violet` để dải nền đá ấm (`#F3F1EC` Số liệu & Đánh giá) thay thế trực tiếp
- **Tóm tắt:** Gỡ bỏ hoàn toàn section `.rl-band-violet` (và biến/observer video reel đi kèm) trong `landing.tsx` theo yêu cầu, giữ trang chủ gọn 6 dải màu phân tách rõ (**Đen → Trắng → Đen → Trắng → Đá ấm `#F3F1EC` → Trắng**).
- **File sửa:** `AI-review-FE/src/features/marketing/landing.tsx`, `memory.md`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd src/features/marketing/landing.tsx` (**0 errors**), `corepack pnpm test` (**59 passed, 0 failed**), `corepack pnpm build` (**pass**, 34/34 routes).

### 2026-12-07 (lần 14) — Bổ sung dải nền đá ấm (`#F3F1EC`) hiển thị Số người dùng, Đánh giá & Số video tạo
- **Tóm tắt:**
  - Tạo dải màu mới `.rl-band-stone` (`#F3F1EC` ở chế độ Sáng / `#141418` ở chế độ Tối) nằm giữa dải Trắng Quy trình và dải Tím đậm, đồng thời bổ sung trạng thái `data-nav-tone="stone"` trong `public-layout.tsx` để thanh điều hướng tự đổi đúng màu nền đá ấm khi cuộn qua.
  - Trình bày 3 chỉ số cỡ lớn thoáng mắt trên nền trần (`12.400+` Người dùng hoạt động · `4,9 / 5` Đánh giá từ người dùng · `48.000+` Video đã được tạo) kèm 3 thẻ trích dẫn đánh giá nền trắng tinh nổi bật trên nền đá ấm.
  - Đồng bộ đủ 17 chuỗi mới cho toàn bộ 11 ngôn ngữ phụ trong `landing-translations.json`.
- **File sửa:** `AI-review-FE/src/features/marketing/landing.tsx`, `AI-review-FE/src/features/marketing/public-layout.tsx`, `AI-review-FE/src/features/marketing/design-foundation.css`, `AI-review-FE/src/features/marketing/landing-translations.json`, `memory.md`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd` (**0 errors**), `corepack pnpm test` (**59 passed, 0 failed**), `corepack pnpm build` (**pass**, 34/34 routes); Playwright xác nhận hiển thị sắc nét, `data-nav-tone="stone"` hoạt động chính xác, 0 tràn ngang, 0 lỗi runtime.

### 2026-12-07 (lần 13) — Nâng cấp chuyên nghiệp dải Đen & dải Tím: bỏ video chấm xanh (`review-pro`), thêm video dọc `9:16` đúng tỷ lệ thực
- **Tóm tắt:**
  - **Loại bỏ hoàn toàn preview `review-pro` chấm xanh khỏi toàn bộ Landing Page** (Hero mosaic, cặp chế độ và hàng 3 mẫu tiêu biểu).
  - **Dải Đen — So sánh song định dạng `16:9` & `9:16` (`landing.tsx`, `design-foundation.css`):** Xếp bất đối xứng chuẩn agency: bên trái là khung ngang `16:9` thực (`Explainer Host` · *Có thao tác sản phẩm*) với chữ trần bên dưới; bên phải là khung dọc **`9:16` thực (`Swiss Motion Lab` · *Thuần quảng cáo*)** đặt cạnh cụm chữ gọn cân chiều cao.
  - **Thư viện 18 mẫu (`template-gallery.tsx`):** Đổi 3 mẫu tiêu biểu sang `Stomp Typo` (`16:9`), `Light Grunge Editorial` (`9:16` hiển thị trọn khung dọc `object-fit: contain` không cắt mép) và `Modular SaaS` (`16:9`) — không trùng lặp với phần trên.
  - **Dải Tím đậm (`landing.tsx`, `design-foundation.css`):** Chuyển 3 chỉ số (`18`, `13`, `9:16 · 16:9`) thành dải ngang gọn thẳng hàng dưới nút CTA bên trái, và bổ sung sân khấu **video dọc `9:16` (`s03-centered/9x16.mp4`)** tự phát mượt khi cuộn tới (có nút tạm dừng) ở cột phải, tạo cân đối thị giác nổi bật.
  - **Đồng bộ 13 ngôn ngữ:** Bổ sung đủ 6 chuỗi mới cho toàn bộ 11 ngôn ngữ phụ trong `landing-translations.json`.
- **File sửa:** `AI-review-FE/src/features/marketing/landing.tsx`, `AI-review-FE/src/features/marketing/template-gallery.tsx`, `AI-review-FE/src/features/marketing/design-foundation.css`, `AI-review-FE/src/features/marketing/landing-translations.json`, `memory.md`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd` (**0 errors**), `corepack pnpm test` (**59 passed, 0 failed**), `corepack pnpm build` (**pass**, 34/34 routes); đã chụp kiểm tra trực quan cả dải Đen và dải Tím trên Desktop `1440px` (**0 errors, 0 overflow**).

### 2026-12-07 (lần 12) — Căn chiều cao khung Hero để hộp nhập URL luôn nằm gọn 50/50 ngay màn hình đầu tiên
- **Tóm tắt:**
  - Điều chỉnh `.rl-hero-stage` sang `block-size: clamp(500px, calc(100svh - 116px), 680px)` (tăng thêm `40px` chiều cao theo góp ý, mobile `min-block-size: 500px`) và `.rl-composer-bridge` sang `margin-block-start: -86px` trong `design-foundation.css`.
  - Giữ `.rl-hero-bg-video` căn giữa theo `aspect-ratio: 16 / 9; object-fit: cover;` để khi thả video nền `16:9` vào vẫn giữ đúng tỷ lệ gốc, không méo hình.
- **File sửa:** `AI-review-FE/src/features/marketing/design-foundation.css`, `memory.md`.
- **Kết quả kiểm tra:** `corepack pnpm test` (**59 passed, 0 failed**), `corepack pnpm build` (**pass**, 34/34 routes); Playwright xác nhận khung nhập hiển thị trọn vẹn ngay màn hình đầu ở cả `1366×720` (`517px–688px / 720px`) và `1440×900` (`593px–764px / 900px`).

### 2026-12-07 (lần 11) — Thêm tùy chọn kiểu thanh nhập liệu (`Mặc định` / `Dock gọn`) trong Cài đặt Studio
- **Tóm tắt:**
  - Bổ sung preference `composerStyle` (`"classic"` | `"dock"`) lưu trong `localStorage` (`reviewlab.composer-style`) và đồng bộ `data-composer-style` trên `<html>` trong `preferences.tsx`.
  - Thêm mục **Thanh nhập liệu** (`Mặc định` / `Dock gọn`) ngay trong popover Cài đặt tài khoản (`workspace/header.tsx`) kèm dịch đủ 5 ngôn ngữ Studio (`vi`, `en`, `zh`, `hi`, `es`) trong `studio/i18n.ts`.
  - Thêm style `[data-composer-style="dock"]` trong `studio.css` áp dụng đồng thời cho cả `creator.tsx` và `flow.tsx` (hàng tùy chọn trên dạng pill nổi căn giữa, khung nhập + hàng tùy chọn dưới liền khối bo tròn 18px với chip gọn, hỗ trợ cả Sáng/Tối và Mobile) mà không ảnh hưởng giao diện `Mặc định`.
- **File sửa:** `AI-review-FE/src/features/studio/preferences.tsx`, `AI-review-FE/src/features/workspace/header.tsx`, `AI-review-FE/src/app/studio.css`, `AI-review-FE/src/features/studio/i18n.ts`, `memory.md`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd` (**0 errors, 0 warnings**), `corepack pnpm test` (**59 passed, 0 failed**), `corepack pnpm build` (**pass**, 34/34 routes).

### 2026-12-07 (lần 10) — Quay dựng video 1080p 30fps thao tác trực tiếp trên trang Creator Studio cho `.rl-cinema-video`
- **Tóm tắt:**
  - Dựng video giới thiệu luồng thao tác thật trên trang Creator Studio (`1920×1080`, 30fps, 11.5s, H.264 `+faststart`, `1.46 MB`) tại `AI-review-FE/public/media/reviewlab-creator-tour.mp4` kèm ảnh bìa `reviewlab-creator-tour.jpg`: toàn cảnh không gian `reviewlab.` → Smart-Zoom vào khung nhập → gõ `https://www.todoist.com` → chuyển khung hình `16:9` → bật `Có thao tác sản phẩm` → mở danh sách chọn `Review Pro` → bấm `Tự động` → phóng rộng hiển thị 2 video `16:9` & `9:16` hoàn thiện ngay trên canvas.
  - Gắn vào `.rl-cinema-video` trong `landing.tsx`, bổ sung `IntersectionObserver` tự phát êm khi cuộn tới (tôn trọng `prefers-reduced-motion`, có nút Tạm dừng/Phát sẵn) và cập nhật tiêu đề/mô tả `CREATOR STUDIO` đồng bộ đủ 13 ngôn ngữ trong `landing-translations.json`.
- **File tạo/sửa:** `AI-review-FE/public/media/reviewlab-creator-tour.mp4`, `AI-review-FE/public/media/reviewlab-creator-tour.jpg`, `AI-review-FE/src/features/marketing/landing.tsx`, `AI-review-FE/src/features/marketing/landing-translations.json`, `memory.md`.
- **Kết quả kiểm tra:** Đã kiểm tra trực quan 5 khung hình đại diện (gõ URL, bật chế độ, mở menu chọn template, bấm Tự động, hiển thị kết quả canvas); `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd` (**0 errors**), `corepack pnpm test` (**59 passed, 0 failed**), `corepack pnpm build` (**pass**, 34/34 routes).

### 2026-12-07 (lần 9) — Tái cấu trúc nửa dưới Landing Page: bỏ khung card cồng kềnh, tách rạch ròi text khỏi video & tinh gọn mật độ hiển thị
- **Tóm tắt:**
  - **Tách hoàn toàn text ra khỏi media (`landing.tsx`, `template-gallery.tsx`, `design-foundation.css`):** Gỡ bỏ toàn bộ khung hộp viền/nền xám bọc chung chữ và video ở dải Đen, dải Trắng Quy trình và dải Tím; video/ảnh đứng độc lập với bo góc sắc nét trên nền thuần của section, còn chữ đặt trực tiếp trên nền để đạt tương phản tối đa.
  - **Tinh gọn kích thước và giảm lặp video:**
    - Dải Đen (`#050507`): 1 khung video Spotlight rộng + hàng chữ trần phía dưới, 2 cột so sánh chế độ (*Thuần quảng cáo* & *Có thao tác sản phẩm*) không khung viền, và 1 hàng **3 mẫu tiêu biểu** (`Swiss Motion Lab`, `Modular SaaS`, `Explainer Host` — không trùng ảnh với 2 chế độ phía trên) kèm lọc nhóm và nút `Xem đủ 18 mẫu ↗` mở rộng khi cần.
    - Dải Trắng Quy trình 4 bước: Chuyển sang bố cục 4 cột chữ thuần túy với đường kẻ mảnh trên cùng (`01`–`04`), loại bỏ toàn bộ khung thẻ và ảnh lặp thừa.
    - Dải Tím đậm: Chuyển 3 ô chỉ số sang danh sách số liệu đường kẻ mảnh thoáng mắt (`18`, `13`, `2`).
    - Dải Trắng 2 ảnh cuối trang: Cân đối tỷ lệ `4 / 3.4` gọn gàng hơn với text trần bên dưới.
  - **Đồng bộ 13 ngôn ngữ:** Bổ sung đủ 11 chuỗi mới cho toàn bộ 11 ngôn ngữ phụ trong `landing-translations.json`.
- **File sửa:** `AI-review-FE/src/features/marketing/landing.tsx`, `AI-review-FE/src/features/marketing/template-gallery.tsx`, `AI-review-FE/src/features/marketing/design-foundation.css`, `AI-review-FE/src/features/marketing/landing-translations.json`, `memory.md`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd` (**0 errors**), `corepack pnpm test` (**59 passed, 0 failed**), `corepack pnpm build` (**pass**, 34/34 routes); đã chụp kiểm tra trực quan toàn trang Desktop `1440px` (**0 errors**).

### 2026-12-07 (lần 8) — Thay dải tính năng tĩnh bằng dải chạy ngang công nghệ (Marquee đơn sắc)
- **Tóm tắt:**
  - Thay cụm chữ tĩnh dưới câu Sứ mệnh bằng dải marquee chạy ngang vô hạn mượt mà hiển thị đúng 12 công nghệ thật của hệ thống (`Crawl4AI`, `FFmpeg`, `Playwright`, `Next.js`, `FastAPI`, `ElevenLabs`, `Gemini`, `DeepSeek`, `Firecrawl`, `Tavily`, `Supabase`, `PayOS`) với phong cách chữ đơn sắc thuần trắng–đen, mờ dần mượt 2 đầu (`mask-image`), tự dừng khi hover/focus, có nút Tạm dừng/Tiếp tục nhỏ gọn (chuẩn WCAG 2.2.2) và tự dàn lưới tĩnh khi bật `prefers-reduced-motion`.
  - Đồng bộ 4 chuỗi mới cho toàn bộ 11 ngôn ngữ phụ trong `landing-translations.json`.
- **File sửa:** `AI-review-FE/src/features/marketing/landing.tsx`, `AI-review-FE/src/features/marketing/design-foundation.css`, `AI-review-FE/src/features/marketing/landing-translations.json`, `memory.md`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd` (**0 errors**), `corepack pnpm test` (**59 passed, 0 failed**), `corepack pnpm build` (**pass**, 34/34 routes); kiểm tra trực quan bằng Playwright không lỗi, không tràn ngang.

### 2026-12-07 (lần 7) — Chuẩn hóa Hero đúng tỷ lệ 16:9, Navigation tự đổi màu theo từng section, hiệu ứng gõ chữ trên thanh nhập URL & tách sạch màu Trắng/Đen thuần
- **Tóm tắt:**
  - **Khung Hero đúng tỷ lệ `16:9` (`design-foundation.css`):** Đặt `.rl-hero-stage` theo `aspect-ratio: 16 / 9; max-block-size: 1080px` trên Desktop (đo thực tế `1440×810` = `1.7778`) để sau này thả video `1920×1080` vào khớp nguyên tỷ lệ không vỡ/cắt lệch.
  - **Navigation tự bắt màu nền & tương phản chữ theo section (`public-layout.tsx`, `landing.tsx`, `design-foundation.css`):** Gắn `data-nav-theme="white"|"black"|"violet"` cho từng dải; khi ở đỉnh trang thanh điều hướng trong suốt 100%, khi cuộn vào dải Trắng/Đen/Tím tự động đồng bộ đúng màu nền dải đó và đảo tương phản chữ + nút pill giữa Trắng và Đen mượt mà.
  - **Chỉnh câu Hero dùng `URL` & hiệu ứng gõ chữ chạy trong thanh chat (`landing.tsx`, `design-foundation.css`):** Đổi câu Hero sang *"Một URL duy nhất. / Video sản phẩm 1080p."* + *"Tự quay thao tác thực tế. Dựng sắc nét với 18 phong cách."*; thêm hiệu ứng typewriter gõ/xóa luân phiên 5 URL mẫu (`todoist.com`, `linear.app`, `notion.so`, `stripe.com`, `figma.com`) kèm con trỏ nhấp nháy ngay trong ô nhập (tự dừng ngay khi người dùng bấm vào gõ hoặc bật `prefers-reduced-motion`).
  - **Thuần sắc Trắng ra Trắng – Đen ra Đen (`design-foundation.css`):** Gỡ toàn bộ ánh tím/tô màu phụ thừa khỏi dải Hero đen, dải trắng Sứ mệnh & Studio, dải đen 18 mẫu, dải trắng Quy trình 4 bước và thanh thông báo trên cùng; chỉ giữ màu tím thuần nhất ở dải tím riêng (`.rl-band-violet`).
  - **Đồng bộ 13 ngôn ngữ (`landing-translations.json`):** Bổ sung đủ 4 chuỗi mới cho toàn bộ 11 ngôn ngữ phụ.
- **File sửa:** `AI-review-FE/src/features/marketing/public-layout.tsx`, `AI-review-FE/src/features/marketing/landing.tsx`, `AI-review-FE/src/features/marketing/design-foundation.css`, `AI-review-FE/src/features/marketing/landing-translations.json`, `memory.md`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd` (**0 errors, 0 warnings**), `corepack pnpm test` (**59 passed, 0 failed**), `corepack pnpm build` (**pass**, 34/34 routes); Playwright xác nhận Hero đúng `1440×810` (`16:9`), hiệu ứng gõ chữ chạy live và thanh điều hướng đổi đúng cả 4 trạng thái `hero` → `white` → `black` → `violet` (**0 errors**).

### 2026-12-07 (lần 6) — Tinh chỉnh Landing Page: dải trắng mời gói trên cùng, nav trong suốt, cụm Hero gọn & ảnh Studio 2x Retina nghiêng 3D
- **Tóm tắt:**
  - **Dải trắng mời xem gói phía trên Navigation (`public-layout.tsx`, `design-foundation.css`):** Thêm thanh thông báo trắng mảnh (`.rl-promo-bar`) ngay trên cùng (ẩn trên chính trang `/price`) dẫn trực tiếp sang `/price`, bọc trong `.rl-top-anchor` để thanh điều hướng luôn nằm khít ngay bên dưới trên cả Desktop lẫn Mobile mà không bao giờ đè chữ.
  - **Navigation nền trong suốt:** Khi ở trên Hero (`data-over-hero="true"`), nền thanh điều hướng trong suốt 100% không viền; khi cuộn xuống giữ nền kính mờ trong suốt nhẹ (`68%` + `backdrop-filter: blur(18px)`).
  - **Thu gọn cụm chữ Hero (`landing.tsx`, `design-foundation.css`):** Rút gọn `.rl-hero-content` xuống `max-inline-size: 520px`, tiêu đề 2 dòng súc tích (*"Từ đường link / đến video 1080p."*) + 1 dòng phụ đề ngắn (*"Quay thao tác thật. Dựng nhanh 18 mẫu."*).
  - **Ảnh Studio 2x Retina sắc nét & phối cảnh 3D nghiêng ra sau (`public/images/studio-workspace-preview.png`, `landing.tsx`, `design-foundation.css`):** Chụp dựng lại giao diện Studio ở độ phân giải `2880×1640` (2x Retina PNG sắc nét kèm 4 khung video mẫu thật) và tạo hiệu ứng nghiêng 3D ra sau (`perspective: 1450px`, `rotateX(11deg) rotateY(-1.5deg)`) kèm chuyển động nâng mượt khi hover trong `.rl-dark-frame`.
  - **Đồng bộ 13 ngôn ngữ:** Thêm đủ 5 chuỗi mới cho toàn bộ 11 ngôn ngữ phụ trong `landing-translations.json`.
- **File tạo/sửa:** `AI-review-FE/public/images/studio-workspace-preview.png`, `AI-review-FE/src/features/marketing/public-layout.tsx`, `AI-review-FE/src/features/marketing/landing.tsx`, `AI-review-FE/src/features/marketing/design-foundation.css`, `AI-review-FE/src/features/marketing/landing-translations.json`, `memory.md`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd` (**0 errors, 0 warnings**), `corepack pnpm test` (**59 passed, 0 failed**), `corepack pnpm build` (**pass**, 34/34 routes); đã chụp kiểm tra trực quan Desktop 1440px (Hero + `.rl-dark-frame` 3D) & Mobile 390px (**0 errors, 0 overflow**).

### 2026-12-07 (lần 5) — Thiết kế lại toàn diện Landing Page (`reviewlab.`) theo phong cách Luma phân dải màu Đen–Trắng–Đen–Trắng–Tím–Trắng
- **Tóm tắt:**
  - **Phân tách màu theo 6 dải rõ rệt & thẻ bất đối xứng (`landing.tsx`, `design-foundation.css`, `public-layout.tsx`):**
    - **Header nổi thích ứng:** Trong suốt kính tối khi ở trên Hero (`data-over-hero="true"`), tự chuyển kính sáng/tối khi cuộn xuống; giữ thương hiệu `reviewlab.`, 13 ngôn ngữ, Dark/Light mode và tách hoàn toàn Bảng giá sang trang `/price`.
    - **Dải 1 — Hero đen full-bleed + Hộp nhập URL kính mờ nổi:** Chừa sẵn hằng `HERO_BACKGROUND_VIDEO` (nhận `/media/hero-bg.mp4` sau này không cần sửa layout), dùng nền mosaic tối từ kho preview sẵn có khi chưa thả video. Hộp kính mờ nổi cho phép dán URL, đảo khung hình `16:9`/`9:16`, chọn `Có thao tác sản phẩm`/`Thuần quảng cáo`, chọn mẫu và bấm gửi thẳng vào Studio (`/creator/create?url=...&template=...&ratio=...&demo=...`).
    - **Dải 2 — Trắng tinh (Sứ mệnh + Product Showcase):** Câu tuyên ngôn lớn, dải năng lực gọn gàng và khung sân khấu tối trưng bày ảnh chụp thật giao diện Studio của người dùng (`public/images/studio-workspace-preview.jpg`) kèm nút chuyển xem `Video thành phẩm` (`reviewlab-showcase.mp4`) và chế độ `Automation` / `Thủ công`.
    - **Dải 3 — Đen điện ảnh (`#050508`):** Spotlight bất đối xứng `7fr/5fr` cho `Smart-Zoom` (`s03-centered/16x9.mp4`), cặp thẻ đảo nhịp `5fr/7fr` so sánh *Thuần quảng cáo* vs *Có thao tác sản phẩm* (hover phát clip), và **Thư viện đủ 18 mẫu** (`template-gallery.tsx`) bố cục bento 12 cột bất đối xứng (`7/5`, `5/7`, `4/8`) đồng đều chiều cao hàng, có lọc theo nhóm, mở rộng 18 mẫu và hộp thoại `<dialog closedby="any">` kèm fallback Safari.
    - **Dải 4 — Trắng tinh (Quy trình 4 bước bất đối xứng):** Bento `7/5` + `5/7` phối nền trắng, xám mờ và tím nhạt (`--rl-violet-tint`), hiển thị song song khung mẫu `16:9` & `9:16`.
    - **Dải 5 — Tím đậm thương hiệu (`#1E144B` → `#0E0925`):** Dải CTA tương phản cao kèm lưới số liệu bất đối xứng (`18`, `13`, `2`) và nút dẫn sang Studio & `/price`.
    - **Dải 6 — Trắng tinh (2 thẻ ảnh lớn cuối trang + Footer tối giản):** Tạo mới 2 ảnh editorial tối giản (`public/images/landing-founders.jpg`, `public/images/landing-creators.jpg`) đặt theo bố cục 2 cột bất đối xứng lệch tầng cho *Founder & Nhóm sản phẩm* và *Creator & Đội ngũ nội dung*. Không dùng icon AI và lược bỏ toàn bộ từ ngữ dư thừa.
  - **Nối luồng khởi tạo từ Hero (`creator.tsx`) & 13 ngôn ngữ (`landing-translations.json`):** Mở rộng `CreatorStudio` nhận thêm `?url=...`, `?ratio=...`, `?demo=...` bên cạnh `?template=...`; bổ sung đủ 83 chuỗi mới cho toàn bộ 11 ngôn ngữ phụ.
- **File tạo/sửa:**
  - Tạo mới: `AI-review-FE/public/images/studio-workspace-preview.jpg`, `AI-review-FE/public/images/landing-founders.jpg`, `AI-review-FE/public/images/landing-creators.jpg`.
  - Chỉnh sửa: `AI-review-FE/src/features/marketing/landing.tsx`, `AI-review-FE/src/features/marketing/public-layout.tsx`, `AI-review-FE/src/features/marketing/template-gallery.tsx`, `AI-review-FE/src/features/marketing/design-foundation.css`, `AI-review-FE/src/features/marketing/landing-translations.json`, `AI-review-FE/src/features/studio/creator.tsx`, `memory.md`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd` (**0 errors, 0 warnings**), `corepack pnpm test` (**59 passed, 0 failed** — gồm AA contrast Light/Dark & đủ 13 ngôn ngữ), `corepack pnpm build` (**pass**, 34/34 routes); đã chạy Playwright chụp & kiểm tra trực quan toàn trang Desktop 1440px (Light & Dark), Mobile 390px và `/price` (**0 console error, 0 overflow**).
- **Việc còn mở:** Khi có video nền cho Hero, thả vào `AI-review-FE/public/media/hero-bg.mp4` và gán đường dẫn vào hằng `HERO_BACKGROUND_VIDEO` trong `landing.tsx`.

### 2026-12-07 (lần 4) — Hoàn thiện 4 mẫu cuối cùng (#15–#18: `brand-ribbon`, `light-grunge`, `swiss-lab`, `music-mv`), đạt mốc 18/18 mẫu (100%)
- **Tóm tắt:**
  - Cả 4 mẫu giữ mặc định *Thuần quảng cáo* (`include_product_demo=False`, opt-in theo Phương án A) để bảo toàn 100% nguyên bản khi không bật thao tác; khi người dùng chọn *Có thao tác sản phẩm* (`True`), tự khớp ngữ nghĩa lời thoại/lời hát ↔ clip cắt lát Bước 2 và tách khung JPEG Lanczos phát mượt 30fps không cắt mép:
    - **Template #15 — `brand-ribbon` (`brand_ribbon.py`, `brand_ribbon_stage.html`):** Ghép clip thao tác vào 5 cảnh media (`quad_mask_gallery` 1 hero + 3 thẻ, `dark_ui_strip`, `pill_portal_burst`, `ticker_marquee_showcase`, `heart_ribbon_mosaic` 3 thẻ khảm ruy-băng), giữ nguyên 100% dải ruy-băng Bézier, con trỏ Figma & outro gốc.
    - **Template #16 — `light-grunge` (`light_grunge.py`, `light_grunge_stage.html`):** Ghép clip thao tác vào 6 cảnh khung UI (`grunge_title_intro`, `marquee_frame_feature`, `bracket_brush_reveal`, `shattered_collage_ui` đồng bộ 4 mảnh vỡ, `typo_wall_showcase`, `dual_word_tilt_gallery`), giữ nguyên giấy grunge stop-motion, chữ Serif và nét cọ vẽ tay gốc.
    - **Template #17 — `swiss-lab` (`swiss_lab.py`, `swiss_stage.html`):** Ghép 4 clip thao tác khác nhau vào các thẻ chẵn của vòng xoay 3D `depth_carousel` (xen kẽ thẻ hình học Swiss Vermilion/Carbon), giữ nguyên nhịp 120 BPM & đọc thông số kỹ thuật gốc.
    - **Template #18 — `music-mv` (`music_mv.py`, `music_mv_stage.html`):** Ghép clip thao tác khớp lời bài hát vào thẻ flashcard `#fc-thumb` (tự mở rộng tỷ lệ `16:9` sắc nét khi có clip) của từng phân đoạn Intro/Chorus/Verse (giữ `outro-recap` sạch), giữ nguyên nhân vật 2D SVG nhép miệng & karaoke gốc.
- **File sửa:** `AI-review-BE/services/worker/src/worker/render/brand_ribbon.py`, `AI-review-BE/services/worker/src/worker/render/assets/brand_ribbon_stage.html`, `AI-review-BE/services/worker/src/worker/render/light_grunge.py`, `AI-review-BE/services/worker/src/worker/render/assets/light_grunge_stage.html`, `AI-review-BE/services/worker/src/worker/render/swiss_lab.py`, `AI-review-BE/services/worker/src/worker/render/assets/swiss_stage.html`, `AI-review-BE/services/worker/src/worker/render/music_mv.py`, `AI-review-BE/services/worker/src/worker/render/assets/music_mv_stage.html`, `AI-review-BE/services/worker/tests/test_demo_clips.py`, `memory.md`.
- **Kết quả kiểm tra:** `ruff format --check`, `ruff check`, `pyright` (**0 errors**), `pytest tests/test_demo_clips.py tests/test_template_library.py` (**31 passed**); đã render & kiểm tra trực quan đủ 4 video demo `16:9` (`1920×1080`) tại `template review/demo-16x9/`.
- **Việc còn mở:** Đã hoàn tất **18/18 mẫu (100%)** trên nhánh `feat/template-product-demo-compositing`; sẵn sàng kiểm tra thực tế trên web (nhớ khởi động lại cửa sổ `Reviewlab - Job Runner (crawl,video)`) và merge về `main` khi người dùng xác nhận.

### 2026-12-07 (lần 3) — Hoàn thiện nhóm Demo/Showcase (#12–#14: `explainer-host`, `modular-saas`, `kinetic-promo`) & vá chờ `img.decode()` toàn hệ thống
- **Tóm tắt:**
  - **Nâng cấp lõi tách khung & đồng bộ ảnh Playwright (`demo_clips.py`, `scene_renderer.py`):**
    - Nâng cấp `extract_clip_frames_cached()` lên `flags=lanczos`, `-q:v 3`, `max_width=1280` và hỗ trợ `clip_duration_s` cho clip cắt lát từ video tổng.
    - Vá lỗi hệ thống trong `scene_renderer.py` (`v: 2`): sau mỗi lần gọi `window.setTime(t)`, tự động chờ toàn bộ thẻ `<img>` tải và `img.decode()` xong trước khi `page.screenshot()`, triệt tiêu hoàn toàn hiện tượng khung trống ở các template dựng lại DOM bằng `innerHTML` mỗi frame (như `modular-saas` `hero_modal` và `kinetic-promo` `portfolio_flash`).
  - **Template #12 — `explainer-host` (`explainer_host.py`, `explainer_host_stage.html`):** Giữ nguyên 100% nhân vật Host 2D nhép miệng, bộ biến hóa & 13 micro-scene gốc; khi bật *Có thao tác sản phẩm* (mặc định `True`), khớp ngữ nghĩa clip thao tác vào `checklist_preview`, `fan_deck` (mỗi thẻ quạt 1 clip riêng), `chat_demo` và `platform_checks` với `object-fit: contain` không cắt mép; khi tắt giữ nguyên bản gốc (`0` clip).
  - **Template #13 — `modular-saas` (`modular_saas.py`, `modular_saas_stage.html`):** Giữ nguyên 100% phong cách Bauhaus 120 BPM & chuyển cảnh 2 lớp gốc; khi bật *Có thao tác sản phẩm* (mặc định `True`), ghép 3 clip khác nhau khớp ngữ nghĩa vào `hero_modal`, `bento_showcase` (Tile 5) và `ai_tree_builder` với chuyển động mượt xuyên dual-layer; khi tắt giữ ảnh tĩnh gốc (`0` clip).
  - **Template #14 — `kinetic-promo` (`kinetic_promo.py`, `kinetic_stage.html`):** Giữ mặc định *Thuần quảng cáo* (`False`, opt-in theo Phương án A); khi bật *Có thao tác sản phẩm*, tự phân bổ tối đa 4 clip thao tác vào 1–2 cảnh `portfolio_flash` trong khung cửa sổ macOS nghiêng 3D có hiệu ứng sheen, đưa clip khớp lời thoại cao nhất lên slide đầu tiên và giữ nguyên `cursor_pill_headline`, `eye_pillars`, `wave_metrics`, `cta_move`, `outro_cursor`.
- **File sửa:** `AI-review-BE/services/worker/src/worker/render/demo_clips.py`, `AI-review-BE/services/worker/src/worker/render/scene_renderer.py`, `AI-review-BE/services/worker/src/worker/render/explainer_host.py`, `AI-review-BE/services/worker/src/worker/render/assets/explainer_host_stage.html`, `AI-review-BE/services/worker/src/worker/render/modular_saas.py`, `AI-review-BE/services/worker/src/worker/render/assets/modular_saas_stage.html`, `AI-review-BE/services/worker/src/worker/render/kinetic_promo.py`, `AI-review-BE/services/worker/src/worker/render/assets/kinetic_stage.html`, `AI-review-BE/services/worker/tests/test_demo_clips.py`, `memory.md`.
- **Kết quả kiểm tra:** `ruff format --check`, `ruff check`, `pyright` (**0 errors**), `pytest tests/test_demo_clips.py tests/test_template_library.py` (**30 passed**); đã render & soi khung hình trực quan đủ 3 video demo `16:9` (`1920×1080`) cho `explainer-host`, `modular-saas` và `kinetic-promo` tại `template review/demo-16x9/`.
- **Việc còn mở:** Còn lại **4/18 mẫu** nhóm Motion/Editorial/MV opt-in (`brand-ribbon`, `light-grunge`, `swiss-lab`, `music-mv`).

### 2026-12-07 (lần 2) — Hoàn thiện Template #11 (`review-pro`) & vá khớp clip hai chiều cho beat tách đôi
- **Tóm tắt:**
  - **Kích hoạt chế độ *Có thao tác sản phẩm* vs *Thuần quảng cáo* cho `review-pro` (`worker/render/ffmpeg.py`):** Thêm `"review-pro"` vào `_P1_DEMO_MODE_TEMPLATES` để tận dụng trọn bộ khớp ngữ nghĩa `match_demo_clips_semantic`, tự căn tốc độ `compute_clip_playback_speed()` + `tpad=stop_mode=clone`, giữ nguyên 100% giao diện trình duyệt macOS tối, lưới nền, thanh tiến độ và thẻ số liệu/CTA gốc của `review-pro`.
  - **Vá khớp clip cho cảnh bị tách 2 beat & chống trùng nhầm trái/phải (`worker/render/demo_clips.py`, `worker/render/ffmpeg.py`):**
    - Mở rộng kiểm tra beat anh em cùng `parent_id` theo **cả 2 chiều** (`s_idx - 1` và `s_idx + 1`) trong `match_demo_clips_semantic()` để khi beat 2 mang từ khóa chính (vd: *"chọn phiên bản mô hình Gemini"*) còn beat 1 là mệnh đề dẫn (*"Ở thanh điều khiển bên phải..."*), beat 1 tự kế thừa đúng `clip-02` thay vì bị gán nhầm `clip-05` (sidebar trái).
    - Loại các âm tiết tiếng Việt chung chung (`thanh`, `bên`, `điều`, `hướng`, `khiển`...) khỏi điểm trùng từ đơn và cộng điểm trừ `-6.0` khi lời thoại nói rõ `"bên phải"`/`right` nhưng clip là `"bên trái"`/`left` (và ngược lại).
    - Khi 2 beat liên tiếp cùng chia sẻ 1 clip trong `ffmpeg.py`, tự động cắt nửa đầu (`0.0s .. 52%`) cho beat 1 và nối tiếp nửa sau (`48% .. 100%`) cho beat 2 để chuyển động mượt liên tục không phát lặp.
- **File sửa:** `AI-review-BE/services/worker/src/worker/render/ffmpeg.py`, `AI-review-BE/services/worker/src/worker/render/demo_clips.py`, `AI-review-BE/services/worker/tests/test_demo_clips.py`, `memory.md`.
- **Kết quả kiểm tra:** `ruff format --check`, `ruff check`, `pyright` (**0 errors**), `pytest tests/test_demo_clips.py tests/test_template_library.py` (**29 passed**); đã render & soi khung hình trực quan demo `16:9` (`1920×1080`, `28.77s`, 5 beat thao tác khớp 1-1 + pricing/CTA sạch) tại `template review/demo-16x9/review-pro_demo_16x9.mp4`.
- **Việc còn mở:** Còn lại **7/18 mẫu** (`explainer-host`, `modular-saas`, `kinetic-promo`, `brand-ribbon`, `light-grunge`, `swiss-lab`, `music-mv`).

### 2026-12-07 (lần 1) — Xây tầng nền ghép video thao tác dùng chung (`demo_clips.py`), chọn chế độ "Có thao tác / Thuần quảng cáo" trên FE & hoàn thiện Template #1 (`modular-composer`)
- **Tóm tắt:**
  - **Tầng nền dùng chung (`worker/render/demo_clips.py`):** Tách và chuẩn hóa logic thu thập clip thao tác từ Bước 2 (`collect_product_demo_clips`, ưu tiên `crawl:screen-recording:clip-*`, fallback cắt lát đều `2–5` đoạn có `start_s` từ video tổng), bộ khớp ngữ nghĩa lời thoại ↔ clip toàn cục (`match_demo_clips_semantic` + `score_clip_for_scene_text`: khớp từ khóa song ngữ Việt–Anh, trùng từ trực tiếp nhãn/tên file clip, tôn trọng `visual_plan.asset_id`, nối tiếp nửa sau clip khi 1 cảnh tách beat và không gán bừa clip vào cảnh pricing/CTA), tính tốc độ chạy hết clip (`compute_clip_playback_speed`), quy đổi tọa độ cutout pixel chẵn (`scale_virtual_rect`), tách chuỗi khung JPEG có cache (`extract_clip_frames_cached`) và mặc định Phương án A (`default_include_product_demo`: bật sẵn cho 12 mẫu Demo/Review/Preset, tắt opt-in cho 6 mẫu Motion/Nghệ thuật/MV).
  - **Nâng cấp `scene_renderer.py`, `assets_match.py` & tái sử dụng ở `stomp_typo.py`:** Thêm `bg_video_fit` (`cover` | `contain`), `bg_video_pad_color`, và `tpad` tự tính theo độ dài cảnh vào `SceneJob` & `_build_scene_ffmpeg_cmd()` (cập nhật khóa cache SHA-256); cho phép M2 phân bổ nhiều `clip-*` khác nhau; chuyển `stomp_typo.py` sang dùng chung `demo_clips.py` (-93 dòng lặp).
  - **Lựa chọn "Có thao tác sản phẩm" vs "Thuần quảng cáo" trên Frontend (`modular-config.ts`, `creator.tsx`, `entry.tsx`, `flow.tsx`, `i18n.ts`):** Bổ sung lựa chọn rõ ràng cho cả 18 template ở thanh khởi tạo Automation/Manual (`creator.tsx`) lẫn Bước 5 Studio (`flow.tsx`) với dịch đủ 5 ngôn ngữ (`vi`, `en`, `zh`, `hi`, `es`); truyền `include_product_demo` đồng bộ xuống Worker.
  - **Template #1 — `modular-composer` (`modular_composer.py`, `scene_registry.py`, `modular_shell.html`, `stage_utils.js`):** Giữ nguyên toàn bộ 14 scene & phong cách gốc; khi chọn *Có thao tác sản phẩm* sẽ ghép nhiều clip cắt lát khác nhau vào khung cửa sổ Alpha Cutout sắc nét `16:9` của `ui_showcase` & `split_reveal` (và các cảnh `clip_hero_overlay` / `clip_demo_overlay` đã bỏ lớp phủ xám đục); khi chọn *Thuần quảng cáo* giữ nguyên y như cũ (`0` clip thao tác). Đồng thời vá lỗi hệ thống trong `stage_utils.js` (`isOverflowing` trước đây ép co tiêu đề/số liệu tiếng Việt từ 64–84px xuống 14px do dấu mũ/nặng vượt `clientHeight`), nâng cấp bộ scale video lên `flags=lanczos` + JPEG stage `quality=92` trong `scene_renderer.py` và đồng bộ tiêu đề/claim từ `script["scenes"]` khi chạy fallback.
  - **Template #2, #3 & #4 — `offset-shadow`, `social-media` & `offset-shadow-lite` (`ffmpeg.py`, `tests/test_demo_clips.py`):** Giữ nguyên 100% phong cách gốc (neo-brutalist viền đậm/bóng cứng cho `offset-shadow`, số thứ tự lớn rỗng viền/gạch chân swipe cho `offset-shadow-lite`, và Instagram Story Poster/Heart Pop cho `social-media`). Khi chọn *Có thao tác sản phẩm* (mặc định BẬT theo Phương án A): tự khớp ngữ nghĩa lời thoại ↔ 6 clip cắt lát (`clip-01..06`, nói đến tính năng nào hiện đúng clip thao tác đó, giữ cảnh pricing/CTA sạch), tự tính tốc độ phát `compute_clip_playback_speed()` + `tpad=stop_mode=clone` (chạy trọn vẹn clip, không nhảy lặp lại giây 0) và `force_original_aspect_ratio=decrease:flags=lanczos` (giữ đủ khung hình, không cắt mép). Khi chọn *Thuần quảng cáo*: thay toàn bộ video bằng ảnh chụp tĩnh khớp ngữ cảnh, giữ nguyên bản gốc.
  - **Template #5–#9 — Bộ 5 Preset Library (`dem-nguoc`, `ban-tin`, `neon`, `pixel`, `chia-doi` trong `template_library.py`, `tests/test_demo_clips.py`):** Giữ nguyên 100% 15 layout HTML, 5 preset CSS, font & chuyển cảnh gốc. Khi chọn *Có thao tác sản phẩm* (mặc định BẬT theo Phương án A): `build_scene_specs()` thu thập toàn bộ clip cắt lát Bước 2 (`collect_product_demo_clips`) và dùng `match_demo_clips_semantic()` khớp chính xác từng clip vào từng cảnh thân bài (`feature_clip` / `count_clip` / `split_clip`, kể cả khi kịch bản ban đầu chỉ gán ảnh tĩnh), giữ nguyên opener `hook`, thẻ số liệu `stat` & `cta`; nâng cấp `extract_clip_frames()` hỗ trợ `-ss start_s` khi cắt lát từ video tổng + `flags=lanczos` + lưu `start_s` trong `clip_sig` cache. Khi chọn *Thuần quảng cáo*: tắt toàn bộ video clip (`0` clip).
- **File tạo/sửa:**
  - Tạo mới: `AI-review-BE/services/worker/src/worker/render/demo_clips.py`, `AI-review-BE/services/worker/tests/test_demo_clips.py`.
  - Chỉnh sửa: `AI-review-BE/services/worker/src/worker/render/scene_renderer.py`, `AI-review-BE/services/worker/src/worker/render/stomp_typo.py`, `AI-review-BE/services/worker/src/worker/render/scene_registry.py`, `AI-review-BE/services/worker/src/worker/render/modular_composer.py`, `AI-review-BE/services/worker/src/worker/render/ffmpeg.py`, `AI-review-BE/services/worker/src/worker/render/template_library.py`, `AI-review-BE/services/worker/src/worker/render/assets/modular_shell.html`, `AI-review-BE/services/worker/src/worker/render/assets/stage_utils.js`, `AI-review-BE/services/worker/src/worker/m2/assets_match.py`, `AI-review-FE/src/features/p1-local/modular-config.ts`, `AI-review-FE/src/features/studio/creator.tsx`, `AI-review-FE/src/features/p1-local/entry.tsx`, `AI-review-FE/src/features/p1-local/flow.tsx`, `AI-review-FE/src/features/studio/i18n.ts`, `memory.md`.
- **Kết quả kiểm tra:** BE `ruff format --check`, `ruff check`, `pyright` (**0 errors**), `pytest tests/test_demo_clips.py tests/test_template_library.py` (**29 passed**); đã render & kiểm tra trực quan đủ 5 demo `16:9` (`1920×1080`) cho `dem-nguoc`, `ban-tin`, `neon`, `pixel`, `chia-doi` tại `template review/demo-16x9/`.
- **Việc còn mở:** Đã đẩy 10/18 mẫu hoàn thiện lên nhánh `feat/template-product-demo-compositing`; còn lại 8 template (`review-pro` + 7 mẫu Motion/Editorial/MV) sẽ triển khai tiếp theo yêu cầu người dùng.

### 2026-12-06 (lần 18) — Xóa nhánh `feat/template-library-presets`, kiểm tra & merge `feature/landing-experience-pr` vào `main`
- **Tóm tắt:**
  - Xóa nhánh đã merge `origin/feat/template-library-presets` trên GitHub.
  - Kiểm tra và merge `origin/feature/landing-experience-pr` (10 commit: thiết kế Landing/About mới theo bảng màu trung tính điện ảnh sáng/tối đạt chuẩn AA, bộ chuyển đổi 13 ngôn ngữ public đồng bộ 5 ngôn ngữ Studio, video showcase `reviewlab-showcase.mp4`, `TemplateGallery` dùng chung `TEMPLATE_PREVIEW_CATALOG` và giữ `?template=...` xuyên qua đăng nhập) vào `main`.
  - **Xử lý xung đột & đồng bộ với đợt Billing trên `main`:**
    - [pricing.tsx](AI-review-FE/src/features/marketing/pricing.tsx): giữ nguyên toàn bộ `BILLING_PLANS`, ô mua thêm Token tự chọn và link `/billing/checkout` của `main`, đồng thời nối `LandingLanguageProvider` + `useLandingPreferences` để `/price` dùng chung bộ chuyển 13 ngôn ngữ.
    - [landing-translations.json](AI-review-FE/src/features/marketing/landing-translations.json): bổ sung đủ 14 chuỗi mới của bảng giá/checkout/tagline 3 gói cho toàn bộ 11 ngôn ngữ phụ (`zh-CN`, `zh-TW`, `ja`, `ko`, `es`, `fr`, `de`, `it`, `pt`, `pt-PT`, `hi`).
    - [landing.tsx](AI-review-FE/src/features/marketing/landing.tsx): cập nhật câu mô tả mục `#price` từ thông báo "Thanh toán chưa được kích hoạt" sang mô tả gói tháng + mua Token đồng bộ với luồng thanh toán hiện hành.
    - [memory.md](memory.md): gộp sạch lịch sử từ cả `main` và `feature/landing-experience-pr`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd` trên 12 file sửa/tạo (**0 errors, 0 warnings**), `corepack pnpm test` (**59 passed, 0 failed**, gồm `landing-translations.test.mjs`, `marketing-design.test.mjs` AA contrast và `template-gallery-assets.test.mjs`), `corepack pnpm build` (**pass**, 34/34 routes).

### 2026-12-06 (lần 17) — Vá 7 test cũ ở Worker (`test_gemini_generator.py`, `test_generate_script.py`) để CI GitHub Actions xanh 100%
- **Nguyên nhân:** Sau đợt bổ sung đa ngôn ngữ (`1bbd3c1`), `GeminiScriptGenerator` truyền thêm `language` vào `generate_script` và gắn `output_language: "vi"` vào `report`, khiến 6 test mock `fake()` ở [test_gemini_generator.py](AI-review-BE/services/worker/tests/api/test_gemini_generator.py) và 1 assertion `p_report` ở [test_generate_script.py](AI-review-BE/services/worker/tests/api/test_generate_script.py) bị lệch chữ ký/kỳ vọng trên CI (`run 47637909512`).
- **Cách sửa:** Bổ sung tham số `language: str = "vi", **_kwargs: Any` cho hàm mock `fake()` và cập nhật kỳ vọng `"output_language": "vi"` trong 2 file test trên.
- **Kết quả kiểm tra:** `ruff format --check .` (218 files, pass), `ruff check .` (pass), `pyright` (**0 errors, 0 warnings**), `pytest tests/api/` (**83 passed in 0.86s**); đã commit & push lên `origin/main`.

### 2026-12-06 (lần 16) — Kiểm tra production build Next.js (`pnpm build`), dọn `.gitignore` & đẩy toàn bộ lên `origin/main`
- **Tóm tắt:**
  - Chạy production build đầy đủ `corepack pnpm build` (`AI-review-FE`): biên dịch Turbopack thành công trong 6.5s, TypeScript 0 lỗi, tạo đủ 34/34 route tĩnh/động (gồm `/billing`, `/billing/checkout`, `/admin/orders`, `/api/billing/*`).
  - Cập nhật [`.gitignore`](.gitignore) bỏ qua các thư mục tạm/cache nội bộ (`preview-aistudio-*/`, `template review/`, `AI-review-BE/services/worker/src/worker/render/assets/elevenlabs_cache/`) giúp repo sạch hoàn toàn khi bàn giao mà không xóa nhầm video tham khảo cục bộ.
  - Commit sạch toàn bộ đợt **Thanh toán Sandbox (PayOS + Polar), Phân quyền gói 2 lớp (`Free`/`Creator`/`Pro`), Đồng bộ 5 ngôn ngữ & Sửa lỗi rò rỉ cache P1 giữa các tài khoản**, đồng thời đẩy lên `origin/main` (cùng 2 commit merge & đồng bộ 5 template preset trước đó).

### 2026-12-06 (lần 15) — Sửa lỗi rò rỉ cache dự án P1 giữa các tài khoản trong `localStorage`
- **Nguyên nhân:** `clearActiveP1Workspace()` trong `auth/provider.tsx` quên xóa `P1_SESSION_HISTORY_KEY` khi đăng xuất/đăng ký tài khoản mới, đồng thời `header.tsx` giữ lại toàn bộ dự án `localOnly` khi server trả `[]` cho tài khoản mới.
- **Cách sửa:**
  - Thêm `P1_SESSION_OWNER_KEY`, `clearP1LocalCache` và `ensureP1StorageOwner(storage, accountId)` trong [sessions.ts](AI-review-FE/src/features/p1-local/sessions.ts) để tự động phát hiện đổi tài khoản (hoặc cache cũ chưa gắn owner) và xóa sạch toàn bộ cache P1 cục bộ.
  - Gọi `clearP1LocalCache` khi `signIn` / `signUp` / `signOut` trong [auth/provider.tsx](AI-review-FE/src/features/auth/provider.tsx) và gọi `ensureP1StorageOwner` ở cả [header.tsx](AI-review-FE/src/features/workspace/header.tsx) lẫn [flow.tsx](AI-review-FE/src/features/p1-local/flow.tsx); đồng thời lấy danh sách trả về từ `GET /products` (RLS) làm nguồn sự thật trong `header.tsx` thay vì giữ dự án mồ côi.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd` (**0 errors, 0 warnings**), `corepack pnpm test` (**55 passed, 0 failed**).

### 2026-12-06 (lần 14) — Triển khai phân quyền xuất video theo gói (`Free` / `Creator` / `Pro`) 2 lớp (FE + Server HTTP 402)
- **Tóm tắt:**
  - **Quy tắc tập trung (`AI-review-FE/src/features/billing/entitlements.ts`):**
    - `Free`: xuất trực tiếp **6 mẫu cơ bản** (`offset-shadow`, `offset-shadow-lite`, `social-media`, `review-pro`, `dem-nguoc`, `ban-tin`), tối đa `720p`, `1 video/lần`, dùng **Edge TTS miễn phí** (12 mẫu còn lại vẫn cho chọn thử qua Bước 1–5 và bật hộp thoại nâng gói ở bước xuất MP4).
    - `Creator`: mở **full 18/18 mẫu**, `1080p`, tối đa `3 video/lần`, **full giọng đọc ElevenLabs & nhạc/SFX AI**.
    - `Pro`: mở **full 18/18 mẫu**, `1080p`, tối đa `10 video/lần`, **full giọng & nhạc AI**, không giới hạn dự án.
    - **Cào dữ liệu (Crawl + AI Research + AI UI Tour):** giữ nguyên mở đủ cho cả 3 gói; Admin luôn bypass để test.
  - **Chặn Server-side chống bypass (`AI-review-FE/src/app/api/p1/[...path]/route.ts`):** Kiểm tra `planId` thật trên server trước khi forward `POST /products/{id}/videos` → trả `HTTP 402` (`UPGRADE_REQUIRED`) nếu vượt quyền; tự chuyển `tts_voice="auto"` của gói `Free` sang `vi-VN-HoaiMyNeural` (Edge 0đ) và khóa `720p` để tránh đốt credit ElevenLabs.
  - **Giao diện & 5 ngôn ngữ:** Tạo `UpgradeGateModal` (`upgrade-gate-modal.tsx`), gắn nhãn `Creator+` trên 12 mẫu trả phí trong `template-picker-modal.tsx`, nối kiểm tra tại Bước 5 Thủ công & Automation (`flow.tsx`, `creator.tsx`), cập nhật quyền lợi gói trong `catalog.ts` và dịch đủ 5 ngôn ngữ (`vi`, `en`, `zh`, `hi`, `es`) trong `i18n.ts`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd` (**0 errors**, 2 cảnh báo có sẵn ở `flow.tsx`), `corepack pnpm test` (**55 passed, 0 failed**, gồm test phân quyền Free/Creator/Pro/Admin trong `tests/billing.test.mjs`).

### 2026-12-06 (lần 13) — Tách trang `/billing` & `/billing/checkout` độc lập khỏi Creator, tối giản mua Token theo số lượng & đồng bộ đủ 5 ngôn ngữ
- **Tóm tắt:** Tinh gọn giao diện Billing/Pricing theo đúng góp ý:
  - **Tách hoàn toàn khỏi layout Creator ([shell.tsx](AI-review-FE/src/features/workspace/shell.tsx), `src/app/billing/page.tsx`, `src/app/billing/checkout/page.tsx`):** Route `/billing` và `/billing/checkout` chạy layout độc lập với thanh điều hướng tối giản (`reviewlab.` bên trái + số dư bên phải), link `.checkout-back` (`← Quay lại Studio` / `← Quay lại bảng giá`) đặt gọn trong vùng `<main>` thay vì trên thanh navigation; giữ redirect tương thích ngược từ `/creator/billing/*` sang `/billing/*`.
  - **Mua Token tối giản theo số lượng nhập trực tiếp ([catalog.ts](AI-review-FE/src/features/billing/catalog.ts), [billing-page.tsx](AI-review-FE/src/features/billing/billing-page.tsx), [pricing.tsx](AI-review-FE/src/features/marketing/pricing.tsx), [checkout/route.ts](AI-review-FE/src/app/api/billing/checkout/route.ts)):** Bỏ 3 thẻ gói token rườm rà; thay bằng 1 ô nhập trực tiếp số lượng token cần mua (`100`–`100.000`, tính giá tự động `50đ/token` & `$2/1.000 token`) + 4 chip chọn nhanh (`1.000`, `2.500`, `5.000`, `10.000`).
  - **Bỏ icon AI & tiêu đề dư thừa:** Gỡ `Sparkles`, `FlaskConical`, `Coins`, `ShieldCheck` và các dòng chú thích thừa trên Header (`header.tsx`), `/billing`, `/billing/checkout` và `/price`.
  - **Đồng bộ đủ 5 ngôn ngữ theo Settings ([i18n.ts](AI-review-FE/src/features/studio/i18n.ts)):** Bổ sung đầy đủ từ điển tiếng Trung (`zh`), tiếng Ấn (`hi`) và tiếng Tây Ban Nha (`es`) song song `vi`/`en` cho toàn bộ chuỗi Billing, Checkout, Pricing, Header (`Try Pro`) và Admin Orders.
- **Kết quả kiểm tra:** `next typegen` (pass), `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd` (**0 errors, 0 warnings**), `corepack pnpm test` (**54 passed, 0 failed**, gồm kiểm tra dịch `zh`/`hi`/`es` trong `tests/billing.test.mjs`).

### 2026-12-06 (lần 12) — Sửa lỗi UI Header/contrast Billing, thêm nút "Trải nghiệm Pro" & tách trang Thanh toán riêng (`/creator/billing/checkout`)
- **Tóm tắt:** Sửa triệt để các góp ý UX/UI từ ảnh chụp thực tế:
  - **Header topbar ([studio.css](AI-review-FE/src/app/studio.css), [header.tsx](AI-review-FE/src/features/workspace/header.tsx)):** Khóa `display: inline-flex; align-items: center; white-space: nowrap` cho `.studio-app .header-tokens` để `2.500 token +` không bao giờ rớt dấu `+` xuống hàng; thêm nút **Trải nghiệm Pro** (`.header-upgrade-pro`) ngay cạnh số dư token cho tài khoản đang ở gói `Free`.
  - **Sửa lỗi mờ/trắng chữ trên trang Billing ([billing.css](AI-review-FE/src/features/billing/billing.css)):** Chuyển toàn bộ từ biến `--muted` (trùng với màu nền sáng của shadcn/Tailwind) sang hệ biến `--s-*` của Studio (`--s-panel`, `--s-soft`, `--s-fg`, `--s-muted`, `--s-line`, `--s-accent`, `--s-positive`) giúp độ tương phản sắc nét cả Sáng lẫn Tối.
  - **Tách luồng 2 bước rõ ràng — Chọn gói/mua Token → Trang Thanh toán riêng:**
    - Tạo trang thanh toán độc lập **`/creator/billing/checkout`** ([checkout-page.tsx](AI-review-FE/src/features/billing/checkout-page.tsx), [page.tsx](AI-review-FE/src/app/creator/billing/checkout/page.tsx)): layout 2 cột gồm bước chọn cổng **PayOS VietQR (VND)** hoặc **Polar Quốc tế (USD)**, hiển thị QR/thẻ test + nút giả lập Sandbox và cột Tóm tắt đơn hàng (số dư trước/sau thanh toán).
    - Tinh gọn **`/creator/billing`** ([billing-page.tsx](AI-review-FE/src/features/billing/billing-page.tsx)) và **`/price`** ([pricing.tsx](AI-review-FE/src/features/marketing/pricing.tsx)): bỏ chọn cổng & bỏ chia tab ẩn; hiện liền mạch **Mục 1: Gói tháng** (thẻ Free có nút **Trải nghiệm Pro**) + **Mục 2: Mua thêm Token lẻ** (3 gói có sẵn + thanh **tự chọn số lượng Token** 500–50.000 bước 500, xác thực giá phía server tại [catalog.ts](AI-review-FE/src/features/billing/catalog.ts) & [checkout/route.ts](AI-review-FE/src/app/api/billing/checkout/route.ts)) + **Mục 3: Lịch sử giao dịch** (đơn `pending` bấm tiếp tục mở thẳng trang Checkout).
- **Kết quả kiểm tra:** `next typegen` (pass), `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd` (**0 errors, 0 warnings**), `corepack pnpm test` (**54 passed, 0 failed**, gồm test cho `calculateCustomTokenPricing`).

### 2026-12-06 (lần 11) — Tích hợp Thanh toán Sandbox (PayOS VietQR + Polar Global), Nâng gói & Mua thêm Credit
- **Tóm tắt:**
  - **Migration Supabase (`AI-review-BE/supabase/migrations/20261206161000_billing_orders_and_credits.sql`):** Định nghĩa schema chuẩn `billing_accounts` (`plan_credits` + `topup_credits`), `payment_orders` (`payos` / `polar`), `credit_ledger` (`UNIQUE(order_id)`), RLS cho chủ sở hữu và RPC `fulfill_payment_order` khóa `FOR UPDATE` chống cộng trùng.
  - **Catalog, Model & 2 Adapter Thanh toán (`AI-review-FE/src/features/billing/`):**
    - `catalog.ts` & `model.ts`: 3 gói tháng (`Free`, `Creator 299k/$12`, `Pro 799k/$32`) và 3 gói mua lẻ Credit dùng vĩnh viễn (`Starter 2.000`, `Growth 6.000`, `Studio 15.000`), logic `consumeFromBuckets` ưu tiên tiêu credit gói tháng trước.
    - `providers/payos.ts`: Chuẩn PayOS API v2 (tạo link thanh toán VietQR, ký/xác thực webhook HMAC-SHA256 `timingSafeEqual`, tra cứu trạng thái đơn) + fallback tự động về `sandbox_sim` khi chưa dán key.
    - `providers/polar.ts`: Chuẩn Polar Sandbox API v1 (`sandbox-api.polar.sh/v1/checkouts/`, xác thực Standard Webhooks `webhook-id`/`timestamp`/`signature` chống replay 5 phút) + fallback `sandbox_sim` khi chưa dán token.
    - `store.ts` & `auth.ts`: Lưu bền vững tại `AI-review-FE/.data/billing.json` với mutex chống race condition, hàm `fulfillOrderIdempotent` đảm bảo webhook lặp nhiều lần chỉ cộng đúng 1 lần, và tự đồng bộ `planId`/`tokens`/`studio_tx` lên Supabase `auth.users.app_metadata`.
  - **5 API Route Handlers (`AI-review-FE/src/app/api/billing/`):** `overview/route.ts` (hỗ trợ cả Creator & `?scope=admin`), `checkout/route.ts`, `orders/[id]/route.ts` (`verify`, `simulate_paid`, `simulate_fail`, `cancel`), `webhooks/payos/route.ts`, `webhooks/polar/route.ts`.
  - **Giao diện & Tích hợp Studio/Admin:**
    - Tạo trang `/creator/billing` (`billing-page.tsx`, `billing.css`): thẻ tổng quan số dư tách 2 ví, tab *Mua thêm Credit* / *Nâng gói tháng* / *Lịch sử giao dịch*, nút chuyển cổng **PayOS VietQR (VND)** ↔ **Polar Global (USD)**, hộp thoại thanh toán kèm QR VietQR / thẻ test Polar `4242...` và nút giả lập Sandbox 1-click.
    - Tạo trang `/admin/orders` (`admin-orders.tsx`): thống kê doanh thu VND & USD, tổng credit đã cấp, lọc theo cổng & trạng thái.
    - Nối link truy cập nhanh vào nút số dư token & menu Avatar ở `header.tsx`, cảnh báo thiếu credit ở `creator.tsx`, lắng nghe `BILLING_CHANGED_EVENT` ở `provider.tsx`, và nâng cấp trang `/price` (`pricing.tsx`) hiển thị cả gói tháng + 3 gói mua Credit.
- **File tạo/sửa:**
  - Tạo mới: `AI-review-BE/supabase/migrations/20261206161000_billing_orders_and_credits.sql`, `AI-review-FE/src/features/billing/{catalog.ts,model.ts,auth.ts,store.ts,client.ts,billing.css,billing-page.tsx,admin-orders.tsx}`, `AI-review-FE/src/features/billing/providers/{payos.ts,polar.ts}`, `AI-review-FE/src/app/api/billing/{overview/route.ts,checkout/route.ts,orders/[id]/route.ts,webhooks/payos/route.ts,webhooks/polar/route.ts}`, `AI-review-FE/src/app/creator/billing/page.tsx`, `AI-review-FE/src/app/admin/orders/page.tsx`, `AI-review-FE/tests/billing.test.mjs`.
  - Chỉnh sửa: `AI-review-FE/.env.example`, `AI-review-FE/src/features/workspace/header.tsx`, `AI-review-FE/src/features/studio/creator.tsx`, `AI-review-FE/src/features/studio/provider.tsx`, `AI-review-FE/src/features/marketing/pricing.tsx`, `memory.md`.
- **Kết quả kiểm tra:** `next typegen` (pass), `tsc.cmd --noEmit` (**0 errors**), `eslint.cmd` trên toàn bộ file tạo/sửa (**0 errors, 0 warnings**), `corepack pnpm test` (**54 passed, 0 failed**, gồm 6 test mới cho PayOS HMAC, Polar Standard Webhooks, tách ví credit và idempotency).
- **Việc còn mở:** Chờ người dùng test thực tế trên trình duyệt tại `/creator/billing` và `/admin/orders`; khi muốn chạy API Sandbox thật chỉ cần dán `PAYOS_*` hoặc `POLAR_*` vào `AI-review-FE/.env.local`.

### 2026-12-06 (lần 10) — Merge nhánh `feat/template-library-presets` vào `main` & đồng bộ đầy đủ 18 template (preview 6.5s, i18n, sửa lỗi regex highlight)
- **Tóm tắt:**
  - **Merge nhánh `origin/feat/template-library-presets` vào `main` (`21416ff`):** Gộp 5 template preset (`dem-nguoc`, `ban-tin`, `neon`, `pixel`, `chia-doi`) + engine `template_library.py` + `CLAUDE.md` vào `main`, xử lý sạch xung đột lịch sử ở `memory.md`.
  - **Render 5 cặp video/ảnh xem trước 6.5s (`AI-review-FE/public/media/template-previews/`):** Tạo đủ 5 cặp `.mp4` (6.5s, H.264 `+faststart`, 24fps, audio fade in/out) + poster `.jpg` cho `dem-nguoc`, `ban-tin`, `neon`, `pixel` (`720×406` ngang) và `chia-doi` (`406×720` dọc).
  - **Đồng bộ Frontend (`creator.tsx`, `model.ts`, `template-previews.ts`, `flow.tsx`, `tests/studio.test.mjs`):**
    - Mở giới hạn hiển thị ở thanh chat Trang chủ (`creator.tsx`) từ `videoTemplates.slice(0, 13)` lên `slice(0, 18)` để hiện đủ cả 5 mẫu mới.
    - Dịch đầy đủ tên tiếng Anh (`en`) và mô tả tiếng Anh (`descriptionEn`) cho 5 mẫu mới trong `model.ts`, đồng bộ hiển thị tên đa ngôn ngữ trong `TemplatePickerTray`, `TemplateSummaryCard` và `selectedTemplateName` ở `flow.tsx`.
    - Đăng ký đủ 5 mục vào `TEMPLATE_PREVIEW_CATALOG` (`template-previews.ts`) và cập nhật test kiểm tra 18 cặp preview trong `tests/studio.test.mjs`.
  - **Vá lỗi tách từ tiếng Việt trong `_pick_highlight` (`worker/render/template_library.py`):** Chỉnh regex `_NUMBER` bổ sung `(?!\w)` sau đơn vị chữ (`k/K/M/x/X/đ/USD/VND`) để tránh `"1 đường"` bị tô highlight nhầm thành `"1 đ"` (`đ|ường`), kèm unit test mới `test_highlight_number_does_not_split_vietnamese_words`.
- **File tạo/sửa:**
  - Tạo mới: 10 file preview (`dem-nguoc`, `ban-tin`, `neon`, `pixel`, `chia-doi` × `.mp4`/`.jpg`) trong `AI-review-FE/public/media/template-previews/`.
  - Chỉnh sửa: `AI-review-BE/services/worker/src/worker/render/template_library.py`, `AI-review-BE/services/worker/tests/test_template_library.py`, `AI-review-FE/src/features/studio/creator.tsx`, `AI-review-FE/src/features/studio/model.ts`, `AI-review-FE/src/features/studio/template-previews.ts`, `AI-review-FE/src/features/p1-local/flow.tsx`, `AI-review-FE/tests/studio.test.mjs`, `memory.md`.
- **Kết quả kiểm tra:**
  - Backend: `ruff format --check .` (218 files, pass), `ruff check .` (pass), `pyright` (0 errors, 0 warnings), `pytest tests/test_template_library.py` (**20 passed, 0 failed**).
  - Frontend: `tsc.cmd --noEmit` (0 errors), `eslint.cmd` với `NODE_OPTIONS=--max-old-space-size=6144` trên toàn bộ file sửa (0 errors, 2 pre-existing warnings ở `flow.tsx`), `corepack pnpm test` (**48 passed, 0 failed**).
- **Việc còn mở:** Chưa `git push origin main` (đang giữ sẵn 2 commit sạch trên `main` local chờ xác nhận đẩy lên GitHub).

### 2026-12-06 (nhánh `feature/landing-experience-pr`, đã merge vào `main` ở lần 18) — Thiết kế lại Landing/About, 13 ngôn ngữ public & Template Gallery handoff
- Thiết lập nền tảng thiết kế editorial sáng/tối đạt chuẩn tương phản AA (`design-foundation.css`, `public-layout.tsx`, `reveal.tsx`, tài liệu `docs/landing-redesign/`), bổ sung video showcase (`reviewlab-showcase.mp4/.jpg`), đồng bộ tông màu cho `/about` và khung CTA cuối trang.
- Bổ sung bộ chọn 13 ngôn ngữ cho các trang public (`landing-language.tsx`, `landing-translations.json`, `landing-chrome.tsx`) đồng bộ với 5 ngôn ngữ Studio, cùng `TemplateGallery` tái sử dụng `TEMPLATE_PREVIEW_CATALOG` và truyền `?template=...` qua `/login?next=...` về `CreatorStudio` (`form.tsx`, `entry.tsx`, `creator.tsx`).

### 2026-12-06 (lần 9) — Sửa lỗi M2 schema `output_language` + đồng bộ ngôn ngữ cho `design-suggest` & font chữ Hán/Hindi cho Pillow canvas
- **Nguyên nhân phát hiện khi đọc log & kiểm tra job render thật (`222a2756`, ngôn ngữ `zh`):**
  1. `worker/m2/generate.py` gắn `script["output_language"] = norm_lang` trực tiếp vào dict `script` trước khi chạy `schema_errors(SCRIPT_SCHEMA, script)` (`additionalProperties: false`).
  2. `design-suggest` (`worker/render/design.py`) vẫn prompt cứng tiếng Việt nên dù lời đọc & phụ đề là tiếng Trung (`zh`), tiêu đề thẻ/badge/highlights trên màn hình vẫn sinh ra tiếng Việt (`Một kênh cho đội và AI`).
  3. `worker/render/canvas.py` chỉ nạp font Latin (`segoeui`/`arial`/`tahoma`) nên khi vẽ tiêu đề tiếng Trung (`zh`) hoặc Hindi (`hi`) lên PNG sẽ thiếu glyph, và `_wrap_text()` chỉ tách theo khoảng trắng.
- **Cách sửa:**
  - Gỡ `output_language` khỏi `script` (`content`) trong [generate.py](AI-review-BE/services/worker/src/worker/m2/generate.py) (khóa `estimate = max(0.5, ...)`); ghi vào `stages["final"]["output_language"]` và `script_revisions.report["output_language"]` ([generator.py](AI-review-BE/services/worker/src/worker/api/generator.py), [routes.py](AI-review-BE/services/worker/src/worker/api/routes.py)) và đọc lại qua `resolve_video_language()` ([language_utils.py](AI-review-BE/services/worker/src/worker/language_utils.py), [video.py](AI-review-BE/services/worker/src/worker/runner/video.py)).
  - Thêm `language` vào `DesignSuggestRequest` ([schemas.py](AI-review-BE/services/worker/src/worker/api/schemas.py)), tự suy từ `script_row["report"]` trong [routes.py](AI-review-BE/services/worker/src/worker/api/routes.py), truyền từ FE [flow.tsx](AI-review-FE/src/features/p1-local/flow.tsx) và cập nhật prompt đa ngôn ngữ trong [design.py](AI-review-BE/services/worker/src/worker/render/design.py).
  - Cập nhật [canvas.py](AI-review-BE/services/worker/src/worker/render/canvas.py) + [ffmpeg.py](AI-review-BE/services/worker/src/worker/render/ffmpeg.py): tự nạp font Microsoft YaHei (`msyhbd.ttc`/`msyh.ttc`) cho `zh` và Nirmala UI (`Nirmala.ttc`) cho `hi`, bổ sung xuống dòng theo ký tự CJK trong `_wrap_text()` và đa ngôn ngữ hóa các nhãn fallback (`ĐIỂM NỔI BẬT`, `Khám phá`, `GÓI BẮT ĐẦU`, `NÂNG CẤP PRO`, `SỐ LIỆU THẬT`).
- **Kết quả kiểm tra:** BE `ruff format --check .`, `ruff check .`, `pyright` (0 lỗi), `pytest` (**186 passed, 0 failed**); FE `tsc --noEmit` (0 lỗi). **Lưu ý:** Cần khởi động lại cửa sổ **Job Runner (`worker.runner`)** để nạp code render mới vì Job Runner không chạy `--reload`.

### 2026-12-06 (lần 8) — Đồng bộ chuyển đổi 5 ngôn ngữ cho toàn bộ `#main-content` (cả Automation lẫn 6 bước Thủ công)
- **Tóm tắt:**
  - **Mở rộng từ điển 5 ngôn ngữ (`AI-review-FE/src/features/studio/i18n.ts`):** Bổ sung đầy đủ bản dịch tiếng Trung (`zh`), tiếng Ấn (`hi`) và tiếng Tây Ban Nha (`es`) song song `vi`/`en` cho toàn bộ chuỗi UI của không gian Automation, 6 bước Thủ công (`Sản phẩm` → `Thu thập` → `Thông tin` → `Kịch bản` → `Giao diện` → `Tải video`), thẻ chọn mẫu và toàn bộ preset (`transitionPresets`, `captionStylePresets`, `sfxPresets`, `bgmPresets`, `sceneLayoutOptions`).
  - **Nội địa hóa `#main-content` trong [flow.tsx](AI-review-FE/src/features/p1-local/flow.tsx):**
    - **Chế độ Automation:** Dịch nhãn trạng thái theo pha (`AUTO_PHASE_META`), nút `Tải`/`Chỉnh`/`Dừng`/`Tiếp tục`/`Thử lại`/`Thủ công`, banner tạm dừng/lỗi, định dạng số token theo locale (`number(...)`) và các chip thông số.
    - **Chế độ Thủ công 6 bước:** Dịch nút `Tải lại trạng thái`, thanh bước 1–6, banner lỗi, toàn bộ Bước 1 (Cấu hình thu thập & Research 2 lần), Bước 2 (Mở Chrome thật/ghi thao tác & màn chờ cào dữ liệu), Bước 3 (Kiểm tra PKB & Research bổ sung), Bước 4 (Duyệt & sửa kịch bản), Bước 5 (Chọn mẫu giao diện, bảng màu, toàn bộ dropdown cấu hình cho cả template chuẩn lẫn các template chuyên biệt, khung xem trước, chỉnh chi tiết từng cảnh, màn chờ dựng MP4) và Bước 6 (Hoàn tất/QA/tải MP4).
- **File chỉnh sửa:** `AI-review-FE/src/features/studio/i18n.ts`, `AI-review-FE/src/features/p1-local/flow.tsx`, `AI-review-FE/tests/feedback.test.mjs`, `memory.md`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (0 errors), `eslint` trên `i18n.ts` & `flow.tsx` (0 errors), `corepack pnpm test` (**48 passed, 0 failed**).

### 2026-12-06 (lần 7) — Hiện luôn dropdown Ngôn ngữ kịch bản trên thanh chat, gắn theo ngôn ngữ Settings (+ English) & đồng bộ đầu ra kịch bản/video TTS 5 ngôn ngữ
- **Tóm tắt:**
  - **FE thanh chat Trang chủ & Automation (`src/features/studio/i18n.ts`, `creator.tsx`, `src/features/p1-local/flow.tsx`, `stomp-config.ts`, `swiss-config.ts`):**
    - Hiển thị cố định mục chọn **Ngôn ngữ** trên thanh chat (cả `CreatorStudio` lẫn `LocalP1Flow`) cho **toàn bộ 13 template** (bỏ giới hạn ẩn theo `supportsLanguage`).
    - Danh sách tùy chọn tự động gắn theo ngôn ngữ đang chọn ở Settings (`getScriptLanguageOptions(uiLanguage)`): luôn có sẵn **English (`en`)** mặc định cộng thêm ngôn ngữ đang chọn ở Settings (`vi` → `[Tiếng Việt, English]`, `zh` → `[中文, English]`, `hi` → `[हिन्दी, English]`, `es` → `[Español, English]`, `en` → `[English]`). Khi đổi ngôn ngữ ở Settings, lựa chọn tự đồng bộ qua `resolveEffectiveScriptLanguage` (không cần `setState` trong `useEffect`).
    - Truyền `language` thống nhất từ thanh chat sang tất cả endpoint sinh kịch bản (M2 `/scripts/generate` kèm `scriptLanguagePromptDirective` thay thế đoạn nhắc cứng tiếng Việt, cùng 9 endpoint `*-script` chuyên biệt) và truyền vào `options.language` khi tạo video job để đầu ra video khớp đúng ngôn ngữ đã chọn.
  - **BE đa ngôn ngữ cho kịch bản & TTS video (`AI-review-BE/services/worker`):**
    - Tạo module dùng chung `worker/language_utils.py` (`ScriptLanguage = Literal["vi", "en", "zh", "hi", "es"]`, ánh xạ giọng Edge TTS `vi-VN-HoaiMyNeural` / `en-US-JennyNeural` / `zh-CN-XiaoxiaoNeural` / `hi-IN-SwaraNeural` / `es-ES-ElviraNeural`, `gtts_lang_for_language` (`zh` → `zh-CN`), `elevenlabs_language_code`, `script_language_prompt_rule`, và `resolve_video_language`).
    - Mở rộng M2 (`m2/prompt.py`, `m2/repair.py`, `m2/generate.py`, `api/generator.py`) hỗ trợ đủ 5 ngôn ngữ mà **không phá vỡ** frozen contract schema P1-AC-03 (`"language": "vi"` giữ nguyên cho validator, lưu `"output_language": norm_lang` hậu kiểm và bỏ kiểm tra âm tiết tiếng Việt khi `norm_lang != "vi"`).
    - Mở rộng schemas (`api/schemas.py`), routes (`api/routes.py`) và cả **9 script generator chuyên biệt** (`modular`, `kinetic`, `composer`, `stomp`, `swiss`, `explainer`, `brand_ribbon`, `light_grunge`, `music_mv`) sang đủ 5 ngôn ngữ.
    - Cập nhật `runner/video.py` (`VideoJobRunner`) và `render/tts.py` (`GoogleTranslateTts`, `alignment_to_words`, `_norm_tokens`) tự suy ra ngôn ngữ video từ `options.language` / specialized script / `script.output_language` để truyền đúng `elevenlabs_language_code` (`vi`/`en`/`zh`/`hi`/`es`), tách từ & căn nhịp timestamp ElevenLabs chuẩn cho cả chữ Hán (CJK không khoảng trắng) và Devanagari (Hindi), đồng thời chọn đúng giọng `EdgeTts` và mã `gTTS`.
- **File tạo/sửa:**
  - Tạo mới: `AI-review-BE/services/worker/src/worker/language_utils.py`, `AI-review-BE/services/worker/tests/test_language_utils.py`.
  - Chỉnh sửa BE: `m2/prompt.py`, `m2/repair.py`, `m2/generate.py`, `api/generator.py`, `api/schemas.py`, `api/routes.py`, `runner/video.py`, `render/tts.py`, `render/modular_script_gen.py`, `render/kinetic_script_gen.py`, `render/composer_script_gen.py`, `render/stomp_script_gen.py`, `render/swiss_script_gen.py`, `render/explainer_script_gen.py`, `render/brand_ribbon_script_gen.py`, `render/light_grunge_script_gen.py`, `render/music_mv_script_gen.py`.
  - Chỉnh sửa FE: `AI-review-FE/src/features/studio/i18n.ts`, `AI-review-FE/src/features/studio/creator.tsx`, `AI-review-FE/src/features/p1-local/stomp-config.ts`, `AI-review-FE/src/features/p1-local/swiss-config.ts`, `AI-review-FE/src/features/p1-local/flow.tsx`, `AI-review-FE/tests/feedback.test.mjs`, `memory.md`.
- **Kết quả kiểm tra:**
  - BE: `ruff format --check .` (pass), `ruff check .` (pass), `pyright` (0 errors, 0 warnings), `pytest tests/test_language_utils.py tests/m2/ tests/api/test_routes.py tests/produce/test_tts.py` (**passed 100%**).
  - FE: `tsc --noEmit` (0 errors), `eslint` trên các file sửa (0 errors), `corepack pnpm test` (**47 passed, 0 failed**).

### 2026-12-06 (lần 6) — Chuyển nút Feedback lên góc trên phải `#main-content`, đưa chỉnh Ngôn ngữ/Sáng-Tối xuống dưới Avatar & áp dụng đủ 5 ngôn ngữ cho cả thanh chat
- **Tóm tắt:**
  - **Mở rộng 5 ngôn ngữ giao diện & áp dụng đầy đủ cho thanh chat (`src/features/studio/i18n.ts`, `preferences.tsx`, `landing-chrome.tsx`, `creator.tsx`, `src/features/p1-local/flow.tsx`):** Bổ sung **Tiếng Trung (`zh` · 中文)**, **Tiếng Ấn (`hi` · हिन्दी)** và **Tiếng Tây Ban Nha (`es` · Español)** bên cạnh `vi` và `en`; dịch toàn bộ nhãn, placeholder, danh sách giọng đọc, chế độ âm thanh, tùy chọn thời lượng và nút hành động trên cả thanh chat Trang chủ lẫn thanh chat Automation.
  - **Đưa chỉnh Ngôn ngữ & Sáng/Tối xuống menu ngay dưới Avatar (`src/features/workspace/header.tsx`, `src/app/studio.css`):** Bỏ nút `VI · Sáng` rời trên topbar; nhấn vào Avatar mở popover gọn ngay bên dưới gồm thông tin gói/token, 5 nút chọn ngôn ngữ, nút Sáng/Tối, kiểu xem video và Đăng xuất.
  - **Đặt nút `Feedback` ở góc trên bên phải bên trong `#main-content` (`src/features/workspace/shell.tsx`, `src/features/feedback/feedback.css`, `src/app/studio.css`):** Bổ sung `position: relative` cho `.studio-main` và neo `.main-feedback-fab` tại `top: 14px; right: 20px` ngay phía trên bên phải vùng `#main-content`.
- **File tạo/sửa:**
  - Tạo mới: `AI-review-FE/src/features/studio/i18n.ts`.
  - Chỉnh sửa: `AI-review-FE/src/features/studio/preferences.tsx`, `AI-review-FE/src/features/studio/creator.tsx`, `AI-review-FE/src/features/p1-local/flow.tsx`, `AI-review-FE/src/features/marketing/landing-chrome.tsx`, `AI-review-FE/src/features/workspace/header.tsx`, `AI-review-FE/src/features/workspace/shell.tsx`, `AI-review-FE/src/app/studio.css`, `AI-review-FE/src/features/feedback/feedback.css`, `AI-review-FE/tests/feedback.test.mjs`, `memory.md`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (0 errors), `eslint.cmd` trên các file sửa (0 errors, 0 warnings), `corepack pnpm test` (**46 passed, 0 failed**).

### 2026-12-06 (lần 5) — Tính năng Feedback của người dùng & Hộp thư Phản hồi trong trang Admin (`/admin/feedback`)
- **Tóm tắt:** Xây dựng trọn luồng gửi và quản lý phản hồi hệ thống giữa người dùng và Admin:
  - **API & lưu trữ (`AI-review-FE/src/app/api/feedback/route.ts`, `src/features/feedback/model.ts`, `client.ts`):** Tạo endpoint `GET`/`POST`/`PATCH`/`DELETE /api/feedback` xác thực qua Supabase JWT (kiểm tra `role === "admin"` cho thao tác đọc/cập nhật/xóa), lưu bền vững tại `AI-review-FE/.data/feedbacks.json` (đã thêm vào `.gitignore`) kèm cơ chế fallback `localStorage` (`reviewlab.feedback.v1`) cho chế độ demo/offline.
  - **Nút `Feedback` & hộp thoại gửi phản hồi (`src/features/feedback/feedback-modal.tsx`, `src/features/workspace/header.tsx`):** Thêm nút **Feedback** trên thanh topbar Creator; nhấn vào mở modal cho chọn loại phản hồi (*Báo lỗi*, *Đề xuất tính năng*, *Giao diện / UX*, *Góp ý khác*), đánh giá 1–5 sao tùy chọn và nhập nội dung góp ý (tự kèm tên, email, gói đăng ký và đường dẫn trang đang mở).
  - **Trang quản lý phản hồi của Admin (`src/app/admin/feedback/page.tsx`, `src/features/feedback/admin-feedback.tsx`):** Thêm mục **Phản hồi** kèm badge số lượng chưa đọc vào sidebar Admin; hỗ trợ thống kê (*Tổng*, *Mới*, *Đã đọc*, *Đã xử lý*), tìm kiếm, lọc theo loại/trạng thái, ghi chú nội bộ Admin, đánh dấu đã đọc/đã xử lý và xóa phản hồi.
- **File tạo/sửa:**
  - Tạo mới: `AI-review-FE/src/features/feedback/model.ts`, `AI-review-FE/src/features/feedback/client.ts`, `AI-review-FE/src/features/feedback/feedback.css`, `AI-review-FE/src/features/feedback/feedback-modal.tsx`, `AI-review-FE/src/features/feedback/admin-feedback.tsx`, `AI-review-FE/src/app/api/feedback/route.ts`, `AI-review-FE/src/app/admin/feedback/page.tsx`, `AI-review-FE/tests/feedback.test.mjs`.
  - Chỉnh sửa: `AI-review-FE/src/features/workspace/header.tsx`, `.gitignore`, `memory.md`.
- **Kết quả kiểm tra:** `next typegen` (pass), `tsc.cmd --noEmit` (0 errors), `eslint.cmd` trên toàn bộ file tạo/sửa (0 errors, 0 warnings), `corepack pnpm test` (**45 passed, 0 failed**).

### 2026-12-06 (lần 4) — Hiển thị tên gói ngắn gọn dưới Avatar & đưa logo `reviewlab.` về Landing Page
- **Tóm tắt:** Cập nhật `AI-review-FE/src/features/workspace/header.tsx` và `AI-review-FE/src/app/studio.css`: hiển thị ngắn gọn tên gói hiện tại (`plan.name`, ví dụ `Pro` / `Creator` / `Free`, hoặc `Admin` ở trang quản trị) ngay dưới tên người dùng bên cạnh avatar, và đổi link logo `reviewlab.` ở sidebar sang `/` (Landing Page).
- **File chỉnh sửa:** `AI-review-FE/src/features/workspace/header.tsx`, `AI-review-FE/src/app/studio.css`, `memory.md`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (0 errors), `eslint.cmd src/features/workspace/header.tsx` (pass), `corepack pnpm test` (43 passed, 0 failed).

### 2026-12-06 (lần 3) — Tinh gọn bảng chọn Template: hiện lưới thẻ bo tròn ngay phía trên thanh chat & bỏ chấm màu
- **Tóm tắt:** Chỉnh lại theo góp ý giao diện tối giản:
  - **Bỏ chấm màu** trên nút `Template` ở thanh composer (`TemplatePickerTrigger` chỉ còn tên mẫu + mũi tên `⌄` xoay khi mở, đồng bộ với các dropdown cạnh bên).
  - **Đổi từ modal/form riêng sang khay lưới tối giản `TemplatePickerTray` hiện trực tiếp ngay phía trên thanh chat** (`.chat-dock` ở `creator.tsx` & Automation `flow.tsx`, và mở inline ngay tại Bước 5 Studio `flow.tsx`).
  - **Thiết kế thẻ gọn sạch:** Lưới 4 cột (3/2 cột trên màn nhỏ), thẻ bo tròn `18px` hiển thị ảnh poster + lớp gradient đáy + duy nhất tên mẫu; **di chuột vào thẻ** tự phát đoạn video cắt ngắn 6.5s ngay trong thẻ (có nút bật/tắt tiếng nhỏ ở góc trên phải), **nhấn vào thẻ** để chọn và tự đóng, hỗ trợ bấm `Esc` hoặc click ra ngoài để đóng.
- **File chỉnh sửa:** `AI-review-FE/src/features/studio/template-picker-modal.tsx`, `AI-review-FE/src/features/studio/template-picker-modal.css`, `AI-review-FE/src/features/studio/creator.tsx`, `AI-review-FE/src/features/p1-local/flow.tsx`, `memory.md`.
- **Kết quả kiểm tra:** `tsc.cmd --noEmit` (0 errors), `corepack pnpm test` (**43 passed, 0 failed**), `eslint.cmd` trên các file mới/sửa (pass, 0 lỗi).

### 2026-12-06 (lần 2) — Thiết kế lại giao diện chọn Template: Bảng chọn kèm video xem trước 5–8 giây cho đủ 13 mẫu
- **Tóm tắt:** Thay thế dropdown `<select>` và danh sách thẻ chỉ có chữ bằng bảng chọn trực quan (`TemplatePickerModal`) có xem trước đoạn cắt ngắn **6.5 giây** (kèm poster `.jpg`) cho toàn bộ **13 template** của CodeCast AI:
  - **Tài nguyên xem trước (`AI-review-FE/public/media/template-previews/`):** Tạo đủ 13 cặp `<id>.mp4` (6.5s, H.264 `+faststart`, có audio fade in/out, tổng dung lượng 3.48 MB) + `<id>.jpg` (tự chọn khung hình giàu nội dung nhất): 10 mẫu cắt trực tiếp từ video đã render trong `data/videos/`, 3 mẫu còn lại (`offset-shadow-lite`, `social-media`, `kinetic-promo`) render trực tiếp bằng `worker.render.ffmpeg.render_video`.
  - **Component bảng chọn & xem trước (`template-previews.ts`, `template-picker-modal.tsx`, `template-picker-modal.css`):** Dùng `<dialog>` chuẩn (`showModal()`, `closedby="any"` + fallback click ngoài cho Safari, `overscroll-behavior: contain`, top-layer `@starting-style` + `allow-discrete`, tôn trọng `prefers-reduced-motion`), bố cục 2 cột: bên trái lọc theo 4 nhóm (*Tất cả*, *Nhịp nhanh & Motion*, *Demo & Thao tác UI*, *Thẻ & Mạng xã hội*) + lưới thẻ poster có nhãn tỷ lệ/thời lượng/bảng màu; bên phải khung **Spotlight Preview** phát vòng lặp clip 6.5s kèm nút Phát/Tạm dừng, Bật/Tắt tiếng, thanh tiến trình và thông số chi tiết.
  - **Tích hợp đủ 3 điểm chọn template:** Nút mở bảng chọn (`TemplatePickerTrigger`) trên thanh composer Trang chủ (`creator.tsx`) và Automation (`flow.tsx`), cùng thẻ tóm tắt có thumbnail xem trước (`TemplateSummaryCard`) thay thế tường chữ 13 nút ở Bước 5 Studio thủ công (`flow.tsx`).
- **File tạo/sửa:**
  - Tạo mới: `AI-review-FE/src/features/studio/template-previews.ts`, `AI-review-FE/src/features/studio/template-picker-modal.tsx`, `AI-review-FE/src/features/studio/template-picker-modal.css`, và 26 file preview (`13 .mp4 + 13 .jpg`) trong `AI-review-FE/public/media/template-previews/`.
  - Chỉnh sửa: `AI-review-FE/src/features/studio/creator.tsx`, `AI-review-FE/src/features/p1-local/flow.tsx`, `AI-review-FE/tests/studio.test.mjs`, `memory.md`.
- **Kết quả kiểm tra:** `next typegen` (pass), `tsc.cmd --noEmit` (0 errors), `eslint.cmd` trên các file mới/sửa (`template-previews.ts`, `template-picker-modal.tsx`, `creator.tsx`, `studio.test.mjs`: 0 errors, 0 warnings), `corepack pnpm test` (**43 passed, 0 failed**, gồm test kiểm tra đủ 13 file `.mp4` + `.jpg` và độ dài 5–8s).

### 2026-12-06 — Tạo tài liệu hướng dẫn giao việc nâng cấp template video (`HUONG-DAN-SUA-TEMPLATE-VIDEO.md`)
- **Tóm tắt:** Rà soát bản nháp `c:\Users\admin\Downloads\cách sửa video.txt` và biên soạn lại thành tài liệu hướng dẫn chuẩn hóa cho thành viên nhóm CodeCast AI thực hiện nâng cấp các template video (ghép clip thao tác quay màn hình từ khâu cào dữ liệu/AI UI Tour theo hai phong cách Cắt lát và Walkthrough, tham chiếu mẫu chuẩn `stomp-typo`, kèm 4 bước làm việc với AI, prompt mẫu, 7 tiêu chí duyệt preview, quy tắc kỹ thuật bắt buộc và checklist nghiệm thu).
- **File tạo/sửa:**
  - Tạo mới: `docs/HUONG-DAN-SUA-TEMPLATE-VIDEO.md`
  - Chỉnh sửa: `memory.md`
- **Kết quả kiểm tra:** Đối chiếu đúng tên file, module và quy ước hiện có trong `worker/render/`, `worker/auth/slicer.py`, `worker/runner/steps.py`, `worker/runner/video.py` và `AI-review-FE/src/features/p1-local/`.
- **Việc còn mở:** Thành viên nhóm áp dụng hướng dẫn để nâng cấp lần lượt các template còn lại (`kinetic-promo`, `modular-saas`, `brand-ribbon`, `light-grunge`, `explainer-host`, `modular-composer`, `swiss-lab`, `music-mv`).

### 2026-12-05 (lần 9) — Vá lỗi `Popen.communicate()` trên Python 3.12.16 (Ubuntu CI)
- **Tóm tắt:** Khi kiểm tra log GitHub Actions Ubuntu (Python 3.12.16), việc gọi `proc.stdin.close()` rồi gọi tiếp `proc.communicate()` phát sinh `ValueError: flush of closed file` trong `slicer.py`. Đã đổi sang đọc `proc.stderr.read()` + đóng `proc.stderr` + `proc.wait()` (đồng bộ với `scene_renderer.py`) tại cả `worker/auth/slicer.py` và `tests/test_stomp_product_demo.py`.
- **File chỉnh sửa:** `AI-review-BE/services/worker/src/worker/auth/slicer.py`, `AI-review-BE/services/worker/tests/test_stomp_product_demo.py`, `memory.md`.
- **Kết quả test/lint:** `.venv\Scripts\ruff.exe format --check .` (214 files, pass), `.venv\Scripts\ruff.exe check .` (pass), `.venv\Scripts\pyright.exe` (0 errors), `.venv\Scripts\pytest.exe tests/test_auth_slicer.py tests/test_stomp_product_demo.py` (**8 passed in 11.80s**).

### 2026-12-05 (lần 8) — Tích hợp tùy chọn cắt lát thao tác sản phẩm (`video_stomp`) cho template `stomp-typo`
- **Tóm tắt:** Giữ nguyên 100% hành vi mặc định của `stomp-typo` khi tắt tùy chọn (`include_product_demo=False`), đồng thời bổ sung nút **"+ Có thao tác sản phẩm"** để xen kẽ các cảnh cắt thao tác thực tế vào giữa các beat chữ Stomp trên cả `16:9` và `9:16`:
  - **Lõi compositing khung video (`worker/render/scene_renderer.py`, `worker/runner/video.py`):** Bổ sung `bg_video_rect` & `bg_video_start_s` (tương thích ngược hoàn toàn với cache hiện có) trên `SceneJob` + `_build_scene_ffmpeg_cmd` để lồng clip `.mp4`/`.webm` vào đúng khung cửa sổ cutout trong 1 pass FFmpeg; `runner/video.py` truyền thêm `crawl_assets` vào `options` để `stomp_typo.py` đọc đầy đủ metadata `is_sliced_clip`, `label`, `scene_role`, `duration_s`.
  - **Cảnh `video_stomp` & thuật toán xen kẽ (`worker/render/stomp_variation.py`, `assets/stomp_stage.html`, `worker/render/stomp_typo.py`):** Thêm `video_stomp` với khung cutout alpha 4 mảng màu phẳng Stomp (`1632×918` cho `16:9`, `1008×576` cho `9:16` — tọa độ chẵn cả ở `1080p` & `720p`), cửa chớp mở nhịp và thanh tiến trình; `_collect_video_demo_clips` ưu tiên `crawl:screen-recording:clip-*` (fallback tự chia 2–4 lát từ `guided`); `_inject_product_demo_scenes` thay thế beat ảnh tĩnh trước rồi xen kẽ clip đều giữa các beat chữ (giữ 2 beat chữ mở đầu và `black_flash_lockup` ở cuối, khóa độ dài theo nhịp BPM + thêm SFX `whoosh`/`bass_hit`/`perc_accent`).
  - **Giao diện Frontend (`AI-review-FE/src/features/p1-local/stomp-config.ts`, `flow.tsx`):** Thêm state `stompIncludeProductDemo` (mặc định `false`), nút bật/tắt **"+ Có thao tác sản phẩm"** ngay trong Mục 3 của `stomp-typo` (hiển thị rõ số cảnh cắt sẽ chèn) và gửi `include_product_demo` cho cả chế độ Thủ công lẫn Automation.
- **File tạo/sửa:**
  - Tạo mới: `AI-review-BE/services/worker/tests/test_stomp_product_demo.py`.
  - Chỉnh sửa: `AI-review-BE/services/worker/src/worker/render/scene_renderer.py`, `AI-review-BE/services/worker/src/worker/runner/video.py`, `AI-review-BE/services/worker/src/worker/render/stomp_variation.py`, `AI-review-BE/services/worker/src/worker/render/assets/stomp_stage.html`, `AI-review-BE/services/worker/src/worker/render/stomp_typo.py`, `AI-review-FE/src/features/p1-local/stomp-config.ts`, `AI-review-FE/src/features/p1-local/flow.tsx`, `memory.md`.
- **Kết quả test/lint (đã chạy full CI local trước khi push):**
  - Backend (`AI-review-BE/services/worker`): `.venv\Scripts\ruff.exe format --check .` (214 files, pass), `.venv\Scripts\ruff.exe check .` (pass), `.venv\Scripts\pyright.exe` (0 errors, 0 warnings, 0 informations), `.venv\Scripts\pytest.exe -q` (**1542 passed, 10 skipped, 0 failed**, gồm `tests/test_stomp_product_demo.py` test FFmpeg compositing alpha thật cho cả `16:9` `1280×720` và `9:16` `720×1280`).
  - Frontend (`AI-review-FE`): `corepack pnpm lint` (0 errors, 2 pre-existing `exhaustive-deps` warnings), `next typegen` (pass), `.\node_modules\.bin\tsc.cmd --noEmit` (pass, 0 lỗi), `corepack pnpm test` (**42 passed, 0 failed**).
- **Việc còn mở:** Chạy thử render `stomp-typo` thực tế với nút **"+ Có thao tác sản phẩm"** bật/tắt trên trình duyệt; mở rộng sang `modular-saas` nếu cần sau.

### 2026-12-05 (lần 7) — Nâng cấp Smart-Zoom-Smart (zoom vào → nhả toàn cảnh) & bấm Gửi prompt xem kết quả AI
- **Tóm tắt:** Theo góp ý trải nghiệm thực tế, bổ sung cơ chế nhìn rõ thay đổi màn hình sau mỗi thao tác:
  - **Smart-Zoom-Smart (`worker/auth/slicer.py`):** Bổ sung `return_to_wide: bool = True` trên `ZoomDecision` cho các cảnh zoom (`right_panel`, `left_sidebar`, `prompt_input`, `top_nav`, nút nhỏ) và hàm `compute_zoom_level(u, decision)` chạy theo 4 pha: vào rộng (`1.02–1.04x`) → phóng cận (`0–22%`) → giữ cận (`22–54%`) → nhả về toàn cảnh `1.0x` (`54–76%`) → giữ toàn cảnh thấy màn hình thay đổi (`76–100%`, ảnh `.png` lưu ở `90%`). `plan_scene_segments` tự gộp bước `type` + `prompt_submit` kề sau thành 1 cảnh `prompt_input` thống nhất với `post_pad_s=0.85` (trần `6.5s`) để giữ trọn phản hồi AI.
  - **Cho phép bấm Gửi / Run xem kết quả sau bước gõ prompt (`worker/auth/playbooks.py`, `worker/auth/tour.py`):** Cập nhật `ai-workspace` strategy + few-shot để Gemini click nút `Send`/`Run`/`Gửi` (hoặc `Enter`) với `ms=2000` ngay sau bước `type`; `build_fallback_tour` tự tìm nút `is_prompt_submit_control` (hoặc fallback `Enter`); `_sanitize_plan` và `run_ai_tour` chỉ mở khóa nút `Send`/`Submit`/`Enter`/`Control+Enter` khi `prev_was_type` đúng và giữ nguyên bộ lọc chặn `send payment/email/invite`, `submit order/form`; chỉnh nhịp chờ sau click `left_sidebar`/đổi trang (`750–1150ms`) và `right_panel` (`450–650ms`) để kịp hiện nội dung mới trước khi zoom-out.
  - **Giao diện Bước 2 (`AI-review-FE/src/features/p1-local/flow.tsx`):** Cập nhật mô tả checkbox thành `Smart-Zoom-Smart vùng nhỏ (zoom cận nút/menu/chat → nhả toàn cảnh xem kết quả; giữ nguyên toàn cảnh cho overview/scroll)`.
- **File chỉnh sửa:**
  - Backend: `AI-review-BE/services/worker/src/worker/auth/slicer.py`, `AI-review-BE/services/worker/src/worker/auth/playbooks.py`, `AI-review-BE/services/worker/src/worker/auth/tour.py`, `AI-review-BE/services/worker/tests/test_auth_slicer.py`, `AI-review-BE/services/worker/tests/test_auth_tour.py`.
  - Frontend & Docs: `AI-review-FE/src/features/p1-local/flow.tsx`, `memory.md`.
- **Kết quả test/lint:**
  - Backend (`AI-review-BE/services/worker`): `.venv\Scripts\ruff.exe format --check .` (213 files, pass), `.venv\Scripts\ruff.exe check .` (pass), `.venv\Scripts\pyright.exe` (0 errors, 0 warnings, 0 informations), `.venv\Scripts\pytest.exe tests/test_auth_slicer.py tests/test_auth_tour.py tests/api/test_routes.py tests/m2/test_assets_match.py` (**61 passed** in 7.64s, gồm test quỹ đạo `compute_zoom_level`, gộp `type + prompt_submit` và luật chỉ cho `Send`/`Enter` ngay sau `type`).
  - Frontend (`AI-review-FE`): `.\node_modules\.bin\tsc.cmd --noEmit` (pass, 0 lỗi), `.\node_modules\.bin\eslint.cmd "src/features/p1-local/flow.tsx"` (0 errors, 2 pre-existing `exhaustive-deps` warnings), `corepack pnpm test` (**42 passed, 0 failed**).
- **Việc còn mở:** Pha 2 — nối danh sách `crawl:screen-recording:clip-*` & `crawl:screenshot:clip-*` (kèm `return_to_wide`, `scene_role`, `paired_clip_id`) vào các template render video (`modular-saas`, `stomp-typo`).

### 2026-12-05 (lần 6) — Tăng tốc thao tác live AI Tour, hậu kỳ tách clip song song & thêm tùy chọn tua nhẹ `playback_speed`
- **Tóm tắt:** Khắc phục tình trạng thao tác quay chậm/khựng giữa các bước và bổ sung tùy chọn tua nhẹ clip tách (Mục 1 + 2 + 3 + 4):
  - **Loại bỏ nghẽn lúc đang quay (`worker/auth/tour.py`):** `CdpScreencastRecorder` đẩy decode base64 & ghi JPEG ra đĩa sang worker thread riêng (`ThreadPoolExecutor`) và cung cấp `latest_frame_jpeg()`. `run_ai_tour` nhận `frame_snapshot_fn`, ưu tiên chuyển frame screencast gần nhất thành `.png` bất đồng bộ thay vì gọi `page.screenshot()` giữa chừng, và chỉ gọi `extract_visible_text` / `_inject_page_helpers` khi chuyển URL mới.
  - **Rút gọn nhịp thao tác (`worker/auth/tour.py`):** Tăng tốc `_move_mouse_smooth` (`45–95ms`, `3–4` bước, bỏ `evaluate` thừa nhờ listener `mousemove`), thêm `_type_fast` gõ theo cụm 3 ký tự qua `keyboard.insert_text`, gộp `scroll`/`scroll_panel` thành 1 lệnh JS `requestAnimationFrame` mượt (`220–240ms`), giảm timeout `_resolve_locator` (`650ms`) và thời gian chờ sau mỗi thao tác.
  - **Tách clip song song + tùy chọn tua nhẹ (`worker/auth/slicer.py`, `browser.py`, `schemas.py`, `routes.py`, `flow.tsx`):** `slice_walkthrough_media` render song song các cảnh bằng `ThreadPoolExecutor(max_workers<=4)` + Pillow `BILINEAR` + FFmpeg `-preset superfast`; bổ sung tham số `playback_speed` (`1.0–2.0`, filter `setpts=PTS/{speed}`) xuyên suốt `LoginAiTourRequest`, `LoginSceneClipOut`, `browser.py`, và dropdown chọn tốc độ ở Bước 2 (`1.0x`, `1.25x`, `1.35x`, `1.5x`).
- **File chỉnh sửa:**
  - Backend: `AI-review-BE/services/worker/src/worker/auth/tour.py`, `AI-review-BE/services/worker/src/worker/auth/slicer.py`, `AI-review-BE/services/worker/src/worker/auth/browser.py`, `AI-review-BE/services/worker/src/worker/api/schemas.py`, `AI-review-BE/services/worker/src/worker/api/routes.py`, `AI-review-BE/services/worker/tests/test_auth_slicer.py`, `AI-review-BE/services/worker/tests/test_auth_tour.py`.
  - Frontend & Docs: `AI-review-FE/src/features/p1-local/flow.tsx`, `memory.md`.
- **Kết quả test/lint:**
  - Backend (`AI-review-BE/services/worker`): `.venv\Scripts\ruff.exe format --check .` (213 files, pass), `.venv\Scripts\ruff.exe check .` (pass), `.venv\Scripts\pyright.exe` (0 errors, 0 warnings, 0 informations), `.venv\Scripts\pytest.exe tests/test_auth_slicer.py tests/test_auth_tour.py tests/api/test_routes.py tests/m2/test_assets_match.py` (**60 passed** in 10.89s, gồm test thực tế `playback_speed=1.35` và test `run_ai_tour` dùng `frame_snapshot_fn` + `_type_fast`).
  - Frontend (`AI-review-FE`): `.\node_modules\.bin\tsc.cmd --noEmit` (pass, 0 lỗi), `.\node_modules\.bin\eslint.cmd "src/features/p1-local/flow.tsx"` (0 errors, 2 pre-existing `exhaustive-deps` warnings), `corepack pnpm test` (**42 passed, 0 failed**).
- **Việc còn mở:** Pha 2 — nối danh sách `crawl:screen-recording:clip-*` & `crawl:screenshot:clip-*` vào các template render (`modular-saas`, `stomp-typo`) sau khi test chạy thực tế trên giao diện web.

### 2026-12-05 (lần 5) — Tích hợp tách 5–6 cặp clip video + ảnh theo cảnh (Smart-Zoom chọn lọc) vào pipeline quay chụp & cào dữ liệu
- **Tóm tắt:** Code Pha 1 kiến trúc quay chụp & tách cảnh ngay trong luồng đăng nhập Chrome/AI UI Tour và cào dữ liệu `HomepageCaptureStep` (chưa đụng các template render `stomp-typo`, `modular-saas`):
  - Tạo `worker/auth/slicer.py`: định nghĩa `TourSegmentMarker`, `ZoomDecision`, `infer_zone_from_bbox`, `infer_scene_role`, `map_viewport_bbox_to_canvas`, `decide_zoom_policy`, `plan_scene_segments` (gom tối đa 6 cảnh từ mốc bước AI Tour hoặc mốc ảnh thủ công) và `slice_walkthrough_media` (sinh cả `.mp4` + `.png` ghép cặp cho mỗi cảnh; dùng FFmpeg trim nhanh khi `zoom_mode="none"` và Pillow `AFFINE` `ease_out_cubic` khi `zoom_mode="smart_zoom"`).
  - Cập nhật `worker/auth/tour.py` & `worker/auth/browser.py`: bổ sung `CdpScreencastRecorder.current_video_time_s()`, ghi nhận `start_s`/`end_s`, `bbox`, `scene_role`, `zone` từng bước trong `run_ai_tour`; `_Window` thêm `enable_smart_zoom`, `slice_clips`, `segments`, `scene_clips`; `_stop_recording_locked` gọi `slice_walkthrough_media` và `_persist_session_artifacts` lưu `scene_clips` vào `metadata.json`.
  - Cập nhật `worker/runner/steps.py`: `HomepageCaptureStep._capture_playwright` & `_assets` nạp cả clip tách (`crawl:screen-recording:clip-*`, `is_sliced_clip=True`) và ảnh tách (`crawl:screenshot:clip-*`, `paired_clip_id`, kiểm tra phương sai `>= 4` và khử trùng SHA-256) cùng video `guided` gốc.
  - Cập nhật API & Frontend: `schemas.py` (`LoginSceneClipOut`, `enable_smart_zoom`, `slice_clips`, `scene_clips_count`, `scene_clips`), `routes.py` (`GET /products/{product_id}/login/clips/{filename}` chỉ cho `.mp4`/`.png` & chống path traversal), `AI-review-FE/src/app/api/p1/[...path]/route.ts`, và `AI-review-FE/src/features/p1-local/flow.tsx` (2 checkbox `Tách 5–6 clip theo cảnh`, `Smart-Zoom vùng nhỏ` + thanh chip xem trước từng clip/ảnh ở Bước 2).
- **File tạo/sửa:**
  - Tạo mới: `AI-review-BE/services/worker/src/worker/auth/slicer.py`, `AI-review-BE/services/worker/tests/test_auth_slicer.py`.
  - Chỉnh sửa: `AI-review-BE/services/worker/src/worker/auth/tour.py`, `AI-review-BE/services/worker/src/worker/auth/browser.py`, `AI-review-BE/services/worker/src/worker/runner/steps.py`, `AI-review-BE/services/worker/src/worker/api/schemas.py`, `AI-review-BE/services/worker/src/worker/api/routes.py`, `AI-review-BE/services/worker/tests/test_auth_tour.py`, `AI-review-FE/src/app/api/p1/[...path]/route.ts`, `AI-review-FE/src/features/p1-local/flow.tsx`, `memory.md`.
- **Kết quả test/lint:**
  - Backend (`AI-review-BE/services/worker`): `.venv\Scripts\ruff.exe format --check .` (213 files, pass), `.venv\Scripts\ruff.exe check .` (pass), `.venv\Scripts\pyright.exe` (0 errors, 0 warnings, 0 informations), `.venv\Scripts\pytest.exe tests/test_auth_slicer.py tests/test_auth_tour.py tests/api/test_routes.py tests/m2/test_assets_match.py` (**58 passed** in 8.97s, gồm FFmpeg tách clip + ảnh thật).
  - Frontend (`AI-review-FE`): `.\node_modules\.bin\tsc.cmd --noEmit` (pass, 0 lỗi), `.\node_modules\.bin\eslint.cmd "src/features/p1-local/flow.tsx" "src/app/api/p1/[...path]/route.ts"` (0 errors, 2 pre-existing `exhaustive-deps` warnings), `corepack pnpm test` (**42 passed, 0 failed**).
- **Việc còn mở:** Pha 2 — nối danh sách `crawl:screen-recording:clip-*` & `crawl:screenshot:clip-*` (theo `scene_role`, `zone`, `paired_clip_id`) vào logic ghép cảnh của template render (`modular-saas`, `stomp-typo`, v.v.) sau khi xác nhận chất lượng đầu ra thực tế từ Bước 2.

### 2026-12-05 (lần 4) — Xây dựng bộ 4 Playbook mẫu theo nhóm sản phẩm cho Gemini Vision AI UI Tour

#### Đã làm
1. **Tạo hệ thống 4 bộ mẫu theo nhóm sản phẩm (`AI-review-BE/services/worker/src/worker/auth/playbooks.py`):**
   - Định nghĩa `PLAYBOOKS` gồm 4 nhóm: **`ai-workspace`** (*AI Workspace / Chat Studio*), **`saas-dashboard`** (*SaaS Dashboard / Quản trị*), **`creative-editor`** (*Creative / Editor Tool*), và **`landing-product`** (*Landing Page / Showcase*), mỗi nhóm có chiến lược thứ tự vùng riêng (`zone_strategy`), câu gõ mẫu an toàn (`sample_prompt_text`) và ví dụ JSON few-shot 6–7 bước dùng `[data-cc-el]`/`[data-cc-scroll]`.
   - Bổ sung `detect_playbook_from_dom()` tự nhận diện nhóm web dựa trên DOM/vùng giao diện/từ khóa, `resolve_playbook()` và `build_tour_system_prompt()` hỗ trợ chế độ `auto` (cho phép Gemini Vision tự xác nhận hoặc đổi `playbook_used` dựa trên ảnh chụp màn hình thật).
2. **Tích hợp vào Planner, API & Giao diện Bước 2 (`tour.py`, `browser.py`, `schemas.py`, `routes.py`, `flow.tsx`):**
   - `plan_ai_tour()` và `build_fallback_tour()` tự sinh chuỗi bước bám đúng chiến lược của từng playbook và trả về `playbook` đã áp dụng.
   - Mở rộng `LoginAiTourRequest` / `LoginAiTourOut` (`playbook: TourPlaybookId = "auto"`), truyền qua `routes.py` và `LoginWindows.run_ai_tour()`.
   - Frontend Bước 2 (`AI-review-FE/src/features/p1-local/flow.tsx`) bổ sung dropdown **Bộ mẫu thao tác AI** (`Tự động nhận diện` + 4 preset) đặt cạnh ô **Trọng tâm AI Tour** và hiển thị tên playbook đã dùng trên thanh trạng thái.
3. **Mở rộng kiểm thử (`tests/test_auth_tour.py`):** Thêm test phân loại 4 nhóm cho `detect_playbook_from_dom`, `build_tour_system_prompt`, `build_fallback_tour` theo từng playbook, chế độ `auto` vs chỉ định tường minh trong `plan_ai_tour`, và endpoint `/login/ai-tour`.

#### File tạo / sửa
- **Tạo mới (Backend):** `AI-review-BE/services/worker/src/worker/auth/playbooks.py`
- **Chỉnh sửa (Backend):** `AI-review-BE/services/worker/src/worker/auth/tour.py`, `AI-review-BE/services/worker/src/worker/auth/browser.py`, `AI-review-BE/services/worker/src/worker/api/schemas.py`, `AI-review-BE/services/worker/src/worker/api/routes.py`, `AI-review-BE/services/worker/tests/test_auth_tour.py`
- **Chỉnh sửa (Frontend):** `AI-review-FE/src/features/p1-local/flow.tsx`
- **Root:** `memory.md`

#### Kết quả kiểm tra & Git commit
- Backend: `ruff check .` (`All checks passed!`), `ruff format --check .` (211 files formatted), `pyright` (**0 errors, 0 warnings, 0 informations**), `pytest tests/test_auth_tour.py tests/api/test_routes.py tests/m2/test_assets_match.py` (**54 passed in 4.85s**).
- Frontend: `tsc.cmd --noEmit` (0 errors), `pnpm.cmd test` (**42/42 passed**), `eslint.cmd` (với `NODE_OPTIONS=--max-old-space-size=6144`) trên `flow.tsx`: **0 errors** (chỉ còn 2 cảnh báo `react-hooks/exhaustive-deps` có sẵn từ trước ở dòng 1164 & 1173).
- Git: chuẩn bị commit 8 file tính năng 4 bộ mẫu thao tác Gemini Vision AI Tour (`playbooks.py`, `tour.py`, `browser.py`, `schemas.py`, `routes.py`, `test_auth_tour.py`, `flow.tsx`, `memory.md`) lên nhánh `main` và push lên `origin/main` (loại trừ `elevenlabs_cache/` và `template review/`).

---

### 2026-12-05 (lần 3) — Tăng tốc di chuyển chuột, bổ sung thao tác gõ thử thanh chat (`type`) & phủ trọn thanh menu 2 bên cho AI UI Tour

#### Đã làm
1. **Tăng tốc độ chuột lướt nhanh & mượt (`AI-review-BE/services/worker/src/worker/auth/tour.py`):**
   - Bổ sung `transition:transform 70ms ease-out` cho `#__codecast_cursor` trong `INTERACTIVE_CURSOR_JS`.
   - Rút gọn `_move_mouse_smooth()` còn `4–7` điểm (`70–160ms`/chặng) và bỏ hẳn `page.evaluate(__ccMoveCursor)` bên trong vòng lặp di chuột (chỉ đồng bộ 1 lần ở điểm đích), đồng thời tăng nhịp cuộn `scroll`/`scroll_panel` (`7` bước, `24ms`).
2. **Phủ trọn menu 2 bên + gõ thử vào thanh chat/prompt (`tour.py`, `browser.py`, `schemas.py`, `flow.tsx`):**
   - Mở rộng `_SPA_SNAPSHOT_JS` nhận diện thêm `textarea`, `input[type=text|search]`, `[contenteditable="true"]`, `[role="textbox"]` (gắn `is_input: true`, bỏ qua trường nhạy cảm/mật khẩu), và bổ sung fallback `a[href="..."]` cho menu điều hướng bên trái khi chuyển route SPA.
   - Bổ sung bước `"type"` (`TourStep`, `_TOUR_SCHEMA`, `_sanitize_plan`, `run_ai_tour` gõ bằng `keyboard.type(..., delay=24)` không Enter/Send, tự chặn text chứa `@`/secret/API key).
   - Cập nhật `_TOUR_SYSTEM` và `build_fallback_tour` hướng dẫn phủ đủ 3 vùng: menu bên phải (`right_panel`), gõ thử prompt vào thanh chat (`is_input`), và menu điều hướng bên trái (`left_sidebar` đặt cuối cùng); nâng `max_steps` mặc định lên `8` ở `browser.py`, `schemas.py` và `flow.tsx`.
3. **Cập nhật test (`tests/test_auth_tour.py`):** Kiểm chứng bước `"type"` qua Gemini Vision (kể cả lọc bỏ text nhạy cảm `sk-...`) và `build_fallback_tour` phủ đủ 3 vùng.

#### File sửa
- `AI-review-BE/services/worker/src/worker/auth/tour.py`
- `AI-review-BE/services/worker/src/worker/auth/browser.py`
- `AI-review-BE/services/worker/src/worker/api/schemas.py`
- `AI-review-BE/services/worker/tests/test_auth_tour.py`
- `AI-review-FE/src/features/p1-local/flow.tsx`
- `memory.md`

#### Kết quả kiểm tra & Git commit
- Backend: `ruff check .` (`All checks passed!`), `ruff format --check .` (210 files formatted), `pyright` (**0 errors, 0 warnings, 0 informations**), `pytest tests/test_auth_tour.py tests/api/test_routes.py tests/m2/test_assets_match.py` (**51 passed in 4.76s**).
- Frontend: `tsc.cmd --noEmit` (0 errors), `pnpm.cmd test` (**42/42 passed**), `eslint.cmd` (với `NODE_OPTIONS=--max-old-space-size=6144`) trên `flow.tsx`: **0 errors** (chỉ còn 2 cảnh báo `react-hooks/exhaustive-deps` có sẵn từ trước ở dòng 1146 & 1155).
- **Git commit:** Đã stage & commit 11 file (`tour.py`, `browser.py`, `settings.py`, `schemas.py`, `routes.py`, `steps.py`, `test_auth_tour.py`, `route.ts`, `flow.tsx`, `local-p1.css`, `memory.md`) lên nhánh `main` cục bộ (`feat(auth-tour): add real-Chrome CDP capture and Gemini Vision AI UI tour`); giữ nguyên không stage `elevenlabs_cache/` và `template review/`.

---

### 2026-12-05 (lần 2) — Nâng cấp AI UI Tour: Con trỏ Trusted-Types-safe, Lập kế hoạch Gemini Vision (`gemini-4-hydrogen`) trước khi quay & Tốc độ thực 1:1

#### Đã làm
1. **Khắc phục 4 nguyên nhân gốc rễ từ phiên chạy thật trên Google AI Studio (`worker/auth/tour.py`):**
   - **Con trỏ & click hiệu ứng bị Trusted Types CSP chặn:** Thay toàn bộ `innerHTML` và `<style>` trong `INTERACTIVE_CURSOR_JS` bằng `document.createElementNS` + Web Animations API (`r.animate`), expose `window.__ccMoveCursor(x, y)` và `window.__ccClickRipple(x, y)` để con trỏ `30×30px` và vòng tròn xanh luôn hiển thị rõ trên mọi trang Google/Angular.
   - **Bỏ khoảng chết đầu clip & tốc độ thực 1:1:** Đổi thứ tự trong `LoginWindows.run_ai_tour()` (`worker/auth/browser.py`) sang chụp DOM (`[data-cc-el="eX"]`) + chụp JPEG + gọi `plan_ai_tour()` **TRƯỚC** khi bật `CdpScreencastRecorder`; thu hẹp `wait_for` còn `1.8s`, tiết lưu screencast ~15fps (`everyNthFrame=2`, `min_frame_interval_s=0.065`), hạ sàn `build_concat_manifest` từ `0.04s` xuống `0.016s`, và dùng `-preset veryfast` để FFmpeg xuất clip gọn ~14–22s đúng tốc độ thật.
   - **Chuyển từ hover thụ động sang click thật bằng Gemini Vision:** Nâng cấp `plan_ai_tour()` gọi trực tiếp `google-genai` (`gemini-4-hydrogen` mặc định qua `AI_TOUR_API_KEY` hoặc `GEMINI_API_KEY`) kèm ảnh chụp JPEG + DOM có tọa độ; prompt mới bắt buộc 3–5 thao tác `click` mở panel/dropdown/tab thật (fallback về text LLM / `build_fallback_tour` nếu thiếu key).
   - **Làm mờ triệt để tài khoản Google:** Bổ sung `PRIVACY_SCAN_JS` tự gắn `data-cc-private="1"` cho email/chip `@gmail` và ảnh `googleusercontent.com` trong `SMART_PRIVACY_CSS`.
2. **Đồng bộ Settings, Schemas, Routes & Frontend (`settings.py`, `schemas.py`, `routes.py`, `flow.tsx`):**
   - Thêm `ai_tour_provider`, `ai_tour_model` (`gemini-4-hydrogen`), `ai_tour_api_key` vào `Settings`; mặc định `LoginAiTourRequest` dùng `max_steps=6`, `auto_stop=True`, trả thêm `planner_mode` & `duration_s`.
   - Frontend Bước 2 (`flow.tsx`) thêm checkbox `Tự dừng & xuất video ngay khi AI quay xong (~15–20s)` và hiển thị `planner_mode` (`Gemini Vision` / `LLM` / `Tự động`) + thời lượng video mới ngay sau khi AI quay xong.
3. **Cập nhật & chạy kiểm tra (`tests/test_auth_tour.py`):**
   - Bổ sung test kiểm tra `INTERACTIVE_CURSOR_JS` không dùng `innerHTML`, luồng `plan_ai_tour` dùng Gemini Vision (`gemini-4-hydrogen`) + lọc nút nguy hiểm, `build_concat_manifest` giữ đúng `0.02s`, và route `login/ai-tour` mặc định `auto_stop=True`.

#### File sửa
- `AI-review-BE/services/worker/src/worker/auth/tour.py`
- `AI-review-BE/services/worker/src/worker/auth/browser.py`
- `AI-review-BE/services/worker/src/worker/settings.py`
- `AI-review-BE/services/worker/src/worker/api/schemas.py`
- `AI-review-BE/services/worker/src/worker/api/routes.py`
- `AI-review-BE/services/worker/tests/test_auth_tour.py`
- `AI-review-FE/src/features/p1-local/flow.tsx`
- `memory.md`

#### Kết quả kiểm tra
- Backend: `ruff check .` (`All checks passed!`), `ruff format --check .` (210 files formatted), `pyright` (**0 errors, 0 warnings, 0 informations**), `pytest tests/test_auth_tour.py tests/api/test_routes.py tests/m2/test_assets_match.py` (**51 passed in 1.80s**).
- Frontend: `tsc.cmd --noEmit` (0 errors), `pnpm.cmd test` (**42/42 passed**), `eslint.cmd` (với `NODE_OPTIONS=--max-old-space-size=6144`) trên `flow.tsx`: **0 errors** (chỉ còn 2 cảnh báo `react-hooks/exhaustive-deps` có sẵn từ trước).
- Lưu ý cấu hình: Trong `.env` hiện tại `GEMINI_API_KEY` đang để trống; để AI UI Tour chạy chế độ `Gemini Vision` (`gemini-4-hydrogen`), người dùng cần dán Gemini API key vào `AI_TOUR_API_KEY=` hoặc `GEMINI_API_KEY=` trong `AI-review-BE/services/worker/.env`.

---

### 2026-12-05 — Mở Chrome thật qua CDP & Quay video thô thao tác hợp nhất (Thủ công + AI UI Tour) cho trang SPA cần đăng nhập (Google AI Studio)

#### Đã làm
1. **Module AI UI Tour & Screencast qua CDP (`AI-review-BE/services/worker/src/worker/auth/tour.py`):**
   - Tạo `SMART_PRIVACY_CSS` (chỉ làm mờ `input[type="password"]`, avatar, email, API key; giữ sắc nét khung prompt/tham số của SPA) và `INTERACTIVE_CURSOR_JS` (vẽ con trỏ `#__codecast_cursor` + hiệu ứng gợn click theo cả chuột người lẫn AI).
   - Tạo `is_safe_element()` chặn mọi thao tác nguy hiểm (`logout`, `sign out`, `delete`, `remove`, `billing`, `payment`, `checkout`, `purchase`, `buy`, `create api key`, `copy key`, `revoke`, `reset`, `deactivate`, `upgrade`, `pay`, `publish`, `send`, `submit`, tiếng Việt tương ứng).
   - Tạo `snapshot_spa_dom()`, `plan_ai_tour()` (dùng `make_llm(role="extract")` + tự fallback sang `build_fallback_tour()` khi LLM lỗi), `run_ai_tour()` (di chuột mượt, click tab/dropdown/sidebar, cuộn riêng từng `scroll_panel`, chụp ảnh mốc `tour-*.png` và gom text đa màn hình).
   - Tạo `CdpScreencastRecorder` (`Page.startScreencast` → JPEG theo thời gian thực → FFmpeg concat demuxer ra `raw-walkthrough.mp4` `1280×720` CFR 24fps H.264 `+faststart`).
2. **Nâng cấp `LoginWindows` dùng Chrome thật (`worker/auth/browser.py`) & tích hợp API/Runner:**
   - Mở trực tiếp Chrome cài trên máy bằng `subprocess.Popen` với hồ sơ lưu đăng nhập `<local_auth_dir>/chrome-profile` và `--remote-debugging-port` (không dùng `--enable-automation`), hoặc gắn vào `cdp_url` ngoài; đăng nhập Google một lần giữ phiên lâu dài.
   - Bổ sung `start_recording`, `stop_recording`, `run_ai_tour`, `capture_snapshot`, `status_detail`, checkpoint khi dừng ghi và ghi `captured-media/metadata.json` (`skip_headless_recapture: True`) trong `finish()`.
   - Cập nhật `settings.py` (`chrome_executable_path`, `chrome_cdp_port`), `schemas.py`, `routes.py` (thêm `/login/record/start`, `/login/record/stop`, `/login/ai-tour`, `/login/snapshot`, `GET /login/recording`), và `runner/steps.py` (`HomepageCaptureStep` ưu tiên dùng `raw-walkthrough.mp4` + ảnh mốc từ `captured-media/`, bỏ qua bước mở lại Chromium headless).
3. **Giao diện Studio & Proxy FE (`AI-review-FE`):**
   - Mở rộng regex `allowed` và `isMediaGet` trong `src/app/api/p1/[...path]/route.ts` cho các endpoint ghi hình & stream preview `.mp4`.
   - Nâng cấp Bước 2 trong `src/features/p1-local/flow.tsx` + `local-p1.css`: polling trạng thái Chrome mỗi 2s, chọn hồ sơ Chrome lưu đăng nhập / nhập CDP URL tùy chọn, nút **Bắt đầu ghi**, **Dừng & xuất video thô**, **AI tự thao tác khám phá** (kèm ô trọng tâm), **Chụp mốc hiện tại**, che dữ liệu nhạy cảm, xem trước `<video>` và nút tải `raw-walkthrough.mp4`.
4. **Kiểm thử (`AI-review-BE/services/worker/tests/test_auth_tour.py`):**
   - Bổ sung 5 bài test kiểm tra `is_safe_element`, `plan_ai_tour` + fallback, ghép khung hình FFmpeg `CdpScreencastRecorder.encode_frames` qua `ffprobe`, `HomepageCaptureStep` dùng `raw-walkthrough.mp4` bỏ qua headless, và toàn bộ route API `login/*`.

#### File tạo / sửa
- **Tạo mới (Backend):** `AI-review-BE/services/worker/src/worker/auth/tour.py`, `AI-review-BE/services/worker/tests/test_auth_tour.py`
- **Chỉnh sửa (Backend):** `AI-review-BE/services/worker/src/worker/auth/browser.py`, `AI-review-BE/services/worker/src/worker/settings.py`, `AI-review-BE/services/worker/src/worker/api/schemas.py`, `AI-review-BE/services/worker/src/worker/api/routes.py`, `AI-review-BE/services/worker/src/worker/runner/steps.py`
- **Chỉnh sửa (Frontend):** `AI-review-FE/src/app/api/p1/[...path]/route.ts`, `AI-review-FE/src/features/p1-local/flow.tsx`, `AI-review-FE/src/features/p1-local/local-p1.css`
- **Root:** `memory.md`

#### Kết quả kiểm tra
- Backend: `ruff check .` (`All checks passed!`), `ruff format --check .` (210 files formatted), `pyright` (**0 errors, 0 warnings, 0 informations**), `pytest tests/test_auth_tour.py tests/api/test_routes.py tests/m2/test_assets_match.py` (**48 passed in 1.96s**).
- Frontend: `tsc.cmd --noEmit` (0 errors), `pnpm.cmd test` (**42/42 passed**), `eslint.cmd` (với `NODE_OPTIONS=--max-old-space-size=6144`) trên `route.ts` & `flow.tsx`: **0 errors** (chỉ còn 2 cảnh báo `react-hooks/exhaustive-deps` có sẵn từ trước ở `flow.tsx`).
- Lưu ý còn mở: Cần test tay trực tiếp trên trình duyệt thật với `aistudio.google.com` khi chạy ứng dụng để kiểm chứng đăng nhập Google và thao tác AI UI Tour trên DOM thực tế của AI Studio.

---

### 2026-12-04 — Port thư viện template preset (5 template) vào đường render chính

#### Đã làm
1. Thêm engine `render/template_library.py` + gói asset `render/assets/template_library/` (base.css, motion.css, runtime.js, `stage.js`, presets, 15 layout, icon, font, `templates.json`). Một template = preset màu/font + bảng đổi layout + chuyển cảnh + cờ words/camera/sfx. Nguồn: thư viện template trong spike `p1-render-v2` của Hoang (viết cho HyperFrames), chuyển sang giao ước `initScript`/`setTime` của `scene_renderer.py`.
2. Đăng ký 5 template mới: `dem-nguoc`, `ban-tin`, `neon`, `pixel`, `chia-doi` (nhánh dispatch trong `render_video`, các bảng transition/caption/BGM/`PRO_TEMPLATES`/`TEMPLATE_PALETTES` trong `ffmpeg.py`; FE: `studio/model.ts`, `p1-local/flow.tsx`, `modular-config.ts`).
3. Chuyển kịch bản M2 chuẩn thành props layout (`hook`, `stat`, `feature_clip`, `claim`, `cta`); thiếu dữ liệu thì rơi về `claim`, không bịa nội dung. Clip thao tác tách sẵn thành khung JPEG 30fps (ảnh chụp tĩnh thành clip 1 khung) để Playwright tua theo `setTime(t)`; phụ đề vẽ trong trang, khớp `WordTiming` khi có. Bản 720p dùng CSS `zoom` trên khung thiết kế 1920x1080 / 1080x1920.
4. Cập nhật `README.md`, `README.en.md`, `SYSTEM-ARCHITECTURE.md` §5.4.B (thêm nhóm Library).
5. Bỏ qua `hoat-hinh`, `kinh-mo`, `nhip-nhanh`, `toi-gian`: trùng ý với template CodeCast sẵn có (kinetic-promo, explainer-host, review-pro...) hoặc tương phản hình ảnh yếu hơn.

#### File tạo/sửa
- Tạo: `AI-review-BE/services/worker/src/worker/render/template_library.py`, `.../render/assets/template_library/**`, `AI-review-BE/services/worker/tests/test_template_library.py`
- Sửa: `render/ffmpeg.py`, `AI-review-FE/src/features/p1-local/{flow.tsx,modular-config.ts}`, `AI-review-FE/src/features/studio/model.ts`, `README.md`, `README.en.md`, `SYSTEM-ARCHITECTURE.md`

#### Kết quả kiểm tra
- Worker: ruff check/format, pyright sạch; pytest 1539 pass, 10 skip (19 test mới, gồm render E2E `dem-nguoc` 16:9 và `chia-doi` 9:16). `tests/m1/test_throttle.py` đôi khi lệch 3ms trên timer Windows khi chạy `-x`, không liên quan.
- FE: `pnpm lint` 0 lỗi (2 cảnh báo react-hooks có sẵn), `tsc --noEmit` sạch, `pnpm test` 42 pass.
- Render thử bằng Edge TTS, `qa.passed = true`: ban-tin 16:9, dem-nguoc 16:9 + 9:16, neon 16:9 + 9:16, pixel 9:16, chia-doi 9:16.

#### Việc còn mở
- Chưa hỗ trợ `clip_focus` zoom, đổi màu theo brand (màu preset cố định), `scene_overrides`/`scene_order`.
- Chưa có endpoint kịch bản riêng cho nhóm Library (dùng kịch bản M2 chuẩn).
- Chưa render thử trên Supabase/FE thật, mới qua test và smoke render.

### 2026-12-04 — Thêm `CLAUDE.md` gốc cho monorepo (nhánh `feat/template-library-presets`)

#### Đã làm
1. Viết `CLAUDE.md` ở thư mục gốc: stack, cấu trúc, lệnh chạy/kiểm tra (worker + web, giống CI), luồng dữ liệu, cách một template render hoạt động và checklist các chỗ phải đăng ký khi thêm template ID mới (ffmpeg.py, FE `model.ts`/`flow.tsx`, route proxy, docs). Ghi rõ hai CLAUDE.md con còn mô tả thời repo tách đôi (`dev → staging → main`) và đã lỗi thời.

#### File tạo
- `CLAUDE.md`

#### Việc còn mở
- Port thư viện template preset (dem-nguoc, ban-tin, neon, pixel, chia-doi) từ monorepo cá nhân của Hoang: đang làm trên cùng nhánh.

### 2026-12-04 — Đồng bộ `README.md` & `README.en.md` theo đúng hiện trạng hệ thống và đẩy lên `origin/main`

#### Đã làm
1. **Cập nhật `README.md` (Tiếng Việt) & `README.en.md` (Tiếng Anh):**
   - Nâng cấp mô tả từ 9 lên **13 template video chính (+ 4 preset cổ điển)**: bổ sung đầy đủ `explainer-host`, `brand-ribbon`, `light-grunge` và `music-mv` cùng bảng chi tiết tỷ lệ khung hình, kiến trúc dựng và đặc trưng nổi bật.
   - Cập nhật **Kiến trúc & Công nghệ**: phản ánh lõi render song song `scene_renderer.py` (`RENDER_SCENE_WORKERS=3`, SHA-256 scene cache, `stage_utils.js`, `text_budget.py`, `xfade_pad_s`), tích hợp **ElevenLabs Scribe STT** cho Karaoke, **Anti-Repetition 4 lớp**, **chạy tuần tự 1–10 biến thể** ở Automation, dropdown **Âm thanh** gộp, `Wave3DCanvas`, cô lập dự án (`viewEpochRef`), `@base-ui/react`, và CI monorepo `.github/workflows/ci.yml`.
   - Bổ sung tham chiếu tới `SYSTEM-ARCHITECTURE.md` trong sơ đồ thư mục và mục Tài liệu tham khảo; bổ sung lưu ý `NODE_OPTIONS=--max-old-space-size=4096` khi chạy ESLint trên `flow.tsx`.
2. **Kiểm tra & Đẩy Git (`origin/main`):**
   - Chỉ stage và commit 3 file tài liệu (`README.md`, `README.en.md`, `memory.md`); cố ý giữ nguyên không stage các thư mục/file cache untracked (`elevenlabs_cache/` và `template review/`).

#### File sửa
- `README.md`
- `README.en.md`
- `memory.md`

#### Kết quả kiểm tra
- Đã kiểm tra toàn bộ liên kết file nội bộ (demo media, docs, CI workflow) tồn tại trên đĩa, không chứa raw API key/secret, và đẩy commit lên `origin/main`.

---

### 2026-12-03 — Viết tài liệu Kiến trúc Hệ thống & Công cụ sử dụng (`SYSTEM-ARCHITECTURE.md`)

#### Đã làm
1. **Tạo tài liệu `SYSTEM-ARCHITECTURE.md` tại thư mục gốc workspace:**
   - Tổng hợp kiến trúc monorepo (`AI-review-BE` + `AI-review-FE`), mô hình 4 tiến trình chạy độc lập (Supabase, FastAPI Worker API, Job Runner daemon, Next.js Frontend + Proxy), kèm 3 sơ đồ Mermaid (`flowchart TB` tổng thể, `sequenceDiagram` luồng tạo video tuần tự 1..10 biến thể, `erDiagram` cơ sở dữ liệu Postgres).
   - Liệt kê đầy đủ công nghệ, phiên bản và vai trò từng công cụ đang dùng (Next.js 16.3.8, React 19.2.8, Tailwind 4, shadcn/ui + Base UI, FastAPI, Pydantic v2, Crawl4AI 0.9.4, Playwright Chromium, Firecrawl v2 fallback 3 tầng, Tavily + DDG, LLM đa vai trò DeepSeek / Gemini / PGS Grove, ElevenLabs TTS/SFX/Music/Scribe, Edge TTS, FFmpeg/FFprobe, Ruff, Pyright, Pytest, ESLint, GitHub Actions).
   - Mô tả chi tiết các phân hệ M1/M2/Runner/Render Engine (`scene_renderer.py`, 13 template chính + legacy, SHA-256 scene cache), bảng biến môi trường an toàn (không chứa raw key) và bề mặt REST API.

#### File tạo / sửa
- **Tạo mới:** `SYSTEM-ARCHITECTURE.md`
- **Cập nhật:** `memory.md`

#### Kết quả kiểm tra
- Đã kiểm tra file tồn tại, đúng cấu trúc Markdown + Mermaid hợp lệ, không chứa raw API key/secret.

---

### 2026-12-03 — Gộp dropdown Âm thanh + Nguồn SFX trên thanh chat & thu gọn dải cấu hình dưới ôm sát nội dung

#### Đã làm
1. **Gộp `Âm thanh` và `Nguồn SFX` thành 1 dropdown `Âm thanh` duy nhất (`AI-review-FE/src/features/p1-local/flow.tsx`, `creator.tsx`, `entry.tsx`):**
   - Với các template có cả chế độ nhạc và giọng đọc (`audioModeToggle`), gộp 2 select cũ thành 1 select `Âm thanh` gồm 3 lựa chọn: `Nhạc + SFX · ElevenLabs`, `Nhạc + SFX · Mặc định`, `Giọng đọc + Nhạc` (chỉ hiện thêm select `Giọng đọc` khi chọn `Giọng đọc + Nhạc`).
   - Với template chỉ có nhạc + SFX (`!usesTtsVoice`): hiển thị 1 select `Âm thanh` (`Nhạc + SFX · ElevenLabs` / `Nhạc + SFX · Mặc định`), riêng `music-mv` hiển thị nhãn gọn `Nhạc AI / Upload`.
   - Đồng bộ `sfxSource` từ `CreatorStudio` qua `P1_INTAKE_KEY` (`entry.tsx`) vào `LocalP1Flow` (`flow.tsx`) và rút gọn nhãn `"English (chuẩn gốc)"` thành `"English"`.
2. **Sửa lỗi cắt chữ dải trên & thu gọn dải dưới ôm sát nội dung (`AI-review-FE/src/app/studio.css`):**
   - Đặt `flex:none` cho mục đầu (`Khung hình`) và nới `max-width` select trên dải trên lên `195px` để `16:9`/`9:16` không bị co thành `1...` và `"Nhạc + SFX · ElevenLabs"` hiển thị trọn vẹn; đổi bộ chọn đường chia sang `> .composer-strip-control + .composer-strip-control`.
   - Đổi `.studio-app .composer-bottom-strip` trên desktop sang `width:fit-content; max-width:calc(100% - 28px); margin:-5px 14px 0;` để thanh dưới ôm vừa khít các mục thay vì kéo dài bằng phần nhập liệu (giữ nguyên tràn rộng theo lưới 2×2 trên mobile `<= 640px`).

#### File sửa
- `AI-review-FE/src/app/studio.css`
- `AI-review-FE/src/features/studio/creator.tsx`
- `AI-review-FE/src/features/p1-local/entry.tsx`
- `AI-review-FE/src/features/p1-local/flow.tsx`
- `memory.md`

#### Kết quả kiểm tra
- Frontend: `tsc.cmd --noEmit` (0 errors), `pnpm.cmd test` **42/42 passed**, `eslint.cmd` trên 3 file TSX đã sửa (`creator.tsx`, `entry.tsx`, `flow.tsx`) chạy với `NODE_OPTIONS=--max-old-space-size=6144` cho `flow.tsx`: **0 errors** (chỉ còn 2 cảnh báo `react-hooks/exhaustive-deps` có sẵn từ trước ở `flow.tsx`; lưu ý rule `react-hooks/static-components` của `eslint-plugin-react-hooks` tốn ~101s và >4GB heap trên file `flow.tsx` 7.000 dòng).

---

### 2026-12-03 — Khôi phục ô chọn số lượng video xuất ra trên thanh chat & chạy tạo biến thể tuần tự (Automation)

#### Đã làm
1. **Hiển thị lại ô chọn số lượng (`1–10 video`) trên cả 2 thanh chat (`AI-review-FE/src/app/studio.css`, `creator.tsx`, `entry.tsx`, `flow.tsx`):**
   - Gỡ quy tắc ẩn `.local-p1-quick-intake .composer-count-control` trong `studio.css` và chỉnh lưới 2×2 gọn gàng trên mobile cho `.local-p1-auto-workspace .composer-bottom-strip`.
   - `CreatorStudio` (`creator.tsx`): khôi phục kiểm soát `1–10` biến thể cho luồng P1, nhân chi phí token dự kiến theo số lượng, chặn submit khi ngoài khoảng `1–10` và truyền `count` vào `P1_INTAKE_KEY` qua `entry.tsx`.
   - `LocalP1Flow` (`flow.tsx`): bổ sung ô nhập `Số lượng` (`1–10 video`) vào thanh chat Automation, cập nhật `autoTokenCost` theo số lượng và hiển thị tiến độ `Đang tạo X/N…` + chip `{N} video`.
2. **Chạy tạo nhiều biến thể tuần tự trong `runAutomationPipeline()` (`flow.tsx`):**
   - Crawl website và chuẩn hóa/duyệt PKB chỉ chạy **1 lần** duy nhất; với các template chuyên biệt, kịch bản M2 nền cũng chỉ tạo 1 lần trước vòng lặp.
   - Lặp tuần tự từng biến thể `1..N`: trừ token từng video ngay trước khi dựng, gọi `*-script` với `variation_seed` tăng dần + `previous_summary` + `exclude_fingerprints` (hoặc sinh kịch bản M2 + xoay bảng màu `design-suggest` cho các template cổ điển), chờ video hiện tại hoàn tất + qua QA để DB/lịch sử tự xoay biến thể cho lần kế tiếp rồi đưa ngay vào lưới kết quả.
   - Kiểm tra `AbortSignal` / `viewEpochRef` ở từng bước và dừng sạch phần còn lại nếu người dùng bấm "Dừng", đổi dự án, hết token hoặc gặp lỗi QA.
3. **Bổ sung unit test (`AI-review-FE/tests/studio.test.mjs`):** Kiểm chứng `estimateP1VideoTokens` nhân tuyến tính theo `count` và clamp về `1` với giá trị không hợp lệ.

#### File sửa
- `AI-review-FE/src/app/studio.css`
- `AI-review-FE/src/features/studio/creator.tsx`
- `AI-review-FE/src/features/p1-local/entry.tsx`
- `AI-review-FE/src/features/p1-local/flow.tsx`
- `AI-review-FE/tests/studio.test.mjs`
- `memory.md`

#### Kết quả kiểm tra
- Frontend: `tsc.cmd --noEmit` (0 errors), `pnpm.cmd lint` với `NODE_OPTIONS=--max-old-space-size=4096` (0 errors, 2 warnings có sẵn trước đó ở `flow.tsx`), `pnpm.cmd test` **42/42 passed**.
- Lưu ý: Chưa chạy lại `eslint` bằng heap mặc định 2GB vì file `flow.tsx` (~7.000 dòng) khiến `eslint` vượt ngưỡng heap 2GB mặc định; chưa chạy test browser E2E trong phiên này.

---

### 2026-12-03 — Tinh chỉnh hiệu ứng chờ tạo video: lưới 3D gợn chéo tông hổ phách/san hô ấm, dịu nét & căn giữa chữ (`Wave3DCanvas`)

#### Đã làm
1. **Lưới đường mảnh 3D gợn sóng chéo tông ấm (`AI-review-FE/src/features/p1-local/wave-3d.tsx`):**
   - Chuyển sang bảng màu **hổ phách – san hô – hồng mận ấm** (thay hoàn toàn tông xanh dương), làm mờ dịu nét kẻ lưới (`0.75px`) và thu gọn tối đa điểm lấp lánh (chỉ 2–4 điểm nháy cực nhẹ dọc đỉnh sóng).
   - Chỉnh hướng sóng gợn chéo **từ trên-trái xuống dưới-phải** kết hợp chiếu phối cảnh 3D + lớp lưới bóng chìm phía dưới, đặt vùng chuyển mờ êm tại tâm khung làm nổi bật chữ ở giữa.
   - Đáp ứng `prefers-reduced-motion: reduce` (đứng yên ở khung sóng tĩnh đẹp và tự cập nhật khi bật/tắt tùy chọn hệ điều hành) và tự tạm dừng `requestAnimationFrame` khi tab bị ẩn (`visibilitychange`).
2. **Căn giữa `"Đang tạo…"` + `"XX%"` & đồng bộ CSS (`AI-review-FE/src/features/p1-local/flow.tsx`, `local-p1.css`):**
   - Đặt `"Đang tạo…"` và phần trăm lớn `22px` căn giữa chính tâm khung hiển thị, chuyển thanh tiến độ sang dải màu ấm (`#f59e0b -> #fb7185 -> #c084fc`), và cập nhật `aria-label` nút Play/Pause thành `"Phát hiệu ứng lưới sóng"` / `"Tạm dừng hiệu ứng lưới sóng"`.

#### File sửa
- `AI-review-FE/src/features/p1-local/wave-3d.tsx`
- `AI-review-FE/src/features/p1-local/flow.tsx`
- `AI-review-FE/src/features/p1-local/local-p1.css`
- `memory.md`

#### Kết quả kiểm tra
- Frontend: `tsc --noEmit` (0 errors), `pnpm.cmd lint` (0 errors, 2 warnings có sẵn trước đó ở `flow.tsx`), `pnpm.cmd test` **41/41 passed**.

---

### 2026-12-03 — Xây dựng hoàn chỉnh template mới `light-grunge` (Light Grunge Editorial · 9:16 & 16:9 · Giọng đọc TTS + Nhạc nhịp nhanh · 4 lớp biến thể & 12 phân cảnh)

#### Đã làm
1. **Động cơ kịch bản & biến thể 4 lớp chống lặp (`worker/render/light_grunge_script_gen.py`):**
   - Xây dựng kho **12 phân cảnh editorial** (`grunge_title_intro`, `ink_stagger_problem`, `marquee_frame_feature`, `bracket_brush_reveal`, `highlight_ribbon_quote`, `shattered_collage_ui`, `braces_stack_usp`, `typo_wall_showcase`, `dual_word_tilt_gallery`, `polaroid_tape_steps`, `zine_metric_cutout`, `heart_ink_outro`) kèm 4 blueprint xoay vòng cho mỗi độ dài (`short` 6 cảnh, `standard` 8 cảnh, `full` 10 cảnh).
   - Hỗ trợ bảng thời lượng riêng cho **`voiceover`** (~3.4–4.6s/cảnh) và **`music-sfx`** nhịp cắt nhanh (~2.0–2.8s/cảnh), song ngữ `vi`/`en`, kèm fallback PKB sạch khi LLM không khả dụng.
   - Thiết kế 4 lớp biến thể chống lặp dựa trên lịch sử DB + `_light_grunge_history.json`: **6 bảng màu** (`vermilion-paper`, `cream-cobalt`, `newsprint-emerald`, `sand-terracotta`, `blush-plum`, `ink-noir`), **4 họa tiết giấy** (`fine-dust`, `heavy-grain`, `halftone-speck`, `folded-paper`), **3 kiểu cọ/khung** (`rough-brush`, `marker-slash`, `ink-frame`), **3 bố cục** (`editorial-ltr`, `editorial-rtl`, `tilted-zine`).
2. **Stage HTML/SVG/Canvas 30fps deterministic (`worker/render/assets/light_grunge_stage.html`):**
   - Vẽ nền giấy grunge stop-motion 8fps trên `<canvas>` bằng PRNG có seed theo `tGlobal` (không dùng `Math.random()` hay CSS infinite để đồng bộ tuyệt đối giữa worker/cache), kết hợp SVG `feTurbulence` + `feDisplacementMap` cho nét cọ xước.
   - Tối ưu bố cục riêng cho cả `9:16` dọc lẫn `16:9` ngang và giữ ảnh chụp UI sản phẩm hiển thị đủ màu sắc nét trong các cảnh showcase.
3. **Renderer song song 2 chế độ âm thanh (`worker/render/light_grunge.py`):**
   - Hỗ trợ cả **`voiceover`** (1 giọng đọc TTS liền mạch qua `synthesize_continuous` + BGM auto-duck `sidechaincompress` + SFX) lẫn **`music-sfx`** (bỏ qua TTS, nhịp cắt nhanh, BGM `-7.5dB` + SFX dày nhịp `-4.5dB`), xuất đầy đủ `qa` manifest chuẩn cho Job Runner.
4. **Tích hợp Backend, API, Job Runner & Frontend Studio:**
   - Backend: đăng ký `light-grunge` vào `ffmpeg.py`, thêm `LightGrungeScriptRequest` (`schemas.py`), endpoint `POST /products/{product_id}/light-grunge-script` (`routes.py`) và tải `recent_grunge_history` từ DB trong `runner/video.py`.
   - Frontend: mở proxy `light-grunge-script` (`AI-review-FE/src/app/api/p1/[...path]/route.ts`), thêm `light-grunge` vào `studio/model.ts`, `modular-config.ts` và giao diện cấu hình đầy đủ bảng màu, độ dài, ngôn ngữ, tỷ lệ, chế độ âm thanh (`voiceover` / `music-sfx`), nút đổi biến thể & trình sửa kịch bản theo cảnh trong `p1-local/flow.tsx`.
5. **Bổ sung test (`tests/test_light_grunge.py`):** Kiểm tra 6 bảng màu & `auto`, xoay vòng 4 lớp + blueprint không lặp liên tiếp, lưu/đọc lịch sử DB & local, kịch bản fallback đủ mode, SFX 12 cảnh và **2 bài test Playwright E2E render thật ra MP4** cho cả `9:16` (`music-sfx`) lẫn `16:9` (`voiceover` + `ink-noir`) phủ trọn toàn bộ 12 cảnh.

#### File tạo / sửa
- **Tạo mới (Backend):** `AI-review-BE/services/worker/src/worker/render/light_grunge_script_gen.py`, `AI-review-BE/services/worker/src/worker/render/light_grunge.py`, `AI-review-BE/services/worker/src/worker/render/assets/light_grunge_stage.html`, `AI-review-BE/services/worker/tests/test_light_grunge.py`.
- **Chỉnh sửa (Backend):** `AI-review-BE/services/worker/src/worker/render/ffmpeg.py`, `AI-review-BE/services/worker/src/worker/api/schemas.py`, `AI-review-BE/services/worker/src/worker/api/routes.py`, `AI-review-BE/services/worker/src/worker/runner/video.py`.
- **Chỉnh sửa (Frontend):** `AI-review-FE/src/app/api/p1/[...path]/route.ts`, `AI-review-FE/src/features/studio/model.ts`, `AI-review-FE/src/features/p1-local/modular-config.ts`, `AI-review-FE/src/features/p1-local/flow.tsx`.
- **Root:** `memory.md`.

#### Kết quả kiểm tra
- Backend: `ruff check .` passed, `ruff format --check .` (208 files already formatted), `pyright` (0 errors, 0 warnings, 0 informations), `pytest tests/test_light_grunge.py tests/api/test_routes.py tests/runner/` **103 passed** (gồm E2E thật `9:16 music-sfx` & `16:9 voiceover`, `qa.passed == True`).
- Frontend: `tsc --noEmit` (0 errors), `pnpm.cmd lint` (0 errors, 2 warnings có sẵn trước đó ở `flow.tsx`), `pnpm.cmd test` **41/41 passed**.
- Tiến trình daemon: Đã kiểm tra không có tiến trình `worker.runner` / `worker.api` nào đang chạy ngầm.

---

### 2026-12-02 — Nâng cấp `brand-ribbon` tự biến hóa toàn diện 4 lớp & kho 12 phân cảnh kinetic xoay vòng (Commit tổng hợp lên `main`)

#### Đã làm
1. **Động cơ biến thể thị giác 4 lớp & xoay vòng 12 phân cảnh (`worker/render/brand_ribbon_script_gen.py`):**
   - Mở rộng kho cảnh từ 8 lên **12 phân cảnh kinetic** (thêm 4 cảnh mới: `ribbon_split_kpi` chia khối màu + 3 thẻ KPI trượt nhịp, `ticker_marquee_showcase` dải chữ chạy ngược chiều kẹp ảnh sản phẩm nghiêng, `cursor_checklist_build` 2 con trỏ Figma kéo xếp 3 tính năng có đường gióng & dấu tích, `heart_ribbon_mosaic` ruy-băng đa sắc vẽ vòng tim ôm 3 ảnh chụp thật + nhãn pill).
   - Thêm `BRAND_RIBBON_ROTATING_BLUEPRINTS` (4 tổ hợp kịch bản xoay vòng cho mỗi độ dài `short`/`standard`/`full`) + `pick_ribbon_scene_blueprint()` tránh lặp chuỗi cảnh của video liền trước.
   - Mở rộng từ 4 lên **6 bảng màu thương hiệu** (`doordash-plum`, `studio-indigo`, `editorial-emerald`, `warm-burgundy`, thêm `cobalt-pop` và `terracotta-noir`), 4 họa tiết nền (`clean`, `dots`, `grid`, `radial-tint`), 3 phong cách khung thẻ (`pill-soft`, `brutal-ink`, `outline-accent`) và 3 hướng quét/bố cục (`sweep-ltr`, `sweep-rtl`, `diagonal-bold`).
   - Thêm `pick_ribbon_visual_style()` & `extract_ribbon_history_from_jobs()`, nâng cấp `load_local_ribbon_history()` / `record_local_ribbon_history()` (tương thích ngược với định dạng cũ `list[str]` lẫn dict đầy đủ 4 lớp + `blueprint_key`).
2. **Stage HTML 30fps hỗ trợ 4 lớp biến thể & 4 cảnh mới (`worker/render/assets/brand_ribbon_stage.html`):**
   - Bổ sung CSS & logic `applyVisualStyle()` cho nền chấm bi / lưới / ánh màu góc, khung thẻ brutal-ink / outline-accent, và hướng quét `sweep-rtl` / `diagonal-bold` trên cả `16:9` lẫn `9:16`.
   - Cài đặt đầy đủ DOM + hoạt ảnh 30fps cho `ribbon_split_kpi`, `ticker_marquee_showcase`, `cursor_checklist_build`, `heart_ribbon_mosaic`.
3. **Đồng bộ Renderer, API, Job Runner & Frontend:**
   - `worker/render/brand_ribbon.py`: gộp lịch sử từ DB (`recent_ribbon_history`) + local file; tự động xoay vòng `visual_style` + `palette` ngay cả khi bấm tạo lại video từ kịch bản cũ; thêm SFX cho đủ 12 cảnh; lưu `visual_style` vào payload, manifest và file lịch sử.
   - `worker/api/schemas.py`, `worker/api/routes.py`, `worker/runner/video.py`: bổ sung `cobalt-pop` & `terracotta-noir` vào `BrandRibbonScriptRequest`, truyền lịch sử render gần nhất từ DB + local vào `/brand-ribbon-script` và Job Runner.
   - `AI-review-FE/src/features/p1-local/flow.tsx`: cập nhật danh sách 6 bảng màu `BRAND_RIBBON_PALETTE_OPTIONS` và mô tả template `brand-ribbon`.
   - Khởi động lại live `worker.runner` daemon để áp dụng ngay mã renderer mới.

#### File tạo / sửa
- `AI-review-BE/services/worker/src/worker/render/brand_ribbon_script_gen.py`
- `AI-review-BE/services/worker/src/worker/render/assets/brand_ribbon_stage.html`
- `AI-review-BE/services/worker/src/worker/render/brand_ribbon.py`
- `AI-review-BE/services/worker/src/worker/api/schemas.py`
- `AI-review-BE/services/worker/src/worker/api/routes.py`
- `AI-review-BE/services/worker/src/worker/runner/video.py`
- `AI-review-BE/services/worker/tests/test_brand_ribbon.py`
- `AI-review-FE/src/features/p1-local/flow.tsx`

#### Kết quả kiểm tra
- Backend: `ruff check .` passed, `ruff format --check .` passed, `pyright` (0 errors), `pytest tests/test_brand_ribbon.py tests/api/test_routes.py` **44/44 passed** (đã render thật 4 cảnh mới trên cả `16:9` và `9:16` qua Playwright + FFmpeg, `qa.passed == True`).
- Frontend: `tsc --noEmit` (0 errors), `eslint` (0 errors), `pnpm test` **41/41 passed**.

---

### 2026-12-02 — Nâng cấp `explainer-host` tự biến hóa toàn diện 4 tầng mỗi video (màu sắc/Dark mode, họa tiết nền, khung thẻ, bố cục khung hình & kho 13 micro-scene xoay vòng)

#### Đã làm
1. **Mở rộng kho phần tử & xoay vòng kịch bản cảnh (`worker/render/explainer_script_gen.py`):**
   - Nâng tổng kho từ 9 lên **13 micro-scene** (bổ sung 4 thẻ UI hoàn toàn mới: `metric_cards` chỉ số lớn, `versus_compare` so sánh Cách cũ vs Sản phẩm, `steps_flow` 3 bước tuần tự, `quote_spotlight` trích dẫn USP 5 sao).
   - Tạo `EXPLAINER_ROTATING_BLUEPRINTS` + `pick_explainer_scene_blueprint()` xoay vòng tổ hợp cảnh & phần tử UI khác nhau giữa các video liên tiếp thay vì 1 chuỗi 8 cảnh cố định.
2. **Nâng cấp biến hóa thị giác đa tầng (`explainer_script_gen.py` & `assets/explainer_host_stage.html`):**
   - **6 bảng màu tương phản rõ rệt:** `warm-paper`, `dark-studio` (nền tối hiện đại + halo nhân vật), `sunset-editorial` (đào ấm), `mint-grid` (xanh bạc hà), `lavender-pop` (tím oải hương), `slate-blueprint` (xanh dương phấn) kèm accent hài hòa riêng.
   - **4 họa tiết nền:** `dots`, `grid`, `diagonal`, `clean-glow`.
   - **3 kiểu khung thẻ UI:** `soft-float`, `neo-brutal` (viền đậm + bóng cứng lệch góc), `editorial-outline` (viền accent + glow).
   - **2 biến thể bố cục khung hình (`layout_variant`):** `classic` vs `editorial-alt` (đảo Host Trái ↔ Phải trên `16:9`; đổi căn giữa ↔ tiêu đề căn trái có thanh dọc accent & lệch Host kiểu tạp chí trên `9:16`).
3. **Xoay trọn gói khi dựng lại (`worker/render/explainer_host.py`):** Khi render lặp trên cùng sản phẩm, tự xoay đồng thời cả nhân vật, bảng màu, họa tiết nền, khung thẻ, bố cục và tổ hợp micro-scene (lưu `blueprint_key` & `visual_style` vào lịch sử và manifest), bổ sung SFX cho cả 4 cảnh mới.
4. **Cập nhật test & nạp lại Job Runner:** Mở rộng `tests/test_explainer_host.py` kiểm chứng xoay vòng đủ màu/họa tiết/khung thẻ/bố cục/blueprint + Playwright E2E render các cảnh mới cho cả `9:16` và `16:9`.

#### Danh sách file đã chỉnh sửa
- `AI-review-BE/services/worker/src/worker/render/explainer_script_gen.py`
- `AI-review-BE/services/worker/src/worker/render/assets/explainer_host_stage.html`
- `AI-review-BE/services/worker/src/worker/render/explainer_host.py`
- `AI-review-BE/services/worker/tests/test_explainer_host.py`
- `memory.md`

#### Kết quả kiểm tra
- `ruff check .`: **All checks passed** · `pyright`: **0 errors, 0 warnings** · `pytest tests/test_explainer_host.py`: **6/6 passed** (gồm E2E `9:16` & `16:9`).

### 2026-12-02 — Sửa 3 lỗi giao diện Studio FE (hiện "đang chạy video" lúc vừa đăng nhập, lem trạng thái khi chuyển dự án & nháy/nhảy danh sách dự án sidebar)

#### Đã làm
1. **Xóa phiên P1 cũ khi đăng nhập / đăng xuất (`AI-review-FE/src/features/auth/provider.tsx`, `entry.tsx`):**
   - `signIn`, `signUp`, `signOut` tự xóa `P1_SESSION_KEY`, `P1_PENDING_OPEN_KEY`, `P1_INTAKE_KEY` để người dùng vừa đăng nhập luôn mở thẳng màn hình tạo dự án sạch thay vì tự tải lại phiên cũ.
2. **Tách riêng trạng thái đang tải dự án (`resumingProject`) khỏi trạng thái đang tạo video (`showGeneratingFrame`) & cô lập hoàn toàn theo dự án (`AI-review-FE/src/features/p1-local/flow.tsx`):**
   - `resume()` dùng `resumingProject` thay vì `setBusy(true)`, đọc thẳng video đã `completed` từ `/products/{id}/history` không gọi `waitForJob()` thừa, và chỉ hiện khung sóng "Đang tạo video…" (`showGeneratingFrame = autoRunning || hasActiveBackendJob`) khi chính dự án đang xem thật sự có job `queued`/`running`.
   - Thêm `viewEpochRef` cho `openSavedProject()`, `resume()`, `runAutomationPipeline()` và `renderVideo()`: khi chuyển sang dự án khác giữa lúc đang tạo video, FE tự tách polling cũ (không hủy job đang dựng dưới backend), xóa sạch trạng thái giao diện cũ và chặn mọi callback/lệnh `save()` của tiến trình cũ ghi đè lên dự án mới đang xem.
3. **Chống nháy/nhảy/biến mất tên dự án trên sidebar (`AI-review-FE/src/features/p1-local/flow.tsx`, `AI-review-FE/src/features/workspace/header.tsx`):**
   - `save()` trong `flow.tsx` luôn đọc danh sách mới nhất từ `readP1Sessions(localStorage)` (bỏ phụ thuộc closure `savedSessions` cũ gây ghi đè mất dự án khác), cập nhật tại chỗ giữ nguyên thứ tự sidebar nếu `productId` đã tồn tại và chỉ phát `P1_SESSIONS_EVENT` khi metadata hiển thị trên sidebar thật sự thay đổi.
   - `header.tsx` tách `syncFromCacheOnly` khỏi `refreshFromServer` (chống gọi `fetchP1ProjectsFromServer()` chồng chéo mỗi lần `save()`), bảo vệ bằng `fetchSeq`, giữ lại dự án mới tạo cục bộ chưa kịp về từ server và bỏ qua `setP1Projects` nếu chữ ký danh sách không đổi.

#### Danh sách file đã chỉnh sửa
- `AI-review-FE/src/features/auth/provider.tsx`
- `AI-review-FE/src/features/p1-local/entry.tsx`
- `AI-review-FE/src/features/p1-local/flow.tsx`
- `AI-review-FE/src/features/workspace/header.tsx`
- `memory.md`

#### Kết quả kiểm tra
- Frontend `tsc --noEmit`: **0 lỗi** · `eslint`: **0 errors** · `pnpm test`: **41/41 passed**.

### 2026-12-02 — Sửa dứt điểm lỗi `KeyError: 'qa'` làm sập Job Runner sau mỗi video `explainer-host` / `brand-ribbon`, vá `start-reviewlab.bat` & xoay nhân vật tự động

#### Đã làm
1. **Tìm ra nguyên nhân gốc rễ gây sập Job Runner liên tục sau mỗi lần dựng video mới:**
   - Dòng 328 trong `worker/runner/video.py` ghi log bằng `manifest["qa"]["passed"]` trực tiếp (không dùng `.get()`) và chỉ bắt `(RenderError, TtsError)`.
   - Hai template mới `explainer_host.py` và `brand_ribbon.py` thiếu trường `"qa"` trong `manifest` trả về → ngay sau khi ghi `status="completed"` cho video đầu tiên (`be4e8776`, `4a7aa776`, `fb56fda6`), `video.py` lập tức ném `KeyError: 'qa'` làm chết cả tiến trình `worker.runner` → mọi video bấm tạo ngay sau đó bị kẹt mãi ở `queued`.
2. **Sửa triệt để ở cả 3 tầng:**
   - `worker/render/explainer_host.py` & `worker/render/brand_ribbon.py`: Bổ sung đầy đủ kiểm tra kỹ thuật `technical`, khối `"qa": {"technical_passed", "product_media_present", "passed", "warnings"}`, `"video_path"`, `"probe"`, `"render_seconds"` và ghi `result_manifest.json` đồng bộ chuẩn với `modular_composer.py`.
   - `worker/runner/video.py`: Đổi dòng 328 sang `bool((manifest.get("qa") or {}).get("passed"))` và bổ sung `except Exception` để không bao giờ làm chết tiến trình runner; `worker/runner/__main__.py` cũng bọc thêm `except Exception` ở chế độ daemon.
   - `start-reviewlab.bat`: Sửa bước `[3/4]` lọc đúng `$_.Name -like 'python*' -and $_.CommandLine -match 'worker\.runner'` để không bị cửa sổ `cmd /k` rỗng đánh lừa.
3. **Vá xoay nhân vật tự động khi render lặp cùng kịch bản `explainer-host` (`worker/render/explainer_host.py`):** Nếu `explainer_script.character.fingerprint` đã xuất hiện trong lịch sử gần nhất (`combined_hist`), tự động sinh nhân vật 2D mới qua `generate_character_profile()`.
4. **Cập nhật regression test & bật lại Job Runner:** Thêm `assert manifest["qa"]["passed"] is True` trong `tests/test_explainer_host.py` và `tests/test_brand_ribbon.py`, và khởi động lại `worker.runner --types crawl,video`.

#### Danh sách file đã chỉnh sửa
- `AI-review-BE/services/worker/src/worker/render/explainer_host.py`
- `AI-review-BE/services/worker/src/worker/render/brand_ribbon.py`
- `AI-review-BE/services/worker/src/worker/runner/video.py`
- `AI-review-BE/services/worker/src/worker/runner/__main__.py`
- `AI-review-BE/services/worker/tests/test_explainer_host.py`
- `AI-review-BE/services/worker/tests/test_brand_ribbon.py`
- `start-reviewlab.bat`
- `memory.md`

#### Kết quả kiểm tra
- `ruff check .`: **All checks passed** · `pyright`: **0 errors, 0 warnings**.
- `pytest tests/runner/ tests/test_explainer_host.py tests/test_brand_ribbon.py`: **All passed** (gồm E2E `9:16` & `16:9` kiểm tra `manifest["qa"]["passed"] is True`).

### 2026-12-02 — Xây dựng hoàn chỉnh template mới `brand-ribbon` (Brand Ribbon Anthem · 16:9 & 9:16 · 1 giọng đọc TTS)

#### Đã làm
1. **Hệ phối màu đa sắc & AI Script Generator (`worker/render/brand_ribbon_script_gen.py`):**
   - Tạo `build_ribbon_palette()` tự sinh bảng 6 màu tương phản cao (nền sáng `#F5F4F2` ↔ nền tối thương hiệu `doordash-plum` / `studio-indigo` / `editorial-emerald` / `warm-burgundy` + 4 dải ruy-băng đa sắc lấy điểm nhấn từ màu thương hiệu website).
   - Xây dựng `generate_brand_ribbon_script()` hỗ trợ `short` (5 cảnh ~22s), `standard` (8 cảnh ~36s), `full` (8 cảnh nhịp chậm ~45s), song ngữ `vi`/`en` cho 1 giọng đọc liền mạch, kèm fallback PKB sạch.
2. **Stage đồ họa chuyển động SVG/CSS (`worker/render/assets/brand_ribbon_stage.html`):**
   - Hỗ trợ đầy đủ cả **`16:9` ngang** và **`9:16` dọc** trên trọn bộ **8 phân cảnh biểu tượng**: `ribbon_wipe_intro` (thanh đa sắc quét mở tiêu đề), `ribbon_nodes` (đường cong Bézier đa sắc vẽ qua 3 mốc chấm), `quad_mask_gallery` (khung ảnh cắt chéo 4 chấm góc bung 3 thẻ ảnh thật), `dark_ui_strip` (nền tối + con trỏ bay + thẻ UI sản phẩm), `pill_portal_burst` (đổi ảnh & Pill nhanh → Portal Zoom đồng tâm 5 lớp màu), `ribbon_wave_stack` (sóng ruy-băng → vòng cung mở chữ xếp tầng 9 dòng), `cursor_radius_toast` (2 con trỏ Figma kéo bo góc `px` sống động bật thẻ thông báo KPI kính mờ), và `complex_to_simple_outro` (3 con trỏ kéo đa giác 6 đỉnh rối thành hình chữ nhật gọn `Phức tạp → Đơn giản` rồi quét ruy-băng kết logo + domain CTA).
3. **Renderer song song + 1 giọng đọc TTS & SFX (`worker/render/brand_ribbon.py`):**
   - Tổng hợp 1 giọng đọc liên mạch qua `synthesize_continuous` (fallback per-scene), trộn BGM auto-duck (`sidechaincompress`, mặc định `kinetic-funk`) + chuỗi SFX khớp nhịp (`whip_whoosh`, `whoosh`, `pop`, `click`, `sub_drop`, `ripple_bloom`) và render song song qua `scene_renderer.py`.
4. **Tích hợp Backend & Frontend Studio:**
   - Đăng ký `brand-ribbon` vào `ffmpeg.py`, `schemas.py` (`BrandRibbonScriptRequest`) và `routes.py` (`POST /products/{product_id}/brand-ribbon-script`).
   - Mở proxy `brand-ribbon-script` trong `AI-review-FE/src/app/api/p1/[...path]/route.ts`, thêm `brand-ribbon` vào `studio/model.ts`, `modular-config.ts` và bảng cấu hình + chọn bảng màu ruy-băng + sửa trực tiếp lời đọc từng cảnh trong `p1-local/flow.tsx`.
5. **Bổ sung test (`tests/test_brand_ribbon.py`):** Kiểm tra phối màu tự động & preset, lưu lịch sử, kịch bản fallback đủ format/ngôn ngữ, SFX và **Playwright E2E render thật ra MP4 cho cả `16:9` và `9:16`**.

#### Danh sách file đã tạo / chỉnh sửa
- **Tạo mới (Backend):** `AI-review-BE/services/worker/src/worker/render/brand_ribbon_script_gen.py`, `AI-review-BE/services/worker/src/worker/render/brand_ribbon.py`, `AI-review-BE/services/worker/src/worker/render/assets/brand_ribbon_stage.html`, `AI-review-BE/services/worker/tests/test_brand_ribbon.py`.
- **Chỉnh sửa (Backend):** `AI-review-BE/services/worker/src/worker/render/ffmpeg.py`, `AI-review-BE/services/worker/src/worker/api/schemas.py`, `AI-review-BE/services/worker/src/worker/api/routes.py`.
- **Chỉnh sửa (Frontend):** `AI-review-FE/src/app/api/p1/[...path]/route.ts`, `AI-review-FE/src/features/studio/model.ts`, `AI-review-FE/src/features/p1-local/modular-config.ts`, `AI-review-FE/src/features/p1-local/flow.tsx`.
- **Root:** `memory.md`.

#### Kết quả kiểm tra
- Backend `ruff check .`: **All checks passed** · `ruff format --check .`: **205 files already formatted** · `pyright`: **0 errors, 0 warnings**.
- Backend `pytest` (`test_brand_ribbon.py`, `test_routes.py`): **43 passed (40.38s)** (gồm render E2E thật cả `16:9` & `9:16`).
- Frontend `tsc --noEmit`: **0 lỗi** · `eslint`: **0 errors** · `pnpm test`: **41/41 passed**.

### 2026-12-02 — Xây dựng hoàn chỉnh template mới `explainer-host` (Paper Explainer Host 2D · 9:16 & 16:9 · Nhân vật biến hóa độc nhất mỗi video)

#### Đã làm
1. **Bộ biến hóa nhân vật 2D SVG & AI Script Generator (`worker/render/explainer_script_gen.py`):**
   - Tạo bộ sinh nhân vật 2D SVG tự động khác biệt mỗi video (`generate_character_profile`) với hệ lịch sử chống lặp cục bộ (`_explainer_host_history.json`) & lịch sử DB: tự động xoay vòng giới tính (`female` / `male` / `neutral`, hoặc khóa theo ý người dùng), 10 kiểu tóc (`curly_fluff`, `sleek_bob`, `high_ponytail`, `long_waves`, `space_buns`, `side_part`, `spiky_crop`, `buzz_fade`, `curtain_bangs`, `braid_side`), 6 kiểu kính, 6 phụ kiện đầu (`headphones`, `beanie`, `cap`, `earbuds`, `headband`, `none`), 5 trang phục halftone, 6 phụ kiện (`wrist_bands`, `lanyard`, `scarf`, `pin_badge`, `earrings`, `watch`), 4 tông da và 4 bảng màu nền giấy hạt.
   - Xây dựng `generate_explainer_host_script()` hỗ trợ `short` (6 cảnh ~26s), `standard` (8 cảnh ~36s), `full` (9 cảnh ~45s), song ngữ `vi`/`en`, kèm fallback PKB sạch khi LLM không khả dụng.
2. **Stage HTML/SVG tương tác (`worker/render/assets/explainer_host_stage.html`):**
   - Hỗ trợ đầy đủ cả 2 bố cục: **`9:16` dọc** (nhân vật ở dưới, tiêu đề blur-in + từ khóa nhấn serif italic màu thương hiệu ở trên, thẻ UI nổi ở giữa) và **`16:9` ngang 2 cột** (nhân vật ở cột trái, tiêu đề & thẻ UI rộng ở cột phải).
   - Xây dựng trọn bộ 9 micro-scene tương tác (`comment_pills`, `chaos_terminal`, `typing_prompt`, `checklist_preview`, `fan_deck`, `word_flip`, `chat_demo`, `platform_checks`, `cta_outro`) gài ảnh chụp UI sản phẩm thật.
   - Đồng bộ khẩu hình 5 trạng thái theo năng lượng RMS 30fps, chớp mắt tự nhiên, nhún đầu nhẹ và nội suy tư thế tay mượt xuyên giữa các cảnh (`start_pose -> end_pose`).
3. **Renderer song song + Audio/SFX (`worker/render/explainer_host.py`):**
   - Tổng hợp giọng đọc liền mạch qua `synthesize_continuous` (fallback per-scene), trích RMS 30fps + `WordTiming`, sinh SFX đồng bộ từng thẻ (`pop`, `click`, `key_tick`, `whoosh`, `sub_drop`, `ripple_bloom`), trộn BGM auto-duck (`sidechaincompress`) và render song song qua `scene_renderer.py`.
4. **Tích hợp Backend & Frontend Studio:**
   - Đăng ký `explainer-host` trong `ffmpeg.py`, `runner/video.py` (truyền lịch sử nhân vật từ các job cũ), `schemas.py` (`ExplainerHostScriptRequest`), `routes.py` (`POST /products/{product_id}/explainer-host-script`).
   - Mở proxy `explainer-host-script` trong `AI-review-FE/src/app/api/p1/[...path]/route.ts`, thêm `explainer-host` vào `studio/model.ts`, `modular-config.ts` và bảng cấu hình + chọn kiểu nhân vật + sửa trực tiếp tiêu đề/lời đọc từng cảnh trong `p1-local/flow.tsx`.
5. **Bổ sung test (`tests/test_explainer_host.py`):** Kiểm tra xoay vòng nhân vật không lặp, khóa giới tính, lưu lịch sử, sinh kịch bản fallback đủ format/ngôn ngữ, RMS/SFX và **Playwright E2E render thật ra MP4 cho cả `9:16` và `16:9`**.

#### Danh sách file đã tạo / chỉnh sửa
- **Tạo mới (Backend):** `AI-review-BE/services/worker/src/worker/render/explainer_script_gen.py`, `AI-review-BE/services/worker/src/worker/render/explainer_host.py`, `AI-review-BE/services/worker/src/worker/render/assets/explainer_host_stage.html`, `AI-review-BE/services/worker/tests/test_explainer_host.py`.
- **Chỉnh sửa (Backend):** `AI-review-BE/services/worker/src/worker/render/ffmpeg.py`, `AI-review-BE/services/worker/src/worker/runner/video.py`, `AI-review-BE/services/worker/src/worker/api/schemas.py`, `AI-review-BE/services/worker/src/worker/api/routes.py`.
- **Chỉnh sửa (Frontend):** `AI-review-FE/src/app/api/p1/[...path]/route.ts`, `AI-review-FE/src/features/studio/model.ts`, `AI-review-FE/src/features/p1-local/modular-config.ts`, `AI-review-FE/src/features/p1-local/flow.tsx`.
- **Root:** `memory.md`.

#### Kết quả kiểm tra
- Backend `ruff check .`: **All checks passed** · `ruff format --check .`: **All files formatted** · `pyright`: **0 errors, 0 warnings**.
- Backend `pytest` (`test_explainer_host.py`, `test_routes.py`): **43 passed (38.65s)** (gồm render E2E thật cả `9:16` & `16:9`).
- Frontend `tsc --noEmit`: **0 lỗi** · `eslint`: **0 errors** · `pnpm test`: **41/41 passed**.

### 2026-11-30 — Xây dựng hoàn chỉnh template mới `music-mv` (Music MV · Rap Review — ElevenLabs Music AI / Nhạc upload + Scribe Karaoke + Nhân vật 2D SVG)

#### Đã làm
1. **Nâng cấp `worker/render/elevenlabs_audio.py` & `worker/render/asset_paths.py`:**
   - Thêm `fetch_elevenlabs_vocal_song()` gọi `POST /v1/music` theo `composition_plan` có vocal + lyrics (cache WAV 48kHz + MP3 tại `elevenlabs_cache/songs/`).
   - Thêm `transcribe_audio_word_timings()` gọi ElevenLabs Scribe (`POST /v1/speech-to-text`, `scribe_v1`, `timestamps_granularity="word"`, cache `.scribe.json`) tách mốc thời gian từng từ cho chữ Karaoke (tự fallback nội suy theo section nếu không có key/offline).
   - Thêm `resolve_music_upload_path()` kiểm tra sandbox `is_relative_to()` cho tệp nhạc người dùng upload.
2. **Xây dựng bộ tạo lời & storyboard `worker/render/music_mv_script_gen.py`:**
   - Hỗ trợ 5 thể loại nhạc (`street-pop-rap` 120 BPM, `lofi-chill-rap` 96 BPM, `edm-hype` 126 BPM, `acoustic-jingle` 114 BPM, `kpop-bounce` 124 BPM) + `custom_music_prompt` tùy ý.
   - Hỗ trợ 3 ngôn ngữ lời (`bilingual` Anh–Việt mặc định, `en`, `vi`) và 2 độ dài (`short` ~30s ~480 credits, `full` ~60s ~900 credits), bám sát PKB thật (`features`, `usp`, `pricing`) kèm `flashcard`, `speech_bubbles`, `recap_items`.
3. **Xây dựng stage hoạt hình 2D `worker/render/assets/music_mv_stage.html` & renderer `worker/render/music_mv.py`:**
   - 4 bối cảnh SVG minh họa (`cafe-street`, `crosswalk-city`, `park-corner`, `neon-studio` kèm equalizer động), nhân vật 2D SVG nhép miệng 4 trạng thái theo đường năng lượng RMS 30fps thật của bài hát & nhún đúng nhịp BPM, chữ Karaoke tô vàng nhảy từng từ, bong bóng thoại, flashcard đáy màn hình gài ảnh chụp UI sản phẩm thật và thẻ tổng kết cuối video (`3 KEY HIGHLIGHTS` + CTA domain).
   - Hỗ trợ đồng thời cả 2 nguồn nhạc (ElevenLabs Music AI hoặc file `.mp3`/`.wav`/`.m4a`/`.ogg` upload) và render song song qua `scene_renderer.py`.
4. **Tích hợp Backend API & Frontend Studio:**
   - Đăng ký `music-mv` vào `worker/render/ffmpeg.py`, thêm `MusicMvScriptRequest` (`schemas.py`), thêm 2 endpoint `POST /products/{product_id}/music-mv-script` và `POST /products/{product_id}/music-mv-audio` (upload nhị phân trực tiếp, giới hạn 25MB, không cần thêm dependency `python-multipart`) trong `routes.py`.
   - Mở route proxy `music-mv-script|music-mv-audio` trong `AI-review-FE/src/app/api/p1/[...path]/route.ts`, thêm `music-mv` vào `studio/model.ts`, `modular-config.ts` và bảng cấu hình + upload file nhạc + trình sửa lời trực tiếp từng section trong `p1-local/flow.tsx`.
5. **Bổ sung test:** Tạo `tests/test_music_mv.py` (script gen fallback, sandbox upload, RMS + Scribe karaoke alignment, và Playwright E2E render thật ra MP4).

#### Danh sách file đã tạo / chỉnh sửa
- **Tạo mới (Backend):** `AI-review-BE/services/worker/src/worker/render/music_mv_script_gen.py`, `AI-review-BE/services/worker/src/worker/render/music_mv.py`, `AI-review-BE/services/worker/src/worker/render/assets/music_mv_stage.html`, `AI-review-BE/services/worker/tests/test_music_mv.py`.
- **Chỉnh sửa (Backend):** `AI-review-BE/services/worker/src/worker/render/elevenlabs_audio.py`, `AI-review-BE/services/worker/src/worker/render/asset_paths.py`, `AI-review-BE/services/worker/src/worker/render/ffmpeg.py`, `AI-review-BE/services/worker/src/worker/api/schemas.py`, `AI-review-BE/services/worker/src/worker/api/routes.py`.
- **Chỉnh sửa (Frontend):** `AI-review-FE/src/app/api/p1/[...path]/route.ts`, `AI-review-FE/src/features/studio/model.ts`, `AI-review-FE/src/features/p1-local/modular-config.ts`, `AI-review-FE/src/features/p1-local/flow.tsx`.
- **Root:** `memory.md`.

#### Kết quả kiểm tra
- Backend `ruff check .`: **All checks passed** · `ruff format --check .`: **199 files already formatted** · `pyright`: **0 errors, 0 warnings**.
- Backend `pytest` (`test_music_mv.py`, `test_routes.py`): **42 passed (12.85s)**.
- Frontend `tsc --noEmit`: **0 lỗi** · `eslint`: **0 errors** · `pnpm test`: **41/41 passed**.

### 2026-11-30 — Fix mất ảnh demo/màu thương hiệu cho 20 sản phẩm crawl cũ & lọc meta-text (`NHÁ ẢNH`)/cải thiện copy `stomp_script_gen` (giữ nguyên kiểu template cũ)

#### Đã làm
1. **Đồng bộ thư mục tư liệu crawl cũ:** Copy toàn bộ 20 thư mục sản phẩm từ `D:\1.HKDN\AI-review-BE\services\worker\data\pages\*` sang `D:\1.HKDN\CodeCast AI\AI-review-BE\services\worker\data\pages\` (tổng 21 thư mục, không ghi đè dữ liệu mới).
2. **Tạo helper ánh xạ đường dẫn an toàn `resolve_page_asset_path()` (`worker/render/asset_paths.py`):** Giữ nguyên sandbox `is_relative_to(asset_root)` và chặn path traversal (`..`), nhưng tự ánh xạ phần đuôi sau `data/pages/` của các đường dẫn tuyệt đối lưu từ workspace cũ sang `page_store_dir` hiện tại. Gắn vào toàn bộ 17 điểm đọc asset ở `routes.py`, `ffmpeg.py`, `stomp_typo.py`, `kinetic_promo.py`, `modular_saas.py`, `modular_composer.py`, `swiss_lab.py`.
   - Khắc phục triệt để lỗi khung demo bị đen trống và lỗi mất màu thương hiệu (ví dụ Todoist giờ bóc đúng màu đỏ `#E86858`/`#E84838` thay vì rơi về `#3AE873`).
3. **Sửa prompt & thêm bộ lọc meta-text trong `worker/render/stomp_script_gen.py` (giữ nguyên 100% kiểu template Stomp Typo cũ):**
   - Bỏ cụm `"nhá ảnh"` trong prompt tiếng Việt (nguyên nhân khiến DeepSeek copy nguyên chữ `"NHÁ ẢNH"` lên màn hình), cấm tự chế từ ghép tối nghĩa (`ĐẦU NÉN`, `AI GỌN`) và hướng dẫn ưu tiên tính năng/số liệu thật từ PKB (`50M+ DÙNG`, `50K NHÓM`, `LỊCH TUẦN`, `0Đ FREE → PRO $5`).
   - Thêm `_BANNED_META_LABELS` + `_sanitize_demo_label()` trong `_assemble_stomp_scenes()` chặn mọi nhãn meta như `NHÁ ẢNH`, `ẢNH CHỤP`, `DEMO`, `SCREENSHOT`, `PLACEHOLDER`.
4. **Thêm regression tests:** Tạo `tests/test_asset_paths_and_stomp_copy.py` kiểm tra ánh xạ đường dẫn workspace cũ, chặn path traversal, `_collect_image_assets` của `stomp_typo` và bộ lọc meta-label.

#### Danh sách file đã tạo / chỉnh sửa
- **Tạo mới:** `AI-review-BE/services/worker/src/worker/render/asset_paths.py`, `AI-review-BE/services/worker/tests/test_asset_paths_and_stomp_copy.py`.
- **Chỉnh sửa:** `AI-review-BE/services/worker/src/worker/render/stomp_script_gen.py`, `AI-review-BE/services/worker/src/worker/render/stomp_typo.py`, `AI-review-BE/services/worker/src/worker/render/kinetic_promo.py`, `AI-review-BE/services/worker/src/worker/render/modular_saas.py`, `AI-review-BE/services/worker/src/worker/render/modular_composer.py`, `AI-review-BE/services/worker/src/worker/render/swiss_lab.py`, `AI-review-BE/services/worker/src/worker/render/ffmpeg.py`, `AI-review-BE/services/worker/src/worker/api/routes.py`, `memory.md`.

#### Kết quả kiểm tra
- `ruff check .`: **All checks passed**.
- `ruff format --check .`: **196 files already formatted**.
- `pyright`: **0 errors, 0 warnings, 0 informations**.
- `pytest` (`test_asset_paths_and_stomp_copy.py`, `test_scene_renderer.py`, `test_routes.py`): **51 passed (16.68s)**.
- Xác nhận thực tế trên Todoist (`aa087fad`): `resolve_page_asset_path` nạp đủ ảnh và `extract_brand_colors` bóc đúng màu đỏ `#E86858` / `#E84838`.

### 2026-11-30 — Chống `worker.runner` tự thoát khi Supabase chưa kịp lên (`DatabaseError` lúc poll) & khởi động lại Job Runner

#### Đã làm
1. **Chẩn đoán nguyên nhân tạo video bị kẹt ở `queued`:** Khi `start-reviewlab.bat` chạy lúc `20:25:47`, Supabase (`kong`/`postgrest`) khởi động chậm hơn ~19–25 giây (`20:26:06–12`). Vòng lặp `_loop()` trong `worker/runner/__main__.py` chưa bắt `DatabaseError` khi poll hàng đợi (`claim_next`/`_claim`), nên tiến trình `python.exe -m worker.runner` crash thoát hẳn, để lại 2 job `stomp-typo` (`5785d971`, `54ccc7e9`) kẹt ở `queued`.
2. **Vá lỗi bền bỉ cho `_loop()` (`AI-review-BE/services/worker/src/worker/runner/__main__.py`):** Bọc `runner.run_once()` và `local_video.run_once()` trong `try ... except DatabaseError`; khi chạy daemon (`once=False`), ghi log cảnh báo rồi chờ `interval_s` để retry thay vì chết tiến trình (chế độ `--once` vẫn ném lỗi ra ngoài như cũ).
3. **Thêm regression test:** Bổ sung `test_loop_recovers_from_transient_database_error_during_poll` trong `tests/runner/test_runner.py`.
4. **Dọn hàng đợi & bật lại runner:** Đánh dấu hủy job trùng cũ `5785d971` (`failed`), đóng cửa sổ `cmd` runner cũ đã chết (PID `3492`), và khởi động mới tiến trình `python -m worker.runner --types crawl,video` (PID `25316`).

#### Danh sách file đã chỉnh sửa
- `AI-review-BE/services/worker/src/worker/runner/__main__.py`
- `AI-review-BE/services/worker/tests/runner/test_runner.py`
- `memory.md`

#### Kết quả kiểm tra
- `ruff check` & `ruff format --check` (`src/worker/runner/__main__.py`, `tests/runner/test_runner.py`): **All checks passed**.
- `pyright src/worker/runner/__main__.py`: **0 errors, 0 warnings, 0 informations**.
- `pytest tests/runner/`: **59 passed**.
- Xác nhận tiến trình `worker.runner --types crawl,video` đang chạy ổn định và sẵn sàng nhận job mới.

### 2026-11-30 — Rà soát đánh giá dự án & Fix dứt điểm 7 lỗi lõi render, đồng bộ A/V `xfade`, CI monorepo & xanh 100% `pyright`/`ruff`

#### Đã làm
1. **Đối chiếu báo cáo đánh giá với mã nguồn thực tế:** Xác nhận các lỗi P0/P1/P2 và phát hiện thêm 2 lỗi ẩn trong `modular_composer.py` (lệch A/V khi bật `xfade` và thiếu `sidechaincompress`).
2. **Sửa lỗi `worker/render/scene_renderer.py` (BUG-01, BUG-02, BUG-04):**
   - Hợp nhất logic `use_alpha` vào `_build_scene_ffmpeg_cmd(..., transparent_bg=...)` để không bao giờ đẩy PNG vào pipe `-vcodec mjpeg` (hỗ trợ cả `.webm` `libvpx-vp9/yuva420p` lẫn `.mp4` `libx264/yuv420p`).
   - Bắt `BrokenPipeError`/`OSError` trong vòng lặp ghi `stdin`, luôn đóng pipe, thu dọn tiến trình con FFmpeg và đọc đủ `stderr` để giữ trọn thông báo lỗi gốc.
   - Hỗ trợ an toàn batch trộn nhiều `viewport` (`contexts` theo `(width, height)`) và nhiều `fps`; tách helper dùng chung `resolve_xfade_name()` & `compute_safe_xfade()`.
3. **Sửa lỗi `worker/render/modular_composer.py` (BUG-03, BUG-05):**
   - Khi bật `transition != "none"` (`xfade`), tự động bù `xfade_pad_s` vào đuôi các cảnh trước và truyền cùng `xfade_duration_s` sang `stitch_scenes_and_mix_audio()` để tổng độ dài video khớp tuyệt đối track audio/SFX.
   - Gắn `sidechaincompress` (auto-duck BGM khi có giọng đọc) vào `_assemble_composer_audio()`.
4. **Kích hoạt CI monorepo & đồng bộ tài liệu (BUG-06, BUG-07):**
   - Tạo `.github/workflows/ci.yml` thống nhất ở root (tự lọc đường dẫn thay đổi cho `worker` và `web`) và xóa 2 file workflow cũ không chạy trong `AI-review-BE/.github/workflows/worker.yml` và `AI-review-FE/.github/workflows/ci.yml`.
   - Cập nhật `AI-review-BE/README.md` theo thương hiệu **CodeCast AI**, đủ 9 template, luồng Cào 2 lần và liên kết monorepo.
5. **Xử lý sạch lỗi tĩnh có sẵn để CI mới xanh 100%:** Thu hẹp kiểu `Mapping[str, Any]` sửa 18 lỗi `pyright` `reportOptionalMemberAccess` trong `worker/m1/crawl/firecrawl.py` và `worker/m1/research/service.py`; chuẩn hóa `ruff format` 5 file cũ.
6. **Bổ sung 4 regression tests trong `tests/test_scene_renderer.py`** cho toàn bộ BUG-01 → BUG-05.

#### Danh sách file đã tạo / chỉnh sửa / xóa
- **Tạo mới:** `.github/workflows/ci.yml`.
- **Xóa:** `AI-review-BE/.github/workflows/worker.yml`, `AI-review-FE/.github/workflows/ci.yml`.
- **Chỉnh sửa:** `AI-review-BE/services/worker/src/worker/render/scene_renderer.py`, `AI-review-BE/services/worker/src/worker/render/modular_composer.py`, `AI-review-BE/services/worker/tests/test_scene_renderer.py`, `AI-review-BE/services/worker/src/worker/m1/crawl/firecrawl.py`, `AI-review-BE/services/worker/src/worker/m1/research/service.py`, `AI-review-BE/services/worker/src/worker/m1/llm/config.py`, `AI-review-BE/services/worker/tests/m1/test_firecrawl.py`, `AI-review-BE/services/worker/tests/m1/test_research.py`, `AI-review-BE/README.md`, `memory.md`.

#### Kết quả kiểm tra
- Backend `ruff check .`: **All checks passed**.
- Backend `ruff format --check .`: **194 files already formatted**.
- Backend `pyright`: **0 errors, 0 warnings, 0 informations**.
- Backend `pytest`: **1490 passed, 10 skipped** (full suite) + **45 passed (10.81s)** sau chỉnh sửa cuối.
- Frontend `corepack pnpm lint`: **0 errors** (2 warning hook cũ); `tsc --noEmit`: **0 lỗi**; `corepack pnpm test`: **41/41 passed**.

#### Backlog nâng cấp để sau
- [ ] Bật GPU encode (`h264_nvenc` trên RTX 3050, fallback `libx264`) & benchmark Playwright `CDPSession`.
- [ ] Refactor `worker/render/ffmpeg.py` (3.164 dòng) thành các module nhỏ.
- [ ] Đóng gói `Dockerfile` + `docker-compose.yml` đa nền tảng.
- [ ] Bundle offline font + GSAP v3 cho `modular_shell.html`.

### 2026-11-29 — Bổ sung mục Nhóm phát triển & Đồng tác giả vào cuối `README.md` và `README.en.md`

#### Đã làm
- Thêm mục **Nhóm phát triển & Đồng tác giả** (`Team & Co-Authors`) vào cuối cả `README.md` và `README.en.md`, ghi nhận đầy đủ cả team cùng xây dựng nền tảng gốc: Nguyễn Hữu Hưng, Hữu Hoàng, Văn Vũ, Quang Thông, Quang Khánh, Hữu Định.

#### Danh sách file đã chỉnh sửa
- `README.md`
- `README.en.md`
- `memory.md`

### 2026-11-29 — Viết lại `README.md` (VI) + `README.en.md` (EN song song) kèm ảnh, GIF & video demo thật

#### Đã làm
- Tạo thư mục `docs/media/` chứa 2 video demo thật (`demo-modular-saas-16x9.mp4`, `demo-stomp-typo-16x9.mp4`), 3 bản xem trước động GIF tối ưu dung lượng (`preview-modular-saas.gif`, `preview-stomp-typo.gif`, `preview-canvas-16x9.gif`) và 2 ảnh khung hình 1280px (`still-modular-saas.png`, `still-stomp-typo.png`), đồng thời liên kết trực tiếp tới bộ demo Canvas `16:9` / `9:16` có sẵn trong `AI-review-FE/public/video-template/s03-centered/`.
- Viết lại hoàn chỉnh `README.md` (Tiếng Việt) và tạo bản song song `README.en.md` (Tiếng Anh) kèm thanh chuyển đổi ngôn ngữ ở đầu trang, badges tech stack, gallery ảnh/GIF/video demo bấm mở MP4 gốc, sơ đồ kiến trúc Mermaid, bảng 4 tiến trình local, bảng 9 template video, cấu trúc monorepo, hướng dẫn cài đặt & CI checks.

#### Danh sách file đã tạo / chỉnh sửa
- Tạo mới: `README.en.md`, `docs/media/demo-modular-saas-16x9.mp4`, `docs/media/demo-stomp-typo-16x9.mp4`, `docs/media/preview-modular-saas.gif`, `docs/media/preview-stomp-typo.gif`, `docs/media/preview-canvas-16x9.gif`, `docs/media/still-modular-saas.png`, `docs/media/still-stomp-typo.png`.
- Chỉnh sửa: `README.md`, `memory.md`.

### 2026-11-29 — Thiết lập quy tắc tác giả & đồng tác giả Git (`gemini-code-assist[bot]` 1 lần duy nhất) trong `GEMINI.md`

#### Đã làm
- Cập nhật mục **Quy tắc tác giả & đồng tác giả Git (Bắt buộc)** trong `GEMINI.md`: giữ mọi `git commit` dưới `Author` của người dùng và chỉ gắn `Co-authored-by: gemini-code-assist[bot] <176961590+gemini-code-assist[bot]@users.noreply.github.com>` đúng 1 lần duy nhất tại commit thiết lập này; các commit sau không tự thêm `Co-authored-by:`.

#### Danh sách file đã chỉnh sửa
- `GEMINI.md`
- `memory.md`

### 2026-11-28 — Tối ưu tốc độ render Modular Scene (memoize `fitText`, tái sử dụng cache font theo worker, FFmpeg `-preset fast -threads 2`) (`commits: perf fitText memoization + perf scene_renderer context/FFmpeg`)

#### Đã làm
- **Memoize `StageUtils.fitText()` (`worker/render/assets/stage_utils.js`):** Cache kết quả cỡ chữ đã co theo `(tag|inlineSize|maxLines|minPx|text)` để chỉ chạy đo layout + binary search 1 lần ở frame đầu cảnh; frame 1..N áp thẳng trong O(1) (triệt tiêu hàng nghìn lần reflow trên video 1.440 frame).
- **Tối ưu `worker/render/scene_renderer.py`:**
  - Giữ 1 `context` dùng chung mỗi worker (vẫn đóng/tạo mới `page` sau từng scene để giải phóng RAM tab) và đổi `wait_until="load"` thay `networkidle`, giúp tái sử dụng HTTP cache Google Fonts thay vì tải lại ở mỗi scene.
  - Chuyển FFmpeg đóng gói scene sang `-preset fast -threads 2` (giữ `crf 18`, `yuv420p`, `timescale 30000`) và JPEG quality 88 để giảm tranh chấp CPU giữa 3 Chromium + 3 FFmpeg chạy song song.

#### Danh sách file đã chỉnh sửa
- `AI-review-BE/services/worker/src/worker/render/assets/stage_utils.js`
- `AI-review-BE/services/worker/src/worker/render/scene_renderer.py`
- `memory.md`

### 2026-11-28 — Sửa lỗi đăng nhập bị đẩy ngược ra `/login` do JWT phình > 8KB (`app_metadata.studio_tx`) (`commit: feat modular scene-based rendering + 14-scene composer + auth/runner fixes`)

#### Đã làm
- **Nguyên nhân:** `AI-review-FE/src/app/api/studio/sync/route.ts` lưu tới 40 giao dịch (`studio_tx`) đầy đủ vào `app_metadata` của Supabase Auth. Vì Supabase nhúng toàn bộ `app_metadata` vào JWT, tài khoản `a@gmail.com` phình lên **7.375 bytes JSON (~10.5KB JWT)**, vượt ngưỡng header 8KB của Kong/Nginx → mọi lệnh `GET /auth/v1/user` sau khi đăng nhập bị Kong trả `400 Bad Request` → FE tự `signOut({ scope: "local" })` và đẩy ngược về `/login`.
- **Khắc phục vĩnh viễn (`sync/route.ts`):** Giảm trần `MAX_TX_PER_USER=10`, cắt gọn `reason <= 64` ký tự, bỏ trường `userId` thừa và ép giới hạn cứng `MAX_TX_JSON_BYTES=1800` qua `compactTransactionsForJwt()` tại mọi điểm ghi `studio_tx`.
- **Khắc phục ngay cho tài khoản hiện tại:** Nén gọn `app_metadata.studio_tx` của `a@gmail.com` trong Supabase Auth local (giữ nguyên 100% số dư token, gói và trạng thái).

#### Danh sách file đã chỉnh sửa
- `AI-review-FE/src/app/api/studio/sync/route.ts`
- `memory.md`

### 2026-11-28 — Sửa `worker.runner` tự thoát khi khởi động do chỉ kiểm tra `FREEMODEL_API_KEY`

#### Đã làm
- Sửa `main()` trong `AI-review-BE/services/worker/src/worker/runner/__main__.py`: kiểm tra API key qua `LLMSettings.from_env(role="extract")` (chấp nhận `LLM_EXTRACT_API_KEY` / `DEEPSEEK_API_KEY` / `FREEMODEL_API_KEY`) thay vì chỉ kiểm `settings.freemodel_api_key`, khắc phục tình trạng Job Runner tắt ngay khi chạy `start-reviewlab.bat` làm các job `video`/`crawl` bị treo `queued`.
- Khởi động lại tiến trình `python -m worker.runner --types crawl,video`.

#### Danh sách file đã chỉnh sửa
- `AI-review-BE/services/worker/src/worker/runner/__main__.py`
- `memory.md`

### 2026-11-28 — Sửa lỗi 503 "bộ sinh script (M2) chưa được cấu hình" khi dùng `DEEPSEEK_API_KEY`

#### Đã làm
- Sửa `get_script_generator()` trong `AI-review-BE/services/worker/src/worker/api/deps.py`: kiểm tra key qua `LLMSettings.from_env()` (nhận đủ `DEEPSEEK_API_KEY` / `LLM_API_KEY` / `FREEMODEL_API_KEY`) thay vì chỉ kiểm `settings.freemodel_api_key`.
- Thêm unit test `test_get_script_generator_accepts_deepseek_api_key` trong `tests/api/test_generate_script.py`.

#### Danh sách file đã chỉnh sửa
- `AI-review-BE/services/worker/src/worker/api/deps.py`
- `AI-review-BE/services/worker/tests/api/test_generate_script.py`
- `memory.md`

### 2026-11-28 — Triển khai Modular / Scene-based Rendering, Alpha Compositing, Fit-Text & Kho 14 Scene chống trùng lặp (`modular-composer`)

#### Đã làm
1. **Pha 1 — Vá lỗi cắt chữ & timestamp clip video:**
   - Vá 2 điểm thiếu `PTS-STARTPTS` (`setpts=0.69*(PTS-STARTPTS)` và `setpts=0.72*(PTS-STARTPTS)`) trong `worker/render/ffmpeg.py`.
   - Tạo `worker/render/assets/stage_utils.js` (`StageUtils.fitText` bằng binary search `font-size` khi `scrollWidth > clientWidth || scrollHeight > clientHeight` + `freezeCssAnimations` chặn CSS `infinite`), nhúng vào cả 4 stage HTML (`kinetic_stage.html`, `modular_saas_stage.html`, `stomp_stage.html`, `swiss_stage.html`).
   - Tạo `worker/render/text_budget.py` khóa cứng giới hạn số từ/ký tự theo khung `9:16` và `16:9` (chèn vào JSON Schema `maxLength`, system prompt và hậu kiểm) cho cả 4 `*_script_gen.py`.
2. **Pha 2 — Lõi render song song theo scene + Alpha Overlay + Scene Cache:**
   - Tạo `worker/render/scene_renderer.py` (`SceneJob`, `compute_scene_frame_ranges`, `compute_scene_cache_key`, `render_scenes_parallel`, `stitch_scenes_and_mix_audio`) và thêm biến cấu hình `RENDER_SCENE_WORKERS`, `RENDER_SCENE_CACHE_ENABLED`, `RENDER_SCENE_CACHE_MAX_MB` vào `worker/settings.py`.
   - Nâng cấp toàn bộ 4 template Motion (`kinetic_promo.py`, `modular_saas.py`, `stomp_typo.py`, `swiss_lab.py`) sang `scene_renderer.py` (giữ nguyên match-cut cặp `minimal_story + brand_intro` và dual-layer transitions).
3. **Pha 3 — Kho 14 Scene dùng chung & Template `modular-composer` (BE + FE):**
   - Tạo `worker/render/assets/modular_shell.html` hỗ trợ 14 module cảnh (`text_punch`, `cursor_pill`, `split_reveal`, `clip_hero_overlay`, `ui_showcase`, `bento_grid`, `typing_box`, `feature_steps`, `clip_demo_overlay`, `bar_chart_pricing`, `wave_metrics`, `stat_counter_cards`, `cta_pulse`, `minimal_domain_outro`), hỗ trợ `transparent_bg` (`omitBackground: true`) và CSS Variables từ `--accent-color`.
   - Tạo `worker/render/scene_registry.py` (thuật toán `pick_non_repeating_scenes` xoay vòng không hoàn lại 2 tầng + lịch sử chống lặp), `worker/render/composer_script_gen.py` và `worker/render/modular_composer.py` (khóa thời lượng theo TTS liền mạch `ContinuousAudio.segments`, hỗ trợ `scene_overrides` & overlay clip `.webm`).
   - Đăng ký `modular-composer` và endpoint `POST /products/{product_id}/composer-script` vào `ffmpeg.py`, `runner/video.py`, `api/schemas.py`, `api/routes.py`, Next.js proxy `AI-review-FE/src/app/api/p1/[...path]/route.ts`, `modular-config.ts`, `studio/model.ts` và `p1-local/flow.tsx`.

#### Danh sách file đã tạo / chỉnh sửa
- **Tạo mới (Backend):** `worker/render/text_budget.py`, `worker/render/assets/stage_utils.js`, `worker/render/scene_renderer.py`, `worker/render/assets/modular_shell.html`, `worker/render/scene_registry.py`, `worker/render/composer_script_gen.py`, `worker/render/modular_composer.py`, `tests/test_scene_renderer.py`.
- **Chỉnh sửa (Backend):** `worker/settings.py`, `worker/render/ffmpeg.py`, `worker/render/kinetic_promo.py`, `worker/render/modular_saas.py`, `worker/render/stomp_typo.py`, `worker/render/swiss_lab.py`, `worker/render/kinetic_script_gen.py`, `worker/render/modular_script_gen.py`, `worker/render/stomp_script_gen.py`, `worker/render/swiss_script_gen.py`, `worker/render/assets/{kinetic,modular_saas,stomp,swiss}_stage.html`, `worker/runner/video.py`, `worker/api/schemas.py`, `worker/api/routes.py`.
- **Chỉnh sửa (Frontend):** `AI-review-FE/src/app/api/p1/[...path]/route.ts`, `AI-review-FE/src/features/p1-local/modular-config.ts`, `AI-review-FE/src/features/studio/model.ts`, `AI-review-FE/src/features/p1-local/flow.tsx`.
- **Root:** `memory.md`.

#### Kết quả kiểm tra
- Backend `ruff check` & `ruff format --check`: **All checks passed (`exit 0`)**.
- Backend `pyright` (toàn bộ module mới + `settings.py`): **0 errors, 0 warnings**.
- Backend `pytest` (`test_scene_renderer.py` gồm Playwright E2E alpha overlay + fitText + Scene Cache, `test_kinetic_promo.py`, `test_settings.py`, `test_routes.py`, `test_video.py`): **81/81 passed (6.31s)**.
- Frontend `tsc --noEmit`: **0 lỗi**; `corepack pnpm test`: **41/41 passed**.

### 2026-11-28 — Căn giữa lại icon thùng rác xóa dự án (`.p1-project-delete`) trên sidebar

#### Đã làm
- Sửa `.studio-app .project-list .p1-project-delete` trong `AI-review-FE/src/app/studio.css`: reset `display: inline-flex; align-items: center; justify-content: center; grid-template-columns: none; gap: 0; padding: 0; min-height: 0` để không còn thừa hưởng lưới 3 cột + padding từ `.project-list button` làm lệch icon `<Trash2>` về mép phải.

#### Danh sách file đã chỉnh sửa
- `AI-review-FE/src/app/studio.css`
- `memory.md`

### 2026-11-28 — Thêm tính năng dừng/hủy dự án đang chạy (BE `POST /jobs/{id}/cancel` + Proxy + nút "Dừng" trên FE) & gỡ kẹt job `8cb2c22d` (`commit: feat dual DeepSeek keys + job cancel UI/API + composer strip fix`)

#### Đã làm
1. **Gỡ kẹt ngay job `8cb2c22d-e18f-4985-91b5-72cdff8629ff` (`https://qldt.ute.udn.vn`):** Chuyển trạng thái trong DB Supabase local từ `running` sang `failed` (`Đã dừng bởi người dùng`).
2. **Backend (`worker/api/routes.py`, `worker/runner/runner.py`):**
   - Thêm endpoint `POST /jobs/{job_id}/cancel` cho phép chủ sở hữu dừng ngay job `queued`/`running` (đánh dấu `failed` + `"Đã dừng bởi người dùng"`).
   - Thêm kiểm tra `_is_cancelled(job_id)` trong `JobRunner` để runner không tự retry hoặc ghi đè lại `completed` sau khi người dùng đã bấm dừng.
3. **Frontend Proxy & UI (`route.ts`, `flow.tsx`, `local-p1.css`):**
   - Mở route `jobs/<uuid>/cancel` trong proxy `/api/p1/[...path]/route.ts`.
   - Nâng cấp `waitForJob` hỗ trợ `AbortSignal` (`RunCancelledError`) và thêm `stopActiveRun()` để hủy polling ngay lập tức + gọi API cancel job + xóa `crawlJobId`/`videoJobId` đang chờ.
   - Gắn nút **Dừng** (biểu tượng `Square` đỏ nổi bật) ngay trên khung tiến độ Automation (`Đang tạo…`) và trên màn hình chờ thu thập thủ công (`Dừng thu thập`).

#### Danh sách file đã chỉnh sửa
- `AI-review-BE/services/worker/src/worker/api/routes.py`
- `AI-review-BE/services/worker/src/worker/runner/runner.py`
- `AI-review-FE/src/app/api/p1/[...path]/route.ts`
- `AI-review-FE/src/features/p1-local/flow.tsx`
- `AI-review-FE/src/features/p1-local/local-p1.css`
- `memory.md`

#### Kết quả kiểm tra
- Backend `ruff check`: **All checks passed (`exit 0`)**.
- Backend `pytest` (`tests/api/test_routes.py` + `tests/runner`): **95/95 passed**; (`test_llm.py`, `test_research.py`): **28/28 passed**.
- Frontend `tsc --noEmit`: **0 lỗi**.

### 2026-11-28 — Sửa vỡ layout thanh cấu hình trên của khung chat Composer khi chọn Kinetic Promo + Giọng đọc + Nhạc

#### Đã làm
1. **CSS (`AI-review-FE/src/app/studio.css`):** Giữ nguyên kiểu dáng `width: fit-content` lệch trái ban đầu của `.composer-top-strip` và giữ nguyên vị trí nhãn `525 token` ngay cạnh mục cuối; đặt `flex-wrap: nowrap` trên desktop (wrap chỉ ở mobile `<= 640px`) kết hợp `max-width: 155px; overflow: hidden; text-overflow: ellipsis` cho `<select>` bên trong để ẩn gọn phần chữ dài thừa thay vì đẩy rớt dòng.
2. **JSX (`creator.tsx`, `flow.tsx`):** Rút gọn nhãn option `"Nhạc + SFX (không giọng đọc)"` → `"Nhạc + SFX"` để giảm bề rộng thừa của dropdown `Âm thanh`.

#### Danh sách file đã chỉnh sửa
- `AI-review-FE/src/app/studio.css`
- `AI-review-FE/src/features/studio/creator.tsx`
- `AI-review-FE/src/features/p1-local/flow.tsx`
- `memory.md`

#### Kết quả kiểm tra
- Frontend `tsc --noEmit`: **0 lỗi**.

### 2026-11-28 — Hỗ trợ 2 key DeepSeek tách biệt (`DEEPSEEK_API_KEY` cho M2 chính hãng + `LLM_EXTRACT_API_KEY` PGS Grove 0đ cho M1)

#### Đã làm
1. Cập nhật `LLMSettings.from_env` (`worker/m1/llm/config.py`) hỗ trợ đọc `LLM_<ROLE>_API_KEY` (vd. `LLM_EXTRACT_API_KEY`) ưu tiên theo role, và đọc `DEEPSEEK_API_KEY` khi `base_url` trỏ tới `api.deepseek.com` (fallback về `LLM_API_KEY` / `FREEMODEL_API_KEY`).
2. Cập nhật thông báo lỗi thiếu key trong `OpenAICompatibleTransport` (`worker/m1/llm/openai_compatible.py`) và ghi chú trong `.env.example`.
3. Mở sẵn dòng `DEEPSEEK_API_KEY=` (dòng 4) trong `AI-review-BE/services/worker/.env` cho M2 (`deepseek-flash` @ `https://api.deepseek.com/v1`), đồng thời giữ key PGS Grove 0đ ở `LLM_EXTRACT_API_KEY` (dòng 15) cho M1.
4. Thêm unit test `test_dual_deepseek_keys_separate_m2_official_and_m1_extract` trong `tests/m1/test_llm.py`.

#### Danh sách file đã chỉnh sửa
- `AI-review-BE/services/worker/src/worker/m1/llm/config.py`
- `AI-review-BE/services/worker/src/worker/m1/llm/openai_compatible.py`
- `AI-review-BE/services/worker/tests/m1/test_llm.py`
- `AI-review-BE/services/worker/.env.example`
- `AI-review-BE/services/worker/.env` *(gitignored)*
- `memory.md`

#### Kết quả kiểm tra
- `ruff check` (`worker/m1/llm`, `tests/m1/test_llm.py`): **All checks passed (`exit 0`)**.
- `pytest` (`test_llm.py`, `test_research.py`): **28/28 passed**.

### 2026-11-28 — Gỡ `GEMINI_API_KEY` và chuyển toàn bộ LLM (M1 + M2 + Design + Motion) sang DeepSeek (PGS Grove)

#### Đã làm
1. Gỡ bỏ `GEMINI_API_KEY` trong `AI-review-BE/services/worker/.env` (để trống).
2. Chuyển cấu hình LLM mặc định (`LLM_PROVIDER=freemodel`, `LLM_MODEL=deepseek-v4.1-flash-1017`, `LLM_BASE_URL=https://api.pgsgrove.com/v1`, `LLM_MAX_OUTPUT_TOKENS=32768`) dùng chung `FREEMODEL_API_KEY` (PGS Grove) cho toàn bộ pipeline thay vì trả phí Gemini mỗi video.
3. Giữ nguyên `TAVILY_API_KEY`, `FIRECRAWL_API_KEY`, `ELEVENLABS_API_KEY` và cấu hình Supabase local.

#### Danh sách file đã chỉnh sửa
- `AI-review-BE/services/worker/.env` *(gitignored)*
- `memory.md`

### 2026-11-28 — Sửa Automation nhảy sang đăng nhập thủ công & mở rộng Firecrawl fallback toàn diện cho Crawl + Ảnh Lần 1 (`commit: feat Tavily + Firecrawl fallback + Automation crawl flow`)

#### Đã làm
1. **Frontend (`AI-review-FE/src/features/p1-local/flow.tsx`):**
   - Gỡ bỏ kiểm tra `/discovery/preflight` tự động nhảy sang màn hình đăng nhập thủ công ở `runAutomationPipeline` (chế độ **Automation**) và ở `start()` khi chọn **Trang công khai**.
   - Màn hình **Đăng nhập website sản phẩm** giờ chỉ mở khi người dùng chủ động chọn **Thủ công + Cần đăng nhập** (`discoveryMode === "authenticated" || manualLogin`).
2. **Backend Firecrawl fallback toàn diện (`worker/m1/crawl/firecrawl.py`, `worker/runner/steps.py`, `worker/m1/crawl/__main__.py`):**
   - Mở rộng `_should_fallback_to_firecrawl` để cứu cả trang bị Crawl4AI trả HTTP `403`/`429`/`5xx`, `success=False`, hoặc trang trắng (`< min_home_chars`), vẫn bỏ qua `401`/`404`/`410`/`login_redirect`.
   - Thêm `should_retry_crawl_with_firecrawl` + `crawl_site_with_firecrawl` trong `Crawl4AICrawlStep` và CLI để cứu toàn bộ job nếu `crawl_product` dừng sớm vì `WAF_CHALLENGE` / `ROBOTS_UNAVAILABLE` / `NO_CONTENT` / `HOME_UNREACHABLE` (vẫn tôn trọng `ROBOTS_DISALLOW`).
   - Thêm `capture_screenshots_with_firecrawl` trong `HomepageCaptureStep`: nếu Playwright chụp ảnh trang chủ lỗi/403/trắng, tự gọi Firecrawl full-page screenshot (1 credit) và cắt thành 3 khung 16:9 (`top`, `middle`, `bottom`) để Automation không bị dừng ở bước kiểm tra ảnh.
3. **Unit test (`tests/m1/test_firecrawl.py`):** Bổ sung test cho `403` rescue, `crawl_site_with_firecrawl` (tôn trọng trần `FIRECRAWL_MAX_PAGES` & `ROBOTS_DISALLOW`) và `capture_screenshots_with_firecrawl`.

#### Danh sách file đã chỉnh sửa
- `AI-review-FE/src/features/p1-local/flow.tsx`
- `AI-review-BE/services/worker/src/worker/m1/crawl/firecrawl.py`
- `AI-review-BE/services/worker/src/worker/runner/steps.py`
- `AI-review-BE/services/worker/src/worker/m1/crawl/__main__.py`
- `AI-review-BE/services/worker/tests/m1/test_firecrawl.py`
- `memory.md`

#### Kết quả kiểm tra
- Backend `ruff check`: **All checks passed (`exit 0`)**.
- Backend `pytest` (`test_firecrawl.py`, `test_service.py`, `test_research.py`, `test_steps.py`): **65/65 passed**.
- Frontend `tsc --noEmit`: **0 lỗi**.

### 2026-11-28 — Cài đặt `.venv` worker & `node_modules` FE cho `CodeCast AI` để chạy `start-reviewlab.bat`

#### Đã làm
1. Chạy `uv sync --frozen --link-mode copy` trong `AI-review-BE/services/worker` → tạo `.venv` (CPython 3.12.12, cài đủ 121 packages).
2. Chạy `corepack pnpm install --frozen-lockfile` trong `AI-review-FE` → cài đủ 584 packages vào `node_modules` (đã xác nhận có sẵn `.env.local`).
3. Chạy smoke test import `worker.main`, `worker.runner`, `worker.m1.crawl.firecrawl`, `worker.m1.research` bằng đúng môi trường của `start-reviewlab.bat` → **OK** (`AI Review Content Factory — Worker`).

#### Danh sách file đã cập nhật
- `memory.md` *(và tạo môi trường local `.venv` + `node_modules`, gitignored)*.

### 2026-11-28 — Gắn Firecrawl fallback (`/v2/scrape`) cho Crawl Lần 1 & mở chỗ nhập `FIRECRAWL_API_KEY`

#### Đã làm
1. **Tạo adapter Firecrawl fallback cho M1 Crawl (`worker/m1/crawl/firecrawl.py`):**
   - Triển khai `FirecrawlConfig`, `load_firecrawl_config`, `firecrawl_configured`, `FirecrawlFetcher` (`POST https://api.firecrawl.dev/v2/scrape`, `formats=["markdown", "links"]`, dùng sẵn `httpx`), `FallbackPageFetcher` và `wrap_with_firecrawl_fallback`.
   - Giữ **Crawl4AI cục bộ** chạy chính (0 đồng); chỉ gọi Firecrawl khi trang lỗi render/timeout (`success=False`), lỗi `5xx`, hoặc trang trắng/thiếu nội dung (`< min_home_chars`).
   - Bỏ qua Firecrawl với `404`/`410`, `login_redirect`, `401`/`403`/`429` và dấu hiệu thử thách/bot; giữ nguyên kiểm tra `robots.txt`; đặt trần `FIRECRAWL_MAX_PAGES` (mặc định `10` trang/job) để tiết kiệm credit Free.
2. **Gắn vào toàn bộ điểm chạy Crawl4AI:**
   - `Crawl4AICrawlStep.__call__` trong `worker/runner/steps.py`.
   - CLI `worker/m1/crawl/__main__.py`.
3. **Mở chỗ nhập API key:** Thêm `FIRECRAWL_API_KEY=` ở dòng 23 của `AI-review-BE/services/worker/.env` (gitignored) và ghi chú đầy đủ trong `AI-review-BE/services/worker/.env.example`.

#### Danh sách file đã tạo / chỉnh sửa
- Tạo mới: `AI-review-BE/services/worker/src/worker/m1/crawl/firecrawl.py`, `AI-review-BE/services/worker/tests/m1/test_firecrawl.py`.
- Chỉnh sửa: `AI-review-BE/services/worker/src/worker/runner/steps.py`, `AI-review-BE/services/worker/src/worker/m1/crawl/__main__.py`, `AI-review-BE/services/worker/.env.example`, `AI-review-BE/services/worker/.env` *(gitignored)*, `memory.md`.

#### Kết quả kiểm tra
- `ruff check` (`worker/m1/crawl`, `worker/runner/steps.py`, `tests/m1/test_firecrawl.py`): **All checks passed (`exit 0`)**.
- `pytest` (`test_firecrawl.py`, `test_service.py`, `test_research.py`, `test_steps.py`): **63/63 passed**.

#### Việc còn mở
- [ ] Người dùng dán `FIRECRAWL_API_KEY=fc-...` vào dòng 23 của `AI-review-BE/services/worker/.env` (cùng `TAVILY_API_KEY` ở dòng 17 và `GEMINI_API_KEY` ở dòng 4).

### 2026-11-28 — Tích hợp Tavily API (`/search` + `/extract`) cho Research Lần 2 & mở chỗ nhập `TAVILY_API_KEY`

#### Đã làm
1. **Đánh giá độ phù hợp của Tavily API với CodeCast AI:** Xác nhận Tavily không thay LLM bóc JSON PKB (DeepSeek) mà thay thế/nâng cấp lớp thu thập web (DuckDuckGo HTML + `httpx`) ở Research Lần 2 với chi phí 1–2 credits/sản phẩm (gói Free 1.000 credits/tháng).
2. **Tích hợp Tavily trong `worker/m1/research/service.py` (không thêm dependency ngoài, dùng sẵn `httpx`):**
   - Đọc `TAVILY_API_KEY`, `TAVILY_SEARCH_DEPTH` (`basic`/`advanced`), `TAVILY_EXTRACT_DEPTH` (`basic`/`advanced`), `TAVILY_BASE_URL` (mặc định `https://api.tavily.com`). Export thêm helper `tavily_configured()`.
   - Khi có `TAVILY_API_KEY`: gộp batch tối đa 5 `research_urls` vào 1 request `POST /extract` (`format="markdown"`), và dùng `POST /search` (`include_raw_content=True`) để tận dụng luôn nội dung sạch của top kết quả mà không tốn thêm lượt fetch/credit.
   - Gắn nhãn nguồn minh bạch (`https://tavily.com/search?q=...`, `Web Research (Tavily): ...`) và bổ sung trường `report["search_provider"]` (`tavily` | `duckduckgo` | `custom` | `none`).
   - Tự động fallback an toàn về DuckDuckGo HTML + `httpx` khi chưa có key, hết quota (`429`) hoặc lỗi mạng; không bao giờ rò rỉ API key vào warning/log.
3. **Mở chỗ nhập API key:** Thêm mục `TAVILY_API_KEY=` ở dòng 17 trong `AI-review-BE/services/worker/.env` (gitignored) và ghi chú đầy đủ vào `AI-review-BE/services/worker/.env.example`.

#### Danh sách file đã chỉnh sửa
- `AI-review-BE/services/worker/src/worker/m1/research/service.py`
- `AI-review-BE/services/worker/src/worker/m1/research/__init__.py`
- `AI-review-BE/services/worker/tests/m1/test_research.py`
- `AI-review-BE/services/worker/.env.example`
- `AI-review-BE/services/worker/.env` *(gitignored)*
- `memory.md`

#### Kết quả kiểm tra
- `ruff check` (`worker/m1/research`, `tests/m1/test_research.py`): **All checks passed (`exit 0`)**.
- `pytest` (`test_research.py` gồm 3 test Tavily mới + `test_routes.py`): **42/42 passed**.

#### Việc còn mở
- [ ] Người dùng dán `TAVILY_API_KEY=tvly-...` vào dòng 17 của `AI-review-BE/services/worker/.env` (và `GEMINI_API_KEY` ở dòng 4).

### 2026-11-28 — Cập nhật 1 dòng ghi chú `memory.md` trong `README.md` (`commit: docs`, co-authored với `shubh2294`)
- Bổ sung 1 dòng liệt kê `memory.md` trong mục Structure của `README.md` (kèm trailer `Co-authored-by: shubh2294 <shubhammishra98@gmail.com>`).

### 2026-11-28 — Chuyển Dual-LLM (DeepSeek M1 + Gemini 3.8 Flash M2), đối chiếu chi phí/billing & thêm tính năng Research 2 lần (`commit: feat dual-LLM + two-pass research`)

#### Đã làm
1. **Rà soát toàn bộ dự án & tài liệu `.md`:** Đọc `README.md`, `SYSTEM-OVERVIEW.md`, `LOCAL-SETUP.md`, `AI-review-BE/README.md`, `CLAUDE.md`, `ADR-0002`, `system-status-2026-11-26.md`, `AI-review-FE/README.md`, `CLAUDE.md`.
2. **Tách cấu hình Dual-LLM (M1 Research vs M2 Viết nội dung):**
   - Hỗ trợ `LLMSettings.from_env(role="extract")` đọc ưu tiên nhóm biến `LLM_EXTRACT_*` (fallback về `LLM_*`).
   - Cấu hình `.env`: giữ DeepSeek (`deepseek-v4.1-flash-1017` qua `https://api.pgsgrove.com/v1`) cho M1 Research/Extract; đặt `gemini-3.8-flash` (`LLM_MAX_OUTPUT_TOKENS=32768`) cho viết kịch bản/design/motion; mở sẵn `GEMINI_API_KEY=` để điền key.
   - Bổ sung bảng giá `gemini-3.8-flash` (`0.75 / 3.75`) và `gemini-4-hydrogen` (`1.50 / 7.50`) vào `MODEL_PRICES`; tự bỏ `temperature` cho `gemini-3.8-*` và `gemini-4-*` trong `GeminiTransport`.
3. **Kiểm tra Google Cloud Billing & Google AI Studio qua trình duyệt:**
   - Xác nhận credit Free Trial ~\$300 cũ đã `Expired`, khoản \$10 người dùng nạp nằm ở ví `Prepay - AI Studio` trên `My Billing Account` gắn project `mona` (`Tier 1`).
   - Tính toán & so sánh chi phí thực tế cho 100 video giữa DeepSeek V4.1 Flash, `gemini-3.5-flash-lite`, `gemini-3.8-flash`, `gemini-4-hydrogen` và `gemini-3.1-pro-preview`.
4. **Triển khai tính năng Research 2 lần (BE + FE) ưu tiên dữ liệu cào trực tiếp từ máy:**
   - Tạo module `worker/m1/research/` với `gather_research_docs`, `analyze_pkb_gaps`, `merge_direct_priority`, `research_enrich_pkb`.
   - Tích hợp chạy tự động Lần 2 trong `JobRunner._run_crawl_job` (khi `enable_research=true`) và thêm endpoint `POST /products/{product_id}/pkb/{version}/research`.
   - Cập nhật proxy FE `/api/p1/[...path]/route.ts`, state session `sessions.ts`, giao diện 3 bước Intake/Crawl/PKB trong `flow.tsx` và styles trong `local-p1.css`.
5. **Tạo `memory.md` & Workspace Rule `GEMINI.md`:** Thiết lập file ghi nhớ dài hạn, liên kết từ `README.md`, và tạo rule `GEMINI.md` ở gốc dự án để mọi phiên Antigravity mới tự động đọc đầu phiên, cập nhật cuối mỗi tác vụ và cập nhật + stage chung `memory.md` mỗi lần `git commit`.

#### Danh sách file đã tạo / chỉnh sửa
- **Backend (`AI-review-BE/services/worker/`):**
  - Tạo mới: `src/worker/m1/research/__init__.py`, `src/worker/m1/research/service.py`, `tests/m1/test_research.py`.
  - Chỉnh sửa: `src/worker/m1/llm/config.py`, `src/worker/m1/llm/__init__.py`, `src/worker/m1/llm/gemini.py`, `src/worker/m1/extract/__main__.py`, `src/worker/runner/steps.py`, `src/worker/runner/__main__.py`, `src/worker/runner/runner.py`, `src/worker/api/schemas.py`, `src/worker/api/routes.py`, `tests/m1/test_llm.py`, `tests/runner/test_steps.py`, `.env` *(gitignored)*.
- **Frontend (`AI-review-FE/`):**
  - Chỉnh sửa: `src/app/api/p1/[...path]/route.ts`, `src/features/p1-local/sessions.ts`, `src/features/p1-local/flow.tsx`, `src/features/p1-local/local-p1.css`.
- **Root:**
  - Tạo mới: `memory.md`, `GEMINI.md`.
  - Chỉnh sửa: `README.md`.

#### Kết quả kiểm tra
- Backend `ruff check`: **All checks passed (`exit 0`)**.
- Backend `pytest` (`test_research.py`, `test_llm.py`, `test_settings.py`, `test_steps.py`, `test_routes.py`, `test_gemini_generator.py`): **87/87 passed**.
- Frontend TypeScript/JSX diagnostics (`route.ts`, `sessions.ts`, `flow.tsx`): **0 lỗi**.

#### Việc còn mở / Gợi ý phiên tiếp theo
- [ ] Người dùng dán `GEMINI_API_KEY` vào `AI-review-BE/services/worker/.env` (dòng 4).
- [ ] Cài dependencies cục bộ (`.venv` & `node_modules`) trong thư mục `CodeCast AI` và chạy test E2E thật 1 URL qua luồng Cào 2 lần.
- [ ] *(Tùy chọn)* Nếu sau này muốn đổi viết kịch bản sang `gemini-4-hydrogen`, thêm `LLM_THINKING_LEVEL` (`low`/`medium`) vào `config.py` + `gemini.py` để kiểm soát chi phí thinking token.
