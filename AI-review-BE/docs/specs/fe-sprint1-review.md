# FE Sprint 1 — Review library và video player

Ngày cập nhật: 08/10/2026. Đối chiếu `AI-review-FE/docs/plan/fe-tasks.md`.

## Phạm vi đã triển khai trên FE

| Task | Triển khai | Trạng thái kiểm tra local |
|---|---|---|
| FE-1 Header | Header dùng chung, logo, điều hướng desktop, nút mở/đóng menu mobile, Escape đóng và trả focus | Đạt ở desktop, 390 px và 320 px |
| FE-2 Footer | Footer dùng chung, bản quyền, GitHub/Tài liệu mở tab mới, nằm cuối màn hình khi ít nội dung | Đạt trên `/`, `/products`, `/content`, `/reviews` |
| FE-3 ReviewCard | Thumbnail, tiêu đề, điểm, trạng thái, click tới `/review/:id` | Đạt với dữ liệu mẫu; dùng style của dashboard hiện có vì chưa có thiết kế riêng |
| FE-4 SearchBar | Gọi `/search?q=…` sau 300 ms, hủy request cũ, loading, trạng thái trống, lỗi và retry | Đạt qua API mẫu và adapter với BE giả lập; chưa nghiệm thu BE thật |
| FE-5 VideoPlayer | Video HTML5 local, overlay transcript, highlight đoạn, click để tua, ẩn/hiện transcript, loading và retry khi nguồn lỗi | Đạt khi phát, tua và đổi mốc transcript |
| FE-6 ErrorBoundary | Boundary quanh workspace/provider, `app/error.tsx`, `app/global-error.tsx`, fallback và thử lại | Boundary đã kiểm tra bằng lỗi render React thật và phục hồi |

Giữ các trang Tổng quan, Sản phẩm, Nội dung và luồng biên tập content đã có. Thêm mục Review video trong sidebar, trang `/reviews` và `/review/[id]`. Không thêm thư viện vào application dependencies.

## Chế độ dữ liệu

Không đặt `REVIEW_API_BASE_URL`: Route Handlers của FE trả fixture có `source: "demo"`. Video `public/media/workspace-demo.webm` được tạo tại local, dài khoảng 12 giây, không có âm thanh, minh họa workspace. Các thumbnail là SVG tự tạo. Đây không phải footage sản phẩm, điểm AI thật hay transcript AI thật; giao diện có nhãn rõ ràng.

Có `REVIEW_API_BASE_URL`: server FE gọi `/search` và `/reviews/:id` của service, trả `source: "backend"`. Không tự chuyển về demo khi BE lỗi. URL này chỉ nằm trên server. Thay biến môi trường cần restart server. Adapter có timeout, kiểm tra schema/URL media/điểm/thời gian transcript và trả lỗi 502 khi response không hợp lệ.

`api-contract.md` hiện chỉ công bố `GET /health` cho worker. Adapter review dưới đây là **hợp đồng đề xuất để tích hợp FE**, không phải endpoint worker đã triển khai. Cần BE chốt schema và cơ chế xác thực trước khi nghiệm thu tích hợp. Không đặt URL worker hiện tại vào `REVIEW_API_BASE_URL` rồi coi task đã hoàn tất.

## Hợp đồng adapter đề xuất

Lớp browser: `AI-review-FE/src/lib/api/reviews.ts`. Lớp server: `reviews-server.ts`. Component không tự gọi BE trực tiếp.

### Search

Browser gọi `GET /search?q=<query>`. FE chuyển query bằng URLSearchParams tới `${REVIEW_API_BASE_URL}/search?q=…`. Query tối đa 200 ký tự, chuỗi rỗng nghĩa là danh sách mặc định.

BE response dự kiến:

```json
{
  "reviews": [
    {
      "id": "review-001",
      "title": "Tên video review",
      "product": "Tên sản phẩm",
      "summary": "Tóm tắt review",
      "thumbnailUrl": "https://media.example.com/thumbnail.jpg",
      "videoUrl": "https://media.example.com/review.mp4",
      "score": 86,
      "status": "completed",
      "transcript": [
        { "start": 0, "end": 4, "text": "Đoạn transcript đầu tiên" },
        { "start": 4, "end": 8, "text": "Đoạn transcript tiếp theo" }
      ]
    }
  ],
  "total": 1
}
```

FE thêm trường `source` vào response browser. `total` là số nguyên không nhỏ hơn số phần tử trả về. UI hiện hiển thị tập kết quả trả về; pagination chưa nằm trong task FE Sprint 1.

### Chi tiết

Browser gọi `GET /api/reviews/:id`; FE gọi `${REVIEW_API_BASE_URL}/reviews/:id`. BE trả trực tiếp một object review cùng schema ở trên. FE trả `{ "review": <object>, "source": "backend" }`.

- `status`: `queued`, `processing`, `completed`, `failed`.
- `score`: số hữu hạn 0–100 hoặc `null` khi chưa có điểm.
- `videoUrl`: URL HTTP(S), đường dẫn local bắt đầu `/`, hoặc `null` khi chưa có video.
- `thumbnailUrl`: URL HTTP(S) hoặc đường dẫn local.
- `transcript`: array có thể rỗng; start/end tính bằng giây, đã sắp xếp, không chồng lấn, `end > start >= 0`.
- Khoảng transcript là `[start, end)`, vì vậy đổi đúng đoạn khi đi qua ranh giới, và không hiển thị overlay trong khoảng trống.
- BE trả 404 khi thiếu review. FE giữ 401/403/404/429; các lỗi upstream khác hoặc response không hợp lệ chuyển thành 502, không lộ nội dung lỗi nội bộ.
- Nếu request FE có `Authorization`, adapter chuyển header sang BE. Ứng dụng hiện chưa có phiên đăng nhập/JWT để browser tự gắn header; phải tích hợp auth khi BE yêu cầu. Không dùng service-role key cho route này.

## Kiểm tra

Đã chạy local:

- `pnpm lint`, `pnpm exec next typegen`, `pnpm exec tsc --noEmit`, `pnpm build`.
- `pnpm test`: 14 test về review/schema/transcript, M1 validation/versioning/quyền, vòng đời video, bất biến metadata duyệt và chuyển đổi storage video cũ.
- `node tests/reviews-proxy.integration.cjs`: chạy production FE riêng với BE giả lập, kiểm tra query và Authorization forwarding, detail, 404/401/502 và không fallback demo khi lỗi.
- `node tests/sprint1.browser.cjs` với Playwright/Chrome trong môi trường kiểm thử: shared layout, debounce, response cũ, trạng thái trống, lỗi/retry, điều hướng card, playback/transcript, video lỗi/retry, review không tồn tại, query quá dài, luồng content cũ và mobile 390/320 px.
- `node tests/roles.browser.cjs`: quyền PKB cả route cũ/mới, video pending_review → approved/rejected; báo sai video approved → giữ duyệt/archived, khóa metadata và chặn tải/duyệt lại sau archive.
- `node tests/unsaved.browser.cjs`: Back/Forward với PKB/content chưa lưu, hủy nhiều lần giữ input và history length; xác nhận cho phép đi tiếp, lưu xong không cảnh báo.
- `node tests/error-boundary.browser.cjs`: nạp component boundary thật vào React production, gây lỗi render ở component con, xác nhận fallback và retry khôi phục được.

Playwright chỉ là công cụ kiểm thử ngoài application dependencies. Cung cấp đường dẫn qua `PLAYWRIGHT_MODULE` và browser qua `CHROME_PATH` nếu cần. Screenshot của lượt kiểm tra này: `D:/1.HKDN/previews/sprint1/`.

Node 24 có thể báo cảnh báo module detection khi import trực tiếp `.ts` từ test; test vẫn chạy thành công. Chưa thay đổi module mode của ứng dụng chỉ để tắt cảnh báo này.

## Nghiệm thu còn lại

Đây là kết quả triển khai và kiểm tra local. Để chuyển task sang Done theo CONTRIBUTING còn cần review/approve và CI của PR xanh. FE-4 và dữ liệu AI của FE-3/FE-5 cần kiểm tra với BE thật sau khi endpoint, schema, auth và media được cung cấp. Không đánh dấu các phần đó đã tích hợp thực tế.
