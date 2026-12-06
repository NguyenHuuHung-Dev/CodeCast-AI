# PHASE 5 — Thư viện template (khối midnight)

> Đọc `README.md` trước. Phase 1–4 phải đã được nghiệm thu. Chỉ làm giai đoạn này rồi DỪNG.

## Mục tiêu
Cho thấy "kho template phong phú" bằng video thật, để merchant hình dung sản phẩm của mình trong từng phong cách; làm nổi bật Music MV.

## Việc cần làm
1. **Nguồn dữ liệu:** lấy danh sách template thật của hệ thống (khảo sát `templateForStyle`, `VALID_STYLES` trong `src/features/studio/model.ts` và hằng `TEMPLATES` ở `landing.tsx`; tên và mô tả VI/EN đã có sẵn). Không tự bịa template. Đề xuất bảng ánh xạ template → nhóm (Promo / Review / Thương hiệu / Music MV) trong báo cáo để người duyệt xác nhận.
2. **Khối `#templates` bề mặt `.rl-night`:** tiêu đề "Một link, nhiều phong cách." / "One link. Many styles." Lưới thẻ lọc theo nhóm và theo tỷ lệ (9:16 / 16:9), chip lọc chuyển mượt.
3. **Thẻ template:** poster, tên, mô tả 1 dòng, tag. Desktop: hover để phát; cảm ứng: chạm để phát. Tối đa 1 video phát cùng lúc, `preload="none"`, tải trễ. Thẻ nâng nhẹ và có ánh sáng theo con trỏ. Template chưa có video: hiển thị thẻ poster/gradient với nhãn "Mẫu video sắp có" / "Sample coming soon" (KHÔNG giả video).
4. **Music MV nổi bật** (hàng/khối riêng): "Rap về sản phẩm của bạn, lời chạy từng từ như karaoke." / "A rap about your product, lyrics lighting up word by word." Minh họa karaoke bằng CSS với lời mẫu do bạn tự viết ngắn, trung tính, ghi nhãn "ví dụ"; TUYỆT ĐỐI không dùng lời bài hát có bản quyền.
5. **Dải chạy chậm (marquee):** chữ thường "Sẵn sàng đăng trên TikTok · YouTube Shorts · Instagram Reels · Facebook" dưới dạng CHỮ (không logo bên thứ ba); dừng khi hover; tắt khi reduced motion.
6. **CTA mỗi thẻ:** "Dùng template này" → tới `/creator/create` kèm template (khảo sát xem trang create có nhận tham số template không; nếu chưa thì chỉ dẫn tới create và ghi TODO, KHÔNG sửa Studio).

## Nghiệm thu
- [ ] Số template hiển thị khớp danh sách thật trong code; bảng ánh xạ nhóm đã được báo cáo.
- [ ] Hover/chạm phát được; chỉ 1 video phát cùng lúc; video ngoài khung nhìn không tải; mạng chậm vẫn thấy poster.
- [ ] Lọc theo nhóm/tỷ lệ chạy đúng, không nhảy bố cục (CLS thấp).
- [ ] Không có lời bài hát có bản quyền; marquee chỉ chữ; nhãn "ví dụ" rõ ràng.
- [ ] Bàn phím: lọc, phát/dừng, mở CTA đều dùng được; reduced motion ổn.
- [ ] Báo cáo trọng lượng video đã tải ở lần vào trang đầu (không tải thừa).
- [ ] lint/tsc/test/build đạt; Studio không đổi.
