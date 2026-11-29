<div align="center">

# CodeCast AI

**Chuyển đổi URL sản phẩm (SaaS / Web App / AI Tool) thành video review & promo ngắn chuẩn `9:16` / `16:9` (`720p` / `1080p`) hoàn toàn tự động.**

**Tiếng Việt** · [English](./README.en.md)

[![Next.js](https://img.shields.io/badge/Next.js-16.3-000000?logo=nextdotjs&logoColor=white)](./AI-review-FE)
[![React](https://img.shields.io/badge/React-19.2-149ECA?logo=react&logoColor=white)](./AI-review-FE)
[![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)](./AI-review-BE/services/worker)
[![FastAPI](https://img.shields.io/badge/FastAPI-Worker-009688?logo=fastapi&logoColor=white)](./AI-review-BE/services/worker)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%7C%20Auth%20%7C%20Storage-3ECF8E?logo=supabase&logoColor=white)](./AI-review-BE/supabase)
[![FFmpeg](https://img.shields.io/badge/Render-Playwright%20%2B%20FFmpeg-007808?logo=ffmpeg&logoColor=white)](./AI-review-BE/services/worker/src/worker/render)

</div>

---

## Ảnh & Video Demo (Kết quả xuất thật từ CodeCast AI)

> Bấm vào bất kỳ bản xem trước động (GIF) hoặc liên kết **Xem MP4 đầy đủ** bên dưới để mở/tải video gốc kèm âm thanh.

### 1. Motion Graphics Templates (Playwright 30fps Song Song → FFmpeg)

| `modular-saas` (SaaS Launch · 120 BPM · 16:9) | `stomp-typo` (Stomp Grid · 1080p · 16:9) |
| :---: | :---: |
| [![Modular SaaS Demo Preview](./docs/media/preview-modular-saas.gif)](./docs/media/demo-modular-saas-16x9.mp4) | [![Stomp Typo Demo Preview](./docs/media/preview-stomp-typo.gif)](./docs/media/demo-stomp-typo-16x9.mp4) |
| [Xem video MP4 đầy đủ (720p · có âm thanh)](./docs/media/demo-modular-saas-16x9.mp4) | [Xem video MP4 đầy đủ (1080p · có âm thanh)](./docs/media/demo-stomp-typo-16x9.mp4) |

### 2. P1 Canvas Review Templates (Chụp & Quay giao diện thật · `16:9` & `9:16`)

| Review Ngang (`16:9` · Preview động) | Khung hình `16:9` (Desktop) | Khung hình `9:16` (Shorts / Reels / TikTok) |
| :---: | :---: | :---: |
| [![Canvas 16:9 Preview](./docs/media/preview-canvas-16x9.gif)](./AI-review-FE/public/video-template/s03-centered/16x9.mp4) | [![Canvas 16:9 Still](./AI-review-FE/public/video-template/s03-centered/16x9.png)](./AI-review-FE/public/video-template/s03-centered/16x9.mp4) | <a href="./AI-review-FE/public/video-template/s03-centered/9x16.mp4"><img src="./AI-review-FE/public/video-template/s03-centered/9x16.png" alt="Canvas 9:16 Still" width="180" /></a> |
| [Xem MP4 16:9 đầy đủ](./AI-review-FE/public/video-template/s03-centered/16x9.mp4) | [Xem MP4 16:9](./AI-review-FE/public/video-template/s03-centered/16x9.mp4) | [Xem MP4 9:16](./AI-review-FE/public/video-template/s03-centered/9x16.mp4) |

<details>
<summary><strong>Xem thêm ảnh khung hình sắc nét (1280px)</strong></summary>

| `modular-saas` (Bauhaus & Zoom Tunnel) | `stomp-typo` (3-Color Flat Blocking) |
| :---: | :---: |
| ![Modular SaaS Still](./docs/media/still-modular-saas.png) | ![Stomp Typo Still](./docs/media/still-stomp-typo.png) |

</details>

---

## Điểm nổi bật

- **Cào dữ liệu 2 tầng (Direct Crawl + AI Research):**
  - **Lần 1 (Ưu tiên trực tiếp từ máy):** Crawl4AI + Playwright cào nội dung tuân thủ `robots.txt` / `sitemap.xml`, chụp ảnh từng vùng giao diện (Hero, Features, Pricing — tự làm mờ phần tử nhạy cảm), quay clip thao tác `.webm` có con trỏ giả lập; tích hợp **Firecrawl `/v2/scrape` fallback 3 tầng** khi trang bị WAF, lỗi render hoặc trắng nội dung.
  - **Lần 2 (AI Research bổ sung):** Dùng **Tavily `/search` & `/extract`** (tự fallback DuckDuckGo + `httpx`) để lấp các khoảng trống thông tin và hợp nhất theo luật `merge_direct_priority` — giữ nguyên 100% dữ liệu thật từ Lần 1.
  - **Product Knowledge Base (PKB v0.3):** Chuẩn hóa dữ liệu sản phẩm kèm trích dẫn `evidence` đối chiếu ngược với trang gốc và tự gắn cờ xung đột giá (`conflicts`).
- **Dual-LLM linh hoạt theo vai trò:** Tách riêng provider, model và API key giữa **M1 Extract / Research** (`role="extract"`) và **M2 Kịch bản / Design / Motion** (`role=None`) — hỗ trợ **Gemini** (`google-genai`), **DeepSeek**, mọi cổng **OpenAI-compatible**, và chế độ `fixture` offline cho kiểm thử.
- **9 Template Video + Render Song Song theo Cảnh:**
  - **4 Canvas Templates** (Pillow + FFmpeg, nhẹ CPU, tối ưu cho video review có giọng đọc tiếng Việt).
  - **4 Motion Graphics Templates** + **1 Template `modular-composer` (kho 14 scene dùng chung)** chạy trên lõi `scene_renderer.py`: 2–4 Playwright workers song song, chia sẻ font cache theo worker, `StageUtils.fitText()` memoization + `text_budget.py` chống cắt chữ, Alpha Compositing phủ đồ họa lên clip `.webm` thật, SHA-256 Scene Cache và FFmpeg `-preset fast`.
- **Anti-Repetition Engine:** Tự đọc lịch sử 20 video gần nhất của sản phẩm; video đầu tiên trích **màu thương hiệu thật** từ ảnh chụp website, từ video thứ 2 tự động xoay vòng bảng màu, bố cục cảnh, góc kể chuyện, họa tiết nền và cấu trúc nhịp trống để không lặp khuôn.
- **Giọng đọc TTS, Phụ đề từng từ & Nhạc đồng bộ BPM:** Hỗ trợ **Edge TTS** (đọc liền mạch + `WordBoundary`, fallback `gTTS`), **ElevenLabs** (`with-timestamps` + SFX/Music/Vocal Tag theo lưới BPM), **Gemini TTS**, 6 bản nhạc nền cục bộ có Auto-Ducking và phụ đề `.ass` nhảy từng từ.
- **Creator Studio 2 chế độ + Trang Quản trị:**
  - **Automation 1 chạm:** Dán URL → tự động cào, trích PKB, viết kịch bản, chọn màu & xuất MP4 (hỗ trợ nút **Dừng** hủy job trực tiếp).
  - **Thủ công 6 bước:** Kiểm soát chi tiết từng tư liệu, chỉnh sửa PKB/kịch bản, chọn template với Live Preview; hỗ trợ đăng nhập trình duyệt cục bộ cho website cần login.

---

## Kiến trúc hệ thống

```mermaid
flowchart LR
    U["URL sản phẩm"] --> P1["Lần 1: Crawl4AI + Playwright (Firecrawl fallback)"]
    U --> P2["Lần 2: AI Research (Tavily / DuckDuckGo)"]
    P1 --> PKB["PKB v0.3 (Merge ưu tiên máy + Anti-Hallucination)"]
    P2 --> PKB
    PKB --> M2["M2 / Motion Script Gen + Brand Color + Anti-Repetition"]
    M2 --> AU["Âm thanh (Edge / ElevenLabs / Gemini TTS + BGM/SFX)"]
    M2 --> RN["Render Engine (Pillow+FFmpeg / Parallel Playwright Scenes)"]
    AU --> RN
    RN --> QA["FFprobe QA & Storage (MP4 9:16 / 16:9)"]
```

### 4 tiến trình khi chạy Local

| Thành phần | Công nghệ | Cổng mặc định | Vai trò |
|---|---|---|---|
| **Frontend Web App** | Next.js 16 (App Router) | `3000` | Landing (VI/EN, Sáng/Tối), Creator Studio, Admin & Server Proxy `/api/p1/*` |
| **Worker API** | FastAPI + Uvicorn | `8000` | REST API quản lý sản phẩm, PKB, sinh kịch bản, gợi ý thiết kế, phát luồng MP4/ảnh |
| **Job Runner** | Python Worker (`worker.runner`) | *(background)* | Poll hàng đợi `generation_jobs` thực thi tác vụ nặng: crawl, chụp/quay web, extract PKB & render MP4 |
| **Supabase Local** | Docker (Postgres, Auth, Storage) | `54321` / Studio `54323` | Cơ sở dữ liệu có RLS, JWT Auth và bucket lưu trữ `crawl-assets`, `rendered-videos` |

---

## Kho 9 Template Video

| Nhóm | Template ID | Kiến trúc Render | Đặc trưng nổi bật |
|---|---|---|---|
| **P1 Canvas** | `offset-shadow` | Pillow + FFmpeg | Neo-brutalist viền đậm, bóng cứng lệch góc, paper grain, Ken Burns 4× supersample |
| **P1 Canvas** | `offset-shadow-lite` | Pillow + FFmpeg | Tối giản thoáng với số thứ tự rỗng viền (`01`, `02`...), 1 thẻ trắng tâm điểm |
| **P1 Canvas** | `social-media` | Pillow + FFmpeg | Poster dạng Instagram Story, thẻ `@brand ✓`, thanh tiến độ theo cảnh, phụ đề `karaoke-pop` |
| **P1 Canvas** | `review-pro` | Pillow + FFmpeg | Khung trình duyệt macOS tối giản nền tối, tối đa không gian cho ảnh/clip demo thật |
| **Motion** | `kinetic-promo` | Parallel Playwright → FFmpeg | 12 loại cảnh agency giàu động lực, hỗ trợ cả Voiceover hoặc `music-sfx` |
| **Motion** | `modular-saas` | Parallel Playwright → FFmpeg | 11 loại cảnh ra mắt SaaS + zoom tunnel 12 tầng & hình khối Bauhaus (120 BPM) |
| **Motion** | `stomp-typo` | Parallel Playwright → FFmpeg | 1–2 từ IN HOA mỗi beat trên nền 3-Color Flat Blocking, đồng bộ trống (116/128/138 BPM) |
| **Motion** | `swiss-lab` | Parallel Playwright → FFmpeg | Phong cách Swiss Editorial: radar, particle, 3D depth carousel gài ảnh web thật (120 BPM) |
| **Modular** | `modular-composer` | Parallel Playwright → FFmpeg | **Kho 14 scene dùng chung**, xoay vòng 2 tầng không lặp, Dynamic Brand Theme, khóa theo `WordTiming` TTS & hỗ trợ overlay clip `.webm` |

---

## Công nghệ sử dụng (Tech Stack)

- **Frontend (`AI-review-FE`):** Next.js `16.3.8`, React `19.2.8`, TypeScript `5`, Tailwind CSS `4`, shadcn/ui, Lucide React, `@supabase/supabase-js`.
- **Backend & AI (`AI-review-BE`):** Python `3.12` (`uv`), FastAPI, Uvicorn, Pydantic v2, `crawl4ai==0.9.4`, Playwright Chromium, `google-genai`, `httpx`, `jsonschema`.
- **Xử lý Media & Âm thanh:** FFmpeg / FFprobe, Pillow, `edge-tts`, `gtts`, ElevenLabs API (TTS + Timestamps + SFX + Music).
- **Cơ sở dữ liệu & Hạ tầng:** Supabase (PostgreSQL + RLS + RPCs + Auth + Storage), Docker Desktop.

---

## Cấu trúc thư mục

```text
CodeCast AI/
├── AI-review-BE/                        # Backend Python (FastAPI + Runner + Render) & Supabase
│   ├── services/worker/src/worker/
│   │   ├── main.py                      # FastAPI entrypoint (:8000)
│   │   ├── settings.py                  # Cấu hình đọc từ .env
│   │   ├── api/                         # REST routes, Supabase client, Local JSON DB, Storage
│   │   ├── auth/                        # Đăng nhập trình duyệt local cho site yêu cầu login
│   │   ├── m1/                          # Crawl4AI, Firecrawl fallback, Tavily Research, PKB v0.3, Dual-LLM
│   │   ├── m2/                          # Sinh & tự sửa kịch bản review tiếng Việt có kiểm chứng fact
│   │   ├── runner/                      # Job Runner xử lý hàng đợi crawl & video + hủy job
│   │   └── render/                      # 9 template, scene_renderer song song, TTS/BGM/SFX, Anti-Repetition
│   ├── supabase/migrations/             # Schema Postgres, RLS, RPCs & Storage buckets
│   └── docs/                            # Đặc tả kỹ thuật, ADR & JSON schema contracts
├── AI-review-FE/                        # Frontend Next.js 16 + React 19 + Tailwind CSS 4
│   └── src/
│       ├── app/                         # App Router pages & Server Proxy (/api/p1/*, /api/studio/sync)
│       ├── features/p1-local/           # Creator Studio (Automation & Thủ công 6 bước)
│       ├── features/studio/             # Quản trị Admin (users, plans, tokens, PKB)
│       ├── features/auth/               # Supabase Auth & phân quyền creator / admin
│       └── features/marketing/          # Landing page, bảng giá (VI/EN, Sáng/Tối)
├── docs/media/                          # Ảnh khung hình, GIF xem trước & video MP4 demo
├── start-reviewlab.bat                  # Khởi động nhanh toàn bộ hệ thống (Windows)
├── stop-reviewlab.bat                   # Dừng nhanh FE, Worker API và Job Runner
├── README.md                            # Tài liệu trình bày dự án (Tiếng Việt)
├── README.en.md                         # Project documentation (English)
├── SYSTEM-OVERVIEW.md                   # Tài liệu kiến trúc chi tiết & bàn giao kỹ thuật
├── memory.md                            # Hiện trạng nhanh & nhật ký phát triển theo phiên
├── GEMINI.md                            # Quy tắc làm việc cho AI Agent trong workspace
└── LOCAL-SETUP.md                       # Ghi chú thiết lập môi trường ban đầu
```

---

## Cài đặt & Chạy Local (Windows)

### 1. Yêu cầu môi trường
- **Node.js 24+** kèm Corepack (`pnpm@11.3.0`)
- **Python 3.12** (`>=3.12,<3.13`) và `uv`
- **FFmpeg & FFprobe** đã cài sẵn trên `PATH`
- **Docker Desktop** *(nếu chạy Supabase Local; có thể bỏ qua khi bật `LOCAL_P1_MODE=1`)*

### 2. Cài đặt Dependencies

```powershell
# Frontend (dùng corepack pnpm trên Windows)
cd AI-review-FE
corepack pnpm install --frozen-lockfile

# Backend Worker
cd ..\AI-review-BE\services\worker
python -m uv sync --frozen --link-mode copy
.\.venv\Scripts\playwright.exe install chromium
```

### 3. Cấu hình biến môi trường

Sao chép từ `.env.example` và điền key tương ứng (**không commit** `.env` hoặc `.env.local`):

- **Backend (`AI-review-BE/services/worker/.env`):**
  - **Cơ sở dữ liệu:** `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `N8N_SERVICE_TOKEN` *(hoặc đặt `LOCAL_P1_MODE=1` để chạy JSON DB cục bộ)*.
  - **LLM (hỗ trợ Dual-LLM):** `LLM_PROVIDER` (`gemini` | `freemodel` | `fixture`), `LLM_MODEL`, `GEMINI_API_KEY` / `DEEPSEEK_API_KEY` / `FREEMODEL_API_KEY`, và nhóm `LLM_EXTRACT_*` nếu tách riêng model/key cho M1.
  - **Search / Crawl bổ trợ (tùy chọn):** `TAVILY_API_KEY` (Research Lần 2), `FIRECRAWL_API_KEY` (Fallback Lần 1 + Screenshot).
  - **Âm thanh (tùy chọn):** `TTS_PROVIDER` (`edge` | `elevenlabs` | `gemini`), `ELEVENLABS_API_KEY`.
- **Frontend (`AI-review-FE/.env.local`):**
  - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
  - `P1_LOCAL_MODE=1`, `P1_API_BASE_URL=http://127.0.0.1:8000`, `P1_SERVICE_TOKEN=<khớp N8N_SERVICE_TOKEN>`

### 4. Khởi chạy hệ thống

- **Khởi động Supabase Local *(nếu dùng Supabase)*:**
  ```powershell
  cd AI-review-BE
  corepack pnpm dlx supabase@2.119.0 start --exclude vector,logflare
  ```
- **Khởi động nhanh FE + Worker API + Job Runner:**
  ```powershell
  .\start-reviewlab.bat
  ```
  - Web App: `http://127.0.0.1:3000`
  - Worker Swagger API: `http://127.0.0.1:8000/docs`
  - Supabase Studio: `http://127.0.0.1:54323`
- **Dừng dịch vụ:**
  ```powershell
  .\stop-reviewlab.bat
  ```

---

## Kiểm tra chất lượng (Lint, Typecheck & Test)

```powershell
# Backend (từ AI-review-BE\services\worker)
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m ruff format --check .
.\.venv\Scripts\python.exe -m pyright
.\.venv\Scripts\python.exe -m pytest

# Frontend (từ AI-review-FE)
corepack pnpm lint
corepack pnpm exec next typegen
corepack pnpm exec tsc --noEmit
corepack pnpm test
corepack pnpm build
```

---

## Tài liệu tham khảo trong Repo

- [README.en.md](./README.en.md) — Phiên bản tiếng Anh song song của tài liệu này.
- [memory.md](./memory.md) — **Đọc đầu tiên** để nắm nhanh cấu hình LLM hiện tại, thay đổi mới nhất và nhật ký từng phiên làm việc.
- [SYSTEM-OVERVIEW.md](./SYSTEM-OVERVIEW.md) — Phân tích sâu kiến trúc E2E, luồng Crawl → PKB → Script → Audio → Render & Anti-Repetition.
- [GEMINI.md](./GEMINI.md) — Quy tắc làm việc cho AI Agent trong workspace.
- [LOCAL-SETUP.md](./LOCAL-SETUP.md) — Ghi chú dựng môi trường local ban đầu.

---

## Nhóm phát triển & Đồng tác giả

Nền tảng gốc của hệ thống **CodeCast AI** được xây dựng và phát triển chung bởi cả team:

- **Nguyễn Hữu Hưng** ([@NguyenHuuHung-Dev](https://github.com/NguyenHuuHung-Dev))
- **Hữu Hoàng**
- **Văn Vũ**
- **Quang Thông**
- **Quang Khánh**
- **Hữu Định**
