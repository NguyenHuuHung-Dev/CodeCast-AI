# CodeCast AI — Tài liệu Tổng quan Hệ thống & Bàn giao Nghiên cứu

> **Mục đích tài liệu:** Mô tả đầy đủ hiện trạng thực tế của mã nguồn **CodeCast AI** (tách từ `AI-review-BE` + `AI-review-FE` vào ngày 28/11/2026) để dùng làm **ngữ cảnh chuẩn (handoff context)** khi bắt đầu các phiên làm việc / phiên chat AI mới.
>
> **Lưu ý quan trọng:** Một số tài liệu cũ như `LOCAL-SETUP.md` hay các file đời đầu trong `AI-review-BE/docs/` được viết từ giai đoạn scaffold (tháng 10/2026) nên đã lỗi thời so với code thực tế. **Hãy ưu tiên tài liệu này và kiểm chứng trực tiếp bằng mã nguồn.**

---

## 1. Tổng quan Kiến trúc Hệ thống

**CodeCast AI** là hệ thống tự động biến một **URL sản phẩm (SaaS / Web App / AI Tool)** thành **video review hoặc promo ngắn (9:16 & 16:9, 720p/1080p)** có dữ liệu kiểm chứng, ảnh/clip chụp màn hình thật từ website, kịch bản AI, giọng đọc TTS hoặc nhạc nền đồng bộ nhịp beat + SFX.

### Cấu trúc thư mục Monorepo

```text
CodeCast AI/
├── AI-review-BE/                  # Backend Python (FastAPI + Job Runner + Render Engine) & Supabase
│   ├── services/worker/src/worker/
│   │   ├── main.py                # FastAPI entrypoint (cổng 8000)
│   │   ├── settings.py            # Cấu hình đọc từ .env
│   │   ├── api/                   # REST routes, Supabase PostgREST client, Local JSON DB, Storage
│   │   ├── auth/                  # Trình duyệt đăng nhập thủ công cho site yêu cầu login
│   │   ├── m1/                    # Module 1: Crawl4AI, Extract PKB v0.3, LLM adapters
│   │   ├── m2/                    # Module 2: Sinh & sửa kịch bản tiếng Việt có kiểm chứng fact
│   │   ├── runner/                # Tiến trình chạy nền xử lý hàng đợi job crawl & video
│   │   ├── render/                # Bộ 8 template video, TTS, SFX/BGM, ElevenLabs, Anti-Repetition
│   │   ├── produce/               # Pipeline legacy/song song (HyperFrames + VieNeu TTS)
│   │   └── demo/                  # CLI phụ trợ tự quay clip thao tác bằng Playwright + OpenAI
│   ├── supabase/migrations/       # Schema Postgres, RLS, RPCs & Storage buckets
│   └── docs/                      # Specs, ADR, báo cáo kiểm thử & contract JSON schema
├── AI-review-FE/                  # Frontend Next.js 16 + React 19 + TypeScript + Tailwind 4 + shadcn/ui
│   └── src/
│       ├── app/                   # App Router pages & API Route Handlers (/api/p1/*, /api/studio/sync)
│       ├── features/p1-local/     # Creator Studio 6 bước, Automation 3D wave, cấu hình 8 template
│       ├── features/studio/       # Quản trị Admin (users, plans, tokens, PKB) & đồng bộ gói/token
│       ├── features/auth/         # Supabase Auth + phân quyền creator / admin
│       └── features/marketing/    # Landing page, bảng giá, giới thiệu (song ngữ VI/EN, sáng/tối)
├── start-reviewlab.bat            # Script khởi động nhanh toàn bộ hệ thống trên Windows
├── stop-reviewlab.bat             # Script dừng nhanh FE, Worker API và Job Runner
├── SYSTEM-OVERVIEW.md             # Tài liệu này
└── README.md
```

### Kiến trúc tiến trình khi chạy Local

Hệ thống gồm **4 thành phần chạy song song**:
1. **Supabase Local (Docker — cổng `54321`, Studio `54323`)**: Cung cấp Postgres + RLS, Supabase Auth (JWT), và Supabase Storage (`crawl-assets`, `rendered-videos`). *(Có thể bỏ qua nếu chạy chế độ `LOCAL_P1_MODE=1`, nhưng `/login` cần Supabase).*
2. **Backend Worker API (`FastAPI` / `uvicorn` — cổng `8000`)**: Tiếp nhận HTTP request từ FE, tạo bản ghi `products`, `generation_jobs`, sinh kịch bản đồng bộ, gợi ý thiết kế, phát luồng video MP4 và ảnh/clip crawl.
3. **Backend Job Runner (`python -m worker.runner --types crawl,video`)**: Tiến trình tách riêng, liên tục poll bảng `generation_jobs` (trạng thái `queued`) để thực thi các tác vụ nặng: cào web, chụp/quay màn hình, trích xuất PKB, và render video MP4.
4. **Frontend Web App (`Next.js 16` — cổng `3000`)**: Giao diện Landing, Studio Creator và Admin. Mọi lời gọi P1 từ trình duyệt đi qua Next.js Server Proxy `/api/p1/[...path]` để tránh lộ `N8N_SERVICE_TOKEN` và hỗ trợ streaming HTTP `Range`.

---

## 2. Luồng hoạt động End-to-End (E2E)

Tại Creator Studio (`/creator/create`), hệ thống hỗ trợ **2 chế độ làm việc**:

### A. Chế độ Automation (1 chạm từ URL → MP4)
1. Người dùng nhập **URL sản phẩm**, chọn **Template**, **Tỉ lệ** (`9:16` / `16:9`), **Độ phân giải** (`1080p` / `720p`), **Thời lượng**, **Giọng đọc** (với template có voiceover).
2. FE kiểm tra số dư token (tính theo `Template × Thời lượng × Chất lượng`) và **trừ token** qua `/api/studio/sync` trước khi chạy.
3. Tạo hoặc tái sử dụng `product` (`POST /products` / `GET /products/by-url`).
4. **Preflight** (`POST /products/{id}/discovery/preflight`): kiểm tra xem trang có bắt đăng nhập không. Nếu có, cho phép mở cửa sổ trình duyệt đăng nhập local.
5. Tạo **Crawl Job** (`POST /products/{id}/crawl`) → Job Runner cào văn bản + chụp/quay giao diện + gọi LLM trích xuất **PKB v0.3** → tự động duyệt PKB.
6. **Sinh kịch bản**:
   - Với 4 template Canvas (`offset-shadow`, `offset-shadow-lite`, `social-media`, `review-pro`): gọi `POST /products/{id}/scripts/generate` (M2 chuẩn) → tự duyệt script → gọi `POST /products/{id}/scripts/{r}/design-suggest` để trích màu thương hiệu website thật + chọn phương án chống lặp (`p1_variation`).
   - Với 4 template Motion (`kinetic-promo`, `modular-saas`, `stomp-typo`, `swiss-lab`): vẫn tạo/duyệt script chuẩn làm anchor job, đồng thời gọi endpoint kịch bản motion chuyên biệt (`kinetic-script`, `modular-script`, `stomp-script`, `swiss-script`) có trích màu thương hiệu + lịch sử chống lặp.
7. Tạo **Video Job** (`POST /products/{id}/videos`) → Job Runner tải/đọc ảnh chụp màn hình, tổng hợp âm thanh (TTS / ElevenLabs SFX / BGM), render MP4, chạy QA, upload lên Supabase Storage và trả kết quả.
8. FE hiển thị tiến độ bằng lưới 3D wave (`wave-3d.tsx`), sau khi xong phát trực tiếp video qua `/api/p1/jobs/{id}/video`.

### B. Chế độ Thủ công (Studio 6 bước)
Người dùng kiểm soát và chỉnh sửa từng công đoạn tại `/creator/create`:
1. **Bước 1 — Nguồn sản phẩm:** Nhập URL, preflight, đăng nhập trình duyệt (nếu cần), nhập ghi chú owner / sở thích sáng tạo.
2. **Bước 2 — Quét web & Tư liệu:** Xem danh sách ảnh chụp từng section và clip thao tác thu được, chọn/bỏ các asset được phép đưa vào video.
3. **Bước 3 — Product Knowledge Base (PKB):** Kiểm tra fact đã trích xuất, cảnh báo xung đột giá/evidence, chỉnh sửa tên/mô tả (`POST .../pkb/{v}/revise` tạo version mới) và duyệt PKB (`review`).
4. **Bước 4 — Kịch bản:** Sinh kịch bản M2, xem lại từng cảnh, chỉnh sửa lời đọc/tiêu đề và duyệt kịch bản.
5. **Bước 5 — Giao diện & Live Preview:** Studio 2 cột với Live Preview cố định, chọn 1 trong 8 template, bảng màu, chuyển cảnh, kiểu phụ đề, giọng đọc, BGM/SFX, hoặc kịch bản motion chi tiết (có 3D carousel media picker cho `swiss-lab`).
6. **Bước 6 — Xuất MP4 & Lịch sử:** Đẩy job render, theo dõi trạng thái, xem/tải MP4; tất cả video đã tạo của sản phẩm được lưu chung theo lịch sử dự án.

---

## 3. Cách cào dữ liệu & Thu thập tư liệu (Module 1)

### 3.1. Cào văn bản website (`worker/m1/crawl/`)
- **Công cụ:** `Crawl4AI == 0.9.4` + Playwright Chromium.
- **Quy trình (`crawl/service.py`):**
  1. Chuẩn hóa URL (`normalize_product_url`), kiểm tra **`robots.txt`** của host gốc (nếu bị `Disallow` hoặc gặp WAF challenge ở trang chủ thì dừng và báo lỗi mã rõ ràng).
  2. Quét `sitemap.xml` để lấy danh sách URL ứng viên.
  3. Mở trang chủ trước, thu thập internal links, đưa vào hàng đợi ưu tiên **Frontier** (`discover.py`) chấm điểm theo loại trang (`pricing`, `features`, `docs`, `faq`, `about`, `other`...).
  4. Cào tối đa `M1_CRAWL_MAX_PAGES` (mặc định `30`), chạy song song `M1_CRAWL_CONCURRENCY=3` nhưng bộ **Throttle** luôn ép `≤ 1 request/giây/host`.
  5. Chế độ thông minh: `M1_CRAWL_TEXT_MODE=1` (bỏ tải ảnh/font cho nhanh), `M1_CRAWL_WAIT_STABLE=1` (chờ text ổn định thay vì sleep cứng), lọc trùng ngôn ngữ theo `M1_CRAWL_LANGUAGES=en,vi`.
  6. Khử trùng nội dung bằng `content_hash` trên `raw_markdown`. Lưu cả `raw_markdown` và `fit_markdown` vào `LocalPageStore` (`data/pages/<job_id>/`). **Lưu ý:** Đã có bản vá tự fallback sang `raw_markdown` khi `fit_markdown` rỗng (hay gặp trên các trang ASPX cũ).

### 3.2. Xử lý website yêu cầu đăng nhập (`worker/auth/browser.py`)
- Endpoint `POST /products/{id}/discovery/preflight` mở thử URL bằng Chromium để phát hiện form đăng nhập (`input[type=password]`, redirect login, HTTP 401/403).
- Nếu cần đăng nhập, người dùng bấm mở cửa sổ Chromium thật trên máy local (`POST /products/{id}/login/browser`), tự đăng nhập bằng tay, rồi bấm hoàn tất (`POST /products/{id}/login/finish`).
- Hệ thống lưu cookie/session vào `data/local-p1/auth/<product_id>/storage_state.json` (và có thể lưu kèm `authenticated-page.txt` / `captured-media/`) để tái sử dụng cho bước cào và chụp ảnh. **Không bao giờ gửi mật khẩu cho AI.**
- **Bắt buộc cấu hình:** Chỉ hoạt động khi bật `ALLOW_LOCAL_LOGIN_BROWSER=1` hoặc `LOCAL_P1_MODE=1`.

### 3.3. Chụp ảnh & Quay clip giao diện thật (`HomepageCaptureStep` trong `worker/runner/steps.py`)
- Dùng Playwright Chromium headless độ phân giải `1280×720`.
- **An toàn & vệ sinh giao diện:**
  - Tự bấm đóng các popup cookie phổ biến (`_dismiss_cookies`).
  - Tiêm CSS bảo mật (`_PRIVACY_CSS`) tự động **làm mờ (`blur(10px)`)** các phần tử `input`, `textarea`, `[data-private]`, `avatar`, `email` để tránh lộ dữ liệu cá nhân trong video.
  - Chặn mọi liên kết nguy hiểm (`logout`, `delete`, `checkout`, `payment`, `buy`, `cart`, `mua`, `thanh toán`).
- **Tư liệu thu về:**
  1. **Ảnh chụp trang chủ:** 3 vị trí (`top`, `middle`, `bottom`) + dò tìm riêng section **Bảng giá (`pricing`)** và **Tính năng (`features`)**.
  2. **Ảnh chụp trang con:** Tự chọn tối đa **4 link nội bộ** có điểm ưu tiên cao nhất (`pricing`, `feature`, `product`, `demo`, `dashboard`, `about`...).
  3. **Kiểm định ảnh:** Loại bỏ ảnh trắng/trơn (`ImageStat` variance `< 4`) và ảnh trùng (SHA-256). Mỗi ảnh đều được đọc text đang hiển thị trong viewport (`_viewport_text`) và gắn nhãn ngữ nghĩa (`classify_section`: `hero`, `pricing`, `features`, `footer`...).
  4. **Clip thao tác WebM:** Mở context có `record_video_dir`, gắn con trỏ tròn màu tím giả lập (`#__p1_agent_cursor`), cuộn mượt tối đa 42% chiều cao trang chủ (`browser-agent-guided.webm`). Nếu phát hiện trang/vùng bảng giá thì quay thêm `browser-agent-pricing.webm`.
- Toàn bộ asset được upload lên Supabase Storage bucket `crawl-assets` (nếu cấu hình Storage) để dùng lâu dài ngay cả khi xóa file cục bộ.

### 3.4. Trích xuất Product Knowledge Base — PKB v0.3 (`worker/m1/extract/service.py`)
- **Đầu vào:** Chọn top 10 trang điểm cao nhất (`ExtractSettings.top_pages=10`). Riêng trang loại `pricing` **luôn dùng `raw_markdown`** vì `fit_markdown` dễ làm rớt thẻ bảng giá.
- **1 lời gọi LLM Structured Output** theo schema `PKBExtract`:
  - Hỗ trợ 3 provider qua `LLM_PROVIDER`:
    - `gemini` (mặc định, `google-genai`, model mặc định `gemini-3.5-flash-lite`, có retry backoff & tính `cost_breakdown` USD).
    - `freemodel` / OpenAI-compatible (`openai_compatible.py`, dùng `LLM_BASE_URL` + `FREEMODEL_API_KEY`).
    - `fixture` (đọc JSON mẫu, không gọi mạng — dùng cho unit test).
- **Hậu kiểm chống bịa đặt (Anti-Hallucination):**
  - Tự cắt gọn evidence quá dài (`repair_evidence`), **xóa bỏ hoàn toàn** các fact trỏ tới `source_id` không tồn tại.
  - Đối chiếu evidence nguyên văn với nội dung trang gốc (`EvidenceIndex`); fact không khớp vẫn giữ để người dùng xem nhưng gắn warning `evidence_not_found`.
  - Tự kiểm tra xung đột giá/thông tin (`conflicts`, `promo_above_list`, `free_only_placeholder_period`) và gắn vào `pkb.quality.conflicts`.
  - Validate nghiêm ngặt theo schema **PKB v0.3** (`validate_pkb`) trước khi lưu vào bảng `product_knowledge`.

---

## 4. Cách viết kịch bản (Module 2 & 4 Generator Chuyên biệt)

Hệ thống có **2 nhánh sinh kịch bản** tùy theo nhóm template:

### 4.1. Kịch bản Review chuẩn tiếng Việt (`worker/m2/generate.py`)
- Dùng cho 4 template Canvas (`offset-shadow`, `offset-shadow-lite`, `social-media`, `review-pro`) và làm xương sống của quy trình P1.
- **Đầu vào:** PKB đã `approved` + danh sách `permitted_assets` + `asset_catalog` (mô tả section & text trong từng ảnh/clip).
- **Quy trình tối đa 2 lời gọi LLM (Sinh + Tự sửa 1 lần):**
  1. Kiểm tra input hợp lệ (`p1-ac-03-input.v1.schema.json`). Có cơ chế `idempotency_key` để trả lại revision cũ mà không gọi lại LLM.
  2. **Lượt 1 (Generate):** LLM sinh JSON theo `p1-ac-03-script-vi.v1.schema.json`, bắt buộc mọi `claim` phải dẫn `fact_ref` tồn tại trong PKB, chỉ dùng `asset_id` nằm trong allowlist, và liệt kê rõ các đường dẫn PKB bị `conflicts` để tránh khẳng định sai.
  3. **Kiểm định nghiêm ngặt (`_evaluate`):** Chuẩn hóa `visual_plan.kind` theo allowlist (`prepare_kinds`), chạy `schema_errors` + `content_errors`, đếm số âm tiết lời đọc (`narration_syllables`).
  4. **Lượt 2 (Repair — tối đa 1 lần):** Nếu còn lỗi validator, có `qa_feedback`, hoặc số âm tiết nằm ngoài khoảng mục tiêu (`M2_NARRATION_MIN_SYLLABLES..MAX_SYLLABLES`, mặc định `90–135` ở P1 local / `150–170` ở contract 40–45s), hệ thống gọi đúng 1 lượt sửa (`generate_script_repair`). Nếu bản sửa hỏng mà bản đầu hợp lệ thì giữ bản đầu.
  5. **Khớp lại tư liệu (`align_scene_assets`):** Tự ánh xạ cảnh nói về bảng giá → ảnh/clip `pricing`, cảnh hook → `hero`, cảnh tính năng → `features`.
  6. Tính `estimated_duration_s = syllables / M2_SYLLABLES_PER_S` (mặc định `3.75` âm tiết/giây).

### 4.2. Gợi ý thiết kế AI (`POST /products/{id}/scripts/{r}/design-suggest`)
- Module `worker/render/design.py` đọc ảnh chụp màn hình website bằng Pillow để trích **màu thương hiệu thật (`extract_brand_colors`)**, đồng thời phân tích PKB + kịch bản để gợi ý tiêu đề ngắn từng cảnh và bộ màu hài hòa.
- Kết hợp trực tiếp với `p1_variation.py` để đề xuất bảng màu/layout/motion khác với các video đã tạo trước đó.

### 4.3. 4 Bộ sinh kịch bản Motion chuyên biệt (trực tiếp từ PKB)
Dùng cho 4 template Motion Graphics, mỗi endpoint đều nhận `story_angle`, `format_length`, `variation_seed`, `previous_summary`, `exclude_fingerprints`, tự trích `detected_brand_color` từ ảnh crawl và đọc 20 video job gần nhất để né trùng:
- `POST /products/{id}/kinetic-script` (`kinetic_script_gen.py`): Sinh câu ngắn giàu động lực theo nhịp beat + KPI + 3 trụ cột sản phẩm.
- `POST /products/{id}/modular-script` (`modular_script_gen.py`): Sinh kịch bản ra mắt SaaS theo các block (Minimal Story, Hero Modal, Bento Showcase, AI Prompt, Venn Chart, AI Tree, Bauhaus Trio, Persona Roller, Skyline Outro).
- `POST /products/{id}/stomp-script` (`stomp_script_gen.py`): Sinh kịch bản **1–2 từ IN HOA mỗi beat** (hỗ trợ tiếng Anh/Việt) theo slot kể chuyện.
- `POST /products/{id}/swiss-script` (`swiss_script_gen.py`): Sinh kịch bản tech showreel 120 BPM (động từ mạnh, radar, carousel 3D, bento, marquee).

---

## 5. Text-to-Speech (TTS) & Hệ thống Âm thanh (BGM + SFX)

### 5.1. Text-to-Speech (`worker/render/tts.py`)
Hệ thống hỗ trợ **3 TTS provider** (chọn qua `TTS_PROVIDER` trong `.env` hoặc ghi đè từng video bằng `options.tts_voice`):
- Nếu `tts_voice` bắt đầu bằng `vi-VN-...` → tự ép dùng **Edge TTS** với giọng đó.
- Nếu `tts_voice` bắt đầu bằng `el:<voice_id>` → tự ép dùng **ElevenLabs** với Voice ID đó (nếu có `ELEVENLABS_API_KEY`).

| Provider | Cách hoạt động | Mốc thời gian từ (`WordTiming`) | Hậu kỳ & Dự phòng |
|---|---|---|---|
| **Edge TTS** (`edge`, mặc định) | Miễn phí (`edge-tts`). Hỗ trợ `synthesize_continuous` đọc liền 1 mạch toàn bài để giữ ngữ điệu tự nhiên. Gửi `rate="+0%"` để tránh lỗi `NoAudioReceived` của server Microsoft, rồi tăng tốc bằng FFmpeg `atempo`. | Lấy trực tiếp từ sự kiện `WordBoundary` của Edge TTS, ánh xạ về từng beat bằng `difflib.SequenceMatcher` (`align_beats_to_words`). | FFmpeg `atempo + highpass=75 + acompressor + alimiter`, xuất WAV mono 24kHz. Bọc trong **`FallbackTts`**: nếu lỗi mạng/chặn, tự dựng lại **toàn bộ bài** bằng **Google Translate TTS (`gtts`)** (không bao giờ trộn 2 giọng trong 1 video). |
| **ElevenLabs** (`elevenlabs`) | Gọi REST API `POST /v1/text-to-speech/{voice_id}/with-timestamps` (mặc định `eleven_v4`, hỗ trợ `eleven_v4_turbo`, `eleven_flash_v2_5`). | Gom mảng `characters` + `character_start/end_times_seconds` thành `WordTiming` (`alignment_to_words`). | Chỉ chạy `highpass=75,alimiter=0.95` (không bóp nén/chỉnh tốc). **Lưu ý:** Model `eleven_v4*` không hỗ trợ tham số `speed`. |
| **Gemini TTS** (`gemini`) | Gọi `google-genai` (`interactions.create`, model `gemini-2.5-flash-preview-tts`). | Chưa có word-level timing (phụ đề tự fallback chia đều theo cụm từ). | Lưu trực tiếp WAV. |

- **Caching thông minh:** Mọi TTS adapter đều tính SHA-256 hash từ `(provider, voice, model, tempo, toàn bộ lời đọc)` và cache `full.wav` + `full.json` trên đĩa để render lại không tốn thời gian/quota.

### 5.2. Nhạc nền (BGM), SFX & ElevenLabs Beat Sequencer (`sfx.py`, `elevenlabs_audio.py`)
- **6 bản nhạc nền cục bộ** (royalty-free/CC0, có `LICENSE.txt`) trong `worker/render/assets/bgm/`:
  - `lofi-tech.wav`, `upbeat-social.wav`, `corporate-clean.wav`, `kinetic-funk.wav`, `minimal-tech.wav`, `stomp-percussion.wav`.
- **Auto-Ducking (Sidechain):** Khi trộn với giọng đọc, FFmpeg tự động nén/giảm âm lượng nhạc nền (khoảng `-16dB` đến `-20dB`) lúc có tiếng nói và nâng nhẹ ở đoạn chuyển cảnh/CTA.
- **ElevenLabs Sound Effects & Music (`elevenlabs_audio.py`):**
  - Khi có `ELEVENLABS_API_KEY`, các template Motion (`kinetic-promo`, `modular-saas`, `stomp-typo`, `swiss-lab`) có thể gọi song song (`ThreadPoolExecutor`) tới ElevenLabs `/v1/sound-generation`, `/v1/music` và Vocal Tag (`EXAVITQu4vr4xnSDxMaL` — Sarah).
  - Mỗi âm thanh one-shot được cắt khoảng lặng đầu (`ONESHOT_TRIM_MS`: 140ms–780ms) để khóa chính xác từng transient theo lưới BPM (116/120/128/138 BPM), lưu cache WAV 48kHz trong `worker/render/assets/elevenlabs_cache/`.
  - Nếu thiếu API key hoặc hết quota → tự động fallback mượt sang SFX tổng hợp cục bộ (`sfx.py`) và file `.wav` có sẵn.

---

## 6. Cách sản xuất Video & Bộ 8 Template

### 6.1. So sánh 2 kiến trúc Render trong hệ thống

#### Nhóm 1: 4 Template P1 Canvas — **Pillow + FFmpeg** (`worker/render/ffmpeg.py`)
Phù hợp video **review có giọng đọc tiếng Việt**, kết hợp ảnh chụp & clip màn hình thật của sản phẩm, render nhẹ trên CPU:

| Template ID | Module vẽ layer | Phong cách & Đặc trưng | Mặc định (`transition` / `caption` / `bgm`) |
|---|---|---|---|
| `offset-shadow` | `canvas.py` | Neo-brutalist: thẻ viền đen đậm, bóng cứng lệch góc, giấy kem / bảng màu web, hạt paper grain nhẹ. | `slide` / `highlight-box` / `lofi-tech` |
| `offset-shadow-lite` | `offset_lite_canvas.py` | Tối giản thoáng: số thứ tự lớn rỗng viền (`01`, `02`...), 1 thẻ trắng tâm điểm, gạch chân màu nhấn. | `wipeup` / `highlight-box` / `lofi-tech` |
| `social-media` | `social_canvas.py` | Instagram Story Poster nền ô vuông, thẻ Post nổi `@brand ✓`, thanh tiến độ chia đoạn theo cảnh, sticker/icon social. | `smoothup` / `karaoke-pop` / `upbeat-social` |
| `review-pro` | `review_pro_canvas.py` | Khung trình duyệt macOS tối giản nền tối, tập trung tối đa vào ảnh/clip demo sản phẩm. | `zoomin` / `clean-minimal` / `corporate-clean` |

**Kỹ thuật cốt lõi của Nhóm 1:**
- **6-Layout Scene Engine (`layouts.py`):** Hỗ trợ đầy đủ cả **9:16** và **16:9** (`720p` / `1080p`), tự chia các cảnh dài thành nhịp 3–5 giây giữ nguyên ranh giới câu, luân phiên bố cục và tư liệu.
- **Chuyển động mượt chống rung:** Ảnh tĩnh chạy Ken Burns (`zoom_in`, `zoom_out`, `pan_left`, `pan_right`) có **supersample 4× trước `zoompan`** để triệt tiêu lỗi rung pixel (pixel jitter); layer thẻ vào cảnh bằng hàm cubic ease-out.
- **7 kiểu chuyển cảnh FFmpeg `xfade`:** `smoothup`, `wipeup`, `slide` (`smoothleft`), `zoomin`, `fadewhite`, `fade`, `none`.
- **Phụ đề `.ass` đồng bộ từng từ (Word-by-Word):** Dùng `WordTiming` từ Edge TTS / ElevenLabs để chạy 3 kiểu: `highlight-box` (ô màu nhảy theo từ), `karaoke-pop` (từ đang đọc đổi màu + phóng 108%), `clean-minimal` (gọn 1–2 dòng, tô màu từ khóa).
- **Icon Lucide offline:** Tự rasterize SVG Lucide đóng gói sẵn (`assets/lucide/`) thành PNG bằng Chromium headless cục bộ (không phụ thuộc mạng).

#### Nhóm 2: 4 Template Motion Graphics — **HTML/CSS/SVG/Canvas 2D + Playwright 30fps → FFmpeg**
Render theo mô hình deterministic stage: mở file `*_stage.html` bằng Playwright Chromium, điều khiển hàm thời gian `t` theo từng frame 30fps (hoặc capture khung hình) rồi mã hóa H.264/AAC qua FFmpeg kèm audio sequencer:

| Template ID | Module & Stage HTML | Âm thanh chính | Điểm nổi bật |
|---|---|---|---|
| `kinetic-promo` | `kinetic_promo.py` + `kinetic_stage.html` | Voiceover **hoặc** `music-sfx` (BGM + SFX) | 12 loại cảnh agency (cursor pill, trash painpoints, wave metrics, eye pillars, portfolio flash...). |
| `modular-saas` | `modular_saas.py` + `modular_saas_stage.html` | **Không dùng TTS** — nhạc Minimal Tech 120 BPM + UI SFX | 11 loại cảnh SaaS launch + **12-tier zoom tunnel** với 3 biến thể hình học & hình khối Bauhaus. |
| `stomp-typo` | `stomp_typo.py` + `stomp_stage.html` | **Thuần nhịp trống** (116/128/138 BPM) + ElevenLabs percussion/vocal tag | 11 loại cảnh (6 cổ điển + 5 slot-pool mới), 3-Color Flat Blocking, gài ảnh chụp web thật vào `media_stomp` & `frame_split_media`. |
| `swiss-lab` | `swiss_lab.py` + `swiss_stage.html` | **Tech-Beat 120 BPM** (16th-note sequencer ElevenLabs + vocal drop) | 9 loại cảnh Swiss Editorial (radar, particle system, **3D depth carousel** gài tối đa 4 ảnh web thật, bento interface, fluid metaball, marquee). |

#### Nhánh Render Legacy/Song song (`worker/produce/` — HyperFrames + VieNeu TTS)
- Trong repo vẫn còn `worker/produce/` (dùng cho route `/creator/pipeline` khi `generation_jobs.input_snapshot.options` có `assets_path` mà **không có** `template`).
- `VideoJobRunner._claim()` trong `runner/video.py` tự động bỏ qua các job HyperFrames này để tránh xung đột với `ProduceVideoStep`. Khi nghiên cứu P1 Studio 8 template, bạn làm việc chủ yếu trong `worker/render/` và `worker/runner/video.py`.

### 6.2. Hệ thống Chống Lặp Khuôn & Xoay Màu (Anti-Repetition Engine)
Đây là tính năng mới nhất vừa được triển khai đồng bộ cho **cả 8 template** (BE + FE):
- **3 module quản lý biến thể:**
  - `worker/render/p1_variation.py` — cho 4 template P1 Canvas.
  - `worker/render/motion_variation.py` — cho `kinetic-promo`, `modular-saas`, `swiss-lab`.
  - `worker/render/stomp_variation.py` — cho `stomp-typo`.
- **Cơ chế hoạt động:**
  1. Trước khi sinh kịch bản/thiết kế hoặc render, hệ thống đọc lịch sử **20 job video hoàn tất gần nhất** của sản phẩm từ bảng `generation_jobs` (+ file cache JSON cục bộ fallback + `exclude_fingerprints` từ FE).
  2. **Xoay màu thông minh:** Lần tạo đầu tiên ưu tiên **màu thương hiệu trích từ ảnh chụp website thật**; từ lần 2 trở đi tự động xoay vòng qua các bảng màu curated tương phản cao riêng từng template.
  3. **Slot-Based Pool & Visual DNA:** Giữ đúng mạch kể chuyện (Hook → Problem/Features → Demo → Proof → CTA), nhưng xoay tổ hợp component theo từng slot, họa tiết nền (`dots-classic`, `blueprint-grid`, `diagonal-stripes`, `clean-framed`...), hướng bóng đổ, góc kể chuyện (`story_angle`), kiểu khung thẻ, cấu trúc nhịp trống (`classic-stomp` / `syncopated-clap` / `double-kick`) và `motion_profile` camera.
  4. Metadata biến thể (`fingerprint`, `archetype`, `palette`...) được lưu vào `result_manifest` để lần sau tiếp tục né trùng.

### 6.3. Hậu kỳ, QA & Lưu trữ (`worker/runner/video.py`)
- Sau khi render xong MP4, mỗi renderer chạy bước **QA tự động** (kiểm tra file tồn tại, duration hợp lệ, stream video/audio bằng `ffprobe`) và ghi kết quả vào `manifest["qa"]["passed"]`.
- Nếu QA đạt và có cấu hình Supabase Storage: upload lên bucket `rendered-videos` theo đường dẫn `{owner_id}/{product_id}/{job_id}/video.mp4`.
- Tự động dọn toàn bộ file trung gian nặng (`.wav`, `.png`, `.ass`, scene `.mp4` phụ), **chỉ giữ lại `video.mp4` cuối cùng** trên đĩa cục bộ.

---

## 7. Frontend, Phân quyền, Token & Cơ sở dữ liệu

### 7.1. Frontend (`AI-review-FE`)
- **Stack:** Next.js `16.3.8`, React `19.2.8`, TypeScript 5, Tailwind CSS 4, shadcn/ui, `@supabase/supabase-js`.
- **Các nhóm trang chính:**
  - **Công khai & Auth:** `/` (Landing tối giản có video demo thật 9:16 & 16:9, bảng giá, VI/EN, Sáng/Tối), `/about`, `/price`, `/credits`, `/reviews`, `/review/[id]`, `/login`, `/signup`.
  - **Creator:** `/creator/create` (P1 Studio — trung tâm chính của hệ thống), `/creator/history`, `/creator/library`, `/creator/project/[id]`, `/creator/campaigns`, `/creator/pipeline`.
  - **Admin:** `/admin`, `/admin/users` (đổi gói, tạm dừng tài khoản, reset token), `/admin/plans` (cấu hình gói), `/admin/tokens` (cộng/trừ token & lịch sử giao dịch), `/admin/pkb`, `/admin/videos`.
- **API Route Handlers (Server-side Next.js):**
  - `src/app/api/p1/[...path]/route.ts`: Proxy duy nhất nối FE → Worker FastAPI (`P1_API_BASE_URL`). Chỉ cho phép các đường dẫn khớp mảng regex `allowed`. Chuyển tiếp JWT của user thật; nếu chưa đăng nhập (chế độ demo local) thì gắn `X-Service-Token` cho `scripts/generate` & `videos`, hoặc `Bearer local-demo`. Hỗ trợ query `?access_token=` và header `Range` cho thẻ `<video>` tua mượt.
  - `src/app/api/studio/sync/route.ts`: Dùng `SUPABASE_SERVICE_ROLE_KEY` để đọc/ghi gói đăng ký (`studio_plans`), trạng thái & số dư token (`studio`), và 40 giao dịch gần nhất (`studio_tx`) ngay trong **Supabase Auth `app_metadata`** của user/admin. Nhờ đó thao tác Admin đổi gói/reset token và Creator trừ token đồng bộ xuyên trình duyệt mà chưa cần tạo bảng billing riêng.

### 7.2. Cơ sở dữ liệu Supabase (`AI-review-BE/supabase/migrations/`)
5 file migration chính tạo nên schema hiện tại:
1. `creators`, `creator_accounts` — hồ sơ creator.
2. `merchants` — hồ sơ merchant gắn với `auth.users` (bắt buộc có bản ghi `merchants` để tạo `products`).
3. `products`, `product_knowledge` (versioned PKB v0.3), `script_revisions` (versioned scripts + `idempotency_key`), `generation_jobs` (`crawl` / `video`, trạng thái `queued → running → completed/failed`, `input_snapshot`, `result_manifest`, `cost_usd`, `cost_breakdown`) cùng các RPC: `create_generation_job`, `create_pkb_version`, `review_pkb`, `create_script_revision`, `review_script_revision`.
4. Storage buckets: `crawl-assets` và `rendered-videos` + RPC `delete_product_cascade(p_product_id, p_actor)` để xóa sạch sản phẩm, job và kích hoạt xóa object Storage + file local.

---

## 8. Các Lưu ý Quan trọng cho Phiên Làm việc Mới

### 8.1. Quy tắc kỹ thuật & Môi trường Windows
1. **Dùng `corepack pnpm` thay vì `pnpm` trực tiếp:** Trên máy Windows hiện tại, file thực thi `pnpm` cài sẵn có thể bị Application Control chặn; luôn dùng `corepack pnpm ...` trong `AI-review-FE` và khi gọi `supabase` CLI.
2. **Python 3.12 + `uv`:** Worker yêu cầu Python `>=3.12,<3.13`. Cài dependency bằng `python -m uv sync --frozen --link-mode copy` trong `AI-review-BE/services/worker`. Cần `playwright install chromium` và cài sẵn **`ffmpeg` / `ffprobe`** trên `PATH`.
3. **Luôn chạy ĐỦ 2 tiến trình Backend:**
   - Tiến trình 1: `uvicorn worker.main:app --reload --host 127.0.0.1 --port 8000 --env-file .env`
   - Tiến trình 2: `python -m worker.runner --types crawl,video`
   - Nếu quên chạy `worker.runner`, các job crawl và video sẽ đứng yên mãi ở trạng thái `queued`!
4. **Khởi động Supabase Local:** Luôn thêm `--exclude vector,logflare`:
   ```powershell
   cd AI-review-BE
   corepack pnpm dlx supabase@2.119.0 start --exclude vector,logflare
   ```
   (Hai dịch vụ log này lỗi trên Docker Desktop Windows nếu không mở TCP 2375 và không ảnh hưởng tới DB/Auth/Storage).
5. **Phân biệt tên biến môi trường giữa BE và FE:**
   - Ở **BE** (`AI-review-BE/services/worker/.env`): `LOCAL_P1_MODE=0` (dùng Supabase thật) hoặc `LOCAL_P1_MODE=1` (dùng JSON DB cục bộ, không cần Supabase).
   - Ở **FE** (`AI-review-FE/.env.local`): `P1_LOCAL_MODE=1` là công tắc **bật proxy `/api/p1/*`** (kể cả khi BE chạy với Supabase thật `LOCAL_P1_MODE=0`, FE vẫn cần `P1_LOCAL_MODE=1` để gọi được Studio P1!). `P1_SERVICE_TOKEN` ở FE phải khớp `N8N_SERVICE_TOKEN` ở BE.
6. **Cập nhật Allowlist Proxy khi thêm API mới:** Nếu thêm endpoint mới vào `AI-review-BE/.../worker/api/routes.py`, **bắt buộc** phải bổ sung regex tương ứng vào mảng `allowed` trong `AI-review-FE/src/app/api/p1/[...path]/route.ts`, nếu không FE sẽ nhận `404 P1 path is not allowed`.
7. **Bảo mật bí mật (Secrets):** Không bao giờ commit `.env` hoặc `.env.local` (chứa Supabase service key, Gemini/OpenAI/ElevenLabs API keys). Các file này đã nằm trong `.gitignore`.

### 8.2. Lệnh kiểm tra chất lượng (CI/Local)
- **Backend** (từ `AI-review-BE/services/worker`):
  ```powershell
  .\.venv\Scripts\python.exe -m ruff check .
  .\.venv\Scripts\python.exe -m ruff format --check .
  .\.venv\Scripts\python.exe -m pyright
  .\.venv\Scripts\python.exe -m pytest
  ```
- **Frontend** (từ `AI-review-FE`):
  ```powershell
  corepack pnpm lint
  corepack pnpm exec next typegen
  corepack pnpm exec tsc --noEmit
  corepack pnpm test
  corepack pnpm build
  ```

### 8.3. Những phần chưa có / Gợi ý hướng nghiên cứu tiếp theo
1. **Tạo nhiều video cùng lúc (Batch / Multi-video generation):** Hiện mỗi lượt nhấn tạo chỉ sinh 1 `video` job duy nhất. Anti-Repetition Engine đã sẵn sàng nên rất thuận lợi để mở rộng sang batch tạo 3–5 biến thể video cùng lúc cho 1 sản phẩm.
2. **Tối ưu tốc độ render Motion Templates:** Nhóm 4 template Playwright 30fps chụp từng frame HTML/Canvas nên tốn CPU/thời gian hơn FFmpeg thuần; có thể nghiên cứu song song hóa render theo cảnh, giảm chi phí chụp frame, hoặc chuyển sang WebCodecs / headless GPU.
3. **Nâng cấp Billing & Token từ `app_metadata` sang bảng Postgres thật:** Hiện gói/token lưu trong Supabase Auth `app_metadata` (tối đa 40 giao dịch/user), chưa có bảng ledger SQL chuẩn và cổng thanh toán thật.
4. **Mở rộng ngoài P1:** Chưa có AI Avatar thuyết minh, chưa có hệ thống Affiliate Network & attribution tracking (`click → signup → revenue`), và cần đồng bộ các cải tiến hiệu ứng template còn lại trong `AI-review-BE/docs/specs/p1-template-effects.md`.

---

## 9. Gợi ý Prompt khởi đầu cho Phiên Chat Mới

Khi mở phiên chat mới tại thư mục `CodeCast AI`, bạn có thể copy đoạn sau để AI nắm ngữ cảnh ngay lập tức:

```text
Hãy đọc file SYSTEM-OVERVIEW.md ở thư mục gốc dự án CodeCast AI để nắm toàn bộ kiến trúc BE (AI-review-BE), FE (AI-review-FE), luồng Crawl → PKB → Script → TTS/Audio → 8 Template Render & Anti-Repetition hiện tại.
Sau khi đọc xong, hãy giúp tôi nghiên cứu / triển khai phần: [Ghi rõ mục tiêu bạn muốn làm ở đây].
```
