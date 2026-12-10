# P1 API: ghi chú vận hành

## Sinh kịch bản

`POST /products/{id}/scripts/generate` vẫn đồng bộ. Bước gọi bộ sinh (bao gồm retry và repair)
giới hạn 120 giây mặc định, điều chỉnh bằng `SCRIPT_GENERATION_TIMEOUT_S` theo môi trường.
Vượt giới hạn trả `504` và không lưu revision. Tổng thời gian request còn gồm truy xuất cơ sở
dữ liệu; timeout client/proxy cần được cấu hình phù hợp. Hủy request không bảo đảm nhà cung cấp
đã dừng xử lý hoặc không tính phí. Nếu nhận `504`, giữ cùng idempotency key khi thử lại.
