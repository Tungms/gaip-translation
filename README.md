# `@sungroup/gaip-translation` — Plugin Dịch thuật theo Quy tắc cho GenAI Platform

Plugin dịch thuật chuyên nghiệp tích hợp trọn bộ cho **GenAI Platform** (chạy đồng nhất trên cả bản Web Cloud Run và Desktop), giúp đội ngũ truyền thông, biên tập và đối ngoại **nạp trực tiếp tài liệu quy tắc (`.docx`, `.md`, `.txt`, `.xlsx`, `.zip`, chọn thư mục hoặc dán link Google Docs công khai) ngay trong khung chat hoặc trên màn hình Kho quy tắc dịch** — tự động nhận diện ngôn ngữ (bao gồm Tiếng Thái, Tiếng Hindi, Tiếng Ả Rập, tách biệt Tiếng Trung Giản thể/Phồn thể và phạm vi Dùng chung `all`), bóc tách bảng thuật ngữ đa cột và áp dụng tự động trong mọi cuộc chat.

## Tính năng nổi bật (v0.3.0)

- **Nạp & quản lý Kho quy tắc trực tiếp trong chat:** Chỉ cần kéo thả tệp `.docx`, `.md`, `.txt`, `.xlsx`, gói `.zip`, gửi đường dẫn thư mục, link Google Docs công khai hoặc dán Markdown vào khung chat và nhắn *"Thêm vào Kho quy tắc dịch"* — trợ lý gọi trực tiếp `translation_import_rule` và `translation_manage_rules` (`list`, `toggle`, `update`, `delete`).
- **Hỗ trợ đầy đủ ngôn ngữ quốc tế & quy tắc dùng chung (`all`):**
  - Hỗ trợ `en`, `vi`, `zh`, **`zh-hans`** (Trung – Giản thể), **`zh-hant`** (Trung – Phồn thể), `ko`, `ja`, `ru`, `fr`, **`th`** (Tiếng Thái), **`hi`** (Tiếng Hindi), **`ar`** (Tiếng Ả Rập) và **`all`** (*Tất cả ngôn ngữ / Dùng chung*).
  - Cách ly nghiêm ngặt `zh-hans` và `zh-hant` (không bao giờ trộn nhầm chữ Giản thể/Phồn thể), đồng thời tự động ghép quy tắc chuyên biệt (ưu tiên cao nhất) cùng quy tắc/bảng thuật ngữ dùng chung `all`.
- **Hỗ trợ `.xlsx`, `.zip`, kéo-thả nhiều tệp & chọn thư mục:**
  - Bóc tách trực tiếp bảng tính `.xlsx` đa ngôn ngữ thuần Node.js (không cần thư viện nặng), trích xuất đúng cột thuật ngữ theo từng ngôn ngữ đích.
  - Tự động giải nén gói `.zip` an toàn (chống path traversal, bỏ qua `__MACOSX`/`.DS_Store`/`SKILL.md`), hỗ trợ chọn nhiều tệp hoặc bấm **Chọn thư mục** ngay trên giao diện **Kho quy tắc dịch** với chế độ **Tự động nhận diện ngôn ngữ**.
- **Hỗ trợ đầy đủ 4 loại đầu vào dịch thuật:**
  1. **Văn bản copy-paste / Markdown** → trả bản dịch sạch kèm `NOTES TO VERIFY`, hậu kiểm và nút **Xuất & Tải `.docx`**.
  2. **Đường dẫn web công khai (`http`/`https`)** → tự động bóc tách cấu trúc bài viết (hỗ trợ cả trang SPA) và dịch giữ cấu trúc.
  3. **Google Docs công khai (*Anyone with the link*)** → tự động tải định dạng `.docx`, dịch in-place giữ nguyên bố cục và trả nút **Tải xuống `.docx`**.
  4. **Tệp Word `.docx` đính kèm trong khung chat** → dịch in-place thuần Node.js giữ nguyên **100% hình ảnh (`<w:drawing>`), bảng biểu, header/footer và kiểu chữ**.
- **Lưu trữ bền vững đa người dùng:** Đồng bộ trên Firestore (`gaip_translation_rule_docs`) khi chạy Web Cloud Run và tự động dự phòng lưu cục bộ trên Desktop; cho phép sửa tiêu đề, cặp ngôn ngữ và vai trò trực tiếp trên thẻ tài liệu.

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

1. **Nạp tài liệu quy tắc qua Web UI hoặc ngay trong Chat:**
   - **Trên Web UI:** Mở **Kho quy tắc dịch** → kéo thả nhiều tệp (`.docx`, `.md`, `.txt`, `.xlsx`, `.zip`) hoặc bấm **Chọn thư mục** → giữ bật **Tự động nhận diện ngôn ngữ** → bấm **Nạp vào kho**.
   - **Ngay trong Chat:** Đính kèm tệp quy tắc hoặc gói `.zip` rồi nhắn *"Nạp các tài liệu này vào Kho quy tắc dịch giúp tôi"*, hoặc nhắn *"Liệt kê các tài liệu trong Kho quy tắc dịch"*, *"Tắt tài liệu..."*.
2. **Dịch trong bất kỳ cuộc chat nào:**
   - Copy-paste văn bản: `"Dịch sang tiếng Thái chế độ TRAVEL: ..."` hoặc `"Dịch sang Tiếng Trung Phồn thể: ..."`
   - Lệnh tắt: `"/dich sang tiếng Ả Rập: ..."`
   - Kéo thả tệp `.docx` vào khung chat rồi nhắn: `"Dịch tài liệu này sang tiếng Anh"`
   - Dán link bài báo hoặc link Google Docs công khai: `"Dịch đường dẫn này sang tiếng Hàn: https://..."`

Xem hướng dẫn chi tiết về cơ chế lắp ghép đa ngôn ngữ, `NOTES TO VERIFY` và xử lý sự cố tại [docs/DETAIL.md](./docs/DETAIL.md).

## Grammarly Writing Score

Quản trị viên có thể bật `grammarlyEnabled: true` trong cấu hình plugin và cung cấp `GRAMMARLY_CLIENT_ID` và `GRAMMARLY_CLIENT_SECRET` qua môi trường bảo mật của máy chủ. Không đặt thông tin xác thực trong trình duyệt hoặc tệp cấu hình được chia sẻ. Tính năng mặc định tắt. Trạng thái “Đã cấu hình” chỉ xác nhận các biến đã có, không xác nhận quyền truy cập hợp lệ.

[Writing Score API](https://developer.grammarly.com/writing-score-api.html) yêu cầu OAuth scopes `scores-api:read` và `scores-api:write`. Theo [tài liệu OAuth](https://developer.grammarly.com/oauth-credentials.html), quản trị viên Grammarly Enterprise hoặc Grammarly for Education với giấy phép toàn tổ chức có thể tạo thông tin này. Thông tin OAuth do tổ chức đủ điều kiện cấp; tài khoản Grammarly cá nhân thông thường không tự tạo được. Cấu hình máy chủ hiện áp dụng chung cho người dùng và chưa hỗ trợ kết nối riêng theo tài khoản. Bản dịch chỉ được gửi khi người dùng chọn **Chấm điểm với Grammarly**. Tệp DOCX được gửi đầy đủ; bản dịch văn bản được gửi dưới dạng TXT. Grammarly giữ tài liệu tối đa 24 giờ và điểm có thể truy cập trong 30 ngày. API giới hạn tệp 4 MB, nội dung 100.000 ký tự và cần ít nhất 30 từ để trả điểm.

Tài liệu Writing Score API chưa công bố danh sách ngôn ngữ. Để tránh hứa hỗ trợ chưa được xác minh, tích hợp hiện chỉ cho phép ngôn ngữ đích tiếng Anh; đây là giới hạn của ứng dụng, không phải tuyên bố về tất cả ngôn ngữ Grammarly hỗ trợ. Cần xác minh trực tiếp với Grammarly trước khi mở rộng. Điểm là kết quả nhà cung cấp và không được lưu vào phiên; tệp tạm đã hết hạn cần được dịch lại.

Kiểm thử fixture giao diện bằng Chromium: `pnpm exec playwright install chromium` rồi `pnpm run test:browser`. Fixture dùng các component và route plugin với provider mock cục bộ; nó không thay thế kiểm thử trên host GenAI Platform.

The rule library is visible on the Rules page; expand the import control to add files, folders, or Google Docs. The document reader wraps section titles and scrolls the table of contents on narrow screens.
