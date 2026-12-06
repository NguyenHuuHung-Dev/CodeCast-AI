# PHASE 6 — Bảng giá thương mại hóa

> Đọc `README.md` trước. Phase 1–5 phải đã được nghiệm thu. Chỉ làm giai đoạn này rồi DỪNG.

## Mục tiêu
Bảng giá rõ ràng, thân thiện merchant, sẵn sàng bán toàn cầu (USD) và thị trường Việt Nam (VND). Số liệu dưới đây là ĐỀ XUẤT, chưa chốt; phải để TODO "xác nhận sau khi đo chi phí thật" (xem Phase 9).

## Cấu hình giá (file mới `src/features/marketing/pricing-config.ts`, nguồn dữ liệu duy nhất cho landing và `/price`)
| Gói | USD/tháng | USD/tháng khi trả năm (−20%) | VND/tháng | VND/tháng khi trả năm | Credit |
|---|---|---|---|---|---|
| Free | 0 | 0 | 0 | 0 | 600, MỘT LẦN, watermark, 720p |
| Starter | 12 | 10 | 249.000 | 199.000 | 4.000/tháng |
| Creator (nổi bật) | 29 | 23 | 599.000 | 479.000 | 12.000/tháng |
| Pro | 79 | 63 | 1.599.000 | 1.279.000 | 40.000/tháng |
| Agency / Enterprise | Liên hệ | | | | Tùy chỉnh |

- Cờ `PAYMENTS_ENABLED=false` (mặc định). Khi `false`: thay MỌI chữ "dữ liệu minh họa / chưa hỗ trợ thanh toán" bằng "Early access / Founding member"; nút đổi thành "Đăng ký sớm" / "Join early access"; không hiển thị nút thanh toán.
- Dùng từ "credit" thống nhất (không "token") ở mọi UI công khai.
- Hằng `CREDITS_PER_VIDEO_30S_1080P = 450` và helper `videosFromCredits()` để hiển thị "≈ N video/tháng". Tái sử dụng công thức `estimateP1VideoTokens` (`src/features/studio/model.ts`), KHÔNG nhân đôi logic.
- KHÔNG làm hỏng `initialStudio.plans` và các validator trong `model.ts` (Admin → Plans đang dùng). Nếu thêm gói Starter vào model thì cập nhật validator, dữ liệu mẫu và Admin tương ứng; nếu không thì chỉ dùng cấu hình mới cho landing/`/price` và nêu rõ phần chưa đồng bộ trong báo cáo.

## Giao diện
1. Công tắc **Hàng tháng / Hàng năm** (nhãn "Tiết kiệm 20%") và **USD / VND** (mặc định theo ngôn ngữ trình duyệt, người dùng đổi được; ghi nhớ bằng `localStorage` bọc try/catch).
2. Mỗi gói: giá, credit, "≈ N video 30 giây 1080p", danh sách tính năng, CTA. Gói Creator có nhãn "Phổ biến nhất".
3. Bảng so sánh tính năng chi tiết: watermark, độ phân giải, số template, giọng cao cấp, nhạc AI, hàng đợi ưu tiên, số biến thể mỗi lần tạo, quyền thương mại, hỗ trợ. Chỉ ghi các tính năng có thật hoặc đánh dấu `TODO: cần xác nhận`.
4. Ghi chú dưới bảng: "Đổi template trên cùng một sản phẩm tốn ít credit hơn", "Mua thêm credit khi cần", "Giá chưa gồm thuế", "Credit dư giữ lại tối đa 1 tháng".
5. Khối FAQ về giá: credit là gì, hết credit thì sao, hủy/hoàn tiền, quyền thương mại, xuất hóa đơn.
6. Áp dụng cho khối `#pricing` trên landing (rút gọn: 3–4 thẻ + link "So sánh đầy đủ") và trang `/price` (đầy đủ).
7. KHÔNG bịa khuyến mãi, số người dùng, lời chứng thực, hay so sánh giá đối thủ.

## Nghiệm thu
- [ ] Giá, credit và "≈ N video" khớp bảng trên; đổi tháng/năm và USD/VND cập nhật tức thì, không giật bố cục.
- [ ] `PAYMENTS_ENABLED=false` không còn chữ "minh họa"; đổi sang `true` hiện đúng nút (kiểm bằng cách bật thử rồi trả lại).
- [ ] Admin → Plans và Studio vẫn chạy bình thường (nếu có đụng model, `npm test` chứng minh).
- [ ] Mọi số liệu giả định có comment `TODO`; không số liệu bịa.
- [ ] Bàn phím/đọc màn hình: công tắc có nhãn, thay đổi giá được thông báo (`aria-live`).
- [ ] 375/768/1440, sáng/tối, VI/EN ổn; lint/tsc/test/build đạt.
