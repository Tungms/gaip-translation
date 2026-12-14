# Spec Delta

## Purpose

Cung cấp kho quản trị tập trung các quy tắc dịch thuật 2 tầng theo ngôn ngữ đích và ngữ cảnh tùy chọn thông qua giao diện Dashboard trên Sidebar của GenAI Platform, hỗ trợ cả đội ngũ cùng biên tập có ghi vết email, lưu trữ bền vững đa môi trường, nhập/xuất bảng thuật ngữ CSV/JSON và thử dịch kiểm chứng quy tắc.

## ADDED Requirements

### Requirement: Two-tier translation rule management per target language
Hệ thống SHALL cho phép tạo, xem, cập nhật, bật/tắt và xóa các bộ quy tắc dịch theo ngôn ngữ đích (Tầng 1 mặc định) gồm quy tắc văn phong, quy tắc định dạng, bảng thuật ngữ Glossary (hỗ trợ cờ giữ nguyên không dịch và phân biệt hoa thường), danh sách từ cấm kèm gợi ý thay thế và các cặp ví dụ mẫu, cùng nhiều hồ sơ ngữ cảnh tùy chọn (Tầng 2) kế thừa và ghi đè Tầng 1.

#### Scenario: Create a default language rule set
- **WHEN** thành viên tạo bộ quy tắc mới cho ngôn ngữ đích `en` kèm quy tắc văn phong, định dạng ngày tháng và mục Glossary "Sun Group -> Sun Group (Giữ nguyên)"
- **THEN** hệ thống lưu bộ quy tắc Tầng 1 và hiển thị ngôn ngữ `en` trong danh sách sẵn sàng áp dụng cho mọi cuộc chat mới

#### Scenario: Add a context profile under an existing language
- **WHEN** thành viên thêm hồ sơ ngữ cảnh Tầng 2 "Báo chí / PR" dưới ngôn ngữ `en` với từ khóa gợi ý và một mục Glossary ghi đè thuật ngữ từ Tầng 1
- **THEN** hệ thống lưu hồ sơ ngữ cảnh gắn với `en` và khi tra cứu theo ngữ cảnh này thì mục ghi đè của Tầng 2 được ưu tiên hơn Tầng 1

#### Scenario: Disabled language rule set is not applied
- **WHEN** thành viên tắt trạng thái hoạt động (`enabled = false`) của một bộ quy tắc ngôn ngữ
- **THEN** hệ thống giữ nguyên dữ liệu đã lưu nhưng không áp dụng bộ quy tắc đó cho các yêu cầu dịch trong chat cho tới khi được bật lại

### Requirement: Team collaborative editing with email audit trail
Hệ thống SHALL cho phép mọi thành viên có quyền truy cập GenAI Platform cùng thêm, sửa và xóa quy tắc dịch trên Dashboard, đồng thời tự động ghi nhận email người thao tác, thời điểm cập nhật và nhật ký thay đổi (Audit Log) cho từng thao tác ghi.

#### Scenario: Rule update on Cloud Run Web records user email
- **WHEN** một thành viên chỉnh sửa hoặc xóa mục Glossary trên giao diện Web Cloud Run có xác thực IAP hoặc proxy SSO
- **THEN** hệ thống tự động ghi nhận địa chỉ email người sửa vào `updatedBy`, cập nhật `updatedAt` và thêm một bản ghi mới vào nhật ký thay đổi

#### Scenario: Rule update on local Desktop falls back cleanly
- **WHEN** người dùng chỉnh sửa bộ quy tắc trên môi trường Desktop cục bộ không có header proxy xác thực
- **THEN** hệ thống vẫn lưu thành công thay đổi và ghi tác nhân là giá trị mặc định cục bộ mà không báo lỗi phân quyền

### Requirement: Durable storage with transparent environment fallback
Hệ thống MUST lưu trữ bền vững toàn bộ dữ liệu Kho quy tắc dịch và nhật ký thay đổi trên cơ sở dữ liệu đám mây khi chạy trên Cloud Run, và tự động chuyển sang lưu trữ cục bộ an toàn khi chạy trên Desktop không có thông tin xác thực đám mây, đảm bảo không mất dữ liệu khi khởi động lại hoặc tải lại plugin.

#### Scenario: Cloud Run deployment persists rules immediately
- **WHEN** một quy tắc được tạo hoặc cập nhật trên môi trường Cloud Run có tài khoản dịch vụ đám mây
- **THEN** dữ liệu được ghi bền vững trực tiếp lên kho lưu trữ đám mây và giữ nguyên sau khi container khởi động lại

#### Scenario: Desktop offline mode uses local storage seamlessly
- **WHEN** plugin khởi động trên máy Desktop không có quyền truy cập đám mây
- **THEN** hệ thống tự động đọc và ghi dữ liệu vào vùng lưu trữ cục bộ của nền tảng mà không yêu cầu người dùng cấu hình thêm

### Requirement: Glossary CSV and JSON import and export
Hệ thống SHALL hỗ trợ nhập (import) và xuất (export) bảng thuật ngữ Glossary theo định dạng CSV và JSON trên Dashboard, kèm kiểm tra định dạng hợp lệ và chọn chế độ gộp (merge) hoặc thay thế (replace) cho ngôn ngữ/ngữ cảnh đang chọn.

#### Scenario: Import glossary entries from CSV in merge mode
- **WHEN** thành viên tải lên tệp CSV hợp lệ chứa các cột `source,target,keepOriginal,caseSensitive,note` và chọn chế độ gộp
- **THEN** hệ thống cập nhật các thuật ngữ trùng khóa, thêm thuật ngữ mới, báo số dòng thêm/cập nhật/bỏ qua và ghi một bản ghi nhật ký thay đổi

#### Scenario: Reject malformed import file with clear feedback
- **WHEN** thành viên tải lên tệp CSV hoặc JSON thiếu trường bắt buộc `source` hoặc sai cú pháp
- **THEN** hệ thống từ chối ghi dữ liệu, giữ nguyên bảng Glossary hiện tại và hiển thị thông báo dòng lỗi cụ thể

### Requirement: Dashboard quick translation test bench
Hệ thống SHALL cung cấp khu vực "Thử dịch nhanh" ngay trên Dashboard Kho quy tắc dịch để thành viên nhập đoạn văn bản mẫu, chọn ngôn ngữ đích và hồ sơ ngữ cảnh, và xem ngay kết quả bản dịch cùng báo cáo thuật ngữ/từ cấm đã áp dụng trước khi sử dụng ngoài khung chat.

#### Scenario: Test a language rule set directly in the Dashboard
- **WHEN** thành viên nhập một đoạn văn bản mẫu vào khu vực Thử dịch nhanh, chọn ngôn ngữ đích `en` và ngữ cảnh "Marketing / Brochure" rồi bấm chạy thử
- **THEN** hệ thống trả về bản dịch áp dụng đúng bộ quy tắc hợp nhất kèm danh sách thuật ngữ đã khớp và cảnh báo hậu kiểm (nếu có)
