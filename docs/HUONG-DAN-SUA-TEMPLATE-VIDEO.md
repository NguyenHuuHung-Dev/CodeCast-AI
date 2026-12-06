# Hướng Dẫn Nâng Cấp Template Video (Ghép Thao Tác Quay Màn Hình)

Tài liệu này hướng dẫn thành viên trong nhóm cách phối hợp với AI để nâng cấp các template video của **CodeCast AI** — bổ sung các cảnh **thao tác sản phẩm thực tế** (quay màn hình từ khâu cào dữ liệu / AI UI Tour) mà vẫn **giữ nguyên bản gốc** để không làm hỏng các luồng đang chạy ổn định.

---

## 1. Mục tiêu & Nguyên tắc chung

- **Bối cảnh:** Đa số template hiện tại chủ yếu dùng chữ chuyển động (motion typography) và ảnh chụp màn hình tĩnh, nên thiếu cảm giác sản phẩm đang chạy thật.
- **Mục tiêu:** Ghép các clip quay thao tác thực tế sinh ra từ khâu cào dữ liệu (bước 2 — AI UI Tour / ghi màn hình) vào đúng nhịp phân cảnh của từng template video.
- **Nguyên tắc bắt buộc (Giữ cũ + Thêm mới):**
  1. **Giữ nguyên 100% template cũ ở chế độ mặc định:** Khi người dùng không bật tùy chọn mới, video đầu ra, kịch bản và cache của template cũ phải giống hệt trước đây.
  2. **Thêm tùy chọn bật chế độ có thao tác sản phẩm (opt-in):** Chỉ chèn clip quay màn hình khi người dùng chủ động bật nút/cờ tùy chọn (tương tự cờ `include_product_demo=False` và nút **"+ Có thao tác sản phẩm"** đã làm trên `stomp-typo`).
  3. **Xem video preview trước khi sửa code chính:** Luôn tạo 1 bản video nháp để xem bằng mắt thường và chỉnh nhịp/khung hình cho ưng ý trước rồi mới triển khai chính thức vào Backend & Frontend.

---

## 2. Bản đồ công cụ, nguồn dữ liệu & mẫu chuẩn trong repo

### A. Bộ công cụ render đang dùng
- **HTML / CSS / JS:** Dựng giao diện từng cảnh, chữ, khung viền, hiệu ứng tại `AI-review-BE/services/worker/src/worker/render/assets/*_stage.html` và `stage_utils.js`.
- **Playwright:** Mở headless browser render stage HTML thành chuỗi frame PNG (có hỗ trợ kênh trong suốt `omitBackground: true` để đục lỗ khung video).
- **FFmpeg:** Lồng clip quay màn hình (`.mp4`/`.webm`) vào đúng ô khung cutout trong 1 pass, nối các cảnh và trộn giọng đọc TTS + nhạc nền + SFX.

### B. Các file lõi bắt buộc phải đọc trước
| Thành phần | Đường dẫn | Vai trò chính |
| :--- | :--- | :--- |
| **Lõi ghép cảnh & video** | `AI-review-BE/services/worker/src/worker/render/scene_renderer.py` | Định nghĩa `SceneJob` với `bg_video_rect=(x, y, w, h)`, `bg_video_start_s` và chế độ PNG alpha (`omitBackground`) để lồng clip vào khung cutout |
| **Truyền dữ liệu vào template** | `AI-review-BE/services/worker/src/worker/runner/video.py` | Đọc `generation_jobs` bước `crawl` và truyền `crawl_assets` vào `options` của template render |
| **Nguồn clip tách theo cảnh** | `AI-review-BE/services/worker/src/worker/auth/slicer.py` | Tách video quay thô thành 5–6 clip ngắn có Smart-Zoom-Smart, `playback_speed` và gắn nhãn `scene_role`, `zone`, `label` |
| **Đóng gói asset bước cào** | `AI-review-BE/services/worker/src/worker/runner/steps.py` | Nạp clip tách `crawl:screen-recording:clip-*` (`is_sliced_clip=True`), ảnh ghép cặp `crawl:screenshot:clip-*` (`paired_clip_id`) và video gốc `guided` |

### C. Mẫu chuẩn đã làm sẵn để soi theo (`stomp-typo`)
Trước khi sửa bất kỳ template nào khác, hãy bảo AI đọc bộ file của `stomp-typo` để copy đúng kiến trúc:
- **Backend logic & variation:**
  - `AI-review-BE/services/worker/src/worker/render/stomp_typo.py` (`include_product_demo`, `_collect_video_demo_clips`, `_inject_product_demo_scenes`, tách job `video_stomp`)
  - `AI-review-BE/services/worker/src/worker/render/stomp_variation.py`
  - `AI-review-BE/services/worker/src/worker/render/assets/stomp_stage.html` (cảnh `video_stomp` với khung cutout alpha, cửa chớp mở nhịp, thanh tiến trình)
- **Frontend UI & config:**
  - `AI-review-FE/src/features/p1-local/stomp-config.ts`
  - `AI-review-FE/src/features/p1-local/flow.tsx` (state `stompIncludeProductDemo` mặc định `false`, nút **"+ Có thao tác sản phẩm"**, gửi `include_product_demo` cho cả Thủ công lẫn Automation)
- **Kiểm thử tự động:**
  - `AI-review-BE/services/worker/tests/test_stomp_product_demo.py` (test FFmpeg compositing alpha thật cho cả `16:9` và `9:16`)

### D. Danh sách template & kiểu ghép đề xuất

| Template | File render chính (`worker/render/`) | File stage HTML (`render/assets/`) | Kiểu ghép đề xuất | Trạng thái |
| :--- | :--- | :--- | :--- | :--- |
| `stomp-typo` | `stomp_typo.py` | `stomp_stage.html` | Cắt lát theo nhịp | **Đã có mẫu chuẩn** |
| `kinetic-promo` | `kinetic_promo.py` | `kinetic_stage.html` | Cắt lát theo nhịp | Chờ nâng cấp |
| `brand-ribbon` | `brand_ribbon.py` | `brand_ribbon_stage.html` | Cắt lát theo nhịp | Chờ nâng cấp |
| `light-grunge` | `light_grunge.py` | `light_grunge_stage.html` | Cắt lát theo nhịp | Chờ nâng cấp |
| `music-mv` | `music_mv.py` | `music_mv_stage.html` | Cắt lát theo nhịp | Chờ nâng cấp |
| `modular-saas` | `modular_saas.py` | `modular_saas_stage.html` | Walkthrough theo bước | Chờ nâng cấp |
| `modular-composer` | `modular_composer.py` + `scene_registry.py` | `modular_shell.html` | Walkthrough theo bước | Chờ nâng cấp |
| `explainer-host` | `explainer_host.py` | `explainer_host_stage.html` | Walkthrough theo bước | Chờ nâng cấp |
| `swiss-lab` | `swiss_lab.py` | `swiss_stage.html` | Walkthrough theo bước | Chờ nâng cấp |

---

## 3. Hai phong cách ghép clip thao tác màn hình

Tùy tính chất từng template ở bảng trên, chọn 1 trong 2 phong cách sau:

### Kiểu 1 — Cắt lát theo nhịp (Cut-in / Beat-synced)
- **Phù hợp với:** `stomp-typo`, `kinetic-promo`, `brand-ribbon`, `light-grunge`, `music-mv`.
- **Cách làm:**
  - Chèn **3–5 đoạn cắt ngắn** (`1.5–3.5 giây`/đoạn) xen kẽ vào giữa các beat chữ/đồ họa mạnh.
  - Đóng khung clip bằng cutout màu nền / viền / cửa chớp / thanh tiến trình đồng bộ với nhịp BPM hoặc beat nhạc.
  - **Giữ nguyên 2 cảnh mở đầu (hook)** và **cảnh kết (CTA / logo lockup)** để bảo toàn ấn tượng đầu-cuối của template gốc.

### Kiểu 2 — Walkthrough / Trình diễn theo bước (Feature Showcase)
- **Phù hợp với:** `modular-saas`, `modular-composer`, `explainer-host`, `swiss-lab`.
- **Cách làm:**
  - Chiếu mạch lạc từng clip (`3–6 giây`/cảnh) khớp với nội dung tính năng và giọng đọc TTS (dựa vào metadata `scene_role`, `label`, `zone` của clip).
  - Đặt video trong khung cửa sổ trình duyệt, card sản phẩm hoặc khung split-screen đi kèm tiêu đề tính năng ngắn gọn.
  - Ưu tiên trình tự tự nhiên: **Toàn cảnh (`overview`) → Thao tác/nhập liệu (`prompt_input`, `feature_action`) → Kết quả đầu ra**.

> [!TIP]
> Các clip `crawl:screen-recording:clip-*` sinh ra từ `slicer.py` **đã có sẵn hiệu ứng Smart-Zoom-Smart** (zoom cận vào vùng bấm/gõ rồi tự nhả về toàn cảnh để thấy kết quả) và tùy chọn tua nhẹ `playback_speed`. Vì vậy khi ghép vào template, **không tự zoom/pan chồng thêm** ở CSS hay FFmpeg kẻo người xem bị chóng mặt hoặc mất góc màn hình.

---

## 4. Quy trình 4 bước làm việc cùng AI (có sẵn Prompt mẫu)

Thực hiện tuần tự từng bước với AI cho **1 template tại một thời điểm** (thay `<TÊN_TEMPLATE>` bằng tên cụ thể, ví dụ `modular-saas` hoặc `kinetic-promo`).

---

### Bước 1 — Cho AI đọc cấu trúc template & mẫu `stomp-typo`

**Mục tiêu:** Đảm bảo AI hiểu đúng kiến trúc hiện tại trước khi đụng vào code.

```text
Tôi muốn nâng cấp template `<TÊN_TEMPLATE>` để có thêm tùy chọn ghép các clip quay thao tác sản phẩm vào phân cảnh (vẫn giữ nguyên 100% template cũ khi tắt tùy chọn).

Hãy đọc các file sau trước khi đề xuất phương án:
1. Lõi render & dữ liệu:
   - `AI-review-BE/services/worker/src/worker/render/scene_renderer.py`
   - `AI-review-BE/services/worker/src/worker/runner/video.py`
   - `AI-review-BE/services/worker/src/worker/auth/slicer.py`
2. Mẫu chuẩn đã làm trên `stomp-typo`:
   - `AI-review-BE/services/worker/src/worker/render/stomp_typo.py`
   - `AI-review-BE/services/worker/src/worker/render/assets/stomp_stage.html`
   - `AI-review-FE/src/features/p1-local/flow.tsx` (tìm `include_product_demo`)
3. Toàn bộ file render, script generator, stage HTML và config FE của `<TÊN_TEMPLATE>`.

Sau khi đọc xong, CHƯA SỬA CODE vội. Hãy tóm tắt giúp tôi:
- Cấu trúc các scene hiện có của `<TÊN_TEMPLATE>` (thời lượng, bố cục, chữ, ảnh).
- Đề xuất ghép theo kiểu [Cắt lát / Walkthrough], vị trí chèn, kích thước khung `bg_video_rect` cho cả `16:9` và `9:16`.
- Hỏi tôi xác nhận phương án trước khi làm bước tiếp theo.
```

---

### Bước 2 — Dựng thử 1 video preview để xem bằng mắt thường

**Mục tiêu:** Xuất nhanh 1 cặp video nháp (`16:9` và `9:16`) dùng clip quay màn hình thật đang có trên máy, **chưa sửa vào luồng chính** để dễ chỉnh sửa nhiều lần.

```text
Phương án bạn đề xuất đã ổn. Bây giờ hãy tạo một script test/preview tạm (không thay đổi hành vi mặc định của template chính) để dựng thử video `<TÊN_TEMPLATE>` có ghép các clip thao tác màn hình.

Yêu cầu:
- Dùng sẵn bộ clip `crawl:screen-recording:clip-*` (hoặc video quay màn hình mẫu hiện có trong workspace/store) làm đầu vào.
- Xuất nhanh ở độ phân giải 720p cho cả 2 tỷ lệ: `16:9` (`1280x720`) và `9:16` (`720x1280`) vào một thư mục tạm (ví dụ `scratch/preview-<TÊN_TEMPLATE>/`).
- Đảm bảo khung cutout alpha có tọa độ chẵn, tắt tiếng gốc của clip màn hình và giữ nguyên BGM/SFX/TTS của template.
- Chạy xong gửi cho tôi đường dẫn 2 file `.mp4` để tôi mở xem trực tiếp.
```

---

### Bước 3 — Xem duyệt & yêu cầu AI chỉnh đến khi hợp lý

Mở 2 file `.mp4` vừa xuất lên xem kỹ từ đầu đến cuối và kiểm tra theo **7 tiêu chí sau**:

- [ ] **1. Khung hình UI:** Giao diện sản phẩm không bị méo tỷ lệ, không bị vỡ nét, không bị cắt mất phần quan trọng.
- [ ] **2. Chữ & nhãn không đè:** Tiêu đề, badge, phụ đề không che mất chỗ con trỏ đang bấm hoặc vùng kết quả AI trả về.
- [ ] **3. Khớp nhịp & âm thanh:** Cảnh thao tác vào/ra khớp với beat nhạc hoặc khớp với nội dung câu thoại TTS đang đọc.
- [ ] **4. Chuyển cảnh mượt:** Không bị nháy màn đen, khựng hình ở điểm cắt, hoặc lệch tiếng/hình.
- [ ] **5. Đẹp trên cả `16:9` và `9:16`:** Bản dọc `9:16` vẫn nhìn rõ thao tác màn hình, không bị thu nhỏ quá mức.
- [ ] **6. Không lặp clip:** Mỗi cảnh lấy clip khác nhau (hoặc mốc thời gian khác nhau), không phát lại y hệt một đoạn liên tiếp.
- [ ] **7. Đủ thời gian nhìn kết quả:** Người xem kịp thấy cả thao tác lẫn phản hồi trên màn hình trước khi chuyển sang cảnh kế tiếp.

**Cách phản hồi lại cho AI khi cần sửa (nên chỉ rõ mốc giây & mức độ):**
> *"Ở bản 16:9 đoạn 0:04–0:07 khung video hơi nhỏ, hãy phóng to khung lên khoảng 85% chiều ngang và đẩy dòng chữ chú thích lên thanh tiêu đề phía trên. Ở bản 9:16 đoạn 0:09 chuyển cảnh hơi gắt, thêm hiệu ứng trượt nhẹ 0.2s và xuất lại 2 bản preview mới cho tôi xem."*

Lặp lại Bước 3 cho tới khi cả bản `16:9` và `9:16` đều mượt và hợp lý.

---

### Bước 4 — Triển khai chính thức lên template (giữ cũ + thêm mới)

**Mục tiêu:** Đưa phần đã chốt ở bản preview vào Backend, Frontend và Test; mặc định tắt để không ảnh hưởng tính năng cũ.

```text
Bản preview đã đạt yêu cầu. Bây giờ hãy triển khai chính thức lên template `<TÊN_TEMPLATE>` (vẫn giữ nguyên 100% template cũ ở chế độ mặc định, chỉ kích hoạt khi bật tùy chọn mới).

Yêu cầu triển khai đầy đủ:
1. Backend (`AI-review-BE/services/worker`):
   - Thêm cờ opt-in (ví dụ `include_product_demo: bool = False`) vào phần render/config của `<TÊN_TEMPLATE>`. Khi cờ là `False`, đầu ra và SHA-256 scene cache không thay đổi so với trước.
   - Hỗ trợ fallback 3 tầng: ưu tiên dùng `crawl:screen-recording:clip-*` → nếu thiếu thì tự cắt 2–4 lát từ video `guided` → nếu không có video quay màn hình nào thì tự rơi về template gốc/ảnh tĩnh, tuyệt đối không crash.
   - Kiểm tra tọa độ `bg_video_rect` luôn là số chẵn ở cả 720p và 1080p.
   - Viết unit test (tương tự `tests/test_stomp_product_demo.py`) kiểm tra cả lúc TẮT cờ, lúc BẬT cờ (16:9 & 9:16), và trường hợp fallback không có clip.
2. Frontend (`AI-review-FE`):
   - Thêm nút/công tắc bật-tắt tương ứng trong cấu hình `<TÊN_TEMPLATE>` (mặc định tắt), truyền cờ qua cả luồng Thủ công và Automation.
3. Kiểm tra & dọn dẹp:
   - Xóa các script/file preview tạm trong workspace (nếu không cần giữ).
   - Chạy toàn bộ lệnh lint, typecheck và test ở Backend + Frontend và báo cáo kết quả thật.
```

---

## 5. Quy tắc kỹ thuật bắt buộc (tránh lỗi khi render & merge)

1. **Tương thích ngược 100%:** Cờ tùy chọn phải mặc định là `False`. Không sửa cấu trúc dữ liệu scene cũ khi cờ tắt để tránh làm vỡ script đã lưu trong DB hoặc làm sai lệch SHA-256 scene cache.
2. **Tọa độ `bg_video_rect=(x, y, w, h)` luôn phải là số chẵn:** Codec H.264 `yuv420p` trong FFmpeg sẽ báo lỗi ngay nếu chiều rộng/cao hoặc tọa độ cắt/scale là số lẻ. Phải test cho cả độ phân giải **1080p** lẫn **720p**.
3. **Fallback 3 tầng an toàn:**
   - Tầng 1: Đọc danh sách clip tách `crawl:screen-recording:clip-*` (có sẵn `is_sliced_clip`, `scene_role`, `zone`, `label`, `duration_s`).
   - Tầng 2: Nếu chỉ có video dài `guided`, tự chia đều 2–4 lát thời gian bằng `bg_video_start_s`.
   - Tầng 3: Nếu sản phẩm không có video quay màn hình (chỉ cào ảnh tĩnh), tự động giữ nguyên cảnh ảnh/chữ của template gốc — không báo lỗi job.
4. **Đủ cả `16:9` và `9:16`:** Không hardcode tọa độ theo riêng màn hình ngang; phải có cấu hình khung cutout phù hợp cho cả khung ngang và khung dọc.
5. **Xử lý âm thanh & đồng bộ A/V:** Luôn bỏ audio gốc của clip quay màn hình (chỉ dùng TTS, nhạc nền BGM và SFX của template).
6. **Giữ sạch Git & bảo mật:** Xóa thư mục preview tạm trước khi commit, tuyệt đối không chỉnh hoặc đẩy file `.env`, key bí mật hay thư mục cache lớn (`elevenlabs_cache/`, `preview-*`).

---

## 6. Checklist nghiệm thu & bàn giao

Trước khi báo hoàn thành cho nhóm, chạy đầy đủ các lệnh kiểm tra sau và xác nhận **0 lỗi**:

### Backend (chạy trong `AI-review-BE/services/worker`)
```powershell
.venv\Scripts\ruff.exe format --check .
.venv\Scripts\ruff.exe check .
.venv\Scripts\pyright.exe
.venv\Scripts\pytest.exe tests/test_stomp_product_demo.py <duong_dan_test_template_moi>
```

### Frontend (chạy trong `AI-review-FE`)
```powershell
.\node_modules\.bin\tsc.cmd --noEmit
corepack pnpm lint
corepack pnpm test
```

### Danh sách kiểm tra bàn giao
- [ ] Đã xem tận mắt ít nhất **1 video `16:9`** và **1 video `9:16`** ở chế độ **BẬT** thao tác sản phẩm, đạt đủ 7 tiêu chí ở Bước 3.
- [ ] Đã kiểm tra chế độ **TẮT** (mặc định) vẫn tạo ra video bình thường như bản cũ.
- [ ] Toàn bộ lệnh kiểm tra Backend (`ruff`, `pyright`, `pytest`) và Frontend (`tsc`, `lint`, `test`) đều pass.
- [ ] Đã dọn sạch file tạm/preview dư thừa và cập nhật nhật ký vào `memory.md` (nếu commit code vào repo).
