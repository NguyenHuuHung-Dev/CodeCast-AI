# CodeCast AI — Backend (`AI-review-BE`)

Backend của **CodeCast AI** (trước đây gọi là *AI Review Content Factory*). Hệ thống thu thập dữ liệu sản phẩm web/SaaS, trích xuất Product Knowledge Base (PKB), sinh kịch bản AI và render video review ngắn (`9:16` & `16:9`, 720p/1080p) bằng Playwright + FFmpeg.

* Tài liệu tổng quan monorepo: [../README.md](../README.md) ([English](../README.en.md))
* Frontend trong cùng monorepo: [`../AI-review-FE/`](../AI-review-FE/)

## Cấu trúc

```
AI-review-BE/
├── services/            # mỗi service 1 thư mục tự chứa (deps, .env.example, README)
│   └── worker/          # Python 3.12 + FastAPI (internal API + Job Runner), quản lý bằng uv
│       ├── src/worker/main.py
│       ├── pyproject.toml · uv.lock · .python-version
│       └── .env.example
├── supabase/            # Supabase CLI: config.toml, migrations/
└── docs/
    ├── README.md        # chỉ mục + quy ước (Spec-driven development)
    ├── specs/           # LÀM GÌ: PRD, đặc tả module, API contract
    ├── plan/            # LÀM THẾ NÀO: kế hoạch tuần/sprint
    ├── adr/             # quyết định kỹ thuật (đọc ADR-0005 trước)
    ├── report/          # ĐÃ LÀM GÌ
    ├── review/          # NGHIỆM THU
    ├── snapshot/        # bản ghi cuối ngày
    ├── prompts/         # prompt giao việc cho coding agent
    ├── logs/            # decision-log, qa-log
    ├── references/      # tài liệu tham khảo (không phải nguồn sự thật)
    └── templates/       # mẫu tài liệu
```

CI tự động cho cả Backend Worker và Frontend Web được quản lý tập trung tại [`../.github/workflows/ci.yml`](../.github/workflows/ci.yml).

Thêm service mới (ví dụ service render bằng Node nếu ADR-003 chọn Revideo/HyperFrames): xem
[ADR-0005](docs/adr/0005-repo-structure-and-extensibility.md).

## Chạy local

### Yêu cầu môi trường
- [uv](https://docs.astral.sh/uv/) (tự tải Python 3.12 theo `.python-version`).
- **FFmpeg** và **ffprobe** trong `PATH` (bắt buộc để render video MP4).
- **Node.js 24** + `corepack pnpm` và **Docker Desktop** (chỉ bắt buộc khi chạy Supabase local).

### Bước 1: Cài đặt lần đầu (Worker)
```bash
cd services/worker
cp .env.example .env            # Windows PowerShell: Copy-Item .env.example .env
uv sync --frozen                # Windows nếu lỗi hardlink: uv sync --frozen --link-mode copy
uv run playwright install chromium
```

### Bước 2: Cấu hình `services/worker/.env`

Tuỳ nhu cầu có thể chạy theo **1 trong 2 chế độ**:

1. **Chế độ P1 Local (nhanh, không bắt buộc Docker/Supabase cho luồng `/creator/create`):**
   Điền tối thiểu các biến sau trong `services/worker/.env`:
   ```env
   LOCAL_P1_MODE=1
   N8N_SERVICE_TOKEN=<chuoi-bi-mat-khop-P1_SERVICE_TOKEN-ben-FE>
   WORKER_CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000

   # Chọn 1 LLM provider:
   GEMINI_API_KEY=<key-gemini>
   # Hoặc OpenAI-compatible:
   # LLM_PROVIDER=freemodel
   # LLM_BASE_URL=https://freemodel.in/v1
   # FREEMODEL_API_KEY=<key>

   # TTS (mặc định Edge TTS miễn phí; có thể đổi sang elevenlabs hoặc gemini):
   TTS_PROVIDER=edge
   TTS_VOICE=vi-VN-HoaiMyNeural
   # ELEVENLABS_API_KEY=<key-neu-dung-elevenlabs-hoac-stomp-swiss-sequencer>
   ```
2. **Chế độ Supabase Local (đầy đủ `/login`, `/pipeline`, DB/Auth/Storage):**
   Mở **Docker Desktop**, đứng tại thư mục gốc `AI-review-BE` và chạy:
   ```bash
   corepack pnpm dlx supabase@2.119.0 start --exclude vector,logflare
   corepack pnpm dlx supabase@2.119.0 status
   ```
   *(Cờ `--exclude vector,logflare` bỏ qua 2 service log analytics không bắt buộc, tránh lỗi kết nối Docker host trên Windows.)*
   Copy `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` từ output của `supabase status` vào `services/worker/.env`.

### Bước 3: Khởi chạy Worker API và Job Runner

Mở **2 terminal riêng** tại `services/worker`:

- **Terminal 1 — Worker API (cổng `8000`, nhớ truyền `--env-file .env`):**
  ```bash
  uv run uvicorn worker.main:app --reload --host 127.0.0.1 --port 8000 --env-file .env
  ```
- **Terminal 2 — Job Runner (nhận và chạy job `crawl` + `video`):**
  ```bash
  uv run python -m worker.runner --types crawl,video
  ```

> **Mẹo trên Windows:** Nếu muốn chạy thẳng bằng venv đã cài:
> `.\.venv\Scripts\python.exe -m uvicorn worker.main:app --reload --host 127.0.0.1 --port 8000 --env-file .env` và `.\.venv\Scripts\python.exe -m worker.runner --types crawl,video`.

### Bước 4: Kiểm tra nhanh
- Worker health: `http://127.0.0.1:8000/health` → `{"status":"ok"}`
- Swagger API docs: `http://127.0.0.1:8000/docs`
- Supabase Studio (nếu bật Docker): `http://127.0.0.1:54323`

### Dừng & quản lý Supabase local
```bash
corepack pnpm dlx supabase@2.119.0 stop
corepack pnpm dlx supabase@2.119.0 migration new <ten>
```

### Lint, type check và test giống CI
```bash
cd services/worker
uv run ruff check . && uv run ruff format --check . && uv run pyright && uv run pytest
```

## Hiện trạng tính năng đã triển khai

Báo cáo chi tiết nằm tại [docs/report/system-status-2026-11-26.md](docs/report/system-status-2026-11-26.md).

### Đã có
- **Worker API (`:8000`) & Job Runner (`crawl`, `video`):** chạy độc lập theo 2 tiến trình, hỗ trợ hủy job đang chạy (`POST /jobs/{job_id}/cancel`), chạy trên **Supabase (Postgres + Auth + Storage)** (`LOCAL_P1_MODE=0`) hoặc chế độ cục bộ (`LOCAL_P1_MODE=1`).
- **Cào 2 lần & Trích xuất PKB (Dual-LLM):**
  - *Lần 1 (Trực tiếp từ máy):* **Crawl4AI** + fallback **Firecrawl** (`/v2/scrape` + full-page screenshot khi host chặn WAF/403), hỗ trợ trang cần đăng nhập thủ công (`login/browser`, `login/finish`).
  - *Lần 2 (AI Research bổ sung):* **Tavily** (`/search` + `/extract`, fallback DuckDuckGo + `httpx`) kết hợp luật gộp ưu tiên dữ liệu trực tiếp `merge_direct_priority`.
  - Hỗ trợ tách riêng model/key cho M1 Extract (`LLM_EXTRACT_*`) và M2 Script/Design (`DEEPSEEK_API_KEY` / `GEMINI_API_KEY` / `FREEMODEL_API_KEY`).
- **Kịch bản AI & gợi ý thiết kế:** sinh/sửa/duyệt kịch bản M2, AI gợi ý bảng màu & tiêu đề (`design-suggest`), cùng 5 endpoint kịch bản chuyên biệt (`modular-script`, `kinetic-script`, `stomp-script`, `swiss-script`, `composer-script`).
- **Render video MP4 (`9:16` & `16:9`, 1080p / 720p) với 9 template:** `Offset Shadow`, `Offset Shadow Lite`, `Social Media`, `Review Pro`, `Kinetic Promo`, `Modular SaaS`, `Stomp Typo`, `Swiss Motion Lab` và `Modular Composer` (kho 14 scene chống lặp, render song song bằng Playwright Worker Pool + Alpha Overlay + Scene Cache SHA-256 + `xfade` đồng bộ A/V); hỗ trợ giọng đọc TTS (`Edge TTS`, `ElevenLabs`, `Gemini`), SFX, nhạc nền BGM kèm `sidechaincompress` auto-ducking và lưu lịch sử lên Supabase Storage.
- **Frontend tích hợp ([`../AI-review-FE/`](../AI-review-FE/)):**
  - Landing page tối giản + thanh điều hướng hiển thị avatar và gói khi đã đăng nhập, xác thực **Supabase Auth** (`creator` / `admin`).
  - **Creator Studio (`/creator/create`):** 2 chế độ **Automation** (1 chạm, có nút Dừng) và **Thủ công (6 bước)**, hỗ trợ Cào 2 lần + Research bổ sung ở Bước 3, tính giá token động theo Template/Thời lượng/Chất lượng và tự động trừ token khi nhấn tạo.
  - **Admin (`/admin/users`, `/admin/plans`, `/admin/tokens`, `/admin/pkb`):** quản lý người dùng, đổi gói trực tiếp, nút **Reset token** về hạn mức gói, lịch sử giao dịch token và duyệt PKB.
  - **Thanh tìm kiếm topbar:** tìm dự án/video thật cho Creator và người dùng/gói/PKB cho Admin (hỗ trợ gõ không dấu).

### Giới hạn hiện tại (Chưa có)
> [!NOTE]
> - **Chưa hỗ trợ tạo nhiều video cùng lúc (batch / multi-video generation):** mỗi lần nhấn tạo ở cả chế độ Automation và Thủ công hiện chỉ sinh và render **1 video mỗi lượt** (`POST /products/{product_id}/videos` tạo 1 job render / lần gọi).
> - **Chưa có thanh toán thật & đồng bộ ví token phía DB:** bảng giá, gói đăng ký và số dư/giao dịch token hiện phục vụ mô phỏng quản trị trên trình duyệt, chưa tích hợp cổng thanh toán.
> - **Chưa có phân phối Affiliate & Tracking:** chưa triển khai mạng lưới creator/affiliate, theo dõi click → signup → doanh thu và avatar AI thuyết minh.

## Tài liệu
- [CONTRIBUTING.md](CONTRIBUTING.md): Git flow, commit, PR, Definition of Done
- [services/worker/README.md](services/worker/README.md): chi tiết CLI crawl, extract, M2, produce, demo và runner
- [docs/](docs/README.md): specs, plan, ADR, report, review, snapshot, prompts, logs
- [docs/report/system-status-2026-11-26.md](docs/report/system-status-2026-11-26.md): tổng hợp tính năng đã hoàn thành và giới hạn hiện tại
