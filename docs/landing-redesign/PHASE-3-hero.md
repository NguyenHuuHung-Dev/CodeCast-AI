# PHASE 3 — Hero (khoảnh khắc "wow")

> Đọc `README.md` trước. Phase 1–2 phải đã được nghiệm thu. Chỉ làm giai đoạn này rồi DỪNG.

## Mục tiêu
Trong 5 giây đầu, merchant hiểu ngay giá trị, thấy video thật và có thể bắt đầu bằng cách dán link ngay tại hero.

## Nội dung (VI / EN)
- H1: "Làm video cho sản phẩm của bạn, không còn là chuyện khó." / "Making a video for your product just got easy."
- Sub: "Dán link sản phẩm. reviewlab tự đọc website của bạn, viết kịch bản đúng sự thật, lồng giọng và dựng thành video ngắn sẵn sàng đăng TikTok, Reels, Shorts. Không cần camera, không cần biết dựng phim." / "Paste your product link. reviewlab reads your site, writes a fact-based script, adds a voiceover and builds a short video ready for TikTok, Reels and Shorts. No camera. No editing skills."
- Placeholder ô nhập: "Dán link sản phẩm của bạn, ví dụ https://yourproduct.com" / "Paste your product link, e.g. https://yourproduct.com"
- Nút chính: "Tạo video đầu tiên" / "Create my first video". Nút phụ: "Xem video mẫu" / "See sample videos" (cuộn tới `#templates`).
- Chip niềm tin: "Dữ liệu từ chính website của bạn · Có trích dẫn nguồn · 9:16 và 16:9 · 1080p".
- Hai hook thay thế (chỉ để mentor chọn) ghi vào `docs/landing-redesign/COPY-OPTIONS.md`, KHÔNG hiện trên UI: (A) "Có sản phẩm hay rồi. Video để reviewlab lo." (B) "Dán một đường link. Nhận về video khiến người xem dừng lại."

## Việc cần làm
1. **Bố cục:** bề mặt `.rl-night` toàn chiều rộng; trái là nội dung, phải là mockup điện thoại 9:16. Mobile: xếp dọc, điện thoại phía dưới ô nhập.
2. **Ô nhập URL + nút:** tự thêm `https://` nếu thiếu scheme, rồi kiểm tra bằng `normalizeSource` (`src/features/studio/model.ts`). Từ chối: rỗng, `abc`, `ftp://x.com`, `javascript:alert(1)`, URL có user:pass. Báo lỗi ngay dưới ô (song ngữ, `aria-live="polite"`).
3. **Chuyển giao URL:** đã đăng nhập → vào `/creator/create` với URL điền sẵn; chưa đăng nhập → lưu URL đã chuẩn hóa vào `sessionStorage` (key `reviewlab.pendingUrl`) rồi tới `/signup`; sau khi đăng nhập/đăng ký, `/creator/create` đọc, điền sẵn rồi xóa key. Trước khi làm, khảo sát cơ chế redirect/`next` hiện có của auth và trang create; không tạo open redirect; chỉ chấp nhận http/https.
4. **Mockup điện thoại:** tự xoay qua các video 9:16 THẬT có trong `public/` (ví dụ `video-template/s03-centered/9x16.mp4` và các file 9x16 trong `video-template/video craw/` — nhớ mã hóa khoảng trắng trong đường dẫn). Crossfade giữa các video, nghiêng 3D nhẹ theo con trỏ (parallax, chỉ desktop), vài chip nổi ("Kịch bản ✓", "Giọng đọc ✓", "Nhạc ✓", "1080p"). Xác nhận quyền dùng nội dung demo (ví dụ pdfcraft) và ghi vào báo cáo.
5. **Chuỗi "link → video" (~8s, lặp):** gõ URL → khung trình duyệt hiện ảnh chụp website (dùng asset có sẵn hoặc khối minh họa CSS) → các cảnh bay ra → màn hình điện thoại phát. Tạm dừng khi ngoài màn hình.
6. **Nền aurora:** 2–3 khối gradient mờ (ultramarine + champagne, opacity thấp), trôi chậm 20–30s, chỉ `transform/opacity`.
7. **Ô nhập:** placeholder tự gõ luân phiên vài URL mẫu khi chưa focus; khi focus có viền sáng conic-gradient xoay nhẹ. Nút chính có hiệu ứng ánh sáng quét khi hover.
8. Gỡ phần hero cũ ("Creative — Sáng tạo video cùng AI", ảnh tĩnh, hai ô chọn Phong cách/Khung hình). Giữ các section phía dưới chạy được, chưa chỉnh sửa chúng ở giai đoạn này.

## Hiệu năng
- Phần tử LCP là tiêu đề hoặc poster, KHÔNG phải video. Video: `muted loop playsInline`, `preload="none"`, poster trước, chỉ phát video đang hiển thị, tối đa 1 video phát cùng lúc, tải trễ khi ngoài khung nhìn.
- Mục tiêu: LCP < 2,5s (4G giả lập), CLS < 0,1.
- `prefers-reduced-motion`: không xoay, không parallax, không gõ tự động; hiển thị tĩnh một poster.

## Nghiệm thu
- [ ] Hero đúng nội dung VI/EN, bề mặt midnight, sáng/tối đều ổn; 375/768/1440 không vỡ.
- [ ] Kiểm thử URL: các trường hợp hợp lệ (`zingmp3.vn`, `https://example.com/path?x=1`) đi tiếp; các trường hợp bị từ chối ở mục 2 đều báo lỗi đúng.
- [ ] Luồng chuyển giao đã kiểm cả hai: khách (`/signup` rồi về `/creator/create` có URL điền sẵn) và đã đăng nhập (vào thẳng). Không có open redirect.
- [ ] Chỉ một video phát cùng lúc; video ngoài khung nhìn không tải/không phát.
- [ ] Báo cáo số đo LCP/CLS (Lighthouse hoặc DevTools) và cách đo.
- [ ] Reduced motion hoạt động; bàn phím điều khiển được ô nhập và nút.
- [ ] Nếu repo có cách test hàm TS (xem `tests/studio.test.mjs`) thì thêm test cho helper chuẩn hóa URL; nếu không, nêu rõ.
- [ ] lint/tsc/test/build đạt; Studio không đổi.
