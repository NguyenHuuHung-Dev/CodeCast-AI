# Báo cáo nghiệm thu — Phase 1

## 1. Tóm tắt

Đã triển khai nền tảng editorial: ivory, ink, ultramarine, champagne trang trí,
hero midnight; Fraunces 500/600 cho H1/H2, nội dung giữ Geist. Giữ nguyên nội dung,
thứ tự section, điều hướng và chính sách giá. Nhánh `feature/landing-redesign`.
Chưa triển khai phase 2–9 và chưa push.

## 2. Khảo sát và file thay đổi

- `src/features/workspace/shell.tsx` gắn `studio-app public-app` cho `/`, `/price`,
  `/about`, `/credits`. Các trang Creator/Admin không có `public-app`.
- `src/app/studio.css` cấp biến `--s-*` qua `.studio-app` và `.dark .studio-app`;
  `.primary-button` có màu cứng `#5759d6`. File này **không sửa**.
- `src/features/marketing/design-foundation.css`: tokens có scope `.public-app`,
  theme tối, nút/focus, card, grain, night surface, reduced-motion.
- `src/features/marketing/public-layout.tsx`: font public-only và wrapper nhận biến font.
- `src/features/marketing/landing.tsx`: thêm class `rl-night` cho hero hiện tại.
- `src/features/marketing/reveal.tsx`: tiện ích IntersectionObserver một lần;
  delay tối đa 600ms, SSR/no-JS vẫn hiện, không giấu nội dung đang ở viewport.
  Tiện ích chuẩn bị cho các phase tiếp theo, chưa bọc lại bố cục section hiện tại.
- `tests/marketing-design.test.mjs`: đo độ tương phản từ tokens thực tế.
- `docs/landing-redesign/`: lưu nguyên 10 file prompt từ Claude và báo cáo này.
- `memory.md`: cập nhật nhật ký theo GEMINI.md; giữ các ghi chú local trước đó.

Các thay đổi Supabase/env và cache nhạc tồn tại từ trước không thuộc Phase 1.

## 3. Kết quả lệnh

- `npm run lint`: exit 0; hai warning cũ `react-hooks/exhaustive-deps` ở
  `src/features/p1-local/flow.tsx:1187,1196`. Baseline trước sửa và sau sửa giống nhau;
  file này không có diff.
- `npx tsc --noEmit`: exit 0.
- `npm test`: **44/44 qua**, gồm 42 bài cũ và 2 bài tương phản mới.
- `npm run build`: exit 0, toàn bộ route build thành công.
- Trình duyệt: không ghi nhận console error trong các lượt quan sát.

## 4. Checklist và số đo

| Nội dung | Kết quả / bằng chứng |
|---|---|
| Scope public | Đạt: chỉ sửa marketing; Studio CSS, Creator/Admin, dependencies/lockfile không có diff |
| Font không tải vào Studio/Admin | Đạt: HTML production `/` và `/price` có hai preload Fraunces; `/creator/create` và `/admin` không có |
| Tương phản AA | Đạt với 20 cặp token chữ/nền được kiểm tra ở hai theme; bảng dưới |
| Dấu tiếng Việt | Đạt kiểm tra bằng mắt chuỗi yêu cầu tại H1/H2 20,32,48,72px; font status loaded; trang QA tạm đã xóa |
| Responsive + theme + ngôn ngữ | Đã kiểm tra 12 tổ hợp 375/768/1440 × VI/EN × sáng/tối, không tràn ngang; có ảnh kiểm tra trong phiên |
| Reduced motion | Đã có CSS tắt animation/transition, hook bỏ observer và hiện nội dung khi media thay đổi; **chưa mô phỏng DevTools/OS trong trình duyệt** |
| Không thêm dependency | Đạt: package.json và lockfile không đổi |

| Cặp màu sáng / midnight | Contrast |
|---|---:|
| Ink / ivory | 16.53 |
| Muted / ivory | 5.04 |
| Accent / ivory | 6.51 |
| Trắng / accent | 7.27 |
| Gold-text / ivory | 4.50 |
| Chữ / midnight | 16.89 |
| Muted / midnight | 7.79 |
| Accent / midnight | 7.19 |

Theme tối: fg/bg 15.87; muted/bg 6.81; accent/bg 7.79; chữ nút/accent 7.75;
chữ nút/hover 9.73. Gold nhạt không dùng làm chữ trên ivory.

## 5. Quyết định kỹ thuật

- Next/font self-host Fraunces, chỉ import qua PublicLayout. Không sửa root layout.
- Trên theme tối, nút lavender dùng chữ ink và hover lavender sáng hơn; dùng chữ trắng
  như theme sáng sẽ giảm tương phản.
- Reveal chỉ chuyển transform/opacity, không animate blur/filter, ưu tiên giới hạn
  hiệu năng trong quy tắc chung dù mô tả ban đầu có gợi ý blur.
- Không đổi bố cục hero hay thay hình minh họa; các phần đó thuộc Phase 3.

## 6. Còn mở / nghiệm thu

- Cần xác nhận reduced-motion bằng DevTools/OS; không tuyên bố đã đo Lighthouse,
  LCP, CLS hay kiểm chứng toàn bộ trạng thái đăng nhập bằng ảnh ở Phase 1.
- Cần xác nhận quyền demo bên thứ ba ở các phase gallery; không thêm demo mới.
- Giá/chi phí/giấy phép và nội dung pháp lý trong các prompt là đề xuất cần kiểm chứng,
  chưa được công bố thành cam kết hay bật thanh toán.
- Prompt README yêu cầu **“Chỉ làm giai đoạn được giao. Xong thì nộp báo cáo ... và DỪNG.”**
  Chưa bắt đầu giai đoạn tiếp theo, đang chờ nghiệm thu.
