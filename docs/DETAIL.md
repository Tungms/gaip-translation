# Hướng dẫn Chi tiết — Plugin Dịch thuật theo Quy tắc (`@sungroup/gaip-translation`)

Tài liệu này hướng dẫn chi tiết cách cấu hình **Kho quy tắc dịch 2 tầng**, sử dụng 4 luồng đầu vào trên **GenAI Platform**, nhập/xuất Glossary bằng CSV/JSON và xử lý các sự cố thường gặp.

---

## 1. Kiến trúc Kho quy tắc 2 tầng

Mỗi khi người dùng yêu cầu dịch sang một ngôn ngữ đích (ví dụ `en` — Tiếng Anh hoặc `vi` — Tiếng Việt), plugin tự động hợp nhất quy tắc theo thứ tự:

1. **Tầng 1 — Quy tắc mặc định theo Ngôn ngữ (`LanguageRuleSet`):**
   - Khóa theo mã ISO chuẩn (`en`, `vi`, `zh`, `ko`, `ja`, `ru`, `fr`, ...). Hỗ trợ tự nhận diện tên tiếng Việt/tiếng Anh (vd *"Tiếng Anh"*, *"en-US"* → `en`).
   - Bao gồm: **Hướng dẫn văn phong** (`styleGuidelines`), **Quy tắc định dạng** (`formattingRules`), **Glossary bắt buộc** (`glossary`), **Danh sách từ cấm** (`doNotUse`) và **Ví dụ dịch chuẩn** (`examples`).
   - Chỉ các ngôn ngữ có trạng thái **Đang bật (`enabled: true`)** mới được áp dụng; nếu ngôn ngữ bị tắt hoặc chưa cấu hình, hệ thống dịch theo chế độ chuẩn chung và hiển thị thông báo rõ trên thẻ kết quả.
2. **Tầng 2 — Hồ sơ ngữ cảnh tùy chọn (`ContextProfile`):**
   - Gắn trực tiếp bên dưới mỗi ngôn ngữ (ví dụ: `pr` — *Báo chí / PR*, `legal` — *Pháp lý*, `social` — *Mạng xã hội*).
   - **Tự động kích hoạt** khi câu yêu cầu của người dùng chứa một trong các **từ khóa kích hoạt** (`triggerKeywords`, vd: *"thông cáo"*, *"báo chí"*, *"press release"*), hoặc khi người dùng/biên tập viên chọn trực tiếp hồ sơ ngữ cảnh.
   - Khi hợp nhất: hướng dẫn văn phong, quy tắc định dạng và ví dụ của Tầng 2 được **nối thêm** vào Tầng 1; các mục **Glossary** và **Từ cấm** trùng từ khóa nguồn sẽ **ghi đè** mục tương ứng của Tầng 1.

---

## 2. Sử dụng trong mọi cuộc chat trên GenAI Platform

Plugin hoạt động tự động trên mọi chế độ chat của GenAI Platform mà không cần chọn riêng trợ lý:

| Loại đầu vào | Cách thao tác trong chat | Kết quả nhận được |
| --- | --- | --- |
| **Văn bản copy-paste / Markdown** | Gõ *"Dịch cho tôi sang tiếng Anh: ..."* hoặc `/dich ...` | Bản dịch kèm thẻ hậu kiểm + nút **Xuất & Tải `.docx`** on-demand |
| **Đường dẫn web công khai** | Dán link `https://...` kèm yêu cầu dịch | Nội dung bài viết đã dịch giữ tiêu đề/danh sách/bảng + nút **Xuất & Tải `.docx`** |
| **Google Docs công khai** | Dán link `https://docs.google.com/document/d/...` (chế độ *Anyone with the link*) | Tệp `.docx` đã dịch in-place giữ nguyên bố cục + nút **Tải xuống `.docx`** |
| **Tệp Word `.docx` đính kèm** | Kéo thả tệp `.docx` vào khung chat rồi yêu cầu dịch | Tệp `.docx` dịch in-place giữ bảng, header/footer, hình ảnh, chữ đậm/nghiêng + nút **Tải xuống `.docx`** |

### Hậu kiểm tự động (Post-Check)
Sau khi hoàn tất bản dịch, plugin tự động quét kiểm tra xác định:
- **Từ cấm (`doNotUse`):** Cảnh báo nếu từ cấm xuất hiện trong bản dịch và gợi ý từ thay thế.
- **Thuật ngữ giữ nguyên (`keepOriginal: true`):** Cảnh báo nếu tên riêng/thương hiệu xuất hiện trong văn bản nguồn nhưng bị dịch mất trong bản dịch (vd `Sun Group`, `Sun World`).

---

## 3. Nhập / Xuất Glossary (CSV & JSON)

Mở **Kho quy tắc dịch → tab Glossary & Từ cấm** để quản lý thuật ngữ theo từng ngôn ngữ (hoặc theo từng Hồ sơ ngữ cảnh Tầng 2).

### Định dạng CSV (UTF-8, chuẩn RFC-4180)
```csv
source,target,keepOriginal,caseSensitive,note
Sun Group,Sun Group,true,true,Tên tập đoàn giữ nguyên không dịch
Sun World,Sun World,true,true,Thương hiệu vui chơi giải trí
Cáp treo Hòn Thơm,Hon Thom Cable Car,false,false,Điểm đến Phú Quốc
```

### Định dạng JSON
```json
[
  {
    "source": "Sun Group",
    "target": "Sun Group",
    "keepOriginal": true,
    "caseSensitive": true,
    "note": "Tên tập đoàn giữ nguyên không dịch"
  },
  {
    "source": "Cáp treo Hòn Thơm",
    "target": "Hon Thom Cable Car",
    "keepOriginal": false,
    "caseSensitive": false
  }
]
```

### Hai chế độ nhập (Import Mode)
- **Gộp (`merge`):** Giữ các thuật ngữ hiện có, cập nhật thuật ngữ trùng `source`, bổ sung thuật ngữ mới.
- **Thay thế (`replace`):** Thay toàn bộ danh sách Glossary của phạm vi đang chọn bằng dữ liệu nhập mới.
- Nếu tệp CSV/JSON có dòng thiếu trường bắt buộc (`source`, hoặc thiếu `target` khi `keepOriginal=false`), hệ thống báo chính xác **số dòng lỗi** và không ghi đè dữ liệu hiện có.

---

## 4. Lưu trữ dữ liệu, Bảo mật & Tệp tạm `.docx`

- **Lưu trữ kép tự động:** Trên môi trường Web Cloud Run, dữ liệu Kho quy tắc và Audit Log được lưu bền vững vào Firestore (`gaip_translation_rules` & `gaip_translation_audit`). Trên Desktop cục bộ, plugin tự động chuyển sang lưu trữ cục bộ mà không cần cấu hình thêm.
- **Ghi vết người chỉnh sửa (Audit Log):** Mọi thay đổi quy tắc, ngữ cảnh và nhập Glossary đều ghi nhận email người thực hiện (từ cổng xác thực Web, hoặc `local-user` trên Desktop) và hiển thị tại tab **Thử dịch & Lịch sử**.
- **An toàn đường dẫn (SSRF Guard):** Bộ nạp link web/Google Docs chặn mọi giao thức ngoài `http`/`https`, chặn `localhost`, dải IP nội bộ và địa chỉ metadata đám mây; giới hạn tối đa 5 lần chuyển hướng, timeout 30 giây và trần dung lượng 15 MB.
- **Tệp `.docx` tạm:** Tệp đầu ra được gắn mã UUID ngẫu nhiên, chỉ tải qua endpoint kiểm tra định dạng UUID nghiêm ngặt (chống path traversal) và tự động dọn dẹp sau 24 giờ.

---

## 5. Xử lý sự cố thường gặp

### Google Docs báo lỗi `GDOCS_PRIVATE_OR_UNAVAILABLE`
- **Nguyên nhân:** Tài liệu Google Docs đang ở chế độ riêng tư/nội bộ nên máy chủ không thể tải trực tiếp bản xuất `.docx`.
- **Cách khắc phục:**
  1. Bật tạm quyền chia sẻ **Anyone with the link (Viewer)** trên Google Docs rồi dán lại link vào chat; **hoặc**
  2. Trong Google Docs chọn **File → Download → Microsoft Word (`.docx`)**, sau đó kéo thả tệp `.docx` vừa tải trực tiếp vào khung chat của GenAI Platform.

### Trang web báo lỗi `WEB_BLOCKED_OR_LOGIN_REQUIRED` hoặc trang SPA bị rỗng
- **Nguyên nhân:** Trang web yêu cầu đăng nhập, có tường lửa chống bot (HTTP 401/403) hoặc dựng nội dung hoàn toàn bằng JavaScript phía trình duyệt.
- **Cách khắc phục:** Plugin tự động thử kết xuất lại bằng trình duyệt không giao diện (Chromium headless) khi phát hiện khung SPA. Nếu trang vẫn yêu cầu đăng nhập hoặc chặn truy cập, hãy sao chép nội dung văn bản từ trình duyệt và dán trực tiếp vào khung chat để dịch.

### Tệp Word `.doc` cũ báo lỗi `LEGACY_DOC_UNSUPPORTED`
- **Nguyên nhân:** Plugin chỉ xử lý định dạng chuẩn mở OOXML `.docx` (Word 2007 trở lên), không hỗ trợ định dạng nhị phân `.doc` cũ.
- **Cách khắc phục:** Mở tệp bằng Microsoft Word hoặc Google Docs, chọn **Save As / Download → `.docx`**, sau đó tải tệp `.docx` lên khung chat.

### Tệp `.docx` vượt quá 15 MB (`DOCUMENT_TOO_LARGE`)
- **Cách khắc phục:** Nén hình ảnh trong Word (*Picture Format → Compress Pictures*) hoặc tách tài liệu thành các phần nhỏ hơn 15 MB trước khi dịch.
