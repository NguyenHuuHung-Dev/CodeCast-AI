# Bàn giao cảnh s03 `feature_clip` (PDFCraft – thêm số trang)

Dùng cho bước thử ở #87: FE#16 nhận dữ liệu → xuất HTML cảnh → renderer chụp khung + ghép audio, so với preview ở 16:9 và 9:16.

## File
| File | Nội dung |
|---|---|
| `scene-s03.json` | Cảnh s03 trích từ plan `pdfcraft-40-45s.json` của #88: 3 `narration_segments` (`segment_id`, lời đọc, văn bản sau chuẩn hoá, `fact_refs`, wav, `start_s`/`end_s`), `clip.parts` (3 đoạn cắt), `crop`, `focus`, `props` (eyebrow, title, steps, callout), fact F4 + bằng chứng clip V1 |
| `media/pdfcraft-pagenum.mp4` | Clip 1920×1080, 30 fps, 15,07 s, không tiếng |
| `media/s05.wav`, `s06.wav`, `s07.wav` | Giọng cho 3 câu của cảnh |

Thời lượng cảnh 7,90 s = `lead_s` 0,1 + 3 câu (1,68 + 2,72 + 2,56 s, đo trên wav) + 2 khoảng nghỉ 0,12 s + `tail_s` 0,6. Tổng 3 đoạn clip 6,46 s, ngắn hơn cảnh: giữ khung cuối trong phần lời đọc còn lại (như FE#16 đang làm).

## Thật hay làm tay
- **Kịch bản:** agent (Claude Code) viết tay từ bộ 9 fact, 20/10. **Chưa phải LLM của pipeline M2 (#83).**
- **Audio:** thật, VieNeu Mai Anh, sinh bằng CLI bàn giao của #73. Độ dài đo trên file wav. Câu trong cảnh này không có tên tiếng Anh nên không bị ảnh hưởng bởi việc sửa bảng phát âm.
- **Fact F4:** nguyên văn trang https://pdfcraft.devtoolcafe.com (bản tiếng Anh): "Add page numbers to PDF documents. Customize position, format, and starting number."
- **Clip V1:** nhóm tự quay giao diện PDFCraft (web công khai, mã nguồn AGPL-3.0) bằng file PDF mẫu tự tạo ("Acme Demo", thương hiệu giả, dữ liệu giả). Đã che overlay NVIDIA. Không chứa thông tin cá nhân hay tài liệu có bản quyền.

## Chưa có / cần thống nhất
- `crop`, `focus.rect` tính theo toạ độ pixel của clip gốc 1920×1080; FE#16 dùng `focus.rect` dạng tỉ lệ 0–1: cần chọn 1 cách.
- `focus.source_t` là thời điểm trong clip gốc; FE#16 dùng `focus.at` theo thời gian cảnh: cần chọn 1 cách.
- `props.eyebrow` còn tên tiếng Anh "Page Numbers" (góp ý #88 mục 3).
- Phụ đề: renderer ghép, template không vẽ khi xuất (tránh 2 lớp phụ đề).
- Không commit vào repo (clip, wav nặng). Gửi trực tiếp.
