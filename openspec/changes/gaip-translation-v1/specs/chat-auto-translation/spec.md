# Spec Delta

## Purpose

Tự động phát hiện yêu cầu dịch thuật trong bất kỳ phiên chat nào trên GenAI Platform, buộc tra cứu bộ quy tắc ngôn ngữ/ngữ cảnh từ Kho quy tắc dịch trước khi dịch, kiểm tra hậu dịch theo thuật ngữ và từ cấm, và hiển thị kết quả kèm tùy chọn tải/xuất tệp `.docx` ngay trong dòng chat.

## ADDED Requirements

### Requirement: Automatic translation intent activation in any chat
Hệ thống SHALL tự động kích hoạt quy trình dịch theo quy tắc trong bất kỳ phiên chat nào trên cả Web và Desktop (bao gồm các preset chuẩn và tối giản) khi người dùng nhập yêu cầu dịch tự nhiên (như "dịch cho tôi ...") hoặc lệnh tắt `/dich`, mà không làm ảnh hưởng hay chèn chỉ thị dịch vào các cuộc chat thông thường không liên quan đến dịch thuật.

#### Scenario: Natural language translation request in a new chat
- **WHEN** người dùng mở một cuộc chat bất kỳ và gõ "dịch cho tôi đoạn sau sang tiếng Anh: ..."
- **THEN** hệ thống nhận diện ý định dịch và hướng dẫn tác nhân bắt buộc tra cứu bộ quy tắc cho ngôn ngữ đích `en` trước khi trả về bản dịch

#### Scenario: Slash-gesture activation
- **WHEN** người dùng nhập `/dich` kèm nội dung và ngôn ngữ đích trong khung chat
- **THEN** hệ thống kích hoạt trực tiếp hướng dẫn và quy trình dịch theo quy tắc mà không cần người dùng cấu hình thêm

#### Scenario: Non-translation chat remains unaffected
- **WHEN** người dùng gửi một câu hỏi thông thường không liên quan đến dịch thuật trong khung chat
- **THEN** hệ thống không chèn nhắc nhở quy trình dịch vào lượt hội thoại đó

### Requirement: Mandatory rule lookup and two-tier rule resolution before translation
Hệ thống MUST tra cứu Kho quy tắc dịch cho ngôn ngữ đích được yêu cầu trước khi sinh bản dịch, tự động áp dụng quy tắc Tầng 1 (mặc định theo ngôn ngữ) và hợp nhất thêm hồ sơ Tầng 2 (ngữ cảnh tùy chọn) khi người dùng chỉ định ngữ cảnh hoặc yêu cầu khớp từ khóa ngữ cảnh.

#### Scenario: Default language rule applied when no context is specified
- **WHEN** người dùng yêu cầu dịch nội dung sang tiếng Anh mà không nêu ngữ cảnh cụ thể
- **THEN** hệ thống nạp toàn bộ quy tắc Tầng 1 của tiếng Anh (Glossary, từ cấm, văn phong, định dạng, ví dụ mẫu) và áp dụng vào bản dịch

#### Scenario: Two-tier context overlay applied when context is requested
- **WHEN** người dùng yêu cầu dịch sang tiếng Anh theo ngữ cảnh "Báo chí / PR"
- **THEN** hệ thống hợp nhất Tầng 1 của tiếng Anh với hồ sơ Tầng 2 "Báo chí / PR", trong đó các mục Glossary hoặc quy tắc cùng khóa của Tầng 2 ghi đè Tầng 1

#### Scenario: Missing rule set for target language falls back safely
- **WHEN** người dùng yêu cầu dịch sang một ngôn ngữ chưa được cấu hình trong Kho quy tắc dịch
- **THEN** hệ thống vẫn thực hiện dịch chuẩn tự nhiên và thông báo rõ trên kết quả rằng chưa có bộ quy tắc riêng cho ngôn ngữ đó

### Requirement: Source-matched output mode with on-demand DOCX export
Hệ thống SHALL trả về đầu ra tương ứng với từng loại đầu vào: văn bản tương ứng cấu trúc đối với đầu vào copy-paste hoặc liên kết web kèm nút xuất `.docx` theo yêu cầu, và tệp `.docx` đã dịch giữ nguyên bố cục đối với đầu vào `.docx` hoặc Google Docs.

#### Scenario: Copy-paste text produces corresponding translated text and export action
- **WHEN** người dùng dán văn bản gốc và yêu cầu dịch sang ngôn ngữ đích
- **THEN** hệ thống trả bản dịch văn bản giữ tương ứng cấu trúc tiêu đề, đoạn văn, danh sách hoặc bảng ngay trong chat và cung cấp nút "Xuất & Tải .docx" để tạo tệp `.docx` khi cần

#### Scenario: Explicit DOCX request for plain text or web link generates file immediately
- **WHEN** người dùng dán văn bản hoặc liên kết web kèm yêu cầu rõ "xuất file docx"
- **THEN** hệ thống trả bản dịch văn bản đồng thời tạo ngay tệp `.docx` tương ứng để người dùng tải xuống

#### Scenario: Uploaded DOCX or Google Docs link returns translated DOCX and preview
- **WHEN** người dùng đính kèm tệp `.docx` hoặc gửi liên kết Google Docs công khai để dịch
- **THEN** hệ thống dịch và trả về thẻ kết quả có nút "Tải xuống .docx" cho tệp giữ nguyên định dạng cùng phần tóm tắt/xem nhanh nội dung đã dịch trong chat

### Requirement: Deterministic post-translation compliance check
Hệ thống SHALL thực hiện kiểm tra hậu dịch xác định (deterministic) trên bản dịch để phát hiện các thuật ngữ bị đánh dấu giữ nguyên nhưng bị dịch sai và các từ cấm xuất hiện trong bản dịch, đồng thời hiển thị cảnh báo rõ ràng cho người dùng.

#### Scenario: Forbidden term detected in translation output
- **WHEN** bản dịch sinh ra có chứa một từ nằm trong danh sách từ cấm (`doNotUse`) của bộ quy tắc đang áp dụng
- **THEN** hệ thống gắn cảnh báo liệt kê từ cấm phát hiện được và gợi ý thay thế (nếu có) ngay trên thẻ kết quả dịch

#### Scenario: Protected brand term preserved accurately
- **WHEN** văn bản gốc chứa thuật ngữ đánh dấu "Giữ nguyên không dịch" (ví dụ: "Sun Group") và bản dịch giữ đúng nguyên văn
- **THEN** thẻ kết quả xác nhận bản dịch tuân thủ Glossary và hiển thị số lượng thuật ngữ đã áp dụng

### Requirement: Custom inline chat result card
Hệ thống SHALL hiển thị thẻ kết quả dịch tùy biến ngay trong dòng chat cho các lượt dịch của plugin, cung cấp nhãn ngôn ngữ đích, hồ sơ ngữ cảnh đã áp dụng, tóm tắt tuân thủ quy tắc và hành động tải hoặc xuất `.docx` hoạt động trên cả Web và Desktop.

#### Scenario: Result card displays applied rule metadata and download button
- **WHEN** một lượt dịch `.docx` hoàn tất trong khung chat
- **THEN** thẻ kết quả hiển thị tên ngôn ngữ đích, hồ sơ ngữ cảnh (nếu có), số lượng mục Glossary đã áp dụng, cảnh báo hậu kiểm (nếu có) và nút tải xuống `.docx` hoạt động trực tiếp
