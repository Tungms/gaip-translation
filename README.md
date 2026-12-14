# `@sungroup/gaip-translation` — Plugin Dịch thuật theo Quy tắc cho GenAI Platform

Plugin dịch thuật chuyên nghiệp tích hợp trọn bộ cho **GenAI Platform** (chạy đồng nhất trên cả bản Web Cloud Run và Desktop), giúp đội ngũ truyền thông, biên tập và đối ngoại **chỉ cần kéo-thả trực tiếp các tệp tài liệu quy tắc (`.docx`, `.md`, `.txt`) hoặc dán link Google Docs công khai** — hệ thống tự bóc tách toàn bộ mục lục, hàng chục bảng Glossary, chế độ viết (`NEWS`, `TRAVEL`, `PR`, ...) và tự động áp dụng trong mọi cuộc chat.

## Tính năng nổi bật (v0.2.0)

- **Kho quy tắc dịch 1 màn hình kéo-thả:** Không còn cấu hình form thủ công nhiều tab. Chỉ cần kéo-thả tệp `.docx`, `.md`, `.txt` hoặc dán link Google Docs công khai, chọn cặp ngôn ngữ (vd `Việt → Anh`) và vai trò (**Quy tắc dịch** hoặc **Tài liệu tham chiếu**) là dùng được ngay.
- **Bóc tách `.docx` chuẩn xác thuần Node.js:** Giữ nguyên cấu trúc tiêu đề, đoạn văn, danh sách và **100% bảng thuật ngữ** (hỗ trợ tài liệu dài có 35+ bảng như Guide dịch Việt – Anh chuẩn VietnamPlus/TTXVN), tự động nhận diện cặp ngôn ngữ, chế độ viết (`NEWS`, `TRAVEL`, ...) và chỉ mục thuật ngữ ưu tiên.
- **Tự động kích hoạt trong mọi cuộc chat:** Chỉ cần gõ tự nhiên như *"dịch cho tôi đoạn này sang tiếng Anh"*, *"dịch giúp tài liệu đính kèm"*, *"translate this..."* hoặc dùng lệnh tắt `/dich` — trợ lý trên GenAI Platform tự động nạp đúng các tài liệu quy tắc đang bật, tách gọn mục **`NOTES TO VERIFY`** ra hộp riêng và chạy hậu kiểm.
- **Hỗ trợ đầy đủ 4 loại đầu vào:**
  1. **Văn bản copy-paste / Markdown** → trả bản dịch sạch kèm `NOTES TO VERIFY`, hậu kiểm và nút **Xuất & Tải `.docx`** theo nhu cầu.
  2. **Đường dẫn web công khai (`http`/`https`)** → tự động bóc tách cấu trúc bài viết (hỗ trợ cả trang SPA) và dịch giữ cấu trúc.
  3. **Google Docs công khai (*Anyone with the link*)** → tự động tải định dạng `.docx`, dịch in-place giữ nguyên bố cục và trả nút **Tải xuống `.docx`**.
  4. **Tệp Word `.docx` đính kèm trong khung chat** → dịch in-place thuần Node.js giữ nguyên **100% hình ảnh (`<w:drawing>`), bảng biểu, header/footer và kiểu chữ** (in đậm, in nghiêng, màu chữ).
- **Lưu trữ bền vững đa người dùng:** Đồng bộ trên Firestore (`gaip_translation_rule_docs`) khi chạy Web Cloud Run và tự động dự phòng lưu cục bộ trên Desktop; ghi rõ email người cập nhật trên từng thẻ tài liệu.

## Cài đặt trên GenAI Platform

### Cách 1: Cài qua Kho Plugin nội bộ (Plugin Hub)
1. Mở **GenAI Platform** → vào mục **Plugin** ở thanh điều hướng trái.
2. Tìm **Dịch thuật theo Quy tắc** (`@sungroup/gaip-translation`) trong danh sách Kho Plugin.
3. Nhấn **Cài đặt** → bật công tắc kích hoạt → tải lại trang để xác nhận mục **Kho quy tắc dịch** đã xuất hiện trên thanh bên.

### Cách 2: Cài trực tiếp bằng URL GitHub
1. Vào **Plugin** → chọn **Thêm plugin bằng URL GitHub**.
2. Dán `https://github.com/Tungms/gaip-translation` và nhấn **Cài đặt & Bật ngay**.
3. Tải lại trang để nạp giao diện quản trị và bộ công cụ dịch trong chat.

## Cách sử dụng nhanh

1. **Nạp tài liệu quy tắc (1 màn hình duy nhất):**
   - Mở mục **Kho quy tắc dịch** trên thanh điều hướng trái của GenAI Platform.
   - Kéo thả tệp `.docx` / `.md` / `.txt` (hoặc dán link Google Docs công khai), xác nhận cặp ngôn ngữ + vai trò rồi bấm **Nạp vào kho**.
   - Bật/tắt nhanh từng tài liệu bằng công tắc ngay trên thẻ, bấm **Xem nội dung** để xem mục lục và toàn bộ bảng Markdown đã bóc, hoặc bấm **Thay tệp** để cập nhật phiên bản mới.
2. **Dịch trong bất kỳ cuộc chat nào:**
   - Copy-paste văn bản: `"Dịch sang tiếng Anh theo chế độ TRAVEL: ..."`
   - Lệnh tắt: `"/dich sang tiếng Anh: ..."`
   - Kéo thả tệp `.docx` vào khung chat rồi nhắn: `"Dịch tài liệu này sang tiếng Anh"`
   - Dán link bài báo hoặc link Google Docs công khai: `"Dịch đường dẫn này sang tiếng Việt: https://..."`

Xem hướng dẫn chi tiết về kiến trúc lắp ghép ngữ cảnh thông minh, `NOTES TO VERIFY` và xử lý sự cố tại [docs/DETAIL.md](./docs/DETAIL.md).
