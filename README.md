# CodeCast AI

Standalone research workspace separated from the `AI-review-BE` and `AI-review-FE` repositories into a single monorepo.

## Structure

- `AI-review-BE/` — FastAPI worker (`services/worker`), Supabase configuration (`supabase`), spikes, and architecture/spec docs (`docs`).
- `AI-review-FE/` — Next.js 16 + React 19 + TypeScript + Tailwind CSS frontend.
- `start-reviewlab.bat` / `stop-reviewlab.bat` — Windows local startup and shutdown helper scripts.
- `LOCAL-SETUP.md` — Local environment setup instructions.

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
