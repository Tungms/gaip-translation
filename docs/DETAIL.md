# Hướng dẫn Chi tiết — Plugin Dịch thuật theo Quy tắc (`@sungroup/gaip-translation` v0.3.0)

Tài liệu này hướng dẫn chi tiết cách vận hành **Kho quy tắc dịch dạng Tài liệu (Document-First)** trên **GenAI Platform**, nạp hàng loạt (`.docx`, `.md`, `.txt`, `.xlsx`, `.zip`, thư mục), quản lý quy tắc trực tiếp trong chat, cơ chế lắp ghép ngữ cảnh đa ngôn ngữ, xử lý `NOTES TO VERIFY` và khắc phục sự cố thường gặp.

---

## 1. Kho quy tắc dịch — Nạp nhanh qua Web UI hoặc ngay trong Chat

### Cách A: Giao diện Kho quy tắc dịch (1 màn hình duy nhất)
Mở mục **Kho quy tắc dịch** ở thanh điều hướng trái của GenAI Platform:

1. **Kéo-thả nhiều tệp, gói `.zip` hoặc chọn cả thư mục:**
   - Hỗ trợ `.docx` (Word 2007+), `.md`, `.txt`, **`.xlsx`** (Excel OOXML), gói **`.zip`** (tối đa 25 MB nén / 50 MB giải nén / 100 tệp), bấm **Chọn thư mục** hoặc dán đường dẫn **Google Docs công khai** (*Anyone with the link*).
   - Khi tải lên nhiều tệp, gói `.zip` hoặc thư mục, chế độ **Tự động nhận diện ngôn ngữ** được bật sẵn để phân loại tự động từng tệp theo tên tệp và nội dung, bỏ qua rác hệ thống (`__MACOSX`, `.DS_Store`, `SKILL.md`) và tự cập nhật bản trùng tên tệp mà không ảnh hưởng các tài liệu khác.
2. **Ngôn ngữ & vai trò hỗ trợ:**
   - **Ngôn ngữ:** `en` (Anh), `vi` (Việt), `zh` (Trung chung), `zh-hans` (Trung – Giản thể), `zh-hant` (Trung – Phồn thể), `ko` (Hàn), `ja` (Nhật), `ru` (Nga), `fr` (Pháp), `th` (Thái), `hi` (Hindi), `ar` (Ả Rập) và **`all`** (*Tất cả ngôn ngữ / Dùng chung*).
   - **Vai trò:** **Quy tắc dịch (`rule`)** có độ ưu tiên cao nhất; **Tài liệu tham chiếu (`reference`)** định hướng giọng văn mẫu đứng sau quy tắc.
3. **Quản lý thẻ tài liệu đã nạp:**
   - **Công tắc Bật/Tắt:** Tắt tạm tài liệu mà không cần xóa.
   - **Xem nội dung:** Xem mục lục và toàn bộ bảng Markdown trích xuất từ `.docx`/`.md`/`.xlsx`.
   - **Sửa cặp ngôn ngữ:** Chỉnh trực tiếp tiêu đề, ngôn ngữ nguồn/đích và vai trò ngay trên thẻ.
   - **Thay bản mới:** Nạp phiên bản `.docx`/`.md`/`.txt`/`.xlsx` mới giữ nguyên trạng thái bật/tắt và siêu dữ liệu.

### Cách B: Nạp & Quản lý trực tiếp trong Chat
- Kéo thả tệp `.docx`, `.md`, `.txt`, `.xlsx`, `.zip` (hoặc gửi đường dẫn thư mục, link Google Docs, nội dung Markdown dán trực tiếp) và yêu cầu *"Thêm vào Kho quy tắc dịch"* → trợ lý gọi công cụ `translation_import_rule`.
- Hỏi *"Liệt kê Kho quy tắc dịch"*, *"Tắt quy tắc tiếng Nga"*, *"Đổi cặp ngôn ngữ tài liệu X sang Việt → Thái"*, hoặc *"Xóa tài liệu Y"* → trợ lý gọi công cụ `translation_manage_rules`.

---

## 2. Cơ chế lắp ghép ngữ cảnh đa ngôn ngữ & `NOTES TO VERIFY`

Khi người dùng yêu cầu dịch sang một ngôn ngữ đích (ví dụ `th`, `zh-hant`, `ar`, `en`), plugin tự động:

1. **Lọc & xếp thứ tự ưu tiên:**
   - Tài liệu **Quy tắc dịch (`rule`)** luôn đứng trước **Tài liệu tham chiếu (`reference`)**.
   - Trong mỗi nhóm, tài liệu khớp **đúng ngôn ngữ đích** (tầng 1) luôn ưu tiên cao hơn tài liệu chung `zh` (tầng 2) và tài liệu **Dùng chung (`all`)** (tầng 3).
   - **Cách ly `zh-hans` và `zh-hant`:** Yêu cầu dịch `zh-hans` chỉ nạp `zh-hans` + `zh` + `all` (tuyệt đối không nạp `zh-hant`); yêu cầu dịch `zh-hant` chỉ nạp `zh-hant` + `zh` + `all` (tuyệt đối không nạp `zh-hans`); yêu cầu chung `zh` ưu tiên `zh`, nếu chưa có thì dự phòng `zh-hans` + `all`.
2. **Trích xuất bảng thuật ngữ đa cột (`.md` / `.xlsx`):**
   - Với bảng trích lục quốc tế nhiều cột ngôn ngữ (vd `Tiếng Việt | Tiếng Nga (RU) | Tiếng Hàn (KO) | Tiếng Trung Giản thể (ZH-Hans) | Tiếng Trung Phồn thể (ZH-Hant) | Tiếng Thái (TH) | Tiếng Ả Rập (AR)`), hệ thống tự động chọn đúng cột tương ứng với ngôn ngữ đích cần dịch (ưu tiên thuật ngữ từ tài liệu chuyên biệt từng ngôn ngữ khi có trùng khóa).
3. **Lắp ghép toàn văn hoặc Ngân sách thông minh (Smart Budget 45.000 ký tự):**
   - Nếu vượt ngân sách, hệ thống luôn giữ 100% các mục quy tắc lõi, nhạy cảm, hướng dẫn prompt và toàn bộ **Bảng thuật ngữ ưu tiên** khớp trực tiếp với văn bản nguồn trước khi điền phần còn lại.
4. **Tách riêng `NOTES TO VERIFY`:**
   - Các điểm cần biên tập viên xác minh được tách sạch khỏi nội dung `.docx` đầu ra và hiển thị riêng trong hộp màu hổ phách ngay trên thẻ kết quả chat.

---

## 3. Lưu trữ dữ liệu, Bảo mật & Tệp tạm `.docx`

- **Lưu trữ kép tự động:** Trên môi trường Web Cloud Run, toàn bộ tài liệu quy tắc được lưu bền vững vào Firestore (`gaip_translation_rule_docs`). Trên Desktop cục bộ, plugin tự động chuyển sang lưu trữ cục bộ mà không cần cấu hình thêm.
- **Bảo mật giải nén `.zip` & đường dẫn:** Kiểm tra nghiêm ngặt chống path traversal (`..`, đường dẫn tuyệt đối), giới hạn dung lượng nén/giải nén (25 MB / 50 MB / 100 tệp), và SSRF Guard cho liên kết web/Google Docs.
- **Tệp `.docx` tạm:** Tệp đầu ra gắn UUID ngẫu nhiên và tự động dọn dẹp sau 24 giờ.
