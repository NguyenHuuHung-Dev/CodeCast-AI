# Web — Dashboard Content Factory: báo cáo prototype

- Ngày: 2026-10-06.
- Trạng thái: prototype local, chưa tích hợp backend/AI.
- Repo code: AI-review-FE, branch `feat/web-content-dashboard`.
- Spec liên quan: [Spec FE pilot hiện tại](../specs/fe-pilot-spec.md), [M1](../specs/m1-product-intelligence.md). Prototype được làm trước khi đổi hướng pilot.
- Issue/PR: chưa tạo; chưa commit/push.

## Đã làm

Dashboard tiếng Việt với sidebar Admin, thống kê từ state demo, Website URL + Affiliate link, kiểm tra URL/trùng domain, tiến trình mô phỏng, danh sách tìm kiếm/lọc, chỉnh mô tả và tính năng, xác nhận dữ liệu mẫu, tạo hook/script/caption bằng template, chỉnh sửa, copy và tải Markdown.

Code theo tính năng tại `src/features/content-factory/`. Mock tách riêng trong `mock.ts`. Input/textarea được thêm bằng shadcn CLI; dùng stack và pnpm hiện có, không thay package.json/lockfile.

## Kiểm tra

- ESLint, TypeScript và production build: đạt.
- Browser: form thiếu URL hiện lỗi; tạo bản ghi example.com; sửa mô tả; xác nhận; tạo content; sửa caption; tìm kiếm không có kết quả; xóa bộ lọc; copy thành công.
- File tải `review-content-demo.md`: có nội dung và caption đã chỉnh sửa.
- Responsive 390px: sửa overflow menu và nhãn ẩn trong bảng; không còn tràn ngang toàn trang. Bảng sản phẩm cuộn ngang riêng.
- Ảnh desktop bản đầu đã được dọn; ảnh hiện tại: `D:/1.HKDN/previews/workspace-pages.png`.

## Giới hạn

Không crawl website, không gọi model, không render video, không có Auth/RLS hoặc persistence. Dữ liệu đặt lại khi reload; nhãn demo hiển thị trong UI. Website chỉ là URL tham chiếu, không phải nguồn chứng minh fact. Confirm chỉ xác nhận mẫu trong phiên, không thay thế API approve/versioning của M1.

Prototype mở rộng từ nhập/review M1 sang content template theo yêu cầu người dùng; chưa đáp ứng toàn bộ AC của spec M1 (pricing, fact/source-level evidence, conflicts, phiên bản, uploads, RAG).

## Tiếp theo

Chốt schema/request-response với BE và AI, nối Auth/RLS, API crawl/job, PKB review/versioning và content generation khi có contract thực tế.

## Cập nhật giao diện — 06/10/2026

Theo yêu cầu người dùng, chuyển sang nền trắng, chữ trung tính, nút chính đen và đường viền nhẹ. Bỏ icon Sparkles/WandSparkles, các thẻ thống kê, slogan, khối trang trí, tài khoản Admin giả và phần giới thiệu thử nghiệm ở sidebar. Giữ luồng thêm sản phẩm, tìm kiếm/lọc, review và biên tập nội dung mẫu.

Kiểm tra: TypeScript, lint và production build đạt; trên trình duyệt kiểm tra form URL trống, thêm example.com, xác nhận và tạo kịch bản mẫu. Viewport 390px không tràn ngang toàn trang; bảng sản phẩm cuộn riêng. Ảnh của giai đoạn này đã được dọn; ảnh mới nhất nằm ở phần Tách trang.

## Tách trang — 06/10/2026

Tách thành ba route: `/` (tổng quan và sản phẩm gần đây), `/products` (thêm, tìm kiếm, lọc và quản lý sản phẩm), `/content` (chọn sản phẩm, review và biên tập nội dung). Sidebar dùng Next.js Link; nút Review mở sản phẩm đã chọn ở trang Nội dung. WorkspaceProvider trong root layout giữ sản phẩm, chỉnh sửa và nội dung khi chuyển trang; reload vẫn đặt lại dữ liệu mẫu.

Kiểm tra: lint, TypeScript và build đạt cho cả ba route. Browser: thêm sản phẩm trên `/products`, mở Review, sửa mô tả, xác nhận, tạo nội dung, chuyển về Tổng quan và dùng Back; dữ liệu sản phẩm và nội dung vẫn còn. Ảnh: `D:/1.HKDN/previews/workspace-pages.png`.


## Bổ sung theo file leader ngày 08/10/2026

Đã bổ sung UI/mock FE cho 5 màn: optional onboarding + lưu draft/upload/WAF; PKB 4 tab, pricing/limits, source popover, conflict, history/diff/recrawl; Dashboard 4 metrics và pipeline; library dọc + scene/audio + report modal và Creator distribution; Admin queue/split/Safe Zone/checklist. Có video MP4 workspace tự tạo 1080×1920/15s với giọng TTS mẫu. Campaign/Creator/link đều local mock; views/clicks chưa có dữ liệu thực.

Giữ các quyết định từ M1/ERD: normalized URL, tracking slug `/r/<slug>` (click_id backend cấp từng click), video status pending_review/approved/rejected/archived và cờ flagged tách riêng. Video approved chỉ archive hoặc giữ duyệt; snapshot/audit ban đầu không sửa. Uploaded file bytes được lưu IndexedDB, chưa bóc tách tài liệu thật.

Chưa có 5 frame Figma, link chia sẻ hoặc comment nghiệm thu Issue #38. Bản code không đồng nghĩa task wireframe đã được leader nghiệm thu. Không thay đổi schema/API/BE.


Kiểm chứng bổ sung: lint, Next typegen/TypeScript và production build thành công; 16 unit test qua. Browser tests: roles, leader flow, M1, unsaved history, Sprint1 và ErrorBoundary. Responsive kiểm tra 1440 / 390 / 320 px. Video MP4 được kiểm tra bằng metadata player thực; TTS mỗi scene hoàn chỉnh trong slot 5 giây, khớp mốc caption 0/5/10 giây.


Git handoff: PR FE #6 đã merge trước lần bổ sung này. Code mới nằm trên `feat/web-leader-requirements` từ `origin/dev` 1bac59c, commit `24d1fb6`, Draft PR [FE #7](https://github.com/PotatoMine725/AI-review-FE/pull/7) vào dev. Báo cáo BE này vẫn là draft local chưa commit. Local FE chạy ở http://127.0.0.1:3000/merchant.


## Rà soát UI theo leader trước PR — 08/10/2026

| Màn hình | Kết quả UI/mock và bằng chứng |
| --- | --- |
| Onboarding | Đủ form bắt buộc/tùy chọn, draft, upload bytes, loading/WAF và stepper; leader browser test qua. |
| Review PKB | Đủ 4 tab, giá/limits, nguồn/evidence, conflict, inline edit, history/recrawl và khóa version; đã sửa stepper bước 3, badge approved, readonly conflict và currency từng gói. |
| Dashboard | Đủ 4 metrics, jobs/progress/retry, product actions; đã dùng logo và đếm riêng video render xong + approved cho cột sẵn sàng. |
| Library | Đủ card/player 9:16, scene/voiceover, báo sai, tải/copy/tracking; đã sửa lọc theo loại Hook và bổ sung hashtags khi thiếu. |
| Admin QA | Đủ queue/split, Safe Zone, checklist, approve/reject lý do và dismiss/archive; test xác nhận audit/source không bị sửa sau approve. |

18 unit test, lint, TypeScript, build đạt. Leader và roles browser tests chạy lại trên production build mới: pass; kiểm tra 1440/390/320px, không tràn ngang toàn trang. Ảnh tại `D:/1.HKDN/previews/leader-audit/`. Commit FE `a2ebe17` đã push lên `feat/web-leader-requirements`, cập nhật PR #7 vào dev.

Kết luận: đủ gửi review phạm vi UI/mock 5 màn. Hai điểm không khớp từng chữ trong file leader được giữ theo M1/ERD: chống trùng normalized URL thay vì toàn domain; link chia sẻ dùng slug, click_id cấp mỗi redirect. Pipeline và dữ liệu vẫn mock. Bàn giao Figma/link/comment Issue #38 chưa hoàn thành; chưa thể đánh dấu toàn bộ yêu cầu leader đã nghiệm thu. Báo cáo này chỉ ở BE local, chưa commit/push.
