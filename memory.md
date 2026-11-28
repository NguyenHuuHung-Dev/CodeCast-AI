# CodeCast AI — Project Memory & Work Log

> [!IMPORTANT]
> **QUY TẮC BẮT BUỘC CHO MỌI PHIÊN LÀM VIỆC AI:**
> 1. **Đầu mỗi phiên làm việc:** Đọc file `memory.md` này trước tiên (kết hợp `SYSTEM-OVERVIEW.md` khi cần chi tiết kiến trúc cũ) để nắm ngay hiện trạng code, cấu hình LLM, các tính năng mới nhất và môi trường chạy — **không đi dò lại từ đầu những gì đã ghi ở đây**.
> 2. **Cuối mỗi lần hoàn thành tác vụ:** Bắt buộc cập nhật mục **"Hiện trạng nhanh"** (nếu có thay đổi) và **thêm 1 mục mới lên đầu phần "Nhật ký công việc đã làm"** gồm: ngày, tóm tắt việc đã làm, danh sách file đã sửa/tạo, quyết định kỹ thuật, kết quả kiểm tra và lưu ý còn mở.
> 3. **Bảo mật:** **TUYỆT ĐỐI KHÔNG** ghi raw API key, token, mật khẩu hay secret vào file này (chỉ ghi tên biến môi trường và trạng thái).

---

## 1. Hiện trạng nhanh (Quick Context)

### A. Cấu hình Dual-LLM hiện tại (`AI-review-BE/services/worker/.env`)
Worker đã hỗ trợ tách riêng model cho **Research/Extract (M1)** và **Viết nội dung (M2 + Design + Motion)** thông qua `make_llm(role=...)`:
- **M1 Research / Cào & Extract PKB (`role="extract"`):**
  - `LLM_EXTRACT_PROVIDER=freemodel`
  - `LLM_EXTRACT_MODEL=deepseek-v4.1-flash-1017`
  - `LLM_EXTRACT_BASE_URL=https://api.pgsgrove.com/v1`
  - Key: `FREEMODEL_API_KEY` *(đã có sẵn key PGS Grove trong `.env`)*
- **M2 Kịch bản + `design-suggest` + 4 Motion Script Generators (mặc định `role=None`):**
  - `LLM_PROVIDER=gemini`
  - `LLM_MODEL=gemini-3.8-flash` *(có sẵn bảng giá trong `MODEL_PRICES` cho `gemini-3.1-flash-lite`, `gemini-3.5-flash-lite`, `gemini-3.8-flash`, `gemini-4-hydrogen`)*
  - `LLM_MAX_OUTPUT_TOKENS=32768`
  - Key: `GEMINI_API_KEY` *(đang để trống sẵn ở dòng 4 trong `.env` chờ dán key từ project `mona`)*
- **TTS hiện tại:** `TTS_PROVIDER=elevenlabs` (`eleven_v4_turbo`, `vi`), có key sẵn trong `.env` (có thể đổi sang `edge` để tiết kiệm khi test số lượng lớn).
- **Lưu ý tham số Gemini:** `worker/m1/llm/gemini.py` tự bỏ `temperature` cho dòng `gemini-3.8-*` và `gemini-4-*`.

### B. Tài khoản Google AI Studio / Billing đã kiểm tra (28/11/2026)
- Tài khoản: `huuhungstart@gmail.com` · Billing Account: `My Billing Account` (`0138E2-6D51C8-C39D1B`).
- Gói Free Trial ~\$300 cũ (12/10/2025 – 11/01/2026) và GenAI App Builder trial (đến 13/10/2026) **đều đã Expired** (`Active credits: 0`).
- Project **`mona`** (`gen-lang-client-0530551873`) ở **`Tier 1` (Paid)**, gắn `My Billing Account` có ví trả trước **`Prepay - AI Studio`** (người dùng đã nạp \$10), đã có sẵn API key tên `nano` (`...xkkc`).
- 5 project khác trên AI Studio (`Gemini API` `gen-lang-client-0082021168`, `adddress`, `My First Project`...) đang ở **`Free tier`** (dùng được Free Tier của `gemini-3.8-flash` / `gemini-4-hydrogen` nếu muốn test 0 đ).

### C. Định mức chi phí tham chiếu (theo số đo thật CodeCast AI)
- Giá API Gemini (tra `aistudio.google.com/docs/pricing` ngày 28/11/2026):
  - `gemini-3.5-flash-lite`: \$0.30 in / \$2.50 out
  - `gemini-3.8-flash`: \$0.75 in / \$3.75 out *(đến 31/12/2026; từ 01/01/2027 là \$1.50 / \$7.50)*
  - `gemini-4-hydrogen`: \$1.50 in / \$7.50 out *(output gồm thinking tokens)*
  - `gemini-3.1-pro-preview`: \$2.00 in / \$12.00 out *(đắt hơn Hydrogen, đời cũ — không khuyến nghị)*
- Với combo hiện tại (**DeepSeek PGS Grove cho M1 + `gemini-3.8-flash` cho M2/Design**):
  - Chi phí Gemini viết nội dung: ~\$0.023 – \$0.026 / video (~600–670 đ) → **\$10 chạy được ~380 – 430 video**.
  - Lưu ý: M2 **không gửi file video/ảnh** lên API Gemini — 100% chỉ gửi text (danh sách asset chỉ ~200–400 tokens).

### D. Tính năng Cào 2 lần (Direct Crawl + AI Research bổ sung)
- **Kiến trúc:**
  - **Lần 1 (Ưu tiên tuyệt đối):** Crawl4AI cào trực tiếp website trên máy → PKB v0.3 gốc (`src_01..`).
  - **Lần 2 (AI Research bổ sung):** Module `worker/m1/research/service.py` dùng `make_llm(role="extract")` (DeepSeek PGS Grove) đọc thêm: (1) trang cục bộ đã crawl vượt top-10 (`research_extra`), (2) URL bổ sung người dùng nhập (`research_url`), (3) kết quả tìm kiếm web công khai (`research_web`).
  - **Luật hợp nhất `merge_direct_priority`:** Mọi trường đơn (`name`, `description`, `tagline`, `category`, `company`, `pricing.*`) và mọi gói giá (`pricing.plans`) đã có từ Lần 1 được **giữ nguyên 100%**; Lần 2 chỉ điền trường còn thiếu và nối thêm mục mới chưa trùng (`features`, `plans` tên mới, `use_cases`, `audiences`, `usp`, `limitations`, `models`). Nếu Lần 2 lỗi, fallback an toàn về PKB Lần 1 từ máy.
- **API & Proxy:**
  - `POST /products/{product_id}/crawl` nhận thêm `enable_research`, `research_focus`, `research_urls`.
  - `POST /products/{product_id}/pkb/{version}/research` chạy Research bổ sung trực tiếp ở Bước 3, tạo PKB version mới và trả `version`, `report`, `warnings`, `cost_breakdown`.
  - Proxy FE (`AI-review-FE/src/app/api/p1/[...path]/route.ts`) đã cho phép `pkb/\d+/research`.
- **Giao diện Web (`AI-review-FE/src/features/p1-local/flow.tsx`):**
  - Bước 1 (Intake): Bật mặc định **Cào 2 lần: Máy + AI Research**, có ô nhập trọng tâm & tối đa 5 URL tham khảo (áp dụng cho cả Automation & Thủ công).
  - Bước 2 (Crawl): Pipeline hiển thị rõ 2 lượt cào + gộp ưu tiên máy.
  - Bước 3 (PKB): Có Panel Research hiển thị số nguồn `Trực tiếp từ máy` vs `AI Research`, nút chạy Research bổ sung, hiển thị đầy đủ Tính năng / Bảng giá / Use cases / USP / Khán giả / Nguồn kèm nhãn nguồn gốc.

### E. Trạng thái môi trường local trên máy hiện tại
- Workspace `D:\1.HKDN\CodeCast AI` vừa tách từ `D:\1.HKDN\AI-review-BE` + `D:\1.HKDN\AI-review-FE` ngày 28/11/2026.
- **Chưa cài riêng** `.venv` trong `CodeCast AI\AI-review-BE\services\worker` và `node_modules` trong `CodeCast AI\AI-review-FE` (khi test tự động đã mượn môi trường cũ `D:\1.HKDN\AI-review-*`).
- Trước khi chạy `start-reviewlab.bat`, cần:
  1. Dán `GEMINI_API_KEY` vào `AI-review-BE/services/worker/.env` (dòng 4).
  2. Chạy `python -m uv sync --frozen --link-mode copy` trong `AI-review-BE/services/worker`.
  3. Chạy `corepack pnpm install --frozen-lockfile` trong `AI-review-FE`.

---

## 2. Nhật ký công việc đã làm (Session Log)

### 2026-11-28 — Cập nhật 1 dòng ghi chú `memory.md` trong `README.md` (`commit: docs`, co-authored với `shubh2294`)
- Bổ sung 1 dòng liệt kê `memory.md` trong mục Structure của `README.md` (kèm trailer `Co-authored-by: shubh2294 <shubhammishra98@gmail.com>`).

### 2026-11-28 — Chuyển Dual-LLM (DeepSeek M1 + Gemini 3.8 Flash M2), đối chiếu chi phí/billing & thêm tính năng Research 2 lần (`commit: feat dual-LLM + two-pass research`)

#### Đã làm
1. **Rà soát toàn bộ dự án & tài liệu `.md`:** Đọc `README.md`, `SYSTEM-OVERVIEW.md`, `LOCAL-SETUP.md`, `AI-review-BE/README.md`, `CLAUDE.md`, `ADR-0002`, `system-status-2026-11-26.md`, `AI-review-FE/README.md`, `CLAUDE.md`.
2. **Tách cấu hình Dual-LLM (M1 Research vs M2 Viết nội dung):**
   - Hỗ trợ `LLMSettings.from_env(role="extract")` đọc ưu tiên nhóm biến `LLM_EXTRACT_*` (fallback về `LLM_*`).
   - Cấu hình `.env`: giữ DeepSeek (`deepseek-v4.1-flash-1017` qua `https://api.pgsgrove.com/v1`) cho M1 Research/Extract; đặt `gemini-3.8-flash` (`LLM_MAX_OUTPUT_TOKENS=32768`) cho viết kịch bản/design/motion; mở sẵn `GEMINI_API_KEY=` để điền key.
   - Bổ sung bảng giá `gemini-3.8-flash` (`0.75 / 3.75`) và `gemini-4-hydrogen` (`1.50 / 7.50`) vào `MODEL_PRICES`; tự bỏ `temperature` cho `gemini-3.8-*` và `gemini-4-*` trong `GeminiTransport`.
3. **Kiểm tra Google Cloud Billing & Google AI Studio qua trình duyệt:**
   - Xác nhận credit Free Trial ~\$300 cũ đã `Expired`, khoản \$10 người dùng nạp nằm ở ví `Prepay - AI Studio` trên `My Billing Account` gắn project `mona` (`Tier 1`).
   - Tính toán & so sánh chi phí thực tế cho 100 video giữa DeepSeek V4.1 Flash, `gemini-3.5-flash-lite`, `gemini-3.8-flash`, `gemini-4-hydrogen` và `gemini-3.1-pro-preview`.
4. **Triển khai tính năng Research 2 lần (BE + FE) ưu tiên dữ liệu cào trực tiếp từ máy:**
   - Tạo module `worker/m1/research/` với `gather_research_docs`, `analyze_pkb_gaps`, `merge_direct_priority`, `research_enrich_pkb`.
   - Tích hợp chạy tự động Lần 2 trong `JobRunner._run_crawl_job` (khi `enable_research=true`) và thêm endpoint `POST /products/{product_id}/pkb/{version}/research`.
   - Cập nhật proxy FE `/api/p1/[...path]/route.ts`, state session `sessions.ts`, giao diện 3 bước Intake/Crawl/PKB trong `flow.tsx` và styles trong `local-p1.css`.
5. **Tạo `memory.md` & Workspace Rule `GEMINI.md`:** Thiết lập file ghi nhớ dài hạn, liên kết từ `README.md`, và tạo rule `GEMINI.md` ở gốc dự án để mọi phiên Antigravity mới tự động đọc đầu phiên, cập nhật cuối mỗi tác vụ và cập nhật + stage chung `memory.md` mỗi lần `git commit`.

#### Danh sách file đã tạo / chỉnh sửa
- **Backend (`AI-review-BE/services/worker/`):**
  - Tạo mới: `src/worker/m1/research/__init__.py`, `src/worker/m1/research/service.py`, `tests/m1/test_research.py`.
  - Chỉnh sửa: `src/worker/m1/llm/config.py`, `src/worker/m1/llm/__init__.py`, `src/worker/m1/llm/gemini.py`, `src/worker/m1/extract/__main__.py`, `src/worker/runner/steps.py`, `src/worker/runner/__main__.py`, `src/worker/runner/runner.py`, `src/worker/api/schemas.py`, `src/worker/api/routes.py`, `tests/m1/test_llm.py`, `tests/runner/test_steps.py`, `.env` *(gitignored)*.
- **Frontend (`AI-review-FE/`):**
  - Chỉnh sửa: `src/app/api/p1/[...path]/route.ts`, `src/features/p1-local/sessions.ts`, `src/features/p1-local/flow.tsx`, `src/features/p1-local/local-p1.css`.
- **Root:**
  - Tạo mới: `memory.md`, `GEMINI.md`.
  - Chỉnh sửa: `README.md`.

#### Kết quả kiểm tra
- Backend `ruff check`: **All checks passed (`exit 0`)**.
- Backend `pytest` (`test_research.py`, `test_llm.py`, `test_settings.py`, `test_steps.py`, `test_routes.py`, `test_gemini_generator.py`): **87/87 passed**.
- Frontend TypeScript/JSX diagnostics (`route.ts`, `sessions.ts`, `flow.tsx`): **0 lỗi**.

#### Việc còn mở / Gợi ý phiên tiếp theo
- [ ] Người dùng dán `GEMINI_API_KEY` vào `AI-review-BE/services/worker/.env` (dòng 4).
- [ ] Cài dependencies cục bộ (`.venv` & `node_modules`) trong thư mục `CodeCast AI` và chạy test E2E thật 1 URL qua luồng Cào 2 lần.
- [ ] *(Tùy chọn)* Nếu sau này muốn đổi viết kịch bản sang `gemini-4-hydrogen`, thêm `LLM_THINKING_LEVEL` (`low`/`medium`) vào `config.py` + `gemini.py` để kiểm soát chi phí thinking token.
