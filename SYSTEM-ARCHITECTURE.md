# CodeCast AI — Tài liệu Kiến trúc Hệ thống & Công cụ Sử dụng

> **Phiên bản tài liệu:** 03/12/2026 · Phản ánh trực tiếp hiện trạng mã nguồn của monorepo **CodeCast AI** (`AI-review-BE` + `AI-review-FE`).
>
> Tài liệu này trình bày kiến trúc tổng thể, luồng dữ liệu end-to-end, danh sách đầy đủ công cụ/thư viện/API bên thứ ba, cấu trúc từng phân hệ Backend & Frontend, lược đồ cơ sở dữ liệu, bề mặt API, bảo mật, quản trị chi phí và quy trình vận hành/CI.

---

## 1. Tổng quan Hệ thống

**CodeCast AI** là nền tảng tự động chuyển đổi **URL sản phẩm (SaaS / Web App / AI Tool)** thành **video review, promo hoặc brand anthem ngắn** (`9:16` dọc & `16:9` ngang, độ phân giải `720p` / `1080p`) với các đặc tính lõi:
- **Dữ liệu có kiểm chứng (Fact-grounded):** Cào trực tiếp trang web sản phẩm + tìm kiếm bổ trợ có kiểm soát để dựng **Product Knowledge Base (PKB v0.3)**; mọi tuyên bố (claim) trong kịch bản đều tham chiếu tới ID sự kiện nguồn (`fact_ref`).
- **Tư liệu thị giác thật:** Tự động chụp ảnh từng vùng giao diện (Desktop / Mobile) và quay clip thao tác thật bằng Playwright Chromium, kèm fallback Firecrawl nếu trang bị chặn/trắng.
- **Đa dạng phong cách dựng (13 template + các preset phụ):** Từ thẻ UI tương tác, đồ họa chuyển động (Motion Graphics), hoạt hình nhân vật 2D SVG, tạp chí giấy grunge cho đến Music MV hát/rap kèm phụ đề Karaoke từng từ.
- **Chạy tuần tự nhiều biến thể (Sequential Multi-Variant):** Hỗ trợ tạo `1–10` biến thể video liên tiếp từ cùng một sản phẩm, tự xoay bảng màu, bố cục, họa tiết, nhân vật và tổ hợp cảnh dựa trên lịch sử đã render.

### Cấu trúc Monorepo

```text
CodeCast AI/
├── AI-review-BE/                        # Backend Python & Supabase
│   ├── services/worker/
│   │   ├── pyproject.toml               # Khai báo dependencies, ruff, pyright, pytest
│   │   ├── uv.lock                      # Lockfile Python 3.12
│   │   └── src/worker/
│   │       ├── main.py                  # FastAPI entrypoint (cổng 8000)
│   │       ├── settings.py              # Pydantic Settings & SecretStr (đọc env)
│   │       ├── api/                     # REST routes, Pydantic schemas, PostgREST/Local DB, Storage
│   │       ├── auth/                    # Trình duyệt đăng nhập thủ công cho site private
│   │       ├── m1/                      # Module 1: Crawl4AI, Firecrawl fallback, Tavily Research, PKB v0.3, LLM adapters
│   │       ├── m2/                      # Module 2: Sinh & tự sửa kịch bản bám sát PKB JSON Schema
│   │       ├── runner/                  # Job Runner nền xử lý hàng đợi crawl & video
│   │       ├── render/                  # Lõi Scene Renderer, 13 template, TTS, ElevenLabs Audio, FFmpeg QA
│   │       ├── produce/                 # Pipeline HyperFrames + VieNeu TTS (luồng /pipeline)
│   │       └── demo/                    # CLI phụ trợ tự quay clip thao tác (Playwright + OpenAI)
│   ├── supabase/migrations/             # 5 file SQL migration Postgres, RLS, Triggers, RPC, Storage
│   └── docs/                            # ADR, specs kỹ thuật & JSON schema contract
├── AI-review-FE/                        # Frontend Next.js 16 (cổng 3000)
│   ├── package.json & pnpm-lock.yaml
│   ├── tests/                           # Unit tests (node --test) & Browser E2E (.browser.cjs)
│   └── src/
│       ├── app/                         # App Router pages & Server Route Handlers (/api/p1/*, /api/studio/sync)
│       ├── components/ui/               # UI primitives (shadcn/ui + Base UI)
│       ├── features/
│       │   ├── auth/                    # Supabase Auth & phân quyền creator / admin
│       │   ├── content-factory/         # Mô hình dữ liệu & workspace nội dung
│       │   ├── marketing/               # Landing, Pricing, About (VI/EN, Light/Dark)
│       │   ├── p1-local/                # Automation chat workspace, Studio 6 bước, Wave 3D, config template
│       │   ├── pipeline/                # Giao diện theo dõi luồng HyperFrames
│       │   ├── reviews/                 # Thư viện & trình phát review
│       │   ├── studio/                  # CreatorStudio composer, Admin quản trị gói/token
│       │   ├── video-qa/                # Kiểm duyệt & trạng thái video
│       │   └── workspace/               # App shell, sidebar dự án, header, error boundary
│       └── lib/                         # Supabase client, Worker API client
├── .github/workflows/ci.yml             # CI hợp nhất (Detect changes → Worker + Web)
├── start-reviewlab.bat                  # Script khởi động toàn bộ môi trường local (Windows)
├── stop-reviewlab.bat                   # Script dừng FE, Worker API, Job Runner
├── SYSTEM-OVERVIEW.md                   # Tài liệu bàn giao tổng quan ban đầu
├── SYSTEM-ARCHITECTURE.md               # Tài liệu kiến trúc chi tiết (file này)
└── memory.md                            # Bộ nhớ dự án & nhật ký các phiên làm việc
```

---

## 2. Sơ đồ Kiến trúc Tổng thể

```mermaid
flowchart TB
    User["Người dùng (Browser)"] --> FE["Next.js 16 App Router (localhost:3000)"]

    subgraph Frontend["AI-review-FE (Node.js 24 / React 19 / TypeScript)"]
        FE --> StudioUI["Creator Studio · Automation & 6-Bước Thủ công"]
        FE --> AdminUI["Admin Portal · Quản trị Users / Plans / Tokens"]
        StudioUI --> ProxyP1["Server Proxy (/api/p1/*)"]
        StudioUI --> StudioSync["Token & Profile Sync (/api/studio/sync)"]
        AdminUI --> StudioSync
    end

    ProxyP1 -->|"HTTP + X-Service-Token / Bearer JWT + Range"| API["FastAPI Worker API (uvicorn :8000)"]
    StudioSync -->|"service_role"| SupaAuth["Supabase Auth (app_metadata)"]

    subgraph Backend["AI-review-BE (Python 3.12 · uv)"]
        API --> Routes["API Routes & Schemas (Pydantic v2)"]
        Routes -->|"Enqueue & Poll"| DBAdapter["Database Adapter (PostgrestDatabase / LocalDatabase)"]
        Routes -->|"Sync AI Calls"| M2Gen["M2 Script + Design Suggest + 9 Motion Script Generators"]
        Runner["Job Runner Daemon (python -m worker.runner --types crawl,video)"] -->|"Atomic Claim (queued -> running)"| DBAdapter
        Runner --> CrawlPipe["M1 Crawl + Firecrawl Fallback + Playwright Capture + Research"]
        Runner --> RenderPipe["Video Engine (scene_renderer.py + FFmpeg + TTS/Audio)"]
    end

    subgraph DataLayer["Dữ liệu & Lưu trữ"]
        DBAdapter <--> Postgres["Supabase Postgres (RLS · Triggers · RPC)"]
        DBAdapter -.->|"LOCAL_P1_MODE=1"| LocalJSON["Local JSON DB (./data/local-p1)"]
        CrawlPipe <--> Storage["Supabase Storage (crawl-assets / rendered-videos)"]
        RenderPipe <--> Storage
        RenderPipe <--> DiskCache["Disk Cache (_scene_cache/ · elevenlabs_cache/ · tts_cache)"]
    end

    subgraph ExternalServices["External APIs & Local Runtimes"]
        M2Gen --> LLM["LLM Providers (DeepSeek / Gemini / PGS Grove)"]
        CrawlPipe --> LLM
        CrawlPipe --> CrawlTools["Crawl4AI · Playwright Chromium · Firecrawl v2 · Tavily / DDG"]
        RenderPipe --> AudioTools["ElevenLabs (TTS/SFX/Music/Scribe) · Edge TTS · Gemini TTS · gTTS"]
        RenderPipe --> MediaTools["Playwright Worker Pool + FFmpeg / FFprobe"]
    end
```

---

## 3. Danh mục Công nghệ, Thư viện & Công cụ Sử dụng

### 3.1. Frontend & Giao diện (`AI-review-FE`)

| Công cụ / Thư viện | Phiên bản | Vai trò trong hệ thống |
| :--- | :--- | :--- |
| **Next.js** | `16.3.8` | Framework App Router (SSR/CSR), định tuyến trang và API Route Handlers làm proxy bảo mật (`/api/p1/*`, `/api/studio/sync`). |
| **React & React DOM** | `19.2.8` | Thư viện dựng giao diện người dùng (UI state, hooks, streaming video controls). |
| **TypeScript** | `^5` | Kiểm tra kiểu tĩnh cho toàn bộ FE (`tsc --noEmit`). |
| **Tailwind CSS** | `^4` (`@tailwindcss/postcss`) | Utility CSS kết hợp hệ biến theme sáng/tối (`studio.css`, `local-p1.css`, `public.css`). |
| **shadcn/ui & `@base-ui/react`** | `4.21.1` / `^1.8.0` | Bộ UI component nền tảng (`button`, `dialog`, `input`, `popover`, `tabs`, `textarea`), kết hợp `class-variance-authority` & `cn`. |
| **lucide-react** | `^1.51.0` | Bộ icon vector dùng trong giao diện Studio, Admin và các thẻ thông báo. |
| **@supabase/supabase-js** | `^2.119.1` | Xác thực người dùng (JWT session), kiểm tra vai trò (`creator` / `admin`) và đồng bộ metadata token phía server. |
| **pnpm & Corepack** | `11.3.0` | Trình quản lý gói JavaScript, chạy scripts (`dev`, `build`, `lint`, `test`). |
| **Node.js** | `24` (CI) | Runtime cho Next.js server và chạy unit test bằng `node --test` tích hợp sẵn. |

### 3.2. Backend API, Worker & Hạ tầng Dữ liệu (`AI-review-BE`)

| Công cụ / Thư viện | Phiên bản | Vai trò trong hệ thống |
| :--- | :--- | :--- |
| **Python** | `>=3.12,<3.13` | Ngôn ngữ nền tảng cho toàn bộ API, M1, M2, Runner và Render Engine. |
| **uv** | `setup-uv v10.2.0` (CI) | Quản lý virtual environment (`.venv`), lockfile (`uv.lock`) và chạy lệnh Python nhanh. |
| **FastAPI & Uvicorn** | `>=0.142.2` / `>=0.54.0` | Web framework bất đồng bộ phục vụ REST API, streaming media (`Range` HTTP 206), upload file nhạc nhị phân. |
| **Pydantic** | `>=2` | Validation request/response schema (`schemas.py`), chuẩn hóa cấu hình (`Settings`, `CrawlSettings`, `LLMSettings`) và bảo vệ key bằng `SecretStr`. |
| **httpx** | `>=0.28.1` | HTTP client bất đồng bộ/đồng bộ dùng cho PostgREST, Supabase Storage, OpenAI-compatible LLM, Firecrawl, Tavily, DuckDuckGo. |
| **jsonschema** | `4.26.0` | Kiểm duyệt cứng cấu trúc kịch bản đầu ra M2 (`p1-ac-03-script-vi.v1.schema.json`). |
| **Pillow (`PIL`)** | `>=10.0.0` | Xử lý ảnh chụp màn hình: cắt ảnh full-page từ Firecrawl thành các khung 16:9 (`top`/`middle`/`bottom`), đọc kích thước ảnh, dựng lớp ảnh tĩnh. |
| **tzdata** | `>=2026.5` | Dữ liệu múi giờ chuẩn cho timestamp trên Windows/Linux. |
| **Supabase (Docker & CLI)** | `2.119.0` | Hạ tầng Postgres (cổng `54321`), Studio (`54323`), Auth JWT, Row-Level Security (RLS) và Storage buckets (`crawl-assets`, `rendered-videos`). |

### 3.3. Công cụ Cào dữ liệu, Tìm kiếm & Trình duyệt

| Công cụ / API | Phiên bản / Endpoint | Vai trò trong hệ thống |
| :--- | :--- | :--- |
| **Crawl4AI** | `0.9.4` | Bộ cào web chính trên máy (Lần 1), dựng DOM bằng headless browser, bóc Markdown sạch với `text_mode` và `wait_stable`. |
| **Playwright (Chromium)** | `>=1.63.0` | Dùng ở **3 nơi**: (1) Crawl4AI bóc nội dung web, (2) Chụp ảnh vùng & quay clip thao tác UI (`HomepageCaptureStep`), (3) Render từng khung hình HTML/SVG/Canvas tốc độ 30fps (`scene_renderer.py`), cộng thêm mở cửa sổ đăng nhập thủ công (`worker/auth/browser.py`). |
| **Firecrawl API v2** | `POST /v2/scrape` | Hệ thống dự phòng 3 tầng cho Lần 1 khi Crawl4AI/Playwright bị WAF chặn, timeout hoặc trả trang trắng (`FIRECRAWL_API_KEY`, trần `FIRECRAWL_MAX_PAGES=10`). |
| **Tavily API** | `/search` & `/extract` | Công cụ ưu tiên cho Lần 2 AI Research (`TAVILY_API_KEY`): tìm kiếm web công khai và trích xuất batch tối đa 5 URL tham khảo người dùng nhập. |
| **DuckDuckGo HTML + `httpx`** | Fallback | Phương án dự phòng 0 đồng cho Lần 2 Research khi không cấu hình `TAVILY_API_KEY` hoặc gặp lỗi `429`. |

### 3.4. Mô hình Ngôn ngữ Lớn (LLM) & Định tuyến theo Vai trò

Hệ thống hỗ trợ tách riêng model, base URL và API key giữa **M1 Research/Extract (`role="extract"`)** và **M2 Script/Design (`role=None`)** qua `LLMSettings.from_env(role=...)` (`worker/m1/llm/config.py`):

| Provider / Adapter | SDK / Giao thức | Model tiêu biểu & Vai trò |
| :--- | :--- | :--- |
| **Gemini (`provider="gemini"`)** | `google-genai >=2.32.0` | Hỗ trợ `gemini-3.1-flash-lite`, `gemini-3.5-flash-lite`, `gemini-3.8-flash`, `gemini-4-hydrogen` (tự động bỏ `temperature` với dòng `3.8-*` và `4-*`). |
| **OpenAI-Compatible (`provider="freemodel"`)** | `httpx` (`/chat/completions`) | Dùng cho **DeepSeek API chính hãng** (`deepseek-flash` ở M2/Design/Motion scripts) và **PGS Grove** (`deepseek-v4.1-flash-1017` ở M1 Extract/Research). |
| **OpenAI (`OPENAI_API_KEY`)** | HTTP API | Dùng cho CLI quay clip demo (`worker/demo`) hoặc STT/QA tùy chọn trong pipeline HyperFrames (`worker/produce`). |
| **Fixture (`provider="fixture"`)** | JSON cục bộ | Giả lập phản hồi LLM offline phục vụ kiểm thử tự động không tốn chi phí. |

### 3.5. Âm thanh, Giọng đọc (TTS), Nhạc AI & Xử lý Video

| Công cụ / Dịch vụ | Thành phần / Codec | Vai trò trong hệ thống |
| :--- | :--- | :--- |
| **FFmpeg & FFprobe** | `libx264`, `yuv420p`, `libvpx-vp9`, `aac` | Mã hóa từng scene MP4 (`video_track_timescale=30000`), ghép alpha overlay từ `.webm`, nối cảnh (`concat` / `xfade`), nén nền nhạc tự động (`sidechaincompress`), chuẩn hóa audio 48kHz và đo kiểm QA đầu ra (`probe`). |
| **ElevenLabs Audio API** | `eleven_v4`, `eleven_v4_turbo`, `eleven_flash_v2_5`, `scribe_v1` | Cung cấp 4 dịch vụ có cache đĩa (`elevenlabs_cache/`): **TTS** thuyết minh (trả kèm word-level timestamps), **Sound Effects** (`/v1/sound-generation`), **Music AI** (`/v1/music` sáng tác bài hát có vocal cho `music-mv`), và **Scribe STT** (`/v1/speech-to-text` căn mốc từng từ Karaoke). |
| **Edge TTS (`edge-tts`)** | `>=7.2.7` | Giọng đọc tiếng Việt/Anh miễn phí từ Microsoft Edge (`vi-VN-HoaiMyNeural`, `vi-VN-NamMinhNeural`), xuất kèm phụ đề/word timings. |
| **Gemini TTS** | `gemini-2.5-flash-preview-tts` | Tùy chọn TTS qua Google Gemini API. |
| **gTTS** | `>=2.5.4` | Phương án TTS dự phòng gọn nhẹ. |
| **Kho BGM & SFX cục bộ** | WAV 48kHz + bộ tổng hợp sóng `sfx.py` | 6 bản nhạc nền có sẵn (`corporate-clean`, `kinetic-funk`, `lofi-tech`, `minimal-tech`, `stomp-percussion`, `upbeat-social`) + tổng hợp âm thanh dự phòng khi offline/thiếu ElevenLabs key. |

### 3.6. Công cụ Kiểm thử, Chất lượng Mã nguồn & CI/CD

| Công cụ | Phạm vi áp dụng | Cấu hình / Mục đích |
| :--- | :--- | :--- |
| **Ruff** | Python (`AI-review-BE/services/worker`) | Lint (`E`, `F`, `I`, `UP`, `B`, `line-length = 100`) và kiểm tra định dạng (`ruff format --check .`). |
| **Pyright** | Python (`src/`) | Static type checking chế độ `standard` trên Python `3.12`. |
| **Pytest** | Python (`tests/`) | Unit tests, API route tests, Job Runner tests và E2E render thật Playwright + FFmpeg ra file `.mp4`. |
| **ESLint 9** | Frontend (`AI-review-FE`) | `eslint-config-next` (`core-web-vitals` + `typescript`). |
| **TypeScript (`tsc --noEmit`)** | Frontend (`AI-review-FE`) | Kiểm tra type an toàn toàn bộ App Router & feature modules. |
| **Node Test Runner + Playwright** | `AI-review-FE/tests/` | Unit tests (`*.test.mjs`) và E2E browser tests (`*.browser.cjs`). |
| **GitHub Actions** | `.github/workflows/ci.yml` | Tự phát hiện package thay đổi (`worker` / `web`) để chạy song song pipeline kiểm tra BE và FE trên `ubuntu-latest`. |

---

## 4. Kiến trúc Tiến trình Runtime & Luồng Dữ liệu End-to-End

### 4.1. Mô hình 4 Tiến trình Tách biệt

Khi vận hành đầy đủ trên máy local (qua `start-reviewlab.bat`), hệ thống chạy 4 tiến trình độc lập:
1. **Supabase Local (`docker` — cổng `54321`):** Postgres + Auth + Storage. *(Nếu đặt `LOCAL_P1_MODE=1`, Worker bỏ qua Supabase và dùng `LocalDatabase` JSON, nhưng tính năng `/login` vẫn cần Supabase).*
2. **Worker API (`uvicorn worker.main:app --port 8000`):** Chỉ xử lý HTTP ngắn/trung bình (quản lý product, enqueue job, gọi LLM tạo kịch bản/thiết kế đồng bộ, stream ảnh & video HTTP `Range`).
3. **Job Runner (`python -m worker.runner --types crawl,video`):** Tiến trình daemon riêng biệt, poll bảng `generation_jobs` mỗi `RUNNER_POLL_INTERVAL_S=5s` để thực thi các tác vụ nặng tốn thời gian (Crawl4AI, chụp ảnh Playwright, trích xuất PKB, render FFmpeg/Playwright). Việc tách Runner giúp API luôn phản hồi nhanh, không bị timeout hay nghẽn event loop.
4. **Frontend Next.js (`pnpm dev` — cổng `3000`):** Giao diện Studio & Admin, định tuyến mọi yêu cầu P1 qua server proxy `/api/p1/[...path]`.

### 4.2. Luồng xử lý End-to-End (Automation & Tuần tự nhiều biến thể)

```mermaid
sequenceDiagram
    actor U as Người dùng
    participant FE as Next.js Studio UI + Proxy
    participant API as FastAPI Worker API
    participant DB as Postgres / LocalDB
    participant RUN as Job Runner (crawl, video)
    participant EXT as Crawl4AI / Firecrawl / Tavily / LLM
    participant REN as Playwright Pool + FFmpeg + TTS/Audio

    U->>FE: Nhập URL, chọn Template, Âm thanh, Số lượng (1..10) -> Tự động
    FE->>API: POST /products (hoặc GET /products/by-url) & GET /history
    alt Chưa có Crawl & PKB hoàn chỉnh
        FE->>API: POST /products/{id}/crawl
        API->>DB: Insert generation_jobs (type=crawl, status=queued)
        RUN->>DB: Claim crawl job (queued -> running)
        RUN->>EXT: Lần 1 (Crawl4AI + Firecrawl fallback + Playwright Capture)
        RUN->>EXT: Lần 2 (Tavily/DDG Research + LLM Extract + merge_direct_priority)
        RUN->>DB: Lưu PKB v0.3 + Assets + status=completed
    end
    FE->>API: POST /products/{id}/pkb/{v}/review (submit -> approve)

    loop Với mỗi biến thể 1..N (chạy lần lượt)
        FE->>FE: Trừ token cho biến thể hiện tại
        alt Template chuyên biệt (Motion / Composer / Host / Ribbon / Grunge / MV)
            Note over FE,API: Kịch bản M2 nền chỉ tạo 1 lần trước vòng lặp
            FE->>API: POST /products/{id}/*-script (variation_seed++, previous_summary)
            API->>DB: Đọc lịch sử video completed để chống lặp
            API->>EXT: Gọi LLM sinh kịch bản biến thể mới (hoặc fallback PKB)
        else Template Classic (Offset Shadow / Social Media / Review Pro...)
            FE->>API: POST /products/{id}/scripts/generate + approve
            FE->>API: POST /products/{id}/scripts/{rev}/design-suggest
        end
        FE->>API: POST /products/{id}/videos (enqueue video job)
        API->>DB: Insert generation_jobs (type=video, status=queued)
        RUN->>DB: Claim video job (queued -> running)
        RUN->>REN: Tổng hợp TTS / SFX / BGM + Render cảnh song song + Ghép FFmpeg + QA
        RUN->>DB: Upload MP4 lên Storage + Lưu result_manifest (qa.passed) + completed
        FE->>FE: Hiển thị ngay video vừa xong & tiếp tục biến thể tiếp theo
    end
    U->>FE: Xem trực tiếp / Tải MP4 qua GET /api/p1/jobs/{id}/video (Range 206)
```

### 4.3. Hai Chế độ Làm việc tại `/creator/create`

1. **Chế độ Automation (1 chạm từ URL → 1..10 video MP4):**
   - Crawl + PKB + duyệt PKB chạy **đúng 1 lần** cho toàn bộ batch (hoặc tái sử dụng lịch sử đã có của cùng URL).
   - Trừ token **từng biến thể ngay trước khi dựng** (nếu bấm **Dừng**, chuyển dự án hoặc lỗi QA giữa chừng thì không mất token cho các biến thể chưa chạy).
   - Các biến thể chạy tuần tự để mỗi video hoàn tất được ghi vào lịch sử DB/local, giúp biến thể kế tiếp tự động xoay bảng màu, họa tiết, bố cục, nhân vật và tổ hợp cảnh không trùng lặp.
2. **Chế độ Thủ công (Studio 6 bước):**
   - **Bước 1 (Intake):** Chọn URL, chế độ công khai hay cần đăng nhập (mở trình duyệt local qua `/login/browser`), cấu hình Research Lần 2.
   - **Bước 2 (Crawl & Tư liệu):** Xem danh sách ảnh chụp các section và clip thao tác thật đã thu thập.
   - **Bước 3 (PKB):** Duyệt các dữ kiện, giá, tính năng, xung đột nguồn; có thể sửa trực tiếp hoặc bấm chạy thêm Research bổ sung tạo version PKB mới.
   - **Bước 4 (Kịch bản):** AI viết kịch bản tiếng Việt, chỉnh sửa lời đọc/claims theo cảnh hoặc yêu cầu AI viết revision mới theo phản hồi.
   - **Bước 5 (Giao diện & Live Preview):** Studio 2 cột cho phép chọn template, tùy biến bảng màu, chuyển cảnh, phụ đề, giọng đọc, nhạc nền, SFX hoặc sửa từng phân cảnh chuyên sâu (JSON/form riêng cho từng template, upload `.mp3/.wav` cho `music-mv`).
   - **Bước 6 (Kết xuất & Lịch sử):** Tạo video MP4, kiểm tra kết quả QA và quản lý toàn bộ video đã tạo của sản phẩm.

---

## 5. Kiến trúc Chi tiết Các Phân hệ Backend (`worker`)

### 5.1. Module 1 — Thu thập Dữ liệu & Trích xuất PKB (`worker/m1/`)

- **Cào 2 lần ưu tiên dữ liệu trực tiếp từ máy (`Two-Pass Intelligence`):**
  - **Lần 1 — Direct Crawl (`m1/crawl/`):**
    1. Chuẩn hóa URL (`url.py`), kiểm tra `robots.txt` (`robots.py`).
    2. Đọc `sitemap.xml`, khởi tạo hàng đợi ưu tiên **Frontier** (`discover.py`) phân loại URL (`pricing`, `features`, `docs`, `faq`, `compare`, `changelog`, `other`) theo hạn mức `type_quota`.
    3. Cào tối đa `max_pages = 30` với `concurrency = 3`, nhưng bộ `Throttle` (`throttle.py`) luôn ép tối đa **1 request/giây/host**. Tối ưu tốc độ bằng `text_mode = True` và `wait_stable = True`.
    4. **Firecrawl Fallback 3 tầng (`m1/crawl/firecrawl.py`):**
       - Tầng 1 (`FallbackPageFetcher`): cứu từng trang lỗi render, HTTP `403`/`429`/`5xx` hoặc trang trắng (`< min_home_chars=200`), giữ trần `FIRECRAWL_MAX_PAGES=10`.
       - Tầng 2 (`crawl_site_with_firecrawl`): cứu toàn job nếu trang chủ bị chặn bởi `WAF_CHALLENGE`, `ROBOTS_UNAVAILABLE`, `NO_CONTENT`, `HOME_UNREACHABLE`.
       - Tầng 3 (`capture_screenshots_with_firecrawl`): chụp full-page từ Firecrawl rồi dùng Pillow cắt thành tối đa 3 khung `16:9` (`top`/`middle`/`bottom`) nếu Playwright local bị chặn chụp ảnh.
  - **Chụp & Quay màn hình thật (`runner/steps.py` — `HomepageCaptureStep`):** Mở website bằng Playwright Chromium, chụp ảnh vùng giao diện Desktop (`1440×900`) & Mobile, kèm ghi clip `.webm` tương tác (nếu có).
  - **Lần 2 — AI Research bổ sung (`m1/research/service.py`):**
    1. Thu thập thêm từ trang cục bộ ngoài top-10 (`research_extra`), các URL tham khảo người dùng nhập tối đa 5 URL (`research_url`, ưu tiên Tavily `/extract`, fallback `httpx`), và tìm kiếm web công khai (`research_web`, ưu tiên Tavily `/search`, fallback DuckDuckGo HTML).
    2. Dùng LLM (`role="extract"`) bóc tách phần còn thiếu theo schema `PKBResearchExtract`.
    3. Hợp nhất bằng luật cứng **`merge_direct_priority`**: mọi trường đơn và gói giá đã có từ Lần 1 được giữ nguyên 100%; Lần 2 chỉ điền trường còn trống hoặc nối thêm mục chưa trùng vào các danh sách.
- **Lớp LLM & Quản trị Chi phí (`m1/llm/`):**
  - `client.py`, `gemini.py`, `openai_compatible.py`, `fixture.py`: hỗ trợ retry backoff (`5, 10, 20, 40, 60s`) khi gặp `429`/`500`/`503`.
  - `cost.py` & `quota.py`: tính toán chi phí token USD từng lần gọi dựa trên bảng giá cấu hình và chặn nếu vượt `JOB_COST_LIMIT_USD`.

### 5.2. Module 2 — Sinh Kịch bản Kiểm chứng (`worker/m2/`)

- **Ràng buộc Schema & Fact (`m2/contract/`, `m2/validate.py`):** Kịch bản sinh ra phải khớp JSON Schema `p1-ac-03-script-vi.v1.schema.json`. Mọi `claim` phải trỏ tới `fact_ref` tồn tại trong PKB; mọi `asset_id` phải thuộc danh sách `permitted_assets` do bước crawl tạo ra (`m2/assets_match.py`).
- **Tự sửa lỗi (`m2/repair.py`):** Nếu LLM trả về JSON sai schema, trích sai `fact_ref` hoặc vượt độ dài âm tiết, hệ thống tự chạy prompt repair trước khi trả lỗi.
- **Khóa ngân sách chữ (`render/text_budget.py`):** Khóa giới hạn số từ/ký tự cho từng ô chữ trên stage HTML ở cả JSON Schema lẫn prompt để tránh tràn hoặc cắt chữ khi render video.

### 5.3. Job Runner (`worker/runner/`)

- **`__main__.py` & `runner.py`:** Chạy vòng lặp polling bất đồng bộ nhận 2 loại job (`--types crawl,video`).
- **Atomic Claim:** Cả `JobRunner` (crawl/produce) và `VideoJobRunner` (`video.py`) đều claim job bằng câu lệnh cập nhật có điều kiện `UPDATE generation_jobs ... WHERE id = X AND status = 'queued'`, bảo đảm khi chạy nhiều runner song song sẽ không bao giờ xử lý trùng một job.
- **Cơ chế an toàn & phục hồi:**
  - Nếu lỗi `retryable` và `attempts < runner_max_attempts (3)`, job được đưa lại về `queued` với backoff lũy thừa (`30s`).
  - Trong `VideoJobRunner`, khi claim một job video, hệ thống nạp lịch sử 20 job video `completed` gần nhất của sản phẩm để truyền vào renderer phục vụ xoay vòng biến thể chống lặp.
  - Có chốt an toàn `except Exception` ở cả `video.py` và `__main__.py` để lỗi của 1 job đơn lẻ không làm chết tiến trình runner nền.
  - **Mở rộng song song:** Hệ thống hỗ trợ chạy thêm tiến trình `python -m worker.runner --types video`, nhưng mặc định chạy 1 runner để tránh quá tải CPU/RAM (vì bên trong mỗi video đã mở `RENDER_SCENE_WORKERS=3` trình duyệt Chromium song song).

### 5.4. Render Engine & Hệ thống Template (`worker/render/`)

#### A. Lõi Render Song song (`scene_renderer.py`)
Các template HTML/SVG/Canvas hiện đại đều chạy qua kiến trúc `scene_renderer.py`:
1. **Playwright Worker Pool (`RENDER_SCENE_WORKERS=3`):** Tách video thành các phân cảnh độc lập (`SceneJob`), phân phối cho 1–6 worker Chromium chạy song song; giữ `BrowserContext` theo từng `(width, height)` và đóng/tái tạo `page` sau mỗi scene để chống rò rỉ RAM.
2. **Đồng hồ xác định (Deterministic Clock):** Stage HTML không dùng `Math.random()` hay CSS animation vô hạn (`stage_utils.js` cung cấp `freezeCssAnimations()` + `fitText()`), mà render từng frame theo tham số thời gian chính xác `t = frame_idx / fps` ở 30fps.
3. **2 Luồng Pipe FFmpeg tách biệt:**
   - Cảnh thuần đồ họa/chữ/ảnh: chụp JPEG pipe vào `ffmpeg` (`image2pipe`, `libx264`, `yuv420p`, `video_track_timescale=30000`).
   - Cảnh có clip quay màn hình (`.webm`/`.mp4`): chụp PNG trong suốt (`omitBackground: true`) → `ffmpeg` 1-pass overlay trực tiếp lên video nền đã reset PTS (`setpts=...*(PTS-STARTPTS)`), hoặc xuất `.webm` alpha (`libvpx-vp9`).
4. **Content-Addressed Scene Cache (`_scene_cache/`):** Băm SHA-256 toàn bộ cấu hình + dữ liệu scene + asset để tái sử dụng ngay file `scene_XX.mp4` khi chỉnh sửa từng cảnh hoặc render lại, tự dọn cache theo trần `RENDER_SCENE_CACHE_MAX_MB=1024`.
5. **Hợp nhất Audio & Transition:** Ghép cảnh bằng `concat -c copy` hoặc `xfade` (có tự động bù `xfade_pad_s` chống lệch A/V), trộn track TTS liền mạch 48kHz (`synthesize_continuous`) + SFX + BGM với bộ lọc `sidechaincompress` tự giảm âm lượng nhạc nền khi có giọng nói.

#### B. Bảng tổng hợp các Template Video

| Nhóm | Template ID | Tỷ lệ | Âm thanh | Đặc trưng & Công nghệ dựng |
| :--- | :--- | :--- | :--- | :--- |
| **Classic / Canvas** | `offset-shadow`, `offset-shadow-lite`, `social-media`, `review-pro` *(+ legacy `short-countdown`, `animation`, `cinematic`, `vintage`)* | `16:9` & `9:16` | TTS + BGM + SFX + Phụ đề ASS | Dựng layer thẻ UI, khung trình duyệt macOS, bong bóng social bằng Pillow + `ffmpeg.py`, tự động phối màu thương hiệu qua `design-suggest` + chống lặp `p1_variation`. |
| **Motion Graphics** | `kinetic-promo` | `16:9` & `9:16` | Music+SFX hoặc Voiceover | Chữ kinetic cường điệu, nền mesh động, dải sóng KPI, kịch bản beat riêng (`kinetic_stage.html`). |
| **Motion Graphics** | `modular-saas` | `16:9` cố định | Chỉ Nhạc + SFX | Phong cách Bauhaus / Bento Grid / Prompt AI, lưới hình học (`modular_saas_stage.html`). |
| **Motion Graphics** | `stomp-typo` | `16:9` & `9:16` | Nhạc beat 128 BPM + SFX | Cắt siêu nhanh theo nhịp trống/vỗ tay ElevenLabs, chữ đơn IN HOA, chống lặp dấu vân tay `exclude_fingerprints` (`stomp_stage.html`). |
| **Motion Graphics** | `swiss-lab` | `9:16` cố định | Beat 120 BPM + SFX | Showreel kỹ thuật Thụy Sĩ: khung ngắm timecode, hạt 3D, băng chuyền thẻ 3D (`swiss_stage.html`). |
| **Modular** | `modular-composer` | `16:9` & `9:16` | Music+SFX hoặc Voiceover | Kho **14 scene dùng chung** (`modular_shell.html` + `scene_registry.py`), xoay vòng 2 tầng không lặp, khóa nhịp `WordTiming` TTS hoặc 120 BPM. |
| **Editorial / 2D** | `explainer-host` | `16:9` & `9:16` | Music+SFX hoặc Voiceover | Nhân vật Host 2D SVG biến hóa 4 lớp (giới tính, 10 kiểu tóc, 6 kính, phụ kiện, bảng màu/nền/khung thẻ/bố cục) + khẩu hình nhép theo năng lượng RMS 30fps + kho **13 micro-scene** (`explainer_host_stage.html`). |
| **Editorial / Kinetic** | `brand-ribbon` | `16:9` & `9:16` | Music+SFX hoặc Voiceover | Đường cong Bézier ruy-băng đa sắc, con trỏ Figma kéo bo góc & đa giác, Pill Portal Zoom, 4 lớp biến thể & **12 phân cảnh** (`brand_ribbon_stage.html`). |
| **Editorial / Grunge** | `light-grunge` | `16:9` & `9:16` | Voiceover hoặc Nhạc nhịp nhanh | Nền giấy grunge stop-motion 8fps PRNG theo seed, chữ Serif đậm, cọ sơn SVG `feDisplacementMap`, khung `[ ]`, tường chữ, Polaroid, 4 lớp biến thể (6 bảng màu gồm `ink-noir`) & **12 phân cảnh** (`light_grunge_stage.html`). |
| **Library (preset + layout)** | `dem-nguoc` | `16:9` & `9:16` | Voiceover + BGM `kinetic-funk` + pop SFX | Top 3→1 brutal-pop: nền màu phẳng, thẻ viền đen, chữ Anton, chuyển cảnh `skew`, đánh số đếm ngược (`template_library.py`). |
| **Library (preset + layout)** | `ban-tin` | `16:9` & `9:16` | Voiceover + BGM `corporate-clean` | Kiểu thời sự: nền navy, khối đỏ chéo, nhãn TIN NHANH, từ khoá tô vàng, camera đẩy chậm. |
| **Library (preset + layout)** | `neon` | `16:9` & `9:16` | Voiceover + BGM `minimal-tech` + pop SFX | Synthwave: sàn lưới, mặt trời vạch ngang, viền neon, chuyển cảnh `glitch`. |
| **Library (preset + layout)** | `pixel` | `16:9` & `9:16` | Voiceover + BGM `upbeat-social` + pop SFX | 8-bit: font VT323, vạch quét CRT, hộp thoại góc khía, chuyển cảnh pixel. |
| **Library (preset + layout)** | `chia-doi` | `16:9` & `9:16` | Voiceover + BGM `lofi-tech` | Split screen: clip thao tác thật ở nửa trên, tiêu đề + phụ đề + thanh giọng đọc ở nửa dưới. |
| **Music MV** | `music-mv` | `16:9` & `9:16` | ElevenLabs Music AI / Upload `.mp3`/`.wav` | Sáng tác bài hát có vocal hoặc dùng nhạc upload, Scribe STT căn Karaoke từng từ, 4 bối cảnh SVG, nhân vật 2D nhún theo BPM & nhép RMS (`music_mv_stage.html`). |

> **Nhóm Library:** 5 template trên dùng chung một engine (`render/template_library.py` + `render/assets/template_library/`: `base.css`, `motion.css`, `runtime.js`, `stage.js`, `presets/*.css`, `layouts/*.html`, `templates.json`). Mỗi template = preset màu/font + bảng đổi layout + chuyển cảnh + cờ words/camera/sfx. Script M2 chuẩn được chuyển thành props layout (`hook`, `stat`, `feature_clip`, `claim`, `cta`); clip thao tác được tách sẵn thành khung JPEG 30fps để Playwright tua theo `setTime(t)`. Thêm template mới thuộc nhóm này chỉ cần thêm preset CSS + mục trong `templates.json` + ID vào `LIBRARY_TEMPLATE_IDS`.

#### C. Kiểm duyệt Đầu ra (Technical QA)
Mọi renderer trả về `result_manifest` chứa khối `qa` (`technical_passed`, `product_media_present`, `passed`, `warnings`) đo trực tiếp bằng `ffprobe` (kiểm tra tồn tại file, stream video/audio hợp lệ, thời lượng thực tế khớp ngưỡng cho phép). Chỉ video có `qa.passed == True` mới được hiển thị là hoàn tất trên Studio.

---

## 6. Kiến trúc Cơ sở dữ liệu, Quyền & Lưu trữ

### 6.1. Lược đồ Postgres & Supabase (`AI-review-BE/supabase/migrations/`)

```mermaid
erDiagram
    AUTH_USERS ||--o| CREATORS : "user_id"
    AUTH_USERS ||--o| MERCHANTS : "user_id"
    CREATORS ||--o{ CREATOR_ACCOUNTS : "creator_id"
    MERCHANTS ||--o{ PRODUCTS : "merchant_id"
    PRODUCTS ||--o{ PRODUCT_KNOWLEDGE : "product_id"
    PRODUCTS ||--o{ SCRIPT_REVISIONS : "product_id"
    PRODUCTS ||--o{ GENERATION_JOBS : "product_id"
    PRODUCT_KNOWLEDGE ||--o{ SCRIPT_REVISIONS : "knowledge_version"

    PRODUCTS {
        uuid id PK
        uuid merchant_id FK
        text website_url UK
        text name
        text status
        int current_knowledge_version
    }
    PRODUCT_KNOWLEDGE {
        uuid id PK
        uuid product_id FK
        int version
        text status
        jsonb data
        jsonb sources
    }
    SCRIPT_REVISIONS {
        uuid id PK
        uuid product_id FK
        int knowledge_version
        int revision
        text status
        jsonb content
    }
    GENERATION_JOBS {
        uuid id PK
        uuid product_id FK
        text job_type
        text status
        text idempotency_key UK
        int pkb_version
        int script_revision
        text render_profile
        jsonb input_snapshot
        jsonb result_manifest
        text error
    }
```

- **5 Migration SQL chính:**
  - `20261006020041_creator_network.sql` & `20261006052010_merchant_registration.sql` & `20261009022808_profile_constraints_sync.sql`: Bảng `creators`, `creator_accounts`, `merchants` cùng trigger `set_updated_at()`, chuẩn hóa slug và ràng buộc profile.
  - `20261117020000_p1_pipeline_persistence.sql`: Bảng `products`, `product_knowledge`, `script_revisions`, `generation_jobs`; các trigger bảo vệ chuyển trạng thái hợp lệ (`queued <-> running -> completed/failed`), khóa chỉ 1 crawl job hoạt động/product (`generation_jobs_one_active_crawl`).
  - `20261125203500_p1_storage_and_multi_video.sql`:
    - Tạo 2 bucket private: `crawl-assets` (tối đa `20 MiB`, PNG/JPEG/WebP/WebM/MP4) và `rendered-videos` (tối đa `50 MiB`, MP4/JPEG/PNG) với RLS chỉ cho chủ sở hữu đọc thư mục mang `auth.uid()`.
    - Gỡ unique index `generation_jobs_one_video_per_revision` để **cho phép tạo nhiều biến thể video** trên cùng một `(product_id, script_revision, render_profile)` (vẫn chống retry trùng qua `idempotency_key`).
    - Định nghĩa RPC `delete_product_cascade(p_product_id, p_actor)` có `SECURITY DEFINER`, chặn xóa nếu còn job `queued`/`running`.
- **Chế độ Local Demo (`LOCAL_P1_MODE=1`):** `LocalDatabase` (`worker/api/local_db.py`) mô phỏng đầy đủ interface `Database` (`select`, `insert`, `update`, `rpc`, `delete_product_cascade`) bằng file JSON có khóa `threading.RLock()` tại `LOCAL_P1_DATA_DIR`.

---

## 7. Bề mặt REST API (`worker/api/routes.py`)

FastAPI worker phục vụ các nhóm endpoint chính sau (mọi đường dẫn P1 từ trình duyệt đều đi qua proxy FE `/api/p1/...`):

| Nhóm | Endpoints chính | Chức năng |
| :--- | :--- | :--- |
| **Health & Products** | `GET /health` · `GET/POST /products` · `GET /products/by-url` · `GET /products/{id}` · `GET /products/{id}/history` · `DELETE /products/{id}` | Kiểm tra sức khỏe service; tạo/tìm/xem lịch sử job + PKB + script; xóa dự án kèm dọn file storage & ổ đĩa. |
| **Crawl & Auth Browser** | `POST /products/{id}/crawl` · `POST /products/{id}/discovery/preflight` · `POST/GET /products/{id}/login/browser` · `POST /products/{id}/login/finish` | Đẩy job crawl (tùy chọn `enable_research`, `research_focus`, `research_urls`); kiểm tra yêu cầu đăng nhập và mở trình duyệt để user tự đăng nhập. |
| **PKB & AI Research** | `POST /products/{id}/pkb` · `GET /products/{id}/pkb/{v}` · `POST /products/{id}/pkb/{v}/revise` · `POST /products/{id}/pkb/{v}/research` · `POST /products/{id}/pkb/{v}/review` | Tạo/xem/sửa version PKB; chạy AI Research bổ sung tạo PKB version mới; submit/approve/reject PKB. |
| **Scripts & Design** | `POST /products/{id}/scripts` · `POST /products/{id}/scripts/generate` · `GET /products/{id}/scripts/{r}` · `POST /products/{id}/scripts/{r}/review` · `POST /products/{id}/scripts/{r}/design-suggest` | Tạo hoặc dùng AI viết/sửa kịch bản M2 tiếng Việt; duyệt script; gợi ý bảng màu theo brand website thật & phương án chống lặp. |
| **Specialized Script Generators** | `POST /products/{id}/modular-script` · `kinetic-script` · `stomp-script` · `swiss-script` · `composer-script` · `brand-ribbon-script` · `light-grunge-script` · `explainer-host-script` · `music-mv-script` · `music-mv-audio` | Sinh kịch bản chuyên biệt từng dòng template kèm anti-repetition history & biến thể thị giác; upload file nhạc nhị phân tối đa 25MB cho `music-mv`. |
| **Video Jobs & Media** | `POST /products/{id}/videos` · `GET/PATCH /jobs/{id}` · `POST /jobs/{id}/cancel` · `GET /jobs/{id}/video` · `GET /jobs/{id}/assets/{index}` | Đẩy job dựng video MP4; theo dõi/hủy job; stream video hỗ trợ HTTP `Range` (byte-serving) từ đĩa local hoặc Supabase Storage. |

---

## 8. Kiến trúc Frontend (`AI-review-FE`)

- **Định tuyến Next.js App Router (`src/app/`):**
  - Công khai: `/` (Landing), `/about`, `/price`, `/credits`, `/login`, `/signup`, `/reviews`, `/review/[id]`.
  - Creator: `/creator/create` (Studio chính), `/creator/project/[id]`, `/creator/history`, `/creator/library`, `/creator/campaigns`, `/creator/pipeline`.
  - Admin: `/admin` (quản trị `/admin/users`, `/admin/plans`, `/admin/tokens`, `/admin/pkb`, `/admin/videos`).
- **Tầng Server Proxy bảo mật:**
  - `/api/p1/[...path]` (`src/app/api/p1/[...path]/route.ts`): Chỉ cho phép whitelist regex đường dẫn hợp lệ, tự động gắn `x-service-token` (`P1_SERVICE_TOKEN` server-only) hoặc chuyển tiếp `Authorization: Bearer <jwt>` của người dùng, hỗ trợ truyền `access_token` qua query cho thẻ `<video>`/`<img>` và forward nguyên header `Range` / `Content-Range` / `Accept-Ranges`.
  - `/api/studio/sync` (`src/app/api/studio/sync/route.ts`): Dùng Supabase `service_role` đồng bộ số dư token, gói cước và tối đa 10 giao dịch gần nhất (`<= 1.8KB`) vào `app_metadata` để JWT luôn gọn nhẹ dưới giới hạn header 8KB.
- **Kiến trúc Trình tạo Video (`features/p1-local/` & `features/studio/`):**
  - `creator.tsx` + `entry.tsx`: Thanh chat khởi tạo gọn nhẹ, hỗ trợ chọn số lượng `1–10 video`, template, thời lượng, khung hình, dropdown `Âm thanh` gộp chung chế độ + nguồn SFX, ước tính token theo số lượng.
  - `flow.tsx`: Quản lý cả không gian **Automation** lẫn **Thủ công 6 bước**. Dùng cơ chế `viewEpochRef` + `AbortController` để cách ly hoàn toàn trạng thái giao diện theo từng dự án (chuyển dự án khác không hủy job backend đang chạy và không bị lem trạng thái).
  - `wave-3d.tsx`: Canvas 3D lưới sóng tông hổ phách–san hô ấm hiển thị tiến độ khi đang tạo video (tự dừng khi tab ẩn và tôn trọng `prefers-reduced-motion`).

---

## 9. Bảo mật, Quản trị Chi phí & Cấu hình Môi trường

### 9.1. Nguyên tắc Bảo mật
- **Ẩn toàn bộ secret ở Server:** Mọi API key (`GEMINI_API_KEY`, `DEEPSEEK_API_KEY`, `ELEVENLABS_API_KEY`, `FIRECRAWL_API_KEY`, `TAVILY_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `N8N_SERVICE_TOKEN`) chỉ nằm trong `.env` / `.env.local` (được gitignore), tuyệt đối không đưa vào biến `NEXT_PUBLIC_*` hay commit lên repo.
- **Bọc `SecretStr`:** `Settings` của worker dùng `pydantic.SecretStr`, ngăn rò rỉ khóa trong traceback, log hoặc repr.
- **Cô lập đường dẫn file (Path Traversal Prevention):** `resolve_page_asset_path()` và `resolve_music_upload_path()` kiểm tra sandbox bằng `Path.is_relative_to()` trước khi đọc/render.
- **Chống lộ thông tin validation:** FastAPI trả lỗi `422` chỉ kèm vị trí trường và mô tả lỗi, không lặp lại input thô của người dùng.

### 9.2. Chiến lược Tối ưu Chi phí
1. **Tách LLM theo vai trò:** M1 Extract/Research dùng endpoint chi phí thấp (`role="extract"`), tách biệt với M2 viết kịch bản/thiết kế (`role=None`).
2. **Trần chi phí & Credit:** `JOB_COST_LIMIT_USD` chặn job vượt ngân sách; `FIRECRAWL_MAX_PAGES=10` bảo vệ credit gói Free; Tavily mặc định `basic` (`1` credit).
3. **Đa tầng Cache trên đĩa:**
   - `_scene_cache/` (SHA-256) tránh render lại các scene không đổi.
   - `elevenlabs_cache/` (`sfx/`, `bgm/`, `songs/`, `vocal_tags/`, `.scribe.json`) lưu WAV 48kHz & timestamps để mỗi prompt/câu hát chỉ gọi API đúng 1 lần.
   - TTS cache theo hash giọng đọc + nội dung.

### 9.3. Các Biến Môi trường Chính *(chỉ ghi tên biến & công dụng)*

| File cấu hình | Biến môi trường | Mặc định / Công dụng |
| :--- | :--- | :--- |
| `AI-review-BE/services/worker/.env` | `LOCAL_P1_MODE`, `ALLOW_LOCAL_LOGIN_BROWSER` | `0` dùng Supabase thật (`1` dùng JSON DB local); bật cửa sổ trình duyệt đăng nhập thủ công trên máy local. |
| | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `N8N_SERVICE_TOKEN` | Kết nối Postgres/Storage và xác thực nội bộ giữa FE proxy và Worker API. |
| | `LLM_PROVIDER`, `LLM_MODEL`, `LLM_BASE_URL`, `LLM_MAX_OUTPUT_TOKENS`, `DEEPSEEK_API_KEY`, `GEMINI_API_KEY`, `FREEMODEL_API_KEY` | Cấu hình LLM chính (M2, design-suggest, motion scripts). |
| | `LLM_EXTRACT_PROVIDER`, `LLM_EXTRACT_MODEL`, `LLM_EXTRACT_BASE_URL`, `LLM_EXTRACT_API_KEY` | Cấu hình LLM riêng cho M1 Extract & Research Lần 2. |
| | `TAVILY_API_KEY`, `TAVILY_SEARCH_DEPTH`, `TAVILY_EXTRACT_DEPTH` | Search & Extract Lần 2 (mặc định `basic`; bỏ trống tự fallback DuckDuckGo + `httpx`). |
| | `FIRECRAWL_API_KEY`, `FIRECRAWL_MAX_PAGES`, `FIRECRAWL_ONLY_MAIN_CONTENT` | Fallback 3 tầng cho Lần 1 Crawl & Screenshot (mặc định tối đa `10` trang/job). |
| | `TTS_PROVIDER`, `TTS_VOICE`, `TTS_RATE`, `GEMINI_TTS_MODEL`, `ELEVENLABS_API_KEY`, `ELEVENLABS_MODEL_ID`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_LANGUAGE_CODE` | Cấu hình TTS (`edge` / `elevenlabs` / `gemini`) và ElevenLabs Audio/Music/Scribe. |
| | `RENDER_SCENE_WORKERS`, `RENDER_SCENE_CACHE_ENABLED`, `RENDER_SCENE_CACHE_MAX_MB`, `FFMPEG_BIN`, `FFPROBE_BIN`, `VIDEO_OUTPUT_DIR` | Pool worker render Playwright (`3`), cache scene SHA-256 (`1024 MB`), đường dẫn FFmpeg & thư mục xuất MP4. |
| | `M1_CRAWL_MAX_PAGES`, `M1_CRAWL_CONCURRENCY`, `M1_CRAWL_MIN_INTERVAL_S`, `M1_CRAWL_LANGUAGES`, `RUNNER_POLL_INTERVAL_S`, `JOB_COST_LIMIT_USD` | Tham số cào web, chu kỳ poll runner (`5s`) và trần chi phí job. |
| `AI-review-FE/.env.local` | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_WORKER_API_URL` | Biến công khai trỏ tới Supabase và Worker API. |
| | `SUPABASE_SERVICE_ROLE_KEY`, `P1_LOCAL_MODE`, `P1_API_BASE_URL`, `P1_SERVICE_TOKEN` | Biến server-only cho `/api/studio/sync` và proxy `/api/p1/*`. |

---

## 10. Vận hành Local & Quy trình CI/CD

### 10.1. Chạy trên Windows Local
- **Khởi động nhanh:** Chạy `start-reviewlab.bat` ở thư mục gốc. Script kiểm tra `.venv` & `.env`, tự bật Supabase Local bằng Docker (nếu Docker Desktop đang chạy), mở 3 cửa sổ tách biệt:
  1. Worker API (`uvicorn worker.main:app --reload --host 127.0.0.1 --port 8000 --env-file .env`)
  2. Job Runner (`python -m worker.runner --types crawl,video`)
  3. Frontend Next.js (`corepack pnpm dev --hostname 127.0.0.1`)
- **Dừng hệ thống:** Chạy `stop-reviewlab.bat` để tắt các tiến trình FE, Worker API và Job Runner.

### 10.2. Pipeline CI Monorepo (`.github/workflows/ci.yml`)
Mỗi khi có Pull Request hoặc Push lên `main` / `staging` / `dev`:
1. **Job `changes`:** Dùng `git diff` xác định thay đổi thuộc `AI-review-BE/services/worker/**` (`worker=true`) hay `AI-review-FE/**` (`web=true`).
2. **Job `worker` (khi `worker=true`):** Cài Python 3.12 qua `uv sync --locked`, cài `ffmpeg` + Playwright Chromium, chạy lần lượt `ruff check .`, `ruff format --check .`, `pyright`, và `pytest`.
3. **Job `web` (khi `web=true`):** Cài `pnpm 11.3.0` + `Node.js 24` (`pnpm install --frozen-lockfile`), chạy `pnpm lint`, `pnpm exec next typegen && pnpm exec tsc --noEmit`, và `pnpm test`.
