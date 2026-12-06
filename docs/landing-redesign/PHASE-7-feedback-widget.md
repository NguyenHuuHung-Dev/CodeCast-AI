# PHASE 7 — Nút Góp ý (feedback) ở cạnh phải

> Đọc `README.md` trước. Phase 1–6 phải đã được nghiệm thu. Chỉ làm giai đoạn này rồi DỪNG.

## Mục tiêu
Cho người dùng gửi ý kiến cải thiện hệ thống (đặc biệt "Template tôi muốn thấy") và thu thập chúng một cách an toàn.

## Việc cần làm
1. **Component** `src/features/marketing/feedback-widget.tsx`, gắn vào `public-layout.tsx` và vào layout Creator (CHỈ thêm widget, không đổi bố cục Studio).
2. **Nút:** tab dọc "Góp ý" / "Feedback" cố định ở cạnh phải, giữa chiều cao màn hình. Mobile: thu thành nút nhỏ, không đè các nút nổi khác. Trượt vào sau ~8 giây hoặc khi cuộn 40%, rung nhẹ 1 lần (tôn trọng reduced motion).
3. **Hộp thoại:** loại góp ý (Ý tưởng / Lỗi / Template tôi muốn thấy / Khác), nội dung (10–2000 ký tự), đánh giá 1–5 (tùy chọn), email (tùy chọn, kiểm tra định dạng). Tự gắn ngữ cảnh: đường dẫn trang, ngôn ngữ, user id nếu đã đăng nhập (không gửi thông tin nhạy cảm khác). Phiên bản đầu KHÔNG hỗ trợ đính kèm ảnh (ghi TODO).
4. **Trợ năng:** `role="dialog"`, `aria-modal`, focus trap, đóng bằng ESC và bấm ra ngoài, trả focus về nút, nhãn song ngữ.
5. **API** `src/app/api/feedback/route.ts` (POST): kiểm tra dữ liệu phía server, trường honeypot ẩn chống bot, giới hạn tần suất theo IP (chấp nhận bản trong bộ nhớ cho giai đoạn này, ghi chú giới hạn khi chạy serverless), trả 202 khi thành công, 400/429 khi lỗi. Không ghi log nội dung góp ý hay email dạng thô.
6. **Lưu trữ:** khảo sát cách repo đang dùng Supabase ở phía server (ví dụ `src/app/api/studio/sync/route.ts`) và tái sử dụng. Viết file migration SQL tạo bảng `feedback` (id, created_at, type, message, rating, email, page, locale, user_id, status default `new`) với RLS chỉ cho phép INSERT từ phía server; đặt theo cấu trúc `supabase/migrations` hiện có của repo nếu có. KHÔNG chạy migration. Nếu chưa có nơi lưu, trả 202 và để TODO rõ ràng.
7. Ngoài phạm vi giai đoạn này: trang duyệt góp ý trong Admin, bình chọn công khai (ghi vào TODO).

## Nghiệm thu
- [ ] Nút và hộp thoại hoạt động trên landing, `/price`, `/about` và layout Creator; không đè lên widget/thanh khác ở 375px.
- [ ] Bàn phím: mở bằng Enter/Space, Tab không thoát khỏi hộp thoại, ESC đóng, focus trả về đúng.
- [ ] Gửi thành công hiện thông báo cảm ơn song ngữ; lỗi mạng hiện thông báo có thể thử lại; dữ liệu không mất khi lỗi.
- [ ] Kiểm thử API: thiếu nội dung → 400; honeypot có giá trị → bị chặn; gửi dồn dập → 429; payload hợp lệ → 202.
- [ ] Không có email/nội dung góp ý trong log; không lộ khóa bí mật phía client.
- [ ] File migration SQL có mặt, chưa chạy, RLS đúng như mô tả.
- [ ] lint/tsc/test/build đạt; Studio không đổi bố cục.
