# Spec Delta

## Purpose

Nạp và chuẩn hóa nội dung nguồn từ đường dẫn web công khai và liên kết Google Docs chia sẻ công khai vào quy trình dịch thuật theo quy tắc, giữ nguyên cấu trúc tài liệu gốc đồng thời phát hiện và thông báo rõ ràng các trường hợp liên kết bị khóa quyền, trang yêu cầu đăng nhập hoặc bị chặn tự động.

## ADDED Requirements

### Requirement: Structured web page content ingestion with SPA fallback
Hệ thống SHALL tải nội dung từ đường dẫn web công khai (`http://` hoặc `https://`), loại bỏ thành phần điều hướng/quảng cáo nhiễu để trích xuất cấu trúc nội dung chính (tiêu đề bài viết, các cấp heading, đoạn văn, danh sách và bảng biểu) phục vụ dịch tương ứng; khi phản hồi HTML tĩnh không chứa nội dung do trang dựng bằng JavaScript (SPA), hệ thống SHALL tự động thử kết xuất lại bằng trình duyệt không giao diện nếu môi trường hỗ trợ.

#### Scenario: Ingest a standard public article URL
- **WHEN** người dùng nhập "dịch cho tôi bài báo này sang tiếng Anh: https://example.com/news/post"
- **THEN** hệ thống tải trang, trích xuất đúng tiêu đề, các đề mục, đoạn văn và bảng biểu chính rồi chuyển sang bộ dịch theo quy tắc tiếng Anh

#### Scenario: Fallback to headless browser for client-rendered SPA page
- **WHEN** một đường dẫn web trả về khung HTML rỗng cần chạy JavaScript để hiển thị nội dung trên môi trường có trình duyệt không giao diện
- **THEN** hệ thống tự động kết xuất trang qua trình duyệt không giao diện, trích xuất được nội dung bài viết và tiến hành dịch bình thường

#### Scenario: Blocked, login-walled, or unreachable web URL reports actionable error
- **WHEN** đường dẫn web yêu cầu đăng nhập, bị tường lửa chống bot chặn hoặc quá thời gian chờ
- **THEN** hệ thống không dịch nội dung trang lỗi/đăng nhập mà trả thông báo rõ nguyên nhân và gợi ý người dùng sao chép trực tiếp văn bản vào khung chat

### Requirement: Public Google Docs ingestion via DOCX export
Hệ thống SHALL nhận diện các định dạng liên kết Google Docs chuẩn (`https://docs.google.com/document/d/<DOC_ID>/...`), tải trực tiếp phiên bản `.docx` của tài liệu được chia sẻ công khai (*Anyone with the link can view*) và đưa thẳng vào quy trình dịch `.docx` giữ nguyên bố cục.

#### Scenario: Translate a publicly shared Google Docs link
- **WHEN** người dùng gửi liên kết Google Docs đang bật quyền "Anyone with the link can view" kèm yêu cầu dịch sang tiếng Nhật
- **THEN** hệ thống trích xuất `<DOC_ID>`, tải tệp `.docx` nguồn hợp lệ, dịch in-place theo quy tắc tiếng Nhật và trả tệp `.docx` giữ nguyên cấu trúc cùng bản xem nhanh trong chat

#### Scenario: Private or restricted Google Docs link fails with clear recovery guidance
- **WHEN** người dùng gửi liên kết Google Docs bị giới hạn quyền truy cập nội bộ khiến máy chủ Google trả về trang đăng nhập hoặc mã lỗi từ chối truy cập
- **THEN** hệ thống phát hiện tài liệu không công khai, dừng xử lý sạch sẽ và hướng dẫn người dùng bật tạm quyền "Anyone with the link (Viewer)" hoặc tải tệp `.docx` từ Google Docs rồi kéo thả vào khung chat

### Requirement: Safe URL validation and download size limits
Hệ thống MUST từ chối các giao thức không hợp lệ hoặc địa chỉ mạng nội bộ/metadata nguy hiểm (như `file://`, `localhost`, dải IP nội bộ/link-local) và áp đặt giới hạn kích thước tải xuống cũng như thời gian chờ hợp lý khi nạp đường dẫn web hoặc Google Docs.

#### Scenario: Reject internal metadata or private network URL
- **WHEN** yêu cầu dịch chứa đường dẫn trỏ tới địa chỉ nội bộ hoặc metadata máy chủ (ví dụ `http://169.254.169.254/...` hoặc `http://127.0.0.1/...`)
- **THEN** hệ thống chặn yêu cầu ngay trước khi gửi kết nối mạng và trả về lỗi URL không được phép

#### Scenario: Enforce maximum document size on remote download
- **WHEN** tệp `.docx` xuất từ Google Docs hoặc phản hồi trang web vượt quá giới hạn dung lượng an toàn cấu hình sẵn
- **THEN** hệ thống ngắt tải xuống và thông báo rõ giới hạn dung lượng tối đa được hỗ trợ
