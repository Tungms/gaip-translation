# `@sungroup/gaip-translation` — Plugin Dịch thuật theo Quy tắc cho GenAI Platform

Plugin dịch thuật chuyên nghiệp tích hợp trọn bộ cho **GenAI Platform** (chạy đồng nhất trên cả bản Web Cloud Run và Desktop), giúp đội ngũ truyền thông, biên tập và đối ngoại dịch nhanh mà vẫn tuân thủ tuyệt đối bộ quy chuẩn thương hiệu, thuật ngữ (Glossary) và danh sách từ cấm.

## Tính năng nổi bật

- **Tự động kích hoạt trong mọi cuộc chat:** Chỉ cần gõ tự nhiên như *"dịch cho tôi đoạn này sang tiếng Anh"*, *"dịch giúp tài liệu đính kèm"*, *"translate this..."* hoặc dùng lệnh tắt `/dich` — trợ lý trên GenAI Platform tự động tra cứu Kho quy tắc và chạy hậu kiểm mà không cần mở màn hình riêng.
- **Kho quy tắc dịch 2 tầng:**
  - **Tầng 1 — Quy tắc mặc định theo Ngôn ngữ** (`en`, `vi`, `zh`, `ko`, `ja`, `ru`, `fr`, ...): hướng dẫn văn phong, quy tắc định dạng ngày/số, Glossary bắt buộc (hỗ trợ đánh dấu *Giữ nguyên không dịch* cho tên thương hiệu như `Sun Group`, `Sun World`), danh sách từ cấm và ví dụ chuẩn.
  - **Tầng 2 — Hồ sơ ngữ cảnh tùy chọn** (vd: *Báo chí / PR*, *Pháp lý*, *Mạng xã hội*): tự kích hoạt theo từ khóa hoặc chọn thủ công, bổ sung văn phong và ghi đè các thuật ngữ đặc thù lên Tầng 1.
- **Hỗ trợ đầy đủ 4 loại đầu vào:**
  1. **Văn bản copy-paste / Markdown** → trả bản dịch kèm hậu kiểm và nút **Xuất & Tải `.docx`** theo nhu cầu.
  2. **Đường dẫn web công khai (`http`/`https`)** → tự động bóc tách cấu trúc bài viết (hỗ trợ cả trang SPA) và dịch giữ cấu trúc.
  3. **Google Docs công khai (*Anyone with the link*)** → tự động tải định dạng `.docx`, dịch in-place giữ nguyên bố cục và trả nút **Tải xuống `.docx`**.
  4. **Tệp Word `.docx` đính kèm trong khung chat** → xử lý thuần Node.js (không cần Python/LibreOffice), dịch in-place giữ nguyên bảng biểu, header/footer, hình ảnh và định dạng chữ (in đậm, in nghiêng, màu chữ).
- **Quản trị đa người dùng & Audit Log:** Lưu bền vững trên Cloud Run (Firestore) và tự động dự phòng lưu cục bộ trên Desktop; ghi vết email người sửa ở mọi thao tác tạo/cập nhật/xóa/nhập Glossary.

## Cài đặt trên GenAI Platform

### Cách 1: Cài qua Kho Plugin nội bộ (Plugin Hub)
1. Mở **GenAI Platform** → vào mục **Plugin** ở thanh điều hướng trái.
2. Tìm **Dịch thuật theo Quy tắc** (`@sungroup/gaip-translation`) trong danh sách Kho Plugin.
3. Nhấn **Cài đặt** → bật công tắc kích hoạt → tải lại trang để xác nhận mục **Kho quy tắc dịch** đã xuất hiện trên thanh bên.

### Cách 2: Cài trực tiếp bằng URL GitHub
1. Vào **Plugin** → chọn **Thêm plugin bằng URL GitHub**.
2. Dán đường dẫn kho Git của `@sungroup/gaip-translation` và nhấn **Cài đặt & Bật ngay**.
3. Tải lại trang để nạp giao diện quản trị và bộ công cụ dịch trong chat.

## Cách sử dụng nhanh

1. **Trong bất kỳ cuộc chat nào:**
   - Copy-paste văn bản: `"Dịch cho tôi sang tiếng Anh theo chuẩn PR: ..."`
   - Lệnh tắt: `"/dich sang tiếng Nhật: ..."`
   - Kéo thả tệp `.docx` vào khung chat rồi nhắn: `"Dịch tài liệu này sang tiếng Anh"`
   - Dán link bài báo hoặc link Google Docs công khai: `"Dịch đường dẫn này sang tiếng Việt: https://..."`
2. **Quản trị Kho quy tắc:**
   - Mở mục **Kho quy tắc dịch** trên thanh điều hướng trái của GenAI Platform.
   - Chuyển đổi giữa 3 tab: **Quy tắc theo Ngôn ngữ**, **Glossary & Từ cấm** (hỗ trợ Import/Export CSV & JSON), và **Thử dịch & Lịch sử**.

Xem hướng dẫn chi tiết về kiến trúc, định dạng CSV/JSON và xử lý sự cố tại [docs/DETAIL.md](./docs/DETAIL.md).
