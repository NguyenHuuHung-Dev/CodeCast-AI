# Tổng hợp hiện trạng hệ thống — AI Review (Reviewlab)

- **Ngày cập nhật:** 2026-11-26
- **Nhánh tham chiếu:** `dev` trên cả [AI-review-BE](https://github.com/PotatoMine725/AI-review-BE) và [AI-review-FE](https://github.com/PotatoMine725/AI-review-FE)
- **PR liên quan gần nhất:**
  - BE: `#134` (P1 local flow & 8 template render), `#139` (lưu crawl assets & video MP4 lên Supabase Storage + lịch sử dự án DB)
  - FE: `#23` (P1 Studio 6 bước), `#27` (đồng bộ lịch sử Supabase & Automation UX), `#28` (Landing tối giản, nav avatar/gói, Admin đổi gói & Reset token, trừ token Creator, thanh search)

---

## 1. Những tính năng đã có

### A. Backend & Hạ tầng dữ liệu (`AI-review-BE`)
1. **Worker API (`FastAPI`, cổng `8000`) & Job Runner tách tiến trình (`worker.runner --types crawl,video`):**
   - Hỗ trợ chạy đầy đủ với **Supabase Local** (`Postgres` + `Auth` + `Storage`, `LOCAL_P1_MODE=0`) hoặc chạy nhanh với file DB cục bộ (`LOCAL_P1_MODE=1`).
   - Lưu trữ bền vững tài nguyên crawl và video MP4 đã render trên **Supabase Storage**, kèm đồng bộ lịch sử dự án theo tài khoản (`GET /products`, `GET /products/{id}/history`, `DELETE /products/{id}`).
2. **Thu thập dữ liệu sản phẩm (M1 — Crawl4AI):**
   - Quét nội dung website và chụp ảnh/clip giao diện thật từ URL sản phẩm (`POST /products/{id}/crawl`).
   - Kiểm tra trước khả năng truy cập (`POST /products/{id}/discovery/preflight`) và hỗ trợ mở phiên trình duyệt đăng nhập cho trang cần xác thực (`login/browser`, `login/finish`).
3. **Product Knowledge Base (PKB):**
   - Trích xuất dữ liệu sản phẩm có kiểm chứng qua LLM (`Gemini` hoặc OpenAI-compatible `freemodel`).
   - Hỗ trợ xem, quản lý phiên bản, chỉnh sửa (`POST /products/{id}/pkb/{v}/revise`) và duyệt PKB (`POST /products/{id}/pkb/{v}/review`).
4. **Sinh kịch bản & gợi ý thiết kế AI (M2):**
   - Sinh, chỉnh sửa và duyệt kịch bản chuẩn ngắn (`scripts`, `scripts/{r}/review`).
   - AI gợi ý bảng màu và tiêu đề theo thương hiệu website (`POST /products/{id}/scripts/{r}/design-suggest`).
   - 4 endpoint sinh kịch bản chuyên biệt theo từng phong cách: `modular-script`, `kinetic-script`, `stomp-script`, `swiss-script`.
5. **Engine dựng video MP4 (9:16 & 16:9, 1080p / 720p):**
   - Đầy đủ **8 template dựng video:**
     - Nhóm cổ điển: `Offset Shadow`, `Offset Shadow Lite`, `Social Media`, `Review Pro`.
     - Nhóm motion chuyên biệt: `Kinetic Promo`, `Modular SaaS`, `Stomp Typo`, `Swiss Motion Lab`.
   - Hỗ trợ giọng đọc AI (**Edge TTS**, **ElevenLabs**, **Gemini TTS**), nhạc nền BGM kèm sidechain ducking, hiệu ứng SFX/beat sequencer 120 BPM và xuất file MP4 H.264/AAC qua FFmpeg (`POST /products/{id}/videos`, `GET /jobs/{id}/video`).

### B. Web App (`AI-review-FE`)
1. **Trang công khai & Xác thực:**
   - Landing page tối giản (giữ Hero gốc, quy trình 4 bước, chuyển đổi chế độ `Automation` / `Thủ công` kèm xem trước video thật `9:16` & `16:9`, bảng giá mẫu, song ngữ Việt/Anh, giao diện Sáng/Tối).
   - Đăng nhập/đăng ký qua **Supabase Auth** (`/login`, `/signup`) với phân quyền `creator` / `admin` theo `app_metadata.role`.
   - Khi đã đăng nhập, thanh điều hướng ở Landing hiển thị **badge gói hiện tại**, **avatar + tên người dùng** và menu tài khoản (`Mở Studio`, `Quản lý gói`, `Đăng xuất`).
2. **Creator Studio (`/creator/create`):**
   - Hai chế độ làm việc: **Automation** (1 chạm từ URL → video hoàn chỉnh kèm hiệu ứng tiến độ 3D wave) và **Thủ công (6 bước)** (tùy chỉnh từng bước Nguồn → Quét → PKB → Kịch bản → Giao diện & Live Preview → Xuất MP4).
   - Tự động tính giá token dự kiến theo **Template × Thời lượng × Chất lượng** (`1080p` / `720p`), hiển thị trực tiếp trên thanh composer và nút xuất; **tự động trừ token** ngay khi nhấn tạo và chặn tạo khi không đủ số dư hoặc tài khoản bị tạm dừng.
   - Đồng bộ danh sách dự án và các video đã tạo từ Supabase qua sidebar trái.
3. **Trang quản trị Admin (`/admin/users`, `/admin/plans`, `/admin/tokens`, `/admin/pkb`):**
   - Quản lý danh sách người dùng, tìm kiếm, lọc trạng thái và **đổi gói đăng ký trực tiếp** trên bảng (tự đồng bộ hạn mức token theo gói mới).
   - Nút **Reset token** đặt lại số dư token đã dùng về đúng hạn mức của gói hiện tại, kèm ghi nhận đầy đủ vào **Lịch sử giao dịch** tại `/admin/tokens`.
   - Chỉnh sửa gói đăng ký (`/admin/plans`), cộng/trừ token thủ công (`/admin/tokens`) và xem/duyệt PKB (`/admin/pkb`).
4. **Thanh tìm kiếm toàn cục trên topbar:**
   - Hỗ trợ tìm dự án/video thật từ Supabase và lối tắt nhanh cho Creator; tìm người dùng, gói đăng ký và PKB cho Admin; hỗ trợ gõ tiếng Việt không dấu và điều hướng bằng bàn phím (`↑`/`↓`/`Enter`/`Esc`).

---

## 2. Ghi chú giới hạn — Những phần chưa có

1. **Chưa hỗ trợ tạo nhiều video cùng lúc (Batch / Multi-video generation):**
   - Hiện tại mỗi lần nhấn tạo ở cả chế độ **Automation** và **Thủ công** chỉ tạo và xử lý **1 video cho mỗi lượt yêu cầu** (`POST /products/{product_id}/videos` khởi tạo 1 job render duy nhất; bộ chọn số lượng nhiều video cùng lúc chưa được bật trong luồng P1 thật).
   - Nếu muốn tạo nhiều phiên bản/template khác nhau cho cùng 1 sản phẩm, người dùng cần chạy lần lượt từng video (các video đã tạo vẫn được lưu chung trong lịch sử của dự án đó).
2. **Chưa có thanh toán thật & lưu ví token ở Backend DB:**
   - Gói đăng ký (`Free`, `Creator`, `Pro`), số dư token và lịch sử giao dịch token hiện đang lưu và đồng bộ ở lớp quản trị phía trình duyệt cho bản demo/báo cáo; chưa tích hợp cổng thanh toán thực tế hay bảng billing trên Postgres.
3. **Chưa triển khai các module ngoài phạm vi P1:**
   - Chưa có **AI Avatar** thuyết minh trong video.
   - Chưa có hệ thống phân phối **Affiliate Network** và theo dõi chuyển đổi (`click → signup → revenue`).
