# FE P1 — mô tả video và đối chiếu nội dung cảnh

- **Ngày:** 2026-11-02 · **Phạm vi:** phần FE của Hưng tại [#94](https://github.com/PotatoMine725/AI-review-BE/issues/94).
- **Nguồn yêu cầu:** phản hồi lead [31/10](https://github.com/PotatoMine725/AI-review-BE/issues/94#issuecomment-6545722917) và [01/11](https://github.com/PotatoMine725/AI-review-BE/issues/94#issuecomment-6558975675).
- **Code:** AI-review-FE, commit [`d8fa9b5`](https://github.com/PotatoMine725/AI-review-FE/commit/d8fa9b5901547c46edcc94e2f099f5134fb2169a), đã push `feat/web-template-preview` vào [Draft PR FE #16](https://github.com/PotatoMine725/AI-review-FE/pull/16), CI đạt; chưa merge. Liên quan FE #15, BE #61/#83/#87/#92.

## Đã làm

1. Creator hiển thị một trường **Mô tả / mong muốn về video** cho đối tượng, thông điệp và giọng điệu. Ví dụ AISoEasy lấy đúng hướng lead đã nêu. Giữ field `notes` hiện có trong draft/history, không tạo thêm bản brief trùng nội dung. Link vẫn bắt buộc; mô tả có thể để trống nếu người dùng chưa có yêu cầu riêng.
2. Sau bước xác nhận sản phẩm, **Duyệt yêu cầu video** cho sửa mô tả, xem thông tin đã xác nhận, nguồn/tệp và đầu ra. Xác nhận lưu snapshot chính xác của link, mô tả, thông tin sản phẩm, tư liệu và cấu hình. Đổi đầu vào/cấu hình cần duyệt lại. Hủy xem xét không tạo request hoặc trừ token mẫu; lịch sử giữ nguyên.
3. Trong brief local, tách mong muốn khỏi thông tin sản phẩm đã xác nhận. Số liệu/claim người dùng nhập phải được đối chiếu PKB hoặc hỏi lại; FE không tự coi mô tả là fact approved. Không triển khai nhập kịch bản hoặc upload file kịch bản theo đề xuất cũ trong body #94.
4. Preview M2 có **Hướng nội dung và kịch bản**: concept, audience, hook; mỗi cảnh có role, loại tư liệu, lời đọc theo segment ID, subtitle, claim kèm segment/fact refs và nút tua tới cảnh. Đọc từ payload M2 gốc đã validate, không viết lại lời/claim, không sửa IDs, Product/PKB version hoặc timeline.
5. Phân biệt mục tiêu MP4, ước tính trước TTS và timeline được bàn giao. Tỷ lệ thời lượng cảnh khai báo clip/ảnh trang dưới 50% và cảnh chỉ chữ liên tiếp chỉ là gợi ý review, không chặn P1. Không tự áp số cảnh, số concept hoặc thời lượng cố định từng cảnh.

## Kiểm tra

Từ repo FE, dùng Node/Corepack theo môi trường local:

```powershell
corepack pnpm test
corepack pnpm lint
corepack pnpm build
# Cần FE dev server:
node tests/p1-requirements.browser.cjs
node tests/m2-contract.browser.cjs
node tests/studio-accounts.browser.cjs
```

- Unit test: lưu/khôi phục lịch sử cũ, snapshot xác nhận và thay đổi đầu vào; không trộn mong muốn với fact; giữ nguyên lời đọc/claim/refs M2 và phân biệt các loại thời lượng.
- Browser: nhập/sửa/hủy/duyệt yêu cầu, tải lại, chống ghi hai lần khi double-click; lịch sử bất biến, số dư mẫu; text giống mã được hiển thị như dữ liệu; desktop/mobile 390 và 320 px; Việt/Anh, sáng/tối.
- M2 browser: có/không có ước tính; timeline fixture 21 giây không biến thành 42 giây; tua từ dàn ý đến đúng cảnh; dữ liệu lỗi bị từ chối và giữ project hợp lệ trước đó.
- Kết quả local: **50/50 unit tests đạt**, lint, TypeScript và production build đạt. Browser `p1-requirements`, `m2-contract`, `studio-accounts` và `auth-product` đều đạt; đã xem ảnh desktop/mobile và bản tối tiếng Anh.
- Test sử dụng dữ liệu tổng hợp; không có lời gọi AI trả phí hoặc phép đo video AISoEasy mới. Ảnh kiểm tra giao diện ở `AI-review-FE/test-results/p1-requirements/` và `p1-content-review/`, ngoài Git.

## Ranh giới tích hợp và việc còn lại

**Đây là phần FE có thể kiểm tra độc lập, chưa hoàn tất toàn bộ #94.** Xác nhận yêu cầu không phải duyệt revision kịch bản và không cấp quyền chạy TTS/render. Creator vẫn chỉ mở clip mẫu chung 15 giây, không phải video AISoEasy được sinh từ mô tả.

- **AI/Định–Hoàng:** input #83 tại `609d93d` chưa có field free-text `description`/`brief` trong `content_context` (`additionalProperties: false`). FE giữ nguyên `notes` để bàn giao; cần thống nhất field chính thức trước khi gửi API, không nhét mô tả vào `audience`/`approved_claims` hoặc thêm field tự phát. Brief/concept/dàn ý AI và sửa/duyệt revision thật vẫn cần dữ liệu/API tương ứng.
- **BE/Thông–Tài:** lưu đầu vào/revision, Product/ownership, job, Storage và URL kết quả theo #61. Kiểm quyền, PKB approved và đúng revision phải ở backend, không tin snapshot localStorage. Khi sửa kịch bản cần TTS/timeline mới; không tái sử dụng timing của lời cũ.
- **Tư liệu AISoEasy:** video gốc có thật tại [repo demo của Thông](https://github.com/tranquangthong03/ai-video-content/blob/97290bd/docs/v3-1/videos/aisoeasy.mp4), Git blob `d2bb36fe4e0871474fd731bae856c9e3b362e319`, 4.616.247 byte. Repo đó chỉ tham khảo; không đưa Remotion/DeepSeek hoặc job runner thứ hai vào dự án.
- **Đầu vào để xuất lại bản cải thiện:** kịch bản M2/PKB được xác nhận, mapping cảnh sang clip đã kiểm quyền, điểm cắt/focus từ clip nguồn, audio theo `segment_id` và timing đo thật. File MP4 đã dựng không thay thế bộ tư liệu này. #94 hiện còn câu hỏi gửi Thông về clip và `focus_log` độc lập; không suy ánh xạ claim/segment từ video đã dựng.
- **FE/Vũ–Hưng:** dùng cùng engine `renderAt(t)` và renderer hiện có sau khi có bộ bàn giao; kiểm clip khớp lời, vùng zoom, chữ, màu/font, phụ đề, hai tỷ lệ và MP4 cuối 40–45 giây. Hưng tiếp tục bốn layout đã nhận ở FE #15; các layout Vũ phụ trách tiếp tục cần review chung.
- **QA:** ghi video trước–sau, phiên bản đầu vào, phần LLM/phần sửa tay và số đo thật. Chưa có video AISoEasy cải thiện mới trong thay đổi này, không đóng #94 hoặc coi P1 đã nghiệm thu.

Báo cáo BE này còn local, chưa push. Code FE đã push theo yêu cầu người dùng; mô tả PR FE #16 đã cập nhật và giữ Draft. Chưa đăng comment hoặc đổi trạng thái issue.
