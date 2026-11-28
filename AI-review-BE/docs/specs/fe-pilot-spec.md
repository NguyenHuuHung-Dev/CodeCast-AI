# Đặc tả FE — Các module cho bản demo

- **Phiên bản:** v0.2 · **Ngày:** 06/10/2026 · **Trạng thái:** Nháp, chờ BA/tech lead review.
- **Mục tiêu:** demo hoàn chỉnh luồng chính sau 4 tuần; dự án khoảng hơn 6 tuần.
- **Issue/PR:** Chưa tạo.
- **Tham chiếu:** [PRD](PRD.md) §8, §50–51, §63; [M1](m1-product-intelligence.md); [API contract](api-contract.md).
- **Kế hoạch:** [FE 4 tuần](../plan/fe-pilot-spec.md). Các mục FE dưới đây là nhóm chức năng giao diện, không đánh số lại module BE/AI.

## Luồng và người dùng

**Merchant nhập URL sản phẩm → AI crawl → Review/duyệt PKB → AI tạo content/video → Creator tải và đăng → Báo link bài đăng → Xem kết quả.**

Merchant quản lý sản phẩm/campaign của mình và yêu cầu tạo video. Creator nhận nội dung, đăng thủ công và gửi URL bài đăng. Admin/người vận hành quản lý pilot, nhập tracking; chỉ nhập hộ Merchant khi được cấp quyền. Quyền PKB theo M1 v0.3: chỉ merchant sở hữu product approve; Admin chỉ reject bản in_review khi vi phạm chính sách và có lý do. Server kiểm tra quyền cho mọi thao tác.

## FE-01 — Nhập sản phẩm và review PKB

**User:** Merchant và người được cấp quyền review. **Màn hình:** Sản phẩm, Chi tiết/Review.

- Nhập Website URL + Affiliate link; tìm kiếm/lọc danh sách và mở đúng sản phẩm.
- Theo dõi job crawl từ server; xem các nhóm PKB theo schema M1, mục thiếu, nguồn/bằng chứng và dữ liệu AI suy luận.
- Sửa/lưu draft; người có quyền duyệt bản đã lưu. Bản duyệt chỉ đọc, hiển thị version server trả về; xem lại bản cũ theo contract M1.
- **AC:** URL sai/thiếu không gửi; lưu thành công reload vẫn còn; lỗi giữ dữ liệu sửa; rời trang khi chưa lưu có cảnh báo; approve lỗi không báo đã duyệt.

## FE-02 — Tạo content và video

**User:** Merchant. **Màn hình:** Content Factory.

- Chọn sản phẩm đã duyệt, đối tượng, thị trường, nền tảng và số video theo giới hạn BE hỗ trợ.
- Gửi yêu cầu tạo; xem job, hook/script/caption và video preview khi từng đầu ra sẵn sàng. Bước xử lý/thất bại lấy từ server, không mô phỏng phần trăm.
- Hiển thị nội dung có thể review; quyền sửa và tác động lên video cần contract xác nhận. Chỉ đưa video hoàn tất và đủ điều kiện QC do server xác nhận sang library/campaign; thử lại lỗi theo cơ chế BE hỗ trợ.
- **AC:** ít nhất 1 sản phẩm chạy thật từ URL → PKB được duyệt → content → video phát/tải được. Reload khôi phục job/kết quả; bấm lặp không tạo job trùng. Template FE hoặc video tạo sẵn không thay thế luồng AI thật.

## FE-03 — Campaign và thư viện Creator

**User:** Admin/người vận hành quản lý campaign; Creator nhận nội dung. **Màn hình:** Campaign/Content Library.

- Vận hành gắn sản phẩm, video hoàn tất, caption, commission/hướng dẫn và creator được tham gia vào campaign.
- Creator xem campaign được cấp quyền, preview/tải video, copy caption/hashtag và affiliate link riêng.
- Creator bấm **Tôi đã đăng**, nhập nền tảng + URL bài đăng; có xác nhận đã lưu và cho sửa URL.
- **AC:** creator hoàn thành xem → tải → copy → báo đã đăng; báo cáo còn sau reload, gửi lặp không tạo trùng; không đọc/sửa dữ liệu creator khác.

## FE-04 — Dashboard kết quả

**User:** Merchant xem sản phẩm của mình; Admin/vận hành nhập tracking. **Màn hình:** Dashboard.

- Hiển thị sản phẩm, video đã tạo/đã báo đăng, creator có bài đăng; bảng kết quả theo product/creator và khoảng ngày.
- Nhập tracking theo ngày: views, clicks, signups, paid users, revenue, commission. Ghi chú do vận hành viết tay, không gọi là AI recommendation.
- CTR = clicks/views × 100%; revenue/1.000 views = revenue/views × 1.000. Views bằng 0 hiện “—”; đơn vị tiền và cách gán số liệu/chống cộng trùng cần chốt với BE.
- **AC:** lưu dữ liệu đọc được từ phiên khác, tổng hợp đúng dữ liệu nguồn; Merchant không xem product khác hoặc sửa tracking. Nhập số liệu cho 3 products trong dưới 5 phút với dữ liệu đã chuẩn bị.

## FE-05 — Landing merchant (ưu tiên sau luồng chính)

Một trang giới thiệu nhà máy AI/pilot và form tên/email/product URL. **AC:** form lưu/gửi đến đích đã chốt, lỗi không báo thành công; không cần CMS.

## Yêu cầu chung và phụ thuộc

- Giao diện trắng, tối giản; label/thao tác bàn phím, loading/empty/error; desktop/mobile không tràn ngang toàn trang. Review bằng mock chạy trực tiếp, không yêu cầu Figma.
- Merchant/vận hành dùng phiên đăng nhập tối thiểu; tài khoản có thể cấp sẵn. Creator có thể dùng link token khó đoán/thu hồi được nếu BE thống nhất; mọi truy cập giới hạn phía server. Không làm đăng ký/RBAC nhiều tầng.
- UI gọi qua lớp data-access; mock để phát triển, bản demo lưu DB/storage thật. Không dùng service-role key trong trình duyệt; các API M1/AI chưa bàn giao phải được xác nhận trong API contract.
- FE chịu trách nhiệm màn hình và tích hợp; BE/AI chịu trách nhiệm crawl, nguồn, lưu/duyệt/versioning, generation/render, job, storage và quyền. Contract cần chốt payload, trạng thái, lỗi, revision và chống gửi trùng.
- Xung đột, upload/re-crawl/diff giữ mức Should của M1; làm sau luồng chính. Không tự đăng TikTok/IG, payout/fraud, leaderboard, chart phức tạp, realtime hoặc đa ngôn ngữ trong bản demo.

## Nghiệm thu và hiện trạng

Demo trên preview deploy: ít nhất **1 product → 1 campaign → 1 video AI tạo thật → 1 Creator tải/báo đã đăng → dashboard có số liệu mẫu đã lưu**. Số liệu minh họa ghi nhãn; bài đăng chỉ được báo khi có URL thật, chưa có URL thì hiển thị chưa đăng. Mục tiêu 3 products/10 creators/100 videos là quy mô pilot sau đó, không phải số lượng bắt buộc trước ngày demo.

Hiện có scaffold và mock Tổng quan/Sản phẩm/Nội dung; chưa có backend, quyền, lưu DB, pipeline AI/video hoặc đầy đủ library/tracking. Mock không được tính là đã đạt AC tích hợp. Spec này là đề xuất FE, chưa tự thay đổi kế hoạch chung hay cam kết tiến độ BE.
