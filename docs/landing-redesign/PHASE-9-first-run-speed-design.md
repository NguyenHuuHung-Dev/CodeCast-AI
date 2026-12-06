# PHASE 9 — (CHỈ THIẾT KẾ, KHÔNG CODE) Tăng tốc lần chạy đầu và log chi phí

> Đọc `README.md` trước. Giai đoạn này độc lập với landing; chỉ bắt đầu khi được yêu cầu. Kết quả là MỘT tài liệu thiết kế; KHÔNG sửa code nào.

## Bối cảnh
Lần chạy đầu cho một sản phẩm mất khoảng 15 phút (crawl → extract → research → media → kịch bản → render, chạy tuần tự), tốn token; các lần sau (đã có PKB) nhanh hơn nhiều. Trải nghiệm lần đầu và biên lợi nhuận đều bị ảnh hưởng.

## Yêu cầu: viết `docs/landing-redesign/DESIGN-first-run-speed.md` gồm
1. **Đo đạc trước khi tối ưu:** thiết kế log thời gian từng chặng (crawl / extract / research / media / script / render) và log chi phí theo job (token LLM, ký tự TTS, giây nhạc, giây CPU render, dung lượng lưu trữ). Chỉ rõ chỗ gắn trong `AI-review-BE/services/worker/src/worker/` (xem `runner/runner.py`, `runner/steps.py`, `m1/*`, `render/*`; xác minh lại tên hàm trước khi dẫn).
2. **Phương án nhanh hơn, mỗi phương án nêu: ý tưởng, file bị ảnh hưởng, ước tính cải thiện, rủi ro, cách kiểm chứng:**
   - Chạy song song các bước độc lập (quay/chụp media với extract và phần tìm kiếm của research).
   - Crawl đón đầu ngay khi người dùng dán URL ở hero (trước khi bấm tạo).
   - Xem trước tức thì 5–10 giây (chỉ lấy trang chủ qua HTTP: title, mô tả, og:image, logo, màu thương hiệu) và dựng bản xem trước trong trình duyệt.
   - Chế độ Quick (lần đầu: ít trang, bỏ research) và Deep (nền: research, crawl bổ sung để nâng PKB).
   - Chỉ research khi `analyze_pkb_gaps` báo thiếu; thu dữ liệu theo nhu cầu từng template.
   - Cache theo domain chuẩn hóa kèm TTL; hỏi "dùng dữ liệu cũ hay cập nhật".
   - Thay các `wait_for_timeout` cố định bằng chờ theo điều kiện; bỏ bước quay không cần cho template không dùng clip.
   - Giảm tải LLM: cắt số/độ dài tài liệu research, timeout + fallback model, stream kết quả, giới hạn output cho lời bài hát.
3. **Hợp đồng API giữa FE và BE** cho tiến độ theo chặng (tên chặng, ước lượng thời gian còn lại, PKB sớm để hiển thị).
4. **Kiểm soát chi phí cho người dùng chưa đăng ký:** giới hạn tần suất, xác minh email, chế độ Quick, model rẻ.
5. **Kế hoạch triển khai theo bước nhỏ** (thứ tự khuyến nghị: đo đạc → song song hóa + cache theo domain → Quick/Deep → xem trước tức thì) kèm tiêu chí nghiệm thu cho từng bước.

## Nghiệm thu
- [ ] Tài liệu có đủ 5 mục, mỗi phương án có file cụ thể và cách kiểm chứng.
- [ ] Không có thay đổi code nào (`git status` chỉ thấy file `.md` mới).
- [ ] Các con số ước tính được gắn nhãn "ước tính" và nêu cách đo thật.
