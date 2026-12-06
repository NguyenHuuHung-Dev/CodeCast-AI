# reviewlab — Landing page redesign: bộ prompt theo giai đoạn (cho Codex)

Mục tiêu: xây lại landing page để merchant (chủ sản phẩm công nghệ) và guest thấy "wow", muốn đăng ký, đồng thời thể hiện rõ tính thương mại hóa và sẵn sàng ra thị trường toàn cầu.

## Cách dùng (dành cho người giao việc)
1. Tạo nhánh `feature/landing-redesign`. Đặt thư mục này vào repo tại `docs/landing-redesign/`.
2. Giao Codex đúng MỘT giai đoạn mỗi lần, bằng câu:
   > Đọc `docs/landing-redesign/README.md` và `docs/landing-redesign/PHASE-N-....md`. Chỉ làm đúng giai đoạn N, nộp báo cáo nghiệm thu rồi DỪNG.
3. Bạn (và mentor) kiểm tra theo checklist trong file giai đoạn. Đạt thì gõ:
   > NGHIỆM THU PHASE N — TIẾP TỤC PHASE N+1
   Chưa đạt thì nêu lỗi để Codex sửa trong cùng giai đoạn.
4. Điểm nên cho mentor xem: sau Phase 3 (hero) và Phase 6 (bảng giá).

## Bối cảnh cố định
- Sản phẩm: dán 1 link sản phẩm công nghệ → hệ thống đọc website thật, viết kịch bản dựa trên thông tin có trích dẫn nguồn, lồng giọng, dựng short video 9:16 / 16:9 (720p/1080p) với kho template phong phú (kể cả Music MV có karaoke).
- Người dùng mục tiêu: merchant không biết quay dựng. Người xem video là guest của họ.
- Thương hiệu: **reviewlab** (wordmark `reviewlab.` đang dùng). KHÔNG dùng tên "CodeCast AI" trong giao diện công khai.
- Chỉ làm trong `AI-review-FE` (Next.js 16, React 19, Tailwind 4, TypeScript). Landing hiện tại: `src/features/marketing/*` (`landing.tsx`, `public-layout.tsx`, `landing-chrome.tsx`, `pricing.tsx`, `public.css`).

## Quy tắc chung (áp dụng cho MỌI giai đoạn)
1. Đầu phiên đọc `GEMINI.md` và `memory.md` ở root repo; cuối phiên cập nhật `memory.md` (file đã đổi, quyết định, TODO).
2. KHÔNG sửa `AI-review-BE`. KHÔNG đổi giao diện/bố cục Creator Studio và Admin (trừ khi giai đoạn nói rõ, và chỉ ở mức thêm widget).
3. Mọi chuỗi hiển thị qua `t("tiếng Việt", "English")` từ `usePreferences()`.
4. Nội dung trung thực: KHÔNG bịa số liệu, lời chứng thực, logo khách hàng, khuyến mãi, hay so sánh đối thủ. Chỗ cần dữ liệu thật thì để hằng số có comment `TODO: cần dữ liệu thật`. Chỉ dùng asset có sẵn trong repo; không dùng thương hiệu bên thứ ba làm hình đại diện chính nếu chưa xác nhận được quyền.
5. Không thêm thư viện mới nếu không thật cần. CẤM thư viện chuyển động/3D nặng (GSAP, three.js, lottie...). Nếu bắt buộc thêm gì, nêu lý do trong báo cáo.
6. Chỉ animate `transform` và `opacity`; ưu tiên CSS/WAAPI. Tôn trọng `prefers-reduced-motion`.
7. Chất lượng: responsive 375 / 768 / 1440; sáng và tối; VI và EN; WCAG AA; focus nhìn thấy; dùng được bằng bàn phím.
8. Sau mỗi giai đoạn chạy và báo KẾT QUẢ THẬT của: `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build`. Nếu có lệnh lỗi sẵn từ trước (không do bạn gây ra), chứng minh bằng cách so sánh với nhánh gốc và ghi rõ.
9. Git: mỗi giai đoạn 1 hoặc vài commit nhỏ, message dạng `landing(phase N): ...`. Không push nếu chưa được yêu cầu.
10. **Quy trình cổng:** chỉ làm giai đoạn được giao. Xong thì nộp báo cáo (mẫu dưới) và DỪNG. KHÔNG bắt đầu giai đoạn kế tiếp, KHÔNG "tiện tay" làm thêm, cho đến khi nhận câu xác nhận nghiệm thu. Thiếu thông tin hoặc có xung đột với quy tắc dự án thì ghi vào báo cáo và hỏi, đừng tự đoán.

## Mẫu báo cáo nghiệm thu (bắt buộc nộp cuối mỗi giai đoạn)
```
## BÁO CÁO NGHIỆM THU — PHASE N
1. Tóm tắt (3–5 dòng)
2. File đã tạo/sửa (đường dẫn + mục đích)
3. Kết quả lệnh: lint / tsc / test / build (dán kết quả thật)
4. Checklist nghiệm thu: từng mục ✅/❌ kèm bằng chứng
5. Kiểm tra giao diện: 375/768/1440, sáng/tối, VI/EN (nếu môi trường không chụp được ảnh, nói rõ "chưa kiểm tra bằng mắt")
6. Quyết định kỹ thuật và lý do
7. TODO / rủi ro / việc cần dữ liệu thật
8. Xác nhận: "Chưa bắt đầu giai đoạn tiếp theo, đang chờ nghiệm thu."
```

## Danh sách giai đoạn
| # | File | Nội dung |
|---|------|----------|
| 1 | PHASE-1-design-foundation.md | Màu, font, thành phần nền, tiện ích chuyển động |
| 2 | PHASE-2-header-footer.md | Header, footer, điều hướng, trang pháp lý tạm |
| 3 | PHASE-3-hero.md | Hero: hook, ô nhập URL, mockup điện thoại, hiệu ứng wow |
| 4 | PHASE-4-story-and-trust.md | Nỗi đau → giải pháp, 3 bước, độ tin cậy, trường hợp dùng |
| 5 | PHASE-5-template-gallery.md | Thư viện template, Music MV nổi bật |
| 6 | PHASE-6-pricing.md | Bảng giá thương mại hóa, USD/VND, năm/tháng |
| 7 | PHASE-7-feedback-widget.md | Nút Góp ý ở cạnh phải + API |
| 8 | PHASE-8-pro-global-final.md | FAQ, SEO, pháp lý, analytics, hiệu năng, nghiệm thu tổng |
| 9 | PHASE-9-first-run-speed-design.md | (Chỉ thiết kế, không code) tăng tốc lần chạy đầu và log chi phí |
