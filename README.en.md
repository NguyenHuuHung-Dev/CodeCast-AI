<div align="center">

# CodeCast AI

**Automatically turn any product URL (SaaS / Web App / AI Tool) into fact-checked `9:16` & `16:9` (`720p` / `1080p`) review and promo videos.**

[Tiếng Việt](./README.md) · **English**

[![Next.js](https://img.shields.io/badge/Next.js-16.3-000000?logo=nextdotjs&logoColor=white)](./AI-review-FE)
[![React](https://img.shields.io/badge/React-19.2-149ECA?logo=react&logoColor=white)](./AI-review-FE)
[![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)](./AI-review-BE/services/worker)
[![FastAPI](https://img.shields.io/badge/FastAPI-Worker-009688?logo=fastapi&logoColor=white)](./AI-review-BE/services/worker)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%7C%20Auth%20%7C%20Storage-3ECF8E?logo=supabase&logoColor=white)](./AI-review-BE/supabase)
[![FFmpeg](https://img.shields.io/badge/Render-Playwright%20%2B%20FFmpeg-007808?logo=ffmpeg&logoColor=white)](./AI-review-BE/services/worker/src/worker/render)

</div>

---

## Screenshots & Video Demos (Real Outputs from CodeCast AI)

> Click any animated GIF preview or **Watch full MP4** link below to play or download the original rendered video with full audio.

### 1. Motion Graphics Templates (Parallel Playwright 30fps → FFmpeg)

| `modular-saas` (SaaS Launch · 120 BPM · 16:9) | `stomp-typo` (Stomp Grid · 1080p · 16:9) |
| :---: | :---: |
| [![Modular SaaS Demo Preview](./docs/media/preview-modular-saas.gif)](./docs/media/demo-modular-saas-16x9.mp4) | [![Stomp Typo Demo Preview](./docs/media/preview-stomp-typo.gif)](./docs/media/demo-stomp-typo-16x9.mp4) |
| [Watch full MP4 (720p · with audio)](./docs/media/demo-modular-saas-16x9.mp4) | [Watch full MP4 (1080p · with audio)](./docs/media/demo-stomp-typo-16x9.mp4) |

### 2. P1 Canvas Review Templates (Real Website Capture · `16:9` & `9:16`)

| Landscape Review (`16:9` · Animated Preview) | `16:9` Frame (Desktop) | `9:16` Frame (Shorts / Reels / TikTok) |
| :---: | :---: | :---: |
| [![Canvas 16:9 Preview](./docs/media/preview-canvas-16x9.gif)](./AI-review-FE/public/video-template/s03-centered/16x9.mp4) | [![Canvas 16:9 Still](./AI-review-FE/public/video-template/s03-centered/16x9.png)](./AI-review-FE/public/video-template/s03-centered/16x9.mp4) | <a href="./AI-review-FE/public/video-template/s03-centered/9x16.mp4"><img src="./AI-review-FE/public/video-template/s03-centered/9x16.png" alt="Canvas 9:16 Still" width="180" /></a> |
| [Watch full 16:9 MP4](./AI-review-FE/public/video-template/s03-centered/16x9.mp4) | [Watch 16:9 MP4](./AI-review-FE/public/video-template/s03-centered/16x9.mp4) | [Watch 9:16 MP4](./AI-review-FE/public/video-template/s03-centered/9x16.mp4) |

<details>
<summary><strong>View more high-resolution still frames (1280px)</strong></summary>

| `modular-saas` (Bauhaus & Zoom Tunnel) | `stomp-typo` (3-Color Flat Blocking) |
| :---: | :---: |
| ![Modular SaaS Still](./docs/media/still-modular-saas.png) | ![Stomp Typo Still](./docs/media/still-stomp-typo.png) |

</details>

---

## Key Highlights

- **Two-Pass Intelligence & Crawling (Direct Crawl + AI Research):**
  - **Pass 1 (Local Direct Crawl Priority):** Crawl4AI + Playwright respects `robots.txt` and `sitemap.xml`, captures real UI sections (Hero, Features, Pricing — automatically blurring sensitive fields), and records guided `.webm` walkthrough clips with a simulated cursor; backed by a **3-tier Firecrawl `/v2/scrape` fallback** for WAF-blocked, failed, or blank pages.
  - **Pass 2 (AI Research Enrichment):** Uses **Tavily `/search` & `/extract`** (with automatic DuckDuckGo + `httpx` fallback) to fill missing gaps and merges results via `merge_direct_priority` — preserving 100% of verified Pass 1 data.
  - **Product Knowledge Base (PKB v0.3):** Structured product facts backed by verbatim `evidence` checks against crawled sources and automated pricing conflict detection (`conflicts`).
- **Role-Based Dual-LLM Architecture:** Separate providers, models, and API keys for **M1 Extraction & Research** (`role="extract"`) vs **M2 Scriptwriting / Design / Motion** (`role=None`) — supporting **Gemini** (`google-genai`), **DeepSeek**, any **OpenAI-compatible** endpoint, and offline `fixture` mode for testing.
- **9 Video Templates + Parallel Scene-Based Renderer:**
  - **4 Canvas Templates** (Pillow + FFmpeg, CPU-friendly, optimized for voiceover product reviews).
  - **4 Motion Graphics Templates** + **1 `modular-composer` template (14 shared reusable scenes)** powered by `scene_renderer.py`: 2–4 parallel Playwright workers, per-worker shared font cache, memoized `StageUtils.fitText()` + `text_budget.py` overflow caps, Alpha Compositing over real `.webm` clips, SHA-256 Content-Addressed Scene Cache, and FFmpeg `-preset fast` stitching.
- **Anti-Repetition Engine:** Inspects the last 20 completed video jobs per product; the first video extracts **real brand colors** from website screenshots, while subsequent renders automatically rotate curated palettes, scene layouts, story angles, backgrounds, and drum patterns.
- **TTS, Word-Level Captions & BPM-Synced Audio:** Supports **Edge TTS** (continuous synthesis + `WordBoundary` + `gTTS` fallback), **ElevenLabs** (`with-timestamps` + parallel SFX/Music/Vocal Tags aligned to BPM grids), **Gemini TTS**, 6 royalty-free local BGM tracks with FFmpeg auto-ducking, and word-by-word `.ass` subtitles.
- **Dual-Mode Creator Studio + Admin Console:**
  - **1-Click Automation:** Paste a URL → crawl, extract PKB, generate script & brand palette, and render MP4 end-to-end (with live **Stop/Cancel** job support).
  - **6-Step Manual Studio:** Fine-grained control over captured assets, PKB revisions, scripts, template customization with Live Preview, and local browser login support for authenticated websites.

---

## System Architecture

```mermaid
flowchart LR
    U["Product URL"] --> P1["Pass 1: Crawl4AI + Playwright (Firecrawl fallback)"]
    U --> P2["Pass 2: AI Research (Tavily / DuckDuckGo)"]
    P1 --> PKB["PKB v0.3 (Direct-Priority Merge + Anti-Hallucination)"]
    P2 --> PKB
    PKB --> M2["M2 / Motion Script Gen + Brand Color + Anti-Repetition"]
    M2 --> AU["Audio (Edge / ElevenLabs / Gemini TTS + BGM/SFX)"]
    M2 --> RN["Render Engine (Pillow+FFmpeg / Parallel Playwright Scenes)"]
    AU --> RN
    RN --> QA["FFprobe QA & Storage (MP4 9:16 / 16:9)"]
```

### 4 Local Runtime Services

| Service | Stack | Default Port | Responsibility |
|---|---|---|---|
| **Frontend Web App** | Next.js 16 (App Router) | `3000` | Bilingual VI/EN & Light/Dark Landing, Creator Studio, Admin Console & Server Proxy `/api/p1/*` |
| **Worker API** | FastAPI + Uvicorn | `8000` | REST API for products, PKB, script generation, design suggestions, and MP4/asset streaming |
| **Job Runner** | Python Worker (`worker.runner`) | *(background)* | Polls `generation_jobs` queue to execute heavy crawl, screen-capture, PKB extraction, and MP4 rendering jobs |
| **Supabase Local** | Docker (Postgres, Auth, Storage) | `54321` / Studio `54323` | Postgres with RLS & RPCs, JWT Auth, and storage buckets (`crawl-assets`, `rendered-videos`) |

---

## 9 Video Templates

| Group | Template ID | Render Engine | Highlights |
|---|---|---|---|
| **P1 Canvas** | `offset-shadow` | Pillow + FFmpeg | Neo-brutalist bold borders, hard drop shadows, subtle paper grain, 4× supersampled Ken Burns |
| **P1 Canvas** | `offset-shadow-lite` | Pillow + FFmpeg | Airy minimal layout with large outlined index numbers (`01`, `02`...) and a focused white card |
| **P1 Canvas** | `social-media` | Pillow + FFmpeg | Instagram Story poster style, floating `@brand ✓` card, segmented progress bar, `karaoke-pop` captions |
| **P1 Canvas** | `review-pro` | Pillow + FFmpeg | Dark minimal macOS browser frame maximizing real product screenshots and recorded demo clips |
| **Motion** | `kinetic-promo` | Parallel Playwright → FFmpeg | 12 agency-style kinetic scene types supporting both Voiceover and `music-sfx` modes |
| **Motion** | `modular-saas` | Parallel Playwright → FFmpeg | 11 SaaS launch scene types + 12-tier geometric zoom tunnel and Bauhaus shapes (120 BPM) |
| **Motion** | `stomp-typo` | Parallel Playwright → FFmpeg | High-impact 1–2 UPPERCASE words per beat on 3-Color Flat Blocking synced to percussion (116/128/138 BPM) |
| **Motion** | `swiss-lab` | Parallel Playwright → FFmpeg | Swiss Editorial showreel: radar, particle systems, 3D depth carousel embedding real website screenshots (120 BPM) |
| **Modular** | `modular-composer` | Parallel Playwright → FFmpeg | **14 shared reusable scenes**, 2-tier non-repeating rotation, Dynamic Brand Theme, TTS `WordTiming` lock & `.webm` alpha overlay |

---

## Tech Stack

- **Frontend (`AI-review-FE`):** Next.js `16.3.8`, React `19.2.8`, TypeScript `5`, Tailwind CSS `4`, shadcn/ui, Lucide React, `@supabase/supabase-js`.
- **Backend & AI (`AI-review-BE`):** Python `3.12` (`uv`), FastAPI, Uvicorn, Pydantic v2, `crawl4ai==0.9.4`, Playwright Chromium, `google-genai`, `httpx`, `jsonschema`.
- **Media & Audio:** FFmpeg / FFprobe, Pillow, `edge-tts`, `gtts`, ElevenLabs API (TTS + Timestamps + SFX + Music).
- **Database & Infrastructure:** Supabase (PostgreSQL + RLS + RPCs + Auth + Storage), Docker Desktop.

---

## Repository Structure

```text
CodeCast AI/
├── AI-review-BE/                        # Python Backend (FastAPI + Job Runner + Render) & Supabase
│   ├── services/worker/src/worker/
│   │   ├── main.py                      # FastAPI entrypoint (:8000)
│   │   ├── settings.py                  # .env configuration loader
│   │   ├── api/                         # REST routes, Supabase client, Local JSON DB, Storage
│   │   ├── auth/                        # Local login browser flow for authenticated websites
│   │   ├── m1/                          # Crawl4AI, Firecrawl fallback, Tavily Research, PKB v0.3, Dual-LLM
│   │   ├── m2/                          # Fact-checked review script generator & repair loop
│   │   ├── runner/                      # Background job runner for crawl & video + cancellation
│   │   └── render/                      # 9 templates, parallel scene_renderer, TTS/BGM/SFX, Anti-Repetition
│   ├── supabase/migrations/             # Postgres schema, RLS policies, RPCs & Storage buckets
│   └── docs/                            # Technical specs, ADRs & JSON schema contracts
├── AI-review-FE/                        # Next.js 16 + React 19 + Tailwind CSS 4 Frontend
│   └── src/
│       ├── app/                         # App Router pages & Server Proxy (/api/p1/*, /api/studio/sync)
│       ├── features/p1-local/           # Creator Studio (1-click Automation & 6-step Manual mode)
│       ├── features/studio/             # Admin console (users, plans, tokens, PKB)
│       ├── features/auth/               # Supabase Auth & creator / admin RBAC
│       └── features/marketing/          # Landing pages & pricing (VI/EN, Light/Dark)
├── docs/media/                          # Still frames, animated GIF previews & rendered demo MP4s
├── start-reviewlab.bat                  # One-click Windows local startup script
├── stop-reviewlab.bat                   # Stop FE, Worker API, and Job Runner on Windows
├── README.md                            # Project documentation (Vietnamese)
├── README.en.md                         # Project documentation (English)
├── SYSTEM-OVERVIEW.md                   # Deep-dive system architecture & handoff reference
├── memory.md                            # Quick project context & running session log
├── GEMINI.md                            # AI agent workspace rules
└── LOCAL-SETUP.md                       # Initial local environment setup notes
```

---

## Local Setup & Quick Start (Windows)

### 1. Prerequisites
- **Node.js 24+** with Corepack (`pnpm@11.3.0`)
- **Python 3.12** (`>=3.12,<3.13`) and `uv`
- **FFmpeg & FFprobe** available on `PATH`
- **Docker Desktop** *(for Supabase Local; optional when running with `LOCAL_P1_MODE=1`)*

### 2. Install Dependencies

```powershell
# Frontend (use corepack pnpm on Windows)
cd AI-review-FE
corepack pnpm install --frozen-lockfile

# Backend Worker
cd ..\AI-review-BE\services\worker
python -m uv sync --frozen --link-mode copy
.\.venv\Scripts\playwright.exe install chromium
```

### 3. Configure Environment Variables

Copy from `.env.example` and fill in your credentials (**never commit** `.env` or `.env.local`):

- **Backend (`AI-review-BE/services/worker/.env`):**
  - **Database:** `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `N8N_SERVICE_TOKEN` *(or set `LOCAL_P1_MODE=1` for local JSON DB mode)*.
  - **LLM (Dual-LLM supported):** `LLM_PROVIDER` (`gemini` | `freemodel` | `fixture`), `LLM_MODEL`, `GEMINI_API_KEY` / `DEEPSEEK_API_KEY` / `FREEMODEL_API_KEY`, plus `LLM_EXTRACT_*` overrides for M1.
  - **Search / Crawl Enhancement (optional):** `TAVILY_API_KEY` (Pass 2 Research), `FIRECRAWL_API_KEY` (Pass 1 Fallback + Screenshot).
  - **Audio (optional):** `TTS_PROVIDER` (`edge` | `elevenlabs` | `gemini`), `ELEVENLABS_API_KEY`.
- **Frontend (`AI-review-FE/.env.local`):**
  - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
  - `P1_LOCAL_MODE=1`, `P1_API_BASE_URL=http://127.0.0.1:8000`, `P1_SERVICE_TOKEN=<must match N8N_SERVICE_TOKEN>`

### 4. Run Locally

- **Start Supabase Local *(when using Supabase)*:**
  ```powershell
  cd AI-review-BE
  corepack pnpm dlx supabase@2.119.0 start --exclude vector,logflare
  ```
- **Start FE + Worker API + Job Runner:**
  ```powershell
  .\start-reviewlab.bat
  ```
  - Web App: `http://127.0.0.1:3000`
  - Worker Swagger API: `http://127.0.0.1:8000/docs`
  - Supabase Studio: `http://127.0.0.1:54323`
- **Stop Services:**
  ```powershell
  .\stop-reviewlab.bat
  ```

---

## Quality Checks (Lint, Typecheck & Tests)

```powershell
# Backend (from AI-review-BE\services\worker)
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m ruff format --check .
.\.venv\Scripts\python.exe -m pyright
.\.venv\Scripts\python.exe -m pytest

# Frontend (from AI-review-FE)
corepack pnpm lint
corepack pnpm exec next typegen
corepack pnpm exec tsc --noEmit
corepack pnpm test
corepack pnpm build
```

---

## Documentation Map

- [README.md](./README.md) — Parallel Vietnamese documentation.
- [memory.md](./memory.md) — **Read first** for current LLM settings, recent changes, and session logs.
- [SYSTEM-OVERVIEW.md](./SYSTEM-OVERVIEW.md) — Full architectural handoff covering E2E workflows, Crawl → PKB → Script → Audio → Render & Anti-Repetition.
- [GEMINI.md](./GEMINI.md) — Workspace rules for AI coding agents.
- [LOCAL-SETUP.md](./LOCAL-SETUP.md) — Original local environment setup notes.

---

## Team & Co-Authors

The core foundation of **CodeCast AI** was built collaboratively by the whole team:

- **Nguyễn Hữu Hưng** ([@NguyenHuuHung-Dev](https://github.com/NguyenHuuHung-Dev))
- **Hữu Hoàng**
- **Văn Vũ**
- **Quang Thông**
- **Quang Khánh**
- **Hữu Định**
