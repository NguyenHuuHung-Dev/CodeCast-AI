<div align="center">

# CodeCast AI

**Chuyển đổi URL sản phẩm (SaaS / Web App / AI Tool) thành video review, promo, brand anthem & music MV chuẩn `9:16` / `16:9` (`720p` / `1080p`) hoàn toàn tự động.**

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
- **Dual-LLM linh hoạt theo vai trò:** Tách riêng provider, model, base URL và API key giữa **M1 Extract / Research** (`role="extract"`, dùng biến `LLM_EXTRACT_*`) và **M2 Kịch bản / Design / Motion** (`role=None`, dùng biến `LLM_*`) — hỗ trợ **DeepSeek** chính hãng, **Gemini** (`google-genai`), các cổng **OpenAI-compatible** (như PGS Grove), và chế độ `fixture` offline cho kiểm thử.
- **13 Template Video chính (+ 4 preset cổ điển) & Render Song Song theo Cảnh:**
  - **4 P1 Canvas Templates** (`offset-shadow`, `offset-shadow-lite`, `social-media`, `review-pro` — dựng bằng Pillow + FFmpeg, nhẹ CPU).
  - **4 Motion Graphics Templates** (`kinetic-promo`, `modular-saas`, `stomp-typo`, `swiss-lab`).
  - **1 Modular Composer** (`modular-composer`): kho **14 scene dùng chung**, xoay vòng không hoàn lại 2 tầng, overlay clip `.webm` trong suốt, khóa nhịp theo `WordTiming` TTS.
  - **3 Editorial / Character / Brand Templates thế hệ mới:** `explainer-host` (nhân vật Host 2D SVG biến hóa 4 lớp + 13 micro-scene), `brand-ribbon` (ruy-băng Bézier + con trỏ Figma + 12 cảnh), `light-grunge` (tạp chí giấy grunge stop-motion 8fps PRNG + 12 cảnh, hỗ trợ cả Voiceover lẫn `music-sfx` nhịp nhanh).
  - **1 Music MV Template** (`music-mv`): sáng tác bài hát rap/pop có vocal bằng **ElevenLabs Music AI** (hoặc upload `.mp3`/`.wav`), căn Karaoke từng từ bằng **ElevenLabs Scribe STT** + hoạt hình 2D nhún BPM/RMS.
  - Toàn bộ template HTML/SVG/Canvas hiện đại chạy trên lõi `scene_renderer.py`: 2–4 Playwright workers song song (`RENDER_SCENE_WORKERS=3`), đồng hồ 30fps xác định qua `stage_utils.js`, khóa tràn chữ `text_budget.py`, Content-Addressed Scene Cache SHA-256 (`_scene_cache/`), ghép FFmpeg `concat`/`xfade` tự bù `xfade_pad_s`, nén nền `sidechaincompress` và kiểm duyệt `ffprobe` QA.
- **Anti-Repetition & Chạy tuần tự nhiều biến thể (`1–10 video`):** Tự đọc lịch sử 20 video `completed` gần nhất của sản phẩm + lịch sử cục bộ; biến hóa **4 lớp thị giác** (bảng màu / dark mode, họa tiết nền, khung thẻ / nét cọ, bố cục / nhân vật 2D). Trong chế độ Automation, crawl & PKB chỉ chạy **1 lần**, token được trừ ngay trước khi dựng từng video, và mỗi video hoàn tất cập nhật ngay vào lịch sử để biến thể kế tiếp tự xoay không trùng khuôn.
- **Âm thanh, Giọng đọc TTS, Scribe Karaoke & Nhạc đồng bộ BPM:** Hỗ trợ **ElevenLabs** (TTS `with-timestamps` + 9 giọng studio, Sound Effects, Music AI, **Scribe STT** căn Karaoke từng từ, disk cache đa tầng `elevenlabs_cache/`), **Edge TTS** (2 giọng tiếng Việt miễn phí + `WordBoundary`, fallback `gTTS`), **Gemini TTS**, 6 bản nhạc nền 48kHz cục bộ có Auto-Ducking, tổng hợp giọng đọc liền mạch (`synthesize_continuous`) và phụ đề `.ass` nhảy từng từ.
- **Creator Studio 2 chế độ + Trang Quản trị:**
  - **Automation 1 chạm (`1–10 video`):** Thanh chat gọn nhẹ với ô chọn **Số lượng (`1–10`)**, dropdown **Âm thanh** gộp chung chế độ + nguồn SFX (`Nhạc + SFX · ElevenLabs` / `Nhạc + SFX · Mặc định` / `Giọng đọc + Nhạc`), lưới sóng 3D `Wave3DCanvas` hiển thị tiến độ, nút **Dừng**, và cô lập trạng thái theo từng dự án (`viewEpochRef` + `AbortController` — chuyển dự án không hủy job nền và không lem UI).
  - **Thủ công 6 bước:** Chỉnh sửa PKB và chạy thêm AI Research trực tiếp tại Bước 3, sửa kịch bản theo từng phân cảnh, upload `.mp3`/`.wav` cho `music-mv`, Live Preview, và mở trình duyệt đăng nhập local **chỉ khi chọn Thủ công + Cần đăng nhập**.

---

## Kiến trúc hệ thống

```mermaid
flowchart LR
    U["URL sản phẩm"] --> P1["Lần 1: Crawl4AI + Playwright (Firecrawl fallback)"]
    U --> P2["Lần 2: AI Research (Tavily / DuckDuckGo)"]
    P1 --> PKB["PKB v0.3 (Merge ưu tiên máy + Anti-Hallucination)"]
    P2 --> PKB
    PKB --> M2["M2 / 9 Specialized Script Generators + Brand Color + Anti-Repetition"]
    M2 --> AU["Âm thanh: ElevenLabs (TTS/SFX/Music/Scribe) · Edge · Gemini TTS + BGM/SFX"]
    M2 --> RN["Render Engine (Pillow+FFmpeg / Parallel Playwright Scenes)"]
    AU --> RN
    RN --> QA["FFprobe QA & Storage (MP4 9:16 / 16:9)"]
```

### 4 tiến trình khi chạy Local

| Thành phần | Công nghệ | Cổng mặc định | Vai trò |
|---|---|---|---|
| **Frontend Web App** | Next.js 16 (App Router) | `3000` | Landing (VI/EN, Sáng/Tối), Creator Studio, Admin & Server Proxy `/api/p1/*` |
| **Worker API** | FastAPI + Uvicorn | `8000` | REST API quản lý sản phẩm, PKB, sinh kịch bản, gợi ý thiết kế, phát luồng MP4/ảnh (`Range`) |
| **Job Runner** | Python Worker (`worker.runner`) | *(background)* | Poll hàng đợi `generation_jobs` thực thi tác vụ nặng: crawl, chụp/quay web, extract PKB & render MP4 |
| **Supabase Local** | Docker (Postgres, Auth, Storage) | `54321` / Studio `54323` | Cơ sở dữ liệu có RLS, JWT Auth và bucket lưu trữ `crawl-assets`, `rendered-videos` |

---

## Kho 13 Template Video (+ 4 preset cổ điển)

| Nhóm | Template ID | Tỷ lệ | Kiến trúc Render | Đặc trưng nổi bật |
|---|---|---|---|---|
| **P1 Canvas** | `offset-shadow` | `16:9` & `9:16` | Pillow + FFmpeg | Neo-brutalist viền đậm, bóng cứng lệch góc, paper grain, Ken Burns 4× supersample |
| **P1 Canvas** | `offset-shadow-lite` | `16:9` & `9:16` | Pillow + FFmpeg | Tối giản thoáng với số thứ tự rỗng viền (`01`, `02`...), 1 thẻ trắng tâm điểm |
| **P1 Canvas** | `social-media` | `16:9` & `9:16` | Pillow + FFmpeg | Poster dạng Instagram Story, thẻ `@brand ✓`, thanh tiến độ theo cảnh, phụ đề `karaoke-pop` |
| **P1 Canvas** | `review-pro` | `16:9` & `9:16` | Pillow + FFmpeg | Khung trình duyệt macOS tối giản nền tối, tối đa không gian cho ảnh/clip demo thật |
| **Motion** | `kinetic-promo` | `16:9` & `9:16` | Parallel Playwright → FFmpeg | 12 loại cảnh agency giàu động lực, hỗ trợ cả Voiceover lẫn `music-sfx` |
| **Motion** | `modular-saas` | `16:9` (cố định) | Parallel Playwright → FFmpeg | 11 loại cảnh ra mắt SaaS + zoom tunnel 12 tầng & hình khối Bauhaus, thuần nhạc + SFX (120 BPM) |
| **Motion** | `stomp-typo` | `16:9` & `9:16` | Parallel Playwright → FFmpeg | 1–2 từ IN HOA mỗi beat trên nền 3-Color Flat Blocking, đồng bộ trống (116/128/138 BPM) |
| **Motion** | `swiss-lab` | `9:16` (cố định) | Parallel Playwright → FFmpeg | Phong cách Swiss Editorial: radar, particle, 3D depth carousel gài ảnh web thật (120 BPM) |
| **Modular** | `modular-composer` | `16:9` & `9:16` | Parallel Playwright → FFmpeg | **Kho 14 scene dùng chung**, xoay vòng 2 tầng không lặp, Dynamic Brand Theme, khóa nhịp `WordTiming` TTS & overlay `.webm` |
| **Editorial / 2D** | `explainer-host` | `9:16` & `16:9` | Parallel Playwright → FFmpeg | Nhân vật Host 2D SVG biến hóa 4 lớp (giới tính, 10 kiểu tóc, 6 kính, phụ kiện, bảng màu/nền/khung thẻ/bố cục), nhép khẩu hình RMS & **13 micro-scene** |
| **Editorial / Kinetic** | `brand-ribbon` | `16:9` & `9:16` | Parallel Playwright → FFmpeg | Đường cong Bézier ruy-băng đa sắc, con trỏ Figma kéo bo góc & đa giác, Pill Portal Zoom, biến thể 4 lớp & **12 phân cảnh** |
| **Editorial / Grunge** | `light-grunge` | `9:16` & `16:9` | Parallel Playwright → FFmpeg | Tạp chí giấy grunge stop-motion 8fps PRNG, chữ Serif đậm, cọ sơn SVG `feDisplacementMap`, 6 bảng màu (gồm `ink-noir`), biến thể 4 lớp & **12 phân cảnh** (Voiceover hoặc `music-sfx` nhanh) |
| **Library** | `dem-nguoc` | `16:9` & `9:16` | Playwright → FFmpeg (`template_library.py`) | Top 3→1 kiểu brutal-pop: nền màu phẳng mỗi cảnh, thẻ viền đen, chữ Anton, tiếng pop, chuyển cảnh `skew` |
| **Library** | `ban-tin` | `16:9` & `9:16` | Playwright → FFmpeg (`template_library.py`) | Kiểu thời sự: nền navy, khối đỏ chéo, nhãn TIN NHANH, từ khoá tô vàng, camera đẩy chậm |
| **Library** | `neon` | `16:9` & `9:16` | Playwright → FFmpeg (`template_library.py`) | Synthwave: sàn lưới hồng–lục lam, mặt trời vạch ngang, viền neon, chuyển cảnh `glitch` |
| **Library** | `pixel` | `16:9` & `9:16` | Playwright → FFmpeg (`template_library.py`) | Game 8-bit: font VT323, vạch quét CRT, hộp thoại góc khía, chuyển cảnh pixel |
| **Library** | `chia-doi` | `9:16` & `16:9` | Playwright → FFmpeg (`template_library.py`) | Split screen: nửa trên là clip thao tác thật, nửa dưới là tiêu đề + phụ đề + thanh giọng đọc |
| **Music MV** | `music-mv` | `9:16` & `16:9` | Parallel Playwright → FFmpeg | Sáng tác bài hát rap/pop có vocal bằng ElevenLabs Music AI (hoặc upload `.mp3`/`.wav`), Scribe STT căn Karaoke từng từ, hoạt hình 2D nhún BPM/RMS |

> **4 preset cổ điển (Legacy):** `short-countdown`, `animation`, `cinematic`, `vintage` vẫn được duy trì tương thích ngược trong hệ thống.

---

## Công nghệ sử dụng (Tech Stack)

- **Frontend (`AI-review-FE`):** Next.js `16.3.8`, React `19.2.8`, TypeScript `5`, Tailwind CSS `4`, shadcn/ui + `@base-ui/react`, Lucide React, `@supabase/supabase-js`.
- **Backend & AI (`AI-review-BE`):** Python `3.12` (`uv`), FastAPI, Uvicorn, Pydantic v2, `crawl4ai==0.9.4`, Playwright Chromium, `google-genai`, `httpx`, `jsonschema`.
- **Xử lý Media & Âm thanh:** FFmpeg / FFprobe, Pillow, `edge-tts`, `gtts`, ElevenLabs API (TTS + Timestamps + SFX + Music + **Scribe STT**).
- **Cơ sở dữ liệu & Hạ tầng:** Supabase (PostgreSQL + RLS + RPCs + Auth + Storage), Docker Desktop.
- **CI/CD & Kiểm thử:** `Ruff`, `Pyright`, `Pytest`, `ESLint 9`, `tsc`, Node Test Runner (`node --test`), GitHub Actions ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)).

---

## Cấu trúc thư mục

```text
CodeCast AI/
├── .github/workflows/ci.yml             # CI monorepo thống nhất (phát hiện thay đổi → Worker + Web)
├── AI-review-BE/                        # Backend Python (FastAPI + Runner + Render) & Supabase
│   ├── services/worker/src/worker/
│   │   ├── main.py                      # FastAPI entrypoint (:8000)
│   │   ├── settings.py                  # Cấu hình đọc từ .env
│   │   ├── api/                         # REST routes, Supabase client, Local JSON DB, Storage
│   │   ├── auth/                        # Đăng nhập trình duyệt local cho site yêu cầu login
│   │   ├── m1/                          # Crawl4AI, Firecrawl fallback, Tavily Research, PKB v0.3, Dual-LLM
│   │   ├── m2/                          # Sinh & tự sửa kịch bản review tiếng Việt có kiểm chứng fact
│   │   ├── runner/                      # Job Runner xử lý hàng đợi crawl & video + hủy job
│   │   ├── render/                      # 13 template chính (+ legacy), scene_renderer song song, TTS/ElevenLabs/Scribe, Anti-Repetition
│   │   ├── produce/                     # Pipeline HyperFrames + VieNeu TTS (luồng /pipeline)
│   │   └── demo/                        # CLI phụ trợ tự quay clip thao tác (Playwright)
│   ├── supabase/migrations/             # Schema Postgres, RLS, RPCs & Storage buckets
│   └── docs/                            # Đặc tả kỹ thuật, ADR & JSON schema contracts
├── AI-review-FE/                        # Frontend Next.js 16 + React 19 + Tailwind CSS 4
│   └── src/
│       ├── app/                         # App Router pages & Server Proxy (/api/p1/*, /api/studio/sync)
│       ├── features/p1-local/           # Creator Studio (Automation 1–10 biến thể & Thủ công 6 bước)
│       ├── features/studio/             # Quản trị Admin (users, plans, tokens, PKB)
│       ├── features/auth/               # Supabase Auth & phân quyền creator / admin
│       └── features/marketing/          # Landing page, bảng giá (VI/EN, Sáng/Tối)
├── docs/media/                          # Ảnh khung hình, GIF xem trước & video MP4 demo
├── start-reviewlab.bat                  # Khởi động nhanh toàn bộ hệ thống (Windows)
├── stop-reviewlab.bat                   # Dừng nhanh FE, Worker API và Job Runner
├── README.md                            # Tài liệu trình bày dự án (Tiếng Việt)
├── README.en.md                         # Project documentation (English)
├── SYSTEM-ARCHITECTURE.md               # Tài liệu kiến trúc chi tiết, sơ đồ Mermaid & danh mục công cụ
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
  - **LLM (hỗ trợ Dual-LLM):** `LLM_PROVIDER` (`gemini` | `freemodel` | `fixture`), `LLM_MODEL`, `LLM_BASE_URL`, `DEEPSEEK_API_KEY` / `GEMINI_API_KEY` / `FREEMODEL_API_KEY`, và nhóm `LLM_EXTRACT_*` nếu tách riêng model/key cho M1.
  - **Search / Crawl bổ trợ (tùy chọn):** `TAVILY_API_KEY` (Research Lần 2), `FIRECRAWL_API_KEY` (Fallback Lần 1 + Screenshot).
  - **Âm thanh (tùy chọn):** `TTS_PROVIDER` (`edge` | `elevenlabs` | `gemini`), `ELEVENLABS_API_KEY`.
  - **Render Song Song & Cache:** `RENDER_SCENE_WORKERS=3`, `RENDER_SCENE_CACHE_ENABLED=1`, `RENDER_SCENE_CACHE_MAX_MB=1024`.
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

> **Lưu ý:** Khi chạy ESLint trên các file lớn (như `flow.tsx`), có thể cần tăng giới hạn heap Node.js bằng `NODE_OPTIONS=--max-old-space-size=4096`.

---

## Tài liệu tham khảo trong Repo

- [README.en.md](./README.en.md) — Phiên bản tiếng Anh song song của tài liệu này.
- [SYSTEM-ARCHITECTURE.md](./SYSTEM-ARCHITECTURE.md) — Tài liệu kiến trúc hệ thống đầy đủ, 3 sơ đồ Mermaid (tổng thể, luồng tuần tự, ERD), danh mục công cụ & REST API mới nhất.
- [memory.md](./memory.md) — **Đọc đầu tiên** để nắm nhanh cấu hình LLM hiện tại, thay đổi mới nhất và nhật ký từng phiên làm việc.
- [SYSTEM-OVERVIEW.md](./SYSTEM-OVERVIEW.md) — Phân tích sâu kiến trúc E2E, luồng Crawl → PKB → Script → Audio → Render & Anti-Repetition ban đầu.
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
