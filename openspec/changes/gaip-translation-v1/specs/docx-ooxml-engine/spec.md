# Spec Delta

## Purpose

Đọc, dịch tại chỗ (in-place) các tệp `.docx` trên cả môi trường Cloud Run Web và Desktop mà không phụ thuộc phần mềm văn phòng ngoài hệ điều hành, bảo toàn cấu trúc và định dạng gốc, đồng thời dựng tệp `.docx` mới theo yêu cầu từ văn bản hoặc bài viết web và phục vụ tải tệp nhị phân an toàn ngay trong phiên làm việc.

## ADDED Requirements

### Requirement: In-place DOCX translation preserving document layout and formatting
Hệ thống MUST đọc tệp `.docx` đầu vào (từ tệp người dùng đính kèm trong chat hoặc tệp xuất từ Google Docs) và tạo tệp `.docx` đầu ra hợp lệ giữ nguyên bố cục trang, phông chữ, kiểu chữ, bảng biểu, hình ảnh, đầu trang (header), chân trang (footer) và chú thích (footnote/endnote), chỉ thay thế phần văn bản bằng bản dịch theo đúng bộ quy tắc ngôn ngữ.

#### Scenario: Translate a formatted DOCX with tables, headers, and images
- **WHEN** người dùng đính kèm một tệp `.docx` chứa tiêu đề, bảng nhiều cột, header/footer và hình ảnh rồi yêu cầu dịch sang tiếng Anh
- **THEN** hệ thống xuất tệp `.docx` hợp lệ mở được bình thường bằng Microsoft Word và Google Docs, trong đó văn bản ở thân bài, ô bảng và header/footer được dịch sang tiếng Anh theo quy tắc còn bảng, hình ảnh và kiểu định dạng gốc được giữ nguyên

#### Scenario: Preserve inline emphasis within a single paragraph
- **WHEN** một đoạn văn trong `.docx` chứa các cụm từ in đậm, in nghiêng hoặc đổi màu xen kẽ trong cùng một câu
- **THEN** hệ thống dịch trọn vẹn cả câu để giữ ngữ pháp tự nhiên đồng thời bảo toàn tối đa định dạng in đậm/in nghiêng/màu sắc của các cụm từ tương ứng

#### Scenario: Reject corrupted or non-DOCX archive gracefully
- **WHEN** đường dẫn đầu vào không tồn tại, bị hỏng cấu trúc ZIP/OOXML hoặc là tệp `.doc` nhị phân cũ không phải `.docx`
- **THEN** hệ thống trả thông báo lỗi rõ ràng nêu lý do và hướng dẫn người dùng lưu lại dưới định dạng `.docx`

### Requirement: Chunked and cancellable translation for large DOCX documents
Hệ thống SHALL chia nhỏ các tệp `.docx` nhiều trang thành các lô đoạn văn hợp lý có ngữ cảnh liền kề khi gọi mô hình ngôn ngữ để tránh vượt giới hạn ngữ cảnh, và dừng xử lý sạch sẽ ngay khi người dùng hủy yêu cầu.

#### Scenario: Large multi-page DOCX completes without context overflow
- **WHEN** người dùng tải lên một tài liệu `.docx` dài trên 30 trang để dịch
- **THEN** hệ thống xử lý tuần tự/theo lô các đoạn văn kèm ngữ cảnh chuyển tiếp, áp dụng nhất quán Glossary xuyên suốt tài liệu và xuất ra tệp `.docx` hoàn chỉnh

#### Scenario: User aborts an in-progress DOCX translation
- **WHEN** người dùng bấm dừng/hủy giữa lúc hệ thống đang dịch một tệp `.docx` lớn
- **THEN** hệ thống ngừng gọi mô hình ngôn ngữ cho các lô còn lại và không để lại tệp hỏng trả về cho người dùng

### Requirement: On-demand DOCX generation from translated plain text or web articles
Hệ thống SHALL có khả năng dựng một tệp `.docx` mới sạch, định dạng rõ ràng (giữ tiêu đề, cấp độ heading, đoạn văn, danh sách gạch đầu dòng/đánh số và bảng biểu) từ kết quả bản dịch văn bản copy-paste hoặc bài viết web khi người dùng bấm nút "Xuất & Tải .docx" hoặc yêu cầu rõ ngay trong câu lệnh.

#### Scenario: Generate DOCX on demand from translated text card
- **WHEN** người dùng bấm nút "Xuất & Tải .docx" trên thẻ kết quả của một lượt dịch văn bản hoặc đường dẫn web
- **THEN** hệ thống tạo tệp `.docx` tương ứng với cấu trúc bản dịch và kích hoạt tải xuống ngay lập tức với tên tệp gợi ý có mã ngôn ngữ đích

### Requirement: Authenticated binary DOCX download with automatic temporary file cleanup
Hệ thống SHALL phục vụ tải tệp `.docx` đã xuất dưới dạng luồng nhị phân đúng kiểu MIME (`application/vnd.openxmlformats-officedocument.wordprocessingml.document`) và header `Content-Disposition: attachment` trên cả Web Cloud Run và Desktop, chỉ cho phép phiên đã xác thực tải bằng mã định danh hợp lệ, và tự động dọn dẹp các tệp tạm đã hết thời hạn lưu (TTL).

#### Scenario: Authorized download succeeds on Web and Desktop
- **WHEN** trình duyệt hoặc ứng dụng Desktop gửi yêu cầu tải với mã tệp `.docx` vừa được tạo
- **THEN** hệ thống trả mã trạng thái 200 với đúng nội dung nhị phân `.docx`, đúng `Content-Type` và tên tệp tải về an toàn

#### Scenario: Unknown or expired download identifier returns not found
- **WHEN** yêu cầu tải sử dụng mã tệp không tồn tại, sai định dạng hoặc đã quá hạn dọn dẹp tự động
- **THEN** hệ thống từ chối truy cập đường dẫn trái phép và trả về mã lỗi 404 với thông báo rõ ràng
