# CodeCast AI

Standalone research workspace separated from the `AI-review-BE` and `AI-review-FE` repositories into a single monorepo.

> **Start here for full system context:**
> - Read [memory.md](./memory.md) **first** for the latest work log, active Dual-LLM setup, 2-pass Research feature, and open tasks (update `memory.md` after every completed task).
> - Read [SYSTEM-OVERVIEW.md](./SYSTEM-OVERVIEW.md) for a complete breakdown of the architecture, E2E workflows, crawling & PKB extraction, M2 & motion script generation, TTS/ElevenLabs audio pipeline, all 8 video templates, anti-repetition engine, and development gotchas.

## Structure

- `AI-review-BE/` — FastAPI worker (`services/worker`), Supabase migrations & storage (`supabase`), spikes, and architecture/spec docs (`docs`).
- `AI-review-FE/` — Next.js 16 + React 19 + TypeScript + Tailwind CSS 4 + shadcn/ui frontend.
- `start-reviewlab.bat` / `stop-reviewlab.bat` — Windows local startup and shutdown helper scripts.
- `SYSTEM-OVERVIEW.md` — Comprehensive up-to-date system documentation & handoff guide.
- `memory.md` — Running session log & quick project context.
- `LOCAL-SETUP.md` — Original local environment setup notes.

## Quick Setup

1. Install Frontend dependencies:
   ```powershell
   cd AI-review-FE
   corepack pnpm install --frozen-lockfile
   ```

2. Install Backend Worker dependencies:
   ```powershell
   cd AI-review-BE\services\worker
   python -m uv sync --frozen --link-mode copy
   ```

3. Configure environment files from `.env.example` (do not commit `.env` or `.env.local`):
   - `AI-review-BE/services/worker/.env`
   - `AI-review-FE/.env.local`

4. Start services locally (Windows):
   ```powershell
   .\start-reviewlab.bat
   ```
