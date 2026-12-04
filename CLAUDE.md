# CodeCast AI (Reviewlab) — hướng dẫn cho Claude

Biến URL sản phẩm (SaaS/Web App/AI Tool) thành video review/promo `9:16` và `16:9`. Monorepo gồm `AI-review-BE` (Python worker + Supabase) và `AI-review-FE` (Next.js).
Kiến trúc đầy đủ: `SYSTEM-ARCHITECTURE.md`. Hiện trạng và nhật ký các phiên: `memory.md`. Đọc `memory.md` trước, đừng dò lại từ đầu.

## Cấu trúc

```text
AI-review-BE/services/worker/   Python 3.12 + FastAPI + Pydantic v2, quản lý bằng uv (cổng 8000)
  src/worker/api/       REST (routes.py), schemas, DB PostgREST/local, storage
  src/worker/m1/        crawl (Crawl4AI, Firecrawl fallback) + research (Tavily) + extract PKB + adapter LLM
  src/worker/m2/        sinh và tự sửa kịch bản theo PKB (JSON schema ở m2/contract/)
  src/worker/runner/    runner nền: job crawl/produce (runner.py, steps.py) và job video (video.py)
  src/worker/render/    lõi dựng video: scene_renderer.py, ffmpeg.py (render_video), mỗi template một module
  src/worker/render/assets/   stage HTML của từng template, stage_utils.js, nhạc nền, icon, cache SFX
  src/worker/produce/   đường HyperFrames + VieNeu TTS (spike ngoài repo, dùng cho luồng /pipeline)
  src/worker/demo/      CLI quay clip thao tác bằng Playwright
AI-review-BE/supabase/migrations/   SQL migration (Postgres, RLS, Storage)
AI-review-BE/spikes/                spike thử nghiệm, KHÔNG phải đường chạy chính
AI-review-BE/docs/                  ADR, spec, contract (api-contract.md, PRD.md)
AI-review-FE/                       Next.js 16 (App Router) + React 19 + Tailwind 4 + shadcn, pnpm 11.3.0
  src/features/p1-local/  Studio: flow.tsx (luồng chính), modular-config.ts (cấu hình template)
  src/features/studio/    model.ts (danh sách template/style hợp lệ)
  src/app/api/p1/[...path]/route.ts   proxy sang worker (whitelist đường dẫn)
```

Hai CLAUDE.md con (`AI-review-BE/`, `AI-review-FE/`) còn mô tả thời repo tách đôi (`dev → staging → main`, repo `PotatoMine725/...`). Phần đó đã lỗi thời: repo này chỉ có nhánh `main` và là monorepo. Phần stack và quy tắc kỹ thuật bên trong vẫn đúng.

## Lệnh

Worker (chạy trong `AI-review-BE/services/worker`, Python 3.12 do uv tự quản, không dùng pip/poetry):

```powershell
uv sync --locked
uv run uvicorn worker.main:app --reload --host 127.0.0.1 --port 8000
uv run python -m worker.runner --types crawl,video      # runner nền (mặc định chạy 1 runner)
uv run ruff check . ; uv run ruff format --check . ; uv run pyright ; uv run pytest   # giống CI
uv run playwright install chromium                       # lần đầu, để test/render có Chromium
```

Web (trong `AI-review-FE`, dùng pnpm, Windows có thể phải gõ `corepack pnpm`):

```powershell
pnpm install --frozen-lockfile
pnpm dev
pnpm lint ; pnpm exec next typegen ; pnpm exec tsc --noEmit ; pnpm test   # giống CI + test unit
```

Chạy cả hệ thống trên Windows: `start-reviewlab.bat` / `stop-reviewlab.bat` (Supabase local qua Docker, worker, runner, FE). Hướng dẫn máy local: `LOCAL-SETUP.md`. Cần `ffmpeg` trong PATH. Secret chỉ để trong `.env` (worker) và `.env.local` (FE); thêm biến mới thì cập nhật `.env.example`.

## Luồng dữ liệu

URL → M1 (crawl + research → PKB v0.3 có `evidence`) → M2 (kịch bản, mỗi `claim` có `fact_refs`) → job `video` → `runner/video.py` → `render.ffmpeg.render_video(script, options, output_dir, settings, tts)` → module template → MP4 + `result_manifest` (khối `qa` đo bằng ffprobe).

## Render: cách một template hoạt động

- `render_video` (`render/ffmpeg.py`) chọn template theo `options["template"]`. Template mới kiểu motion có module riêng `render/<tên>.py` + stage HTML trong `render/assets/`, hàm `render_<tên>(script, options, output_dir, settings[, tts]) -> (Path, manifest)`.
- Stage HTML phải định nghĩa `window.initScript(payload)` và `window.setTime(t)`; `scene_renderer.py` gọi `setTime(f/30)` cho từng khung rồi chụp, đẩy vào ffmpeg. Không dùng `Math.random`, `requestAnimationFrame`, `setTimeout` hay animation vô hạn: `stage_utils.js` đóng băng CSS animation (paused) nên chuyển động phải là hàm của `t`.
- Cảnh render song song (`RENDER_SCENE_WORKERS`), có cache theo SHA-256 trong `_scene_cache/`; ghép bằng `stitch_scenes_and_mix_audio`.
- Giọng đọc: `render/tts.py` (ElevenLabs, Edge, Gemini; `synthesize_continuous` cho giọng liền mạch + `WordTiming`). Nhạc/SFX: `render/sfx.py`.

### Checklist khi thêm một template ID mới

1. Module render + stage HTML (hoặc dùng lại engine sẵn có) và nhánh `if req_template == "<id>"` trong `render_video`.
2. Các bảng trong `render/ffmpeg.py`: `TEMPLATE_DEFAULT_TRANSITION`, `TEMPLATE_DEFAULT_CAPTION_STYLE`, `TEMPLATE_DEFAULT_BGM_PRESET`, `PRO_TEMPLATES`, `TEMPLATE_PALETTES`.
3. Nếu template cần endpoint kịch bản riêng: route trong `api/routes.py` + `runner/video.py` (nạp lịch sử chống lặp) + whitelist trong `AI-review-FE/src/app/api/p1/[...path]/route.ts`.
4. FE: `features/studio/model.ts` (`style` union, `VALID_STYLES`, `MOTION_TEMPLATES`, mô tả VI/EN), `features/p1-local/flow.tsx` (bảng màu, mặc định audio, danh sách template), `modular-config.ts` nếu có.
5. Test trong `services/worker/tests/`, cập nhật `README.md`/`README.en.md` và bảng ở `SYSTEM-ARCHITECTURE.md` §5.4.B.
6. Không có CHECK/enum template trong migration: không cần migration.

## Quy ước

- Tiếng Việt trong docs, comment, commit message. Conventional Commits (`feat(render): ...`). ruff `line-length = 100`, pyright `standard`.
- Mỗi `services/<tên>/` tự chứa, không import chéo giữa các service. Provider ngoài (LLM, TTS, crawl) đi qua adapter, không gọi SDK rải rác. Không dùng Remotion (vướng license), không thêm thư viện ngoài stack khi chưa hỏi.
- Đổi API worker thì cập nhật `AI-review-BE/docs/specs/api-contract.md`; đổi schema DB thì thêm migration mới.
- Khoá chữ tràn bằng `text_budget.py`/`fitText`; asset (ảnh, clip, font) chỉ lấy qua `asset_paths.resolve_page_asset_path`, không nhận path/URL từ LLM.
- **`memory.md` (bắt buộc, theo `GEMINI.md`)**: trước mỗi `git commit`, cập nhật "Hiện trạng nhanh" nếu cần và thêm một mục lên đầu "Nhật ký công việc đã làm" (ngày, việc đã làm, file tạo/sửa, kết quả test, việc còn mở), rồi `git add memory.md` cùng commit. Không ghi key/token/mật khẩu vào đó.
- **Git**: giữ nguyên tác giả theo `git config`; KHÔNG thêm dòng `Co-authored-by` (chỉ một lần ở commit thiết lập quy tắc, đã dùng). Không push thẳng `main`: làm trên nhánh `feat/…`/`fix/…`/`docs/…` rồi mở PR vào `main` (chưa có `dev`/`staging`).
- Không commit `.env*` (trừ `.env.example`), video render, `_scene_cache/`, `.venv/`.

## Ghi chú môi trường

- `pyproject.toml` ghim Python `>=3.12,<3.13`; máy có Python 3.14 vẫn chạy được vì uv tải 3.12.
- FE dùng Next.js 16 có thay đổi API so với kiến thức cũ: đọc `node_modules/next/dist/docs/` trước khi sửa (xem `AI-review-FE/AGENTS.md`).
- Test render cần Chromium của Playwright và ffmpeg; CI cài cả hai.
