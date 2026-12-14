# Hướng dẫn Chi tiết — Plugin Dịch thuật theo Quy tắc (`@sungroup/gaip-translation` v0.2.0)

Tài liệu này hướng dẫn chi tiết cách vận hành **Kho quy tắc dịch dạng Tài liệu (Document-First)** trên **GenAI Platform**, cơ chế bóc tách `.docx` & lắp ghép ngữ cảnh thông minh, xử lý `NOTES TO VERIFY` và khắc phục sự cố thường gặp.

---

## 1. Kho quy tắc dịch — 1 màn hình kéo-thả

Mở mục **Kho quy tắc dịch** ở thanh điều hướng trái của GenAI Platform. Toàn bộ quản trị nằm gọn trên một màn hình duy nhất:

1. **Kéo-thả hoặc chọn tệp:** Hỗ trợ `.docx` (Word 2007+), `.md`, `.txt` (tối đa 15 MB) hoặc dán đường dẫn **Google Docs công khai** (*Anyone with the link*).
2. **Chọn nhanh siêu dữ liệu:**
   - **Cặp ngôn ngữ:** Ví dụ `Việt → Anh`, `Anh → Việt`, `Mọi ngôn ngữ → Anh`, ... (tự động nhận diện sẵn từ tên tệp/tiêu đề nếu có).
   - **Vai trò tài liệu:**
     - **Quy tắc dịch (`rule`):** Mức ưu tiên cao nhất — chứa hướng dẫn văn phong, quy tắc định dạng, từ cấm và bảng thuật ngữ bắt buộc.
     - **Tài liệu tham chiếu (`reference`):** Dùng để định hướng giọng văn/phong cách mẫu, luôn đứng sau tài liệu Quy tắc dịch.
3. **Quản lý thẻ tài liệu đã nạp:**
   - Mỗi tài liệu hiển thị gọn: tiêu đề, cặp ngôn ngữ, vai trò, số mục/số bảng đã bóc, các chế độ viết nhận diện được (`NEWS`, `TRAVEL`, `PR`, ...), thời gian cập nhật và email người cập nhật.
   - **Công tắc Bật/Tắt:** Tắt tạm một tài liệu mà không cần xóa.
   - **Xem nội dung:** Mở cửa sổ xem toàn bộ mục lục và bảng Markdown đã trích xuất.
   - **Thay tệp:** Nạp phiên bản mới đè lên tài liệu cũ mà vẫn giữ nguyên trạng thái Bật/Tắt và cấu hình ngôn ngữ.

---

## 2. Cơ chế lắp ghép ngữ cảnh thông minh & `NOTES TO VERIFY`

Khi người dùng gửi yêu cầu dịch sang ngôn ngữ đích (ví dụ `en` — Tiếng Anh), plugin tự động:

1. **Lọc tài liệu phù hợp:** Chỉ lấy các tài liệu đang **Bật** khớp cặp ngôn ngữ đích (và ngôn ngữ nguồn hoặc `auto`), xếp toàn bộ tài liệu **Quy tắc dịch** trước **Tài liệu tham chiếu**.
2. **Lắp ghép toàn văn hoặc theo ngân sách thông minh (Smart Budget):**
   - Nếu tổng độ dài các tài liệu khớp nhỏ hơn hoặc bằng ngân sách ngữ cảnh (45.000 ký tự), toàn văn tài liệu được đưa nguyên trạng vào hệ thống.
   - Nếu vượt ngân sách, hệ thống luôn giữ 100% các mục quy tắc cốt lõi, mục nhạy cảm và hướng dẫn prompt; đồng thời **ưu tiên đưa toàn bộ các thuật ngữ Glossary xuất hiện trong văn bản cần dịch** lên đầu trước khi điền phần còn lại.
3. **Tách riêng `NOTES TO VERIFY`:**
   - Nếu tài liệu quy tắc có yêu cầu ghi chú kiểm chứng (`NOTES TO VERIFY`), các ghi chú về số liệu, tên riêng chưa có trong Glossary hoặc mốc thời gian cần rà soát sẽ được tách sạch khỏi bản dịch `.docx` và hiển thị trong hộp màu hổ phách riêng biệt ngay trên thẻ kết quả chat.

---

## 3. Sử dụng trong mọi cuộc chat trên GenAI Platform

Plugin hoạt động tự động trên mọi chế độ chat của GenAI Platform mà không cần chọn riêng trợ lý:

| Loại đầu vào | Cách thao tác trong chat | Kết quả nhận được |
| --- | --- | --- |
| **Văn bản copy-paste / Markdown** | Gõ *"Dịch cho tôi sang tiếng Anh chế độ TRAVEL: ..."* hoặc `/dich ...` | Bản dịch sạch + tên tài liệu quy tắc đã áp dụng + hộp `NOTES TO VERIFY` + hậu kiểm + nút **Xuất & Tải `.docx`** |
| **Đường dẫn web công khai** | Dán link `https://...` kèm yêu cầu dịch | Nội dung bài viết đã dịch giữ tiêu đề/danh sách/bảng + nút **Xuất & Tải `.docx`** |
| **Google Docs công khai** | Dán link `https://docs.google.com/document/d/...` (chế độ *Anyone with the link*) | Tệp `.docx` dịch in-place giữ nguyên bố cục & hình ảnh + nút **Tải xuống `.docx`** |
| **Tệp Word `.docx` đính kèm** | Kéo thả tệp `.docx` vào khung chat rồi yêu cầu dịch | Tệp `.docx` dịch in-place giữ **nguyên 100% hình ảnh (`<w:drawing>`)**, bảng biểu, header/footer, chữ đậm/nghiêng + nút **Tải xuống `.docx`** |

### Hậu kiểm tự động (Post-Check)
Sau khi hoàn tất bản dịch, plugin tự động quét kiểm tra:
- **Từ cần tránh (`avoid`):** Cảnh báo nếu từ/cụm từ bị đánh dấu tránh dùng xuất hiện trong bản dịch và hiển thị từ gợi ý chuẩn.
- **Thuật ngữ giữ nguyên (`keepOriginal: true`):** Cảnh báo nếu tên thương hiệu/địa danh bắt buộc giữ nguyên (vd `Sun Group`, `Sun World Ba Na Hills`) có trong văn bản nguồn nhưng bị dịch mất trong bản dịch.

---

## 4. Lưu trữ dữ liệu, Bảo mật & Tệp tạm `.docx`

- **Lưu trữ kép tự động:** Trên môi trường Web Cloud Run, toàn bộ tài liệu quy tắc được lưu bền vững vào Firestore (`gaip_translation_rule_docs`). Trên Desktop cục bộ, plugin tự động chuyển sang lưu trữ cục bộ mà không cần cấu hình thêm.
- **Ghi vết người cập nhật:** Mọi thao tác nạp tệp, thay tệp hoặc bật/tắt đều lưu email người thực hiện (từ cổng xác thực Web, hoặc `local-user` trên Desktop).
- **An toàn đường dẫn (SSRF Guard):** Bộ nạp link web và Google Docs chặn mọi giao thức ngoài `http`/`https`, chặn `localhost`, dải IP nội bộ và địa chỉ metadata đám mây; giới hạn tối đa 5 lần chuyển hướng, timeout 30 giây và trần dung lượng 15 MB.
- **Tệp `.docx` tạm:** Tệp đầu ra được gắn mã UUID ngẫu nhiên, chỉ tải qua endpoint kiểm tra định dạng UUID nghiêm ngặt (chống path traversal) và tự động dọn dẹp sau 24 giờ.

---

## 5. Xử lý sự cố thường gặp

### Google Docs báo lỗi `GDOCS_PRIVATE_OR_UNAVAILABLE`
- **Nguyên nhân:** Tài liệu Google Docs đang ở chế độ riêng tư/nội bộ nên máy chủ không thể tải trực tiếp bản xuất `.docx`.
- **Cách khắc phục:**
  1. Bật tạm quyền chia sẻ **Anyone with the link (Viewer)** trên Google Docs rồi dán lại link; **hoặc**
  2. Trong Google Docs chọn **File → Download → Microsoft Word (`.docx`)**, sau đó kéo thả tệp `.docx` vừa tải trực tiếp vào Kho quy tắc dịch hoặc khung chat của GenAI Platform.

### Trang web báo lỗi `WEB_BLOCKED_OR_LOGIN_REQUIRED` hoặc trang SPA bị rỗng
- **Nguyên nhân:** Trang web yêu cầu đăng nhập, có tường lửa chống bot (HTTP 401/403) hoặc dựng nội dung hoàn toàn bằng JavaScript phía trình duyệt.
- **Cách khắc phục:** Plugin tự động thử kết xuất lại bằng trình duyệt không giao diện (Chromium headless) khi phát hiện khung SPA. Nếu trang vẫn yêu cầu đăng nhập hoặc chặn truy cập, hãy sao chép nội dung văn bản từ trình duyệt và dán trực tiếp vào khung chat để dịch.

### Tệp Word `.doc` cũ báo lỗi `LEGACY_DOC_UNSUPPORTED`
- **Nguyên nhân:** Plugin chỉ xử lý định dạng chuẩn mở OOXML `.docx` (Word 2007 trở lên), không hỗ trợ định dạng nhị phân `.doc` cũ.
- **Cách khắc phục:** Mở tệp bằng Microsoft Word hoặc Google Docs, lưu lại dưới dạng `.docx` (Word Document) rồi tải lên lại.
