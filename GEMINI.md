# CodeCast AI — Workspace Rules

## Quy tắc sử dụng `memory.md` (Bắt buộc)

1. **Đầu mỗi phiên làm việc:** Luôn đọc file `memory.md` ở thư mục gốc workspace (`CodeCast AI/memory.md`) trước khi bắt đầu tìm kiếm hay dò lại toàn bộ dự án. Chỉ đọc thêm `SYSTEM-OVERVIEW.md` hoặc các file mã nguồn cụ thể khi cần chi tiết sâu hơn.
2. **Cuối mỗi lần hoàn thành công việc:** Sau khi hoàn tất chỉnh sửa code, cấu hình, tính năng hoặc kiểm tra quan trọng, bắt buộc cập nhật `memory.md` trước khi kết thúc phản hồi:
   - Cập nhật mục **Hiện trạng nhanh (Quick Context)** nếu cấu hình LLM, kiến trúc tính năng, API hoặc môi trường có thay đổi.
   - Thêm một mục mới lên đầu phần **Nhật ký công việc đã làm (Session Log)** gồm: ngày, tóm tắt việc đã làm, danh sách file tạo/sửa, kết quả test/lint và việc còn mở.
3. **Mỗi lần `git commit`:** Trước khi chạy lệnh `git commit`, bắt buộc kiểm tra các thay đổi sắp commit, cập nhật tương ứng vào `memory.md` (mục Hiện trạng nhanh nếu có thay đổi + mục mới trong Nhật ký công việc gắn ngữ cảnh thay đổi/commit) và stage `memory.md` (`git add memory.md`) để commit chung, trừ khi người dùng yêu cầu không cập nhật.
4. **Bảo mật:** Không bao giờ ghi raw API key, token, mật khẩu hay thông tin bí mật vào `memory.md` (chỉ ghi tên biến môi trường và trạng thái).

## Quy tắc tác giả & đồng tác giả Git (Bắt buộc)

1. **Tác giả chính (`Author`) của mọi commit:** Luôn giữ nguyên tên và email Git của người dùng (theo `git config user.name` / `user.email`); tuyệt đối không đổi `Author` sang tên AI hay dùng `--author` khác.
2. **Đồng tác giả (`Co-authored-by`):** Trên repo này, chỉ gắn `Co-authored-by: gemini-code-assist[bot] <176961590+gemini-code-assist[bot]@users.noreply.github.com>` **đúng 1 lần duy nhất** (ở commit thiết lập quy tắc). Từ các commit tiếp theo trở đi, **không** thêm dòng `Co-authored-by:` nữa — mọi commit chỉ đứng tên người dùng, trừ khi người dùng yêu cầu rõ cho commit cụ thể.
