# Module 1 — Đặc tả Frontend

- **Phiên bản:** v0.1 · **Ngày:** 06/10/2026 · **Trạng thái:** Nháp, chờ BA/BE review.
- **Người phụ trách:** FE; chưa gán cá nhân. **Issue/PR:** Chưa tạo.
- **Tham chiếu:** [Spec M1](m1-product-intelligence.md), [API contract](api-contract.md).

## Mục tiêu và phạm vi

Merchant nhập URL sản phẩm, theo dõi xử lý, kiểm tra/sửa và duyệt bộ thông tin sản phẩm (PKB) theo quyền. Theo M1 v0.3, chỉ merchant sở hữu product được approve. Admin không sửa hoặc approve PKB; chỉ reject bản in_review khi vi phạm chính sách, bắt buộc lý do.

**Luồng:** Danh sách → Thêm sản phẩm → Theo dõi job → Review PKB → Lưu draft → Duyệt → Xem bản đã duyệt.

FE triển khai giao diện và tích hợp dữ liệu; không triển khai crawler, LLM, screenshot hoặc RAG. Sinh content/video và giao diện Creator thuộc module tiếp theo.

## Màn hình và hành vi

| Phần | Yêu cầu |
|---|---|
| **Danh sách sản phẩm** | Tên/domain, website, trạng thái PKB và thời điểm cập nhật; tìm kiếm/lọc, mở chi tiết. Trạng thái job hiển thị riêng với PKB đã duyệt. Có loading/empty/error. |
| **Form thêm sản phẩm** | Website URL + Affiliate link bắt buộc, trim khoảng trắng và kiểm tra HTTP/HTTPS. Thông tin bổ sung tùy chọn theo schema M1. Khi gửi khóa nút; thành công mở đúng product/job server trả về. Lỗi/trùng giữ dữ liệu và báo rõ, không tự gộp sản phẩm. |
| **Chi tiết / Theo dõi job** | Đọc trạng thái và lỗi từ server; chưa có PKB thì thông báo đang xử lý, có draft thì cho review. Reload khôi phục job thật. Tiến trình theo từng bước là Should (FR-12), không dùng thời gian giả để báo hoàn tất. |
| **Review PKB** | Chia nhóm tổng quan, giá/gói, tính năng/use case/đối tượng/USP/giới hạn, thương hiệu/claim/affiliate và nguồn/ảnh. Mục thiếu hiện “Chưa có thông tin”; phân biệt nguồn website, người nhập và AI suy luận. Sửa/lưu draft, cảnh báo khi rời trang chưa lưu. |
| **Duyệt và phiên bản** | Chỉ người có quyền duyệt draft đã lưu, không có lỗi chặn server báo. Xác nhận trước khi duyệt; thành công đọc lại version/trạng thái từ server và chuyển chỉ đọc. Bản cũ vẫn xem được, không sửa trực tiếp lịch sử đã duyệt. |

Đường dẫn đề xuất: /products và /products/[id]; form có thể mở trong panel. Giao diện trắng, tối giản, có label/thao tác bàn phím, desktop/mobile; không yêu cầu Figma.

## Ưu tiên bổ sung theo M1

- **Should — FR-09:** hiện trường xung đột, các giá trị và nguồn để reviewer xử lý; cách lưu lựa chọn cần BE chốt.
- **Should — FR-10:** upload PDF/ảnh bổ sung cho phần sau login.
- **Should — FR-11:** re-crawl thủ công và diff với phiên bản trước.
- **Should — FR-12:** hiển thị tiến trình theo bước. Ưu tiên luồng chính trước; phần chưa triển khai phải ghi trong báo cáo.

## Tích hợp và điểm cần chốt

FE cần dữ liệu sản phẩm, quyền, job, PKB draft/approved, sources/assets, version và lỗi validation. Endpoint M1 trong spec chung là dự kiến; chỉ tích hợp khi được xác nhận trong API contract. CRUD Supabase/API tuân theo ranh giới BE chốt, quyền được kiểm tra phía server; không dùng service-role key trên trình duyệt.

**BA/BE cần chốt:** schema/payload và cách lấy draft; enum job; revision khi sửa đồng thời; nguồn/ảnh có quyền; thao tác tạo draft mới từ bản đã duyệt.

## Tiêu chí nghiệm thu

- [ ] Thiếu/sai URL hoặc affiliate: báo lỗi gần trường, không gửi. Tạo thành công mở đúng product/job; bấm lặp không tạo request trùng.
- [ ] PKB hiển thị đủ nhóm theo schema, mục thiếu và nguồn/bằng chứng; fact suy luận được phân biệt, không tự coi là đã xác minh.
- [ ] Lưu thành công reload vẫn còn; lưu lỗi giữ nội dung đang sửa. Rời trang có sửa đổi chưa lưu có cảnh báo.
- [ ] Approve được server kiểm tra quyền và tạo version; bản cũ vẫn xem được. Lỗi không báo đã duyệt; user không có quyền không đọc/sửa/duyệt được dữ liệu ngoài phạm vi.
- [ ] Job lỗi hiển thị đúng lỗi, reload đọc lại trạng thái; không giả hoàn tất. Nếu làm Should, kiểm tra xung đột/upload/re-crawl/diff theo contract.
- [ ] Có loading/empty/error; thao tác bằng bàn phím; mobile 390px và desktop 1440px không tràn ngang toàn trang, bảng cuộn trong khung riêng.

**Hiện trạng (08/10):** local có mock onboarding, job, PKB review/versioning bất biến, Merchant approve, Admin reject, lưu localStorage và cảnh báo chưa lưu khi dùng link/Back/Forward. Chưa có job thật, PKB đầy đủ theo contract, lưu DB hoặc quyền phía server. Mock có nhãn dữ liệu mẫu, chưa được coi là đạt AC tích hợp.
