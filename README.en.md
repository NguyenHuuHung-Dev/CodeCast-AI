<div align="center">

# CodeCast AI

**Automatically turn any product URL (SaaS / Web App / AI Tool) into fact-checked `9:16` & `16:9` (`720p` / `1080p`) review, promo, brand anthem, and music MV videos.**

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
- **Role-Based Dual-LLM Architecture:** Separate providers, models, base URLs, and API keys for **M1 Extraction & Research** (`role="extract"`, via `LLM_EXTRACT_*`) vs **M2 Scriptwriting / Design / Motion** (`role=None`, via `LLM_*`) — supporting **DeepSeek**, **Gemini** (`google-genai`), any **OpenAI-compatible** endpoint (such as PGS Grove), and offline `fixture` mode for testing.
- **13 Core Video Templates (+ 4 Legacy Presets) & Parallel Scene-Based Renderer:**
  - **4 P1 Canvas Templates** (`offset-shadow`, `offset-shadow-lite`, `social-media`, `review-pro` — Pillow + FFmpeg, CPU-friendly).
  - **4 Motion Graphics Templates** (`kinetic-promo`, `modular-saas`, `stomp-typo`, `swiss-lab`).
  - **1 Modular Composer** (`modular-composer`): **14 shared reusable scenes**, 2-tier non-repeating rotation, transparent `.webm` alpha overlay, and TTS `WordTiming` pacing lock.
  - **3 Next-Gen Editorial / Character / Brand Templates:** `explainer-host` (2D SVG character with 4-layer variation + 13 micro-scenes), `brand-ribbon` (Bezier ribbons + Figma cursors + 12 scenes), and `light-grunge` (8fps PRNG stop-motion paper zine + 12 scenes, supporting both Voiceover and fast-cut `music-sfx`).
  - **1 Music MV Template** (`music-mv`): AI-composed vocal rap/pop songs via **ElevenLabs Music AI** (or custom `.mp3`/`.wav` upload), word-level Karaoke alignment via **ElevenLabs Scribe STT**, and BPM/RMS-synced 2D character animation.
  - All modern HTML/SVG/Canvas templates run on `scene_renderer.py`: 2–4 parallel Playwright workers (`RENDER_SCENE_WORKERS=3`), deterministic 30fps clock via `stage_utils.js`, text-overflow caps via `text_budget.py`, SHA-256 Content-Addressed Scene Cache (`_scene_cache/`), FFmpeg `concat`/`xfade` with automatic `xfade_pad_s` A/V compensation, `sidechaincompress` auto-ducking, and `ffprobe` QA.
- **Anti-Repetition & Sequential Multi-Variant Generation (`1–10 videos`):** Inspects the last 20 completed videos per product plus local history; rotates **4 visual layers** (palette / dark mode, background texture, card / brush frame, layout / 2D character). In Automation mode, crawl and PKB run **once**, tokens are deducted per variant right before rendering, and each completed video updates history so subsequent variants rotate cleanly without repeating.
- **Audio, TTS, Scribe Karaoke & BPM-Synced Music:** Supports **ElevenLabs** (TTS `with-timestamps` + 9 studio voices, Sound Effects, Music AI, **Scribe STT** word-level Karaoke alignment, tiered disk cache `elevenlabs_cache/`), **Edge TTS** (2 free Vietnamese voices + `WordBoundary` + `gTTS` fallback), **Gemini TTS**, 6 local 48kHz BGM presets with auto-ducking, continuous TTS synthesis (`synthesize_continuous`), and word-by-word `.ass` captions.
- **Dual-Mode Creator Studio + Admin Console:**
  - **1-Click Automation (`1–10 videos`):** Compact chat composer with **Output Count (`1–10`)**, unified **Audio** dropdown combining mode + SFX source (`Music + SFX · ElevenLabs` / `Music + SFX · Default` / `Voiceover + Music`), warm 3D wireframe loader (`Wave3DCanvas`), live **Stop/Cancel** control, and per-project UI isolation (`viewEpochRef` + `AbortController` — switching projects never cancels running background jobs or leaks UI state).
  - **6-Step Manual Studio:** Edit PKB or run additional AI Research directly at Step 3, customize scripts per scene, upload `.mp3`/`.wav` tracks for `music-mv`, preview live, and open the local login browser **only when choosing Manual + Requires Login**.

---

## System Architecture

```mermaid
flowchart LR
    U["Product URL"] --> P1["Pass 1: Crawl4AI + Playwright (Firecrawl fallback)"]
    U --> P2["Pass 2: AI Research (Tavily / DuckDuckGo)"]
    P1 --> PKB["PKB v0.3 (Direct-Priority Merge + Anti-Hallucination)"]
    P2 --> PKB
    PKB --> M2["M2 / 9 Specialized Script Generators + Brand Color + Anti-Repetition"]
    M2 --> AU["Audio: ElevenLabs (TTS/SFX/Music/Scribe) · Edge · Gemini TTS + BGM/SFX"]
    M2 --> RN["Render Engine (Pillow+FFmpeg / Parallel Playwright Scenes)"]
    AU --> RN
    RN --> QA["FFprobe QA & Storage (MP4 9:16 / 16:9)"]
```

### 4 Local Runtime Services

| Service | Stack | Default Port | Responsibility |
|---|---|---|---|
| **Frontend Web App** | Next.js 16 (App Router) | `3000` | Bilingual VI/EN & Light/Dark Landing, Creator Studio, Admin Console & Server Proxy `/api/p1/*` |
| **Worker API** | FastAPI + Uvicorn | `8000` | REST API for products, PKB, script generation, design suggestions, and MP4/asset streaming (`Range`) |
| **Job Runner** | Python Worker (`worker.runner`) | *(background)* | Polls `generation_jobs` queue to execute heavy crawl, screen-capture, PKB extraction, and MP4 rendering jobs |
| **Supabase Local** | Docker (Postgres, Auth, Storage) | `54321` / Studio `54323` | Postgres with RLS & RPCs, JWT Auth, and storage buckets (`crawl-assets`, `rendered-videos`) |

---

## 13 Core Video Templates (+ 4 Legacy Presets)

| Group | Template ID | Aspect Ratios | Render Engine | Highlights |
|---|---|---|---|---|
| **P1 Canvas** | `offset-shadow` | `16:9` & `9:16` | Pillow + FFmpeg | Neo-brutalist bold borders, hard drop shadows, subtle paper grain, 4× supersampled Ken Burns |
| **P1 Canvas** | `offset-shadow-lite` | `16:9` & `9:16` | Pillow + FFmpeg | Airy minimal layout with large outlined index numbers (`01`, `02`...) and a focused white card |
| **P1 Canvas** | `social-media` | `16:9` & `9:16` | Pillow + FFmpeg | Instagram Story poster style, floating `@brand ✓` card, segmented progress bar, `karaoke-pop` captions |
| **P1 Canvas** | `review-pro` | `16:9` & `9:16` | Pillow + FFmpeg | Dark minimal macOS browser frame maximizing real product screenshots and recorded demo clips |
| **Motion** | `kinetic-promo` | `16:9` & `9:16` | Parallel Playwright → FFmpeg | 12 agency-style kinetic scene types supporting both Voiceover and `music-sfx` modes |
| **Motion** | `modular-saas` | `16:9` (fixed) | Parallel Playwright → FFmpeg | 11 SaaS launch scene types + 12-tier geometric zoom tunnel and Bauhaus shapes, music + SFX (120 BPM) |
| **Motion** | `stomp-typo` | `16:9` & `9:16` | Parallel Playwright → FFmpeg | High-impact 1–2 UPPERCASE words per beat on 3-Color Flat Blocking synced to percussion (116/128/138 BPM) |
| **Motion** | `swiss-lab` | `9:16` (fixed) | Parallel Playwright → FFmpeg | Swiss Editorial showreel: viewfinder HUD, 3D particles, 3D depth carousel embedding real screenshots (120 BPM) |
| **Modular** | `modular-composer` | `16:9` & `9:16` | Parallel Playwright → FFmpeg | **14 shared reusable scenes**, 2-tier non-repeating rotation, Dynamic Brand Theme, TTS `WordTiming` lock & `.webm` alpha overlay |
| **Editorial / 2D** | `explainer-host` | `9:16` & `16:9` | Parallel Playwright → FFmpeg | 2D SVG host with 4-layer uniqueness (gender, 10 hairstyles, 6 glasses, accessories, palette/bg/card/layout), RMS lip-sync & **13 micro-scenes** |
| **Editorial / Kinetic** | `brand-ribbon` | `16:9` & `9:16` | Parallel Playwright → FFmpeg | Multi-color Bezier ribbons, Figma cursor corner-radius & polygon morph, Pill Portal Zoom, 4-layer variants & **12 scenes** |
| **Editorial / Grunge** | `light-grunge` | `9:16` & `16:9` | Parallel Playwright → FFmpeg | 8fps PRNG stop-motion paper grunge, bold Serif type, SVG `feDisplacementMap` brush strokes, 6 palettes (incl. `ink-noir`), 4-layer variants & **12 scenes** (Voiceover or fast `music-sfx`) |
| **Library** | `dem-nguoc` | `16:9` & `9:16` | Playwright → FFmpeg (`template_library.py`) | Top 3→1 countdown in brutal-pop style: flat colour per scene, black-outlined cards, Anton type, pop SFX, `skew` transitions |
| **Library** | `ban-tin` | `16:9` & `9:16` | Playwright → FFmpeg (`template_library.py`) | TV-news look: navy background, diagonal red block, BREAKING-style tag, highlighted keywords, slow push-in camera |
| **Library** | `neon` | `16:9` & `9:16` | Playwright → FFmpeg (`template_library.py`) | Synthwave: pink/teal grid floor, striped sun, glowing neon outlines, `glitch` transitions |
| **Library** | `pixel` | `16:9` & `9:16` | Playwright → FFmpeg (`template_library.py`) | 8-bit game look: VT323 font, CRT scanlines, notched dialog boxes, pixel transitions |
| **Library** | `chia-doi` | `9:16` & `16:9` | Playwright → FFmpeg (`template_library.py`) | Split screen: real product clip on top; title, captions and voice bar below |
| **Music MV** | `music-mv` | `9:16` & `16:9` | Parallel Playwright → FFmpeg | Vocal rap/pop track via ElevenLabs Music AI (or `.mp3`/`.wav` upload), Scribe STT word-level Karaoke & BPM/RMS-reactive 2D animation |

> **4 Legacy Presets:** `short-countdown`, `animation`, `cinematic`, and `vintage` remain supported for backward compatibility.

---

## Tech Stack

- **Frontend (`AI-review-FE`):** Next.js `16.3.8`, React `19.2.8`, TypeScript `5`, Tailwind CSS `4`, shadcn/ui + `@base-ui/react`, Lucide React, `@supabase/supabase-js`.
- **Backend & AI (`AI-review-BE`):** Python `3.12` (`uv`), FastAPI, Uvicorn, Pydantic v2, `crawl4ai==0.9.4`, Playwright Chromium, `google-genai`, `httpx`, `jsonschema`.
- **Media & Audio:** FFmpeg / FFprobe, Pillow, `edge-tts`, `gtts`, ElevenLabs API (TTS + Timestamps + SFX + Music + **Scribe STT**).
- **Database & Infrastructure:** Supabase (PostgreSQL + RLS + RPCs + Auth + Storage), Docker Desktop.
- **CI/CD & Quality:** `Ruff`, `Pyright`, `Pytest`, `ESLint 9`, `tsc`, Node Test Runner (`node --test`), GitHub Actions ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)).

---

## Repository Structure

```text
CodeCast AI/
├── .github/workflows/ci.yml             # Unified monorepo CI (change detection → Worker + Web)
├── AI-review-BE/                        # Python Backend (FastAPI + Job Runner + Render) & Supabase
│   ├── services/worker/src/worker/
│   │   ├── main.py                      # FastAPI entrypoint (:8000)
│   │   ├── settings.py                  # .env configuration loader
│   │   ├── api/                         # REST routes, Supabase client, Local JSON DB, Storage
│   │   ├── auth/                        # Local login browser flow for authenticated websites
│   │   ├── m1/                          # Crawl4AI, Firecrawl fallback, Tavily Research, PKB v0.3, Dual-LLM
│   │   ├── m2/                          # Fact-checked review script generator & repair loop
│   │   ├── runner/                      # Background job runner for crawl & video + cancellation
│   │   ├── render/                      # 13 core templates (+ legacy), parallel scene_renderer, TTS/ElevenLabs/Scribe, Anti-Repetition
│   │   ├── produce/                     # HyperFrames + VieNeu TTS pipeline (/pipeline flow)
│   │   └── demo/                        # Auxiliary CLI for automated Playwright walkthrough capture
│   ├── supabase/migrations/             # Postgres schema, RLS policies, RPCs & Storage buckets
│   └── docs/                            # Technical specs, ADRs & JSON schema contracts
├── AI-review-FE/                        # Next.js 16 + React 19 + Tailwind CSS 4 Frontend
│   └── src/
│       ├── app/                         # App Router pages & Server Proxy (/api/p1/*, /api/studio/sync)
│       ├── features/p1-local/           # Creator Studio (1–10 variant Automation & 6-step Manual mode)
│       ├── features/studio/             # Admin console (users, plans, tokens, PKB)
│       ├── features/auth/               # Supabase Auth & creator / admin RBAC
│       └── features/marketing/          # Landing pages & pricing (VI/EN, Light/Dark)
├── docs/media/                          # Still frames, animated GIF previews & rendered demo MP4s
├── start-reviewlab.bat                  # One-click Windows local startup script
├── stop-reviewlab.bat                   # Stop FE, Worker API, and Job Runner on Windows
├── README.md                            # Project documentation (Vietnamese)
├── README.en.md                         # Project documentation (English)
├── SYSTEM-ARCHITECTURE.md               # Comprehensive system architecture, Mermaid diagrams & tool inventory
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
  - **LLM (Dual-LLM supported):** `LLM_PROVIDER` (`gemini` | `freemodel` | `fixture`), `LLM_MODEL`, `LLM_BASE_URL`, `DEEPSEEK_API_KEY` / `GEMINI_API_KEY` / `FREEMODEL_API_KEY`, plus `LLM_EXTRACT_*` overrides for M1.
  - **Search / Crawl Enhancement (optional):** `TAVILY_API_KEY` (Pass 2 Research), `FIRECRAWL_API_KEY` (Pass 1 Fallback + Screenshot).
  - **Audio (optional):** `TTS_PROVIDER` (`edge` | `elevenlabs` | `gemini`), `ELEVENLABS_API_KEY`.
  - **Parallel Render & Cache:** `RENDER_SCENE_WORKERS=3`, `RENDER_SCENE_CACHE_ENABLED=1`, `RENDER_SCENE_CACHE_MAX_MB=1024`.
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

> **Note:** Running ESLint on large files (such as `flow.tsx`) may require increasing the Node.js heap limit via `NODE_OPTIONS=--max-old-space-size=4096`.

---

## Documentation Map

- [README.md](./README.md) — Parallel Vietnamese documentation.
- [SYSTEM-ARCHITECTURE.md](./SYSTEM-ARCHITECTURE.md) — Full system architecture, 3 Mermaid diagrams (overview, sequence, ERD), complete tool inventory, and latest REST API reference.
- [memory.md](./memory.md) — **Read first** for current LLM settings, recent changes, and session logs.
- [SYSTEM-OVERVIEW.md](./SYSTEM-OVERVIEW.md) — Original architectural handoff covering E2E workflows, Crawl → PKB → Script → Audio → Render & Anti-Repetition.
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
