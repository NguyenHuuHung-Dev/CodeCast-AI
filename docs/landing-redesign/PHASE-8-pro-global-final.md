# PHASE 8 — Pro hóa, toàn cầu và nghiệm thu tổng

> Đọc `README.md` trước. Phase 1–7 phải đã được nghiệm thu. Chỉ làm giai đoạn này rồi DỪNG.

## Mục tiêu
Hoàn thiện landing như một sản phẩm thương mại toàn cầu: FAQ, CTA cuối, SEO, pháp lý, analytics, hiệu năng; sau đó nghiệm thu toàn bộ.

## Việc cần làm
1. **FAQ (id `faq`), accordion có aria:** (a) quyền sử dụng thương mại với nhạc và giọng AI; (b) độ chính xác của thông tin trong video; (c) ngôn ngữ hỗ trợ; (d) dữ liệu của tôi có an toàn không; (e) thời gian tạo video (trả lời định tính, KHÔNG hứa con số); (f) credit hoạt động thế nào; (g) hủy/hoàn tiền; (h) có thể dùng video cho quảng cáo trả phí không. Câu nào chưa có thông tin chắc chắn thì ghi `TODO` và liệt kê trong báo cáo thay vì đoán.
2. **CTA cuối:** "Sản phẩm của bạn xứng đáng có một video hay." / "Your product deserves a great video." + nút đăng ký.
3. **SEO:** `generateMetadata` song ngữ (title, description, canonical), thẻ Open Graph/Twitter, ảnh OG tĩnh, JSON-LD (`Organization`, `SoftwareApplication` với `Offer` lấy từ `pricing-config.ts`), `sitemap.xml`, `robots.txt`. Đồng bộ thuộc tính `<html lang>` theo ngôn ngữ người dùng chọn.
4. **Pháp lý:** viết nội dung khung cho `/terms`, `/privacy`, `/refund` (bản nháp dễ hiểu, đánh dấu rõ "cần luật sư duyệt trước khi ra mắt"); bỏ `noindex` chỉ khi người duyệt đồng ý.
5. **Cookie consent (GDPR):** banner có "Chấp nhận / Từ chối / Tùy chọn"; không nạp analytics trước khi đồng ý.
6. **Analytics không phụ thuộc nhà cung cấp:** hàm `track(event, props)` mỏng, chỉ hoạt động khi có consent và biến môi trường cấu hình; CHƯA nạp SDK nào. Sự kiện: `landing_view`, `url_submitted`, `signup_start`, `first_video_started`, `pricing_toggle`, `pricing_cta_click`, `template_play`, `feedback_open`, `feedback_submit`.
7. **Ghi chú thiết kế (không code):** `docs/landing-redesign/NOTE-i18n-routes.md` đề xuất đưa tiếng Anh lên route riêng (`/en`) để SEO toàn cầu (hreflang), nêu công sức và rủi ro.
8. **Rà soát nội dung:** tìm toàn bộ chuỗi UI công khai để chắc chắn không còn "CodeCast AI", "Crawl4AI", "PKB", "dữ liệu minh họa"; không số liệu/lời chứng thực bịa.

## Nghiệm thu tổng
- [ ] Lighthouse (di động, 4G giả lập) cho `/`: Performance ≥ 85, Accessibility ≥ 95, Best Practices ≥ 90, SEO ≥ 95; LCP < 2,5s, CLS < 0,1. Báo cáo ảnh/số liệu và các điểm chưa đạt kèm lý do.
- [ ] Kiểm tra chéo: Chrome, Safari, Firefox (hoặc nêu rõ không kiểm tra được), 375/768/1440, sáng/tối, VI/EN, đã đăng nhập/chưa.
- [ ] Banner cookie: chưa đồng ý thì không có mạng/analytics nào chạy; từ chối được nhớ.
- [ ] Rà soát nội dung ở mục 8 sạch; danh sách TODO dữ liệu thật được tổng hợp đầy đủ (giá, giấy phép nhạc/giọng, thuế, nhà cung cấp thanh toán, luật sư duyệt pháp lý).
- [ ] Toàn bộ luồng: Hero URL → đăng ký → Create (điền sẵn URL); Pricing; Feedback đều chạy.
- [ ] Creator Studio và Admin không đổi (so sánh ảnh các trang chính).
- [ ] lint/tsc/test/build đạt; cập nhật `memory.md` tổng kết cả đợt redesign.
