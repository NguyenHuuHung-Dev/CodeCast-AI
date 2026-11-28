# AI Review — môi trường local

Hai repo clone từ GitHub, nhánh mặc định `dev`:
- `AI-review-BE`: commit `25aee72`.
- `AI-review-FE`: commit `4275825`.

## Công cụ

- Node.js 24.16.0; pnpm 11.3.0 qua Corepack (đúng `packageManager` của FE).
- Python 3.12.12 trong `AI-review-BE/services/worker/.venv`, quản lý bằng uv 0.12.23.
- Docker Desktop cho Supabase local.

Lệnh `pnpm` cài sẵn trên máy bị Application Control chặn executable. Dùng `corepack pnpm` thay thế; vẫn là pnpm, không dùng npm/yarn để cài dependencies dự án. BE là Python nên dependencies dùng uv và lockfile riêng.

## Chạy lại

Mở hai terminal PowerShell riêng. Ctrl+C để dừng từng server.

Frontend:
```powershell
cd D:\1.HKDN\AI-review-FE
corepack pnpm dev --hostname 127.0.0.1
```
URL: http://127.0.0.1:3000

Worker:
```powershell
cd D:\1.HKDN\AI-review-BE\services\worker
python -m uv run uvicorn worker.main:app --reload --host 127.0.0.1 --port 8000
```
Health: http://127.0.0.1:8000/health ; Swagger: http://127.0.0.1:8000/docs

Supabase (Docker Desktop phải chạy):
```powershell
cd D:\1.HKDN\AI-review-BE
corepack pnpm dlx supabase@2.119.0 start --exclude vector,logflare
corepack pnpm dlx supabase@2.119.0 status
# Dừng khi không dùng:
corepack pnpm dlx supabase@2.119.0 stop
```
API: http://127.0.0.1:54321 ; Studio: http://127.0.0.1:54323

Local trên máy này tắt hai dịch vụ log analytics tùy chọn (`vector`, `logflare`): Vector không kết nối được Docker host qua cổng 2375 và bị restart liên tục. DB/Auth/Storage/REST/Studio vẫn chạy; màn log analytics không có dữ liệu. Không cần bật Docker TCP không xác thực để chạy code.

Đã tạo `.env.local` cho FE và `.env` cho worker từ các file mẫu, điền Supabase anon/service-role key của instance local. Các key Gemini/fal còn trống, cần bổ sung khi có tính năng AI; code hiện tại không sử dụng chúng. Không commit các file env chứa key.

## Cài lại dependencies
```powershell
cd D:\1.HKDN\AI-review-FE
corepack pnpm install --frozen-lockfile
cd D:\1.HKDN\AI-review-BE\services\worker
python -m uv sync --frozen --link-mode copy
```

## Kiểm tra

FE: `corepack pnpm lint`, `corepack pnpm exec next typegen`, `corepack pnpm exec tsc --noEmit`, `corepack pnpm build`.

BE (từ thư mục worker): `.\.venv\Scripts\python.exe -m ruff check .`, `.\.venv\Scripts\python.exe -m ruff format --check .`, `.\.venv\Scripts\python.exe -m pyright`.

Đã kiểm tra đạt cả lint/type check hai repo, production build FE, HTTP 200 của frontend/Swagger/Studio, worker health `{"status":"ok"}` và Supabase Auth health. Supabase local khởi động thành công. Repo chưa có `seed.sql` và migration nghiệp vụ nên CLI báo bỏ qua seed/migration trống; đây là tình trạng scaffold hiện tại.

## Dự án hiện tại

Mục tiêu: nghiên cứu AI product → tạo hook/script → video review dọc 9:16, tối đa 60 giây → phân phối qua creator/affiliate → theo dõi click, signup, doanh thu.

FE dùng Next.js 16.3.8, React 19, TypeScript, Tailwind 4, shadcn/ui. Hiện chỉ có trang chào và button mẫu.

BE dùng FastAPI; hiện chỉ có `GET /health`. Supabase mới có cấu hình, chưa có migration schema nghiệp vụ. PRD, đặc tả Module 1, kế hoạch tuần 1, API contract và ADR nằm trong `AI-review-BE/docs`.

Các flow onboarding, crawl/knowledge base, AI script/video, dashboard, affiliate và tracking chưa được triển khai. Dự án đang ở giai đoạn dựng khung và chốt thiết kế. Quy trình Git mới nhất trong CONTRIBUTING là `dev → staging → main`, thay đổi qua PR.
