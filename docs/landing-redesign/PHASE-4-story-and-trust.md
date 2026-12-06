# PHASE 4 — Nỗi đau → giải pháp, 3 bước, độ tin cậy

> Đọc `README.md` trước. Phase 1–3 phải đã được nghiệm thu. Chỉ làm giai đoạn này rồi DỪNG.

## Mục tiêu
Sau hero, thuyết phục merchant bằng ngôn ngữ của họ (kết quả, không thuật ngữ kỹ thuật) và giải thích vì sao reviewlab đáng tin.

## Các khối (theo thứ tự), nội dung VI / EN
1. **Nỗi đau → giải pháp.** Tiêu đề: "Bạn giỏi làm sản phẩm. Video để reviewlab lo." / "You build the product. reviewlab builds the video." Ba thẻ:
   - "Không có thời gian quay dựng" → "Dán link, hệ thống lo phần còn lại." / "No time to shoot and edit" → "Paste a link. We handle the rest."
   - "Thuê ngoài đắt và chậm" → "Một nền tảng thay cả quy trình: kịch bản, giọng đọc, dựng hình." / "Agencies are slow and costly" → "One platform replaces the whole workflow: script, voiceover, editing."
   - "AI chung chung hay nói sai" → "Thông tin lấy từ chính website của bạn, có trích dẫn nguồn." / "Generic AI gets facts wrong" → "Facts come from your own website, with sources."
2. **3 bước (id `how`)** bằng ngôn ngữ merchant, KHÔNG dùng "Crawl4AI" hay "PKB": (01) Dán link sản phẩm: "reviewlab đọc website của bạn: tính năng, giá, ảnh giao diện thật." (02) Xác nhận thông tin: "Xem lại và chỉnh trước khi viết kịch bản. Không có gì bị bịa." (03) Chọn template và nhận video: "Chọn phong cách, tỷ lệ 9:16 hoặc 16:9, giọng đọc. Xuất 1080p sẵn để đăng." Trình bày dạng kể chuyện khi cuộn: điện thoại ghim (`position: sticky`) bên phải, bước bên trái đổi theo vị trí cuộn; trên mobile xếp dọc.
3. **Vì sao đáng tin** (4 thẻ): "Video nói đúng sự thật" (thông tin từ website của bạn, có trích dẫn nguồn, phát hiện mâu thuẫn giá); "Một link, nhiều video" (tạo 1–10 biến thể để thử A/B, kịch bản không lặp nhau); "Đúng màu thương hiệu"; "Giọng đọc tiếng Việt và English". Chỉ khẳng định những gì có trong code; mục nào chưa chắc thì ghi TODO và hỏi.
4. **Dành cho ai:** 3 nhóm (chủ SaaS, người làm AI tool, indie hacker/agency nhỏ), mỗi nhóm 1–2 dòng ngắn gọn, không số liệu.
5. **So sánh ngắn** (reviewlab / thuê agency / tự làm): chỉ tiêu chí định tính (thời gian, kỹ năng cần có, tính nhất quán). Mọi con số để `TODO`, không bịa.

## Việc cần làm
- Xây các khối trên với `Reveal` (Phase 1), thêm id `how` cho mục 3 bước.
- Thay các khối cũ tương ứng trong `landing.tsx` (quy trình 4 bước, ngôn ngữ kỹ thuật). Giữ nguyên các khối chưa thuộc giai đoạn này (thư viện template, bảng giá, CTA) cho đến phase của chúng.

## Nghiệm thu
- [ ] Đúng thứ tự và nội dung VI/EN; không còn thuật ngữ "Crawl4AI", "PKB" trên UI công khai.
- [ ] Mọi khẳng định ở mục 3 đối chiếu được với code (nêu file/hàm trong báo cáo) hoặc có TODO rõ ràng.
- [ ] Không có số liệu/lời chứng thực bịa; bảng so sánh chỉ định tính.
- [ ] Sticky storytelling mượt, không giật; mobile xếp dọc đúng; reduced motion hiển thị tĩnh.
- [ ] 375/768/1440, sáng/tối, VI/EN ổn; a11y: heading đúng thứ tự, nội dung tương tác dùng được bằng bàn phím.
- [ ] lint/tsc/test/build đạt; Studio không đổi.
