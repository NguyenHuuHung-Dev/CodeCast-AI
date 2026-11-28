# FE — Kế hoạch demo 4 tuần

- **Spec:** [Các module FE](../specs/fe-pilot-spec.md) · **Ngày:** 06/10/2026.
- **Trạng thái:** Đề xuất; tuần tính từ mốc bắt đầu được team thống nhất, không mặc định là hạn BE đã cam kết.
- **Issue/người làm:** Chưa gán; tách task sau khi BA/tech lead review spec.

## Chia công việc

| Tuần | Công việc FE | Đầu ra / phụ thuộc |
|---|---|---|
| 1 | Chốt user/quyền và contract; dựng FE-01, FE-02 bằng mock, tận dụng UI hiện có | Screen/flow được review; payload, job, error, revision và cơ chế Auth được BE/AI xác nhận |
| 2 | Tích hợp FE-01, FE-02; dựng FE-03 | Mục tiêu nhận pipeline URL → video tối thiểu từ BE/AI; lưu sản phẩm/job và preview video thật |
| 3 | Hoàn thiện FE-03, FE-04; FE-05 nếu luồng chính ổn | Library, link Creator, báo đã đăng, tracking và deploy chạy xuyên suốt |
| 4 | Kiểm tra quyền, lỗi, reload/mobile; sửa lỗi và chuẩn bị demo | Đạt AC của spec; không thêm chức năng mới |
| Còn lại | Sửa theo góp ý, bổ sung tài liệu và bàn giao | Repo, cấu hình, hướng dẫn chạy/demo và giới hạn còn lại |

## Rủi ro cần xử lý

- BE/AI cần xác nhận mốc bàn giao ở tuần 1. Nếu cuối tuần 2 chưa chạy URL → video, báo ngay và giảm phần phụ như landing/dashboard nâng cao; không coi video có sẵn là đã hoàn thành pipeline.
- Có thể dùng video mẫu để kiểm tra UI trong lúc chờ, nhưng nghiệm thu FE-02 cần video AI tạo thật.
- Chốt quyền approve, schema PKB, cách publish sang campaign, token Creator và tracking trước khi tích hợp; không tự đặt quy tắc thay BA/BE.
- Không xóa code mock đang dùng trước khi luồng thay thế ổn; ghi rõ phần chưa đạt khi demo.
