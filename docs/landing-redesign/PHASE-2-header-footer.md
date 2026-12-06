# PHASE 2 — Khung trang: Header, Footer, điều hướng

> Đọc `README.md` trước. Phase 1 phải đã được nghiệm thu. Chỉ làm giai đoạn này rồi DỪNG.

## Mục tiêu
Header/footer chuyên nghiệp, điều hướng theo nhu cầu của merchant, sẵn sàng cho các section ở các giai đoạn sau.

## Việc cần làm
1. **Header** (`public-layout.tsx`): giữ wordmark `reviewlab.` (chấm màu nhấn). Điều hướng: Templates (`#templates`), Cách hoạt động (`#how`), Bảng giá (`#pricing`; ở trang khác dẫn tới `/price`), FAQ (`#faq`), Đăng nhập, CTA chính "Bắt đầu miễn phí" / "Try free" → `/signup`. Khi đã đăng nhập giữ nguyên menu tài khoản và nút "Mở Studio".
2. Header sticky, nền mờ (backdrop blur) và đường kẻ dưới xuất hiện khi cuộn; nền trong suốt khi ở đầu trang trên hero midnight (chữ đổi màu hợp lý, vẫn đạt tương phản).
3. Làm nổi mục đang xem bằng IntersectionObserver (`aria-current`).
4. Menu di động hiện có phải tiếp tục hoạt động (ESC đóng, `aria-expanded`, focus trả về nút).
5. **Footer** (`LandingFooter` trong `landing-chrome.tsx`): wordmark, một câu giới thiệu, cột Sản phẩm / Tài nguyên / Pháp lý, chuyển ngôn ngữ, dòng bản quyền. Câu bản quyền thêm: "Tên nền tảng thuộc về chủ sở hữu tương ứng."
6. Tạo route tạm `/terms`, `/privacy`, `/refund` (metadata `noindex`) với nội dung "Đang cập nhật"; nội dung thật làm ở Phase 8.
7. Các section ở giai đoạn sau sẽ có id `templates`, `how`, `pricing`, `faq`: thêm `scroll-margin-top` phù hợp chiều cao header.

## Nghiệm thu
- [ ] Khách chưa đăng nhập và người đã đăng nhập đều thấy header/footer đúng; `/price`, `/about`, `/login`, `/signup` vẫn dùng layout bình thường.
- [ ] Menu di động: mở/đóng, ESC, bàn phím, không cuộn nền khi mở.
- [ ] Header không che nội dung khi nhảy anchor; skip link "Đến nội dung chính" còn hoạt động.
- [ ] Tương phản chữ header trên hero midnight và trên nền ivory đều đạt AA.
- [ ] Ba route pháp lý tồn tại, `noindex`, không lỗi 404.
- [ ] lint/tsc/test/build đạt; Studio không đổi.
