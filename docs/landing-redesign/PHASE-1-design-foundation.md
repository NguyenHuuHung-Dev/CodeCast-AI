# PHASE 1 — Nền tảng thiết kế (màu, font, thành phần nền, chuyển động)

> Đọc `README.md` trước. Chỉ làm giai đoạn này rồi nộp báo cáo và DỪNG.

## Mục tiêu
Tạo hệ thiết kế "editorial châu Âu": nền ivory ấm, chữ mực đen, màu nhấn ultramarine, điểm nhấn champagne; hero dùng bề mặt midnight. Chưa đổi nội dung trang; sau giai đoạn này trang hiện tại chỉ đổi diện mạo.

## Việc cần làm
1. **Khảo sát (ghi vào báo cáo):** cách class `.public-app` được gắn vào trang công khai; cách các biến `--s-*` (định nghĩa ở `src/app/studio.css` dòng ~3–5) đến được trang public; chỗ `.primary-button` hard-code `#5759d6` ở `studio.css`.
2. **Tokens, CHỈ trong phạm vi `.public-app`** (đặt trong `public.css` hoặc file mới import từ đó; KHÔNG sửa `studio.css`):
   ```css
   .public-app {
     --s-bg:#F6F2EA; --s-shell:#F6F2EA; --s-panel:#FFFDF9; --s-fg:#14131A; --s-muted:#6B6760;
     --s-line:#E3DCCD; --s-soft:#EFE9DD; --s-hover:#EAE3D5; --s-active:#E2DAC9;
     --s-accent:#3B3FD8; --s-positive:#287353;
     --rl-accent-hover:#2A2DB0;
     --rl-gold:#B8924A;        /* CHỈ trang trí, không dùng cho chữ */
     --rl-gold-text:#8A6A2B;   /* chữ vàng trên nền sáng */
     --rl-night:#0C0D14; --rl-night-2:#15172B; --rl-night-fg:#F3EFE6; --rl-night-muted:#A5A2B5;
     --rl-night-line:rgb(255 255 255 / .10); --rl-night-accent:#8F93FF; --rl-night-gold:#D9B572;
     --rl-ease:cubic-bezier(.22,1,.36,1);
   }
   .dark .public-app {
     --s-bg:#121318; --s-shell:#121318; --s-panel:#1A1B22; --s-fg:#F0EDE6; --s-muted:#9E9BA8;
     --s-line:#2A2B35; --s-soft:#21222B; --s-hover:#23242E; --s-active:#2A2C38;
     --s-accent:#9C9FFF; --rl-gold:#D9B572; --rl-gold-text:#D9B572;
   }
   ```
   Ghi đè `.public-app .primary-button` (nền `--s-accent`, hover `--rl-accent-hover`, chữ trắng trên sáng) và `.secondary-button`.
3. **Typography:** nạp Fraunces cho H1/H2 qua `next/font/google` với `subsets: ["latin","vietnamese"]`, weight 500–600, `letter-spacing:-0.02em`, fallback `Georgia, serif`. Nội dung và UI giữ Geist. Chỉ nạp cho trang public (không làm nặng Studio). Nếu Fraunces lỗi dấu tiếng Việt thì đổi sang Newsreader hoặc Playfair Display và nêu lý do.
4. **Thành phần nền (CSS):** hairline 1px, thẻ bo 14–20px đổ bóng nhiều lớp mềm, nhịp section (khoảng cách, container 1200px), lớp nhiễu hạt 3–4% bằng SVG `feTurbulence` inline, lớp `.rl-night` (bề mặt midnight) dùng cho hero và thư viện template.
5. **Tiện ích chuyển động:** component/hook `Reveal` (IntersectionObserver, fade + translateY 16px + blur 8px→0, 600–800ms, easing `--rl-ease`, hỗ trợ stagger bằng `--rl-delay`); khối `@media (prefers-reduced-motion: reduce)` tắt toàn bộ chuyển động nền/parallax/marquee và hiển thị nội dung ngay.

## KHÔNG làm
Không đổi bố cục/nội dung các section, không thêm thư viện, không đụng Creator Studio.

## Nghiệm thu
- [ ] Mọi token/ghi đè nằm trong `.public-app` / `.dark .public-app`; `/creator/create` và Admin trông y hệt trước (so sánh ảnh hoặc diff CSS; báo cáo cách chứng minh).
- [ ] Tương phản các cặp chữ/nền thực sự dùng đạt WCAG AA. Số tham chiếu cần tái tạo: ink/ivory 16,5; muted/ivory 5,0; accent/ivory 6,5; trắng/accent 7,3; gold-text/ivory 4,5; chữ/midnight 16,9; muted/midnight 7,8; accent/midnight 7,2. Báo cáo kết quả tự đo.
- [ ] Chuỗi thử `Làm video cho sản phẩm của bạn, không còn là chuyện khó. Ả ộ ữ ề ự ặ ẵ` hiển thị đúng dấu ở H1 và H2, mọi cỡ chữ.
- [ ] Sáng/tối, VI/EN không vỡ; không thêm dependency; lint/tsc/test/build đạt.
- [ ] `prefers-reduced-motion` được kiểm chứng (mô phỏng trong DevTools).
